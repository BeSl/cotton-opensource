use std::{
    collections::HashMap,
    sync::OnceLock,
    time::{Duration, Instant},
};

use sqlx::{Executor, Postgres};
use uuid::Uuid;

use crate::{
    error::{AppError, Result},
    models::{MessageSummary, RoomMemberProfile, RoomSummary},
    AppState,
};

#[derive(sqlx::FromRow)]
pub(crate) struct RoomRow {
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

#[derive(sqlx::FromRow)]
struct RoomParticipantRow {
    room_id: Uuid,
    id: Uuid,
    username: String,
    display_name: Option<String>,
    avatar_url: Option<String>,
}

#[derive(sqlx::FromRow)]
struct RoomViewerSummaryRow {
    viewer_user_id: Uuid,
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

fn map_viewer_summary(row: RoomViewerSummaryRow) -> (Uuid, RoomSummary) {
    (
        row.viewer_user_id,
        map_room_summary(RoomRow {
            id: row.id,
            name: row.name,
            topic: row.topic,
            creator_id: row.creator_id,
            is_direct: row.is_direct,
            room_kind: row.room_kind,
            server_id: row.server_id,
            position: row.position,
            icon_url: row.icon_url,
            created_at: row.created_at,
            updated_at: row.updated_at,
            unread_count: row.unread_count,
            pinned_at: row.pinned_at,
            last_read_at: row.last_read_at,
            last_message_id: row.last_message_id,
            last_message_content: row.last_message_content,
            last_message_type: row.last_message_type,
            last_message_attachments: row.last_message_attachments,
            last_message_created_at: row.last_message_created_at,
            last_message_sender_id: row.last_message_sender_id,
            direct_user_id: row.direct_user_id,
            direct_username: row.direct_username,
            direct_display_name: row.direct_display_name,
            direct_avatar_url: row.direct_avatar_url,
        }),
    )
}

pub(crate) async fn fetch_server_channel_ids(state: &AppState, server_id: Uuid) -> Result<Vec<Uuid>> {
    Ok(sqlx::query_scalar::<_, Uuid>(
        "SELECT id FROM rooms WHERE server_id = $1 ORDER BY position ASC, created_at ASC",
    )
    .bind(server_id)
    .fetch_all(&state.db)
    .await?)
}

pub(crate) async fn fetch_room_participants(
    state: &AppState,
    room_id: Uuid,
) -> Result<Vec<RoomMemberProfile>> {
    fetch_room_participants_with_executor(&state.db, room_id).await
}

pub(crate) async fn fetch_room_participants_with_executor<'e, E>(
    executor: E,
    room_id: Uuid,
) -> Result<Vec<RoomMemberProfile>>
where
    E: Executor<'e, Database = Postgres>,
{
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
    .fetch_all(executor)
    .await?)
}

pub(crate) async fn fetch_room_participants_for_rooms_with_executor<'e, E>(
    executor: E,
    room_ids: &[Uuid],
) -> Result<HashMap<Uuid, Vec<RoomMemberProfile>>>
where
    E: Executor<'e, Database = Postgres>,
{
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
    .fetch_all(executor)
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

pub(crate) async fn fetch_room_summary_for_user(
    state: &AppState,
    user_id: Uuid,
    room_id: Uuid,
) -> Result<RoomSummary> {
    let mut summaries = fetch_room_summaries_for_users(state, room_id, &[user_id]).await?;
    let mut room = summaries
        .remove(&user_id)
        .ok_or_else(|| AppError::NotFound("Room not found".to_string()))?;
    room.participants = fetch_room_participants(state, room_id).await?;
    Ok(room)
}

pub(crate) async fn fetch_room_summaries_for_users(
    state: &AppState,
    room_id: Uuid,
    user_ids: &[Uuid],
) -> Result<HashMap<Uuid, RoomSummary>> {
    fetch_room_summaries_for_users_with_executor(&state.db, room_id, user_ids).await
}

pub(crate) async fn fetch_room_summaries_for_users_with_executor<'e, E>(
    executor: E,
    room_id: Uuid,
    user_ids: &[Uuid],
) -> Result<HashMap<Uuid, RoomSummary>>
where
    E: Executor<'e, Database = Postgres>,
{
    if user_ids.is_empty() {
        return Ok(HashMap::new());
    }

    let rows = sqlx::query_as::<_, RoomViewerSummaryRow>(
        r#"
        SELECT
            rm.user_id AS viewer_user_id,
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
        INNER JOIN room_members rm ON rm.room_id = r.id AND rm.user_id = ANY($1)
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
        LEFT JOIN room_members rm_other ON rm_other.room_id = r.id AND rm_other.user_id <> rm.user_id AND r.is_direct = TRUE
        LEFT JOIN users du ON du.id = rm_other.user_id
        WHERE r.id = $2
        "#,
    )
    .bind(user_ids)
    .bind(room_id)
    .fetch_all(executor)
    .await?;

    Ok(rows.into_iter().map(map_viewer_summary).collect())
}

fn room_summary_cache() -> &'static tokio::sync::RwLock<HashMap<String, (Instant, Vec<RoomSummary>)>> {
    static CACHE: OnceLock<tokio::sync::RwLock<HashMap<String, (Instant, Vec<RoomSummary>)>>> =
        OnceLock::new();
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

pub(crate) async fn invalidate_room_summary_cache() {
    room_summary_cache().write().await.clear();
}

pub(crate) async fn fetch_room_summaries(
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
