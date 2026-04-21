use std::collections::HashMap;
use std::path::Path as FsPath;

use axum::{
    extract::{Multipart, Path, Query, State},
    http::HeaderMap,
    routing::post,
    Json, Router,
};
use chrono::{DateTime, Utc};
use serde::Deserialize;
use serde_json::json;
use tokio::io::AsyncWriteExt;
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    error::{AppError, Result},
    idempotency::{extract_idempotency_key, load_idempotent_response, store_idempotent_response},
    models::{
        DeleteMessageResponse, Message, MessageAttachment, MessageContext, MessagePage,
        MessagePageCursor, MessageReactionEvent, MessageReactionSummary, MessageReceiptSummary,
        MessageSender, MessageWithSender, ReactionAction, SendMessageRequest, UpdateMessageRequest,
        UpdateReceiptsRequest,
        UploadedAttachmentResponse, WsEvent, WsEventKind,
    },
    AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/{room_id}", post(send_message).get(get_messages))
        .route("/{room_id}/search", axum::routing::get(search_messages))
        .route(
            "/{room_id}/context/{message_id}",
            axum::routing::get(get_message_context),
        )
        .route(
            "/{room_id}/threads/{thread_root_message_id}",
            axum::routing::get(get_thread_messages),
        )
        .route(
            "/{room_id}/{message_id}",
            axum::routing::patch(update_message).delete(delete_message),
        )
        .route(
            "/{room_id}/{message_id}/reactions",
            post(add_reaction),
        )
        .route(
            "/{room_id}/{message_id}/reactions/{emoji}",
            axum::routing::delete(remove_reaction),
        )
        .route("/{room_id}/attachments", post(upload_attachment))
        .route(
            "/{room_id}/receipts/delivered",
            post(mark_messages_delivered),
        )
        .route("/{room_id}/receipts/read", post(mark_messages_read))
}

#[derive(Deserialize)]
struct MessageQuery {
    #[serde(default = "default_limit")]
    limit: i64,
    #[serde(default)]
    before_created_at: Option<DateTime<Utc>>,
    #[serde(default)]
    before_id: Option<Uuid>,
}

#[derive(Deserialize)]
struct SearchMessagesQuery {
    q: String,
    #[serde(default = "default_search_limit")]
    limit: i64,
}

#[derive(Deserialize)]
struct MessageContextQuery {
    #[serde(default = "default_context_before")]
    before: i64,
    #[serde(default = "default_context_after")]
    after: i64,
}

#[derive(Debug, Clone, Copy)]
struct MessagePermissions {
    can_edit: bool,
    can_delete_for_all: bool,
}

fn default_limit() -> i64 {
    100
}

fn default_search_limit() -> i64 {
    50
}

fn default_context_before() -> i64 {
    18
}

fn default_context_after() -> i64 {
    18
}

const MAX_PAGE_SIZE: i64 = 200;

fn build_message_page(
    limit: i64,
    messages: Vec<MessageWithSender>,
) -> MessagePage<MessageWithSender> {
    let has_more = messages.len() as i64 >= limit;
    let next_cursor = messages.last().map(|message| MessagePageCursor {
        before_created_at: message.created_at,
        before_id: message.id,
    });

    MessagePage {
        items: messages,
        limit,
        has_more,
        next_cursor,
    }
}

#[derive(sqlx::FromRow)]
struct MessageRow {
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

#[derive(Deserialize)]
struct ReactionRequest {
    emoji: String,
}

fn parse_attachments(value: serde_json::Value) -> Vec<MessageAttachment> {
    serde_json::from_value(value).unwrap_or_default()
}

fn normalize_reaction_emoji(value: &str) -> Result<String> {
    let emoji = value.trim();
    if emoji.is_empty() || emoji.chars().count() > 16 {
        return Err(AppError::BadRequest("Invalid reaction emoji".to_string()));
    }
    Ok(emoji.to_string())
}

fn normalize_message_type(value: Option<&str>) -> Result<String> {
    let normalized = value.unwrap_or("text").trim().to_lowercase();
    match normalized.as_str() {
        "text" | "image" | "video" | "audio" | "voice_note" | "file" => Ok(normalized),
        _ => Err(AppError::BadRequest("Unsupported message type".to_string())),
    }
}

fn infer_kind_from_mime(mime: &str) -> &'static str {
    if mime.starts_with("image/") {
        "image"
    } else if mime.starts_with("video/") {
        "video"
    } else if mime.starts_with("audio/") {
        "audio"
    } else {
        "file"
    }
}

fn is_supported_media_kind(kind: &str) -> bool {
    matches!(kind, "image" | "video" | "audio" | "voice_note" | "file")
}

fn normalize_upload_kind(kind: Option<&str>, file_name: &str, mime_type: &str) -> Result<String> {
    let normalized = kind
        .map(|value| value.trim().to_lowercase())
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| {
            if file_name.to_lowercase().starts_with("voice-note-") {
                "voice_note".to_string()
            } else {
                infer_kind_from_mime(mime_type).to_string()
            }
        });

    if !is_supported_media_kind(&normalized) {
        return Err(AppError::BadRequest("Unsupported upload type".to_string()));
    }

    if normalized == "voice_note" && !mime_type.starts_with("audio/") {
        return Err(AppError::BadRequest(
            "Voice notes must be uploaded with an audio mime type".to_string(),
        ));
    }

    Ok(normalized)
}

fn attachment_bucket(kind: &str) -> &'static str {
    match kind {
        "image" => "images",
        "video" => "videos",
        "audio" | "voice_note" => "audio",
        _ => "files",
    }
}

fn is_allowed_upload(kind: &str, mime_type: &str, extension: &str) -> bool {
    let extension = extension.trim().to_lowercase();
    match kind {
        "image" => matches!(
            (mime_type, extension.as_str()),
            ("image/jpeg", "jpg" | "jpeg")
                | ("image/png", "png")
                | ("image/webp", "webp")
                | ("image/gif", "gif")
                | ("image/avif", "avif")
        ),
        "video" => matches!(
            (mime_type, extension.as_str()),
            ("video/mp4", "mp4")
                | ("video/webm", "webm")
                | ("video/quicktime", "mov")
                | ("video/ogg", "ogv")
        ),
        "audio" | "voice_note" => matches!(
            (mime_type, extension.as_str()),
            ("audio/mpeg", "mp3")
                | ("audio/mp4", "m4a")
                | ("audio/aac", "aac")
                | ("audio/wav", "wav")
                | ("audio/x-wav", "wav")
                | ("audio/webm", "webm")
                | ("audio/ogg", "ogg" | "opus")
                | ("audio/opus", "opus")
                | ("audio/flac", "flac")
        ),
        "file" => matches!(
            extension.as_str(),
            "pdf"
                | "txt"
                | "md"
                | "csv"
                | "json"
                | "zip"
                | "rar"
                | "7z"
                | "doc"
                | "docx"
                | "xls"
                | "xlsx"
                | "ppt"
                | "pptx"
        ),
        _ => false,
    }
}

fn matches_file_signature(kind: &str, mime_type: &str, data: &[u8]) -> bool {
    match kind {
        "image" => match mime_type {
            "image/jpeg" => data.starts_with(&[0xFF, 0xD8, 0xFF]),
            "image/png" => data.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]),
            "image/webp" => data.len() >= 12 && &data[0..4] == b"RIFF" && &data[8..12] == b"WEBP",
            "image/gif" => data.starts_with(b"GIF87a") || data.starts_with(b"GIF89a"),
            "image/avif" => data.len() >= 12 && &data[4..8] == b"ftyp",
            _ => false,
        },
        "video" => match mime_type {
            "video/mp4" | "video/quicktime" => data.len() >= 12 && &data[4..8] == b"ftyp",
            "video/webm" => data.starts_with(&[0x1A, 0x45, 0xDF, 0xA3]),
            "video/ogg" => data.starts_with(b"OggS"),
            _ => false,
        },
        "audio" | "voice_note" => match mime_type {
            "audio/mpeg" => (data.len() >= 3 && &data[0..3] == b"ID3") || data.first() == Some(&0xFF),
            "audio/mp4" | "audio/aac" => data.len() >= 8 && &data[4..8] == b"ftyp",
            "audio/wav" | "audio/x-wav" => data.len() >= 12 && &data[0..4] == b"RIFF" && &data[8..12] == b"WAVE",
            "audio/webm" => data.starts_with(&[0x1A, 0x45, 0xDF, 0xA3]),
            "audio/ogg" | "audio/opus" => data.starts_with(b"OggS"),
            "audio/flac" => data.starts_with(b"fLaC"),
            _ => false,
        },
        "file" => match mime_type {
            "application/pdf" => data.starts_with(b"%PDF-"),
            "application/zip" => data.starts_with(&[0x50, 0x4B, 0x03, 0x04]),
            "application/x-7z-compressed" => data.starts_with(&[0x37, 0x7A, 0xBC, 0xAF, 0x27, 0x1C]),
            "application/vnd.rar" => data.starts_with(b"Rar!"),
            "text/plain" | "text/markdown" | "text/csv" | "application/json" => true,
            "application/msword"
            | "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            | "application/vnd.ms-excel"
            | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            | "application/vnd.ms-powerpoint"
            | "application/vnd.openxmlformats-officedocument.presentationml.presentation" => true,
            _ => false,
        },
        _ => false,
    }
}

async fn audit_upload_failure(
    state: &AppState,
    user_id: Uuid,
    room_id: Uuid,
    headers: &HeaderMap,
    file_name: Option<&str>,
    mime_type: Option<&str>,
    reason: &str,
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
        Some(user_id),
        None,
        "messages.upload_failed",
        ip_address,
        user_agent,
        json!({
            "room_id": room_id,
            "file_name": file_name,
            "mime_type": mime_type,
            "reason": reason,
        }),
    )
    .await;
}

async fn publish_room_updated_for_members(state: &AppState, room_id: Uuid) -> Result<()> {
    let member_ids = room_member_ids(state, room_id).await?;
    if member_ids.is_empty() {
        return Ok(());
    }
    crate::api::rooms::publish_room_updated_event(state, room_id, &member_ids).await
}

fn validate_attachment(attachment: &MessageAttachment) -> Result<()> {
    let kind = attachment.kind.as_str();
    let mime = attachment.mime_type.trim().to_lowercase();
    let file_name = attachment.file_name.trim();

    if attachment.url.trim().is_empty() || file_name.is_empty() {
        return Err(AppError::BadRequest(
            "Attachment metadata is incomplete".to_string(),
        ));
    }
    if file_name.len() > 180
        || file_name.contains('/')
        || file_name.contains('\\')
        || file_name.contains('\0')
    {
        return Err(AppError::BadRequest(
            "Attachment file name is invalid".to_string(),
        ));
    }
    if attachment.size_bytes <= 0 {
        return Err(AppError::BadRequest(
            "Attachment size must be positive".to_string(),
        ));
    }
    if kind != "image"
        && kind != "video"
        && kind != "audio"
        && kind != "voice_note"
        && kind != "file"
    {
        return Err(AppError::BadRequest(
            "Unsupported attachment type".to_string(),
        ));
    }
    if kind == "voice_note" && !mime.starts_with("audio/") {
        return Err(AppError::BadRequest(
            "Voice notes must use an audio mime type".to_string(),
        ));
    }
    Ok(())
}

fn normalize_message_content(content: &str) -> String {
    content
        .replace("\r\n", "\n")
        .replace('\r', "\n")
        .trim()
        .to_string()
}

fn validate_message_content(content: &str, max_len: usize) -> Result<()> {
    if content.is_empty() {
        return Err(AppError::BadRequest("Message cannot be empty".to_string()));
    }
    if content.chars().count() > max_len {
        return Err(AppError::BadRequest("Message is too large".to_string()));
    }
    Ok(())
}

fn normalize_search_query(query: &str, max_len: usize) -> Result<String> {
    let normalized = query.trim();
    if normalized.is_empty() {
        return Ok(String::new());
    }
    if normalized.chars().count() > max_len {
        return Err(AppError::BadRequest("Search query is too large".to_string()));
    }
    Ok(normalized.to_lowercase())
}

fn extension_from_filename(filename: &str) -> Option<String> {
    FsPath::new(filename)
        .extension()
        .and_then(|value| value.to_str())
        .map(|value| value.trim().to_lowercase())
        .filter(|value| !value.is_empty() && value.len() <= 10)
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

async fn room_member_ids(state: &AppState, room_id: Uuid) -> Result<Vec<Uuid>> {
    Ok(
        sqlx::query_scalar::<_, Uuid>("SELECT user_id FROM room_members WHERE room_id = $1")
            .bind(room_id)
            .fetch_all(&state.db)
            .await?,
    )
}

async fn fetch_room_parent_server_id(state: &AppState, room_id: Uuid) -> Result<Option<Uuid>> {
    Ok(
        sqlx::query_scalar::<_, Option<Uuid>>("SELECT server_id FROM rooms WHERE id = $1")
            .bind(room_id)
            .fetch_optional(&state.db)
            .await?
            .flatten(),
    )
}

async fn publish_room_updates_for_message_activity(state: &AppState, room_id: Uuid) -> Result<()> {
    publish_room_updated_for_members(state, room_id).await?;
    if let Some(server_id) = fetch_room_parent_server_id(state, room_id).await? {
        publish_room_updated_for_members(state, server_id).await?;
    }
    Ok(())
}

fn log_message_event_publish_failure(action: &str, room_id: Uuid, err: &AppError) {
    tracing::warn!(
        action = action,
        room_id = %room_id,
        error = ?err,
        "message event publish failed after database commit"
    );
}

async fn publish_room_updated_for_user(
    state: &AppState,
    room_id: Uuid,
    user_id: Uuid,
) -> Result<()> {
    crate::api::rooms::publish_room_updated_event(state, room_id, &[user_id]).await
}

async fn validate_thread_root_message(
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

async fn message_permissions(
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

async fn ensure_room_member(state: &AppState, room_id: Uuid, user_id: Uuid) -> Result<()> {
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

async fn fetch_messages_by_ids(
    state: &AppState,
    message_ids: &[Uuid],
) -> Result<Vec<MessageWithSender>> {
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
                        'reacted_by_viewer', FALSE
                    )
                    ORDER BY reaction_stats.count DESC, reaction_stats.emoji ASC
                )
                FROM (
                    SELECT emoji, COUNT(*)::bigint AS count
                    FROM message_reactions
                    WHERE message_id = m.id
                    GROUP BY emoji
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
    .fetch_all(&state.db)
    .await?;

    Ok(rows.into_iter().map(map_message).collect())
}

async fn fetch_room_messages(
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

async fn search_room_messages(
    state: &AppState,
    room_id: Uuid,
    _viewer_id: Uuid,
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
    .bind(Uuid::nil())
    .fetch_all(&state.db)
    .await?;

    Ok(rows.into_iter().map(map_message).collect())
}

async fn fetch_message_context(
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

async fn broadcast_receipt_updates(
    state: &AppState,
    room_id: Uuid,
    member_ids: &[Uuid],
    message_ids: &[Uuid],
) -> Result<()> {
    let summaries = fetch_receipt_summaries(state, message_ids).await?;

    for summary in summaries.into_values() {
        state
            .realtime_bus
            .publish_durable(&WsEvent {
                kind: WsEventKind::MessageReceipt,
            room_id: Some(room_id),
            message_id: Some(summary.message_id),
            user_ids: member_ids.to_vec(),
            room: None,
            message: None,
            reaction: None,
            receipt: Some(summary),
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

async fn fetch_receipt_summaries(
    state: &AppState,
    message_ids: &[Uuid],
) -> Result<HashMap<Uuid, MessageReceiptSummary>> {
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
    .fetch_all(&state.db)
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

async fn send_message(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    headers: HeaderMap,
    Path(room_id): Path<Uuid>,
    Json(req): Json<SendMessageRequest>,
) -> Result<Json<MessageWithSender>> {
    ensure_room_member(&state, room_id, user_id).await?;
    let idempotency_key = extract_idempotency_key(&headers)?;
    if let Some(existing) = load_idempotent_response::<MessageWithSender>(
        &state,
        user_id,
        "send_message",
        idempotency_key.as_deref(),
    )
    .await?
    {
        return Ok(Json(existing));
    }

    let content = normalize_message_content(&req.content);
    let attachments = req.attachments.unwrap_or_default();
    let message_type = normalize_message_type(req.message_type.as_deref())?;

    if content.is_empty() && attachments.is_empty() {
        return Err(AppError::BadRequest("Message cannot be empty".to_string()));
    }
    if !content.is_empty() {
        validate_message_content(&content, state.config.max_message_length)?;
    }
    if attachments.len() > 8 {
        return Err(AppError::BadRequest(
            "Too many attachments in one message".to_string(),
        ));
    }
    for attachment in &attachments {
        validate_attachment(attachment)?;
    }
    if message_type == "text" && !attachments.is_empty() {
        return Err(AppError::BadRequest(
            "Text messages cannot include attachments; choose a media message type".to_string(),
        ));
    }
    if message_type != "text" && attachments.is_empty() {
        return Err(AppError::BadRequest(
            "Media messages must include attachment metadata".to_string(),
        ));
    }

    let message_id = Uuid::new_v4();
    let mut tx = state.db.begin().await?;

    let mut thread_root_message_id = None;
    if let Some(reply_to_message_id) = req.reply_to_message_id {
        let reply_room_id =
            sqlx::query_scalar::<_, Uuid>("SELECT room_id FROM messages WHERE id = $1")
                .bind(reply_to_message_id)
                .fetch_optional(&mut *tx)
                .await?;

        match reply_room_id {
            Some(existing_room_id) if existing_room_id == room_id => {
                thread_root_message_id = sqlx::query_scalar::<_, Option<Uuid>>(
                    "SELECT COALESCE(thread_root_message_id, id) FROM messages WHERE id = $1",
                )
                .bind(reply_to_message_id)
                .fetch_optional(&mut *tx)
                .await?
                .flatten()
                .or(Some(reply_to_message_id));
            }
            Some(_) => {
                return Err(AppError::BadRequest(
                    "Reply target belongs to another room".to_string(),
                ))
            }
            None => return Err(AppError::NotFound("Reply target not found".to_string())),
        }
    }

    sqlx::query_as::<_, Message>(
        r#"
        INSERT INTO messages (id, room_id, sender_id, content, message_type, attachments, reply_to_message_id, thread_root_message_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING *
        "#,
    )
    .bind(message_id)
    .bind(room_id)
    .bind(user_id)
    .bind(content)
    .bind(message_type)
    .bind(json!(attachments))
    .bind(req.reply_to_message_id)
    .bind(thread_root_message_id)
    .fetch_one(&mut *tx)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO message_receipts (message_id, user_id, delivered_at, read_at)
        SELECT
            $1,
            rm.user_id,
            CASE WHEN rm.user_id = $2 THEN NOW() ELSE NULL END,
            CASE WHEN rm.user_id = $2 THEN NOW() ELSE NULL END
        FROM room_members rm
        WHERE rm.room_id = $3
        "#,
    )
    .bind(message_id)
    .bind(user_id)
    .bind(room_id)
    .execute(&mut *tx)
    .await?;

    sqlx::query("UPDATE rooms SET updated_at = NOW() WHERE id = $1")
        .bind(room_id)
        .execute(&mut *tx)
        .await?;

    tx.commit().await?;

    let mut messages = fetch_messages_by_ids(&state, &[message_id]).await?;
    let message = messages.pop().ok_or(AppError::Internal)?;
    let member_ids = room_member_ids(&state, room_id).await?;

    if let Err(err) = state
        .realtime_bus
        .publish_durable(&WsEvent {
            kind: WsEventKind::MessageCreated,
            room_id: Some(room_id),
            message_id: Some(message.id),
            user_ids: member_ids,
            room: None,
            message: Some(message.clone()),
            reaction: None,
            receipt: None,
            typing: None,
            presence: None,
            call: None,
            voice: None,
        })
        .await
    {
        log_message_event_publish_failure("send_message", room_id, &AppError::Internal);
        tracing::warn!(error = ?err, "message created event publish failed");
    }

    tracing::info!(
        audit_event = "send_message",
        user_id = %user_id,
        room_id = %room_id,
        message_id = %message.id,
        message_type = %message.message_type,
        "audit"
    );

    if let Err(err) = publish_room_updates_for_message_activity(&state, room_id).await {
        tracing::warn!(room_id = %room_id, error = ?err, "message room update publish failed");
    }

    store_idempotent_response(
        &state,
        user_id,
        "send_message",
        idempotency_key.as_deref(),
        &message,
    )
    .await?;

    Ok(Json(message))
}

async fn update_message(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path((room_id, message_id)): Path<(Uuid, Uuid)>,
    Json(req): Json<UpdateMessageRequest>,
) -> Result<Json<MessageWithSender>> {
    ensure_room_member(&state, room_id, user_id).await?;
    let permissions = message_permissions(&state, room_id, message_id, user_id).await?;
    if !permissions.can_edit {
        return Err(AppError::Auth(
            "Only the sender can edit this message".to_string(),
        ));
    }
    let content = normalize_message_content(&req.content);
    validate_message_content(&content, state.config.max_message_length)?;

    let updated = sqlx::query_as::<_, Message>(
        r#"
        UPDATE messages
        SET content = $3,
            updated_at = NOW()
        WHERE id = $1
          AND room_id = $2
          AND sender_id = $4
          AND deleted_at IS NULL
        RETURNING *
        "#,
    )
    .bind(message_id)
    .bind(room_id)
    .bind(content)
    .bind(user_id)
    .fetch_optional(&state.db)
    .await?;

    if updated.is_none() {
        return Err(AppError::NotFound("Message not found".to_string()));
    }

    sqlx::query("UPDATE rooms SET updated_at = NOW() WHERE id = $1")
        .bind(room_id)
        .execute(&state.db)
        .await?;

    let mut messages = fetch_messages_by_ids(&state, &[message_id]).await?;
    let message = messages.pop().ok_or(AppError::Internal)?;
    let member_ids = room_member_ids(&state, room_id).await?;

    if let Err(err) = state
        .realtime_bus
        .publish_durable(&WsEvent {
            kind: WsEventKind::MessageUpdated,
            room_id: Some(room_id),
            message_id: Some(message_id),
            user_ids: member_ids,
            room: None,
            message: Some(message.clone()),
            reaction: None,
            receipt: None,
            typing: None,
            presence: None,
            call: None,
            voice: None,
        })
        .await
    {
        log_message_event_publish_failure("update_message", room_id, &AppError::Internal);
        tracing::warn!(error = ?err, "message updated event publish failed");
    }

    if let Err(err) = publish_room_updates_for_message_activity(&state, room_id).await {
        tracing::warn!(room_id = %room_id, error = ?err, "message room update publish failed");
    }

    Ok(Json(message))
}

async fn delete_message(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path((room_id, message_id)): Path<(Uuid, Uuid)>,
) -> Result<Json<DeleteMessageResponse>> {
    ensure_room_member(&state, room_id, user_id).await?;
    let permissions = message_permissions(&state, room_id, message_id, user_id).await?;
    if !permissions.can_delete_for_all {
        return Err(AppError::Auth(
            "You do not have permission to delete this message".to_string(),
        ));
    }

    let deleted = sqlx::query_as::<_, Message>(
        r#"
        UPDATE messages
        SET content = 'Message deleted',
            message_type = 'text',
            attachments = '[]'::jsonb,
            updated_at = NOW(),
            deleted_at = COALESCE(deleted_at, NOW())
        WHERE id = $1
          AND room_id = $2
          AND deleted_at IS NULL
        RETURNING *
        "#,
    )
    .bind(message_id)
    .bind(room_id)
    .fetch_optional(&state.db)
    .await?;

    if deleted.is_none() {
        return Err(AppError::NotFound("Message not found".to_string()));
    }

    sqlx::query("UPDATE rooms SET updated_at = NOW() WHERE id = $1")
        .bind(room_id)
        .execute(&state.db)
        .await?;

    let member_ids = room_member_ids(&state, room_id).await?;
    if let Err(err) = state
        .realtime_bus
        .publish_durable(&WsEvent {
            kind: WsEventKind::MessageDeleted,
            room_id: Some(room_id),
            message_id: Some(message_id),
            user_ids: member_ids,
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
        log_message_event_publish_failure("delete_message", room_id, &AppError::Internal);
        tracing::warn!(error = ?err, "message deleted event publish failed");
    }

    if let Err(err) = publish_room_updates_for_message_activity(&state, room_id).await {
        tracing::warn!(room_id = %room_id, error = ?err, "message room update publish failed");
    }

    Ok(Json(DeleteMessageResponse {
        ok: true,
        room_id,
        message_id,
        deleted_by_user_id: user_id,
    }))
}

async fn publish_reaction_event(
    state: &AppState,
    room_id: Uuid,
    member_ids: Vec<Uuid>,
    event: MessageReactionEvent,
) -> Result<()> {
    state
        .realtime_bus
        .publish_durable(&WsEvent {
            kind: WsEventKind::MessageReaction,
            room_id: Some(room_id),
            message_id: Some(event.message_id),
            user_ids: member_ids,
            room: None,
            message: None,
            reaction: Some(event),
            receipt: None,
            typing: None,
            presence: None,
            call: None,
            voice: None,
        })
        .await
        .map_err(|_| AppError::Internal)
}

async fn add_reaction(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path((room_id, message_id)): Path<(Uuid, Uuid)>,
    Json(req): Json<ReactionRequest>,
) -> Result<Json<MessageReactionEvent>> {
    ensure_room_member(&state, room_id, user_id).await?;
    let emoji = normalize_reaction_emoji(&req.emoji)?;

    let message_room_id = sqlx::query_scalar::<_, Uuid>("SELECT room_id FROM messages WHERE id = $1")
        .bind(message_id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Message not found".to_string()))?;

    if message_room_id != room_id {
        return Err(AppError::BadRequest("Message belongs to another room".to_string()));
    }

    let inserted = sqlx::query(
        r#"
        INSERT INTO message_reactions (message_id, user_id, emoji)
        VALUES ($1, $2, $3)
        ON CONFLICT (message_id, user_id, emoji)
        DO UPDATE SET created_at = NOW()
        "#,
    )
    .bind(message_id)
    .bind(user_id)
    .bind(&emoji)
    .execute(&state.db)
    .await?;

    if inserted.rows_affected() == 0 {
        return Err(AppError::Internal);
    }

    let event = MessageReactionEvent {
        room_id,
        message_id,
        user_id,
        emoji,
        action: ReactionAction::Add,
        created_at: Utc::now(),
    };

    let member_ids = room_member_ids(&state, room_id).await?;
    publish_reaction_event(&state, room_id, member_ids, event.clone()).await?;
    Ok(Json(event))
}

async fn remove_reaction(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path((room_id, message_id, emoji)): Path<(Uuid, Uuid, String)>,
) -> Result<Json<MessageReactionEvent>> {
    ensure_room_member(&state, room_id, user_id).await?;
    let emoji = normalize_reaction_emoji(&emoji)?;

    let deleted = sqlx::query(
        r#"
        DELETE FROM message_reactions
        WHERE message_id = $1 AND user_id = $2 AND emoji = $3
        "#,
    )
    .bind(message_id)
    .bind(user_id)
    .bind(&emoji)
    .execute(&state.db)
    .await?;

    if deleted.rows_affected() == 0 {
        return Err(AppError::NotFound("Reaction not found".to_string()));
    }

    let event = MessageReactionEvent {
        room_id,
        message_id,
        user_id,
        emoji,
        action: ReactionAction::Remove,
        created_at: Utc::now(),
    };

    let member_ids = room_member_ids(&state, room_id).await?;
    publish_reaction_event(&state, room_id, member_ids, event.clone()).await?;
    Ok(Json(event))
}

async fn upload_attachment(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    headers: HeaderMap,
    Path(room_id): Path<Uuid>,
    mut multipart: Multipart,
) -> Result<Json<UploadedAttachmentResponse>> {
    ensure_room_member(&state, room_id, user_id).await?;
    let mut requested_kind: Option<String> = None;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|_| AppError::BadRequest("Invalid multipart payload".to_string()))?
    {
        if field.name() == Some("kind") {
            requested_kind = Some(
                field
                    .text()
                    .await
                    .map_err(|_| AppError::BadRequest("Invalid attachment kind".to_string()))?,
            );
            continue;
        }

        if field.name() != Some("file") {
            continue;
        }

        let file_name = field
            .file_name()
            .map(|value| value.to_string())
            .unwrap_or_else(|| "upload.bin".to_string());
        let mime_type = field
            .content_type()
            .map(|value| value.to_string())
            .unwrap_or_else(|| "application/octet-stream".to_string());
        let data = field
            .bytes()
            .await
            .map_err(|_| AppError::BadRequest("Failed to read uploaded file".to_string()))?;

        if data.is_empty() {
            audit_upload_failure(&state, user_id, room_id, &headers, Some(&file_name), Some(&mime_type), "empty_file").await;
            return Err(AppError::BadRequest("Uploaded file is empty".to_string()));
        }
        if data.len() > state.config.max_upload_size {
            audit_upload_failure(&state, user_id, room_id, &headers, Some(&file_name), Some(&mime_type), "file_too_large").await;
            return Err(AppError::BadRequest(
                "Uploaded file is too large".to_string(),
            ));
        }

        let kind = match normalize_upload_kind(requested_kind.as_deref(), &file_name, &mime_type) {
            Ok(kind) => kind,
            Err(error) => {
                audit_upload_failure(&state, user_id, room_id, &headers, Some(&file_name), Some(&mime_type), "invalid_upload_kind").await;
                return Err(error);
            }
        };
        let extension =
            extension_from_filename(&file_name).unwrap_or_else(|| match kind.as_str() {
                "image" => "jpg".to_string(),
                "video" => "mp4".to_string(),
                "audio" => "mp3".to_string(),
                "voice_note" => "ogg".to_string(),
                _ => "bin".to_string(),
            });

        if !is_allowed_upload(&kind, &mime_type, &extension) {
            audit_upload_failure(&state, user_id, room_id, &headers, Some(&file_name), Some(&mime_type), "unsupported_file_type").await;
            return Err(AppError::BadRequest(
                "This file type is not supported for upload".to_string(),
            ));
        }
        if !matches_file_signature(&kind, &mime_type, &data) {
            audit_upload_failure(&state, user_id, room_id, &headers, Some(&file_name), Some(&mime_type), "signature_mismatch").await;
            return Err(AppError::BadRequest(
                "Uploaded file content does not match declared media type".to_string(),
            ));
        }

        let folder = attachment_bucket(&kind);

        let uploads_dir = FsPath::new(&state.config.upload_dir)
            .join("messages")
            .join(folder);
        tokio::fs::create_dir_all(&uploads_dir)
            .await
            .map_err(|_| AppError::Internal)?;

        let attachment_id = Uuid::new_v4().to_string();
        let stored_file_name = format!("{attachment_id}.{extension}");
        let path = uploads_dir.join(&stored_file_name);
        let mut file = tokio::fs::File::create(&path)
            .await
            .map_err(|_| AppError::Internal)?;
        file.write_all(&data)
            .await
            .map_err(|_| AppError::Internal)?;

        let attachment = MessageAttachment {
            id: attachment_id,
            kind,
            url: format!("/uploads/messages/{folder}/{stored_file_name}"),
            mime_type,
            file_name,
            size_bytes: data.len() as i64,
        };

        return Ok(Json(UploadedAttachmentResponse { attachment }));
    }

    audit_upload_failure(&state, user_id, room_id, &headers, None, None, "missing_file_field").await;
    Err(AppError::BadRequest("File field is required".to_string()))
}

async fn get_messages(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path(room_id): Path<Uuid>,
    Query(query): Query<MessageQuery>,
) -> Result<Json<MessagePage<MessageWithSender>>> {
    ensure_room_member(&state, room_id, user_id).await?;
    let limit = query.limit.clamp(1, MAX_PAGE_SIZE);
    let messages = fetch_room_messages(
        &state,
        room_id,
        user_id,
        limit,
        query.before_created_at,
        query.before_id,
        None,
    )
    .await?;
    Ok(Json(build_message_page(limit, messages)))
}

async fn search_messages(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path(room_id): Path<Uuid>,
    Query(query): Query<SearchMessagesQuery>,
) -> Result<Json<MessagePage<MessageWithSender>>> {
    ensure_room_member(&state, room_id, user_id).await?;
    let search = normalize_search_query(&query.q, state.config.max_search_query_length)?;
    if search.is_empty() {
        return Ok(Json(MessagePage {
            items: Vec::new(),
            limit: query.limit.clamp(1, MAX_PAGE_SIZE),
            has_more: false,
            next_cursor: None,
        }));
    }

    let limit = query.limit.clamp(1, MAX_PAGE_SIZE);
    let items = search_room_messages(&state, room_id, user_id, &search, limit).await?;
    Ok(Json(MessagePage {
        items,
        limit,
        has_more: false,
        next_cursor: None,
    }))
}

async fn get_message_context(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path((room_id, message_id)): Path<(Uuid, Uuid)>,
    Query(query): Query<MessageContextQuery>,
) -> Result<Json<MessageContext<MessageWithSender>>> {
    ensure_room_member(&state, room_id, user_id).await?;
    let context =
        fetch_message_context(&state, room_id, user_id, message_id, query.before, query.after).await?;
    Ok(Json(context))
}

async fn get_thread_messages(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path((room_id, thread_root_message_id)): Path<(Uuid, Uuid)>,
    Query(query): Query<MessageQuery>,
) -> Result<Json<MessagePage<MessageWithSender>>> {
    ensure_room_member(&state, room_id, user_id).await?;
    validate_thread_root_message(&state, room_id, thread_root_message_id).await?;
    let limit = query.limit.clamp(1, MAX_PAGE_SIZE);
    let messages = fetch_room_messages(
        &state,
        room_id,
        user_id,
        limit,
        query.before_created_at,
        query.before_id,
        Some(thread_root_message_id),
    )
    .await?;
    Ok(Json(build_message_page(limit, messages)))
}

async fn mark_messages_delivered(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    headers: HeaderMap,
    Path(room_id): Path<Uuid>,
    Json(req): Json<UpdateReceiptsRequest>,
) -> Result<Json<serde_json::Value>> {
    ensure_room_member(&state, room_id, user_id).await?;
    let idempotency_key = extract_idempotency_key(&headers)?;
    if let Some(existing) = load_idempotent_response::<serde_json::Value>(
        &state,
        user_id,
        "mark_messages_delivered",
        idempotency_key.as_deref(),
    )
    .await?
    {
        return Ok(Json(existing));
    }
    let mut message_ids = req.message_ids;
    message_ids.sort_unstable();
    message_ids.dedup();

    if message_ids.is_empty() {
        return Ok(Json(serde_json::json!({ "ok": true })));
    }

    let mut tx = state.db.begin().await?;
    sqlx::query(
        r#"
        UPDATE message_receipts mr
        SET delivered_at = COALESCE(mr.delivered_at, NOW())
        FROM messages m
        WHERE mr.message_id = m.id
          AND mr.message_id = ANY($1)
          AND m.room_id = $2
          AND mr.user_id = $3
          AND m.sender_id <> $3
        "#,
    )
    .bind(&message_ids)
    .bind(room_id)
    .bind(user_id)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;

    let member_ids = room_member_ids(&state, room_id).await?;
    broadcast_receipt_updates(&state, room_id, &member_ids, &message_ids).await?;
    let response = serde_json::json!({ "ok": true });
    store_idempotent_response(
        &state,
        user_id,
        "mark_messages_delivered",
        idempotency_key.as_deref(),
        &response,
    )
    .await?;
    Ok(Json(response))
}

#[cfg(test)]
mod tests {
    use chrono::{TimeZone, Utc};

    use super::*;
    use crate::models::{MessageReceiptSummary, MessageSender};

    fn sample_message(id: Uuid, created_at: DateTime<Utc>) -> MessageWithSender {
        MessageWithSender {
            id,
            room_id: Uuid::new_v4(),
            sender_id: Uuid::new_v4(),
            content: "hello".to_string(),
            message_type: "text".to_string(),
            attachments: Vec::new(),
            created_at,
            updated_at: created_at,
            deleted_at: None,
            sender: MessageSender {
                id: Uuid::new_v4(),
                username: "alice".to_string(),
                display_name: Some("Alice".to_string()),
                avatar_url: None,
            },
            receipts: MessageReceiptSummary {
                message_id: id,
                total_recipients: 1,
                delivered_count: 0,
                read_count: 0,
            },
            reply_to: None,
            thread_root_message_id: None,
            reactions: Vec::new(),
        }
    }

    #[test]
    fn pagination_body_includes_cursor_for_last_item() {
        let created_at = Utc.with_ymd_and_hms(2026, 4, 10, 12, 0, 0).unwrap();
        let message = sample_message(Uuid::nil(), created_at);
        let page = build_message_page(1, vec![message]);

        assert_eq!(page.limit, 1);
        assert!(page.has_more);
        assert_eq!(
            page.next_cursor,
            Some(MessagePageCursor {
                before_created_at: created_at,
                before_id: Uuid::nil(),
            })
        );
    }

    #[test]
    fn upload_kind_defaults_voice_note_from_filename() {
        let kind = normalize_upload_kind(None, "voice-note-123.ogg", "audio/ogg")
            .expect("normalize voice note");
        assert_eq!(kind, "voice_note");
    }

    #[test]
    fn upload_validation_rejects_unknown_media_combo() {
        assert!(!is_allowed_upload("image", "image/png", "mp4"));
        assert!(is_allowed_upload("video", "video/mp4", "mp4"));
        assert!(is_allowed_upload("voice_note", "audio/ogg", "ogg"));
    }
}

async fn mark_messages_read(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    headers: HeaderMap,
    Path(room_id): Path<Uuid>,
    Json(req): Json<UpdateReceiptsRequest>,
) -> Result<Json<serde_json::Value>> {
    ensure_room_member(&state, room_id, user_id).await?;
    let idempotency_key = extract_idempotency_key(&headers)?;
    if let Some(existing) = load_idempotent_response::<serde_json::Value>(
        &state,
        user_id,
        "mark_messages_read",
        idempotency_key.as_deref(),
    )
    .await?
    {
        return Ok(Json(existing));
    }
    let mut message_ids = req.message_ids;
    message_ids.sort_unstable();
    message_ids.dedup();

    if message_ids.is_empty() {
        return Ok(Json(serde_json::json!({ "ok": true })));
    }

    let mut tx = state.db.begin().await?;
    sqlx::query(
        r#"
        UPDATE message_receipts mr
        SET delivered_at = COALESCE(mr.delivered_at, NOW()),
            read_at = COALESCE(mr.read_at, NOW())
        FROM messages m
        WHERE mr.message_id = m.id
          AND mr.message_id = ANY($1)
          AND m.room_id = $2
          AND mr.user_id = $3
          AND m.sender_id <> $3
        "#,
    )
    .bind(&message_ids)
    .bind(room_id)
    .bind(user_id)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        r#"
        UPDATE room_members
        SET last_read_at = NOW()
        WHERE room_id = $1 AND user_id = $2
        "#,
    )
    .bind(room_id)
    .bind(user_id)
    .execute(&mut *tx)
    .await?;

    if let Some(server_id) =
        sqlx::query_scalar::<_, Option<Uuid>>("SELECT server_id FROM rooms WHERE id = $1")
            .bind(room_id)
            .fetch_optional(&mut *tx)
            .await?
            .flatten()
    {
        sqlx::query(
            r#"
            UPDATE room_members
            SET last_read_at = NOW()
            WHERE room_id = $1 AND user_id = $2
            "#,
        )
        .bind(server_id)
        .bind(user_id)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;

    let member_ids = room_member_ids(&state, room_id).await?;
    broadcast_receipt_updates(&state, room_id, &member_ids, &message_ids).await?;
    publish_room_updated_for_user(&state, room_id, user_id).await?;
    if let Some(server_id) = fetch_room_parent_server_id(&state, room_id).await? {
        publish_room_updated_for_user(&state, server_id, user_id).await?;
    }
    let response = serde_json::json!({ "ok": true });
    store_idempotent_response(
        &state,
        user_id,
        "mark_messages_read",
        idempotency_key.as_deref(),
        &response,
    )
    .await?;
    Ok(Json(response))
}
