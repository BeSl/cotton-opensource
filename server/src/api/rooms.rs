use axum::{
    extract::{Path, Query, State},
    http::HeaderMap,
    routing::{get, post},
    Json, Router,
};
use std::{collections::HashMap, sync::OnceLock, time::{Duration, Instant}};
use serde::Deserialize;
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    error::{AppError, Result},
    idempotency::{extract_idempotency_key, load_idempotent_response, store_idempotent_response},
    models::{
        AddRoomMembersRequest, CreateDirectRoomRequest, CreateRoomRequest, MessageSummary, Room,
        RoomMemberProfile, RoomSummary, SetRoomPinnedRequest, UpdateRoomRequest, WsEvent,
        WsEventKind,
    },
    AppState,
};

#[derive(sqlx::FromRow)]
struct RoomMemberEventRow {
    user_id: Uuid,
    unread_count: i64,
    pinned_at: Option<chrono::DateTime<chrono::Utc>>,
    last_read_at: Option<chrono::DateTime<chrono::Utc>>,
}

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

#[derive(sqlx::FromRow)]
struct RoomRow {
    id: Uuid,
    name: String,
    topic: Option<String>,
    creator_id: Uuid,
    is_direct: bool,
    room_kind: String,
    server_id: Option<Uuid>,
    position: i32,
    icon_url: Option<String>,
    created_at: chrono::DateTime<chrono::Utc>,
    updated_at: chrono::DateTime<chrono::Utc>,
    unread_count: i64,
    pinned_at: Option<chrono::DateTime<chrono::Utc>>,
    last_read_at: Option<chrono::DateTime<chrono::Utc>>,
    last_message_id: Option<Uuid>,
    last_message_content: Option<String>,
    last_message_type: Option<String>,
    last_message_attachments: Option<serde_json::Value>,
    last_message_created_at: Option<chrono::DateTime<chrono::Utc>>,
    last_message_sender_id: Option<Uuid>,
    direct_user_id: Option<Uuid>,
    direct_username: Option<String>,
    direct_display_name: Option<String>,
    direct_avatar_url: Option<String>,
}

fn map_room_summary(row: RoomRow) -> RoomSummary {
    RoomSummary {
        id: row.id,
        name: row
            .direct_display_name
            .clone()
            .or(row.direct_username.clone())
            .unwrap_or(row.name),
        topic: row.topic,
        creator_id: row.creator_id,
        is_direct: row.is_direct,
        room_kind: row.room_kind,
        server_id: row.server_id,
        position: row.position,
        icon_url: row.icon_url,
        created_at: row.created_at,
        updated_at: row.updated_at,
        direct_user: row.direct_user_id.map(|id| RoomMemberProfile {
            id,
            username: row.direct_username.unwrap_or_default(),
            display_name: row.direct_display_name,
            avatar_url: row.direct_avatar_url,
        }),
        participants: Vec::new(),
        unread_count: row.unread_count,
        is_pinned: row.pinned_at.is_some(),
        pinned_at: row.pinned_at,
        last_read_at: row.last_read_at,
        last_message: row.last_message_id.map(|id| MessageSummary {
            id,
            content: row.last_message_content.unwrap_or_default(),
            message_type: row.last_message_type,
            attachments: row
                .last_message_attachments
                .and_then(|value| serde_json::from_value(value).ok())
                .unwrap_or_default(),
            created_at: row.last_message_created_at.unwrap_or(row.updated_at),
            sender_id: row.last_message_sender_id.unwrap_or(row.creator_id),
            sender_display_name: None,
        }),
    }
}

async fn fetch_server_channel_ids(state: &AppState, server_id: Uuid) -> Result<Vec<Uuid>> {
    Ok(sqlx::query_scalar::<_, Uuid>(
        "SELECT id FROM rooms WHERE server_id = $1 ORDER BY position ASC, created_at ASC",
    )
    .bind(server_id)
    .fetch_all(&state.db)
    .await?)
}

async fn fetch_room_participants(
    state: &AppState,
    room_id: Uuid,
) -> Result<Vec<RoomMemberProfile>> {
    Ok(sqlx::query_as::<_, RoomMemberProfile>(
        r#"
        SELECT u.id, u.username, u.display_name, u.avatar_url
        FROM room_members rm
        INNER JOIN users u ON u.id = rm.user_id
        WHERE rm.room_id = $1
        ORDER BY COALESCE(u.display_name, u.username), u.username
        "#,
    )
    .bind(room_id)
    .fetch_all(&state.db)
    .await?)
}

#[derive(sqlx::FromRow)]
struct RoomParticipantRow {
    room_id: Uuid,
    id: Uuid,
    username: String,
    display_name: Option<String>,
    avatar_url: Option<String>,
}

async fn fetch_room_participants_for_rooms(
    state: &AppState,
    room_ids: &[Uuid],
) -> Result<HashMap<Uuid, Vec<RoomMemberProfile>>> {
    if room_ids.is_empty() {
        return Ok(HashMap::new());
    }

    let rows = sqlx::query_as::<_, RoomParticipantRow>(
        r#"
        SELECT
            rm.room_id,
            u.id,
            u.username,
            u.display_name,
            u.avatar_url
        FROM room_members rm
        INNER JOIN users u ON u.id = rm.user_id
        WHERE rm.room_id = ANY($1)
        ORDER BY rm.room_id, COALESCE(u.display_name, u.username), u.username
        "#,
    )
    .bind(room_ids)
    .fetch_all(&state.db)
    .await?;

    let mut participants = HashMap::new();
    for row in rows {
        participants
            .entry(row.room_id)
            .or_insert_with(Vec::new)
            .push(RoomMemberProfile {
                id: row.id,
                username: row.username,
                display_name: row.display_name,
                avatar_url: row.avatar_url,
            });
    }

    Ok(participants)
}

#[derive(sqlx::FromRow)]
struct RoomEventRow {
    id: Uuid,
    name: String,
    topic: Option<String>,
    creator_id: Uuid,
    is_direct: bool,
    room_kind: String,
    server_id: Option<Uuid>,
    position: i32,
    icon_url: Option<String>,
    created_at: chrono::DateTime<chrono::Utc>,
    updated_at: chrono::DateTime<chrono::Utc>,
    unread_count: i64,
    pinned_at: Option<chrono::DateTime<chrono::Utc>>,
    last_read_at: Option<chrono::DateTime<chrono::Utc>>,
    last_message_id: Option<Uuid>,
    last_message_content: Option<String>,
    last_message_type: Option<String>,
    last_message_attachments: Option<serde_json::Value>,
    last_message_created_at: Option<chrono::DateTime<chrono::Utc>>,
    last_message_sender_id: Option<Uuid>,
    direct_user_id: Option<Uuid>,
    direct_username: Option<String>,
    direct_display_name: Option<String>,
    direct_avatar_url: Option<String>,
}

async fn fetch_room_summary_for_user(
    state: &AppState,
    user_id: Uuid,
    room_id: Uuid,
) -> Result<RoomSummary> {
    let row = sqlx::query_as::<_, RoomEventRow>(
        r#"
        SELECT
            r.id,
            r.name,
            r.topic,
            r.creator_id,
            r.is_direct,
            r.room_kind,
            r.server_id,
            r.position,
            r.icon_url,
            r.created_at,
            r.updated_at,
            COALESCE((
                SELECT COUNT(*)
                FROM message_receipts mr_unread
                INNER JOIN messages unread ON unread.id = mr_unread.message_id
                WHERE (
                    unread.room_id = r.id
                    OR (r.room_kind = 'server' AND unread.room_id IN (SELECT id FROM rooms WHERE server_id = r.id))
                )
                  AND mr_unread.user_id = rm.user_id
                  AND unread.sender_id <> rm.user_id
                  AND mr_unread.read_at IS NULL
            ), 0) AS unread_count,
            rm.pinned_at,
            rm.last_read_at,
            lm.id AS last_message_id,
            lm.content AS last_message_content,
            lm.message_type AS last_message_type,
            lm.attachments AS last_message_attachments,
            lm.created_at AS last_message_created_at,
            lm.sender_id AS last_message_sender_id,
            du.id AS direct_user_id,
            du.username AS direct_username,
            du.display_name AS direct_display_name,
            du.avatar_url AS direct_avatar_url
        FROM rooms r
        INNER JOIN room_members rm ON rm.room_id = r.id AND rm.user_id = $1
        LEFT JOIN LATERAL (
            SELECT
                m.id,
                m.content,
                m.message_type,
                m.attachments,
                m.created_at,
                m.sender_id
            FROM messages m
            WHERE
                m.room_id = r.id
                OR (r.room_kind = 'server' AND m.room_id IN (SELECT id FROM rooms WHERE server_id = r.id))
            ORDER BY m.created_at DESC, m.id DESC
            LIMIT 1
        ) lm ON TRUE
        LEFT JOIN room_members rm_other ON rm_other.room_id = r.id AND rm_other.user_id <> $1 AND r.is_direct = TRUE
        LEFT JOIN users du ON du.id = rm_other.user_id
        WHERE r.id = $2
        "#,
    )
    .bind(user_id)
    .bind(room_id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Room not found".to_string()))?;

    let mut room = RoomSummary {
        id: row.id,
        name: row
            .direct_display_name
            .clone()
            .or(row.direct_username.clone())
            .unwrap_or(row.name),
        topic: row.topic,
        creator_id: row.creator_id,
        is_direct: row.is_direct,
        room_kind: row.room_kind,
        server_id: row.server_id,
        position: row.position,
        icon_url: row.icon_url,
        created_at: row.created_at,
        updated_at: row.updated_at,
        direct_user: row.direct_user_id.map(|id| RoomMemberProfile {
            id,
            username: row.direct_username.unwrap_or_default(),
            display_name: row.direct_display_name,
            avatar_url: row.direct_avatar_url,
        }),
        participants: Vec::new(),
        unread_count: row.unread_count,
        is_pinned: row.pinned_at.is_some(),
        pinned_at: row.pinned_at,
        last_read_at: row.last_read_at,
        last_message: row.last_message_id.map(|id| MessageSummary {
            id,
            content: row.last_message_content.unwrap_or_default(),
            message_type: row.last_message_type,
            attachments: row
                .last_message_attachments
                .and_then(|value| serde_json::from_value(value).ok())
                .unwrap_or_default(),
            created_at: row.last_message_created_at.unwrap_or(row.updated_at),
            sender_id: row.last_message_sender_id.unwrap_or(row.creator_id),
            sender_display_name: None,
        }),
    };
    room.participants = fetch_room_participants(state, room_id).await?;
    Ok(room)
}

async fn fetch_room_event_participants(
    state: &AppState,
    room_id: Uuid,
) -> Result<Vec<RoomMemberProfile>> {
    fetch_room_participants(state, room_id).await
}

async fn fetch_room_summary_overrides(
    state: &AppState,
    room_id: Uuid,
    user_ids: &[Uuid],
) -> Result<HashMap<Uuid, RoomMemberEventRow>> {
    if user_ids.is_empty() {
        return Ok(HashMap::new());
    }

    let rows = sqlx::query_as::<_, RoomMemberEventRow>(
        r#"
        SELECT
            rm.user_id,
            COALESCE((
                SELECT COUNT(*)
                FROM message_receipts mr_unread
                INNER JOIN messages unread ON unread.id = mr_unread.message_id
                WHERE (
                    unread.room_id = r.id
                    OR (r.room_kind = 'server' AND unread.room_id IN (SELECT id FROM rooms WHERE server_id = r.id))
                )
                  AND mr_unread.user_id = rm.user_id
                  AND unread.sender_id <> rm.user_id
                  AND mr_unread.read_at IS NULL
            ), 0) AS unread_count,
            rm.pinned_at,
            rm.last_read_at
        FROM room_members rm
        INNER JOIN rooms r ON r.id = rm.room_id
        WHERE rm.room_id = $1
          AND rm.user_id = ANY($2)
        "#,
    )
    .bind(room_id)
    .bind(user_ids)
    .fetch_all(&state.db)
    .await?;

    Ok(rows
        .into_iter()
        .map(|row| (row.user_id, row))
        .collect::<HashMap<_, _>>())
}

pub(crate) async fn publish_room_event(
    state: &AppState,
    kind: &str,
    room_id: Uuid,
    user_ids: &[Uuid],
) -> Result<()> {
    if user_ids.is_empty() {
        return Ok(());
    }

    let room = fetch_room_summary_for_user(state, user_ids[0], room_id).await?;
    let participants = fetch_room_event_participants(state, room_id).await?;
    let overrides = fetch_room_summary_overrides(state, room_id, user_ids).await?;

    for user_id in user_ids {
        let mut room = room.clone();
        room.participants = participants.clone();
        if let Some(override_row) = overrides.get(user_id) {
            room.unread_count = override_row.unread_count;
            room.is_pinned = override_row.pinned_at.is_some();
            room.pinned_at = override_row.pinned_at;
            room.last_read_at = override_row.last_read_at;
        }
        state
            .realtime_bus
            .publish_durable(&WsEvent {
                kind: match kind {
                    "chat.created" => WsEventKind::ChatCreated,
                    "chat.updated" => WsEventKind::ChatUpdated,
                    _ => return Err(AppError::Internal),
                },
                room_id: Some(room_id),
                message_id: None,
                user_ids: vec![*user_id],
                room: Some(room),
                message: None,
                reaction: None,
                receipt: None,
                typing: None,
                presence: None,
                call: None,
                voice: None,
            })
            .await
            .map_err(|_| AppError::Internal)?;
    }

    Ok(())
}

async fn publish_room_event_with_participants(
    state: &AppState,
    kind: &str,
    room_id: Uuid,
    user_ids: &[Uuid],
    participants: Vec<RoomMemberProfile>,
) -> Result<()> {
    if user_ids.is_empty() {
        return Ok(());
    }

    let room = fetch_room_summary_for_user(state, user_ids[0], room_id).await?;
    let overrides = fetch_room_summary_overrides(state, room_id, user_ids).await?;

    for user_id in user_ids {
        let mut room = room.clone();
        room.participants = participants.clone();
        if let Some(override_row) = overrides.get(user_id) {
            room.unread_count = override_row.unread_count;
            room.is_pinned = override_row.pinned_at.is_some();
            room.pinned_at = override_row.pinned_at;
            room.last_read_at = override_row.last_read_at;
        }
        state
            .realtime_bus
            .publish_durable(&WsEvent {
                kind: match kind {
                    "chat.created" => WsEventKind::ChatCreated,
                    "chat.updated" => WsEventKind::ChatUpdated,
                    _ => return Err(AppError::Internal),
                },
                room_id: Some(room_id),
                message_id: None,
                user_ids: vec![*user_id],
                room: Some(room),
                message: None,
                reaction: None,
                receipt: None,
                typing: None,
                presence: None,
                call: None,
                voice: None,
            })
            .await
            .map_err(|_| AppError::Internal)?;
    }

    Ok(())
}

pub(crate) async fn publish_room_updated_event(
    state: &AppState,
    room_id: Uuid,
    user_ids: &[Uuid],
) -> Result<()> {
    publish_room_event(state, "chat.updated", room_id, user_ids).await
}

fn log_room_event_publish_failure(action: &str, room_id: Uuid, err: &AppError) {
    tracing::warn!(
        action = action,
        room_id = %room_id,
        error = ?err,
        "room event publish failed after database commit"
    );
}

fn room_summary_cache() -> &'static tokio::sync::RwLock<HashMap<String, (Instant, Vec<RoomSummary>)>> {
    static CACHE: OnceLock<tokio::sync::RwLock<HashMap<String, (Instant, Vec<RoomSummary>)>>> = OnceLock::new();
    CACHE.get_or_init(|| tokio::sync::RwLock::new(HashMap::new()))
}

const ROOM_SUMMARY_CACHE_TTL: Duration = Duration::from_secs(3);

fn room_summary_cache_key(user_id: Uuid, search: Option<&str>) -> String {
    format!(
        "{}:{}",
        user_id,
        search
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .unwrap_or_default()
    )
}

async fn read_room_summary_cache(key: &str) -> Option<Vec<RoomSummary>> {
    let cache = room_summary_cache().read().await;
    cache.get(key).and_then(|(created_at, value)| {
        if created_at.elapsed() <= ROOM_SUMMARY_CACHE_TTL {
            Some(value.clone())
        } else {
            None
        }
    })
}

async fn write_room_summary_cache(key: String, value: Vec<RoomSummary>) {
    let mut cache = room_summary_cache().write().await;
    cache.insert(key, (Instant::now(), value));
}

async fn invalidate_room_summary_cache() {
    room_summary_cache().write().await.clear();
}

async fn fetch_room_summaries(
    state: &AppState,
    user_id: Uuid,
    search: Option<&str>,
) -> Result<Vec<RoomSummary>> {
    let cache_key = room_summary_cache_key(user_id, search);
    if let Some(cached) = read_room_summary_cache(&cache_key).await {
        return Ok(cached);
    }

    let pattern = search
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(|value| format!("%{}%", value.to_lowercase()));

    let rows = sqlx::query_as::<_, RoomRow>(
        r#"
        SELECT
            r.id,
            r.name,
            r.topic,
            r.creator_id,
            r.is_direct,
            r.room_kind,
            r.server_id,
            r.position,
            r.icon_url,
            r.created_at,
            r.updated_at,
            COALESCE((
                SELECT COUNT(*)
                FROM message_receipts mr_unread
                INNER JOIN messages unread ON unread.id = mr_unread.message_id
                WHERE (
                    unread.room_id = r.id
                    OR (r.room_kind = 'server' AND unread.room_id IN (SELECT id FROM rooms WHERE server_id = r.id))
                )
                  AND mr_unread.user_id = $1
                  AND unread.sender_id <> $1
                  AND mr_unread.read_at IS NULL
            ), 0) AS unread_count,
            rm.pinned_at,
            rm.last_read_at,
            lm.id AS last_message_id,
            lm.content AS last_message_content,
            lm.message_type AS last_message_type,
            lm.attachments AS last_message_attachments,
            lm.created_at AS last_message_created_at,
            lm.sender_id AS last_message_sender_id,
            du.id AS direct_user_id,
            du.username AS direct_username,
            du.display_name AS direct_display_name,
            du.avatar_url AS direct_avatar_url
        FROM rooms r
        INNER JOIN room_members rm ON rm.room_id = r.id AND rm.user_id = $1
        LEFT JOIN LATERAL (
            SELECT
                m.id,
                m.content,
                m.message_type,
                m.attachments,
                m.created_at,
                m.sender_id
            FROM messages m
            WHERE
                m.room_id = r.id
                OR (r.room_kind = 'server' AND m.room_id IN (SELECT id FROM rooms WHERE server_id = r.id))
            ORDER BY m.created_at DESC, m.id DESC
            LIMIT 1
        ) lm ON TRUE
        LEFT JOIN room_members rm_other ON rm_other.room_id = r.id AND rm_other.user_id <> $1 AND r.is_direct = TRUE
        LEFT JOIN users du ON du.id = rm_other.user_id
        WHERE (
            $2::TEXT IS NULL
            OR LOWER(COALESCE(du.display_name, du.username, r.name)) LIKE $2
            OR LOWER(COALESCE(r.topic, '')) LIKE $2
        )
        ORDER BY
            CASE WHEN rm.pinned_at IS NULL THEN 1 ELSE 0 END,
            rm.pinned_at DESC NULLS LAST,
            CASE WHEN r.room_kind = 'server' THEN 0 ELSE 1 END,
            COALESCE(r.server_id, r.id),
            r.position ASC,
            COALESCE(lm.created_at, r.updated_at) DESC,
            r.created_at DESC
        "#,
    )
    .bind(user_id)
    .bind(pattern)
    .fetch_all(&state.db)
    .await?;

    let summaries: Vec<RoomSummary> = rows.into_iter().map(map_room_summary).collect();
    write_room_summary_cache(cache_key, summaries.clone()).await;
    Ok(summaries)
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

    if room_kind == "server" {
        let general_channel_id = Uuid::new_v4();
        let voice_channel_id = Uuid::new_v4();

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

    tx.commit().await?;
    invalidate_room_summary_cache().await;
    if let Err(err) = publish_room_event(&state, "chat.created", room_id, &broadcast_user_ids).await {
        log_room_event_publish_failure("create_room", room_id, &err);
    }
    if room_kind == "server" {
        let child_room_ids = fetch_server_channel_ids(&state, room_id).await?;
        let child_participants = fetch_room_participants_for_rooms(&state, &child_room_ids).await?;
        for child_room_id in child_room_ids {
            let participants = child_participants
                .get(&child_room_id)
                .cloned()
                .unwrap_or_default();
            if let Err(err) = publish_room_event_with_participants(
                &state,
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

        tx.commit().await?;
        room_id
    };

    invalidate_room_summary_cache().await;
    if let Err(err) = publish_room_event(&state, "chat.created", room_id, &[user_id, req.user_id]).await {
        log_room_event_publish_failure("create_direct_room", room_id, &err);
    }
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
    tx.commit().await?;

    invalidate_room_summary_cache().await;
    let summary = fetch_room_summary_for_user(&state, user_id, room_id).await?;
    let member_ids =
        sqlx::query_scalar::<_, Uuid>("SELECT user_id FROM room_members WHERE room_id = $1")
            .bind(room_id)
            .fetch_all(&state.db)
            .await?;
    if let Err(err) = publish_room_event(&state, "chat.updated", room_id, &member_ids).await {
        log_room_event_publish_failure("update_room", room_id, &err);
    }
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
            state
                .realtime_bus
                .publish_durable(&WsEvent {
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
                })
                .await
                .map_err(|_| AppError::Internal)?;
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
            if let Err(err) = state
                .realtime_bus
                .publish_durable(&WsEvent {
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
                })
                .await
            {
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
            if let Err(err) = state
                .realtime_bus
                .publish_durable(&WsEvent {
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
                })
                .await
            {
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
    tx.commit().await?;

    invalidate_room_summary_cache().await;
    let member_ids =
        sqlx::query_scalar::<_, Uuid>("SELECT user_id FROM room_members WHERE room_id = $1")
            .bind(room_id)
            .fetch_all(&state.db)
            .await?;
    if let Err(err) = publish_room_event(&state, "chat.updated", room_id, &member_ids).await {
        log_room_event_publish_failure("add_room_members", room_id, &err);
    }
    if room.room_kind == "server" {
        for child_room_id in fetch_server_channel_ids(&state, room_id).await? {
            if let Err(err) = publish_room_event(&state, "chat.updated", child_room_id, &member_ids).await {
                log_room_event_publish_failure("add_room_members_child", child_room_id, &err);
            }
        }
    }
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
