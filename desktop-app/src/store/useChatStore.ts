import { create } from "zustand";
import { persist } from "zustand/middleware";
import { createAuthActions } from "./authActions";
import { createChatActions } from "./chatActions";
import { createProfileActions } from "./profileActions";
import { createRealtimeActions } from "./realtimeActions";
import { initialChatState } from "./state";
import type { ChatStore } from "./types";

export const useChatStore = create<ChatStore>()(
  persist(
    (set, get) => ({
      ...initialChatState,
      ...createAuthActions({ set, get }),
      ...createChatActions({ set, get }),
      ...createProfileActions({ set, get }),
      ...createRealtimeActions({ set, get }),
    }),
    {
      name: "cotton-desktop-store",
      partialize: (state) => ({
        token: state.token,
        currentUser: state.currentUser
          ? {
              ...state.currentUser,
              avatarPreviewUrl: null,
            }
          : null,
        selectedChatId: state.selectedChatId,
        theme: state.theme,
        language: state.language,
        isFramelessWindow: state.isFramelessWindow,
        isWindowsAcrylicEnabled: state.isWindowsAcrylicEnabled,
      }),
    },
  ),
);
