import { motion } from "framer-motion";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useState } from "react";
import { AuthScreen } from "./components/AuthScreen";
import { ChatWorkspace } from "./components/ChatWorkspace";
import { ProfilePanel } from "./components/ProfilePanel";
import { SettingsScreen } from "./components/SettingsScreen";
import { RoomCreateModal } from "./components/RoomCreateModal";
import { RoomEditModal } from "./components/RoomEditModal";
import { Sidebar } from "./components/Sidebar";
import { TitleBar } from "./components/TitleBar";
import { Logo } from "./components/Logo";
import { useLiveKitVoice } from "./hooks/useLiveKitVoice";
import { backend } from "./services/backend";
import { useChatStore } from "./store/useChatStore";

const appWindow = getCurrentWindow();

export default function App() {
  const [isCreateRoomOpen, setCreateRoomOpen] = useState(false);
  const [isEditRoomOpen, setEditRoomOpen] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | "unsupported">(
    typeof Notification === "undefined" ? "unsupported" : Notification.permission,
  );
  const {
    authError,
    chats,
    composerValue,
    composerAttachments,
    composerUploadProgress,
    replyToMessage,
    currentUser,
    selectedProfile,
    profileMode,
    token,
    typingByChatId,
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
    isVoiceMuted,
    isVoiceDeafened,
    networkStatus,
    language,
    login,
    logout,
    messagesByChatId,
    roomsById,
    register,
    searchQuery,
    selectedChatId,
    selectChat,
    sendMessage,
    updateMessage,
    deleteMessage,
    createDirectChat,
    createGroupChat,
    setComposerAttachments,
    setReplyToMessage,
    startCall,
    setComposerValue,
    setLanguage,
    setSearchQuery,
    setTyping,
    theme,
    toggleTheme,
    isFramelessWindow,
    setFramelessWindow,
    openUserProfile,
    openUserProfileByUsername,
    isSettingsOpen,
    leaveVoice,
    toggleVoiceMute,
    toggleVoiceDeafen,
    updateChatRoom,
    updateProfile,
    uploadAvatar,
    addChatMembers,
    deleteChatRoom,
    setChatPinned,
    connectRealtime,
  } = useChatStore();

  useEffect(() => {
    void initialize();
  }, [initialize]);

  const selectedChat = chats.find((chat) => chat.id === selectedChatId) ?? chats[0];
  const selectedRoom = selectedChat ? roomsById[selectedChat.id] ?? null : null;
  const selectedMessages = selectedChat ? messagesByChatId[selectedChat.id] ?? [] : [];

  useEffect(() => {
    if (!token || !selectedChat || messagesByChatId[selectedChat.id]) return;
    void selectChat(selectedChat.id);
  }, [messagesByChatId, selectChat, selectedChat, token]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    void appWindow.setDecorations(!isFramelessWindow).catch(() => undefined);
  }, [isFramelessWindow]);

  const liveKitVoice = useLiveKitVoice({
    token,
    roomId: voiceRoomId,
    enabled: Boolean(voiceRoomId),
    muted: isVoiceMuted,
    deafened: isVoiceDeafened,
  });
  const [backendStatus, setBackendStatus] = useState<"checking" | "ready" | "degraded">("checking");

  const titleConnectionLabel =
    !navigator.onLine || networkStatus === "offline"
      ? "Ожидание сети"
      : backendStatus === "checking" || networkStatus === "connecting"
        ? "Подключение"
        : networkStatus === "reconnecting" || networkStatus === "degraded"
          ? "Обновление"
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

  return (
    <main className="h-screen overflow-hidden bg-[var(--app-bg)] text-[var(--text-base)]">
      {!isReady || !selectedChat ? (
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
      {isReady && selectedChat ? (
        <motion.section
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="flex h-screen flex-col overflow-hidden bg-[var(--window-bg)]"
        >
          <TitleBar
            theme={theme}
            onToggleTheme={toggleTheme}
            connectionLabel={titleConnectionLabel}
          />
          <div className="relative grid min-h-0 flex-1 grid-cols-[338px_1fr]">
            <Sidebar
              chats={chats}
              selectedChatId={selectedChat.id}
              searchQuery={searchQuery}
              currentUser={currentUser}
              onSearchChange={setSearchQuery}
              onSelectChat={selectChat}
              onOpenProfile={openSettings}
              onOpenChatProfile={(userId) => void openUserProfile(userId)}
              onOpenNewRoom={() => setCreateRoomOpen(true)}
              onTogglePinned={(chatId, pinned) => void setChatPinned(chatId, pinned)}
              onDeleteChat={(chatId) => {
                if (!window.confirm("Delete this chat?")) return;
                void deleteChatRoom(chatId);
              }}
            />
            <ChatWorkspace
              chat={selectedChat}
              messages={selectedMessages}
              composerValue={composerValue}
              composerAttachments={composerAttachments}
              composerUploadProgress={composerUploadProgress}
              replyToMessage={replyToMessage}
              onComposerChange={setComposerValue}
              onComposerAttachmentsChange={setComposerAttachments}
              onClearReply={() => setReplyToMessage(null)}
              onSend={() => void sendMessage()}
              onReplyToMessage={(messageId, text, senderName) => setReplyToMessage({ id: messageId, text, senderName })}
              onEditMessage={(messageId, currentText) => {
                const nextContent = window.prompt("Edit message", currentText);
                if (nextContent === null) return;
                if (!nextContent.trim() || nextContent.trim() === currentText.trim()) return;
                void updateMessage(messageId, nextContent);
              }}
              onDeleteMessage={(messageId) => {
                if (!window.confirm("Delete this message for everyone?")) return;
                void deleteMessage(messageId);
              }}
              onTypingChange={(isTyping) => selectedChat?.id && setTyping(selectedChat.id, isTyping)}
              onStartCall={() => void startCall()}
              onLeaveCall={leaveVoice}
              onToggleMute={toggleVoiceMute}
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
              isInCall={Boolean(voiceRoomId)}
              isMuted={isVoiceMuted}
              isDeafened={isVoiceDeafened}
              networkStatus={networkStatus}
              participantCount={liveKitVoice.participantCount}
              isVoiceConnected={liveKitVoice.connected}
              voiceAudioHostRef={liveKitVoice.audioHostRef}
              onToggleDeafen={toggleVoiceDeafen}
              onOpenProfile={() => void openUserProfile(selectedChat.contact.id)}
              onOpenUserProfile={(username) => void openUserProfileByUsername(username)}
              onEditRoom={!selectedRoom?.is_direct ? () => setEditRoomOpen(true) : undefined}
              onPinRoom={selectedRoom ? () => void setChatPinned(selectedRoom.id, !(selectedRoom.is_pinned ?? false)) : undefined}
              onDeleteRoom={
                selectedRoom
                  ? () => {
                      if (!window.confirm("Delete this chat?")) return;
                      void deleteChatRoom(selectedRoom.id);
                    }
                  : undefined
              }
              isPinned={selectedRoom?.is_pinned ?? false}
              onRetryConnection={connectRealtime}
              typingLabel={
                selectedChat?.id
                  ? (typingByChatId[selectedChat.id] ?? []).filter((id) => id !== currentUser.id).length > 0
                    ? `${(typingByChatId[selectedChat.id] ?? []).filter((id) => id !== currentUser.id).length} typing`
                    : null
                  : null
              }
            />
            <SettingsScreen
              isOpen={isSettingsOpen}
              currentUser={currentUser}
              theme={theme}
              language={language}
              isFramelessWindow={isFramelessWindow}
              isSaving={isProfileSaving}
              error={authError}
              onClose={closeSettings}
              onLogout={logout}
              onToggleTheme={toggleTheme}
              onChangeLanguage={setLanguage}
              onToggleFramelessWindow={setFramelessWindow}
              onSaveProfile={(payload) => void updateProfile(payload)}
              onUploadAvatar={(file) => void uploadAvatar(file)}
            />
            {profileMode === "user" ? (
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
            ) : null}
            {token ? (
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
              />
            ) : null}
            {token && selectedRoom && !selectedRoom.is_direct ? (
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
            ) : null}
          </div>
        </motion.section>
      ) : null}
    </main>
  );
}
