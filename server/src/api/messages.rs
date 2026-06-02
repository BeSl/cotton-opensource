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
        MessagePageCursor, MessageReactionEvent, MessageWithSender, ReactionAction,
        SendMessageRequest, UpdateMessageRequest,
        UpdateReceiptsRequest, UploadedAttachmentResponse, WsEvent, WsEventKind,
    },
    AppState,
};

#[path = "messages_events.rs"]
mod messages_events;
#[path = "messages_queries.rs"]
mod messages_queries;
#[path = "messages_validation.rs"]
mod messages_validation;

use self::messages_events::{
    audit_upload_failure, broadcast_receipt_updates_in_tx,
    log_message_event_publish_failure, publish_room_updated_for_user,
    publish_room_updates_for_message_activity, room_member_ids_in_tx,
};
use self::messages_queries::{
    ensure_room_member, fetch_message_context, fetch_messages_by_ids_with_executor,
    fetch_room_messages, fetch_room_parent_server_id, message_permissions, room_member_ids,
    search_room_messages, validate_thread_root_message, MAX_PAGE_SIZE,
};
use self::messages_validation::{
    attachment_bucket, extension_from_filename, is_allowed_upload, matches_file_signature,
    normalize_message_content, normalize_message_type, normalize_reaction_emoji,
    normalize_search_query, normalize_upload_kind, validate_attachment,
    validate_message_content,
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

#[derive(Deserialize)]
struct ReactionRequest {
    emoji: String,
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

    let mut messages = fetch_messages_by_ids_with_executor(&mut *tx, &[message_id], user_id).await?;
    let message = messages.pop().ok_or(AppError::Internal)?;
    let member_ids = room_member_ids_in_tx(&mut tx, room_id).await?;

    if let Err(err) = crate::outbox::enqueue_event(
        &mut *tx,
        &WsEvent {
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
        },
    )
    .await {
        log_message_event_publish_failure("send_message", room_id, &AppError::Internal);
        tracing::warn!(error = ?err, "message created event publish failed");
    }

    tx.commit().await?;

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

    let mut tx = state.db.begin().await?;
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
    .fetch_optional(&mut *tx)
    .await?;

    if updated.is_none() {
        return Err(AppError::NotFound("Message not found".to_string()));
    }

    sqlx::query("UPDATE rooms SET updated_at = NOW() WHERE id = $1")
        .bind(room_id)
        .execute(&mut *tx)
        .await?;

    let mut messages = fetch_messages_by_ids_with_executor(&mut *tx, &[message_id], user_id).await?;
    let message = messages.pop().ok_or(AppError::Internal)?;
    let member_ids = room_member_ids_in_tx(&mut tx, room_id).await?;

    if let Err(err) = crate::outbox::enqueue_event(
        &mut *tx,
        &WsEvent {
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
        },
    )
    .await {
        log_message_event_publish_failure("update_message", room_id, &AppError::Internal);
        tracing::warn!(error = ?err, "message updated event publish failed");
    }

    tx.commit().await?;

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

    let mut tx = state.db.begin().await?;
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
    .fetch_optional(&mut *tx)
    .await?;

    if deleted.is_none() {
        return Err(AppError::NotFound("Message not found".to_string()));
    }

    sqlx::query("UPDATE rooms SET updated_at = NOW() WHERE id = $1")
        .bind(room_id)
        .execute(&mut *tx)
        .await?;

    let member_ids = room_member_ids_in_tx(&mut tx, room_id).await?;
    if let Err(err) = crate::outbox::enqueue_event(
        &mut *tx,
        &WsEvent {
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
        },
    )
    .await {
        log_message_event_publish_failure("delete_message", room_id, &AppError::Internal);
        tracing::warn!(error = ?err, "message deleted event publish failed");
    }

    tx.commit().await?;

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
    crate::outbox::enqueue_event(
        &state.db,
        &WsEvent {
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
        },
    )
    .await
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

        let uploads_dir = std::path::Path::new(&state.config.upload_dir)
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

    let member_ids = room_member_ids_in_tx(&mut tx, room_id).await?;
    broadcast_receipt_updates_in_tx(&mut tx, room_id, &member_ids, &message_ids).await?;
    tx.commit().await?;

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

    let member_ids = room_member_ids_in_tx(&mut tx, room_id).await?;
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
    broadcast_receipt_updates_in_tx(&mut tx, room_id, &member_ids, &message_ids).await?;
    tx.commit().await?;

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
