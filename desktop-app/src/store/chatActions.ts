import { getPendingReceiptMessageIds } from "@cotton/chat-core/domain";
import { createIdempotencyKey, getChatSubtitleFromMessage, mapMessageToUiMessage } from "@cotton/chat-core/presenters";
import { translate, translateError } from "../i18n/translate";
import { backend } from "../services/backend";
import { tauriBackend } from "../services/tauriBackend";
import { tauriRealtime } from "../services/tauriRealtime";
import { tauriUpload } from "../services/tauriUpload";
import { applyPresenceToChats, buildChats, mergeRoom } from "./state";
import type { ChatActionContext, ChatActionSlice } from "./types";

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

export function createChatActions({ set, get }: ChatActionContext): ChatActionSlice<
  | "selectChat"
  | "setSearchQuery"
  | "setComposerValue"
  | "setComposerAttachments"
  | "setReplyToMessage"
  | "setTyping"
  | "sendMessage"
  | "updateMessage"
  | "deleteMessage"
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
  | "toggleTheme"
  | "setLanguage"
  | "setFramelessWindow"
> {
  return {
    selectChat: async (chatId) => {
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

      const messages = await tauriBackend.getMessages(token, resolvedChatId);
      set((state) => ({
        messagesByChatId: {
          ...state.messagesByChatId,
          [resolvedChatId]: messages.reverse().map((message) => mapMessageToUiMessage(message, currentUser.id, backend.resolveMediaUrl)),
        },
      }));

      const pendingIds = getPendingReceiptMessageIds(messages, currentUser.id);
      if (pendingIds.length > 0) {
        void tauriBackend.markMessagesDelivered(token, resolvedChatId, pendingIds).catch(() => undefined);
        void tauriBackend.markMessagesRead(token, resolvedChatId, pendingIds).catch(() => undefined);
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
      const { composerValue, composerAttachments, selectedChatId, token, currentUser, language, isSending, replyToMessage } = get();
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

      set({ isSending: true, composerValue: "", composerAttachments: [], composerUploadProgress: {}, chatError: null });
      try {
        const isVoiceNote = composerAttachments[0]?.name.startsWith("voice-note-");
        set((state) => ({
          pendingSendIdempotencyByChatId: {
            ...state.pendingSendIdempotencyByChatId,
            [selectedChatId]: { key: idempotencyKey, signature: payloadSignature },
          },
        }));

        const uploadedAttachments = [];
        for (const file of composerAttachments) {
          const progressKey = `${file.name}:${file.size}:${file.lastModified}`;
          set((state) => ({
            composerUploadProgress: {
              ...state.composerUploadProgress,
              [progressKey]: 25,
            },
          }));
          const uploadKind = isVoiceNote
            ? "voice_note"
            : file.type.startsWith("image/")
              ? "image"
              : file.type.startsWith("video/")
                ? "video"
                : file.type.startsWith("audio/")
                  ? "audio"
                  : "file";
          const uploaded = await tauriUpload.uploadMessageAttachment(token, selectedChatId, file, uploadKind);
          uploadedAttachments.push(uploaded.attachment);
          set((state) => ({
            composerUploadProgress: {
              ...state.composerUploadProgress,
              [progressKey]: 100,
            },
          }));
        }
        
        // Override type to voice_note if it's a recorded voice message
        if (isVoiceNote && uploadedAttachments[0]) {
          uploadedAttachments[0].kind = "voice_note";
        }
        
        const inferredType =
          uploadedAttachments[0]?.kind ?? "text";
        const nextMessage = await tauriBackend.sendMessage(
          token,
          selectedChatId,
          {
            content: text,
            message_type: uploadedAttachments.length ? inferredType : "text",
            attachments: uploadedAttachments,
            reply_to_message_id: replyToMessage?.id,
          },
          idempotencyKey,
        );

        set((state) => ({
          isSending: false,
          replyToMessage: null,
          composerValue: "",
          composerUploadProgress: {},
          composerDraftsByChatId: Object.fromEntries(
            Object.entries(state.composerDraftsByChatId).filter(([chatId]) => chatId !== selectedChatId),
          ),
          pendingSendIdempotencyByChatId: Object.fromEntries(
            Object.entries(state.pendingSendIdempotencyByChatId).filter(([chatId]) => chatId !== selectedChatId),
          ),
          messagesByChatId: {
            ...state.messagesByChatId,
            [selectedChatId]: (state.messagesByChatId[selectedChatId] ?? []).some((message) => message.id === nextMessage.id)
              ? state.messagesByChatId[selectedChatId] ?? []
              : [...(state.messagesByChatId[selectedChatId] ?? []), mapMessageToUiMessage(nextMessage, currentUser.id, backend.resolveMediaUrl)],
          },
        }));
      } catch (error) {
        set({
          isSending: false,
          composerValue: text,
          composerAttachments,
          composerUploadProgress: {},
          chatError:
            error instanceof Error
              ? translateError(language, error.message)
              : translate(language, "errors.requestFailed"),
        });
      }
    },

    updateMessage: async (messageId, content) => {
      const { token, selectedChatId, currentUser, language } = get();
      if (!token || !selectedChatId || !currentUser) return;

      try {
        const nextMessage = await tauriBackend.updateMessage(token, selectedChatId, messageId, { content: content.trim() });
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
        await tauriBackend.deleteMessage(token, selectedChatId, messageId);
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

    createDirectChat: async (userId) => {
      const { token, language } = get();
      if (!token) return;

      try {
        const room = await tauriBackend.createDirectRoom(token, userId, createIdempotencyKey(`room:direct:${userId}`));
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
        const room = await tauriBackend.createRoom(
          token,
          {
            name: name.trim(),
            topic: topic.trim() || undefined,
            is_direct: false,
            member_ids: memberIds,
            room_kind: "group",
            icon_url: iconUrl?.trim() || undefined,
          },
          createIdempotencyKey(`room:create:group:${name.trim()}`),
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
        const room = await tauriBackend.createRoom(
          token,
          {
            name: name.trim(),
            topic: topic.trim() || undefined,
            is_direct: false,
            member_ids: memberIds,
            room_kind: "server",
            icon_url: iconUrl?.trim() || undefined,
          },
          createIdempotencyKey(`room:create:server:${name.trim()}`),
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
        const room = await tauriBackend.updateRoom(
          token,
          roomId,
          {
            name: payload.name.trim(),
            topic: payload.topic.trim() || undefined,
          },
          createIdempotencyKey(`room:update:${roomId}`),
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
        const room = await tauriBackend.addRoomMembers(token, roomId, memberIds, createIdempotencyKey(`room:add-members:${roomId}`));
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
        await tauriBackend.deleteRoom(token, roomId);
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
        const room = await tauriBackend.setRoomPinned(token, roomId, pinned);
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
