import { getChatSubtitleFromMessage, getChatSubtitleFromSummary, mapMessageToUiMessage } from "@cotton/chat-core/presenters";
import { parseRealtimeEvent } from "@cotton/chat-core/realtime";
import { backend, fetchPresenceSnapshot } from "../services/backend";
import { enqueueReceipt } from "../services/jobQueue";
import { tauriBackend } from "../services/tauriBackend";
import { tauriRealtime } from "../services/tauriRealtime";
import { applyPresenceToChats, buildChats, mergeRoom } from "./state";
import type { ChatActionContext, ChatActionSlice } from "./types";
import type { AppNotification } from "./types";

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

function extractMentions(text: string, currentUser: { username: string; displayName?: string | null }) {
  const mentionMatches = text.match(/@([\w.-]+)/g) ?? [];
  const normalizedUsername = currentUser.username.toLowerCase();
  const normalizedDisplayName = currentUser.displayName?.trim().toLowerCase() ?? "";
  return mentionMatches.some((mention) => {
    const value = mention.slice(1).toLowerCase();
    return value === normalizedUsername || (normalizedDisplayName.length > 0 && value === normalizedDisplayName);
  });
}

function sortReactions(
  reactions: Array<{ emoji: string; count: number; reactedByViewer: boolean }>,
  selfEmoji: string | null,
) {
  return [...reactions].sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (a.reactedByViewer !== b.reactedByViewer) return Number(b.reactedByViewer) - Number(a.reactedByViewer);
    if (selfEmoji) {
      if (a.emoji === selfEmoji) return -1;
      if (b.emoji === selfEmoji) return 1;
    }
    return a.emoji.localeCompare(b.emoji);
  });
}

export function createRealtimeActions({ set, get }: ChatActionContext): ChatActionSlice<"connectRealtime" | "disconnectRealtime" | "applyRealtimeEvent"> {
  let reconnectAttempt = 0;
  let reconnectTimer: number | null = null;

  const clearReconnectTimer = () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const resetReconnectState = () => {
    reconnectAttempt = 0;
    clearReconnectTimer();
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
    disconnectRealtime: () => {
      resetReconnectState();
      set({ ws: null, networkStatus: navigator.onLine ? "connecting" : "offline" });
      void tauriRealtime.disconnect().catch(() => undefined);
    },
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
            resetReconnectState();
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

          clearReconnectTimer();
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
        const chat = chats.find((entry) => entry.id === mapped.chatId);
        const rawText = event.message.content ?? "";
        const hasMention = mapped.author === "contact" && extractMentions(rawText, currentUser);
        const isThreadReply = mapped.author === "contact" && Boolean(event.message.reply_to || event.message.thread_root_message_id);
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
          void enqueueReceipt(`mark-message-read:${mapped.chatId}:${mapped.id}`, () =>
              Promise.all([
                tauriBackend.markMessagesDelivered(token, mapped.chatId, [mapped.id]),
                tauriBackend.markMessagesRead(token, mapped.chatId, [mapped.id]),
              ]),
            )
            .catch(() => undefined);
        }

        if (mapped.author === "contact" && !isActiveChat) {
          const notification = {
            id: crypto.randomUUID(),
            kind: "message",
            title: hasMention
              ? `Mention in ${chat?.title || "chat"}`
              : isThreadReply
                ? `Reply in ${chat?.title || "thread"}`
                : mapped.senderName || chat?.title || "New message",
            body: hasMention
              ? `${mapped.senderName || "Someone"} mentioned you: ${mapped.text || "open the message"}`
              : isThreadReply
                ? `${mapped.senderName || "Someone"} replied in a thread: ${mapped.text || "open the thread"}`
                : mapped.text || mapped.fileName || (mapped.kind === "voice_note" ? "Voice note" : "New attachment"),
            chatId: mapped.chatId,
            messageId: mapped.id,
            unread: true,
            createdAt: new Date().toISOString(),
            actions: [
              { id: "open", label: "Open" },
              { id: "reply", label: "Reply" },
              { id: "mark-read", label: "Mark read" },
            ],
          } satisfies AppNotification;
          set((state) => ({
            notifications: [notification, ...state.notifications].slice(0, 32),
          }));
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
          const notification = {
            id: crypto.randomUUID(),
            kind: "call",
            title: `Incoming call from ${title}`,
            body: "Open the call panel to accept or decline.",
            chatId: call.room_id,
            unread: true,
            createdAt: new Date().toISOString(),
            actions: [
              { id: "accept-call", label: "Accept" },
              { id: "decline-call", label: "Decline" },
            ],
          } satisfies AppNotification;
          set((state) => ({
            notifications: [notification, ...state.notifications].slice(0, 32),
          }));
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

      if (event.kind === "chat.updated" && event.room) {
        const notification = {
          id: crypto.randomUUID(),
          kind: "system",
          title: event.room!.name,
          body: event.room!.last_message?.content || event.room!.topic || "Chat updated",
          chatId: event.room!.id,
          unread: false,
          createdAt: new Date().toISOString(),
          actions: [{ id: "open", label: "Open" }],
        } satisfies AppNotification;
        set((state) => ({
          notifications: [notification, ...state.notifications].slice(0, 32),
        }));
      }

      if (event.kind === "message.reaction" && event.reaction) {
        const reaction = event.reaction;
        const currentUser = get().currentUser;
        const chat = chats.find((entry) => entry.id === reaction.room_id);
        set((state) => ({
          messagesByChatId: {
            ...state.messagesByChatId,
            [reaction.room_id]: (state.messagesByChatId[reaction.room_id] ?? []).map((message) => {
              if (message.id !== reaction.message_id) return message;
              const existing = message.reactions ?? [];
              const next = [...existing];
              const index = next.findIndex((entry) => entry.emoji === reaction.emoji);
              const current = index >= 0 ? next[index] : null;
              const count = Math.max(
                0,
                (current?.count ?? 0) + (reaction.action === "add" ? 1 : -1),
              );
              const reactedByViewer =
                currentUser && reaction.user_id === currentUser.id
                  ? reaction.action === "add"
                  : current?.reactedByViewer ?? false;
              if (count <= 0) {
                if (index >= 0) next.splice(index, 1);
              } else if (index >= 0) {
                next[index] = { emoji: reaction.emoji, count, reactedByViewer };
              } else {
                next.push({ emoji: reaction.emoji, count, reactedByViewer });
              }
              return { ...message, reactions: sortReactions(next, reaction.emoji) };
            }),
          },
        }));
        if (selectedChatId !== reaction.room_id) {
          const notification = {
            id: crypto.randomUUID(),
            kind: "system",
            title:
              reaction.action === "add"
                ? `Reaction added in ${chat?.title || "chat"}`
                : `Reaction removed in ${chat?.title || "chat"}`,
            body: `${reaction.emoji} by ${reaction.user_id.slice(0, 8)}`,
            chatId: reaction.room_id,
            messageId: reaction.message_id,
            unread: false,
            createdAt: new Date().toISOString(),
            actions: [{ id: "open", label: "Open" }],
          } satisfies AppNotification;
          set((state) => ({
            notifications: [notification, ...state.notifications].slice(0, 32),
          }));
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
