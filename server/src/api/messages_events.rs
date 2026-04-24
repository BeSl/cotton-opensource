use axum::http::HeaderMap;
use serde_json::json;
use uuid::Uuid;

use crate::{
    error::{AppError, Result},
    models::{WsEvent, WsEventKind},
    AppState,
};

use super::messages_queries::{
    fetch_receipt_summaries_with_executor, fetch_room_parent_server_id, room_member_ids,
    room_member_ids_with_executor,
};

pub(crate) async fn audit_upload_failure(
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

pub(crate) async fn publish_room_updated_for_members(state: &AppState, room_id: Uuid) -> Result<()> {
    let member_ids = room_member_ids(state, room_id).await?;
    if member_ids.is_empty() {
        return Ok(());
    }
    crate::api::rooms::publish_room_updated_event(state, room_id, &member_ids).await
}

pub(crate) async fn publish_room_updates_for_message_activity(
    state: &AppState,
    room_id: Uuid,
) -> Result<()> {
    publish_room_updated_for_members(state, room_id).await?;
    if let Some(server_id) = fetch_room_parent_server_id(state, room_id).await? {
        publish_room_updated_for_members(state, server_id).await?;
    }
    Ok(())
}

pub(crate) fn log_message_event_publish_failure(action: &str, room_id: Uuid, err: &AppError) {
    tracing::warn!(
        action = action,
        room_id = %room_id,
        error = ?err,
        "message event publish failed after database commit"
    );
}

pub(crate) async fn publish_room_updated_for_user(
    state: &AppState,
    room_id: Uuid,
    user_id: Uuid,
) -> Result<()> {
    crate::api::rooms::publish_room_updated_event(state, room_id, &[user_id]).await
}

pub(crate) async fn broadcast_receipt_updates_in_tx(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    room_id: Uuid,
    member_ids: &[Uuid],
    message_ids: &[Uuid],
) -> Result<()> {
    let summaries = fetch_receipt_summaries_with_executor(&mut **tx, message_ids).await?;

    for summary in summaries.into_values() {
        crate::outbox::enqueue_event(
            &mut **tx,
            &WsEvent {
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
            },
        )
        .await?;
    }

    Ok(())
}

pub(crate) async fn room_member_ids_in_tx(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    room_id: Uuid,
) -> Result<Vec<Uuid>> {
    room_member_ids_with_executor(&mut **tx, room_id).await
}
