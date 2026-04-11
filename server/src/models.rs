use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub struct MessagePageCursor {
    pub before_created_at: DateTime<Utc>,
    pub before_id: Uuid,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct MessagePage<T> {
    pub items: Vec<T>,
    pub limit: i64,
    pub has_more: bool,
    pub next_cursor: Option<MessagePageCursor>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct MessageContext<T> {
    pub items: Vec<T>,
    pub anchor_message_id: Uuid,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct User {
    pub id: Uuid,
    pub username: String,
    pub email: String,
    #[serde(skip_serializing)]
    pub password_hash: String,
    pub display_name: Option<String>,
    pub avatar_url: Option<String>,
    pub bio: Option<String>,
    pub accent_color: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserProfileAttachmentItem {
    pub id: String,
    pub message_id: Uuid,
    pub room_id: Uuid,
    pub kind: String,
    pub url: String,
    pub mime_type: String,
    pub file_name: String,
    pub size_bytes: i64,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserProfileMediaResponse {
    #[serde(default)]
    pub media: Vec<UserProfileAttachmentItem>,
    #[serde(default)]
    pub audio: Vec<UserProfileAttachmentItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct Room {
    pub id: Uuid,
    pub name: String,
    pub topic: Option<String>,
    pub creator_id: Uuid,
    pub is_direct: bool,
    pub room_kind: String,
    pub server_id: Option<Uuid>,
    pub position: i32,
    pub icon_url: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct RoomMemberProfile {
    pub id: Uuid,
    pub username: String,
    pub display_name: Option<String>,
    pub avatar_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RoomSummary {
    pub id: Uuid,
    pub name: String,
    pub topic: Option<String>,
    pub creator_id: Uuid,
    pub is_direct: bool,
    pub room_kind: String,
    pub server_id: Option<Uuid>,
    pub position: i32,
    pub icon_url: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub direct_user: Option<RoomMemberProfile>,
    pub participants: Vec<RoomMemberProfile>,
    pub unread_count: i64,
    pub is_pinned: bool,
    pub pinned_at: Option<DateTime<Utc>>,
    pub last_read_at: Option<DateTime<Utc>>,
    pub last_message: Option<MessageSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct Message {
    pub id: Uuid,
    pub room_id: Uuid,
    pub sender_id: Uuid,
    pub content: String,
    pub message_type: String,
    pub attachments: Value,
    pub reply_to_message_id: Option<Uuid>,
    pub thread_root_message_id: Option<Uuid>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub deleted_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessageAttachment {
    pub id: String,
    pub kind: String,
    pub url: String,
    pub mime_type: String,
    pub file_name: String,
    pub size_bytes: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessageReceiptSummary {
    pub message_id: Uuid,
    pub total_recipients: i64,
    pub delivered_count: i64,
    pub read_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessageSender {
    pub id: Uuid,
    pub username: String,
    pub display_name: Option<String>,
    pub avatar_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessageSummary {
    pub id: Uuid,
    pub content: String,
    pub message_type: Option<String>,
    #[serde(default)]
    pub attachments: Vec<MessageAttachment>,
    pub created_at: DateTime<Utc>,
    pub sender_id: Uuid,
    pub sender_display_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessageWithSender {
    pub id: Uuid,
    pub room_id: Uuid,
    pub sender_id: Uuid,
    pub content: String,
    pub message_type: String,
    #[serde(default)]
    pub attachments: Vec<MessageAttachment>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub deleted_at: Option<DateTime<Utc>>,
    pub sender: MessageSender,
    pub receipts: MessageReceiptSummary,
    pub reply_to: Option<MessageSummary>,
    pub thread_root_message_id: Option<Uuid>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum WsEventKind {
    #[serde(rename = "chat.created")]
    ChatCreated,
    #[serde(rename = "chat.updated")]
    ChatUpdated,
    #[serde(rename = "chat.deleted")]
    ChatDeleted,
    #[serde(rename = "message.created")]
    MessageCreated,
    #[serde(rename = "message.updated")]
    MessageUpdated,
    #[serde(rename = "message.deleted")]
    MessageDeleted,
    #[serde(rename = "message.receipt")]
    MessageReceipt,
    #[serde(rename = "typing.updated")]
    TypingUpdated,
    #[serde(rename = "presence.updated")]
    PresenceUpdated,
    #[serde(rename = "call.signal")]
    CallSignal,
    #[serde(rename = "voice.updated")]
    VoiceUpdated,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WsEvent {
    pub kind: WsEventKind,
    pub room_id: Option<Uuid>,
    pub message_id: Option<Uuid>,
    #[serde(default)]
    pub user_ids: Vec<Uuid>,
    pub room: Option<RoomSummary>,
    pub message: Option<MessageWithSender>,
    pub receipt: Option<MessageReceiptSummary>,
    pub typing: Option<TypingEvent>,
    pub presence: Option<PresenceEvent>,
    pub call: Option<CallEvent>,
    pub voice: Option<VoiceEvent>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TypingEvent {
    pub user_id: Uuid,
    pub room_id: Uuid,
    pub is_typing: bool,
    pub activity: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PresenceEvent {
    pub user_id: Uuid,
    pub state: String,
    pub last_seen_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CallSignalPayload {
    pub room_id: Uuid,
    pub target_user_id: Uuid,
    pub action: Option<String>,
    pub sdp: Option<String>,
    pub candidate: Option<String>,
    pub mid: Option<String>,
    pub mline_index: Option<u16>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CallEvent {
    pub room_id: Uuid,
    pub user_id: Uuid,
    pub target_user_id: Option<Uuid>,
    pub action: String,
    pub sdp: Option<String>,
    pub candidate: Option<String>,
    pub mid: Option<String>,
    pub mline_index: Option<u16>,
    pub audio_only: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VoiceStateCommand {
    pub room_id: Uuid,
    pub joined: bool,
    pub muted: bool,
    pub preferred_input_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VoiceEvent {
    pub room_id: Uuid,
    pub user_id: Uuid,
    pub joined: bool,
    pub muted: bool,
    pub preferred_input_id: Option<String>,
    #[serde(default)]
    pub participant_user_ids: Vec<Uuid>,
    pub participant_count: i64,
    pub source: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct LiveKitTokenResponse {
    pub url: String,
    pub token: String,
    pub room_name: String,
}

#[derive(Debug, Deserialize)]
pub struct RegisterRequest {
    pub username: String,
    pub email: String,
    pub password: String,
    pub display_name: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Serialize)]
pub struct AuthResponse {
    pub token: String,
    pub user: User,
}

#[derive(Debug, Deserialize)]
pub struct CreateRoomRequest {
    pub name: String,
    pub topic: Option<String>,
    pub is_direct: bool,
    pub member_ids: Option<Vec<Uuid>>,
    pub room_kind: Option<String>,
    pub server_id: Option<Uuid>,
    pub icon_url: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CreateDirectRoomRequest {
    pub user_id: Uuid,
}

#[derive(Debug, Deserialize)]
pub struct SendMessageRequest {
    pub content: String,
    pub message_type: Option<String>,
    pub attachments: Option<Vec<MessageAttachment>>,
    pub reply_to_message_id: Option<Uuid>,
}

#[derive(Debug, Serialize)]
pub struct UploadedAttachmentResponse {
    pub attachment: MessageAttachment,
}

#[derive(Debug, Deserialize)]
pub struct UpdateProfileRequest {
    pub display_name: Option<String>,
    pub avatar_url: Option<String>,
    pub bio: Option<String>,
    pub accent_color: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateRoomRequest {
    pub name: Option<String>,
    pub topic: Option<String>,
    pub icon_url: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct SetRoomPinnedRequest {
    pub pinned: bool,
}

#[derive(Debug, Deserialize)]
pub struct UpdateMessageRequest {
    pub content: String,
}

#[derive(Debug, Serialize)]
pub struct DeleteMessageResponse {
    pub ok: bool,
    pub room_id: Uuid,
    pub message_id: Uuid,
    pub deleted_by_user_id: Uuid,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UploadAttachmentRequest {
    pub kind: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct AddRoomMembersRequest {
    pub member_ids: Vec<Uuid>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateReceiptsRequest {
    pub message_ids: Vec<Uuid>,
}

#[derive(Debug, Deserialize)]
pub struct TypingCommand {
    pub room_id: Uuid,
    pub is_typing: bool,
    pub activity: Option<String>,
}

#[derive(Debug, Deserialize)]
pub enum WsClientCommandKind {
    #[serde(rename = "typing")]
    Typing,
    #[serde(rename = "call.signal")]
    CallSignal,
    #[serde(rename = "voice.state")]
    VoiceState,
}

#[derive(Debug, Deserialize)]
pub struct WsClientCommand {
    pub kind: WsClientCommandKind,
    pub typing: Option<TypingCommand>,
    pub call: Option<CallSignalPayload>,
    pub voice: Option<VoiceStateCommand>,
}

impl WsClientCommand {
    pub fn validate(&self) -> Result<(), &'static str> {
        match self.kind {
            WsClientCommandKind::Typing if self.typing.is_some() => Ok(()),
            WsClientCommandKind::CallSignal if self.call.is_some() => Ok(()),
            WsClientCommandKind::VoiceState if self.voice.is_some() => Ok(()),
            WsClientCommandKind::Typing => Err("typing payload is required"),
            WsClientCommandKind::CallSignal => Err("call payload is required"),
            WsClientCommandKind::VoiceState => Err("voice payload is required"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ws_event_kind_serializes_to_protocol_string() {
        let payload = serde_json::to_value(WsEvent {
            kind: WsEventKind::MessageReceipt,
            room_id: None,
            message_id: None,
            user_ids: Vec::new(),
            room: None,
            message: None,
            receipt: None,
            typing: None,
            presence: None,
            call: None,
            voice: None,
        })
        .expect("serialize ws event");

        assert_eq!(payload["kind"], "message.receipt");
    }

    #[test]
    fn ws_client_command_requires_matching_payload() {
        let command: WsClientCommand = serde_json::from_value(serde_json::json!({
            "kind": "typing"
        }))
        .expect("deserialize command");

        assert_eq!(command.validate(), Err("typing payload is required"));
    }
}
