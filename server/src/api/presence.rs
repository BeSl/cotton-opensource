use axum::{extract::State, Json, Router, routing::get};
use serde::Serialize;
use std::collections::HashMap;
use uuid::Uuid;

use crate::{auth::AuthUser, AppState};

async fn presence_recipient_ids(state: &AppState, user_id: Uuid) -> anyhow::Result<Vec<Uuid>> {
    let mut recipients = sqlx::query_scalar::<_, Uuid>(
        r#"
        SELECT DISTINCT rm2.user_id
        FROM room_members rm1
        JOIN room_members rm2 ON rm1.room_id = rm2.room_id
        WHERE rm1.user_id = $1
          AND rm2.user_id <> $1
        "#,
    )
    .bind(user_id)
    .fetch_all(&state.db)
    .await?;

    recipients.push(user_id);
    recipients.sort_unstable();
    recipients.dedup();
    Ok(recipients)
}

pub fn routes() -> Router<AppState> {
    Router::new().route("/", get(get_presence_snapshot))
}

#[derive(Serialize)]
struct PresenceSnapshotResponse {
    presence_by_user_id: HashMap<Uuid, crate::models::PresenceEvent>,
}

async fn get_presence_snapshot(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
) -> Json<PresenceSnapshotResponse> {
    let recipient_ids = presence_recipient_ids(&state, user_id)
        .await
        .unwrap_or_else(|_| vec![user_id]);

    let mut presence_by_user_id = HashMap::new();
    for recipient_id in recipient_ids {
        if let Ok(Some(presence)) = state.realtime_bus.get_presence(recipient_id).await {
            presence_by_user_id.insert(recipient_id, presence);
        }
    }

    Json(PresenceSnapshotResponse { presence_by_user_id })
}
