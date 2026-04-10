import { create } from "zustand";
import { persist } from "zustand/middleware";
import { getPendingReceiptMessageIds, sortRooms, upsertById } from "@cotton/chat-core/domain";
import { parseRealtimeEvent } from "@cotton/chat-core/realtime";
import { translate, translateError } from "../i18n/translate";
import { backend } from "../services/backend";
import type {
  AuthFormState,
  BackendMessage,
  BackendRoomSummary,
  BackendUser,
  BackendWsEvent,
  ChatPreview,
  CurrentUser,
  Language,
  Message,
  ProfileUser,
  ThemeMode,
  WsClientCommand,
} from "../types/chat";

const avatarPalette = [
  ["#5d422f", "#d6a58e"],
  ["#63748b", "#d9b08d"],
  ["#607d8b", "#bd9775"],
  ["#5e402c", "#d7a38b"],
  ["#5f788c", "#d8b28f"],
  ["#4f6884", "#d5ab8d"],
  ["#60768a", "#d6b28e"],
  ["#597a86", "#c9b186"],
];

function toCurrentUser(user: BackendUser): CurrentUser {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.display_name,
    avatarUrl: backend.resolveMediaUrl(user.avatar_url),
    avatarPreviewUrl: null,
    bio: user.bio ?? null,
    accentColor: user.accent_color ?? null,
  };
}

function toProfileUser(user: BackendUser): ProfileUser {
  return {
    id: user.id,
    username: user.username,
    email: user.email ?? null,
    displayName: user.display_name,
    avatarUrl: backend.resolveMediaUrl(user.avatar_url),
    avatarPreviewUrl: null,
    bio: user.bio ?? null,
    accentColor: user.accent_color ?? null,
  };
}

function roomToChat(room: BackendRoomSummary, index: number): ChatPreview {
  const [avatarFrom, avatarTo] = avatarPalette[index % avatarPalette.length];
  const contactName =
    room.direct_user?.display_name ||
    room.direct_user?.username ||
    room.name;

  return {
    id: room.id,
    title: contactName,
    subtitle: room.last_message?.content || room.topic || "",
    unreadCount: room.unread_count,
    hasActions: true,
    contact: {
      id: room.direct_user?.id || room.id,
      name: contactName,
      username: room.direct_user?.username ?? null,
      avatarUrl: backend.resolveMediaUrl(room.direct_user?.avatar_url ?? null),
      bio: null,
      accent: room.unread_count > 0 ? "online" : "away",
      avatarFrom,
      avatarTo,
      verified: room.is_direct,
    },
  };
}

function messageToUi(message: BackendMessage, currentUserId: string): Message {
  const attachment = ((message as BackendMessage & {
    attachments?: Array<{
      kind?: string;
      url?: string;
      file_name?: string;
      mime_type?: string;
      size_bytes?: number;
    }>;
  }).attachments ?? [])[0];
  const normalizedText = message.content.toLowerCase();
  const imageVariant =
    normalizedText.includes("beach") ? "beach" : normalizedText.includes("fruit") ? "fruit" : undefined;
  const attachmentKind = attachment?.kind;
  const uiKind =
    attachmentKind === "image" ||
    attachmentKind === "video" ||
    attachmentKind === "audio" ||
    attachmentKind === "voice_note" ||
    attachmentKind === "file"
      ? attachmentKind
      : imageVariant
        ? "image"
        : "text";

  return {
    id: message.id,
    chatId: message.room_id,
    author: message.sender_id === currentUserId ? "me" : "contact",
    senderName: message.sender.display_name || message.sender.username,
    text: message.content,
    kind: uiKind,
    mediaUrl: attachment?.url ? backend.resolveMediaUrl(attachment.url) : null,
    fileName: attachment?.file_name ?? null,
    mimeType: attachment?.mime_type ?? null,
    sizeBytes: attachment?.size_bytes ?? null,
    imageVariant,
    sentAt: new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    status:
      message.receipts.read_count > 0
        ? "read"
        : message.receipts.delivered_count > 0
          ? "delivered"
          : "sent",
  };
}

function createIdempotencyKey(prefix: string) {
  return `${prefix}:${crypto.randomUUID()}`;
}

type ChatState = {
  token: string | null;
  currentUser: CurrentUser | null;
  chats: ChatPreview[];
  messagesByChatId: Record<string, Message[]>;
  typingByChatId: Record<string, string[]>;
  selectedChatId: string | null;
  searchQuery: string;
  composerValue: string;
  theme: ThemeMode;
  language: Language;
  isReady: boolean;
  isAuthLoading: boolean;
  isSending: boolean;
  chatError: string | null;
  isProfileOpen: boolean;
  selectedProfile: ProfileUser | null;
  profileMode: "self" | "user";
  isProfileSaving: boolean;
  isVoiceMuted: boolean;
  isVoiceDeafened: boolean;
  voiceRoomId: string | null;
  voiceError: string | null;
  networkStatus: "offline" | "connecting" | "connected" | "reconnecting" | "degraded";
  authError: string | null;
  ws: WebSocket | null;
  initialize: () => Promise<void>;
  login: (form: AuthFormState) => Promise<void>;
  register: (form: AuthFormState) => Promise<void>;
  logout: () => void;
  selectChat: (chatId: string) => void;
  setSearchQuery: (value: string) => void;
  setComposerValue: (value: string) => void;
  setTyping: (chatId: string, isTyping: boolean) => void;
  sendMessage: () => Promise<void>;
  startCall: () => Promise<void>;
  leaveVoice: () => void;
  toggleVoiceMute: () => void;
  toggleVoiceDeafen: () => void;
  toggleTheme: () => void;
  setLanguage: (language: Language) => void;
  toggleProfile: () => void;
  closeProfile: () => void;
  openUserProfile: (userId: string) => Promise<void>;
  updateProfile: (payload: { displayName: string; bio: string; accentColor: string }) => Promise<void>;
  uploadAvatar: (file: File) => Promise<void>;
  composerAttachments: File[];
  pendingSendIdempotencyByChatId: Record<string, { key: string; signature: string }>;
  setComposerAttachments: (files: File[]) => void;
  connectRealtime: () => void;
  applyRealtimeEvent: (event: BackendWsEvent) => void;
};

export const useChatStore = create<ChatState>()(
  persist(
    (set, get) => ({
      token: null,
      currentUser: null,
      chats: [],
      messagesByChatId: {},
      typingByChatId: {},
      selectedChatId: null,
      searchQuery: "",
      composerValue: "",
      theme: "light",
      language: "en",
      isReady: false,
      isAuthLoading: false,
      isSending: false,
      chatError: null,
      isProfileOpen: false,
      selectedProfile: null,
      profileMode: "self",
      isProfileSaving: false,
      isVoiceMuted: false,
      isVoiceDeafened: false,
      composerAttachments: [],
      pendingSendIdempotencyByChatId: {},
      voiceRoomId: null,
      voiceError: null,
      networkStatus: "connecting",
      authError: null,
      ws: null,

      initialize: async () => {
        const { token, currentUser, language } = get();
        if (!token || !currentUser) {
          set({ isReady: true });
          return;
        }

        const [user, rooms] = await Promise.all([
          backend.getCurrentUser(token),
          backend.getRooms(token),
        ]);
        const chats = sortRooms(rooms).map((room, index) => {
          const chat = roomToChat(room, index);
          return {
            ...chat,
            subtitle: chat.subtitle || translate(language, "chatList.empty"),
          };
        });
        const selectedChatId = chats[0]?.id ?? null;
        const initialMessages = selectedChatId ? await backend.getMessages(token, selectedChatId) : [];
        const unreadMessageIds =
          selectedChatId && currentUser
            ? getPendingReceiptMessageIds(initialMessages, currentUser.id)
            : [];

        set({
          currentUser: toCurrentUser(user),
          chats,
          selectedChatId,
          messagesByChatId: selectedChatId
            ? { [selectedChatId]: initialMessages.reverse().map((message) => messageToUi(message, user.id)) }
            : {},
          isReady: true,
        });

        if (selectedChatId && unreadMessageIds.length > 0) {
          void backend.markMessagesDelivered(token, selectedChatId, unreadMessageIds).catch(() => undefined);
          void backend.markMessagesRead(token, selectedChatId, unreadMessageIds).catch(() => undefined);
          set((state) => ({
            chats: state.chats.map((chat) => (chat.id === selectedChatId ? { ...chat, unreadCount: 0 } : chat)),
          }));
        }

        get().connectRealtime();
      },

      login: async (form) => {
        const { language } = get();
        set({ isAuthLoading: true, authError: null });
        try {
          const response = await backend.login(form.username.trim(), form.password);
          set({
            token: response.token,
            currentUser: toCurrentUser(response.user),
            chats: [],
            messagesByChatId: {},
            typingByChatId: {},
            selectedChatId: null,
            isReady: false,
            isAuthLoading: false,
            isProfileOpen: false,
            selectedProfile: null,
            profileMode: "self",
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
            token: response.token,
            currentUser: toCurrentUser(response.user),
            chats: [],
            messagesByChatId: {},
            typingByChatId: {},
            selectedChatId: null,
            isReady: false,
            isAuthLoading: false,
            isProfileOpen: false,
            selectedProfile: null,
            profileMode: "self",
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
          token: null,
          currentUser: null,
          chats: [],
          messagesByChatId: {},
          typingByChatId: {},
          selectedChatId: null,
          composerValue: "",
          searchQuery: "",
          chatError: null,
          isVoiceMuted: false,
          isVoiceDeafened: false,
          voiceRoomId: null,
          voiceError: null,
          networkStatus: navigator.onLine ? "connecting" : "offline",
          isReady: true,
          isProfileOpen: false,
          selectedProfile: null,
          profileMode: "self",
          authError: null,
          ws: null,
          composerAttachments: [],
          pendingSendIdempotencyByChatId: {},
        });
      },

      selectChat: async (chatId) => {
        const { token, currentUser, messagesByChatId } = get();
        set((state) => ({
          selectedChatId: chatId,
          chats: state.chats.map((chat) => (chat.id === chatId ? { ...chat, unreadCount: 0 } : chat)),
        }));

        if (!token || !currentUser) return;

        const markRoomRead = (messages: BackendMessage[]) => {
          const pendingIds = getPendingReceiptMessageIds(messages, currentUser.id);
          if (pendingIds.length === 0) return;
          void backend.markMessagesDelivered(token, chatId, pendingIds).catch(() => undefined);
          void backend.markMessagesRead(token, chatId, pendingIds).catch(() => undefined);
        };

        if (messagesByChatId[chatId]) {
          const messages = await backend.getMessages(token, chatId);
          set((state) => ({
            messagesByChatId: {
              ...state.messagesByChatId,
              [chatId]: messages.reverse().map((message) => messageToUi(message, currentUser.id)),
            },
          }));
          markRoomRead(messages);
          return;
        }

        const messages = await backend.getMessages(token, chatId);
        set((state) => ({
          messagesByChatId: {
            ...state.messagesByChatId,
            [chatId]: messages.reverse().map((message) => messageToUi(message, currentUser.id)),
          },
        }));
        markRoomRead(messages);
      },

      setSearchQuery: (value) => set({ searchQuery: value }),
      setComposerValue: (value) => set({ composerValue: value }),
      setComposerAttachments: (files) => set({ composerAttachments: files.slice(0, 4) }),
      setTyping: (chatId, isTyping) => {
        const { ws } = get();
        if (!ws || ws.readyState !== WebSocket.OPEN) return;
        const command: WsClientCommand = {
          kind: "typing",
          typing: {
            room_id: chatId,
            is_typing: isTyping,
          },
        };
        ws.send(JSON.stringify(command));
      },

      setLanguage: (language) =>
        set((state) => ({
          language,
          chats: state.chats.map((chat) => ({
            ...chat,
            subtitle:
              chat.subtitle === translate(state.language, "chatList.empty")
                ? translate(language, "chatList.empty")
                : chat.subtitle,
          })),
          authError: state.authError ? translateError(language, state.authError) : state.authError,
        })),

      sendMessage: async () => {
        const { composerValue, composerAttachments, selectedChatId, token, currentUser, language, isSending } = get();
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

        set({ isSending: true, composerValue: "", composerAttachments: [], chatError: null });
        try {
          set((state) => ({
            pendingSendIdempotencyByChatId: {
              ...state.pendingSendIdempotencyByChatId,
              [selectedChatId]: {
                key: idempotencyKey,
                signature: payloadSignature,
              },
            },
          }));
          const uploadedAttachments = composerAttachments.length
            ? await Promise.all(composerAttachments.map(async (file) => (await backend.uploadAttachment(token, selectedChatId, file)).attachment))
            : [];
          const inferredType =
            uploadedAttachments[0]?.kind ??
            (composerAttachments[0]?.name.startsWith("voice-note-") ? "voice_note" : "text");
          const nextMessage = await backend.sendMessage(token, selectedChatId, {
            content: text,
            message_type: uploadedAttachments.length ? inferredType : "text",
            attachments: uploadedAttachments,
          }, { idempotencyKey });
          set((state) => ({
            isSending: false,
            pendingSendIdempotencyByChatId: Object.fromEntries(
              Object.entries(state.pendingSendIdempotencyByChatId).filter(([chatId]) => chatId !== selectedChatId),
            ),
            messagesByChatId: {
              ...state.messagesByChatId,
              [selectedChatId]: (state.messagesByChatId[selectedChatId] ?? []).some(
                (message) => message.id === nextMessage.id,
              )
                ? (state.messagesByChatId[selectedChatId] ?? [])
                : [...(state.messagesByChatId[selectedChatId] ?? []), messageToUi(nextMessage, currentUser.id)],
            },
          }));
        } catch (error) {
          set({
            isSending: false,
            composerValue: text,
            composerAttachments,
            chatError:
              error instanceof Error
                ? translateError(language, error.message)
                : translate(language, "errors.requestFailed"),
          });
        }
      },

      startCall: async () => {
        const { selectedChatId } = get();
        if (!selectedChatId) return;
        set({ voiceRoomId: selectedChatId, voiceError: null, chatError: null });
      },

      leaveVoice: () =>
        set({
          voiceRoomId: null,
          voiceError: null,
        }),

      toggleVoiceMute: () =>
        set((state) => ({
          isVoiceMuted: !state.isVoiceMuted,
        })),

      toggleVoiceDeafen: () =>
        set((state) => ({
          isVoiceDeafened: !state.isVoiceDeafened,
        })),

      toggleTheme: () =>
        set((state) => ({
          theme: state.theme === "light" ? "dark" : "light",
        })),

      toggleProfile: () =>
        set((state) => ({
          isProfileOpen: !state.isProfileOpen,
          selectedProfile: state.currentUser
            ? {
                id: state.currentUser.id,
                username: state.currentUser.username,
                email: state.currentUser.email,
                displayName: state.currentUser.displayName,
                avatarUrl: state.currentUser.avatarUrl,
                avatarPreviewUrl: state.currentUser.avatarPreviewUrl,
                bio: state.currentUser.bio,
                accentColor: state.currentUser.accentColor,
              }
            : state.selectedProfile,
          profileMode: "self",
        })),

      closeProfile: () => set({ isProfileOpen: false, profileMode: "self" }),

      openUserProfile: async (userId) => {
        const { token, currentUser, chats, language } = get();
        if (!token) return;
        if (currentUser && userId === currentUser.id) {
          set({
            isProfileOpen: true,
            profileMode: "self",
            selectedProfile: {
              id: currentUser.id,
              username: currentUser.username,
              email: currentUser.email,
              displayName: currentUser.displayName,
              avatarUrl: currentUser.avatarUrl,
              avatarPreviewUrl: currentUser.avatarPreviewUrl,
              bio: currentUser.bio,
              accentColor: currentUser.accentColor,
            },
          });
          return;
        }

        const chatContact = chats.find((chat) => chat.contact.id === userId)?.contact;
        set({
          isProfileOpen: true,
          profileMode: "user",
          selectedProfile: {
            id: userId,
            username: chatContact?.username ?? "user",
            email: null,
            displayName: chatContact?.name ?? null,
            avatarUrl: chatContact?.avatarUrl ?? null,
            avatarPreviewUrl: null,
            bio: chatContact?.bio ?? null,
            accentColor: null,
          },
        });

        try {
          const user = await backend.request<BackendUser>(`/users/${userId}`, { token });
          set({
            isProfileOpen: true,
            profileMode: "user",
            selectedProfile: toProfileUser(user),
          });
        } catch (error) {
          set({
            authError:
              error instanceof Error
                ? translateError(language, error.message)
                : translate(language, "errors.requestFailed"),
          });
        }
      },

      updateProfile: async (payload) => {
        const { token, language } = get();
        if (!token) return;

        set({ isProfileSaving: true, authError: null });
        try {
          const user = await backend.updateCurrentUser(token, {
            display_name: payload.displayName.trim() || null,
            bio: payload.bio.trim() || null,
            accent_color: payload.accentColor.trim() || null,
          });
          set({
            currentUser: {
              ...toCurrentUser(user),
              avatarPreviewUrl: get().currentUser?.avatarPreviewUrl ?? null,
            },
            selectedProfile:
              get().profileMode === "self"
                ? {
                    ...toProfileUser(user),
                    avatarPreviewUrl: get().currentUser?.avatarPreviewUrl ?? null,
                  }
                : get().selectedProfile,
            isProfileSaving: false,
          });
        } catch (error) {
          set({
            isProfileSaving: false,
            authError:
              error instanceof Error
                ? translateError(language, error.message)
                : translate(language, "errors.profileUpdateFailed"),
          });
        }
      },

      uploadAvatar: async (file) => {
        const { token, language } = get();
        if (!token) return;

        const previewUrl = URL.createObjectURL(file);
        set((state) => ({
          currentUser: state.currentUser
            ? {
                ...state.currentUser,
                avatarPreviewUrl: previewUrl,
              }
            : state.currentUser,
        }));

        set({ isProfileSaving: true, authError: null });
        try {
          const user = await backend.uploadAvatar(token, file);
          set({
            currentUser: {
              ...toCurrentUser(user),
              avatarPreviewUrl: null,
            },
            selectedProfile:
              get().profileMode === "self"
                ? {
                  ...toProfileUser(user),
                    avatarPreviewUrl: null,
                  }
                : get().selectedProfile,
            isProfileSaving: false,
            chats: get().chats.map((chat) =>
              chat.contact.id === user.id
                ? {
                    ...chat,
                    contact: {
                      ...chat.contact,
                      avatarUrl: backend.resolveMediaUrl(user.avatar_url),
                    },
                  }
                : chat,
            ),
          });
          URL.revokeObjectURL(previewUrl);
        } catch (error) {
          set({
            isProfileSaving: false,
            authError:
              error instanceof Error
                ? translateError(language, error.message)
                : translate(language, "errors.avatarUploadFailed"),
          });
        }
      },

      connectRealtime: () => {
        const { token, ws } = get();
        if (!token || ws) return;

        set({
          networkStatus: navigator.onLine ? "connecting" : "offline",
        });
        const socket = backend.connectWebSocket(token);
        socket.onopen = () => {
          set({ networkStatus: "connected" });
        };
        socket.onmessage = (event) => {
          const payload = parseRealtimeEvent(event.data) as BackendWsEvent | null;
          if (payload) {
            get().applyRealtimeEvent(payload);
          }
        };
        socket.onclose = () => {
          set({
            ws: null,
            networkStatus: navigator.onLine ? "reconnecting" : "offline",
          });
          if (get().token) {
            window.setTimeout(() => {
              if (!get().ws && get().token) {
                get().connectRealtime();
              }
            }, 1500);
          }
        };
        socket.onerror = () => {
          set({
            networkStatus: navigator.onLine ? "degraded" : "offline",
          });
        };
        set({ ws: socket });
      },

      applyRealtimeEvent: (event) => {
        const { currentUser, selectedChatId } = get();
        if (!currentUser) return;

        if ((event.kind === "chat.created" || event.kind === "chat.updated") && event.room) {
          set((state) => {
            const mapped = roomToChat(event.room!, state.chats.length);
            return {
              chats: upsertById(state.chats, mapped),
            };
          });
        }

        if (event.kind === "message.created" && event.message) {
          const mapped = messageToUi(event.message, currentUser.id);
          const isActiveChat = selectedChatId === mapped.chatId;
          set((state) => ({
            chats: state.chats.map((chat) =>
              chat.id === mapped.chatId
                ? {
                    ...chat,
                    subtitle: mapped.text,
                    unreadCount:
                      mapped.author === "contact" && !isActiveChat
                        ? chat.unreadCount + 1
                        : chat.unreadCount,
                  }
                : chat,
            ),
            messagesByChatId: {
              ...state.messagesByChatId,
              [mapped.chatId]: (state.messagesByChatId[mapped.chatId] ?? []).some((message) => message.id === mapped.id)
                ? (state.messagesByChatId[mapped.chatId] ?? [])
                : [...(state.messagesByChatId[mapped.chatId] ?? []), mapped],
            },
          }));
          if (mapped.author === "contact" && isActiveChat && get().token) {
            void backend.markMessagesDelivered(get().token!, mapped.chatId, [mapped.id]).catch(() => undefined);
            void backend.markMessagesRead(get().token!, mapped.chatId, [mapped.id]).catch(() => undefined);
          }
        }

        if (event.kind === "typing.updated" && event.typing) {
          set((state) => ({
            typingByChatId: {
              ...state.typingByChatId,
              [event.typing!.room_id]: event.typing!.is_typing
                ? [...new Set([...(state.typingByChatId[event.typing!.room_id] ?? []), event.typing!.user_id])]
                : (state.typingByChatId[event.typing!.room_id] ?? []).filter((id) => id !== event.typing!.user_id),
            },
          }));
        }

        if (event.kind === "message.receipt" && event.receipt && event.room_id) {
          set((state) => ({
            messagesByChatId: {
              ...state.messagesByChatId,
              [event.room_id!]: (state.messagesByChatId[event.room_id!] ?? []).map((message) =>
                message.id === event.receipt?.message_id
                  ? {
                      ...message,
                      status:
                        event.receipt.read_count > 0
                          ? "read"
                          : event.receipt.delivered_count > 0
                            ? "delivered"
                            : "sent",
                    }
                  : message,
              ),
            },
          }));
        }
      },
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
      }),
    },
  ),
);
