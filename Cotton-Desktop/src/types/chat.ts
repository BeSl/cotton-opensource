import type {
  AuthResponse as SharedAuthResponse,
  LiveKitTokenResponse as SharedLiveKitTokenResponse,
  Message as SharedMessage,
  MessageReceiptSummary as SharedMessageReceiptSummary,
  MessageSender as SharedMessageSender,
  MessageSummary as SharedMessageSummary,
  Room as SharedRoomSummary,
  RoomMemberProfile as SharedRoomMemberProfile,
  User as SharedUser,
  WsClientCommand as SharedWsClientCommand,
  WsEvent as SharedWsEvent,
} from "@cotton/chat-core/types";

export type Presence = "online" | "away";

export type MessageKind = "text" | "image" | "video" | "audio" | "voice_note" | "file";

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

export interface ProfileUser {
  id: string;
  username: string;
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  avatarPreviewUrl: string | null;
  bio: string | null;
  accentColor: string | null;
}

export interface Contact {
  id: string;
  name: string;
  username?: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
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
  mediaUrl?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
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

export type BackendUser = SharedUser;
export type BackendAuthResponse = SharedAuthResponse;
export type BackendRoomMemberProfile = SharedRoomMemberProfile;
export type BackendMessageSummary = SharedMessageSummary;
export type BackendRoomSummary = SharedRoomSummary;
export type BackendMessageReceiptSummary = SharedMessageReceiptSummary;
export type BackendMessageSender = SharedMessageSender;
export type BackendMessage = SharedMessage;
export type BackendWsEvent = SharedWsEvent;
export type WsClientCommand = SharedWsClientCommand;
export type LiveKitTokenResponse = SharedLiveKitTokenResponse;
