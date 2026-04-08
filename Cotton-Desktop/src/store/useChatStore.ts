import { create } from "zustand";
import { persist } from "zustand/middleware";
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
  ThemeMode,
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
    bio: user.bio,
    accentColor: user.accent_color,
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
      accent: room.unread_count > 0 ? "online" : "away",
      avatarFrom,
      avatarTo,
      verified: room.is_direct,
    },
  };
}

function messageToUi(message: BackendMessage, currentUserId: string): Message {
  const normalizedText = message.content.toLowerCase();
  const imageVariant =
    normalizedText.includes("beach") ? "beach" : normalizedText.includes("fruit") ? "fruit" : undefined;

  return {
    id: message.id,
    chatId: message.room_id,
    author: message.sender_id === currentUserId ? "me" : "contact",
    senderName: message.sender.display_name || message.sender.username,
    text: message.content,
    kind: imageVariant ? "image" : "text",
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

type ChatState = {
  token: string | null;
  currentUser: CurrentUser | null;
  chats: ChatPreview[];
  messagesByChatId: Record<string, Message[]>;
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
  isProfileSaving: boolean;
  authError: string | null;
  ws: WebSocket | null;
  initialize: () => Promise<void>;
  login: (form: AuthFormState) => Promise<void>;
  register: (form: AuthFormState) => Promise<void>;
  logout: () => void;
  selectChat: (chatId: string) => void;
  setSearchQuery: (value: string) => void;
  setComposerValue: (value: string) => void;
  sendMessage: () => Promise<void>;
  startCall: () => Promise<void>;
  toggleTheme: () => void;
  setLanguage: (language: Language) => void;
  toggleProfile: () => void;
  closeProfile: () => void;
  updateProfile: (payload: { displayName: string; bio: string; accentColor: string }) => Promise<void>;
  uploadAvatar: (file: File) => Promise<void>;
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
      isProfileSaving: false,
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
        const chats = rooms.map((room, index) => {
          const chat = roomToChat(room, index);
          return {
            ...chat,
            subtitle: chat.subtitle || translate(language, "chatList.empty"),
          };
        });
        const selectedChatId = chats[0]?.id ?? null;
        const initialMessages = selectedChatId ? await backend.getMessages(token, selectedChatId) : [];

        set({
          currentUser: toCurrentUser(user),
          chats,
          selectedChatId,
          messagesByChatId: selectedChatId
            ? { [selectedChatId]: initialMessages.reverse().map((message) => messageToUi(message, user.id)) }
            : {},
          isReady: true,
        });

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
            selectedChatId: null,
            isReady: false,
            isAuthLoading: false,
            isProfileOpen: false,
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
            displayName: form.displayName.trim(),
          });
          set({
            token: response.token,
            currentUser: toCurrentUser(response.user),
            chats: [],
            messagesByChatId: {},
            selectedChatId: null,
            isReady: false,
            isAuthLoading: false,
            isProfileOpen: false,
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
          selectedChatId: null,
          composerValue: "",
          searchQuery: "",
          chatError: null,
          isReady: true,
          isProfileOpen: false,
          authError: null,
          ws: null,
        });
      },

      selectChat: async (chatId) => {
        const { token, currentUser, messagesByChatId } = get();
        set((state) => ({
          selectedChatId: chatId,
          chats: state.chats.map((chat) => (chat.id === chatId ? { ...chat, unreadCount: 0 } : chat)),
        }));

        if (!token || !currentUser || messagesByChatId[chatId]) return;
        const messages = await backend.getMessages(token, chatId);
        set((state) => ({
          messagesByChatId: {
            ...state.messagesByChatId,
            [chatId]: messages.reverse().map((message) => messageToUi(message, currentUser.id)),
          },
        }));
      },

      setSearchQuery: (value) => set({ searchQuery: value }),
      setComposerValue: (value) => set({ composerValue: value }),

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
        const { composerValue, selectedChatId, token, currentUser, language } = get();
        const text = composerValue.trim();
        if (!text || !selectedChatId || !token || !currentUser) return;

        set({ isSending: true, composerValue: "", chatError: null });
        try {
          const nextMessage = await backend.sendMessage(token, selectedChatId, text);
          set((state) => ({
            isSending: false,
            messagesByChatId: {
              ...state.messagesByChatId,
              [selectedChatId]: [
                ...(state.messagesByChatId[selectedChatId] ?? []),
                messageToUi(nextMessage, currentUser.id),
              ],
            },
          }));
        } catch (error) {
          set({
            isSending: false,
            composerValue: text,
            chatError:
              error instanceof Error
                ? translateError(language, error.message)
                : translate(language, "errors.requestFailed"),
          });
        }
      },

      startCall: async () => {
        const { selectedChatId, token, language } = get();
        if (!selectedChatId || !token) return;

        set({ chatError: null });
        try {
          const session = await backend.createLiveKitToken(token, selectedChatId);
          set({
            chatError: `${translate(language, "profile.accountTitle")}: ${session.room_name}`,
          });
          window.open(session.url, "_blank", "noopener,noreferrer");
        } catch (error) {
          set({
            chatError:
              error instanceof Error
                ? translateError(language, error.message)
                : translate(language, "errors.requestFailed"),
          });
        }
      },

      toggleTheme: () =>
        set((state) => ({
          theme: state.theme === "light" ? "dark" : "light",
        })),

      toggleProfile: () =>
        set((state) => ({
          isProfileOpen: !state.isProfileOpen,
        })),

      closeProfile: () => set({ isProfileOpen: false }),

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
              avatarPreviewUrl: previewUrl,
            },
            isProfileSaving: false,
          });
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

        const socket = backend.connectWebSocket(token);
        socket.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data) as BackendWsEvent;
            get().applyRealtimeEvent(payload);
          } catch {
            return;
          }
        };
        socket.onclose = () => set({ ws: null });
        set({ ws: socket });
      },

      applyRealtimeEvent: (event) => {
        const { currentUser, selectedChatId } = get();
        if (!currentUser) return;

        if ((event.kind === "chat.created" || event.kind === "chat.updated") && event.room) {
          set((state) => {
            const existing = state.chats.find((chat) => chat.id === event.room?.id);
            const mapped = roomToChat(event.room!, state.chats.length);
            return {
              chats: existing
                ? state.chats.map((chat) => (chat.id === mapped.id ? mapped : chat))
                : [mapped, ...state.chats],
            };
          });
        }

        if (event.kind === "message.created" && event.message) {
          const mapped = messageToUi(event.message, currentUser.id);
          set((state) => ({
            chats: state.chats.map((chat) =>
              chat.id === mapped.chatId
                ? {
                    ...chat,
                    subtitle: mapped.text,
                    unreadCount:
                      mapped.author === "contact" && selectedChatId !== mapped.chatId
                        ? chat.unreadCount + 1
                        : chat.unreadCount,
                  }
                : chat,
            ),
            messagesByChatId: {
              ...state.messagesByChatId,
              [mapped.chatId]: [...(state.messagesByChatId[mapped.chatId] ?? []), mapped],
            },
          }));
        }
      },
    }),
    {
      name: "cotton-desktop-store",
      partialize: (state) => ({
        token: state.token,
        currentUser: state.currentUser,
        selectedChatId: state.selectedChatId,
        theme: state.theme,
        language: state.language,
      }),
    },
  ),
);
