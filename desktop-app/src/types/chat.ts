import type {
  ChatPreviewContactModel as SharedChatPreviewContactModel,
  ChatPreviewModel as SharedChatPreviewModel,
  CurrentUserModel as SharedCurrentUserModel,
  Presence as SharedPresence,
  ProfileUserModel as SharedProfileUserModel,
  UiMessageModel as SharedUiMessageModel,
} from "@cotton/chat-core/presenters";
import type {
  AuthResponse as SharedAuthResponse,
  DeleteMessageResponse as SharedDeleteMessageResponse,
  LiveKitTokenResponse as SharedLiveKitTokenResponse,
  Message as SharedMessage,
  MessageReceiptSummary as SharedMessageReceiptSummary,
  MessageReactionSummary as SharedMessageReactionSummary,
  MessageSender as SharedMessageSender,
  MessageSummary as SharedMessageSummary,
  Room as SharedRoomSummary,
  RoomMemberProfile as SharedRoomMemberProfile,
  User as SharedUser,
  UserProfileMediaResponse as SharedUserProfileMediaResponse,
  UserSessionSummary as SharedUserSessionSummary,
  WsClientCommand as SharedWsClientCommand,
  WsEvent as SharedWsEvent,
} from "@cotton/chat-core/types";

export type Presence = SharedPresence;
export interface PresenceEntry {
  state: Presence;
  lastSeenAt: string | null;
}

export type MessageKind = "text" | "image" | "video" | "audio" | "voice_note" | "file";

export type ThemeMode = "light" | "dark";
export type Language = "en" | "ru";

export type CurrentUser = SharedCurrentUserModel;
export type ProfileUser = SharedProfileUserModel;
export type Contact = SharedChatPreviewContactModel;
export type ChatPreview = SharedChatPreviewModel;
export type Message = SharedUiMessageModel;

export interface AuthFormState {
  username: string;
  email: string;
  password: string;
  displayName: string;
}

export type BackendUser = SharedUser;
export type BackendUserSessionSummary = SharedUserSessionSummary;
export type BackendAuthResponse = SharedAuthResponse;
export type DeleteMessageResponse = SharedDeleteMessageResponse;
export type UserProfileMediaResponse = SharedUserProfileMediaResponse;
export type BackendRoomMemberProfile = SharedRoomMemberProfile;
export type BackendMessageSummary = SharedMessageSummary;
export type BackendRoomSummary = SharedRoomSummary;
export type BackendMessageReceiptSummary = SharedMessageReceiptSummary;
export type BackendMessageReactionSummary = SharedMessageReactionSummary;
export type BackendMessageSender = SharedMessageSender;
export type BackendMessage = SharedMessage;
export type BackendWsEvent = SharedWsEvent;
export type WsClientCommand = SharedWsClientCommand;
export type LiveKitTokenResponse = SharedLiveKitTokenResponse;
