import type { StoreApi } from "zustand";
import type {
  AuthFormState,
  BackendRoomSummary,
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

export interface ChatState {
  token: string | null;
  currentUser: CurrentUser | null;
  roomsById: Record<string, BackendRoomSummary>;
  chats: ChatPreview[];
  messagesByChatId: Record<string, Message[]>;
  typingByChatId: Record<string, Record<string, ChatActivity>>;
  presenceByUserId: Record<string, PresenceEntry>;
  selectedChatId: string | null;
  searchQuery: string;
  composerValue: string;
  composerAttachments: File[];
  composerUploadProgress: Record<string, number>;
  replyToMessage: { id: string; text: string; senderName: string } | null;
  pendingSendIdempotencyByChatId: Record<string, { key: string; signature: string }>;
  voicePresenceByRoomId: Record<string, { participantIds: string[]; participantCount: number }>;
  theme: ThemeMode;
  language: Language;
  isFramelessWindow: boolean;
  isWindowsAcrylicEnabled: boolean;
  isReady: boolean;
  isAuthLoading: boolean;
  isSending: boolean;
  chatError: string | null;
  isSettingsOpen: boolean;
  isProfileOpen: boolean;
  selectedProfile: ProfileUser | null;
  profileMode: "self" | "user";
  isProfileSaving: boolean;
  isVoiceMuted: boolean;
  isVoiceDeafened: boolean;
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
  networkStatus: "offline" | "connecting" | "connected" | "reconnecting" | "degraded";
  authError: string | null;
  ws: WebSocket | null;
}

export interface ChatActions {
  initialize: () => Promise<void>;
  login: (form: AuthFormState) => Promise<void>;
  register: (form: AuthFormState) => Promise<void>;
  logout: () => void;
  selectChat: (chatId: string) => Promise<void>;
  setSearchQuery: (value: string) => void;
  setComposerValue: (value: string) => void;
  setComposerAttachments: (files: File[]) => void;
  setReplyToMessage: (message: { id: string; text: string; senderName: string } | null) => void;
  setTyping: (chatId: string, isTyping: boolean, activity?: ChatActivity) => void;
  sendMessage: () => Promise<void>;
  updateMessage: (messageId: string, content: string) => Promise<void>;
  deleteMessage: (messageId: string) => Promise<void>;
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
  toggleTheme: () => void;
  setLanguage: (language: Language) => void;
  setFramelessWindow: (value: boolean) => void;
  setWindowsAcrylicEnabled: (value: boolean) => void;
  openSettings: () => void;
  closeSettings: () => void;
  closeProfile: () => void;
  openUserProfile: (userId: string) => Promise<void>;
  openUserProfileByUsername: (username: string) => Promise<void>;
  updateProfile: (payload: { displayName: string; bio: string; accentColor: string }) => Promise<void>;
  uploadAvatar: (file: File) => Promise<void>;
  connectRealtime: () => void;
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
