export interface ApiErrorPayload {
  code?: string;
  error?: string;
  message?: string;
}

export interface User {
  id: string;
  username: string;
  email: string;
  display_name: string | null;
  avatar_url: string | null;
  bio?: string | null;
  accent_color?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface UserSessionSummary {
  id: string;
  device_name: string;
  platform?: string | null;
  app_version?: string | null;
  ip_address?: string | null;
  current: boolean;
  created_at: string;
  last_used_at: string;
  expires_at: string;
}

export interface UserProfileAttachmentItem {
  id: string;
  message_id: string;
  room_id: string;
  kind: "image" | "video" | "audio" | "voice_note" | "file";
  url: string;
  mime_type: string;
  file_name: string;
  size_bytes: number;
  created_at: string;
}

export interface UserProfileMediaResponse {
  media: UserProfileAttachmentItem[];
  audio: UserProfileAttachmentItem[];
}

export interface RoomMemberProfile {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}

export interface MessageSummary {
  id: string;
  content: string;
  message_type?: string;
  attachments?: MessageAttachment[];
  created_at: string;
  sender_id: string;
  sender_display_name?: string | null;
}

export interface Room {
  id: string;
  name: string;
  topic: string | null;
  creator_id: string;
  is_direct: boolean;
  room_kind: string;
  server_id?: string | null;
  position?: number;
  icon_url?: string | null;
  created_at: string;
  updated_at: string;
  direct_user?: RoomMemberProfile | null;
  participants: RoomMemberProfile[];
  unread_count: number;
  is_pinned?: boolean;
  pinned_at?: string | null;
  last_read_at?: string | null;
  last_message?: MessageSummary | null;
}

export interface MessageReceiptSummary {
  message_id: string;
  total_recipients: number;
  delivered_count: number;
  read_count: number;
}

export interface MessageReactionSummary {
  emoji: string;
  count: number;
  reacted_by_viewer?: boolean;
}

export interface MessageSender {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}

export interface MessageAttachment {
  id: string;
  kind: "image" | "video" | "audio" | "voice_note" | "file";
  url: string;
  mime_type: string;
  file_name: string;
  size_bytes: number;
}

export interface Message {
  id: string;
  room_id: string;
  sender_id: string;
  content: string;
  message_type: string;
  attachments?: MessageAttachment[];
  created_at: string;
  updated_at?: string;
  deleted_at?: string | null;
  sender: MessageSender;
  receipts: MessageReceiptSummary;
  reply_to?: MessageSummary | null;
  thread_root_message_id?: string | null;
  reactions?: MessageReactionSummary[] | null;
}

export type ReactionAction = "add" | "remove";

export interface MessageReactionEvent {
  room_id: string;
  message_id: string;
  user_id: string;
  emoji: string;
  action: ReactionAction;
  created_at: string;
}

export interface DeleteMessageResponse {
  ok: boolean;
  room_id: string;
  message_id: string;
  deleted_by_user_id: string;
}

export interface MessagePageCursor {
  before_created_at: string;
  before_id: string;
}

export interface MessagePage<TMessage> {
  items: TMessage[];
  limit: number;
  has_more: boolean;
  next_cursor: MessagePageCursor | null;
}

export interface MessageContext<TMessage> {
  items: TMessage[];
  anchor_message_id: string;
}

export interface TypingEvent {
  user_id: string;
  room_id: string;
  is_typing: boolean;
  activity?: "typing" | "recording_voice" | null;
}

export interface PresenceEvent {
  user_id: string;
  state: string;
  last_seen_at: string;
}

export interface CallEvent {
  room_id: string;
  user_id: string;
  target_user_id?: string | null;
  action: string;
  sdp?: string | null;
  candidate?: string | null;
  mid?: string | null;
  mline_index?: number | null;
  audio_only: boolean;
  with_video: boolean;
  with_screen_share: boolean;
}

export interface VoiceEvent {
  room_id: string;
  user_id: string;
  joined: boolean;
  muted: boolean;
  preferred_input_id?: string | null;
  video_enabled: boolean;
  screen_share_enabled: boolean;
  participant_user_ids?: string[];
  participant_count?: number;
  source?: string | null;
}

export type WsEventKind =
  | "chat.created"
  | "chat.updated"
  | "chat.deleted"
  | "message.created"
  | "message.updated"
  | "message.deleted"
  | "message.reaction"
  | "message.receipt"
  | "typing.updated"
  | "presence.updated"
  | "call.signal"
  | "voice.updated";

export interface WsEvent {
  kind: WsEventKind;
  room_id?: string | null;
  message_id?: string | null;
  user_ids?: string[];
  room?: Room | null;
  message?: Message | null;
  reaction?: MessageReactionEvent | null;
  receipt?: MessageReceiptSummary | null;
  typing?: TypingEvent | null;
  presence?: PresenceEvent | null;
  call?: CallEvent | null;
  voice?: VoiceEvent | null;
}

export type WsClientCommandKind = "typing" | "call.signal" | "voice.state";

export interface TypingCommandPayload {
  kind: "typing";
  typing: {
    room_id: string;
    is_typing: boolean;
    activity?: "typing" | "recording_voice" | null;
  };
}

export interface CallSignalCommandPayload {
  kind: "call.signal";
  call: {
    room_id: string;
    target_user_id: string;
    action?: string | null;
    sdp?: string | null;
    candidate?: string | null;
    mid?: string | null;
    mline_index?: number | null;
    audio_only?: boolean | null;
    with_video?: boolean | null;
    with_screen_share?: boolean | null;
  };
}

export interface VoiceStateCommandPayload {
  kind: "voice.state";
  voice: {
    room_id: string;
    joined: boolean;
    muted: boolean;
    preferred_input_id?: string | null;
    video_enabled?: boolean | null;
    screen_share_enabled?: boolean | null;
  };
}

export type WsClientCommand =
  | TypingCommandPayload
  | CallSignalCommandPayload
  | VoiceStateCommandPayload;

export interface AuthResponse {
  token: string;
  refresh_token: string;
  session: UserSessionSummary;
  user: User;
}

export interface LiveKitTokenResponse {
  url: string;
  token: string;
  room_name: string;
}

export interface UploadedAttachmentResponse {
  attachment: MessageAttachment;
}
