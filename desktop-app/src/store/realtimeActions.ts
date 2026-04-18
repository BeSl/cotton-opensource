import { getChatSubtitleFromMessage, getChatSubtitleFromSummary, mapMessageToUiMessage } from "@cotton/chat-core/presenters";
import { parseRealtimeEvent } from "@cotton/chat-core/realtime";
import { backend, fetchPresenceSnapshot } from "../services/backend";
import { tauriBackend } from "../services/tauriBackend";
import { tauriRealtime } from "../services/tauriRealtime";
import { applyPresenceToChats, buildChats, mergeRoom } from "./state";
import type { ChatActionContext, ChatActionSlice } from "./types";

function normalizePresenceState(state: string): "online" | "away" {
  return state === "online" ? "online" : "away";
}

function classifyRealtimeStatus(
  status: "connecting" | "connected" | "reconnecting" | "degraded" | "offline",
  reason?: string | null,
) {
  if (!navigator.onLine) {
    return "offline" as const;
  }

  const normalizedReason = reason?.toLowerCase() ?? "";
  if (status === "connected") {
    return "connected" as const;
  }
  if (status === "connecting") {
    return "connecting" as const;
  }
  if (
    normalizedReason.includes("401") ||
    (normalizedReason.includes("403") && (normalizedReason.includes("token") || normalizedReason.includes("jwt"))) ||
    normalizedReason.includes("unauthorized") ||
    (normalizedReason.includes("jwt") && normalizedReason.includes("invalid")) ||
    (normalizedReason.includes("token") && (normalizedReason.includes("invalid") || normalizedReason.includes("expired")))
  ) {
    return "auth_expired" as const;
  }
  if (status === "reconnecting" && normalizedReason.includes("closed")) {
    return "ws_closed" as const;
  }
  if (
    normalizedReason.includes("timed out") ||
    normalizedReason.includes("timeout") ||
    normalizedReason.includes("connection refused") ||
    normalizedReason.includes("dns") ||
    normalizedReason.includes("failed to send request") ||
    normalizedReason.includes("network") ||
    normalizedReason.includes("unreachable")
  ) {
    return "backend_unreachable" as const;
  }
  if (status === "reconnecting") {
    return "reconnecting" as const;
  }
  if (status === "degraded") {
    return "degraded" as const;
  }
  return "offline" as const;
}

function createLocalSystemMessage(roomId: string, text: string) {
  return {
    id: `system-${roomId}-${crypto.randomUUID()}`,
    chatId: roomId,
    author: "contact" as const,
    senderName: "System",
    text,
    kind: "text" as const,
    mediaUrl: null,
    fileName: null,
    mimeType: null,
    sizeBytes: null,
    sentAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    status: "read" as const,
    isEdited: false,
    isDeleted: false,
    replyTo: null,
  };
}

export function createRealtimeActions({ set, get }: ChatActionContext): ChatActionSlice<"connectRealtime" | "applyRealtimeEvent"> {
  let reconnectAttempt = 0;
  let reconnectTimer: number | null = null;

  const clearReconnectTimer = () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const scheduleReconnect = (reason?: string | null) => {
    const classifiedStatus = classifyRealtimeStatus("reconnecting", reason);
    if (classifiedStatus === "auth_expired" || !get().token) {
      return;
    }

    clearReconnectTimer();
    const baseDelayMs = Math.min(1500 * 2 ** reconnectAttempt, 15000);
    const jitterMs = Math.floor(Math.random() * 700);
    reconnectAttempt += 1;
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      if (!get().ws && get().token) {
        get().connectRealtime();
      }
    }, baseDelayMs + jitterMs);
  };

  return {
    connectRealtime: () => {
      const { token, ws } = get();
      console.log("[Realtime] connectRealtime called, token:", !!token, "ws:", !!ws);
      if (!token || ws) return;

      clearReconnectTimer();
      set({ networkStatus: navigator.onLine ? "connecting" : "offline" });
      set({ ws: { readyState: 0 } });
      console.log("[Realtime] Calling tauriRealtime.connect...");
      void tauriRealtime.connect(
        token,
        (message) => {
          console.log("[Realtime] Received message:", message.substring(0, 100));
          const payload = parseRealtimeEvent(message);
          if (payload) {
            get().applyRealtimeEvent(payload);
          }
        },
        (status) => {
          console.log("[Realtime] Status update:", status);
          const classifiedStatus = classifyRealtimeStatus(status.status, status.reason);
          console.log("[Realtime] Classified as:", classifiedStatus);
          if (status.status === "connected") {
            reconnectAttempt = 0;
            clearReconnectTimer();
            set({ networkStatus: "connected", ws: { readyState: 1 } });
            void get().flushPendingMessages().catch(() => undefined);
            void fetchPresenceSnapshot(token)
              .then((snapshot) => {
                const presenceByUserId = Object.fromEntries(
                  Object.values(snapshot.presence_by_user_id).map((presence) => [
                    presence.user_id,
                    {
                      state: normalizePresenceState(presence.state),
                      lastSeenAt: presence.last_seen_at ?? null,
                    },
                  ]),
                );

                set((state) => ({
                  presenceByUserId: {
                    ...state.presenceByUserId,
                    ...presenceByUserId,
                  },
                  chats: applyPresenceToChats(state.chats, {
                    ...state.presenceByUserId,
                    ...presenceByUserId,
                  }),
                }));
              })
              .catch(() => undefined);
            return;
          }

          if (status.status === "connecting") {
            set({ networkStatus: classifiedStatus, ws: { readyState: 0 } });
            return;
          }

          if (status.status === "reconnecting") {
            set({ ws: null, networkStatus: classifiedStatus });
            scheduleReconnect(status.reason);
            return;
          }

          if (status.status === "degraded") {
            set({ ws: null, networkStatus: classifiedStatus });
            scheduleReconnect(status.reason);
            return;
          }

          set({ ws: null, networkStatus: classifiedStatus });
        },
      ).catch((error) => {
        console.error("[Realtime] Connect error:", error);
        const reason = error instanceof Error ? error.message : String(error);
        const classifiedStatus = classifyRealtimeStatus("degraded", reason);
        console.log("[Realtime] Error classified as:", classifiedStatus);
        set({ ws: null, networkStatus: classifiedStatus });
        scheduleReconnect(reason);
      });
    },
    applyRealtimeEvent: (event) => {
      const { currentUser, selectedChatId, token, language, roomsById, chats } = get();
      if (!currentUser) return;

      if ((event.kind === "chat.created" || event.kind === "chat.updated") && event.room) {
        set((state) => {
          const roomsById = mergeRoom(state.roomsById, event.room!);
          return {
            roomsById,
            chats: applyPresenceToChats(buildChats(roomsById, language), state.presenceByUserId),
          };
        });
      }

      if (event.kind === "chat.deleted" && event.room_id) {
        set((state) => {
          const roomsById = { ...state.roomsById };
          delete roomsById[event.room_id!];
          const chats = applyPresenceToChats(buildChats(roomsById, language), state.presenceByUserId);
          return {
            roomsById,
            chats,
            selectedChatId: state.selectedChatId === event.room_id ? (chats[0]?.id ?? null) : state.selectedChatId,
            messagesByChatId: Object.fromEntries(
              Object.entries(state.messagesByChatId).filter(([chatId]) => chatId !== event.room_id),
            ),
          };
        });
      }

      if (event.kind === "message.created" && event.message) {
        const mapped = mapMessageToUiMessage(event.message, currentUser.id, backend.resolveMediaUrl);
        const isActiveChat = selectedChatId === mapped.chatId;
        set((state) => ({
          ...(() => {
            let matchedPendingClientId: string | null = null;
            if (mapped.author === "me") {
              matchedPendingClientId =
                state.pendingOutgoingMessages.find(
                  (entry) =>
                    entry.roomId === mapped.chatId &&
                    entry.content === mapped.text &&
                    (entry.status === "queued" || entry.status === "sending"),
                )?.clientId ?? null;
            }

            return {
          chats: state.chats.map((chat) =>
            chat.id === mapped.chatId
              ? {
                  ...chat,
                  subtitle: getChatSubtitleFromMessage(event.message!, chat.subtitle),
                  unreadCount: mapped.author === "contact" && !isActiveChat ? chat.unreadCount + 1 : chat.unreadCount,
                }
              : chat,
          ),
          messagesByChatId: {
            ...state.messagesByChatId,
            [mapped.chatId]: (() => {
              const existingMessages = state.messagesByChatId[mapped.chatId] ?? [];
              if (existingMessages.some((message) => message.id === mapped.id)) {
                return existingMessages;
              }

              if (matchedPendingClientId) {
                const optimisticMessage = existingMessages.find(
                  (message) => message.id === matchedPendingClientId,
                );

                if (optimisticMessage) {
                  return existingMessages.map((message) => (message.id === optimisticMessage.id ? mapped : message));
                }
              }

              return [...existingMessages, mapped];
            })(),
          },
          pendingOutgoingMessages: matchedPendingClientId
            ? state.pendingOutgoingMessages.filter((entry) => entry.clientId !== matchedPendingClientId)
            : state.pendingOutgoingMessages,
            };
          })(),
        }));
        if (mapped.author === "contact" && isActiveChat && token) {
          void tauriBackend.markMessagesDelivered(token, mapped.chatId, [mapped.id]).catch(() => undefined);
          void tauriBackend.markMessagesRead(token, mapped.chatId, [mapped.id]).catch(() => undefined);
        }
      }

      if (event.kind === "message.updated" && event.message) {
        const mapped = mapMessageToUiMessage(event.message, currentUser.id, backend.resolveMediaUrl);
        set((state) => ({
          chats: state.chats.map((chat) =>
            chat.id === mapped.chatId
              ? {
                  ...chat,
                  subtitle: getChatSubtitleFromMessage(event.message!, chat.subtitle),
                }
              : chat,
          ),
          messagesByChatId: {
            ...state.messagesByChatId,
            [mapped.chatId]: (state.messagesByChatId[mapped.chatId] ?? []).map((message) =>
              message.id === mapped.id ? mapped : message,
            ),
          },
        }));
      }

      if (event.kind === "message.deleted" && event.room_id && event.message_id) {
        set((state) => {
          const nextMessages = (state.messagesByChatId[event.room_id!] ?? []).map((message) =>
            message.id === event.message_id
              ? {
                  ...message,
                  text: "Message deleted",
                  kind: "text" as const,
                  mediaUrl: null,
                  fileName: null,
                  mimeType: null,
                  sizeBytes: null,
                  isDeleted: true,
                  isEdited: false,
                }
              : message,
          );
          return {
            chats: state.chats.map((chat) =>
              chat.id === event.room_id
                ? {
                    ...chat,
                    subtitle: getChatSubtitleFromSummary(state.roomsById[event.room_id!]?.last_message, chat.subtitle),
                  }
                : chat,
            ),
            messagesByChatId: {
              ...state.messagesByChatId,
              [event.room_id!]: nextMessages,
            },
          };
        });
      }

      if (event.kind === "typing.updated" && event.typing) {
        const typing = event.typing;
        set((state) => ({
          typingByChatId: {
            ...state.typingByChatId,
            [typing.room_id]: typing.is_typing
              ? {
                  ...(state.typingByChatId[typing.room_id] ?? {}),
                  [typing.user_id]: typing.activity === "recording_voice" ? "recording_voice" : "typing",
                }
              : Object.fromEntries(
                  Object.entries(state.typingByChatId[typing.room_id] ?? {}).filter(([id]) => id !== typing.user_id),
                ),
          },
        }));
      }

      if (event.kind === "presence.updated" && event.presence) {
        const presence = event.presence;
        set((state) => {
          const presenceByUserId = {
            ...state.presenceByUserId,
            [presence.user_id]: {
              state: normalizePresenceState(presence.state),
              lastSeenAt: presence.last_seen_at ?? null,
            },
          } as typeof state.presenceByUserId;

          return {
            presenceByUserId,
            chats: applyPresenceToChats(state.chats, presenceByUserId),
          };
        });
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

      if (event.kind === "call.signal" && event.call) {
        const call = event.call;
        const room = roomsById[call.room_id];
        const chat = chats.find((entry) => entry.id === call.room_id);
        const title = chat?.title ?? room?.name ?? "Call";

        if (call.action === "invite") {
          set({
            voicePendingRoomId: call.room_id,
            voiceRoomId: null,
            isCallOverlayHidden: false,
            selectedChatId: call.room_id,
            activeCall: {
              roomId: call.room_id,
              title,
              counterpartUserId: call.user_id,
              direction: "incoming",
              state: "ringing",
            },
            voiceError: null,
          });
        }

        if (call.action === "accept") {
          set((state) =>
            state.activeCall?.roomId === call.room_id
              ? {
                  voicePendingRoomId: null,
                  voiceRoomId: call.room_id,
                  isCallOverlayHidden: false,
                  activeCall: {
                    ...state.activeCall,
                    direction: "active",
                    state: "connecting",
                  },
                  voiceError: null,
                }
              : state,
          );
        }

        if (call.action === "decline") {
          set((state) =>
            state.activeCall?.roomId === call.room_id
              ? {
                  voicePendingRoomId: null,
                  voiceRoomId: null,
                  activeCall: null,
                  isVideoEnabled: false,
                  isScreenShareEnabled: false,
                  isCallOverlayHidden: false,
                  voiceError: `${title}: call declined.`,
                  chats: state.chats.map((chat) =>
                    chat.id === call.room_id ? { ...chat, subtitle: "Missed call" } : chat,
                  ),
                  messagesByChatId: {
                    ...state.messagesByChatId,
                    [call.room_id]: [
                      ...(state.messagesByChatId[call.room_id] ?? []),
                      createLocalSystemMessage(call.room_id, "Call declined"),
                    ],
                  },
                }
              : state,
          );
        }

        if (call.action === "end") {
          set((state) =>
            state.activeCall?.roomId === call.room_id || state.voiceRoomId === call.room_id
              ? {
                  voicePendingRoomId: null,
                  voiceRoomId: null,
                  activeCall: null,
                  isVideoEnabled: false,
                  isScreenShareEnabled: false,
                  isCallOverlayHidden: false,
                  voiceError: null,
                }
              : state,
          );
        }
      }

      if (event.kind === "voice.updated" && event.voice && event.room_id) {
        const voice = event.voice;
        set((state) => ({
          voicePresenceByRoomId: {
            ...state.voicePresenceByRoomId,
            [event.room_id!]: {
              participantIds: voice.participant_user_ids ?? [],
              participantCount: voice.participant_count ?? 0,
            },
          },
        }));
      }
    },
  };
}
