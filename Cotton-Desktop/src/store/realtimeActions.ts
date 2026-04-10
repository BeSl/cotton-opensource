import { mapMessageToUiMessage } from "@cotton/chat-core/presenters";
import { parseRealtimeEvent } from "@cotton/chat-core/realtime";
import { backend } from "../services/backend";
import { buildChats, mergeRoom } from "./state";
import type { ChatActionContext, ChatActionSlice } from "./types";

export function createRealtimeActions({ set, get }: ChatActionContext): ChatActionSlice<"connectRealtime" | "applyRealtimeEvent"> {
  return {
    connectRealtime: () => {
      const { token, ws } = get();
      if (!token || ws) return;

      set({ networkStatus: navigator.onLine ? "connecting" : "offline" });
      const socket = backend.connectWebSocket(token);
      socket.onopen = () => {
        set({ networkStatus: "connected" });
      };
      socket.onmessage = (event) => {
        const payload = parseRealtimeEvent(event.data);
        if (payload) {
          get().applyRealtimeEvent(payload);
        }
      };
      socket.onclose = () => {
        set({ ws: null, networkStatus: navigator.onLine ? "reconnecting" : "offline" });
        if (get().token) {
          window.setTimeout(() => {
            if (!get().ws && get().token) {
              get().connectRealtime();
            }
          }, 1500);
        }
      };
      socket.onerror = () => {
        set({ networkStatus: navigator.onLine ? "degraded" : "offline" });
      };
      set({ ws: socket });
    },
    applyRealtimeEvent: (event) => {
      const { currentUser, selectedChatId, token, language } = get();
      if (!currentUser) return;

      if ((event.kind === "chat.created" || event.kind === "chat.updated") && event.room) {
        set((state) => {
          const roomsById = mergeRoom(state.roomsById, event.room!);
          return {
            roomsById,
            chats: buildChats(roomsById, language),
          };
        });
      }

      if (event.kind === "message.created" && event.message) {
        const mapped = mapMessageToUiMessage(event.message, currentUser.id, backend.resolveMediaUrl);
        const isActiveChat = selectedChatId === mapped.chatId;
        set((state) => ({
          chats: state.chats.map((chat) =>
            chat.id === mapped.chatId
              ? {
                  ...chat,
                  subtitle: mapped.text,
                  unreadCount: mapped.author === "contact" && !isActiveChat ? chat.unreadCount + 1 : chat.unreadCount,
                }
              : chat,
          ),
          messagesByChatId: {
            ...state.messagesByChatId,
            [mapped.chatId]: (state.messagesByChatId[mapped.chatId] ?? []).some((message) => message.id === mapped.id)
              ? state.messagesByChatId[mapped.chatId] ?? []
              : [...(state.messagesByChatId[mapped.chatId] ?? []), mapped],
          },
        }));
        if (mapped.author === "contact" && isActiveChat && token) {
          void backend.markMessagesDelivered(token, mapped.chatId, [mapped.id]).catch(() => undefined);
          void backend.markMessagesRead(token, mapped.chatId, [mapped.id]).catch(() => undefined);
        }
      }

      if (event.kind === "typing.updated" && event.typing) {
        const typing = event.typing;
        set((state) => ({
          typingByChatId: {
            ...state.typingByChatId,
            [typing.room_id]: typing.is_typing
              ? [...new Set([...(state.typingByChatId[typing.room_id] ?? []), typing.user_id])]
              : (state.typingByChatId[typing.room_id] ?? []).filter((id) => id !== typing.user_id),
          },
        }));
      }

      if (event.kind === "message.receipt" && event.receipt && event.room_id) {
        const roomId = event.room_id;
        const receipt = event.receipt;
        set((state) => ({
          messagesByChatId: {
            ...state.messagesByChatId,
            [roomId]: (state.messagesByChatId[roomId] ?? []).map((message) =>
              message.id === receipt.message_id
                ? {
                    ...message,
                    status:
                      receipt.read_count > 0
                        ? "read"
                        : receipt.delivered_count > 0
                          ? "delivered"
                          : "sent",
                  }
                : message,
            ),
          },
        }));
      }
    },
  };
}
