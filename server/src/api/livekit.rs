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
    models::{LiveKitTokenResponse, Room, WsEvent, WsEventKind},
    AppState,
};

async fn audit_livekit_webhook(
    state: &AppState,
    headers: &HeaderMap,
    event_type: &'static str,
    metadata: serde_json::Value,
) {
    let ip_address = headers
        .get("x-forwarded-for")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.split(',').next())
        .or_else(|| headers.get("x-real-ip").and_then(|value| value.to_str().ok()))
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let user_agent = headers
        .get(axum::http::header::USER_AGENT)
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|value| !value.is_empty());

    let _ = crate::db::insert_audit_log(
        &state.db,
        None,
        None,
        event_type,
        ip_address,
        user_agent,
        metadata,
    )
    .await;
}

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
    let api_secret =
        state.config.livekit_api_secret.clone().ok_or_else(|| {
            AppError::BadRequest("LiveKit API secret is not configured".to_string())
        })?;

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
    if matches!(room.room_kind.as_str(), "server" | "server_text") {
        return Err(AppError::BadRequest(
            "LiveKit tokens can only be issued for direct chats, groups, or voice rooms"
                .to_string(),
        ));
    }

    let identity = user_id.to_string();
    let room_name = format!("cotton-room-{}", room.id);
    let grants = VideoGrants {
        room_join: true,
        room: room_name.clone(),
        can_publish: true,
        can_subscribe: true,
        can_publish_data: true,
        can_publish_sources: vec![
            "camera".to_string(),
            "microphone".to_string(),
            "screen_share".to_string(),
            "screen_share_audio".to_string(),
        ],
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
    let api_secret =
        state.config.livekit_api_secret.clone().ok_or_else(|| {
            AppError::BadRequest("LiveKit API secret is not configured".to_string())
        })?;

    let content_type = headers
        .get(axum::http::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .unwrap_or_default()
        .to_ascii_lowercase();
    if !content_type.starts_with("application/json") {
        audit_livekit_webhook(
            &state,
            &headers,
            "livekit.webhook_rejected",
            json!({ "reason": "invalid_content_type", "content_type": content_type }),
        )
        .await;
        return Err(AppError::BadRequest("LiveKit webhook must use application/json".to_string()));
    }
    if body.trim().is_empty() {
        audit_livekit_webhook(
            &state,
            &headers,
            "livekit.webhook_rejected",
            json!({ "reason": "empty_body" }),
        )
        .await;
        return Err(AppError::BadRequest("LiveKit webhook body is empty".to_string()));
    }
    if body.len() > 256 * 1024 {
        audit_livekit_webhook(
            &state,
            &headers,
            "livekit.webhook_rejected",
            json!({ "reason": "body_too_large", "bytes": body.len() }),
        )
        .await;
        return Err(AppError::BadRequest("LiveKit webhook body is too large".to_string()));
    }

    let authorization = headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .map(str::trim);
    let Some(authorization) = authorization else {
        audit_livekit_webhook(
            &state,
            &headers,
            "livekit.webhook_rejected",
            json!({ "reason": "missing_authorization" }),
        )
        .await;
        return Err(AppError::Auth("Missing LiveKit webhook authorization".to_string()));
    };

    let auth_token = authorization
        .strip_prefix("Bearer ")
        .or_else(|| authorization.strip_prefix("bearer "))
        .unwrap_or(authorization);

    if auth_token.is_empty() {
        audit_livekit_webhook(
            &state,
            &headers,
            "livekit.webhook_rejected",
            json!({ "reason": "empty_authorization" }),
        )
        .await;
        return Err(AppError::Auth("Missing LiveKit webhook authorization".to_string()));
    }

    let receiver = WebhookReceiver::new(TokenVerifier::with_api_key(&api_key, &api_secret));
    let event = receiver
        .receive(&body, auth_token)
        .map_err(|error| AppError::Auth(format!("Invalid LiveKit webhook: {error}")));
    let event = match event {
        Ok(event) => event,
        Err(error) => {
            audit_livekit_webhook(
                &state,
                &headers,
                "livekit.webhook_rejected",
                json!({ "reason": "invalid_signature" }),
            )
            .await;
            return Err(error);
        }
    };

    tracing::info!(
        event = ?event.event,
        room = ?event.room,
        participant = ?event.participant,
        "received LiveKit webhook"
    );

    if let (Some(room), Some(participant)) = (event.room.as_ref(), event.participant.as_ref()) {
        if let Some(room_id) = room
            .name
            .strip_prefix("cotton-room-")
            .and_then(|value| Uuid::parse_str(value).ok())
        {
            if let Ok(user_id) = Uuid::parse_str(&participant.identity) {
                let member_ids = sqlx::query_scalar::<_, Uuid>(
                    "SELECT user_id FROM room_members WHERE room_id = $1 AND user_id <> $2",
                )
                .bind(room_id)
                .bind(user_id)
                .fetch_all(&state.db)
                .await
                .unwrap_or_default();

                let event_name = event.event.as_str();
                let voice = match event_name {
                    "participant_joined" => state
                        .realtime_bus
                        .set_voice_state(room_id, user_id, false, None, false, false, Some("livekit"))
                        .await
                        .ok(),
                    "participant_left" => state
                        .realtime_bus
                        .clear_voice_state(room_id, user_id, Some("livekit"))
                        .await
                        .ok(),
                    _ => None,
                };

                if let Some(voice) = voice {
                    let _ = state
                        .realtime_bus
                        .publish_ephemeral(&WsEvent {
                            kind: WsEventKind::VoiceUpdated,
                            room_id: Some(room_id),
                            message_id: None,
                            user_ids: member_ids,
                            room: None,
                            message: None,
                            reaction: None,
                            receipt: None,
                            typing: None,
                            presence: None,
                            call: None,
                            voice: Some(voice),
                        })
                        .await;
                }
            } else {
                audit_livekit_webhook(
                    &state,
                    &headers,
                    "livekit.webhook_rejected",
                    json!({
                        "reason": "invalid_participant_identity",
                        "participant_identity": participant.identity,
                        "room_name": room.name,
                        "event": event.event.as_str(),
                    }),
                )
                .await;
            }
        } else {
            audit_livekit_webhook(
                &state,
                &headers,
                "livekit.webhook_rejected",
                json!({
                    "reason": "invalid_room_name",
                    "room_name": room.name,
                    "event": event.event.as_str(),
                }),
            )
            .await;
        }
    }

    audit_livekit_webhook(
        &state,
        &headers,
        "livekit.webhook_received",
        json!({
            "event": event.event.as_str(),
            "room_name": event.room.as_ref().map(|room| room.name.as_str()),
            "participant_identity": event.participant.as_ref().map(|participant| participant.identity.as_str()),
        }),
    )
    .await;

    Ok(Json(json!({ "ok": true })))
}
