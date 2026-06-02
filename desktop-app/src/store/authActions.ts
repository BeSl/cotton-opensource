import { getPendingReceiptMessageIds } from "@cotton/chat-core/domain";
import { mapMessageToUiMessage, mapUserToCurrentUser } from "@cotton/chat-core/presenters";
import { translate, translateError } from "../i18n/translate";
import { backend, fetchPresenceSnapshot } from "../services/backend";
import { enqueueReceipt } from "../services/jobQueue";
import { tauriBackend } from "../services/tauriBackend";
import { tauriAuth } from "../services/tauriAuth";
import { applyPresenceToChats, buildChats, indexRooms, initialChatState } from "./state";
import type { ChatActionContext, ChatActionSlice } from "./types";
import type { PresenceEntry } from "../types/chat";

export function createAuthActions({ set, get }: ChatActionContext): ChatActionSlice<"initialize" | "login" | "register" | "logout" | "loadSessions" | "revokeSession" | "revokeOtherSessions"> {
  let initializeRequestId = 0;

  return {
    initialize: async () => {
      const requestId = ++initializeRequestId;
      let state = get();
      let { token, currentUser, refreshToken } = state;
      console.log("[Initialize] token:", !!token, "currentUser:", !!currentUser);
      if (!token || !currentUser) {
        console.log("[Initialize] No token/user, setting isReady=true");
        set({ isReady: true });
        return;
      }
      try {
        console.log("[Initialize] Fetching current user...");
        const { user } = await tauriAuth.getCurrentUser(token);
        console.log("[Initialize] Got user:", user.username);
        
        console.log("[Initialize] Fetching rooms...");
        const rooms = await tauriBackend.getRooms(token);
        console.log("[Initialize] Got rooms:", rooms.length);
        if (requestId !== initializeRequestId) return;

        const roomsById = indexRooms(rooms);
        
        console.log("[Initialize] Fetching presence...");
        const presenceSnapshot = await fetchPresenceSnapshot(token).catch((err) => {
          console.warn("[Initialize] Failed to fetch presence:", err);
          return { presence_by_user_id: {} };
        });
        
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
        if (requestId !== initializeRequestId) return;
        const persistedSelectedChatId = get().selectedChatId;
        const selectedChatId =
          (persistedSelectedChatId && chats.some((chat) => chat.id === persistedSelectedChatId) ? persistedSelectedChatId : null) ??
          chats[0]?.id ??
          null;
        
        console.log("[Initialize] Selected chat:", selectedChatId);
        const initialMessages = selectedChatId ? await tauriBackend.getMessages(token, selectedChatId) : [];
        if (requestId !== initializeRequestId) return;
        console.log("[Initialize] Got messages:", initialMessages.length);
        
        const unreadMessageIds =
          selectedChatId && currentUser ? getPendingReceiptMessageIds(initialMessages, currentUser.id) : [];
        const nextCurrentUser = mapUserToCurrentUser(user, backend.resolveMediaUrl);
        if (requestId !== initializeRequestId) return;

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
        
        console.log("[Initialize] Loading sessions...");
        void get().loadSessions();

        if (selectedChatId && unreadMessageIds.length > 0) {
          const authToken = token as string;
          const chatId = selectedChatId as string;
          void enqueueReceipt(`mark-initial-read:${chatId}`, () =>
              Promise.all([
                tauriBackend.markMessagesDelivered(authToken, chatId, unreadMessageIds),
                tauriBackend.markMessagesRead(authToken, chatId, unreadMessageIds),
              ]),
            )
            .catch(() => undefined);
          set((state) => ({
            chats: state.chats.map((chat) => (chat.id === selectedChatId ? { ...chat, unreadCount: 0 } : chat)),
          }));
          }

        console.log("[Initialize] Connecting realtime...");
        get().connectRealtime();
        console.log("[Initialize] Complete!");
      } catch (error) {
        console.error("[Initialize] Error:", error);
        if (refreshToken && error instanceof Error && error.message.toLowerCase().includes("session")) {
          console.log("[Initialize] Trying to refresh token...");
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
            console.log("[Initialize] Token refreshed, retrying initialize...");
            await get().initialize();
            return;
          } catch (refreshError) {
            console.error("[Initialize] Refresh failed:", refreshError);
            // fall through to reset state
          }
        }
        const { language, theme, isFramelessWindow } = get();
        const {
          roomsById,
          chats,
          messagesByChatId,
          typingByChatId,
          presenceByUserId,
          voicePresenceByRoomId,
          selectedChatId,
          composerDraftsByChatId,
          pendingOutgoingMessages,
          pendingSendIdempotencyByChatId,
          composerValue,
          composerAttachments,
          replyToMessage,
        } = get();
        set({
          ...initialChatState,
          roomsById,
          chats,
          messagesByChatId,
          typingByChatId,
          presenceByUserId,
          voicePresenceByRoomId,
          selectedChatId,
          composerDraftsByChatId,
          pendingOutgoingMessages,
          pendingSendIdempotencyByChatId,
          composerValue,
          composerAttachments,
          replyToMessage,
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
        await get().initialize();
      } catch (error) {
        console.error("[Login] Error:", error);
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
        await get().initialize();
      } catch (error) {
        console.error("[Register] Error:", error);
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
      get().disconnectRealtime();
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
