import { sortRooms } from "@cotton/chat-core/domain";
import { mapRoomToChatPreview } from "@cotton/chat-core/presenters";
import { translate } from "../i18n/translate";
import { backend } from "../services/backend";
import type { BackendRoomSummary } from "../types/chat";
import type { ChatState, ChatStore } from "./types";

export const initialChatState: ChatState = {
  token: null,
  refreshToken: null,
  currentUser: null,
  sessions: [],
  currentSessionId: null,
  roomsById: {},
  chats: [],
  messagesByChatId: {},
  typingByChatId: {},
  presenceByUserId: {},
  selectedChatId: null,
  searchQuery: "",
  composerValue: "",
  composerDraftsByChatId: {},
  composerAttachments: [],
  composerUploadProgress: {},
  replyToMessage: null,
  pendingSendIdempotencyByChatId: {},
  pendingOutgoingMessages: [],
  notifications: [],
  notificationCenterOpen: false,
  voicePresenceByRoomId: {},
  theme: "light",
  language: "en",
  isFramelessWindow: true,
  isReady: false,
  isAuthLoading: false,
  isSessionsLoading: false,
  isSending: false,
  chatError: null,
  isSettingsOpen: false,
  isProfileOpen: false,
  selectedProfile: null,
  profileMode: "self",
  isProfileSaving: false,
  isVoiceMuted: false,
  isVoiceDeafened: false,
  isVideoEnabled: false,
  isScreenShareEnabled: false,
  isCallOverlayHidden: false,
  voiceRoomId: null,
  voicePendingRoomId: null,
  voiceError: null,
  activeCall: null,
  networkStatus: "connecting",
  authError: null,
  ws: null,
};

export function indexRooms(rooms: BackendRoomSummary[]) {
  return Object.fromEntries(rooms.map((room) => [room.id, room]));
}

export function buildChats(roomsById: Record<string, BackendRoomSummary>, language: ChatStore["language"]) {
  return sortRooms(Object.values(roomsById)).map((room, index) =>
    mapRoomToChatPreview(room, index, backend.resolveMediaUrl, {
      emptySubtitle: translate(language, "chatList.empty"),
    }),
  );
}

export function applyPresenceToChats(chats: ChatState["chats"], presenceByUserId: ChatState["presenceByUserId"]) {
  return chats.map((chat) =>
    chat.contact.username
      ? {
          ...chat,
          contact: {
            ...chat.contact,
            accent: presenceByUserId[chat.contact.id]?.state ?? "away",
          },
        }
      : chat,
  );
}

export function mergeRoom(roomsById: Record<string, BackendRoomSummary>, room: BackendRoomSummary) {
  return {
    ...roomsById,
    [room.id]: room,
  };
}
