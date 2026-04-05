use axum::{extract::{Path, Query, State}, routing::{get, post}, Json, Router};
use serde::Deserialize;
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    error::{AppError, Result},
    models::{Message, SendMessageRequest},
    AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/:room_id", post(send_message).get(get_messages))
}

#[derive(Deserialize)]
struct MessageQuery {
    #[serde(default = "default_limit")]
    limit: i64,
    #[serde(default)]
    before: Option<Uuid>,
}

fn default_limit() -> i64 {
    50
}

async fn send_message(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path(room_id): Path<Uuid>,
    Json(req): Json<SendMessageRequest>,
) -> Result<Json<Message>> {
    // Check if user is member of room
    let is_member = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2)",
    )
    .bind(room_id)
    .bind(user_id)
    .fetch_one(&state.db)
    .await?;

    if !is_member {
        return Err(AppError::Auth("Not a member of this room".to_string()));
    }

    let message_id = Uuid::new_v4();
    let message = sqlx::query_as::<_, Message>(
        r#"
        INSERT INTO messages (id, room_id, sender_id, content, message_type)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *
        "#,
    )
    .bind(message_id)
    .bind(room_id)
    .bind(user_id)
    .bind(&req.content)
    .bind(req.message_type.as_deref().unwrap_or("text"))
    .fetch_one(&state.db)
    .await?;

    Ok(Json(message))
}

async fn get_messages(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path(room_id): Path<Uuid>,
    Query(query): Query<MessageQuery>,
) -> Result<Json<Vec<Message>>> {
    // Check if user is member of room
    let is_member = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2)",
    )
    .bind(room_id)
    .bind(user_id)
    .fetch_one(&state.db)
    .await?;

    if !is_member {
        return Err(AppError::Auth("Not a member of this room".to_string()));
    }

    let messages = if let Some(before_id) = query.before {
        sqlx::query_as::<_, Message>(
            r#"
            SELECT * FROM messages
            WHERE room_id = $1 AND id < $2
            ORDER BY created_at DESC
            LIMIT $3
            "#,
        )
        .bind(room_id)
        .bind(before_id)
        .bind(query.limit)
        .fetch_all(&state.db)
        .await?
    } else {
        sqlx::query_as::<_, Message>(
            r#"
            SELECT * FROM messages
            WHERE room_id = $1
            ORDER BY created_at DESC
            LIMIT $2
            "#,
        )
        .bind(room_id)
        .bind(query.limit)
        .fetch_all(&state.db)
        .await?
    };

    Ok(Json(messages))
}
