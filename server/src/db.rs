use sqlx::{migrate::Migrator, postgres::PgPoolOptions, PgPool};
use std::path::Path;
use uuid::Uuid;

static MIGRATOR: Migrator = sqlx::migrate!("./migrations");

pub async fn insert_audit_log(
    pool: &PgPool,
    user_id: Option<Uuid>,
    session_id: Option<Uuid>,
    event_type: &str,
    ip_address: Option<&str>,
    user_agent: Option<&str>,
    metadata: serde_json::Value,
) -> anyhow::Result<()> {
    sqlx::query(
        r#"
        INSERT INTO audit_logs (id, user_id, session_id, event_type, ip_address, user_agent, metadata)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        "#,
    )
    .bind(Uuid::new_v4())
    .bind(user_id)
    .bind(session_id)
    .bind(event_type)
    .bind(ip_address)
    .bind(user_agent)
    .bind(metadata)
    .execute(pool)
    .await?;

    Ok(())
}

pub async fn init_pool(database_url: &str) -> anyhow::Result<PgPool> {
    let pool = PgPoolOptions::new()
        .max_connections(50)
        .connect(database_url)
        .await?;

    Ok(pool)
}

pub async fn run_migrations(pool: &PgPool) -> anyhow::Result<()> {
    let migrations_path = Path::new(env!("CARGO_MANIFEST_DIR")).join("migrations");
    tracing::info!(path = %migrations_path.display(), "running sql migrations");
    MIGRATOR.run(pool).await?;

    tracing::info!("Database migrations completed");
    Ok(())
}
