use axum::{
    extract::{Path, Query, State},
    http::HeaderMap,
    routing::{get, post},
    Json, Router,
};
use serde::Deserialize;
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    error::{AppError, Result},
    idempotency::{extract_idempotency_key, load_idempotent_response, store_idempotent_response},
    models::{
        AddRoomMembersRequest, CreateDirectRoomRequest, CreateRoomRequest, Room, RoomSummary,
        SetRoomPinnedRequest, UpdateRoomRequest, WsEvent, WsEventKind,
    },
    AppState,
};

#[path = "rooms_events.rs"]
mod rooms_events;
#[path = "rooms_queries.rs"]
mod rooms_queries;

use self::rooms_events::{
    enqueue_room_event_in_tx, enqueue_room_event_with_participants_in_tx,
    log_room_event_publish_failure, publish_room_event,
};
use self::rooms_queries::{
    fetch_room_participants_for_rooms_with_executor, fetch_room_summaries,
    fetch_room_summary_for_user, fetch_server_channel_ids, invalidate_room_summary_cache,
};
pub(crate) use self::rooms_events::publish_room_updated_event;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/", post(create_room).get(list_rooms))
        .route("/direct", post(create_direct_room))
        .route(
            "/{room_id}",
            get(get_room).patch(update_room).delete(delete_room),
        )
        .route(
            "/{room_id}/pin",
            post(set_room_pinned).patch(set_room_pinned),
        )
        .route("/{room_id}/members", post(add_room_members))
        .route("/{room_id}/join", post(join_room))
}

#[derive(Deserialize)]
struct RoomQuery {
    #[serde(default)]
    q: Option<String>,
}

async fn create_room(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    headers: HeaderMap,
    Json(req): Json<CreateRoomRequest>,
) -> Result<Json<RoomSummary>> {
    let idempotency_key = extract_idempotency_key(&headers)?;
    if let Some(existing) = load_idempotent_response::<RoomSummary>(
        &state,
        user_id,
        "create_room",
        idempotency_key.as_deref(),
    )
    .await?
    {
        return Ok(Json(existing));
    }
    let name = req.name.trim();
    if name.is_empty() {
        return Err(AppError::BadRequest("Room name is required".to_string()));
    }
    let room_kind = req
        .room_kind
        .as_deref()
        .unwrap_or(if req.is_direct { "dm" } else { "group" });
    let server_id = req.server_id;
    let icon_url = req
        .icon_url
        .as_ref()
        .map(|value| value.trim())
        .filter(|value| !value.is_empty());

    if req.is_direct && room_kind != "dm" {
        return Err(AppError::BadRequest(
            "Direct chats must use dm room kind".to_string(),
        ));
    }

    if !matches!(
        room_kind,
        "group" | "server" | "server_text" | "server_voice" | "dm"
    ) {
        return Err(AppError::BadRequest("Unsupported room kind".to_string()));
    }

    if matches!(room_kind, "server_text" | "server_voice") && server_id.is_none() {
        return Err(AppError::BadRequest(
            "Server channels require server_id".to_string(),
        ));
    }

    let room_id = Uuid::new_v4();
    let mut member_ids = req.member_ids.unwrap_or_default();
    member_ids.retain(|member_id| *member_id != user_id);
    member_ids.sort_unstable();
    member_ids.dedup();

    let mut tx = state.db.begin().await?;

    let inherited_member_ids = if let Some(parent_server_id) = server_id {
        let parent_server = sqlx::query_as::<_, Room>("SELECT * FROM rooms WHERE id = $1")
            .bind(parent_server_id)
            .fetch_optional(&mut *tx)
            .await?
            .ok_or_else(|| AppError::NotFound("Parent server not found".to_string()))?;

        if parent_server.room_kind != "server" {
            return Err(AppError::BadRequest(
                "Channels can only be created inside a server".to_string(),
            ));
        }
        if parent_server.creator_id != user_id {
            return Err(AppError::Auth(
                "Only the server creator can create channels".to_string(),
            ));
        }

        sqlx::query_scalar::<_, Uuid>("SELECT user_id FROM room_members WHERE room_id = $1")
            .bind(parent_server_id)
            .fetch_all(&mut *tx)
            .await?
    } else {
        Vec::new()
    };

    sqlx::query_as::<_, Room>(
        r#"
        INSERT INTO rooms (id, name, topic, creator_id, is_direct)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *
        "#,
    )
    .bind(room_id)
    .bind(name)
    .bind(
        req.topic
            .as_ref()
            .map(|topic| topic.trim())
            .filter(|topic| !topic.is_empty()),
    )
    .bind(user_id)
    .bind(req.is_direct)
    .fetch_one(&mut *tx)
    .await?;

    let position = if let Some(parent_server_id) = server_id {
        sqlx::query_scalar::<_, i32>(
            "SELECT COALESCE(MAX(position), 0) + 1 FROM rooms WHERE server_id = $1",
        )
        .bind(parent_server_id)
        .fetch_one(&mut *tx)
        .await?
    } else {
        0
    };

    sqlx::query(
        r#"
        UPDATE rooms
        SET room_kind = $2,
            server_id = $3,
            position = $4,
            icon_url = $5
        WHERE id = $1
        "#,
    )
    .bind(room_id)
    .bind(room_kind)
    .bind(server_id)
    .bind(position)
    .bind(icon_url)
    .execute(&mut *tx)
    .await?;

    let mut broadcast_user_ids = if !inherited_member_ids.is_empty() {
        inherited_member_ids.clone()
    } else {
        vec![user_id]
    };
    sqlx::query("INSERT INTO room_members (room_id, user_id, last_read_at) VALUES ($1, $2, NOW())")
        .bind(room_id)
        .bind(user_id)
        .execute(&mut *tx)
        .await?;

    for member_id in member_ids {
        sqlx::query(
            "INSERT INTO room_members (room_id, user_id, last_read_at) VALUES ($1, $2, NULL) ON CONFLICT (room_id, user_id) DO NOTHING",
        )
        .bind(room_id)
        .bind(member_id)
        .execute(&mut *tx)
        .await?;
        broadcast_user_ids.push(member_id);
    }

    for member_id in inherited_member_ids {
        if member_id == user_id {
            continue;
        }
        sqlx::query(
            "INSERT INTO room_members (room_id, user_id, last_read_at) VALUES ($1, $2, NULL) ON CONFLICT (room_id, user_id) DO NOTHING",
        )
        .bind(room_id)
        .bind(member_id)
        .execute(&mut *tx)
        .await?;
    }

    broadcast_user_ids.sort_unstable();
    broadcast_user_ids.dedup();

    let mut created_child_room_ids = Vec::new();
    if room_kind == "server" {
        let general_channel_id = Uuid::new_v4();
        let voice_channel_id = Uuid::new_v4();
        created_child_room_ids.extend([general_channel_id, voice_channel_id]);

        sqlx::query(
            r#"
            INSERT INTO rooms (id, name, topic, creator_id, is_direct, room_kind, server_id, position, icon_url)
            VALUES
                ($1, 'general', 'Main text channel', $3, FALSE, 'server_text', $2, 1, NULL),
                ($4, 'Lobby', 'Drop in voice room', $3, FALSE, 'server_voice', $2, 2, NULL)
            "#,
        )
        .bind(general_channel_id)
        .bind(room_id)
        .bind(user_id)
        .bind(voice_channel_id)
        .execute(&mut *tx)
        .await?;

        let member_targets: Vec<Uuid> = broadcast_user_ids.clone();
        for child_room_id in [general_channel_id, voice_channel_id] {
            for member_id in &member_targets {
                sqlx::query(
                    "INSERT INTO room_members (room_id, user_id, last_read_at) VALUES ($1, $2, NULL) ON CONFLICT (room_id, user_id) DO NOTHING",
                )
                .bind(child_room_id)
                .bind(member_id)
                .execute(&mut *tx)
                .await?;
            }
        }
    }

    if let Err(err) = enqueue_room_event_in_tx(&mut tx, "chat.created", room_id, &broadcast_user_ids).await {
        log_room_event_publish_failure("create_room", room_id, &err);
    }
    if room_kind == "server" {
        let child_participants =
            fetch_room_participants_for_rooms_with_executor(&mut *tx, &created_child_room_ids).await?;
        for child_room_id in created_child_room_ids {
            let participants = child_participants
                .get(&child_room_id)
                .cloned()
                .unwrap_or_default();
            if let Err(err) = enqueue_room_event_with_participants_in_tx(
                &mut tx,
                "chat.created",
                child_room_id,
                &broadcast_user_ids,
                participants,
            )
            .await
            {
                log_room_event_publish_failure("create_room_child", child_room_id, &err);
            }
        }
    }
    tx.commit().await?;
    invalidate_room_summary_cache().await;
    let response = fetch_room_summary_for_user(&state, user_id, room_id).await?;
    store_idempotent_response(
        &state,
        user_id,
        "create_room",
        idempotency_key.as_deref(),
        &response,
    )
    .await?;
    Ok(Json(response))
}

async fn list_rooms(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Query(query): Query<RoomQuery>,
) -> Result<Json<Vec<RoomSummary>>> {
    Ok(Json(
        fetch_room_summaries(&state, user_id, query.q.as_deref()).await?,
    ))
}

async fn get_room(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path(room_id): Path<Uuid>,
) -> Result<Json<RoomSummary>> {
    Ok(Json(
        fetch_room_summary_for_user(&state, user_id, room_id).await?,
    ))
}

async fn create_direct_room(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    headers: HeaderMap,
    Json(req): Json<CreateDirectRoomRequest>,
) -> Result<Json<RoomSummary>> {
    let idempotency_key = extract_idempotency_key(&headers)?;
    if let Some(existing) = load_idempotent_response::<RoomSummary>(
        &state,
        user_id,
        "create_direct_room",
        idempotency_key.as_deref(),
    )
    .await?
    {
        return Ok(Json(existing));
    }
    if req.user_id == user_id {
        return Err(AppError::BadRequest(
            "Cannot create a direct chat with yourself".to_string(),
        ));
    }

    let target_exists =
        sqlx::query_scalar::<_, bool>("SELECT EXISTS(SELECT 1 FROM users WHERE id = $1)")
            .bind(req.user_id)
            .fetch_one(&state.db)
            .await?;

    if !target_exists {
        return Err(AppError::NotFound("User not found".to_string()));
    }

    let existing_room_id = sqlx::query_scalar::<_, Uuid>(
        r#"
        SELECT r.id
        FROM rooms r
        INNER JOIN room_members rm1 ON rm1.room_id = r.id AND rm1.user_id = $1
        INNER JOIN room_members rm2 ON rm2.room_id = r.id AND rm2.user_id = $2
        WHERE r.is_direct = TRUE
          AND (SELECT COUNT(*) FROM room_members rm WHERE rm.room_id = r.id) = 2
        LIMIT 1
        "#,
    )
    .bind(user_id)
    .bind(req.user_id)
    .fetch_optional(&state.db)
    .await?;

    let room_id = if let Some(room_id) = existing_room_id {
        room_id
    } else {
        let room_id = Uuid::new_v4();
        let mut tx = state.db.begin().await?;

        sqlx::query(
            r#"
            INSERT INTO rooms (id, name, topic, creator_id, is_direct)
            VALUES ($1, 'Direct chat', NULL, $2, TRUE)
            "#,
        )
        .bind(room_id)
        .bind(user_id)
        .execute(&mut *tx)
        .await?;

        sqlx::query("UPDATE rooms SET room_kind = 'dm', position = 0 WHERE id = $1")
            .bind(room_id)
            .execute(&mut *tx)
            .await?;

        sqlx::query(
            r#"
            INSERT INTO room_members (room_id, user_id, last_read_at)
            VALUES ($1, $2, NOW()), ($1, $3, NULL)
            "#,
        )
        .bind(room_id)
        .bind(user_id)
        .bind(req.user_id)
        .execute(&mut *tx)
        .await?;

        if let Err(err) = enqueue_room_event_in_tx(&mut tx, "chat.created", room_id, &[user_id, req.user_id]).await {
            log_room_event_publish_failure("create_direct_room", room_id, &err);
        }
        tx.commit().await?;
        room_id
    };

    invalidate_room_summary_cache().await;
    let room = fetch_room_summary_for_user(&state, user_id, room_id).await?;
    store_idempotent_response(
        &state,
        user_id,
        "create_direct_room",
        idempotency_key.as_deref(),
        &room,
    )
    .await?;

    Ok(Json(room))
}

async fn join_room(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path(room_id): Path<Uuid>,
) -> Result<Json<Room>> {
    let room = sqlx::query_as::<_, Room>("SELECT * FROM rooms WHERE id = $1")
        .bind(room_id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Room not found".to_string()))?;

    if room.is_direct {
        return Err(AppError::BadRequest(
            "Direct chats cannot be joined".to_string(),
        ));
    }
    if room.server_id.is_some() {
        return Err(AppError::BadRequest(
            "Join the parent server instead of an individual channel".to_string(),
        ));
    }

    let mut tx = state.db.begin().await?;

    sqlx::query(
        "INSERT INTO room_members (room_id, user_id, last_read_at) VALUES ($1, $2, NOW()) ON CONFLICT (room_id, user_id) DO NOTHING",
    )
    .bind(room_id)
    .bind(user_id)
    .execute(&mut *tx)
    .await?;

    if room.room_kind == "server" {
        for child_room_id in fetch_server_channel_ids(&state, room_id).await? {
            sqlx::query(
                "INSERT INTO room_members (room_id, user_id, last_read_at) VALUES ($1, $2, NOW()) ON CONFLICT (room_id, user_id) DO NOTHING",
            )
            .bind(child_room_id)
            .bind(user_id)
            .execute(&mut *tx)
            .await?;
        }
    }

    tx.commit().await?;
    invalidate_room_summary_cache().await;

    Ok(Json(room))
}

async fn update_room(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    headers: HeaderMap,
    Path(room_id): Path<Uuid>,
    Json(req): Json<UpdateRoomRequest>,
) -> Result<Json<RoomSummary>> {
    let idempotency_key = extract_idempotency_key(&headers)?;
    if let Some(existing) = load_idempotent_response::<RoomSummary>(
        &state,
        user_id,
        "update_room",
        idempotency_key.as_deref(),
    )
    .await?
    {
        return Ok(Json(existing));
    }
    let room = sqlx::query_as::<_, Room>("SELECT * FROM rooms WHERE id = $1")
        .bind(room_id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Chat not found".to_string()))?;

    if room.server_id.is_some() {
        let parent_creator_id =
            sqlx::query_scalar::<_, Uuid>("SELECT creator_id FROM rooms WHERE id = $1")
                .bind(room.server_id)
                .fetch_one(&state.db)
                .await?;
        if parent_creator_id != user_id {
            return Err(AppError::Auth(
                "Only the server creator can edit channels".to_string(),
            ));
        }
    } else if room.creator_id != user_id {
        return Err(AppError::Auth(
            "Only the chat creator can edit it".to_string(),
        ));
    }

    let name = req
        .name
        .as_ref()
        .map(|value| value.trim())
        .filter(|value| !value.is_empty());
    let topic = req
        .topic
        .as_ref()
        .map(|value| value.trim())
        .filter(|value| !value.is_empty());
    let icon_url = req
        .icon_url
        .as_ref()
        .map(|value| value.trim())
        .filter(|value| !value.is_empty());

    if name.is_none() && topic.is_none() && icon_url.is_none() {
        return Err(AppError::BadRequest(
            "At least one non-empty room field must be provided".to_string(),
        ));
    }

    let mut tx = state.db.begin().await?;
    sqlx::query(
        r#"
        UPDATE rooms
        SET name = COALESCE($2, name),
            topic = $3,
            icon_url = COALESCE($4, icon_url),
            updated_at = NOW()
        WHERE id = $1
        "#,
    )
    .bind(room_id)
    .bind(name)
    .bind(topic)
    .bind(icon_url)
    .execute(&mut *tx)
    .await?;
    let member_ids =
        sqlx::query_scalar::<_, Uuid>("SELECT user_id FROM room_members WHERE room_id = $1")
            .bind(room_id)
            .fetch_all(&mut *tx)
            .await?;
    if let Err(err) = enqueue_room_event_in_tx(&mut tx, "chat.updated", room_id, &member_ids).await {
        log_room_event_publish_failure("update_room", room_id, &err);
    }
    tx.commit().await?;

    invalidate_room_summary_cache().await;
    let summary = fetch_room_summary_for_user(&state, user_id, room_id).await?;
    store_idempotent_response(
        &state,
        user_id,
        "update_room",
        idempotency_key.as_deref(),
        &summary,
    )
    .await?;

    Ok(Json(summary))
}

async fn set_room_pinned(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path(room_id): Path<Uuid>,
    Json(req): Json<SetRoomPinnedRequest>,
) -> Result<Json<RoomSummary>> {
    let exists = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2)",
    )
    .bind(room_id)
    .bind(user_id)
    .fetch_one(&state.db)
    .await?;

    if !exists {
        return Err(AppError::NotFound("Chat not found".to_string()));
    }

    sqlx::query(
        r#"
        UPDATE room_members
        SET pinned_at = CASE WHEN $3 THEN NOW() ELSE NULL END
        WHERE room_id = $1 AND user_id = $2
        "#,
    )
    .bind(room_id)
    .bind(user_id)
    .bind(req.pinned)
    .execute(&state.db)
    .await?;

    invalidate_room_summary_cache().await;
    let summary = fetch_room_summary_for_user(&state, user_id, room_id).await?;
    if let Err(err) = publish_room_event(&state, "chat.updated", room_id, &[user_id]).await {
        log_room_event_publish_failure("set_room_pinned", room_id, &err);
    }
    Ok(Json(summary))
}

async fn delete_room(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path(room_id): Path<Uuid>,
) -> Result<Json<serde_json::Value>> {
    let room = sqlx::query_as::<_, Room>("SELECT * FROM rooms WHERE id = $1")
        .bind(room_id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Chat not found".to_string()))?;

    let member_ids =
        sqlx::query_scalar::<_, Uuid>("SELECT user_id FROM room_members WHERE room_id = $1")
            .bind(room_id)
            .fetch_all(&state.db)
            .await?;
    let affected_room_ids = sqlx::query_scalar::<_, Uuid>(
        "SELECT id FROM rooms WHERE id = $1 OR server_id = $1 ORDER BY created_at ASC",
    )
    .bind(room_id)
    .fetch_all(&state.db)
    .await?;

    if member_ids.is_empty() || !member_ids.contains(&user_id) {
        return Err(AppError::NotFound("Chat not found".to_string()));
    }

    if room.server_id.is_some() && room.creator_id != user_id {
        return Err(AppError::BadRequest(
            "Channel membership is managed by the parent server".to_string(),
        ));
    }

    if room.is_direct || room.creator_id != user_id {
        let rooms_to_leave = if room.room_kind == "server" {
            let mut ids = vec![room_id];
            ids.extend(fetch_server_channel_ids(&state, room_id).await?);
            ids
        } else {
            vec![room_id]
        };

        for target_room_id in &rooms_to_leave {
            sqlx::query("DELETE FROM room_members WHERE room_id = $1 AND user_id = $2")
                .bind(target_room_id)
                .bind(user_id)
                .execute(&state.db)
                .await?;
        }

        let remaining_members =
            sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM room_members WHERE room_id = $1")
                .bind(room_id)
                .fetch_one(&state.db)
                .await?;

        if remaining_members == 0 {
            sqlx::query("DELETE FROM rooms WHERE id = $1")
                .bind(room_id)
                .execute(&state.db)
                .await?;
        }

        for affected_room_id in affected_room_ids {
            crate::outbox::enqueue_event(
                &state.db,
                &WsEvent {
                    kind: WsEventKind::ChatDeleted,
                    room_id: Some(affected_room_id),
                    message_id: None,
                    user_ids: vec![user_id],
                    room: None,
                    message: None,
                    reaction: None,
                    receipt: None,
                    typing: None,
                    presence: None,
                    call: None,
                    voice: None,
                },
            )
            .await?;
        }
    } else if room.room_kind == "server" {
        let mut tx = state.db.begin().await?;
        let child_room_ids = fetch_server_channel_ids(&state, room_id).await?;
        let mut rooms_to_delete = Vec::with_capacity(child_room_ids.len() + 1);
        rooms_to_delete.push(room_id);
        rooms_to_delete.extend(child_room_ids.iter().copied());

        for target_room_id in &rooms_to_delete {
            sqlx::query("DELETE FROM room_members WHERE room_id = $1")
                .bind(target_room_id)
                .execute(&mut *tx)
                .await?;
            sqlx::query("DELETE FROM messages WHERE room_id = $1")
                .bind(target_room_id)
                .execute(&mut *tx)
                .await?;
            sqlx::query("DELETE FROM rooms WHERE id = $1")
                .bind(target_room_id)
                .execute(&mut *tx)
                .await?;
        }

        tx.commit().await?;

        for affected_room_id in rooms_to_delete {
            if let Err(err) = crate::outbox::enqueue_event(
                &state.db,
                &WsEvent {
                    kind: WsEventKind::ChatDeleted,
                    room_id: Some(affected_room_id),
                    message_id: None,
                    user_ids: member_ids.clone(),
                    room: None,
                    message: None,
                    reaction: None,
                    receipt: None,
                    typing: None,
                    presence: None,
                    call: None,
                    voice: None,
                },
            )
            .await {
                log_room_event_publish_failure("delete_room_server", affected_room_id, &AppError::Internal);
                tracing::warn!(error = ?err, "room delete event publish failed");
            }
        }
    } else {
        sqlx::query("DELETE FROM rooms WHERE id = $1")
            .bind(room_id)
            .execute(&state.db)
            .await?;

        for affected_room_id in affected_room_ids {
            if let Err(err) = crate::outbox::enqueue_event(
                &state.db,
                &WsEvent {
                    kind: WsEventKind::ChatDeleted,
                    room_id: Some(affected_room_id),
                    message_id: None,
                    user_ids: member_ids.clone(),
                    room: None,
                    message: None,
                    reaction: None,
                    receipt: None,
                    typing: None,
                    presence: None,
                    call: None,
                    voice: None,
                },
            )
            .await {
                log_room_event_publish_failure("delete_room", affected_room_id, &AppError::Internal);
                tracing::warn!(error = ?err, "room delete event publish failed");
            }
        }
    }

    invalidate_room_summary_cache().await;
    Ok(Json(serde_json::json!({ "ok": true, "room_id": room_id })))
}

async fn add_room_members(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    headers: HeaderMap,
    Path(room_id): Path<Uuid>,
    Json(req): Json<AddRoomMembersRequest>,
) -> Result<Json<RoomSummary>> {
    let idempotency_key = extract_idempotency_key(&headers)?;
    if let Some(existing) = load_idempotent_response::<RoomSummary>(
        &state,
        user_id,
        "add_room_members",
        idempotency_key.as_deref(),
    )
    .await?
    {
        return Ok(Json(existing));
    }
    let room = sqlx::query_as::<_, Room>("SELECT * FROM rooms WHERE id = $1")
        .bind(room_id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Chat not found".to_string()))?;

    if room.is_direct {
        return Err(AppError::BadRequest(
            "Cannot add members to a direct chat".to_string(),
        ));
    }
    if room.server_id.is_some() {
        return Err(AppError::BadRequest(
            "Add members through the parent server".to_string(),
        ));
    }

    if room.creator_id != user_id {
        return Err(AppError::Auth(
            "Only the chat creator can add members".to_string(),
        ));
    }

    let mut member_ids = req.member_ids;
    member_ids.retain(|member_id| *member_id != user_id);
    member_ids.sort_unstable();
    member_ids.dedup();

    if member_ids.is_empty() {
        return Err(AppError::BadRequest(
            "At least one distinct non-self member must be provided".to_string(),
        ));
    }

    let mut tx = state.db.begin().await?;
    let child_channel_ids = if room.room_kind == "server" {
        sqlx::query_scalar::<_, Uuid>("SELECT id FROM rooms WHERE server_id = $1")
            .bind(room_id)
            .fetch_all(&mut *tx)
            .await?
    } else {
        Vec::new()
    };
    for member_id in &member_ids {
        let exists =
            sqlx::query_scalar::<_, bool>("SELECT EXISTS(SELECT 1 FROM users WHERE id = $1)")
                .bind(member_id)
                .fetch_one(&mut *tx)
                .await?;
        if !exists {
            return Err(AppError::NotFound("User not found".to_string()));
        }

        sqlx::query(
            "INSERT INTO room_members (room_id, user_id, last_read_at) VALUES ($1, $2, NULL) ON CONFLICT (room_id, user_id) DO NOTHING",
        )
        .bind(room_id)
        .bind(member_id)
        .execute(&mut *tx)
        .await?;

        for child_room_id in &child_channel_ids {
            sqlx::query(
                "INSERT INTO room_members (room_id, user_id, last_read_at) VALUES ($1, $2, NULL) ON CONFLICT (room_id, user_id) DO NOTHING",
            )
            .bind(child_room_id)
            .bind(member_id)
            .execute(&mut *tx)
            .await?;
        }
    }

    sqlx::query("UPDATE rooms SET updated_at = NOW() WHERE id = $1")
        .bind(room_id)
        .execute(&mut *tx)
        .await?;
    let member_ids =
        sqlx::query_scalar::<_, Uuid>("SELECT user_id FROM room_members WHERE room_id = $1")
            .bind(room_id)
            .fetch_all(&mut *tx)
            .await?;
    if let Err(err) = enqueue_room_event_in_tx(&mut tx, "chat.updated", room_id, &member_ids).await {
        log_room_event_publish_failure("add_room_members", room_id, &err);
    }
    if room.room_kind == "server" {
        for child_room_id in fetch_server_channel_ids(&state, room_id).await? {
            if let Err(err) = enqueue_room_event_in_tx(&mut tx, "chat.updated", child_room_id, &member_ids).await {
                log_room_event_publish_failure("add_room_members_child", child_room_id, &err);
            }
        }
    }
    tx.commit().await?;

    invalidate_room_summary_cache().await;
    let response = fetch_room_summary_for_user(&state, user_id, room_id).await?;
    store_idempotent_response(
        &state,
        user_id,
        "add_room_members",
        idempotency_key.as_deref(),
        &response,
    )
    .await?;

    Ok(Json(response))
}
