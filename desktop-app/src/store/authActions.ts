import { getPendingReceiptMessageIds } from "@cotton/chat-core/domain";
import { mapMessageToUiMessage, mapUserToCurrentUser } from "@cotton/chat-core/presenters";
import { translate, translateError } from "../i18n/translate";
import { backend, fetchPresenceSnapshot } from "../services/backend";
import { tauriBackend } from "../services/tauriBackend";
import { tauriAuth } from "../services/tauriAuth";
import { tauriRealtime } from "../services/tauriRealtime";
import { applyPresenceToChats, buildChats, indexRooms, initialChatState } from "./state";
import type { ChatActionContext, ChatActionSlice } from "./types";
import type { PresenceEntry } from "../types/chat";

export function createAuthActions({ set, get }: ChatActionContext): ChatActionSlice<"initialize" | "login" | "register" | "logout" | "loadSessions" | "revokeSession" | "revokeOtherSessions"> {
  return {
    initialize: async () => {
      console.log("DEBUG: Initialize starting...");
      let state = get();
      console.log("DEBUG: State tokens:", { token: !!state.token, user: !!state.currentUser });
      let { token, currentUser, refreshToken } = state;
      if (!token || !currentUser) {
        set({ isReady: true });
        return;
      }
      try {
        console.log("DEBUG: Calling getCurrentUser...");
        const { user } = await tauriAuth.getCurrentUser(token);
        console.log("DEBUG: getCurrentUser successful.");

        console.log("DEBUG: Calling getRooms...");
        const rooms = await tauriBackend.getRooms(token);
        console.log("DEBUG: getRooms successful.");

        const roomsById = indexRooms(rooms);
        console.log("DEBUG: Before fetchPresenceSnapshot");
        const presenceSnapshot = await fetchPresenceSnapshot(token).catch(() => ({ presence_by_user_id: {} }));
        console.log("DEBUG: After fetchPresenceSnapshot");
        const presenceByUserId = Object.fromEntries(
          Object.values(presenceSnapshot.presence_by_user_id).map((presence) => [
            presence.user_id,
            {
              state: presence.state === "online" ? "online" : "away",
              lastSeenAt: presence.last_seen_at ?? null,
            } satisfies PresenceEntry,
          ]),
        ) as Record<string, PresenceEntry>;
        const chats = applyPresenceToChats(buildChats(roomsById, get().language), {
          ...get().presenceByUserId,
          ...presenceByUserId,
        });
        const persistedSelectedChatId = get().selectedChatId;
        const selectedChatId =
          (persistedSelectedChatId && chats.some((chat) => chat.id === persistedSelectedChatId) ? persistedSelectedChatId : null) ??
          chats[0]?.id ??
          null;
        const initialMessages = selectedChatId ? await tauriBackend.getMessages(token, selectedChatId) : [];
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
          presenceByUserId: {
            ...get().presenceByUserId,
            ...presenceByUserId,
          },
          selectedChatId,
          messagesByChatId: selectedChatId
            ? { [selectedChatId]: initialMessages.reverse().map((message) => mapMessageToUiMessage(message, user.id, backend.resolveMediaUrl)) }
            : {},
          isReady: true,
          isAuthLoading: false,
          authError: null,
        });
        void get().loadSessions();

        if (selectedChatId && unreadMessageIds.length > 0) {
          void tauriBackend.markMessagesDelivered(token, selectedChatId, unreadMessageIds).catch(() => undefined);
          void tauriBackend.markMessagesRead(token, selectedChatId, unreadMessageIds).catch(() => undefined);
          set((state) => ({
            chats: state.chats.map((chat) => (chat.id === selectedChatId ? { ...chat, unreadCount: 0 } : chat)),
          }));
          }

        get().connectRealtime();
      } catch (error) {
        if (refreshToken && error instanceof Error && error.message.toLowerCase().includes("session")) {
          try {
            const refreshed = await tauriAuth.refresh(refreshToken);
            token = refreshed.token;
            refreshToken = refreshed.refresh_token;
            set({
              token,
              refreshToken,
              currentSessionId: refreshed.session.id,
              currentUser: mapUserToCurrentUser(refreshed.user, backend.resolveMediaUrl),
            });
            await get().initialize();
            return;
          } catch {
            // fall through to reset state
          }
        }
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
        const response = await tauriAuth.login(form.username.trim(), form.password);
        set({
          ...initialChatState,
          token: response.token,
          refreshToken: response.refresh_token,
          currentSessionId: response.session.id,
          currentUser: mapUserToCurrentUser(response.user, backend.resolveMediaUrl),
          theme: get().theme,
          language: get().language,
        });
        console.log("DEBUG: Calling initialize after auth...");
        await get().initialize();
      } catch (error) {
        console.error("DEBUG: AUTH LOGIN ERROR:", error);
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
        const response = await tauriAuth.register({
          username: form.username.trim(),
          email: form.email.trim(),
          password: form.password,
          display_name: form.displayName.trim() || null,
        });
        set({
          ...initialChatState,
          token: response.token,
          refreshToken: response.refresh_token,
          currentSessionId: response.session.id,
          currentUser: mapUserToCurrentUser(response.user, backend.resolveMediaUrl),
          theme: get().theme,
          language: get().language,
        });
        console.log("DEBUG: Calling initialize after auth...");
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

    logout: async () => {
      const { token } = get();
      await tauriRealtime.disconnect().catch(() => undefined);
      if (token) {
        await tauriAuth.logout(token).catch(() => undefined);
      }
      set({
        ...initialChatState,
        theme: get().theme,
        language: get().language,
        isReady: true,
        networkStatus: navigator.onLine ? "connecting" : "offline",
      });
    },
    loadSessions: async () => {
      const { token } = get();
      if (!token) return;
      set({ isSessionsLoading: true });
      try {
        const sessions = await tauriAuth.listSessions(token);
        set({ sessions, isSessionsLoading: false });
      } catch {
        set({ isSessionsLoading: false });
      }
    },
    revokeSession: async (sessionId) => {
      const { token, currentSessionId } = get();
      if (!token) return;
      await tauriAuth.revokeSession(token, sessionId);
      if (sessionId === currentSessionId) {
        await get().logout();
        return;
      }
      await get().loadSessions();
    },
    revokeOtherSessions: async () => {
      const { token } = get();
      if (!token) return;
      await tauriAuth.revokeOtherSessions(token);
      await get().loadSessions();
    },
  };
}
