import { create } from "zustand";
import { createAuthActions } from "./authActions";
import { createChatActions } from "./chatActions";
import { createProfileActions } from "./profileActions";
import { createRealtimeActions } from "./realtimeActions";
import { initialChatState } from "./state";
import { tauriState } from "../services/tauriState";
import type { ChatStore } from "./types";

const SNAPSHOT_KEYS = new Set([
  "token",
  "refreshToken",
  "currentUser",
  "selectedChatId",
  "composerDraftsByChatId",
  "currentSessionId",
  "theme",
  "language",
  "isFramelessWindow",
]);

function buildPersistedSnapshot(state: ChatStore) {
  return {
    token: state.token,
    refreshToken: state.refreshToken,
    currentUser: state.currentUser
      ? {
          ...state.currentUser,
          avatarPreviewUrl: null,
        }
      : null,
    selectedChatId: state.selectedChatId,
    composerDraftsByChatId: state.composerDraftsByChatId,
    currentSessionId: state.currentSessionId,
    theme: state.theme,
    language: state.language,
    isFramelessWindow: state.isFramelessWindow,
  };
}

function sanitizePersistedSnapshot(snapshot: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(snapshot).filter(([key]) => SNAPSHOT_KEYS.has(key)),
  );
}

export const useChatStore = create<ChatStore>()((set, get) => ({
  ...initialChatState,
  ...createAuthActions({ set, get }),
  ...createChatActions({ set, get }),
  ...createProfileActions({ set, get }),
  ...createRealtimeActions({ set, get }),
}));

void tauriState.getSnapshot()
  .then((snapshot) => {
    useChatStore.setState((state) => ({
      ...state,
      ...sanitizePersistedSnapshot(snapshot),
    }));
  })
  .catch(() => undefined);

useChatStore.subscribe((state) => {
  void tauriState.setSnapshot(buildPersistedSnapshot(state)).catch(() => undefined);
});
