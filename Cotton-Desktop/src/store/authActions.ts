import { getPendingReceiptMessageIds } from "@cotton/chat-core/domain";
import { mapMessageToUiMessage, mapUserToCurrentUser } from "@cotton/chat-core/presenters";
import { translate, translateError } from "../i18n/translate";
import { backend } from "../services/backend";
import { applyPresenceToChats, buildChats, indexRooms, initialChatState } from "./state";
import type { ChatActionContext, ChatActionSlice } from "./types";

export function createAuthActions({ set, get }: ChatActionContext): ChatActionSlice<"initialize" | "login" | "register" | "logout"> {
  return {
    initialize: async () => {
      const { token, currentUser } = get();
      if (!token || !currentUser) {
        set({ isReady: true });
        return;
      }
      try {
        const [user, rooms] = await Promise.all([backend.getCurrentUser(token), backend.getRooms(token)]);
        const roomsById = indexRooms(rooms);
        const chats = applyPresenceToChats(buildChats(roomsById, get().language), get().presenceByUserId);
        const persistedSelectedChatId = get().selectedChatId;
        const selectedChatId =
          (persistedSelectedChatId && chats.some((chat) => chat.id === persistedSelectedChatId) ? persistedSelectedChatId : null) ??
          chats[0]?.id ??
          null;
        const initialMessages = selectedChatId ? await backend.getMessages(token, selectedChatId) : [];
        const unreadMessageIds =
          selectedChatId && currentUser ? getPendingReceiptMessageIds(initialMessages, currentUser.id) : [];
        const nextCurrentUser = mapUserToCurrentUser(user, backend.resolveMediaUrl);

        set({
          currentUser: {
            ...nextCurrentUser,
            avatarUrl: nextCurrentUser.avatarUrl ?? currentUser.avatarUrl ?? null,
          },
          roomsById,
          chats,
          selectedChatId,
          messagesByChatId: selectedChatId
            ? { [selectedChatId]: initialMessages.reverse().map((message) => mapMessageToUiMessage(message, user.id, backend.resolveMediaUrl)) }
            : {},
          isReady: true,
          isAuthLoading: false,
          authError: null,
        });

        if (selectedChatId && unreadMessageIds.length > 0) {
          void backend.markMessagesDelivered(token, selectedChatId, unreadMessageIds).catch(() => undefined);
          void backend.markMessagesRead(token, selectedChatId, unreadMessageIds).catch(() => undefined);
          set((state) => ({
            chats: state.chats.map((chat) => (chat.id === selectedChatId ? { ...chat, unreadCount: 0 } : chat)),
          }));
        }

        get().connectRealtime();
      } catch (error) {
        const { language, theme, isFramelessWindow } = get();
        set({
          ...initialChatState,
          theme,
          language,
          isFramelessWindow,
          isReady: true,
          isAuthLoading: false,
          authError:
            error instanceof Error
              ? translateError(language, error.message)
              : translate(language, "errors.failedToFetch"),
        });
      }
    },

    login: async (form) => {
      const { language } = get();
      set({ isAuthLoading: true, authError: null });
      try {
        const response = await backend.login(form.username.trim(), form.password);
        set({
          ...initialChatState,
          token: response.token,
          currentUser: mapUserToCurrentUser(response.user, backend.resolveMediaUrl),
          theme: get().theme,
          language: get().language,
        });
        await get().initialize();
      } catch (error) {
        set({
          isAuthLoading: false,
          authError:
            error instanceof Error
              ? translateError(language, error.message)
              : translate(language, "errors.loginFailed"),
        });
      }
    },

    register: async (form) => {
      const { language } = get();
      set({ isAuthLoading: true, authError: null });
      try {
        const response = await backend.register({
          username: form.username.trim(),
          email: form.email.trim(),
          password: form.password,
          display_name: form.displayName.trim() || null,
        });
        set({
          ...initialChatState,
          token: response.token,
          currentUser: mapUserToCurrentUser(response.user, backend.resolveMediaUrl),
          theme: get().theme,
          language: get().language,
        });
        await get().initialize();
      } catch (error) {
        set({
          isAuthLoading: false,
          authError:
            error instanceof Error
              ? translateError(language, error.message)
              : translate(language, "errors.registrationFailed"),
        });
      }
    },

    logout: () => {
      get().ws?.close();
      set({
        ...initialChatState,
        theme: get().theme,
        language: get().language,
        isReady: true,
        networkStatus: navigator.onLine ? "connecting" : "offline",
      });
    },
  };
}
