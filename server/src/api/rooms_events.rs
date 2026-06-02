use uuid::Uuid;

use crate::{
    error::{AppError, Result},
    models::{RoomMemberProfile, WsEvent, WsEventKind},
    AppState,
};

use super::rooms_queries::{
    fetch_room_participants, fetch_room_participants_with_executor, fetch_room_summaries_for_users,
    fetch_room_summaries_for_users_with_executor,
};

pub(crate) async fn publish_room_event(
    state: &AppState,
    kind: &str,
    room_id: Uuid,
    user_ids: &[Uuid],
) -> Result<()> {
    let participants = fetch_room_participants(state, room_id).await?;
    publish_room_event_with_participants(state, kind, room_id, user_ids, participants).await
}

pub(crate) async fn publish_room_event_with_participants(
    state: &AppState,
    kind: &str,
    room_id: Uuid,
    user_ids: &[Uuid],
    participants: Vec<RoomMemberProfile>,
) -> Result<()> {
    if user_ids.is_empty() {
        return Ok(());
    }

    let summaries = fetch_room_summaries_for_users(state, room_id, user_ids).await?;
    let event_kind = match kind {
        "chat.created" => WsEventKind::ChatCreated,
        "chat.updated" => WsEventKind::ChatUpdated,
        _ => return Err(AppError::Internal),
    };

    for user_id in user_ids {
        let mut room = summaries
            .get(user_id)
            .cloned()
            .ok_or_else(|| AppError::NotFound("Room not found".to_string()))?;
        room.participants = participants.clone();

        crate::outbox::enqueue_event(
            &state.db,
            &WsEvent {
                kind: event_kind.clone(),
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
            },
        )
        .await?;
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

pub(crate) async fn enqueue_room_event_in_tx(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    kind: &str,
    room_id: Uuid,
    user_ids: &[Uuid],
) -> Result<()> {
    let participants = fetch_room_participants_with_executor(&mut **tx, room_id).await?;
    enqueue_room_event_with_participants_in_tx(tx, kind, room_id, user_ids, participants).await
}

pub(crate) async fn enqueue_room_event_with_participants_in_tx(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    kind: &str,
    room_id: Uuid,
    user_ids: &[Uuid],
    participants: Vec<RoomMemberProfile>,
) -> Result<()> {
    if user_ids.is_empty() {
        return Ok(());
    }

    let summaries = fetch_room_summaries_for_users_with_executor(&mut **tx, room_id, user_ids).await?;
    let event_kind = match kind {
        "chat.created" => WsEventKind::ChatCreated,
        "chat.updated" => WsEventKind::ChatUpdated,
        _ => return Err(AppError::Internal),
    };

    for user_id in user_ids {
        let mut room = summaries
            .get(user_id)
            .cloned()
            .ok_or_else(|| AppError::NotFound("Room not found".to_string()))?;
        room.participants = participants.clone();

        crate::outbox::enqueue_event(
            &mut **tx,
            &WsEvent {
                kind: event_kind.clone(),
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
            },
        )
        .await?;
    }

    Ok(())
}

pub(crate) fn log_room_event_publish_failure(action: &str, room_id: Uuid, err: &AppError) {
    tracing::warn!(
        action = action,
        room_id = %room_id,
        error = ?err,
        "room event publish failed after database commit"
    );
}
