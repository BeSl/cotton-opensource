use std::{
    collections::HashSet,
    sync::Arc,
    time::{Duration, Instant},
};

use axum::{
    extract::{
        ws::{Message, WebSocket},
        Query, State, WebSocketUpgrade,
    },
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Router,
};
use futures_util::{sink::SinkExt, stream::StreamExt};
use serde::Deserialize;
use tokio::sync::mpsc;
use uuid::Uuid;

use crate::{
    rate_limit::{is_allowed_for_headers, websocket_connect_policy},
    auth::verify_token,
    models::{CallEvent, TypingEvent, WsClientCommand, WsClientCommandKind, WsEvent, WsEventKind},
    AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new().route("/", get(ws_handler))
}

#[derive(Deserialize)]
struct WsQuery {
    token: String,
}

async fn ws_handler(
    ws: WebSocketUpgrade,
    Query(query): Query<WsQuery>,
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Response {
    if !origin_allowed(&state, &headers) {
        return StatusCode::FORBIDDEN.into_response();
    }

    let claims = match verify_token(&query.token, &state.config) {
        Ok(claims) => claims,
        Err(_) => return StatusCode::UNAUTHORIZED.into_response(),
    };

    let user_id = match Uuid::parse_str(&claims.sub) {
        Ok(user_id) => user_id,
        Err(_) => return StatusCode::UNAUTHORIZED.into_response(),
    };

    if !is_allowed_for_headers(
        &state.rate_limiter,
        &headers,
        websocket_connect_policy(state.config.ws_connect_rate_limit_per_minute),
    )
    .await
    {
        return StatusCode::TOO_MANY_REQUESTS.into_response();
    }

    ws.max_frame_size(state.config.ws_max_frame_size)
        .max_message_size(state.config.ws_max_message_size)
        .on_upgrade(move |socket| handle_socket(socket, state, user_id))
}

fn origin_allowed(state: &AppState, headers: &HeaderMap) -> bool {
    if state.config.ws_allowed_origins.is_empty() {
        return true;
    }

    // If no Origin header is present (e.g., from native apps), allow if desktop origins are configured
    let origin_header = headers.get(header::ORIGIN).and_then(|value| value.to_str().ok());
    
    match origin_header {
        Some(origin) => {
            state
                .config
                .ws_allowed_origins
                .iter()
                .any(|allowed| allowed == origin)
        }
        None => {
            // Allow connections without Origin header if any desktop origin is in the allowed list
            state
                .config
                .ws_allowed_origins
                .iter()
                .any(|allowed| allowed.starts_with("tauri://") || allowed.starts_with("http://tauri."))
        }
    }
}

pub(crate) async fn presence_recipient_ids(state: &AppState, user_id: Uuid) -> anyhow::Result<Vec<Uuid>> {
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

async fn handle_socket(socket: WebSocket, state: AppState, user_id: Uuid) {
    let (mut sender, mut receiver) = socket.split();
    let (tx, mut rx) = mpsc::unbounded_channel::<Arc<WsEvent>>();
    state.session_registry.register(user_id, tx).await;

    if let Ok(presence) = state.realtime_bus.set_presence(user_id, "online").await {
        let recipients = presence_recipient_ids(&state, user_id)
            .await
            .unwrap_or_else(|_| vec![user_id]);
        let _ = state
            .realtime_bus
            .publish_ephemeral(&WsEvent {
                kind: WsEventKind::PresenceUpdated,
                room_id: None,
                message_id: None,
                user_ids: recipients,
                room: None,
                message: None,
                reaction: None,
                receipt: None,
                typing: None,
                presence: Some(presence),
                call: None,
                voice: None,
            })
            .await;
    }

    let heartbeat_interval = Duration::from_secs(state.config.ws_heartbeat_interval_secs);
    let idle_timeout = Duration::from_secs(state.config.ws_idle_timeout_secs);
    let max_message_size = state.config.ws_max_message_size;
    let max_binary_size = state.config.ws_max_binary_size;

    let mut heartbeat = tokio::time::interval(heartbeat_interval);
    let mut last_seen = Instant::now();
    let mut active_voice_rooms = HashSet::new();

    loop {
        tokio::select! {
            maybe_event = rx.recv() => {
                match maybe_event {
                    Some(event) => {
                        let payload = match serde_json::to_string(&*event) {
                            Ok(payload) => payload,
                            Err(_) => continue,
                        };

                        if sender.send(Message::Text(payload.into())).await.is_err() {
                            break;
                        }
                    }
                    None => break,
                }
            }
            _ = heartbeat.tick() => {
                if last_seen.elapsed() > idle_timeout {
                    break;
                }

                if sender.send(Message::Ping(Vec::new().into())).await.is_err() {
                    break;
                }

                if let Ok(presence) = state.realtime_bus.set_presence(user_id, "online").await {
                    let recipients = presence_recipient_ids(&state, user_id).await.unwrap_or_else(|_| vec![user_id]);
                    let _ = state.realtime_bus.publish_ephemeral(&WsEvent {
                        kind: WsEventKind::PresenceUpdated,
                        room_id: None,
                        message_id: None,
                        user_ids: recipients,
                        room: None,
                        message: None,
                        reaction: None,
                        receipt: None,
                        typing: None,
                        presence: Some(presence),
                        call: None,
                        voice: None,
                    }).await;
                }
            }
            incoming = receiver.next() => {
                match incoming {
                    Some(Ok(Message::Text(text))) => {
                        last_seen = Instant::now();
                        if text.len() > max_message_size {
                            break;
                        }
                        if handle_client_message(&state, user_id, &text, &mut active_voice_rooms).await.is_err() {
                            break;
                        }
                    }
                    Some(Ok(Message::Binary(bytes))) => {
                        last_seen = Instant::now();
                        if bytes.len() > max_binary_size {
                            break;
                        }
                    }
                    Some(Ok(Message::Ping(_))) | Some(Ok(Message::Pong(_))) => {
                        last_seen = Instant::now();
                    }
                    Some(Ok(Message::Close(_))) | Some(Err(_)) | None => break,
                }
            }
        }
    }

    for room_id in active_voice_rooms {
        if let Ok(member_ids) = sqlx::query_scalar::<_, Uuid>(
            "SELECT user_id FROM room_members WHERE room_id = $1 AND user_id <> $2",
        )
        .bind(room_id)
        .bind(user_id)
        .fetch_all(&state.db)
        .await
        {
            if let Ok(voice) = state
                .realtime_bus
                .clear_voice_state(room_id, user_id, Some("disconnect"))
                .await
            {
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
        }
    }

    if let Ok(presence) = state.realtime_bus.clear_presence(user_id).await {
        let recipients = presence_recipient_ids(&state, user_id)
            .await
            .unwrap_or_else(|_| vec![user_id]);
        let _ = state
            .realtime_bus
            .publish_ephemeral(&WsEvent {
                kind: WsEventKind::PresenceUpdated,
                room_id: None,
                message_id: None,
                user_ids: recipients,
                room: None,
                message: None,
                reaction: None,
                receipt: None,
                typing: None,
                presence: Some(presence),
                call: None,
                voice: None,
            })
            .await;
    }
}

async fn handle_client_message(
    state: &AppState,
    user_id: Uuid,
    text: &str,
    active_voice_rooms: &mut HashSet<Uuid>,
) -> anyhow::Result<()> {
    let command: WsClientCommand = serde_json::from_str(text)?;
    command
        .validate()
        .map_err(|message| anyhow::anyhow!(message))?;

    if matches!(command.kind, WsClientCommandKind::Typing) {
        if let Some(typing) = command.typing {
            let is_member = sqlx::query_scalar::<_, bool>(
                "SELECT EXISTS(SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2)",
            )
            .bind(typing.room_id)
            .bind(user_id)
            .fetch_one(&state.db)
            .await?;

            if !is_member {
                anyhow::bail!("user is not a member of room");
            }

            let member_ids = sqlx::query_scalar::<_, Uuid>(
                "SELECT user_id FROM room_members WHERE room_id = $1 AND user_id <> $2",
            )
            .bind(typing.room_id)
            .bind(user_id)
            .fetch_all(&state.db)
            .await?;

            state
                .realtime_bus
                .publish_ephemeral(&WsEvent {
                    kind: WsEventKind::TypingUpdated,
                    room_id: Some(typing.room_id),
                    message_id: None,
                    user_ids: member_ids,
                    room: None,
                    message: None,
                    reaction: None,
                    receipt: None,
                    typing: Some(TypingEvent {
                        user_id,
                        room_id: typing.room_id,
                        is_typing: typing.is_typing,
                        activity: typing.activity,
                    }),
                    presence: None,
                    call: None,
                    voice: None,
                })
                .await?;
        }
    } else if matches!(command.kind, WsClientCommandKind::CallSignal) {
        if let Some(call) = command.call {
            let is_member = sqlx::query_scalar::<_, bool>(
                "SELECT EXISTS(SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2)",
            )
            .bind(call.room_id)
            .bind(user_id)
            .fetch_one(&state.db)
            .await?;

            if !is_member {
                anyhow::bail!("user is not a member of room");
            }

            let target_is_member = sqlx::query_scalar::<_, bool>(
                "SELECT EXISTS(SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2)",
            )
            .bind(call.room_id)
            .bind(call.target_user_id)
            .fetch_one(&state.db)
            .await?;

            if !target_is_member {
                anyhow::bail!("target user is not a member of room");
            }

            state
                .realtime_bus
                .publish_ephemeral(&WsEvent {
                    kind: WsEventKind::CallSignal,
                    room_id: Some(call.room_id),
                    message_id: None,
                    user_ids: vec![call.target_user_id],
                    room: None,
                    message: None,
                    reaction: None,
                    receipt: None,
                    typing: None,
                    presence: None,
                    call: Some(CallEvent {
                        room_id: call.room_id,
                        user_id,
                        target_user_id: Some(call.target_user_id),
                        action: call.action.unwrap_or_else(|| {
                            if call.sdp.is_some() {
                                "offer".to_string()
                            } else {
                                "ice".to_string()
                            }
                        }),
                        sdp: call.sdp,
                        candidate: call.candidate,
                        mid: call.mid,
                        mline_index: call.mline_index,
                        audio_only: call.audio_only.unwrap_or(true),
                        with_video: call.with_video.unwrap_or(false),
                        with_screen_share: call.with_screen_share.unwrap_or(false),
                    }),
                    voice: None,
                })
                .await?;
        }
    } else if matches!(command.kind, WsClientCommandKind::VoiceState) {
        if let Some(voice) = command.voice {
            let is_member = sqlx::query_scalar::<_, bool>(
                "SELECT EXISTS(SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2)",
            )
            .bind(voice.room_id)
            .bind(user_id)
            .fetch_one(&state.db)
            .await?;

            if !is_member {
                anyhow::bail!("user is not a member of room");
            }

            let member_ids = sqlx::query_scalar::<_, Uuid>(
                "SELECT user_id FROM room_members WHERE room_id = $1 AND user_id <> $2",
            )
            .bind(voice.room_id)
            .bind(user_id)
            .fetch_all(&state.db)
            .await?;

            let voice_event = if voice.joined {
                active_voice_rooms.insert(voice.room_id);
                state
                    .realtime_bus
                    .set_voice_state(
                        voice.room_id,
                        user_id,
                        voice.muted,
                        voice.preferred_input_id.clone(),
                        voice.video_enabled.unwrap_or(false),
                        voice.screen_share_enabled.unwrap_or(false),
                        Some("ws"),
                    )
                    .await?
            } else {
                active_voice_rooms.remove(&voice.room_id);
                state
                    .realtime_bus
                    .clear_voice_state(voice.room_id, user_id, Some("ws"))
                    .await?
            };

            state
                .realtime_bus
                .publish_ephemeral(&WsEvent {
                    kind: WsEventKind::VoiceUpdated,
                    room_id: Some(voice.room_id),
                    message_id: None,
                    user_ids: member_ids,
                    room: None,
                    message: None,
                    reaction: None,
                    receipt: None,
                    typing: None,
                    presence: None,
                    call: None,
                    voice: Some(voice_event),
                })
                .await?;

            tracing::info!(
                audit_event = "join_voice",
                user_id = %user_id,
                room_id = %voice.room_id,
                joined = voice.joined,
                muted = voice.muted,
                "audit"
            );
        }
    }

    Ok(())
}
