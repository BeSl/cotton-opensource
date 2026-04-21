import type { StoreApi } from "zustand";
import type {
  AuthFormState,
  BackendRoomSummary,
  BackendUserSessionSummary,
  BackendWsEvent,
  ChatPreview,
  CurrentUser,
  Language,
  Message,
  PresenceEntry,
  ProfileUser,
  ThemeMode,
} from "../types/chat";

export type ChatActivity = "typing" | "recording_voice";

export interface AppNotificationAction {
  id: string;
  label: string;
}

export interface AppNotification {
  id: string;
  kind: "message" | "call" | "system" | "network";
  title: string;
  body: string;
  createdAt: string;
  chatId?: string | null;
  messageId?: string | null;
  unread?: boolean;
  actions: AppNotificationAction[];
}

export interface PendingOutgoingMessage {
  clientId: string;
  roomId: string;
  content: string;
  attachments: File[];
  replyToMessage: { id: string; text: string; senderName: string } | null;
  createdAt: string;
  idempotencyKey: string;
  signature: string;
  status: "queued" | "sending" | "failed";
}

export interface ChatState {
  token: string | null;
  refreshToken: string | null;
  currentUser: CurrentUser | null;
  sessions: BackendUserSessionSummary[];
  currentSessionId: string | null;
  roomsById: Record<string, BackendRoomSummary>;
  chats: ChatPreview[];
  messagesByChatId: Record<string, Message[]>;
  typingByChatId: Record<string, Record<string, ChatActivity>>;
  presenceByUserId: Record<string, PresenceEntry>;
  selectedChatId: string | null;
  searchQuery: string;
  composerValue: string;
  composerDraftsByChatId: Record<string, string>;
  composerAttachments: File[];
  composerUploadProgress: Record<string, number>;
  replyToMessage: { id: string; text: string; senderName: string } | null;
  pendingSendIdempotencyByChatId: Record<string, { key: string; signature: string }>;
  pendingOutgoingMessages: PendingOutgoingMessage[];
  notifications: AppNotification[];
  notificationCenterOpen: boolean;
  voicePresenceByRoomId: Record<string, { participantIds: string[]; participantCount: number }>;
  theme: ThemeMode;
  language: Language;
  isFramelessWindow: boolean;
  isReady: boolean;
  isAuthLoading: boolean;
  isSessionsLoading: boolean;
  isSending: boolean;
  chatError: string | null;
  isSettingsOpen: boolean;
  isProfileOpen: boolean;
  selectedProfile: ProfileUser | null;
  profileMode: "self" | "user";
  isProfileSaving: boolean;
  isVoiceMuted: boolean;
  isVoiceDeafened: boolean;
  isVideoEnabled: boolean;
  isScreenShareEnabled: boolean;
  isCallOverlayHidden: boolean;
  voiceRoomId: string | null;
  voicePendingRoomId: string | null;
  voiceError: string | null;
  activeCall:
    | {
        roomId: string;
        title: string;
        counterpartUserId?: string | null;
        direction: "incoming" | "outgoing" | "active";
        state: "ringing" | "connecting" | "active";
      }
    | null;
  networkStatus:
    | "offline"
    | "connecting"
    | "connected"
    | "reconnecting"
    | "degraded"
    | "ws_closed"
    | "auth_expired"
    | "backend_unreachable";
  authError: string | null;
  ws: { readyState: number } | null;
}

export interface ChatActions {
  initialize: () => Promise<void>;
  login: (form: AuthFormState) => Promise<void>;
  register: (form: AuthFormState) => Promise<void>;
  logout: () => Promise<void>;
  loadSessions: () => Promise<void>;
  revokeSession: (sessionId: string) => Promise<void>;
  revokeOtherSessions: () => Promise<void>;
  selectChat: (chatId: string) => Promise<void>;
  setSearchQuery: (value: string) => void;
  setComposerValue: (value: string) => void;
  setComposerAttachments: (files: File[]) => void;
  setReplyToMessage: (message: { id: string; text: string; senderName: string } | null) => void;
  setTyping: (chatId: string, isTyping: boolean, activity?: ChatActivity) => void;
  sendMessage: () => Promise<void>;
  flushPendingMessages: () => Promise<void>;
  updateMessage: (messageId: string, content: string) => Promise<void>;
  deleteMessage: (messageId: string) => Promise<void>;
  toggleMessageReaction: (messageId: string, emoji: string) => Promise<void>;
  createDirectChat: (userId: string) => Promise<void>;
  createGroupChat: (payload: { name: string; topic: string; memberIds: string[]; iconUrl?: string | null }) => Promise<void>;
  createServer: (payload: { name: string; topic: string; memberIds: string[]; iconUrl?: string | null }) => Promise<void>;
  updateChatRoom: (roomId: string, payload: { name: string; topic: string }) => Promise<void>;
  addChatMembers: (roomId: string, memberIds: string[]) => Promise<void>;
  deleteChatRoom: (roomId: string) => Promise<void>;
  setChatPinned: (roomId: string, pinned: boolean) => Promise<void>;
  startCall: () => Promise<void>;
  acceptIncomingCall: () => Promise<void>;
  declineIncomingCall: () => void;
  leaveVoice: () => void;
  toggleVoiceMute: () => void;
  toggleVoiceDeafen: () => void;
  toggleVideoEnabled: () => void;
  toggleScreenShareEnabled: () => Promise<void>;
  hideCallOverlay: () => void;
  showCallOverlay: () => void;
  openNotificationCenter: () => void;
  closeNotificationCenter: () => void;
  dismissNotification: (notificationId: string) => void;
  clearNotifications: () => void;
  markAllMentionsRead: () => void;
  handleNotificationAction: (notificationId: string, actionId: string) => void;
  toggleTheme: () => void;
  setLanguage: (language: Language) => void;
  setFramelessWindow: (value: boolean) => void;
  openSettings: () => void;
  closeSettings: () => void;
  closeProfile: () => void;
  openUserProfile: (userId: string) => Promise<void>;
  openUserProfileByUsername: (username: string) => Promise<void>;
  updateProfile: (payload: { displayName: string; bio: string; accentColor: string }) => Promise<void>;
  uploadAvatar: (file: File) => Promise<void>;
  connectRealtime: () => void;
  disconnectRealtime: () => void;
  applyRealtimeEvent: (event: BackendWsEvent) => void;
}

export type ChatStore = ChatState & ChatActions;
export type ChatStoreSet = StoreApi<ChatStore>["setState"];
export type ChatStoreGet = StoreApi<ChatStore>["getState"];

export interface ChatActionContext {
  set: ChatStoreSet;
  get: ChatStoreGet;
}

export type ChatActionSlice<TKey extends keyof ChatActions> = Pick<ChatActions, TKey>;
