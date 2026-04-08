export type Presence = "online" | "away";

export type MessageKind = "text" | "image";

export type ThemeMode = "light" | "dark";
export type Language = "en" | "ru";

export interface CurrentUser {
  id: string;
  username: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
  avatarPreviewUrl: string | null;
  bio: string | null;
  accentColor: string | null;
}

export interface Contact {
  id: string;
  name: string;
  accent: Presence;
  avatarFrom: string;
  avatarTo: string;
  verified?: boolean;
}

export interface ChatPreview {
  id: string;
  title: string;
  subtitle: string;
  unreadCount: number;
  hasActions?: boolean;
  contact: Contact;
}

export interface Message {
  id: string;
  chatId: string;
  author: "me" | "contact";
  senderName: string;
  text: string;
  kind: MessageKind;
  imageVariant?: "beach" | "fruit";
  sentAt: string;
  status: "sent" | "delivered" | "read";
}

export interface AuthFormState {
  username: string;
  email: string;
  password: string;
  displayName: string;
}

export interface BackendUser {
  id: string;
  username: string;
  email: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  accent_color: string | null;
}

export interface BackendAuthResponse {
  token: string;
  user: BackendUser;
}

export interface BackendRoomMemberProfile {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}

export interface BackendMessageSummary {
  id: string;
  content: string;
  created_at: string;
  sender_id: string;
  sender_display_name: string | null;
}

export interface BackendRoomSummary {
  id: string;
  name: string;
  topic: string | null;
  creator_id: string;
  is_direct: boolean;
  room_kind: string;
  server_id: string | null;
  position: number;
  icon_url: string | null;
  created_at: string;
  updated_at: string;
  direct_user: BackendRoomMemberProfile | null;
  participants: BackendRoomMemberProfile[];
  unread_count: number;
  last_read_at: string | null;
  last_message: BackendMessageSummary | null;
}

export interface BackendMessageReceiptSummary {
  message_id: string;
  total_recipients: number;
  delivered_count: number;
  read_count: number;
}

export interface BackendMessageSender {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}

export interface BackendMessage {
  id: string;
  room_id: string;
  sender_id: string;
  content: string;
  message_type: string;
  created_at: string;
  sender: BackendMessageSender;
  receipts: BackendMessageReceiptSummary;
}

export interface BackendWsEvent {
  kind: string;
  room_id: string | null;
  room: BackendRoomSummary | null;
  message: BackendMessage | null;
  receipt: BackendMessageReceiptSummary | null;
  typing?: {
    user_id: string;
    room_id: string;
    is_typing: boolean;
  } | null;
  call?: {
    room_id: string;
    user_id: string;
    target_user_id: string | null;
    action: string;
    sdp: string | null;
    candidate: string | null;
    mid: string | null;
    mline_index: number | null;
    audio_only: boolean;
  } | null;
  voice?: {
    room_id: string;
    user_id: string;
    joined: boolean;
    muted: boolean;
    preferred_input_id: string | null;
  } | null;
}

export interface LiveKitTokenResponse {
  url: string;
  token: string;
  room_name: string;
}
