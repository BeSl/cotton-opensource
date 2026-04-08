use std::collections::HashMap;
use std::path::Path as FsPath;

use axum::{
    extract::{Multipart, Path, Query, State},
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
    models::{
        Message, MessageAttachment, MessageReceiptSummary, MessageSender, MessageWithSender,
        SendMessageRequest, UpdateReceiptsRequest, UploadedAttachmentResponse, WsEvent,
    },
    AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/{room_id}", post(send_message).get(get_messages))
        .route("/{room_id}/attachments", post(upload_attachment))
        .route("/{room_id}/receipts/delivered", post(mark_messages_delivered))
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

fn default_limit() -> i64 {
    100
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
    sender_username: String,
    sender_display_name: Option<String>,
    sender_avatar_url: Option<String>,
    reply_to_message_id: Option<Uuid>,
    reply_to_content: Option<String>,
    reply_to_created_at: Option<DateTime<Utc>>,
    reply_to_sender_id: Option<Uuid>,
    reply_to_sender_display_name: Option<String>,
    thread_root_message_id: Option<Uuid>,
}

#[derive(sqlx::FromRow)]
struct ReceiptRow {
    message_id: Uuid,
    total_recipients: i64,
    delivered_count: i64,
    read_count: i64,
}

fn parse_attachments(value: serde_json::Value) -> Vec<MessageAttachment> {
    serde_json::from_value(value).unwrap_or_default()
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

fn validate_attachment(attachment: &MessageAttachment) -> Result<()> {
    let kind = attachment.kind.as_str();
    let mime = attachment.mime_type.trim().to_lowercase();

    if attachment.url.trim().is_empty() || attachment.file_name.trim().is_empty() {
        return Err(AppError::BadRequest("Attachment metadata is incomplete".to_string()));
    }
    if attachment.size_bytes <= 0 {
        return Err(AppError::BadRequest("Attachment size must be positive".to_string()));
    }
    if kind != "image" && kind != "video" && kind != "audio" && kind != "voice_note" && kind != "file" {
        return Err(AppError::BadRequest("Unsupported attachment type".to_string()));
    }
    if kind == "voice_note" && !mime.starts_with("audio/") {
        return Err(AppError::BadRequest("Voice notes must use an audio mime type".to_string()));
    }
    Ok(())
}

fn extension_from_filename(filename: &str) -> Option<String> {
    FsPath::new(filename)
        .extension()
        .and_then(|value| value.to_str())
        .map(|value| value.trim().to_lowercase())
        .filter(|value| !value.is_empty() && value.len() <= 10)
}

fn map_message(row: MessageRow, receipt: MessageReceiptSummary) -> MessageWithSender {
    MessageWithSender {
        id: row.id,
        room_id: row.room_id,
        sender_id: row.sender_id,
        content: row.content,
        message_type: row.message_type,
        attachments: parse_attachments(row.attachments),
        created_at: row.created_at,
        sender: MessageSender {
            id: row.sender_id,
            username: row.sender_username,
            display_name: row.sender_display_name,
            avatar_url: row.sender_avatar_url,
        },
        receipts: receipt,
        reply_to: row.reply_to_message_id.map(|id| crate::models::MessageSummary {
            id,
            content: row.reply_to_content.unwrap_or_default(),
            created_at: row.reply_to_created_at.expect("reply_to_created_at present"),
            sender_id: row.reply_to_sender_id.expect("reply_to_sender_id present"),
            sender_display_name: row.reply_to_sender_display_name,
        }),
        thread_root_message_id: row.thread_root_message_id,
    }
}

fn receipt_map(rows: Vec<ReceiptRow>) -> HashMap<Uuid, MessageReceiptSummary> {
    rows.into_iter()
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
        .collect()
}

async fn room_member_ids(state: &AppState, room_id: Uuid) -> Result<Vec<Uuid>> {
    Ok(sqlx::query_scalar::<_, Uuid>(
        "SELECT user_id FROM room_members WHERE room_id = $1",
    )
    .bind(room_id)
    .fetch_all(&state.db)
    .await?)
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

    Ok(receipt_map(rows))
}

async fn fetch_messages_by_ids(state: &AppState, message_ids: &[Uuid]) -> Result<Vec<MessageWithSender>> {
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
            u.username AS sender_username,
            u.display_name AS sender_display_name,
            u.avatar_url AS sender_avatar_url,
            parent.id AS reply_to_message_id,
            parent.content AS reply_to_content,
            parent.created_at AS reply_to_created_at,
            parent.sender_id AS reply_to_sender_id,
            parent_sender.display_name AS reply_to_sender_display_name,
            m.thread_root_message_id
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

    let receipts = fetch_receipt_summaries(state, message_ids).await?;

    Ok(rows
        .into_iter()
        .map(|row| {
            let receipt = receipts.get(&row.id).cloned().unwrap_or(MessageReceiptSummary {
                message_id: row.id,
                total_recipients: 0,
                delivered_count: 0,
                read_count: 0,
            });
            map_message(row, receipt)
        })
        .collect())
}

async fn fetch_room_messages(
    state: &AppState,
    room_id: Uuid,
    limit: i64,
    before_created_at: Option<DateTime<Utc>>,
    before_id: Option<Uuid>,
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
            u.username AS sender_username,
            u.display_name AS sender_display_name,
            u.avatar_url AS sender_avatar_url,
            parent.id AS reply_to_message_id,
            parent.content AS reply_to_content,
            parent.created_at AS reply_to_created_at,
            parent.sender_id AS reply_to_sender_id,
            parent_sender.display_name AS reply_to_sender_display_name,
            m.thread_root_message_id
        FROM messages m
        INNER JOIN users u ON u.id = m.sender_id
        LEFT JOIN messages parent ON parent.id = m.reply_to_message_id
        LEFT JOIN users parent_sender ON parent_sender.id = parent.sender_id
        WHERE m.room_id = $1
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
    .bind(limit.clamp(1, 200))
    .fetch_all(&state.db)
    .await?;

    let message_ids: Vec<Uuid> = rows.iter().map(|row| row.id).collect();
    let receipts = fetch_receipt_summaries(state, &message_ids).await?;

    Ok(rows
        .into_iter()
        .map(|row| {
            let receipt = receipts.get(&row.id).cloned().unwrap_or(MessageReceiptSummary {
                message_id: row.id,
                total_recipients: 0,
                delivered_count: 0,
                read_count: 0,
            });
            map_message(row, receipt)
        })
        .collect())
}

async fn broadcast_receipt_updates(state: &AppState, room_id: Uuid, message_ids: &[Uuid]) -> Result<()> {
    let summaries = fetch_receipt_summaries(state, message_ids).await?;
    let member_ids = room_member_ids(state, room_id).await?;

    for summary in summaries.into_values() {
        state
            .realtime_bus
            .publish_durable(&WsEvent {
                kind: "message.receipt".to_string(),
                room_id: Some(room_id),
                user_ids: member_ids.clone(),
                room: None,
                message: None,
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

async fn send_message(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path(room_id): Path<Uuid>,
    Json(req): Json<SendMessageRequest>,
) -> Result<Json<MessageWithSender>> {
    ensure_room_member(&state, room_id, user_id).await?;

    let content = req.content.trim();
    let attachments = req.attachments.unwrap_or_default();
    let message_type = normalize_message_type(req.message_type.as_deref())?;

    if content.is_empty() && attachments.is_empty() {
        return Err(AppError::BadRequest("Message cannot be empty".to_string()));
    }
    if content.len() > 4000 {
        return Err(AppError::BadRequest("Message is too large".to_string()));
    }
    if attachments.len() > 8 {
        return Err(AppError::BadRequest("Too many attachments in one message".to_string()));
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
        let reply_room_id = sqlx::query_scalar::<_, Uuid>(
            "SELECT room_id FROM messages WHERE id = $1",
        )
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
            None => {
                return Err(AppError::NotFound("Reply target not found".to_string()))
            }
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

    state
        .realtime_bus
        .publish_durable(&WsEvent {
            kind: "message.created".to_string(),
            room_id: Some(room_id),
            user_ids: member_ids,
            room: None,
            message: Some(message.clone()),
            receipt: None,
            typing: None,
            presence: None,
            call: None,
            voice: None,
        })
        .await
        .map_err(|_| AppError::Internal)?;

    tracing::info!(
        audit_event = "send_message",
        user_id = %user_id,
        room_id = %room_id,
        message_id = %message.id,
        message_type = %message.message_type,
        "audit"
    );

    Ok(Json(message))
}

async fn upload_attachment(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path(room_id): Path<Uuid>,
    mut multipart: Multipart,
) -> Result<Json<UploadedAttachmentResponse>> {
    ensure_room_member(&state, room_id, user_id).await?;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|_| AppError::BadRequest("Invalid multipart payload".to_string()))?
    {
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
            return Err(AppError::BadRequest("Uploaded file is empty".to_string()));
        }
        if data.len() > state.config.max_upload_size {
            return Err(AppError::BadRequest("Uploaded file is too large".to_string()));
        }

        let kind = infer_kind_from_mime(&mime_type).to_string();
        let extension = extension_from_filename(&file_name).unwrap_or_else(|| match kind.as_str() {
            "image" => "jpg".to_string(),
            "video" => "mp4".to_string(),
            "audio" => "mp3".to_string(),
            _ => "bin".to_string(),
        });

        let folder = if kind == "image" {
            "images"
        } else if kind == "video" {
            "videos"
        } else if kind == "audio" {
            "audio"
        } else {
            "files"
        };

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
        file.write_all(&data).await.map_err(|_| AppError::Internal)?;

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

    Err(AppError::BadRequest("File field is required".to_string()))
}

async fn get_messages(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path(room_id): Path<Uuid>,
    Query(query): Query<MessageQuery>,
) -> Result<Json<Vec<MessageWithSender>>> {
    ensure_room_member(&state, room_id, user_id).await?;
    Ok(Json(
        fetch_room_messages(
            &state,
            room_id,
            query.limit,
            query.before_created_at,
            query.before_id,
        )
        .await?,
    ))
}

async fn mark_messages_delivered(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path(room_id): Path<Uuid>,
    Json(req): Json<UpdateReceiptsRequest>,
) -> Result<Json<serde_json::Value>> {
    ensure_room_member(&state, room_id, user_id).await?;
    if req.message_ids.is_empty() {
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
    .bind(&req.message_ids)
    .bind(room_id)
    .bind(user_id)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;

    broadcast_receipt_updates(&state, room_id, &req.message_ids).await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

async fn mark_messages_read(
    State(state): State<AppState>,
    AuthUser(user_id): AuthUser,
    Path(room_id): Path<Uuid>,
    Json(req): Json<UpdateReceiptsRequest>,
) -> Result<Json<serde_json::Value>> {
    ensure_room_member(&state, room_id, user_id).await?;
    if req.message_ids.is_empty() {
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
    .bind(&req.message_ids)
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
    tx.commit().await?;

    broadcast_receipt_updates(&state, room_id, &req.message_ids).await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}
