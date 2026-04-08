import { motion } from "framer-motion";
import { useEffect } from "react";
import { AuthScreen } from "./components/AuthScreen";
import { ChatWorkspace } from "./components/ChatWorkspace";
import { ProfilePanel } from "./components/ProfilePanel";
import { Sidebar } from "./components/Sidebar";
import { TitleBar } from "./components/TitleBar";
import { useChatStore } from "./store/useChatStore";

export default function App() {
  const {
    authError,
    chats,
    composerValue,
    currentUser,
    closeProfile,
    initialize,
    isAuthLoading,
    isProfileOpen,
    isProfileSaving,
    isReady,
    isSending,
    chatError,
    language,
    login,
    logout,
    messagesByChatId,
    register,
    searchQuery,
    selectedChatId,
    selectChat,
    sendMessage,
    setComposerValue,
    setLanguage,
    setSearchQuery,
    theme,
    toggleTheme,
    toggleProfile,
    startCall,
    updateProfile,
    uploadAvatar,
  } = useChatStore();

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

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

  const selectedChat = chats.find((chat) => chat.id === selectedChatId) ?? chats[0];
  const selectedMessages = selectedChat ? messagesByChatId[selectedChat.id] ?? [] : [];

  if (!isReady || !selectedChat) {
    return <main className="min-h-screen bg-[var(--app-bg)]" />;
  }

  return (
    <main className="min-h-screen bg-[var(--app-bg)] text-[var(--text-base)]">
      <motion.section
        initial={{ opacity: 0, scale: 0.992 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        className="flex min-h-screen flex-col overflow-hidden bg-[var(--window-bg)]"
      >
        <TitleBar
          theme={theme}
          onToggleTheme={toggleTheme}
          language={language}
          onChangeLanguage={setLanguage}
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
          />
          <ChatWorkspace
            chat={selectedChat}
            messages={selectedMessages}
            composerValue={composerValue}
            onComposerChange={setComposerValue}
            onSend={() => void sendMessage()}
            onStartCall={() => void startCall()}
            isSending={isSending}
            chatError={chatError}
          />
          <ProfilePanel
            isOpen={isProfileOpen}
            currentUser={currentUser}
            theme={theme}
            isSaving={isProfileSaving}
            error={authError}
            onClose={closeProfile}
            onLogout={logout}
            onToggleTheme={toggleTheme}
            onSaveProfile={(payload) => void updateProfile(payload)}
            onUploadAvatar={(file) => void uploadAvatar(file)}
          />
        </div>
      </motion.section>
    </main>
  );
}
