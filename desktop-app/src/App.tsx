import { motion } from "framer-motion";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import type { UserProfileAttachmentItem, UserProfileMediaResponse } from "@cotton/chat-core/types";
import { AuthScreen } from "./components/AuthScreen";
import { ChatWorkspace } from "./components/ChatWorkspace";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { NotificationCenter } from "./components/NotificationCenter";
import { Sidebar } from "./components/Sidebar";
import { TitleBar } from "./components/TitleBar";
import { Logo } from "./components/Logo";
import { LiquidGlassFilter } from "./components/LiquidGlassFilter";
import { useLiveKitVoice } from "./hooks/useLiveKitVoice";
import { backend } from "./services/backend";
import { tauriBackend } from "./services/tauriBackend";
import { useChatStore } from "./store/useChatStore";
import type { AppNotification } from "./store/types";

// Lazy load heavy components
const ProfilePanel = lazy(() => import("./components/ProfilePanel").then(m => ({ default: m.ProfilePanel })));
const SettingsScreen = lazy(() => import("./components/SettingsScreen").then(m => ({ default: m.SettingsScreen })));
const RoomCreateModal = lazy(() => import("./components/RoomCreateModal").then(m => ({ default: m.RoomCreateModal })));
const RoomEditModal = lazy(() => import("./components/RoomEditModal").then(m => ({ default: m.RoomEditModal })));
const UserProfileScreen = lazy(() => import("./components/UserProfileScreen").then(m => ({ default: m.UserProfileScreen })));

const appWindow = getCurrentWindow();
const EMPTY_MESSAGES: never[] = [];

export default function App() {
  const [isCreateRoomOpen, setCreateRoomOpen] = useState(false);
  const [isEditRoomOpen, setEditRoomOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    tone?: "danger" | "neutral";
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [isConfirmSubmitting, setConfirmSubmitting] = useState(false);
  const [editMessageState, setEditMessageState] = useState<{ messageId: string; currentText: string } | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | "unsupported">(
    typeof Notification === "undefined" ? "unsupported" : Notification.permission,
  );
  const [selectedProfileMedia, setSelectedProfileMedia] = useState<UserProfileMediaResponse>({ media: [], audio: [] });
  const [isProfileMediaLoading, setProfileMediaLoading] = useState(false);
  const {
    authError,
    chats,
    composerValue,
    composerAttachments,
    composerUploadProgress,
    composerDraftsByChatId,
    replyToMessage,
    currentUser,
    selectedProfile,
    profileMode,
    token,
    sessions,
    currentSessionId,
    isSessionsLoading,
    typingByChatId,
    voicePresenceByRoomId,
    closeProfile,
    openSettings,
    closeSettings,
    initialize,
    isAuthLoading,
    isProfileOpen,
    isProfileSaving,
    isReady,
    isSending,
    chatError,
    voiceRoomId,
    voicePendingRoomId,
    notifications,
    notificationCenterOpen,
    isVoiceMuted,
    isVoiceDeafened,
    isVideoEnabled,
    isScreenShareEnabled,
    isCallOverlayHidden,
    activeCall,
    networkStatus,
    language,
    login,
    logout,
    loadSessions,
    revokeSession,
    revokeOtherSessions,
    messagesByChatId,
    presenceByUserId,
    roomsById,
    register,
    searchQuery,
    selectedChatId,
    selectChat,
    sendMessage,
    updateMessage,
    deleteMessage,
    toggleMessageReaction,
    createDirectChat,
    createGroupChat,
    createServer,
    setComposerAttachments,
    setReplyToMessage,
    startCall,
    acceptIncomingCall,
    declineIncomingCall,
    setComposerValue,
    setLanguage,
    setSearchQuery,
    setTyping,
    theme,
    toggleTheme,
    openUserProfile,
    openUserProfileByUsername,
    isSettingsOpen,
    leaveVoice,
    toggleVoiceMute,
    toggleVoiceDeafen,
    toggleVideoEnabled,
    toggleScreenShareEnabled,
    hideCallOverlay,
    showCallOverlay,
    updateChatRoom,
    updateProfile,
    uploadAvatar,
    addChatMembers,
    deleteChatRoom,
    setChatPinned,
    connectRealtime,
    openNotificationCenter,
    closeNotificationCenter,
    clearNotifications,
    markAllMentionsRead,
    dismissNotification,
    handleNotificationAction,
  } = useChatStore();

  // Set composer value when editing
  useEffect(() => {
    if (editMessageState) {
      setComposerValue(editMessageState.currentText);
    }
  }, [editMessageState, setComposerValue]);

  useEffect(() => {
    console.log("[Initialize] Starting, token:", !!token, "currentUser:", !!currentUser);
    void initialize();
  }, [initialize]);

  const selectedChat = chats.find((chat) => chat.id === selectedChatId) ?? chats[0];
  const selectedRoom = selectedChat ? roomsById[selectedChat.id] ?? null : null;
  const selectedMessages = useMemo(
    () => (selectedChat ? messagesByChatId[selectedChat.id] ?? EMPTY_MESSAGES : EMPTY_MESSAGES),
    [messagesByChatId, selectedChat],
  );
  const selectedTypingUserIds = selectedChat?.id
    ? Object.entries(typingByChatId[selectedChat.id] ?? {}).filter(([id]) => id !== currentUser?.id)
    : [];
  const selectedTypingCount = selectedTypingUserIds.length;
  const hasRecordingVoice = selectedTypingUserIds.some(([, activity]) => activity === "recording_voice");
  const selectedPresence = selectedChat ? presenceByUserId[selectedChat.contact.id] : null;
  const lastSeenLabel =
    selectedPresence?.lastSeenAt && selectedPresence.state !== "online"
      ? `last seen ${new Date(selectedPresence.lastSeenAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
      : "offline";
  const headerStatusLabel = selectedChat
    ? selectedTypingCount > 0
      ? hasRecordingVoice
        ? selectedTypingCount === 1
          ? "recording voice..."
          : `${selectedTypingCount} recording voice...`
        : selectedTypingCount === 1
          ? "typing..."
          : `${selectedTypingCount} typing...`
      : selectedPresence?.state === "online"
        ? "online"
        : lastSeenLabel
    : "no active chat";

  useEffect(() => {
    if (!token || !selectedChat || messagesByChatId[selectedChat.id]) return;
    void selectChat(selectedChat.id);
  }, [messagesByChatId, selectChat, selectedChat, token]);

  useEffect(() => {
    if (!isReady || !currentUser || selectedChatId || chats.length === 0) return;
    void selectChat(chats[0].id);
  }, [chats, currentUser, isReady, selectChat, selectedChatId]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    void appWindow.setDecorations(false).catch(() => undefined);
  }, []);

  const liveKitVoice = useLiveKitVoice({
    token,
    roomId: voiceRoomId,
    enabled: Boolean(voiceRoomId),
    muted: isVoiceMuted,
    deafened: isVoiceDeafened,
    videoEnabled: isVideoEnabled,
    screenShareEnabled: isScreenShareEnabled,
  });
  const [backendStatus, setBackendStatus] = useState<"checking" | "ready" | "degraded">("checking");
  const isCallOverlayOpen = Boolean(activeCall || voiceRoomId || voicePendingRoomId);
  const callParticipantNames = useMemo(() => {
    const roomId = activeCall?.roomId ?? voiceRoomId;
    if (!roomId) return [];

    const room = roomsById[roomId];
    const participantIds = liveKitVoice.participantIds.length > 0
      ? liveKitVoice.participantIds
      : room?.participants.map((participant) => participant.id) ?? [];

    return participantIds.map((participantId) => {
      if (participantId === currentUser?.id) {
        return currentUser.displayName || currentUser.username;
      }
      const participant = room?.participants.find((entry) => entry.id === participantId);
      return participant?.display_name || participant?.username || participantId.slice(0, 8);
    });
  }, [activeCall?.roomId, currentUser, liveKitVoice.participantIds, roomsById, voiceRoomId]);

  const titleConnectionLabel =
    !navigator.onLine || networkStatus === "offline"
      ? "Ожидание сети"
      : networkStatus === "auth_expired"
        ? "Сессия истекла"
        : networkStatus === "backend_unreachable"
          ? "Бэкенд недоступен"
          : networkStatus === "ws_closed"
            ? "Realtime отключён"
      : backendStatus === "checking" || networkStatus === "connecting"
        ? "Подключение"
        : null;

  useEffect(() => {
    let active = true;

    const check = async () => {
      try {
        await backend.checkReady();
        if (active) setBackendStatus("ready");
      } catch {
        try {
          await backend.checkHealth();
          if (active) setBackendStatus("ready");
        } catch {
          if (active) setBackendStatus("degraded");
        }
      }
    };

    void check();
    const interval = window.setInterval(() => void check(), 15000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (typeof Notification === "undefined") return;
    if (Notification.permission === "default") {
      void Notification.requestPermission().then((permission) => {
        setNotificationPermission(permission);
      });
      return;
    }
    setNotificationPermission(Notification.permission);
  }, []);

  useEffect(() => {
    if (!currentUser || notificationPermission !== "granted") return;

    const latestContactEntry = Object.entries(messagesByChatId)
      .flatMap(([chatId, messages]) =>
        messages
          .filter((message) => message.author === "contact")
          .map((message) => ({ chatId, message })),
      )
      .at(-1);

    if (!latestContactEntry) return;

    const windowWithMarker = window as typeof window & { __cottonLastDesktopNotification?: string };
    const notificationKey = `${latestContactEntry.chatId}:${latestContactEntry.message.id}`;
    if (windowWithMarker.__cottonLastDesktopNotification === notificationKey) return;
    windowWithMarker.__cottonLastDesktopNotification = notificationKey;

    if (selectedChatId === latestContactEntry.chatId && document.hasFocus()) return;

    const chat = chats.find((entry) => entry.id === latestContactEntry.chatId);
    const body =
      latestContactEntry.message.text ||
      latestContactEntry.message.fileName ||
      "New attachment";
    const notification = new Notification(chat?.title || latestContactEntry.message.senderName, {
      body,
      tag: notificationKey,
    });
    notification.onclick = () => {
      window.focus();
      void selectChat(latestContactEntry.chatId);
      notification.close();
    };
  }, [chats, currentUser, messagesByChatId, notificationPermission, selectedChatId, selectChat]);

  useEffect(() => {
    if (!activeCall || !voiceRoomId) return;
    if (!liveKitVoice.connected) return;

    if (activeCall.state !== "active" || activeCall.direction !== "active") {
      useChatStore.setState((state) =>
        state.activeCall?.roomId === voiceRoomId
          ? {
              activeCall: {
                ...state.activeCall,
                direction: "active",
                state: "active",
              },
            }
          : state,
      );
    }
  }, [activeCall, liveKitVoice.connected, voiceRoomId]);

  useEffect(() => {
    if (!activeCall || activeCall.state !== "ringing") return;

    const timeoutMs = 30000;
    const timeoutId = window.setTimeout(() => {
      useChatStore.setState((state) =>
        state.activeCall?.roomId === activeCall.roomId && state.activeCall.state === "ringing"
          ? {
              voicePendingRoomId: null,
              voiceRoomId: null,
              activeCall: null,
              voiceError: activeCall.direction === "incoming" ? `Missed call from ${activeCall.title}.` : `${activeCall.title} did not answer.`,
              chats: state.chats.map((chat) =>
                chat.id === activeCall.roomId ? { ...chat, subtitle: "Missed call" } : chat,
              ),
              messagesByChatId: {
                ...state.messagesByChatId,
                [activeCall.roomId]: [
                  ...(state.messagesByChatId[activeCall.roomId] ?? []),
                  {
                    id: `system-${activeCall.roomId}-${crypto.randomUUID()}`,
                    chatId: activeCall.roomId,
                    author: "contact",
                    senderName: "System",
                    text: activeCall.direction === "incoming" ? "Missed incoming call" : "No answer",
                    kind: "text",
                    mediaUrl: null,
                    fileName: null,
                    mimeType: null,
                    sizeBytes: null,
                    sentAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
                    status: "read",
                    isEdited: false,
                    isDeleted: false,
                    replyTo: null,
                  },
                ],
              },
              notifications: [
                {
                  id: crypto.randomUUID(),
                  kind: "call",
                  title: activeCall.direction === "incoming" ? `Missed call from ${activeCall.title}` : `${activeCall.title} did not answer`,
                  body: activeCall.direction === "incoming"
                    ? "You missed an incoming call. Open the call panel to call back."
                    : "The other side did not answer before the call timed out.",
                  chatId: activeCall.roomId,
                  unread: true,
                  createdAt: new Date().toISOString(),
                  actions: [
                    { id: "open", label: "Open" },
                    { id: "dismiss", label: "Dismiss" },
                  ],
                } satisfies AppNotification,
                ...state.notifications,
              ].slice(0, 32),
            }
          : state,
      );
    }, timeoutMs);

    return () => window.clearTimeout(timeoutId);
  }, [activeCall]);

  useEffect(() => {
    if (!activeCall || activeCall.state !== "ringing") return;

    const AudioContextCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;

    const context = new AudioContextCtor();
    let disposed = false;
    let stopTimeout: number | undefined;

    const playBeep = (frequency: number, durationMs: number, gainValue: number) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.value = gainValue;
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + durationMs / 1000);
    };

    const schedule = () => {
      if (disposed) return;
      if (activeCall.direction === "incoming") {
        playBeep(880, 180, 0.035);
        stopTimeout = window.setTimeout(() => {
          if (!disposed) playBeep(988, 220, 0.03);
        }, 220);
      } else {
        playBeep(660, 260, 0.03);
      }
    };

    schedule();
    const intervalId = window.setInterval(schedule, activeCall.direction === "incoming" ? 2600 : 1800);

    return () => {
      disposed = true;
      window.clearInterval(intervalId);
      if (stopTimeout) window.clearTimeout(stopTimeout);
      void context.close().catch(() => undefined);
    };
  }, [activeCall]);

  useEffect(() => {
    if (!token || !isProfileOpen || profileMode !== "user" || !selectedProfile?.id) {
      setSelectedProfileMedia({ media: [], audio: [] });
      setProfileMediaLoading(false);
      return;
    }

    let cancelled = false;
    setProfileMediaLoading(true);

    void tauriBackend.getUserProfileMedia(token, selectedProfile.id)
      .then((payload) => {
        if (cancelled) return;
        setSelectedProfileMedia({
          media: payload.media.map((item: UserProfileAttachmentItem) => ({ ...item, url: backend.resolveMediaUrl(item.url) ?? item.url })),
          audio: payload.audio.map((item: UserProfileAttachmentItem) => ({ ...item, url: backend.resolveMediaUrl(item.url) ?? item.url })),
        });
      })
      .catch(() => {
        if (cancelled) return;
        setSelectedProfileMedia({ media: [], audio: [] });
      })
      .finally(() => {
        if (!cancelled) setProfileMediaLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isProfileOpen, profileMode, selectedProfile?.id, token]);

  if (!currentUser) {
    return (
      <motion.main
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3 }}
        className="flex h-screen flex-col overflow-hidden bg-[var(--app-bg)] text-[var(--text-base)]"
      >
        <TitleBar
          theme={theme}
          onToggleTheme={toggleTheme}
          connectionLabel={null}
        />
        <NotificationCenter
          isOpen={notificationCenterOpen}
          notifications={notifications}
          onClose={closeNotificationCenter}
          onClear={clearNotifications}
          onMarkAllMentionsRead={markAllMentionsRead}
          onAction={handleNotificationAction}
          onDismiss={dismissNotification}
        />
        <div className="flex-1 overflow-auto">
          <AuthScreen
            onLogin={(form) => void login(form)}
            onRegister={(form) => void register(form)}
            isBusy={isAuthLoading}
            error={authError}
          />
        </div>
      </motion.main>
    );
  }

  const shouldShowSplash = !isReady && chats.length === 0 && !currentUser;

  const openConfirm = (options: NonNullable<typeof confirmState>) => setConfirmState(options);

  return (
    <main className="h-screen overflow-hidden bg-[var(--app-bg)] text-[var(--text-base)]">
      {/* SVG displacement filter for liquid glass effect */}
      <LiquidGlassFilter />
      {shouldShowSplash ? (
        <motion.div
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="flex h-screen items-center justify-center bg-[var(--app-bg)]"
        >
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center gap-4"
          >
            <Logo size={64} />
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: 120 }}
              transition={{ delay: 0.3, duration: 0.8, ease: "easeInOut" }}
              className="h-1 rounded-full bg-gradient-to-r from-[#8fb0ff] to-[#ab47bc]"
            />
          </motion.div>
        </motion.div>
      ) : null}
      {isReady ? (
        <motion.section
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="app-shell flex h-screen flex-col overflow-hidden bg-[var(--window-bg)]"
        >
          <TitleBar
            theme={theme}
            onToggleTheme={toggleTheme}
            connectionLabel={titleConnectionLabel}
            onNotificationsOpen={openNotificationCenter}
            notificationCount={notifications.length}
          />
          <NotificationCenter
            isOpen={notificationCenterOpen}
            notifications={notifications}
            onClose={closeNotificationCenter}
            onClear={clearNotifications}
            onMarkAllMentionsRead={markAllMentionsRead}
            onAction={handleNotificationAction}
            onDismiss={dismissNotification}
          />
          <div className="relative grid min-h-0 flex-1 grid-cols-[338px_1fr]">
            <Sidebar
              chats={chats}
              selectedChatId={selectedChat?.id ?? null}
              searchQuery={searchQuery}
              composerDraftsByChatId={composerDraftsByChatId}
              currentUser={currentUser}
              onSearchChange={setSearchQuery}
              onSelectChat={selectChat}
              onOpenProfile={openSettings}
              onOpenChatProfile={(userId) => void openUserProfile(userId)}
              onOpenNewRoom={() => setCreateRoomOpen(true)}
              onTogglePinned={(chatId, pinned) => void setChatPinned(chatId, pinned)}
              onDeleteChat={(chatId) => {
                openConfirm({
                  title: "Delete chat",
                  description: "This chat will be removed from your list. This action cannot be undone.",
                  confirmLabel: "Delete chat",
                  tone: "danger",
                  onConfirm: async () => {
                    await deleteChatRoom(chatId);
                  },
                });
              }}
              voicePresenceByRoomId={voicePresenceByRoomId}
            />
            <ChatWorkspace
              chat={selectedChat ?? null}
              token={token}
              currentUserId={currentUser.id}
              headerStatusLabel={headerStatusLabel}
              messages={selectedMessages}
              composerValue={composerValue}
              composerAttachments={composerAttachments}
              composerUploadProgress={composerUploadProgress}
              replyToMessage={replyToMessage}
              editingMessage={editMessageState ? { id: editMessageState.messageId, text: editMessageState.currentText } : null}
              onComposerChange={setComposerValue}
              onComposerAttachmentsChange={setComposerAttachments}
              onClearReply={() => setReplyToMessage(null)}
              onClearEdit={() => {
                setEditMessageState(null);
                setComposerValue("");
              }}
              onSend={() => {
                if (editMessageState) {
                  void updateMessage(editMessageState.messageId, composerValue).then(() => {
                    setEditMessageState(null);
                    setComposerValue("");
                  });
                } else {
                  void sendMessage();
                }
              }}
              onReplyToMessage={(messageId, text, senderName) => setReplyToMessage({ id: messageId, text, senderName })}
              onEditMessage={(messageId, currentText) => {
                setEditMessageState({ messageId, currentText });
                setReplyToMessage(null); // Clear reply when editing
              }}
              onReactToMessage={(messageId, emoji) => {
                void toggleMessageReaction(messageId, emoji);
              }}
              onDeleteMessage={(messageId) => {
                openConfirm({
                  title: "Delete message",
                  description: "This message will be deleted for everyone in the chat.",
                  confirmLabel: "Delete message",
                  tone: "danger",
                  onConfirm: async () => {
                    await deleteMessage(messageId);
                  },
                });
              }}
              onTypingChange={(isTyping, activity) => selectedChat?.id && setTyping(selectedChat.id, isTyping, activity)}
              onStartCall={() => void startCall()}
              onLeaveCall={leaveVoice}
              onToggleMute={toggleVoiceMute}
              onToggleVideo={toggleVideoEnabled}
              isSending={isSending}
              chatError={chatError}
              voiceError={liveKitVoice.error}
              voiceConnectionState={liveKitVoice.connectionState}
              voiceDeviceLabel={liveKitVoice.deviceLabel}
              inputDevices={liveKitVoice.inputDevices}
              outputDevices={liveKitVoice.outputDevices}
              selectedInputDeviceId={liveKitVoice.selectedInputDeviceId}
              selectedOutputDeviceId={liveKitVoice.selectedOutputDeviceId}
              onSelectInputDevice={(deviceId) => void liveKitVoice.switchInputDevice(deviceId)}
              onSelectOutputDevice={(deviceId) => void liveKitVoice.switchOutputDevice(deviceId)}
              isInCall={isCallOverlayOpen}
              isMuted={isVoiceMuted}
              isDeafened={isVoiceDeafened}
              networkStatus={networkStatus}
              participantCount={liveKitVoice.participantCount}
              participantNames={callParticipantNames}
              isVoiceConnected={liveKitVoice.connected}
              voiceAudioHostRef={liveKitVoice.audioHostRef}
              onToggleDeafen={toggleVoiceDeafen}
              isVideoEnabled={isVideoEnabled}
              isScreenShareEnabled={isScreenShareEnabled}
              onToggleScreenShare={() => void toggleScreenShareEnabled()}
              canToggleScreenShare={liveKitVoice.screenShareSupported}
              localVideoTrack={liveKitVoice.localVideoTrack}
              localScreenTrack={liveKitVoice.localScreenTrack}
              callMode={activeCall?.direction ?? "active"}
              callTitle={activeCall?.title ?? null}
              onAcceptCall={() => void acceptIncomingCall()}
              onDeclineCall={declineIncomingCall}
              isCallOverlayHidden={isCallOverlayHidden}
              onHideCallOverlay={hideCallOverlay}
              onShowCallOverlay={showCallOverlay}
              onOpenProfile={() => {
                if (!selectedChat) return;
                void openUserProfile(selectedChat.contact.id);
              }}
              onOpenUserProfile={(username) => void openUserProfileByUsername(username)}
              onPinRoom={selectedRoom ? () => void setChatPinned(selectedRoom.id, !(selectedRoom.is_pinned ?? false)) : undefined}
              onDeleteRoom={
                selectedRoom
                  ? () => {
                      openConfirm({
                        title: "Delete chat",
                        description: "This chat will be removed from your list. This action cannot be undone.",
                        confirmLabel: "Delete chat",
                        tone: "danger",
                        onConfirm: async () => {
                          await deleteChatRoom(selectedRoom.id);
                        },
                      });
                    }
                  : undefined
              }
              isPinned={selectedRoom?.is_pinned ?? false}
              onRetryConnection={connectRealtime}
              typingLabel={
                selectedChat?.id
                  ? selectedTypingCount > 0
                    ? hasRecordingVoice
                      ? selectedTypingCount === 1
                        ? "recording voice..."
                        : `${selectedTypingCount} recording voice...`
                      : selectedTypingCount === 1
                        ? "typing..."
                        : `${selectedTypingCount} typing...`
                    : null
                  : null
              }
            />
            <Suspense fallback={null}>
              <SettingsScreen
                isOpen={isSettingsOpen}
                currentUser={currentUser}
                sessions={sessions}
                currentSessionId={currentSessionId}
                theme={theme}
                language={language}
                isSessionsLoading={isSessionsLoading}
                isSaving={isProfileSaving}
                error={authError}
                onClose={closeSettings}
                onLogout={() => void logout()}
                onLoadSessions={() => void loadSessions()}
                onRevokeSession={(sessionId) => void revokeSession(sessionId)}
                onRevokeOtherSessions={() => void revokeOtherSessions()}
                onToggleTheme={toggleTheme}
                onChangeLanguage={setLanguage}
                onSaveProfile={(payload) => void updateProfile(payload)}
                onUploadAvatar={(file) => void uploadAvatar(file)}
              />
            </Suspense>
            {profileMode === "user" ? (
              <Suspense fallback={null}>
                <UserProfileScreen
                  user={selectedProfile!}
                  presence={selectedProfile ? presenceByUserId[selectedProfile.id] ?? null : null}
                  mediaItems={selectedProfileMedia.media}
                  audioItems={selectedProfileMedia.audio}
                  isMediaLoading={isProfileMediaLoading}
                  onClose={closeProfile}
                  onSendMessage={() => {
                    if (selectedProfile) {
                      void createDirectChat(selectedProfile.id);
                      closeProfile();
                    }
                  }}
                  onStartCall={() => {
                    if (!selectedProfile) return;
                    void createDirectChat(selectedProfile.id).then(() => {
                      void startCall();
                      closeProfile();
                    });
                  }}
                />
              </Suspense>
            ) : (
              <Suspense fallback={null}>
                <ProfilePanel
                  isOpen={isProfileOpen}
                  currentUser={currentUser}
                  profileUser={selectedProfile}
                  profileMode={profileMode}
                  theme={theme}
                  language={language}
                  isSaving={isProfileSaving}
                  error={authError}
                  onClose={closeProfile}
                  onLogout={logout}
                  onToggleTheme={toggleTheme}
                  onChangeLanguage={setLanguage}
                  onSaveProfile={(payload) => void updateProfile(payload)}
                  onUploadAvatar={(file) => void uploadAvatar(file)}
                />
              </Suspense>
            )}
            {token ? (
              <Suspense fallback={null}>
                <RoomCreateModal
                  open={isCreateRoomOpen}
                  token={token}
                  currentUserId={currentUser.id}
                  onClose={() => setCreateRoomOpen(false)}
                  onCreateDirect={async (userId) => {
                    await createDirectChat(userId);
                    setCreateRoomOpen(false);
                  }}
                  onCreateGroup={async (payload) => {
                    await createGroupChat(payload);
                    setCreateRoomOpen(false);
                  }}
                  onCreateServer={async (payload) => {
                    await createServer(payload);
                    setCreateRoomOpen(false);
                  }}
                />
              </Suspense>
            ) : null}
            {token && selectedRoom && !selectedRoom.is_direct ? (
              <Suspense fallback={null}>
                <RoomEditModal
                  open={isEditRoomOpen}
                  token={token}
                  room={selectedRoom}
                  onClose={() => setEditRoomOpen(false)}
                  onSave={async (payload) => {
                    await updateChatRoom(selectedRoom.id, payload);
                    setEditRoomOpen(false);
                  }}
                  onAddMembers={async (memberIds) => {
                    await addChatMembers(selectedRoom.id, memberIds);
                    setEditRoomOpen(false);
                  }}
                />
              </Suspense>
            ) : null}
            <ConfirmDialog
              open={Boolean(confirmState)}
              title={confirmState?.title ?? ""}
              description={confirmState?.description ?? ""}
              confirmLabel={confirmState?.confirmLabel ?? "Confirm"}
              tone={confirmState?.tone ?? "danger"}
              isSubmitting={isConfirmSubmitting}
              onClose={() => {
                if (isConfirmSubmitting) return;
                setConfirmState(null);
              }}
              onConfirm={() => {
                if (!confirmState) return;
                setConfirmSubmitting(true);
                void Promise.resolve(confirmState.onConfirm())
                  .then(() => {
                    setConfirmState(null);
                  })
                  .finally(() => {
                    setConfirmSubmitting(false);
                  });
              }}
            />
          </div>
        </motion.section>
      ) : null}
    </main>
  );
}
