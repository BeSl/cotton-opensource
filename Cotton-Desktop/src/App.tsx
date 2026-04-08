import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { AuthScreen } from "./components/AuthScreen";
import { ChatWorkspace } from "./components/ChatWorkspace";
import { ProfilePanel } from "./components/ProfilePanel";
import { Sidebar } from "./components/Sidebar";
import { TitleBar } from "./components/TitleBar";
import { useLiveKitVoice } from "./hooks/useLiveKitVoice";
import { backend } from "./services/backend";
import { useChatStore } from "./store/useChatStore";

export default function App() {
  const {
    authError,
    chats,
    composerValue,
    composerAttachments,
    currentUser,
    selectedProfile,
    profileMode,
    token,
    typingByChatId,
    closeProfile,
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
    register,
    searchQuery,
    selectedChatId,
    selectChat,
    sendMessage,
    setComposerAttachments,
    startCall,
    setComposerValue,
    setLanguage,
    setSearchQuery,
    setTyping,
    theme,
    toggleTheme,
    toggleProfile,
    openUserProfile,
    leaveVoice,
    toggleVoiceMute,
    toggleVoiceDeafen,
    updateProfile,
    uploadAvatar,
  } = useChatStore();

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const selectedChat = chats.find((chat) => chat.id === selectedChatId) ?? chats[0];
  const selectedMessages = selectedChat ? messagesByChatId[selectedChat.id] ?? [] : [];
  const liveKitVoice = useLiveKitVoice({
    token,
    roomId: voiceRoomId,
    enabled: Boolean(voiceRoomId),
    muted: isVoiceMuted,
    deafened: isVoiceDeafened,
  });
  const [backendStatus, setBackendStatus] = useState<"checking" | "ready" | "degraded">("checking");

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

  if (!currentUser) {
    return (
      <AuthScreen
        onLogin={(form) => void login(form)}
        onRegister={(form) => void register(form)}
        isBusy={isAuthLoading}
        error={authError}
      />
    );
  }

  return (
    <main className="h-screen overflow-hidden bg-[var(--app-bg)] text-[var(--text-base)]">
      {!isReady || !selectedChat ? <div className="h-screen bg-[var(--app-bg)]" /> : null}
      {isReady && selectedChat ? (
        <motion.section
          initial={{ opacity: 0, scale: 0.992 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          className="flex h-screen flex-col overflow-hidden bg-[var(--window-bg)]"
        >
          <TitleBar
            theme={theme}
            onToggleTheme={toggleTheme}
            backendStatus={backendStatus}
          />
          <div className="relative grid min-h-0 flex-1 grid-cols-[338px_1fr]">
            <Sidebar
              chats={chats}
              selectedChatId={selectedChat.id}
              searchQuery={searchQuery}
              currentUser={currentUser}
              onSearchChange={setSearchQuery}
              onSelectChat={selectChat}
              onOpenProfile={toggleProfile}
              onOpenChatProfile={(userId) => void openUserProfile(userId)}
            />
            <ChatWorkspace
              chat={selectedChat}
              messages={selectedMessages}
              composerValue={composerValue}
              composerAttachments={composerAttachments}
              onComposerChange={setComposerValue}
              onComposerAttachmentsChange={setComposerAttachments}
              onSend={() => void sendMessage()}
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
              voiceMode={liveKitVoice.mode}
              isVoiceConnected={liveKitVoice.connected}
              voiceAudioHostRef={liveKitVoice.audioHostRef}
              onToggleDeafen={toggleVoiceDeafen}
              onOpenProfile={() => void openUserProfile(selectedChat.contact.id)}
              typingLabel={
                selectedChat?.id
                  ? (typingByChatId[selectedChat.id] ?? []).filter((id) => id !== currentUser.id).length > 0
                    ? `${(typingByChatId[selectedChat.id] ?? []).filter((id) => id !== currentUser.id).length} typing`
                    : null
                  : null
              }
            />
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
          </div>
        </motion.section>
      ) : null}
    </main>
  );
}
