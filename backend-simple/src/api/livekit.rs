use axum::{
    extract::{Path, State},
    http::HeaderMap,
    routing::post,
    Json, Router,
};
use livekit_api::{
    access_token::{AccessToken, TokenVerifier, VideoGrants},
    webhooks::WebhookReceiver,
};
use serde_json::json;
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    error::{AppError, Result},
    models::{LiveKitTokenResponse, Room},
    AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/rooms/{room_id}/token", post(create_room_token))
        .route("/webhook", post(livekit_webhook))
}

async fn create_room_token(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path(room_id): Path<Uuid>,
) -> Result<Json<LiveKitTokenResponse>> {
    let livekit_url = state
        .config
        .livekit_url
        .clone()
        .ok_or_else(|| AppError::BadRequest("LiveKit is not configured".to_string()))?;
    let api_key = state
        .config
        .livekit_api_key
        .clone()
        .ok_or_else(|| AppError::BadRequest("LiveKit API key is not configured".to_string()))?;
    let api_secret = state
        .config
        .livekit_api_secret
        .clone()
        .ok_or_else(|| AppError::BadRequest("LiveKit API secret is not configured".to_string()))?;

    let room = sqlx::query_as::<_, Room>("SELECT * FROM rooms WHERE id = $1")
        .bind(room_id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Room not found".to_string()))?;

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

    let identity = user_id.to_string();
    let room_name = format!("cotton-room-{}", room.id);
    let grants = VideoGrants {
        room_join: true,
        room: room_name.clone(),
        can_publish: true,
        can_subscribe: true,
        can_publish_data: true,
        ..Default::default()
    };

    let token = AccessToken::with_api_key(&api_key, &api_secret)
        .with_identity(&identity)
        .with_name(&room.name)
        .with_grants(grants)
        .to_jwt()
        .map_err(|_| AppError::Internal)?;

    tracing::info!(
        audit_event = "create_livekit_token",
        user_id = %user_id,
        room_id = %room_id,
        room_name = %room_name,
        "audit"
    );

    Ok(Json(LiveKitTokenResponse {
        url: livekit_url,
        token,
        room_name,
    }))
}

async fn livekit_webhook(
    State(state): State<AppState>,
    headers: HeaderMap,
    body: String,
) -> Result<Json<serde_json::Value>> {
    let api_key = state
        .config
        .livekit_api_key
        .clone()
        .ok_or_else(|| AppError::BadRequest("LiveKit API key is not configured".to_string()))?;
    let api_secret = state
        .config
        .livekit_api_secret
        .clone()
        .ok_or_else(|| AppError::BadRequest("LiveKit API secret is not configured".to_string()))?;

    let authorization = headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .ok_or_else(|| AppError::Auth("Missing LiveKit webhook authorization".to_string()))?;

    let auth_token = authorization
        .strip_prefix("Bearer ")
        .or_else(|| authorization.strip_prefix("bearer "))
        .unwrap_or(authorization);

    let receiver = WebhookReceiver::new(TokenVerifier::with_api_key(&api_key, &api_secret));
    let event = receiver
        .receive(&body, auth_token)
        .map_err(|error| AppError::Auth(format!("Invalid LiveKit webhook: {error}")))?;

    tracing::info!(
        event = ?event.event,
        room = ?event.room,
        participant = ?event.participant,
        "received LiveKit webhook"
    );

    Ok(Json(json!({ "ok": true })))
}
