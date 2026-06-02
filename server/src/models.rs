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

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct UserPasskey {
    pub id: Uuid,
    pub user_id: Uuid,
    pub credential_id: String,
    pub public_key: String,
    pub sign_count: i64,
    pub nickname: Option<String>,
    pub transports: Vec<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub last_used_at: Option<DateTime<Utc>>,
    pub revoked_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserPasskeySummary {
    pub id: Uuid,
    pub nickname: Option<String>,
    pub transports: Vec<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub last_used_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct UserSession {
    pub id: Uuid,
    pub user_id: Uuid,
    pub device_name: String,
    pub platform: Option<String>,
    pub app_version: Option<String>,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
    pub refresh_token_hash: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub last_used_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
    pub revoked_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserSessionSummary {
    pub id: Uuid,
    pub device_name: String,
    pub platform: Option<String>,
    pub app_version: Option<String>,
    pub ip_address: Option<String>,
    pub current: bool,
    pub created_at: DateTime<Utc>,
    pub last_used_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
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
pub struct MessageReactionSummary {
    pub emoji: String,
    pub count: i64,
    #[serde(default)]
    pub reacted_by_viewer: bool,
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
    #[serde(default)]
    pub reactions: Vec<MessageReactionSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ReactionAction {
    #[serde(rename = "add")]
    Add,
    #[serde(rename = "remove")]
    Remove,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessageReactionEvent {
    pub room_id: Uuid,
    pub message_id: Uuid,
    pub user_id: Uuid,
    pub emoji: String,
    pub action: ReactionAction,
    pub created_at: DateTime<Utc>,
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
    #[serde(rename = "message.reaction")]
    MessageReaction,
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
    pub reaction: Option<MessageReactionEvent>,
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
    pub audio_only: Option<bool>,
    pub with_video: Option<bool>,
    pub with_screen_share: Option<bool>,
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
    pub with_video: bool,
    pub with_screen_share: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VoiceStateCommand {
    pub room_id: Uuid,
    pub joined: bool,
    pub muted: bool,
    pub preferred_input_id: Option<String>,
    pub video_enabled: Option<bool>,
    pub screen_share_enabled: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VoiceEvent {
    pub room_id: Uuid,
    pub user_id: Uuid,
    pub joined: bool,
    pub muted: bool,
    pub preferred_input_id: Option<String>,
    pub video_enabled: bool,
    pub screen_share_enabled: bool,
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
#[serde(deny_unknown_fields)]
pub struct RegisterRequest {
    pub username: String,
    pub email: String,
    pub password: String,
    pub display_name: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Serialize)]
pub struct AuthResponse {
    pub token: String,
    pub refresh_token: String,
    pub session: UserSessionSummary,
    pub user: User,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RefreshTokenRequest {
    pub refresh_token: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RevokeSessionRequest {
    pub session_id: Uuid,
}

#[derive(Debug, Serialize)]
pub struct SessionMutationResponse {
    pub ok: bool,
    pub session_id: Option<Uuid>,
    pub revoked_count: Option<u64>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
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
#[serde(deny_unknown_fields)]
pub struct CreateDirectRoomRequest {
    pub user_id: Uuid,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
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
#[serde(deny_unknown_fields)]
pub struct UpdateProfileRequest {
    pub display_name: Option<String>,
    pub avatar_url: Option<String>,
    pub bio: Option<String>,
    pub accent_color: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct UpdateRoomRequest {
    pub name: Option<String>,
    pub topic: Option<String>,
    pub icon_url: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SetRoomPinnedRequest {
    pub pinned: bool,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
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
#[serde(deny_unknown_fields)]
pub struct UploadAttachmentRequest {
    pub kind: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AddRoomMembersRequest {
    pub member_ids: Vec<Uuid>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct UpdateReceiptsRequest {
    pub message_ids: Vec<Uuid>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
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
#[serde(deny_unknown_fields)]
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
            reaction: None,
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
