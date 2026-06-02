use std::collections::HashMap;

use chrono::{DateTime, Utc};
use sqlx::{Executor, Postgres};
use uuid::Uuid;

use crate::{
    error::{AppError, Result},
    models::{
        MessageAttachment, MessageContext, MessageReactionSummary, MessageReceiptSummary,
        MessageSender, MessageWithSender,
    },
    AppState,
};

pub(crate) const MAX_PAGE_SIZE: i64 = 200;

#[derive(Debug, Clone, Copy)]
pub(crate) struct MessagePermissions {
    pub(crate) can_edit: bool,
    pub(crate) can_delete_for_all: bool,
}

#[derive(sqlx::FromRow)]
pub(crate) struct MessageRow {
    id: Uuid,
    room_id: Uuid,
    sender_id: Uuid,
    content: String,
    message_type: String,
    attachments: serde_json::Value,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
    deleted_at: Option<DateTime<Utc>>,
    sender_username: String,
    sender_display_name: Option<String>,
    sender_avatar_url: Option<String>,
    reply_to_message_id: Option<Uuid>,
    reply_to_content: Option<String>,
    reply_to_created_at: Option<DateTime<Utc>>,
    reply_to_sender_id: Option<Uuid>,
    reply_to_sender_display_name: Option<String>,
    thread_root_message_id: Option<Uuid>,
    total_recipients: i64,
    delivered_count: i64,
    read_count: i64,
    reactions: serde_json::Value,
}

#[derive(sqlx::FromRow)]
struct ReceiptRow {
    message_id: Uuid,
    total_recipients: i64,
    delivered_count: i64,
    read_count: i64,
}

#[derive(sqlx::FromRow)]
struct MessagePermissionRow {
    sender_id: Uuid,
    room_creator_id: Uuid,
    is_direct: bool,
    server_id: Option<Uuid>,
}

fn parse_attachments(value: serde_json::Value) -> Vec<MessageAttachment> {
    serde_json::from_value(value).unwrap_or_default()
}

fn map_message(row: MessageRow) -> MessageWithSender {
    let reply_to = row.reply_to_message_id.and_then(|id| {
        let created_at = row.reply_to_created_at?;
        let sender_id = row.reply_to_sender_id?;
        Some(crate::models::MessageSummary {
            id,
            content: row.reply_to_content.unwrap_or_default(),
            message_type: None,
            attachments: Vec::new(),
            created_at,
            sender_id,
            sender_display_name: row.reply_to_sender_display_name,
        })
    });

    let reactions = serde_json::from_value::<Vec<MessageReactionSummary>>(row.reactions).unwrap_or_default();

    MessageWithSender {
        id: row.id,
        room_id: row.room_id,
        sender_id: row.sender_id,
        content: row.content,
        message_type: row.message_type,
        attachments: parse_attachments(row.attachments),
        created_at: row.created_at,
        updated_at: row.updated_at,
        deleted_at: row.deleted_at,
        sender: MessageSender {
            id: row.sender_id,
            username: row.sender_username,
            display_name: row.sender_display_name,
            avatar_url: row.sender_avatar_url,
        },
        receipts: MessageReceiptSummary {
            message_id: row.id,
            total_recipients: row.total_recipients,
            delivered_count: row.delivered_count,
            read_count: row.read_count,
        },
        reply_to,
        thread_root_message_id: row.thread_root_message_id,
        reactions,
    }
}

pub(crate) async fn room_member_ids(state: &AppState, room_id: Uuid) -> Result<Vec<Uuid>> {
    room_member_ids_with_executor(&state.db, room_id).await
}

pub(crate) async fn room_member_ids_with_executor<'e, E>(
    executor: E,
    room_id: Uuid,
) -> Result<Vec<Uuid>>
where
    E: Executor<'e, Database = Postgres>,
{
    Ok(
        sqlx::query_scalar::<_, Uuid>("SELECT user_id FROM room_members WHERE room_id = $1")
            .bind(room_id)
            .fetch_all(executor)
            .await?,
    )
}

pub(crate) async fn fetch_room_parent_server_id(state: &AppState, room_id: Uuid) -> Result<Option<Uuid>> {
    Ok(
        sqlx::query_scalar::<_, Option<Uuid>>("SELECT server_id FROM rooms WHERE id = $1")
            .bind(room_id)
            .fetch_optional(&state.db)
            .await?
            .flatten(),
    )
}

pub(crate) async fn validate_thread_root_message(
    state: &AppState,
    room_id: Uuid,
    thread_root_message_id: Uuid,
) -> Result<()> {
    let exists = sqlx::query_scalar::<_, bool>(
        r#"
        SELECT EXISTS(
            SELECT 1
            FROM messages
            WHERE id = $1
              AND room_id = $2
              AND COALESCE(thread_root_message_id, id) = id
        )
        "#,
    )
    .bind(thread_root_message_id)
    .bind(room_id)
    .fetch_one(&state.db)
    .await?;

    if !exists {
        return Err(AppError::NotFound("Thread root not found".to_string()));
    }

    Ok(())
}

pub(crate) async fn message_permissions(
    state: &AppState,
    room_id: Uuid,
    message_id: Uuid,
    user_id: Uuid,
) -> Result<MessagePermissions> {
    let row = sqlx::query_as::<_, MessagePermissionRow>(
        r#"
        SELECT
            m.sender_id,
            r.creator_id AS room_creator_id,
            r.is_direct,
            r.server_id
        FROM messages m
        INNER JOIN rooms r ON r.id = m.room_id
        WHERE m.id = $1 AND m.room_id = $2
        "#,
    )
    .bind(message_id)
    .bind(room_id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Message not found".to_string()))?;

    let server_creator_id = if let Some(server_id) = row.server_id {
        sqlx::query_scalar::<_, Uuid>("SELECT creator_id FROM rooms WHERE id = $1")
            .bind(server_id)
            .fetch_optional(&state.db)
            .await?
    } else {
        None
    };

    let is_sender = row.sender_id == user_id;
    let can_moderate =
        !row.is_direct && (row.room_creator_id == user_id || server_creator_id == Some(user_id));

    Ok(MessagePermissions {
        can_edit: is_sender,
        can_delete_for_all: is_sender || can_moderate,
    })
}

pub(crate) async fn ensure_room_member(state: &AppState, room_id: Uuid, user_id: Uuid) -> Result<()> {
    let is_member = sqlx::query_scalar::<_, bool>(
        "SELECT EXISTS(SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2)",
    )
    .bind(room_id)
    .bind(user_id)
    .fetch_one(&state.db)
    .await?;

    if !is_member {
        return Err(AppError::Auth("Not a member of this chat".to_string()));
    }

    Ok(())
}

pub(crate) async fn fetch_messages_by_ids_with_executor<'e, E>(
    executor: E,
    message_ids: &[Uuid],
    viewer_id: Uuid,
) -> Result<Vec<MessageWithSender>>
where
    E: Executor<'e, Database = Postgres>,
{
    if message_ids.is_empty() {
        return Ok(Vec::new());
    }

    let rows = sqlx::query_as::<_, MessageRow>(
        r#"
        SELECT
            m.id,
            m.room_id,
            m.sender_id,
            m.content,
            m.message_type,
            m.attachments,
            m.created_at,
            m.updated_at,
            m.deleted_at,
            u.username AS sender_username,
            u.display_name AS sender_display_name,
            u.avatar_url AS sender_avatar_url,
            parent.id AS reply_to_message_id,
            parent.content AS reply_to_content,
            parent.created_at AS reply_to_created_at,
            parent.sender_id AS reply_to_sender_id,
            parent_sender.display_name AS reply_to_sender_display_name,
            m.thread_root_message_id,
            COALESCE((
                SELECT COUNT(*)
                FROM message_receipts mr
                WHERE mr.message_id = m.id AND mr.user_id <> m.sender_id
            ), 0) AS total_recipients,
            COALESCE((
                SELECT COUNT(*)
                FROM message_receipts mr
                WHERE mr.message_id = m.id AND mr.user_id <> m.sender_id AND mr.delivered_at IS NOT NULL
            ), 0) AS delivered_count,
            COALESCE((
                SELECT COUNT(*)
                FROM message_receipts mr
                WHERE mr.message_id = m.id AND mr.user_id <> m.sender_id AND mr.read_at IS NOT NULL
            ), 0) AS read_count,
            COALESCE((
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'emoji', reaction_stats.emoji,
                        'count', reaction_stats.count,
                        'reacted_by_viewer', reaction_stats.reacted_by_viewer
                    )
                    ORDER BY reaction_stats.count DESC, reaction_stats.reacted_by_viewer DESC, reaction_stats.emoji ASC
                )
                FROM (
                    SELECT
                        mr.emoji,
                        COUNT(*)::bigint AS count,
                        BOOL_OR(mr.user_id = $2) AS reacted_by_viewer
                    FROM message_reactions mr
                    WHERE mr.message_id = m.id
                    GROUP BY mr.emoji
                ) reaction_stats
            ), '[]'::jsonb) AS reactions
        FROM messages m
        INNER JOIN users u ON u.id = m.sender_id
        LEFT JOIN messages parent ON parent.id = m.reply_to_message_id
        LEFT JOIN users parent_sender ON parent_sender.id = parent.sender_id
        WHERE m.id = ANY($1)
        ORDER BY m.created_at ASC, m.id ASC
        "#,
    )
    .bind(message_ids)
    .bind(viewer_id)
    .fetch_all(executor)
    .await?;

    Ok(rows.into_iter().map(map_message).collect())
}

pub(crate) async fn fetch_room_messages(
    state: &AppState,
    room_id: Uuid,
    viewer_id: Uuid,
    limit: i64,
    before_created_at: Option<DateTime<Utc>>,
    before_id: Option<Uuid>,
    thread_root_message_id: Option<Uuid>,
) -> Result<Vec<MessageWithSender>> {
    let rows = sqlx::query_as::<_, MessageRow>(
        r#"
        SELECT
            m.id,
            m.room_id,
            m.sender_id,
            m.content,
            m.message_type,
            m.attachments,
            m.created_at,
            m.updated_at,
            m.deleted_at,
            u.username AS sender_username,
            u.display_name AS sender_display_name,
            u.avatar_url AS sender_avatar_url,
            parent.id AS reply_to_message_id,
            parent.content AS reply_to_content,
            parent.created_at AS reply_to_created_at,
            parent.sender_id AS reply_to_sender_id,
            parent_sender.display_name AS reply_to_sender_display_name,
            m.thread_root_message_id,
            COALESCE((
                SELECT COUNT(*)
                FROM message_receipts mr
                WHERE mr.message_id = m.id AND mr.user_id <> m.sender_id
            ), 0) AS total_recipients,
            COALESCE((
                SELECT COUNT(*)
                FROM message_receipts mr
                WHERE mr.message_id = m.id AND mr.user_id <> m.sender_id AND mr.delivered_at IS NOT NULL
            ), 0) AS delivered_count,
            COALESCE((
                SELECT COUNT(*)
                FROM message_receipts mr
                WHERE mr.message_id = m.id AND mr.user_id <> m.sender_id AND mr.read_at IS NOT NULL
            ), 0) AS read_count,
            COALESCE((
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'emoji', reaction_stats.emoji,
                        'count', reaction_stats.count,
                        'reacted_by_viewer', reaction_stats.reacted_by_viewer
                    )
                    ORDER BY reaction_stats.count DESC, reaction_stats.reacted_by_viewer DESC, reaction_stats.emoji ASC
                )
                FROM (
                    SELECT
                        mr.emoji,
                        COUNT(*)::bigint AS count,
                        BOOL_OR(mr.user_id = $6) AS reacted_by_viewer
                    FROM message_reactions mr
                    WHERE mr.message_id = m.id
                    GROUP BY mr.emoji
                ) reaction_stats
            ), '[]'::jsonb) AS reactions
        FROM messages m
        INNER JOIN users u ON u.id = m.sender_id
        LEFT JOIN messages parent ON parent.id = m.reply_to_message_id
        LEFT JOIN users parent_sender ON parent_sender.id = parent.sender_id
        WHERE m.room_id = $1
          AND (
            $5::uuid IS NULL
            OR m.id = $5
            OR m.thread_root_message_id = $5
          )
          AND (
            $2::timestamptz IS NULL
            OR (m.created_at, m.id) < ($2, COALESCE($3, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
          )
        ORDER BY m.created_at DESC, m.id DESC
        LIMIT $4
        "#,
    )
    .bind(room_id)
    .bind(before_created_at)
    .bind(before_id)
    .bind(limit.clamp(1, MAX_PAGE_SIZE))
    .bind(thread_root_message_id)
    .bind(viewer_id)
    .fetch_all(&state.db)
    .await?;

    Ok(rows.into_iter().map(map_message).collect())
}

pub(crate) async fn search_room_messages(
    state: &AppState,
    room_id: Uuid,
    viewer_id: Uuid,
    query: &str,
    limit: i64,
) -> Result<Vec<MessageWithSender>> {
    let pattern = format!("%{}%", query);
    let rows = sqlx::query_as::<_, MessageRow>(
        r#"
        SELECT
            m.id,
            m.room_id,
            m.sender_id,
            m.content,
            m.message_type,
            m.attachments,
            m.created_at,
            m.updated_at,
            m.deleted_at,
            u.username AS sender_username,
            u.display_name AS sender_display_name,
            u.avatar_url AS sender_avatar_url,
            parent.id AS reply_to_message_id,
            parent.content AS reply_to_content,
            parent.created_at AS reply_to_created_at,
            parent.sender_id AS reply_to_sender_id,
            parent_sender.display_name AS reply_to_sender_display_name,
            m.thread_root_message_id,
            COALESCE((
                SELECT COUNT(*)
                FROM message_receipts mr
                WHERE mr.message_id = m.id AND mr.user_id <> m.sender_id
            ), 0) AS total_recipients,
            COALESCE((
                SELECT COUNT(*)
                FROM message_receipts mr
                WHERE mr.message_id = m.id AND mr.user_id <> m.sender_id AND mr.delivered_at IS NOT NULL
            ), 0) AS delivered_count,
            COALESCE((
                SELECT COUNT(*)
                FROM message_receipts mr
                WHERE mr.message_id = m.id AND mr.user_id <> m.sender_id AND mr.read_at IS NOT NULL
            ), 0) AS read_count,
            COALESCE((
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'emoji', reaction_stats.emoji,
                        'count', reaction_stats.count,
                        'reacted_by_viewer', reaction_stats.reacted_by_viewer
                    )
                    ORDER BY reaction_stats.count DESC, reaction_stats.reacted_by_viewer DESC, reaction_stats.emoji ASC
                )
                FROM (
                    SELECT
                        mr.emoji,
                        COUNT(*)::bigint AS count,
                        BOOL_OR(mr.user_id = $4) AS reacted_by_viewer
                    FROM message_reactions mr
                    WHERE mr.message_id = m.id
                    GROUP BY mr.emoji
                ) reaction_stats
            ), '[]'::jsonb) AS reactions
        FROM messages m
        INNER JOIN users u ON u.id = m.sender_id
        LEFT JOIN messages parent ON parent.id = m.reply_to_message_id
        LEFT JOIN users parent_sender ON parent_sender.id = parent.sender_id
        WHERE m.room_id = $1
          AND (
            LOWER(m.content) LIKE $2
            OR EXISTS (
                SELECT 1
                FROM jsonb_array_elements(COALESCE(m.attachments, '[]'::jsonb)) AS attachment
                WHERE LOWER(COALESCE(attachment->>'file_name', '')) LIKE $2
            )
            OR EXISTS (
                SELECT 1
                FROM messages reply_source
                WHERE reply_source.id = m.reply_to_message_id
                  AND LOWER(reply_source.content) LIKE $2
            )
          )
        ORDER BY m.created_at DESC, m.id DESC
        LIMIT $3
        "#,
    )
    .bind(room_id)
    .bind(pattern)
    .bind(limit.clamp(1, MAX_PAGE_SIZE))
    .bind(viewer_id)
    .fetch_all(&state.db)
    .await?;

    Ok(rows.into_iter().map(map_message).collect())
}

pub(crate) async fn fetch_message_context(
    state: &AppState,
    room_id: Uuid,
    viewer_id: Uuid,
    message_id: Uuid,
    before: i64,
    after: i64,
) -> Result<MessageContext<MessageWithSender>> {
    let anchor = sqlx::query_as::<_, (DateTime<Utc>, Uuid)>(
        r#"
        SELECT created_at, id
        FROM messages
        WHERE id = $1 AND room_id = $2
        "#,
    )
    .bind(message_id)
    .bind(room_id)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::NotFound("Message not found".to_string()))?;

    let before_rows = fetch_room_messages(
        state,
        room_id,
        viewer_id,
        before.clamp(0, MAX_PAGE_SIZE),
        Some(anchor.0),
        Some(anchor.1),
        None,
    )
    .await?;

    let anchor_and_after_rows = sqlx::query_as::<_, MessageRow>(
        r#"
        SELECT
            m.id,
            m.room_id,
            m.sender_id,
            m.content,
            m.message_type,
            m.attachments,
            m.created_at,
            m.updated_at,
            m.deleted_at,
            u.username AS sender_username,
            u.display_name AS sender_display_name,
            u.avatar_url AS sender_avatar_url,
            parent.id AS reply_to_message_id,
            parent.content AS reply_to_content,
            parent.created_at AS reply_to_created_at,
            parent.sender_id AS reply_to_sender_id,
            parent_sender.display_name AS reply_to_sender_display_name,
            m.thread_root_message_id,
            COALESCE((
                SELECT COUNT(*)
                FROM message_receipts mr
                WHERE mr.message_id = m.id AND mr.user_id <> m.sender_id
            ), 0) AS total_recipients,
            COALESCE((
                SELECT COUNT(*)
                FROM message_receipts mr
                WHERE mr.message_id = m.id AND mr.user_id <> m.sender_id AND mr.delivered_at IS NOT NULL
            ), 0) AS delivered_count,
            COALESCE((
                SELECT COUNT(*)
                FROM message_receipts mr
                WHERE mr.message_id = m.id AND mr.user_id <> m.sender_id AND mr.read_at IS NOT NULL
            ), 0) AS read_count,
            COALESCE((
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'emoji', reaction_stats.emoji,
                        'count', reaction_stats.count,
                        'reacted_by_viewer', reaction_stats.reacted_by_viewer
                    )
                    ORDER BY reaction_stats.count DESC, reaction_stats.reacted_by_viewer DESC, reaction_stats.emoji ASC
                )
                FROM (
                    SELECT
                        mr.emoji,
                        COUNT(*)::bigint AS count,
                        BOOL_OR(mr.user_id = $5) AS reacted_by_viewer
                    FROM message_reactions mr
                    WHERE mr.message_id = m.id
                    GROUP BY mr.emoji
                ) reaction_stats
            ), '[]'::jsonb) AS reactions
        FROM messages m
        INNER JOIN users u ON u.id = m.sender_id
        LEFT JOIN messages parent ON parent.id = m.reply_to_message_id
        LEFT JOIN users parent_sender ON parent_sender.id = parent.sender_id
        WHERE m.room_id = $1
          AND (m.created_at, m.id) >= ($2, $3)
        ORDER BY m.created_at ASC, m.id ASC
        LIMIT $4
        "#,
    )
    .bind(room_id)
    .bind(anchor.0)
    .bind(anchor.1)
    .bind(after.clamp(0, MAX_PAGE_SIZE) + 1)
    .bind(viewer_id)
    .fetch_all(&state.db)
    .await?;

    let mut items = before_rows.into_iter().rev().collect::<Vec<_>>();
    items.extend(anchor_and_after_rows.into_iter().map(map_message));

    Ok(MessageContext {
        items,
        anchor_message_id: message_id,
    })
}

pub(crate) async fn fetch_receipt_summaries_with_executor<'e, E>(
    executor: E,
    message_ids: &[Uuid],
) -> Result<HashMap<Uuid, MessageReceiptSummary>>
where
    E: Executor<'e, Database = Postgres>,
{
    if message_ids.is_empty() {
        return Ok(HashMap::new());
    }

    let rows = sqlx::query_as::<_, ReceiptRow>(
        r#"
        SELECT
            mr.message_id,
            COUNT(*) FILTER (WHERE mr.user_id <> m.sender_id) AS total_recipients,
            COUNT(*) FILTER (WHERE mr.user_id <> m.sender_id AND mr.delivered_at IS NOT NULL) AS delivered_count,
            COUNT(*) FILTER (WHERE mr.user_id <> m.sender_id AND mr.read_at IS NOT NULL) AS read_count
        FROM message_receipts mr
        INNER JOIN messages m ON m.id = mr.message_id
        WHERE mr.message_id = ANY($1)
        GROUP BY mr.message_id
        "#,
    )
    .bind(message_ids)
    .fetch_all(executor)
    .await?;

    Ok(rows
        .into_iter()
        .map(|row| {
            (
                row.message_id,
                MessageReceiptSummary {
                    message_id: row.message_id,
                    total_recipients: row.total_recipients,
                    delivered_count: row.delivered_count,
                    read_count: row.read_count,
                },
            )
        })
        .collect())
}
