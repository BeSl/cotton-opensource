use std::{sync::Arc, time::Duration};

use sqlx::{Executor, PgPool};
use uuid::Uuid;

use crate::{error::AppError, models::WsEvent, realtime::RealtimeBus};

pub async fn enqueue_event<'e, E>(executor: E, event: &WsEvent) -> Result<(), AppError>
where
    E: Executor<'e, Database = sqlx::Postgres>,
{
    let payload = serde_json::to_value(event).map_err(|_| AppError::Internal)?;
    let event_kind = serde_json::to_value(&event.kind)
        .ok()
        .and_then(|value| value.as_str().map(ToOwned::to_owned))
        .unwrap_or_else(|| "unknown".to_string());

    sqlx::query(
        r#"
        INSERT INTO realtime_outbox (id, event_kind, payload)
        VALUES ($1, $2, $3)
        "#,
    )
    .bind(Uuid::new_v4())
    .bind(event_kind)
    .bind(payload)
    .execute(executor)
    .await
    .map_err(AppError::from)?;

    Ok(())
}

pub fn spawn_dispatcher(pool: PgPool, realtime_bus: Arc<RealtimeBus>) {
    tokio::spawn(async move {
        loop {
            if let Err(error) = dispatch_batch(&pool, realtime_bus.as_ref()).await {
                tracing::error!(?error, "outbox dispatch loop failed");
                tokio::time::sleep(Duration::from_secs(2)).await;
                continue;
            }

            tokio::time::sleep(Duration::from_millis(250)).await;
        }
    });
}

async fn dispatch_batch(pool: &PgPool, realtime_bus: &RealtimeBus) -> anyhow::Result<()> {
    let mut tx = pool.begin().await?;
    let rows = sqlx::query_as::<_, OutboxRow>(
        r#"
        SELECT id, payload, attempts
        FROM realtime_outbox
        WHERE published_at IS NULL
          AND available_at <= NOW()
        ORDER BY created_at ASC
        LIMIT 50
        FOR UPDATE SKIP LOCKED
        "#,
    )
    .fetch_all(&mut *tx)
    .await?;

    if rows.is_empty() {
        tx.commit().await?;
        return Ok(());
    }

    for row in rows {
        let event: WsEvent = serde_json::from_value(row.payload.clone())?;
        match realtime_bus.publish_durable(&event).await {
            Ok(()) => {
                sqlx::query(
                    r#"
                    UPDATE realtime_outbox
                    SET published_at = NOW(),
                        last_error = NULL
                    WHERE id = $1
                    "#,
                )
                .bind(row.id)
                .execute(&mut *tx)
                .await?;
            }
            Err(error) => {
                let backoff_seconds = i64::from((row.attempts + 1).clamp(1, 10));
                sqlx::query(
                    r#"
                    UPDATE realtime_outbox
                    SET attempts = attempts + 1,
                        last_error = $2,
                        available_at = NOW() + ($3 || ' seconds')::interval
                    WHERE id = $1
                    "#,
                )
                .bind(row.id)
                .bind(error.to_string())
                .bind(backoff_seconds.to_string())
                .execute(&mut *tx)
                .await?;
            }
        }
    }

    tx.commit().await?;
    Ok(())
}

#[derive(sqlx::FromRow)]
struct OutboxRow {
    id: Uuid,
    payload: serde_json::Value,
    attempts: i32,
}
