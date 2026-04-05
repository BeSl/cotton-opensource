use axum::{extract::{Path, State}, routing::{get, post}, Json, Router};
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    error::{AppError, Result},
    models::{CreateRoomRequest, Room},
    AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/", post(create_room).get(list_rooms))
        .route("/:room_id", get(get_room))
        .route("/:room_id/join", post(join_room))
}

async fn create_room(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Json(req): Json<CreateRoomRequest>,
) -> Result<Json<Room>> {
    let room_id = Uuid::new_v4();
    
    let room = sqlx::query_as::<_, Room>(
        r#"
        INSERT INTO rooms (id, name, topic, creator_id, is_direct)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *
        "#,
    )
    .bind(room_id)
    .bind(&req.name)
    .bind(&req.topic)
    .bind(user_id)
    .bind(req.is_direct)
    .fetch_one(&state.db)
    .await?;

    // Auto-join creator
    sqlx::query("INSERT INTO room_members (room_id, user_id) VALUES ($1, $2)")
        .bind(room_id)
        .bind(user_id)
        .execute(&state.db)
        .await?;

    Ok(Json(room))
}

async fn list_rooms(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
) -> Result<Json<Vec<Room>>> {
    let rooms = sqlx::query_as::<_, Room>(
        r#"
        SELECT r.* FROM rooms r
        INNER JOIN room_members rm ON r.id = rm.room_id
        WHERE rm.user_id = $1
        ORDER BY r.updated_at DESC
        "#,
    )
    .bind(user_id)
    .fetch_all(&state.db)
    .await?;

    Ok(Json(rooms))
}

async fn get_room(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path(room_id): Path<Uuid>,
) -> Result<Json<Room>> {
    let room = sqlx::query_as::<_, Room>(
        r#"
        SELECT r.* FROM rooms r
        INNER JOIN room_members rm ON r.id = rm.room_id
        WHERE r.id = $1 AND rm.user_id = $2
        "#,
    )
    .bind(room_id)
    .bind(user_id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Room not found".to_string()))?;

    Ok(Json(room))
}

async fn join_room(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path(room_id): Path<Uuid>,
) -> Result<Json<Room>> {
    // Check if room exists
    let room = sqlx::query_as::<_, Room>("SELECT * FROM rooms WHERE id = $1")
        .bind(room_id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Room not found".to_string()))?;

    // Join room
    sqlx::query("INSERT INTO room_members (room_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING")
        .bind(room_id)
        .bind(user_id)
        .execute(&state.db)
        .await?;

    Ok(Json(room))
}
