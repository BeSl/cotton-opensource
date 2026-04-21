import { getPendingReceiptMessageIds } from "@cotton/chat-core/domain";
import { createIdempotencyKey, getChatSubtitleFromMessage, mapMessageToUiMessage } from "@cotton/chat-core/presenters";
import { translate, translateError } from "../i18n/translate";
import { backend } from "../services/backend";
import { addMessageReaction, removeMessageReaction } from "../services/backend";
import { enqueueReceipt, enqueueWrite } from "../services/jobQueue";
import { tauriBackend } from "../services/tauriBackend";
import { tauriRealtime } from "../services/tauriRealtime";
import { tauriUpload } from "../services/tauriUpload";
import { applyPresenceToChats, buildChats, mergeRoom } from "./state";
import type { ChatActionContext, ChatActionSlice } from "./types";
import type { Message as UiMessage } from "../types/chat";

function makeTypingCommand(chatId: string, isTyping: boolean, activity: "typing" | "recording_voice" = "typing") {
  return {
    kind: "typing" as const,
    typing: {
      room_id: chatId,
      is_typing: isTyping,
      activity,
    },
  };
}

function makeCallSignalCommand(roomId: string, targetUserId: string, action: string) {
  return {
    kind: "call.signal" as const,
    call: {
      room_id: roomId,
      target_user_id: targetUserId,
      action,
    },
  };
}

function inferAttachmentKind(file: File, isVoiceNote: boolean) {
  if (isVoiceNote) return "voice_note" as const;
  if (file.type.startsWith("image/")) return "image" as const;
  if (file.type.startsWith("video/")) return "video" as const;
  if (file.type.startsWith("audio/")) return "audio" as const;
  return "file" as const;
}

function sortReactions(
  reactions: NonNullable<UiMessage["reactions"]>,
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

export function createChatActions({ set, get }: ChatActionContext): ChatActionSlice<
  | "selectChat"
  | "setSearchQuery"
  | "setComposerValue"
  | "setComposerAttachments"
  | "setReplyToMessage"
  | "setTyping"
  | "sendMessage"
  | "flushPendingMessages"
  | "updateMessage"
  | "deleteMessage"
  | "toggleMessageReaction"
  | "createDirectChat"
  | "createGroupChat"
  | "createServer"
  | "updateChatRoom"
  | "addChatMembers"
  | "deleteChatRoom"
  | "setChatPinned"
  | "startCall"
  | "acceptIncomingCall"
  | "declineIncomingCall"
  | "leaveVoice"
  | "toggleVoiceMute"
  | "toggleVoiceDeafen"
  | "toggleVideoEnabled"
  | "toggleScreenShareEnabled"
  | "hideCallOverlay"
  | "showCallOverlay"
  | "openNotificationCenter"
  | "closeNotificationCenter"
  | "dismissNotification"
  | "clearNotifications"
  | "markAllMentionsRead"
  | "handleNotificationAction"
  | "toggleTheme"
  | "setLanguage"
  | "setFramelessWindow"
> {
  let selectChatRequestId = 0;

  const markPendingMessageState = (clientId: string, status: "queued" | "sending" | "failed") => {
    set((state) => ({
      pendingOutgoingMessages: state.pendingOutgoingMessages.map((entry) =>
        entry.clientId === clientId ? { ...entry, status } : entry,
      ),
      messagesByChatId: Object.fromEntries(
        Object.entries(state.messagesByChatId).map(([chatId, messages]) => [
          chatId,
          messages.map((message) =>
            message.id === clientId
              ? {
                  ...message,
                  deliveryState: status,
                }
              : message,
          ),
        ]),
      ),
    }));
  };

  const removePendingMessage = (clientId: string) => {
    set((state) => ({
      pendingOutgoingMessages: state.pendingOutgoingMessages.filter((entry) => entry.clientId !== clientId),
      messagesByChatId: Object.fromEntries(
        Object.entries(state.messagesByChatId).map(([chatId, messages]) => [
          chatId,
          messages.filter((message) => message.id !== clientId),
        ]),
      ),
    }));
  };

  const buildOptimisticMessage = (
    clientId: string,
    roomId: string,
    content: string,
    attachments: File[],
    replyToMessage: { id: string; text: string; senderName: string } | null,
    deliveryState: "queued" | "sending" | "failed" = "queued",
  ): UiMessage => {
    const currentUser = get().currentUser;
    const firstAttachment = attachments[0];
    const isVoiceNote = Boolean(firstAttachment?.name.startsWith("voice-note-"));
    const kind = firstAttachment ? inferAttachmentKind(firstAttachment, isVoiceNote) : "text";

    return {
      id: clientId,
      chatId: roomId,
      author: "me" as const,
      senderName: currentUser?.displayName || currentUser?.username || "You",
      text: content,
      kind,
      mediaUrl: null,
      fileName: firstAttachment?.name ?? null,
      mimeType: firstAttachment?.type ?? null,
      sizeBytes: firstAttachment?.size ?? null,
      sentAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      status: "sent" as const,
      deliveryState,
      isEdited: false,
      isDeleted: false,
      replyTo: replyToMessage,
    };
  };

  const replaceOptimisticWithServerMessage = (clientId: string, roomId: string, nextMessage: Awaited<ReturnType<typeof tauriBackend.sendMessage>>) => {
    const currentUser = get().currentUser;
    if (!currentUser) return;

    const mapped = mapMessageToUiMessage(nextMessage, currentUser.id, backend.resolveMediaUrl);
    set((state) => ({
      messagesByChatId: {
        ...state.messagesByChatId,
        [roomId]: (state.messagesByChatId[roomId] ?? []).map((message) =>
          message.id === clientId ? mapped : message,
        ),
      },
      chats: state.chats.map((chat) =>
        chat.id === roomId
          ? {
              ...chat,
              subtitle: getChatSubtitleFromMessage(nextMessage, chat.subtitle),
            }
          : chat,
      ),
    }));
  };

  const updateMessageReactions = (messageId: string, updater: (current: UiMessage["reactions"]) => UiMessage["reactions"]) => {
    set((state) => ({
      messagesByChatId: Object.fromEntries(
        Object.entries(state.messagesByChatId).map(([chatId, messages]) => [
          chatId,
          messages.map((message) => (message.id === messageId ? { ...message, reactions: updater(message.reactions) } : message)),
        ]),
      ),
    }));
  };

  const sendQueuedMessage = async (clientId: string) => {
    const queuedMessage = get().pendingOutgoingMessages.find((entry) => entry.clientId === clientId);
    const { token, language } = get();
    if (!queuedMessage || !token) return;

    markPendingMessageState(clientId, "sending");

    try {
      const uploadedAttachments = [];
      const isVoiceNote = queuedMessage.attachments[0]?.name.startsWith("voice-note-");

      for (const file of queuedMessage.attachments) {
        const uploadKind = inferAttachmentKind(file, Boolean(isVoiceNote));
        const uploaded = await tauriUpload.uploadMessageAttachment(token, queuedMessage.roomId, file, uploadKind);
        uploadedAttachments.push({
          ...uploaded.attachment,
          kind: isVoiceNote ? "voice_note" : uploaded.attachment.kind,
        });
      }

      const inferredType = uploadedAttachments[0]?.kind ?? "text";
      const nextMessage = await tauriBackend.sendMessage(
        token,
        queuedMessage.roomId,
        {
          content: queuedMessage.content,
          message_type: uploadedAttachments.length ? inferredType : "text",
          attachments: uploadedAttachments,
          reply_to_message_id: queuedMessage.replyToMessage?.id,
        },
        queuedMessage.idempotencyKey,
      );

      replaceOptimisticWithServerMessage(clientId, queuedMessage.roomId, nextMessage);
      removePendingMessage(clientId);
      set((state) => ({
        pendingSendIdempotencyByChatId: Object.fromEntries(
          Object.entries(state.pendingSendIdempotencyByChatId).filter(([, pending]) => pending.key !== queuedMessage.idempotencyKey),
        ),
        chatError: null,
      }));
    } catch (error) {
      const reason = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
      const nextStatus =
        reason.includes("network") ||
        reason.includes("fetch") ||
        reason.includes("timeout") ||
        reason.includes("offline") ||
        reason.includes("unreachable")
          ? "queued"
          : "failed";

      markPendingMessageState(clientId, nextStatus);
      if (nextStatus === "queued") {
        set((state) => ({
          pendingSendIdempotencyByChatId: {
            ...state.pendingSendIdempotencyByChatId,
            [queuedMessage.roomId]: {
              key: queuedMessage.idempotencyKey,
              signature: queuedMessage.signature,
            },
          },
        }));
      }
      set({
        chatError:
          error instanceof Error
            ? translateError(language, error.message)
            : translate(language, "errors.requestFailed"),
      });
    }
  };

  return {
    selectChat: async (chatId) => {
      const requestId = ++selectChatRequestId;
      const { token, currentUser } = get();
      const initialRoom = get().roomsById[chatId];
      const resolvedChatId =
        initialRoom?.room_kind === "server"
          ? Object.values(get().roomsById).find(
              (room) => room.server_id === initialRoom.id && room.room_kind !== "server_voice",
            )?.id ??
            Object.values(get().roomsById).find((room) => room.server_id === initialRoom.id)?.id ??
            chatId
          : chatId;

      set((state) => ({
        selectedChatId: resolvedChatId,
        composerValue: state.composerDraftsByChatId[resolvedChatId] ?? "",
        composerAttachments: [],
        composerUploadProgress: {},
        chats: state.chats.map((chat) => (chat.id === resolvedChatId ? { ...chat, unreadCount: 0 } : chat)),
      }));

      if (!token || !currentUser) return;
      if (get().messagesByChatId[resolvedChatId]) return;

      try {
        const messages = await tauriBackend.getMessages(token, resolvedChatId);
        if (requestId !== selectChatRequestId) return;
        set((state) => ({
          messagesByChatId: {
            ...state.messagesByChatId,
            [resolvedChatId]: [
              ...messages.reverse().map((message) => mapMessageToUiMessage(message, currentUser.id, backend.resolveMediaUrl)),
              ...state.pendingOutgoingMessages
                .filter((entry) => entry.roomId === resolvedChatId)
                .map((entry) =>
                  buildOptimisticMessage(
                    entry.clientId,
                    entry.roomId,
                    entry.content,
                    entry.attachments,
                    entry.replyToMessage,
                    entry.status,
                  ),
                ),
            ],
          },
          chatError: null,
        }));

        const pendingIds = getPendingReceiptMessageIds(messages, currentUser.id);
        if (pendingIds.length > 0) {
          void enqueueReceipt(`mark-selected-chat-read:${resolvedChatId}`, () =>
              Promise.all([
                tauriBackend.markMessagesDelivered(token, resolvedChatId, pendingIds),
                tauriBackend.markMessagesRead(token, resolvedChatId, pendingIds),
              ]),
            )
            .catch(() => undefined);
        }
      } catch (error) {
        if (requestId !== selectChatRequestId) return;
        set({
          chatError:
            error instanceof Error
              ? translateError(get().language, error.message)
              : translate(get().language, "errors.failedToFetch"),
        });
      }
    },

    setSearchQuery: (value) => set({ searchQuery: value }),
    setComposerValue: (value) =>
      set((state) => ({
        composerValue: value,
        composerDraftsByChatId: state.selectedChatId
          ? {
              ...state.composerDraftsByChatId,
              [state.selectedChatId]: value,
            }
          : state.composerDraftsByChatId,
      })),
    setComposerAttachments: (files) => set({ composerAttachments: files.slice(0, 4) }),
    setReplyToMessage: (message) => set({ replyToMessage: message }),

    setTyping: (chatId, isTyping, activity = "typing") => {
      const { ws } = get();
      if (!ws || ws.readyState !== 1) return;
      void tauriRealtime.sendCommand(makeTypingCommand(chatId, isTyping, activity));
    },

    sendMessage: async () => {
      const { composerValue, composerAttachments, selectedChatId, token, currentUser, isSending, replyToMessage } = get();
      const text = composerValue.trim();
      if (isSending || (!text && composerAttachments.length === 0) || !selectedChatId || !token || !currentUser) return;

      const payloadSignature = JSON.stringify({
        chatId: selectedChatId,
        text,
        attachments: composerAttachments.map((file) => ({
          name: file.name,
          size: file.size,
          type: file.type,
          lastModified: file.lastModified,
        })),
      });
      const existingPending = get().pendingSendIdempotencyByChatId[selectedChatId];
      const idempotencyKey =
        existingPending?.signature === payloadSignature
          ? existingPending.key
          : createIdempotencyKey(`msg:${selectedChatId}`);
      const clientId = `local:${crypto.randomUUID()}`;
      const optimisticMessage = buildOptimisticMessage(
        clientId,
        selectedChatId,
        text,
        composerAttachments,
        replyToMessage,
      );
      const selectedRoom = get().roomsById[selectedChatId];
      const optimisticSubtitle = getChatSubtitleFromMessage(
        {
          content: text,
          attachments: composerAttachments[0]
            ? [
                {
                  id: clientId,
                  kind: inferAttachmentKind(composerAttachments[0], composerAttachments[0].name.startsWith("voice-note-")),
                  url: "",
                  mime_type: composerAttachments[0].type,
                  file_name: composerAttachments[0].name,
                  size_bytes: composerAttachments[0].size,
                },
              ]
            : [],
          message_type: composerAttachments[0]
            ? inferAttachmentKind(composerAttachments[0], composerAttachments[0].name.startsWith("voice-note-"))
            : "text",
        },
        selectedRoom?.topic ?? "",
      );

      set((state) => ({
        isSending: true,
        composerValue: "",
        composerAttachments: [],
        composerUploadProgress: {},
        replyToMessage: null,
        chatError: null,
        pendingSendIdempotencyByChatId: {
          ...state.pendingSendIdempotencyByChatId,
          [selectedChatId]: { key: idempotencyKey, signature: payloadSignature },
        },
        pendingOutgoingMessages: [
          ...state.pendingOutgoingMessages.filter((entry) => entry.signature !== payloadSignature),
          {
            clientId,
            roomId: selectedChatId,
            content: text,
            attachments: composerAttachments,
            replyToMessage,
            createdAt: new Date().toISOString(),
            idempotencyKey,
            signature: payloadSignature,
            status: "queued",
          },
        ],
        composerDraftsByChatId: Object.fromEntries(
          Object.entries(state.composerDraftsByChatId).filter(([chatId]) => chatId !== selectedChatId),
        ),
        messagesByChatId: {
          ...state.messagesByChatId,
          [selectedChatId]: [...(state.messagesByChatId[selectedChatId] ?? []), optimisticMessage],
        },
        chats: state.chats.map((chat) =>
          chat.id === selectedChatId
            ? {
                ...chat,
                subtitle: optimisticSubtitle,
              }
            : chat,
        ),
      }));

      try {
        await enqueueWrite(`send-message:${clientId}`, () => sendQueuedMessage(clientId));
      } finally {
        set({ isSending: false, composerUploadProgress: {} });
      }
    },

    flushPendingMessages: async () => {
      const { networkStatus, pendingOutgoingMessages } = get();
      if (networkStatus !== "connected") return;

      for (const entry of pendingOutgoingMessages) {
        if (entry.status === "sending") continue;
        await enqueueWrite(`send-message:${entry.clientId}`, () => sendQueuedMessage(entry.clientId));
      }
    },

    updateMessage: async (messageId, content) => {
      const { token, selectedChatId, currentUser, language } = get();
      if (!token || !selectedChatId || !currentUser) return;

      try {
        const nextMessage = await enqueueWrite(`update-message:${selectedChatId}:${messageId}`, () =>
          tauriBackend.updateMessage(token, selectedChatId, messageId, { content: content.trim() }),
        );
        const mapped = mapMessageToUiMessage(nextMessage, currentUser.id, backend.resolveMediaUrl);
        set((state) => ({
          messagesByChatId: {
            ...state.messagesByChatId,
            [selectedChatId]: (state.messagesByChatId[selectedChatId] ?? []).map((message) =>
              message.id === mapped.id ? mapped : message,
            ),
          },
          chats: state.chats.map((chat) =>
            chat.id === selectedChatId
              ? {
                  ...chat,
                  subtitle: getChatSubtitleFromMessage(nextMessage, chat.subtitle),
                }
              : chat,
          ),
          chatError: null,
        }));
      } catch (error) {
        set({
          chatError:
            error instanceof Error
              ? translateError(language, error.message)
              : translate(language, "errors.requestFailed"),
        });
        throw error;
      }
    },

    deleteMessage: async (messageId) => {
      const { token, selectedChatId, language } = get();
      if (!token || !selectedChatId) return;

      try {
        await enqueueWrite(`delete-message:${selectedChatId}:${messageId}`, () =>
          tauriBackend.deleteMessage(token, selectedChatId, messageId),
        );
        set((state) => ({
          messagesByChatId: {
            ...state.messagesByChatId,
            [selectedChatId]: (state.messagesByChatId[selectedChatId] ?? []).map((message) =>
              message.id === messageId
                ? {
                    ...message,
                    text: "Message deleted",
                    kind: "text",
                    mediaUrl: null,
                    fileName: null,
                    mimeType: null,
                    sizeBytes: null,
                    isDeleted: true,
                    isEdited: false,
                  }
                : message,
            ),
          },
          chats: state.chats.map((chat) =>
            chat.id === selectedChatId
              ? {
                  ...chat,
                  subtitle:
                    (state.messagesByChatId[selectedChatId] ?? []).at(-1)?.id === messageId ? "Message deleted" : chat.subtitle,
                }
              : chat,
          ),
          chatError: null,
        }));
      } catch (error) {
        set({
          chatError:
            error instanceof Error
              ? translateError(language, error.message)
              : translate(language, "errors.requestFailed"),
        });
        throw error;
      }
    },

    toggleMessageReaction: async (messageId, emoji) => {
      const { token, selectedChatId, currentUser, language } = get();
      if (!token || !selectedChatId || !currentUser) return;

      const currentMessage = (get().messagesByChatId[selectedChatId] ?? []).find((message) => message.id === messageId);
      if (!currentMessage) return;

      const reactions = currentMessage.reactions ?? [];
      const existing = reactions.find((reaction) => reaction.emoji === emoji);
      const isAlreadyReacted = Boolean(existing?.reactedByViewer);

      const applyOptimistic = (nextReacted: boolean) => {
        updateMessageReactions(messageId, (current) => {
          const next = [...(current ?? [])];
          const index = next.findIndex((reaction) => reaction.emoji === emoji);
          const currentCount = index >= 0 ? next[index].count : 0;
          const nextCount = Math.max(0, currentCount + (nextReacted ? 1 : -1));
          const nextViewer = nextReacted;

          if (nextCount <= 0) {
            if (index >= 0) next.splice(index, 1);
            return sortReactions(next, emoji);
          }

          const nextReaction = { emoji, count: nextCount, reactedByViewer: nextViewer };
          if (index >= 0) next[index] = nextReaction;
          else next.push(nextReaction);
          return sortReactions(next, emoji);
        });
      };

      applyOptimistic(!isAlreadyReacted);

      try {
        if (isAlreadyReacted) {
          await enqueueWrite(`remove-reaction:${selectedChatId}:${messageId}:${emoji}`, () =>
            removeMessageReaction(token, selectedChatId, messageId, emoji),
          );
        } else {
          await enqueueWrite(`add-reaction:${selectedChatId}:${messageId}:${emoji}`, () =>
            addMessageReaction(token, selectedChatId, messageId, emoji),
          );
        }
        set({ chatError: null });
      } catch (error) {
        applyOptimistic(isAlreadyReacted);
        set({
          chatError:
            error instanceof Error
              ? translateError(language, error.message)
              : translate(language, "errors.requestFailed"),
        });
        throw error;
      }
    },

    createDirectChat: async (userId) => {
      const { token, language } = get();
      if (!token) return;

      try {
        const room = await enqueueWrite(`create-direct-room:${userId}`, () =>
          tauriBackend.createDirectRoom(token, userId, createIdempotencyKey(`room:direct:${userId}`)),
        );
        const roomsById = mergeRoom(get().roomsById, room);
        set({
          roomsById,
          chats: applyPresenceToChats(buildChats(roomsById, language), get().presenceByUserId),
          selectedChatId: room.id,
          chatError: null,
        });
        await get().selectChat(room.id);
      } catch (error) {
        set({
          chatError:
            error instanceof Error
              ? translateError(language, error.message)
              : translate(language, "errors.requestFailed"),
        });
        throw error;
      }
    },

    createGroupChat: async ({ name, topic, memberIds, iconUrl }) => {
      const { token, language } = get();
      if (!token) return;

      try {
        const idempotencyKey = createIdempotencyKey(
          `room:create:group:${name.trim()}:${topic.trim()}:${memberIds.slice().sort().join(",")}:${iconUrl?.trim() ?? ""}`,
        );
        const room = await enqueueWrite(`create-group-room:${name.trim()}`, () =>
          tauriBackend.createRoom(
            token,
            {
              name: name.trim(),
              topic: topic.trim() || undefined,
              is_direct: false,
              member_ids: memberIds,
              room_kind: "group",
              icon_url: iconUrl?.trim() || undefined,
            },
            idempotencyKey,
          ),
        );
        const roomsById = mergeRoom(get().roomsById, room);
        set({
          roomsById,
          chats: applyPresenceToChats(buildChats(roomsById, language), get().presenceByUserId),
          selectedChatId: room.id,
          chatError: null,
        });
        await get().selectChat(room.id);
      } catch (error) {
        set({
          chatError:
            error instanceof Error
              ? translateError(language, error.message)
              : translate(language, "errors.requestFailed"),
        });
        throw error;
      }
    },

    createServer: async ({ name, topic, memberIds, iconUrl }) => {
      const { token, language } = get();
      if (!token) return;

      try {
        const idempotencyKey = createIdempotencyKey(
          `room:create:server:${name.trim()}:${topic.trim()}:${memberIds.slice().sort().join(",")}:${iconUrl?.trim() ?? ""}`,
        );
        const room = await enqueueWrite(`create-server-room:${name.trim()}`, () =>
          tauriBackend.createRoom(
            token,
            {
              name: name.trim(),
              topic: topic.trim() || undefined,
              is_direct: false,
              member_ids: memberIds,
              room_kind: "server",
              icon_url: iconUrl?.trim() || undefined,
            },
            idempotencyKey,
          ),
        );
        const roomsById = mergeRoom(get().roomsById, room);
        set({
          roomsById,
          chats: applyPresenceToChats(buildChats(roomsById, language), get().presenceByUserId),
          selectedChatId: room.id,
          chatError: null,
        });
        await get().selectChat(room.id);
      } catch (error) {
        set({
          chatError:
            error instanceof Error
              ? translateError(language, error.message)
              : translate(language, "errors.requestFailed"),
        });
        throw error;
      }
    },

    updateChatRoom: async (roomId, payload) => {
      const { token, language } = get();
      if (!token) return;

      try {
        const room = await enqueueWrite(`update-room:${roomId}`, () =>
          tauriBackend.updateRoom(
            token,
            roomId,
            {
              name: payload.name.trim(),
              topic: payload.topic.trim() || undefined,
            },
            createIdempotencyKey(`room:update:${roomId}`),
          ),
        );
        const roomsById = mergeRoom(get().roomsById, room);
        set({
          roomsById,
          chats: applyPresenceToChats(buildChats(roomsById, language), get().presenceByUserId),
          chatError: null,
        });
      } catch (error) {
        set({
          chatError:
            error instanceof Error
              ? translateError(language, error.message)
              : translate(language, "errors.requestFailed"),
        });
        throw error;
      }
    },

    addChatMembers: async (roomId, memberIds) => {
      const { token, language } = get();
      if (!token) return;

      try {
        const room = await enqueueWrite(`add-room-members:${roomId}`, () =>
          tauriBackend.addRoomMembers(token, roomId, memberIds, createIdempotencyKey(`room:add-members:${roomId}`)),
        );
        const roomsById = mergeRoom(get().roomsById, room);
        set({
          roomsById,
          chats: applyPresenceToChats(buildChats(roomsById, language), get().presenceByUserId),
          chatError: null,
        });
      } catch (error) {
        set({
          chatError:
            error instanceof Error
              ? translateError(language, error.message)
              : translate(language, "errors.requestFailed"),
        });
        throw error;
      }
    },

    deleteChatRoom: async (roomId) => {
      const { token, language, selectedChatId } = get();
      if (!token) return;

      try {
        await enqueueWrite(`delete-room:${roomId}`, () => tauriBackend.deleteRoom(token, roomId));
        set((state) => {
          const nextRoomsById = { ...state.roomsById };
          delete nextRoomsById[roomId];
          const nextChats = applyPresenceToChats(buildChats(nextRoomsById, language), state.presenceByUserId);
          return {
            roomsById: nextRoomsById,
            chats: nextChats,
            selectedChatId: selectedChatId === roomId ? (nextChats[0]?.id ?? null) : state.selectedChatId,
            messagesByChatId: Object.fromEntries(
              Object.entries(state.messagesByChatId).filter(([chatId]) => chatId !== roomId),
            ),
            chatError: null,
          };
        });
      } catch (error) {
        set({
          chatError:
            error instanceof Error
              ? translateError(language, error.message)
              : translate(language, "errors.requestFailed"),
        });
        throw error;
      }
    },

    setChatPinned: async (roomId, pinned) => {
      const { token, language } = get();
      if (!token) return;

      const previousRoom = get().roomsById[roomId];
      if (previousRoom) {
        const optimisticRoom = {
          ...previousRoom,
          is_pinned: pinned,
          pinned_at: pinned ? new Date().toISOString() : null,
        };
        const optimisticRoomsById = mergeRoom(get().roomsById, optimisticRoom);
        set({
          roomsById: optimisticRoomsById,
          chats: applyPresenceToChats(buildChats(optimisticRoomsById, language), get().presenceByUserId),
          chatError: null,
        });
      }

      try {
        const room = await enqueueWrite(`set-room-pinned:${roomId}:${pinned}`, () =>
          tauriBackend.setRoomPinned(token, roomId, pinned),
        );
        const roomsById = mergeRoom(get().roomsById, room);
        set({
          roomsById,
          chats: applyPresenceToChats(buildChats(roomsById, language), get().presenceByUserId),
          chatError: null,
        });
      } catch (error) {
        if (previousRoom) {
          const revertedRoomsById = mergeRoom(get().roomsById, previousRoom);
          set({
            roomsById: revertedRoomsById,
            chats: applyPresenceToChats(buildChats(revertedRoomsById, language), get().presenceByUserId),
          });
        }
        set({
          chatError:
            error instanceof Error
              ? translateError(language, error.message)
              : translate(language, "errors.requestFailed"),
        });
        throw error;
      }
    },

    startCall: async () => {
      const { selectedChatId, roomsById, ws, currentUser, token } = get();
      if (!selectedChatId) return;

      const selectedRoom = roomsById[selectedChatId];
      if (!selectedRoom) return;

      let targetRoomId = selectedChatId;
      if (selectedRoom.room_kind === "server") {
        targetRoomId =
          Object.values(roomsById).find(
            (room) => room.server_id === selectedRoom.id && room.room_kind === "server_voice",
          )?.id ?? selectedChatId;
      } else if (selectedRoom.room_kind === "server_text" && selectedRoom.server_id) {
        targetRoomId =
          Object.values(roomsById).find(
            (room) => room.server_id === selectedRoom.server_id && room.room_kind === "server_voice",
          )?.id ?? selectedChatId;
      }

      const targetRoom = roomsById[targetRoomId] ?? selectedRoom;
      const isServerVoiceFlow =
        selectedRoom.room_kind === "server" ||
        selectedRoom.room_kind === "server_text" ||
        selectedRoom.room_kind === "server_voice";

      if (isServerVoiceFlow) {
        set({
          voicePendingRoomId: null,
          voiceRoomId: targetRoomId,
          isCallOverlayHidden: false,
          activeCall: {
            roomId: targetRoomId,
            title: targetRoom.name,
            counterpartUserId: null,
            direction: "active",
            state: "connecting",
          },
          voiceError: null,
          chatError: null,
        });
        return;
      }

      if (!token || !currentUser || !ws || ws.readyState !== 1) {
        set({ voiceError: "Realtime connection is not ready for calling." });
        return;
      }

      const fullRoom = await tauriBackend.getRoom(token, selectedChatId);
      const targets = fullRoom.participants
        .map((participant) => participant.id)
        .filter((participantId) => participantId !== currentUser.id);

      if (targets.length === 0) {
        set({ voiceError: "No one else is available in this room." });
        return;
      }

      targets.forEach((targetUserId) => {
        void tauriRealtime.sendCommand(makeCallSignalCommand(selectedChatId, targetUserId, "invite"));
      });

      set({
        voicePendingRoomId: selectedChatId,
        voiceRoomId: null,
        isCallOverlayHidden: false,
        activeCall: {
          roomId: selectedChatId,
          title: targetRoom.name,
          counterpartUserId: targets[0] ?? null,
          direction: "outgoing",
          state: "ringing",
        },
        voiceError: null,
        chatError: null,
      });
    },

    acceptIncomingCall: async () => {
      const { activeCall, ws } = get();
      if (!activeCall || activeCall.direction !== "incoming" || !activeCall.counterpartUserId) return;
      if (!ws || ws.readyState !== 1) {
        set({ voiceError: "Realtime connection is not ready for calling." });
        return;
      }

      void tauriRealtime.sendCommand(makeCallSignalCommand(activeCall.roomId, activeCall.counterpartUserId, "accept"));
      set({
        voicePendingRoomId: null,
        voiceRoomId: activeCall.roomId,
        isCallOverlayHidden: false,
        activeCall: {
          ...activeCall,
          direction: "active",
          state: "connecting",
        },
        voiceError: null,
      });
    },

    declineIncomingCall: () => {
      const { activeCall, ws } = get();
      if (activeCall?.direction === "incoming" && activeCall.counterpartUserId && ws && ws.readyState === 1) {
        void tauriRealtime.sendCommand(makeCallSignalCommand(activeCall.roomId, activeCall.counterpartUserId, "decline"));
      }
      set({
        voicePendingRoomId: null,
        voiceRoomId: null,
        activeCall: null,
        voiceError: null,
        isVideoEnabled: false,
        isScreenShareEnabled: false,
        isCallOverlayHidden: false,
      });
    },

    leaveVoice: () => {
      const { activeCall, ws } = get();
      if (activeCall?.counterpartUserId && ws && ws.readyState === 1) {
        void tauriRealtime.sendCommand(makeCallSignalCommand(activeCall.roomId, activeCall.counterpartUserId, "end"));
      }
      set({
        voicePendingRoomId: null,
        voiceRoomId: null,
        activeCall: null,
        voiceError: null,
        isVideoEnabled: false,
        isScreenShareEnabled: false,
        isCallOverlayHidden: false,
      });
    },
    toggleVoiceMute: () => set((state) => ({ isVoiceMuted: !state.isVoiceMuted })),
    toggleVoiceDeafen: () => set((state) => ({ isVoiceDeafened: !state.isVoiceDeafened })),
    toggleVideoEnabled: () => set((state) => ({ isVideoEnabled: !state.isVideoEnabled })),
    toggleScreenShareEnabled: async () => {
      const nextValue = !get().isScreenShareEnabled;
      set({ isScreenShareEnabled: nextValue, isVideoEnabled: nextValue ? true : get().isVideoEnabled });
    },
    hideCallOverlay: () => set({ isCallOverlayHidden: true }),
    showCallOverlay: () => set({ isCallOverlayHidden: false }),
    openNotificationCenter: () => set({ notificationCenterOpen: true }),
    closeNotificationCenter: () => set({ notificationCenterOpen: false }),
    dismissNotification: (notificationId: string) =>
      set((state) => ({ notifications: state.notifications.filter((entry) => entry.id !== notificationId) })),
    clearNotifications: () => set({ notifications: [] }),
    markAllMentionsRead: () => {
      const { token } = get();
      const mentionNotifications = get().notifications.filter((entry) => entry.kind === "message" && entry.body.toLowerCase().includes("mentioned you"));
      if (!token || mentionNotifications.length === 0) {
        set((state) => ({ notifications: state.notifications.filter((entry) => !(entry.kind === "message" && entry.body.toLowerCase().includes("mentioned you"))) }));
        return;
      }

      for (const notification of mentionNotifications) {
        if (typeof notification.chatId !== "string") continue;
        const unread = get().messagesByChatId[notification.chatId]
          ?.filter((message) => message.author === "contact")
          .map((message) => message.id) ?? [];
        if (unread.length > 0) {
          void enqueueReceipt(`mark-notification-read:${notification.chatId}`, () =>
              Promise.all([
                tauriBackend.markMessagesDelivered(token, notification.chatId as string, unread),
                tauriBackend.markMessagesRead(token, notification.chatId as string, unread),
              ]),
            )
            .catch(() => undefined);
        }
      }

      set((state) => ({
        notifications: state.notifications.filter((entry) => !(entry.kind === "message" && entry.body.toLowerCase().includes("mentioned you"))),
      }));
    },
    handleNotificationAction: (notificationId: string, actionId: string) => {
      const notification = get().notifications.find((entry) => entry.id === notificationId);
      if (!notification) return;

      if (actionId === "open" && notification.chatId) {
        const chatId = notification.chatId;
        if (typeof chatId !== "string") return;
        void get().selectChat(chatId);
        set({ notificationCenterOpen: false });
        return;
      }

      if (actionId === "reply" && notification.chatId) {
        const chatId = notification.chatId;
        if (typeof chatId !== "string") return;
        const message = notification.messageId
          ? get().messagesByChatId[chatId]?.find((entry) => entry.id === notification.messageId)
          : null;
        if (message) {
          set({
            replyToMessage: {
              id: message.id,
              text: message.text,
              senderName: message.senderName,
            },
            notificationCenterOpen: false,
          });
        }
        void get().selectChat(chatId);
        return;
      }

      if (actionId === "mark-read" && notification.chatId && get().token) {
        const token = get().token;
        if (typeof token !== "string") return;
        const chatId = notification.chatId;
        if (typeof chatId !== "string") return;
        const unread = get().messagesByChatId[chatId]
          ?.filter((message) => message.author === "contact")
          .map((message) => message.id) ?? [];
        if (unread.length > 0) {
          void enqueueReceipt(`mark-chat-read:${chatId}`, () =>
              Promise.all([tauriBackend.markMessagesDelivered(token, chatId, unread), tauriBackend.markMessagesRead(token, chatId, unread)]),
            )
            .catch(() => undefined);
          set((state) => ({
            chats: state.chats.map((chat) => (chat.id === chatId ? { ...chat, unreadCount: 0 } : chat)),
          }));
        }
        set((state) => ({ notifications: state.notifications.filter((entry) => entry.id !== notificationId) }));
        return;
      }

      if (actionId === "accept-call") {
        void get().acceptIncomingCall();
        set({ notificationCenterOpen: false });
        return;
      }

      if (actionId === "decline-call") {
        get().declineIncomingCall();
        set({ notificationCenterOpen: false });
        return;
      }

      if (actionId === "dismiss") {
        set((state) => ({ notifications: state.notifications.filter((entry) => entry.id !== notificationId) }));
      }
    },
    toggleTheme: () => set((state) => ({ theme: state.theme === "light" ? "dark" : "light" })),
    setFramelessWindow: (value) => set({ isFramelessWindow: value }),
    setLanguage: (language) =>
      set((state) => ({
        language,
        chats: applyPresenceToChats(buildChats(state.roomsById, language), state.presenceByUserId),
        authError: state.authError ? translateError(language, state.authError) : state.authError,
      })),
  };
}
