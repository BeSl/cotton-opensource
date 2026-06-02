export type {
  ApiErrorPayload,
  AuthResponse,
  CallEvent,
  LiveKitTokenResponse,
  Message,
  MessageAttachment,
  MessagePage,
  MessagePageCursor,
  MessageReceiptSummary,
  MessageSender,
  MessageSummary,
  PresenceEvent,
  Room,
  RoomMemberProfile,
  TypingEvent,
  UploadedAttachmentResponse,
  User,
  VoiceEvent,
  WsClientCommand,
  WsEvent,
} from "@cotton/chat-core/types";

export type PresenceState = "online" | "offline";
export type AppTheme = "night" | "dusk" | "paper" | "forest";
export type AppDensity = "compact" | "comfortable";

export interface ProfileLink {
  label: string;
  url: string;
}

export interface PaginatedMessagesQuery {
  limit?: number;
  before_created_at?: string;
  before_id?: string;
}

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
