export interface User {
  id: string;
  username: string;
  email: string;
  display_name: string | null;
  avatar_url: string | null;
  bio?: string | null;
  accent_color?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RoomMemberProfile {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}

export type PresenceState = "online" | "offline";

export interface Room {
  id: string;
  name: string;
  topic: string | null;
  creator_id: string;
  is_direct: boolean;
  room_kind: "dm" | "group" | "server" | "server_text" | "server_voice";
  server_id?: string | null;
  position?: number;
  icon_url?: string | null;
  created_at: string;
  updated_at: string;
  direct_user?: RoomMemberProfile | null;
  participants: RoomMemberProfile[];
  unread_count: number;
  last_read_at?: string | null;
  last_message?: MessageSummary | null;
}

export interface MessageSummary {
  id: string;
  content: string;
  created_at: string;
  sender_id: string;
  sender_display_name?: string | null;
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
  sender: MessageSender;
  receipts: MessageReceiptSummary;
  reply_to?: MessageSummary | null;
  thread_root_message_id?: string | null;
}

export interface MessageReceiptSummary {
  message_id: string;
  total_recipients: number;
  delivered_count: number;
  read_count: number;
}

export interface TypingEvent {
  user_id: string;
  room_id: string;
  is_typing: boolean;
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
}

export interface CallSignalCommand {
  room_id: string;
  target_user_id: string;
  action?: string;
  sdp?: string | null;
  candidate?: string | null;
  mid?: string | null;
  mline_index?: number | null;
}

export interface VoiceEvent {
  room_id: string;
  user_id: string;
  joined: boolean;
  muted: boolean;
  preferred_input_id?: string | null;
}

export interface PresenceEvent {
  user_id: string;
  state: PresenceState;
  last_seen_at: string;
}

export interface WsEvent {
  kind: string;
  room_id?: string | null;
  user_ids?: string[];
  room?: Room | null;
  message?: Message | null;
  receipt?: MessageReceiptSummary | null;
  typing?: TypingEvent | null;
  presence?: PresenceEvent | null;
  call?: CallEvent | null;
  voice?: VoiceEvent | null;
}

export interface PaginatedMessagesQuery {
  limit?: number;
  before_created_at?: string;
  before_id?: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface LiveKitTokenResponse {
  url: string;
  token: string;
  room_name: string;
}

export interface ApiErrorPayload {
  code?: string;
  error?: string;
  message?: string;
}

export type AppTheme = "night" | "dusk" | "paper" | "forest";
export type AppDensity = "compact" | "comfortable";

export interface PreferencesState {
  theme: AppTheme;
  density: AppDensity;
  desktopNotifications: boolean;
  messagePreviews: boolean;
  presenceVisibility: boolean;
  reducedMotion: boolean;
  enterToSend: boolean;
  selectedInputDeviceId: string | null;
}
