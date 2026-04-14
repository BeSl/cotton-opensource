import { create } from "zustand";
import { createAuthActions } from "./authActions";
import { createChatActions } from "./chatActions";
import { createProfileActions } from "./profileActions";
import { createRealtimeActions } from "./realtimeActions";
import { initialChatState } from "./state";
import { tauriState } from "../services/tauriState";
import type { ChatStore } from "./types";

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
      ...snapshot,
    }));
  })
  .catch(() => undefined);

useChatStore.subscribe((state) => {
  void tauriState.setSnapshot(buildPersistedSnapshot(state)).catch(() => undefined);
});
