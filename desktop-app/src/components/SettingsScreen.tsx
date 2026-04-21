import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { 
  ArrowLeft, 
  Camera, 
  Check, 
  Code2,
  Globe, 
  LogOut, 
  Palette, 
  Settings2, 
  Shield, 
  Sparkles, 
  UserRound,
  Bell
} from "lucide-react";
import { useI18n } from "../i18n/useI18n";
import { getJobQueueSnapshot } from "../services/jobQueue";
import { Avatar } from "./Avatar";
import type { BackendUserSessionSummary, CurrentUser, Language, ThemeMode } from "../types/chat";

type Section = "profile" | "appearance" | "account" | "dev";
const APP_VERSION = "v1.0.0";

function ProfileEditor({
  currentUser,
  isSaving,
  error,
  onSaveProfile,
  onUploadAvatar,
}: {
  currentUser: CurrentUser;
  isSaving: boolean;
  error: string | null;
  onSaveProfile: (payload: { displayName: string; bio: string; accentColor: string }) => void;
  onUploadAvatar: (file: File) => void;
}) {
  const { t } = useI18n();
  const [displayName, setDisplayName] = useState(currentUser.displayName ?? "");
  const [bio, setBio] = useState(currentUser.bio ?? "");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isHoveringAvatar, setIsHoveringAvatar] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="mx-auto max-w-2xl space-y-6"
    >
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="group relative overflow-hidden rounded-[32px] border border-[var(--panel-border)] bg-gradient-to-br from-[var(--chat-surface-bg)] to-[var(--window-bg)] p-8 shadow-lg transition-all hover:shadow-xl hover:shadow-[#8fb0ff]/5"
      >
        <div className="absolute inset-0 bg-gradient-to-br from-[#8fb0ff]/5 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
        <div className="relative flex items-center gap-6">
          <motion.div 
            className="relative"
            onHoverStart={() => setIsHoveringAvatar(true)}
            onHoverEnd={() => setIsHoveringAvatar(false)}
            whileHover={{ scale: 1.05 }}
            transition={{ type: "spring", stiffness: 300 }}
          >
            <div className="relative">
              <motion.div
                whileHover={{ scale: 1.05 }}
                transition={{ type: "spring", stiffness: 300 }}
              >
                <Avatar
                  from="#50637d"
                  to="#c7d4ea"
                  size="h-32 w-32"
                  imageUrl={currentUser.avatarPreviewUrl || currentUser.avatarUrl}
                />
              </motion.div>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: isHoveringAvatar ? 1 : 0 }}
                className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 backdrop-blur-sm"
              >
                <Camera size={24} className="text-white" />
              </motion.div>
            </div>
            <motion.button
              onClick={() => fileInputRef.current?.click()}
              whileHover={{ scale: 1.15, rotate: 5 }}
              whileTap={{ scale: 0.9 }}
              className="absolute -bottom-2 -right-2 grid h-12 w-12 place-items-center rounded-full bg-gradient-to-br from-[#8fb0ff] to-[#7698ef] text-white shadow-[0_8px_24px_rgba(143,176,255,0.4)]"
            >
              <Camera size={18} />
            </motion.button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onUploadAvatar(file);
              }}
            />
          </motion.div>
          <div className="min-w-0 flex-1">
            <motion.div 
              initial={{ x: 20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.2 }}
              className="text-[24px] font-bold text-[var(--text-strong)]"
            >
              {currentUser.displayName || currentUser.username}
            </motion.div>
            <motion.div 
              initial={{ x: 20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.25 }}
              className="mt-2 flex items-center gap-2 text-base text-[var(--text-muted)]"
            >
              <span>@{currentUser.username}</span>
            </motion.div>
            <motion.div 
              initial={{ x: 20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="mt-1 text-sm text-[var(--text-soft)]"
            >
              {currentUser.email}
            </motion.div>
          </div>
        </div>
      </motion.div>

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="space-y-6"
      >
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          <label className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text-strong)]">
            <UserRound size={16} />
            {t("profile.displayName")}
          </label>
          <motion.input
            whileFocus={{ scale: 1.01, boxShadow: "0 0 0 3px rgba(143,176,255,0.15)" }}
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="Enter your display name"
            className="h-14 w-full rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-5 text-base text-[var(--text-strong)] outline-none transition-all focus:border-[#8fb0ff]/50"
          />
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
        >
          <label className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text-strong)]">
            <Sparkles size={16} />
            {t("profile.bio")}
          </label>
          <motion.textarea
            whileFocus={{ scale: 1.01, boxShadow: "0 0 0 3px rgba(143,176,255,0.15)" }}
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            placeholder="Tell us about yourself..."
            rows={4}
            className="w-full rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-5 py-4 text-base text-[var(--text-strong)] outline-none transition-all focus:border-[#8fb0ff]/50 resize-none"
          />
          <div className="mt-2 text-right text-sm text-[var(--text-soft)]">
            {bio.length} / 200
          </div>
        </motion.div>
      </motion.div>

      {error && (
        <motion.div 
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          className="rounded-2xl bg-[#e86a76]/10 border border-[#e86a76]/20 px-5 py-4 text-base text-[#e86a76]"
        >
          {error}
        </motion.div>
      )}

      <motion.button
        onClick={() => onSaveProfile({ displayName, bio, accentColor: currentUser.accentColor ?? "#8fb0ff" })}
        disabled={isSaving}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#8fb0ff] to-[#7698ef] text-base font-semibold text-white shadow-[0_8px_24px_rgba(143,176,255,0.3)] transition-all hover:shadow-[0_12px_32px_rgba(143,176,255,0.4)] disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {isSaving ? (
          <>
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
              className="h-5 w-5 rounded-full border-2 border-white/30 border-t-white"
            />
            {t("profile.saving")}
          </>
        ) : (
          <>
            <Check size={18} />
            {t("profile.saveProfile")}
          </>
        )}
      </motion.button>
    </motion.div>
  );
}

function QueueStatCard({ label, queued, active, completed, failed }: { label: string; queued: number; active: number; completed: number; failed: number }) {
  return (
    <div className="rounded-2xl border border-[var(--panel-border)] bg-[var(--window-bg)]/60 p-4">
      <div className="text-sm font-semibold text-[var(--text-strong)]">{label}</div>
      <div className="mt-3 grid grid-cols-2 gap-3 text-sm text-[var(--text-muted)]">
        <div>Queued: {queued}</div>
        <div>Active: {active}</div>
        <div>Done: {completed}</div>
        <div>Failed: {failed}</div>
      </div>
    </div>
  );
}

export function SettingsScreen({
  isOpen,
  currentUser,
  sessions,
  currentSessionId,
  theme: _theme,
  language,
  isSessionsLoading,
  isSaving,
  error,
  onClose,
  onLogout,
  onLoadSessions,
  onRevokeSession,
  onRevokeOtherSessions,
  onToggleTheme: _onToggleTheme,
  onChangeLanguage,
  onSaveProfile,
  onUploadAvatar,
}: {
  isOpen: boolean;
  currentUser: CurrentUser;
  sessions: BackendUserSessionSummary[];
  currentSessionId: string | null;
  theme: ThemeMode;
  _theme?: ThemeMode;
  language: Language;
  isSessionsLoading: boolean;
  isSaving: boolean;
  error: string | null;
  onClose: () => void;
  onLogout: () => void;
  onLoadSessions: () => void;
  onRevokeSession: (sessionId: string) => void;
  onRevokeOtherSessions: () => void;
  onToggleTheme: () => void;
  _onToggleTheme?: () => void;
  onChangeLanguage: (language: Language) => void;
  onSaveProfile: (payload: { displayName: string; bio: string; accentColor: string }) => void;
  onUploadAvatar: (file: File) => void;
}) {
  const [activeSection, setActiveSection] = useState<Section>("profile");
  const [queueSnapshot, setQueueSnapshot] = useState(getJobQueueSnapshot());
  const { t } = useI18n();

  useEffect(() => {
    if (!import.meta.env.DEV) return;

    const update = () => setQueueSnapshot(getJobQueueSnapshot());
    update();
    const timer = window.setInterval(update, 500);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.shiftKey && event.altKey && event.code === "KeyD") {
        setActiveSection("dev");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  if (!isOpen) {
    return null;
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="settings-shell fixed inset-0 z-50 flex flex-col bg-[var(--window-bg)]"
    >
      {/* Header with glass effect */}
      <motion.div 
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="relative flex h-20 items-center justify-between border-b border-[var(--panel-border)] px-8 backdrop-blur-xl"
      >
        <div className="absolute inset-0 bg-gradient-to-b from-[var(--chat-surface-bg)] to-transparent opacity-50" />
        <div className="relative flex items-center gap-4">
          <motion.button
            onClick={onClose}
            whileHover={{ scale: 1.1, rotate: -5 }}
            whileTap={{ scale: 0.9 }}
            className="grid h-10 w-10 place-items-center rounded-full bg-[var(--surface-hover)] text-[var(--text-muted)] transition shadow-lg"
          >
            <ArrowLeft size={20} />
          </motion.button>
          <div>
            <motion.h1 
              initial={{ x: -20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.1 }}
              className="text-2xl font-bold text-[var(--text-strong)]"
            >
              Settings
            </motion.h1>
            <motion.p 
              initial={{ x: -20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.15 }}
              className="text-sm text-[var(--text-muted)]"
            >
              Manage your account and preferences
            </motion.p>
          </div>
        </div>
      </motion.div>

      <div className="flex min-h-0 flex-1">
        {/* Sidebar with enhanced navigation */}
        <motion.div 
          initial={{ x: -30, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ delay: 0.1 }}
          className="relative w-72 border-r border-[var(--panel-border)] p-6"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-[var(--chat-surface-bg)] to-transparent opacity-30" />
          <nav className="relative space-y-3">
            {[
              { id: "profile", label: t("profile.profile"), icon: UserRound, description: "Personal information" },
              { id: "appearance", label: t("profile.theme"), icon: Palette, description: "Theme and language" },
              { id: "account", label: t("profile.account"), icon: Settings2, description: "Account settings" },
              ...(import.meta.env.DEV
                ? [{ id: "dev", label: "Dev tools", icon: Code2, description: "Queue stats and diagnostics" }]
                : []),
            ].map((item, index) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <motion.button
                  key={item.id}
                  onClick={() => setActiveSection(item.id as Section)}
                  initial={{ x: -20, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ delay: 0.15 + index * 0.05 }}
                  whileHover={{ x: 8, scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className={`relative flex w-full items-start gap-4 rounded-2xl p-4 text-left transition-all ${
                    active 
                      ? "bg-gradient-to-br from-[#8fb0ff]/20 to-[#7698ef]/10 shadow-lg shadow-[#8fb0ff]/10" 
                      : "hover:bg-[var(--surface-hover)] hover:shadow-md"
                  }`}
                >
                  {active && (
                    <motion.div
                      layoutId="activeGlow"
                      className="absolute inset-0 rounded-2xl bg-gradient-to-r from-[#8fb0ff]/10 to-[#7698ef]/5"
                      transition={{ type: "spring", stiffness: 300, damping: 30 }}
                    />
                  )}
                  <div className={`relative mt-0.5 grid h-11 w-11 flex-shrink-0 place-items-center rounded-xl ${
                    active 
                      ? "bg-gradient-to-br from-[#8fb0ff] to-[#7698ef] text-white shadow-lg shadow-[#8fb0ff]/30" 
                      : "bg-[var(--search-bg)] text-[var(--text-muted)]"
                  }`}>
                    <Icon size={20} />
                  </div>
                  <div className="relative flex-1">
                    <div className={`font-semibold ${active ? "text-[var(--text-strong)]" : "text-[var(--text-muted)]"}`}>
                      {item.label}
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--text-soft)]">
                      {item.description}
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </nav>
        </motion.div>

        {/* Content */}
        <div className="scrollbar-hidden flex-1 overflow-y-auto p-8">
          {activeSection === "profile" && (
            <ProfileEditor
              key={`${currentUser.id}:${currentUser.displayName ?? ""}:${currentUser.bio ?? ""}:${currentUser.accentColor ?? ""}:${currentUser.avatarUrl ?? ""}`}
              currentUser={currentUser}
              isSaving={isSaving}
              error={error}
              onSaveProfile={onSaveProfile}
              onUploadAvatar={onUploadAvatar}
            />
          )}

          {activeSection === "appearance" && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="mx-auto max-w-2xl space-y-6"
            >
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="group relative overflow-hidden rounded-[32px] border border-[var(--panel-border)] bg-gradient-to-br from-[var(--chat-surface-bg)] to-[var(--window-bg)] p-8 shadow-lg transition-all hover:shadow-xl hover:shadow-[#8fb0ff]/5"
              >
                <div className="absolute inset-0 bg-gradient-to-br from-[#8fb0ff]/5 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
                <div className="relative">
                  <div className="flex items-center gap-4 mb-3">
                    <motion.div 
                      whileHover={{ rotate: 10, scale: 1.1 }}
                      className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-[#8fb0ff] to-[#7698ef] shadow-lg shadow-[#8fb0ff]/30"
                    >
                      <Palette size={24} className="text-white" />
                    </motion.div>
                    <div>
                      <div className="text-xl font-bold text-[var(--text-strong)]">{t("profile.appearanceTitle")}</div>
                      <div className="text-sm text-[var(--text-muted)]">
                        {t("profile.appearanceBody")}
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* Language Card */}
              <motion.div 
                whileHover={{ scale: 1.01 }}
                className="overflow-hidden rounded-[28px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-6 shadow-sm"
              >
                <label className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--text-strong)]">
                  <Globe size={16} />
                  {t("profile.language")}
                </label>
                <div className="grid grid-cols-2 gap-4">
                  {(["en", "ru"] as const).map((lang) => (
                    <motion.button
                      key={lang}
                      type="button"
                      onClick={() => onChangeLanguage(lang)}
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.97 }}
                      className={`relative flex h-14 items-center justify-center gap-2 rounded-2xl border-2 text-base font-semibold transition-all ${
                        language === lang
                          ? "border-[#8fb0ff] bg-gradient-to-br from-[#8fb0ff]/10 to-[#7698ef]/5 text-[#8fb0ff] shadow-[0_4px_16px_rgba(143,176,255,0.15)]"
                          : "border-[var(--panel-border)] text-[var(--text-muted)] hover:border-[var(--text-soft)] hover:text-[var(--text-strong)]"
                      }`}
                    >
                      {language === lang && (
                        <motion.div
                          layoutId="selectedLanguage"
                          className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-[#8fb0ff] to-[#7698ef] shadow-md"
                        >
                          <Check size={14} className="text-white" />
                        </motion.div>
                      )}
                      {t(`language.${lang}`)}
                    </motion.button>
                  ))}
                </div>
              </motion.div>

              </motion.div>
          )}

          {activeSection === "account" && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="mx-auto max-w-2xl space-y-6"
            >
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="group relative overflow-hidden rounded-[32px] border border-[var(--panel-border)] bg-gradient-to-br from-[var(--chat-surface-bg)] to-[var(--window-bg)] p-8 shadow-lg transition-all hover:shadow-xl hover:shadow-[#8fb0ff]/5"
              >
                <div className="absolute inset-0 bg-gradient-to-br from-[#8fb0ff]/5 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
                <div className="relative">
                  <div className="flex items-center gap-4 mb-4">
                    <div>
                      <div className="text-xl font-bold text-[var(--text-strong)]">{t("profile.accountTitle")}</div>
                      <div className="text-sm text-[var(--text-muted)]">
                        {t("profile.signedInAs")} @{currentUser.username}
                      </div>
                    </div>
                  </div>
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="mt-3 rounded-2xl bg-gradient-to-br from-[#8fb0ff]/10 to-[#7698ef]/5 border border-[var(--panel-border)] px-5 py-4 backdrop-blur-sm"
                  >
                    <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-soft)]">Email</div>
                    <div className="mt-1.5 text-base font-medium text-[var(--text-strong)]">{currentUser.email}</div>
                  </motion.div>
                </div>
              </motion.div>

              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                className="group relative overflow-hidden rounded-[28px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] shadow-sm transition-all hover:shadow-lg hover:shadow-[#8fb0ff]/5"
              >
                <div className="absolute inset-0 bg-gradient-to-br from-[#8fb0ff]/3 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
                <div className="relative p-6">
                  <div className="mb-4 flex items-center justify-between">
                    <label className="flex items-center gap-2 text-sm font-semibold text-[var(--text-strong)]">
                      <Shield size={16} />
                      Active Sessions
                    </label>
                    <div className="flex items-center gap-2">
                      <motion.button
                        type="button"
                        onClick={onLoadSessions}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        className="rounded-full border border-[var(--panel-border)] px-4 py-2 text-sm text-[var(--text-strong)] transition hover:bg-[rgba(255,255,255,0.06)]"
                      >
                        Refresh
                      </motion.button>
                      <motion.button
                        type="button"
                        onClick={onRevokeOtherSessions}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        className="rounded-full border border-[rgba(232,106,118,0.22)] px-4 py-2 text-sm text-[#f28a94] transition hover:bg-[rgba(232,106,118,0.08)]"
                      >
                        Log out others
                      </motion.button>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {isSessionsLoading ? (
                      <div className="flex items-center gap-3 text-sm text-[var(--text-muted)]">
                        <motion.div
                          animate={{ rotate: 360 }}
                          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                          className="h-4 w-4 rounded-full border-2 border-[var(--panel-border)] border-t-[#8fb0ff]"
                        />
                        Loading devices…
                      </div>
                    ) : sessions.length === 0 ? (
                      <div className="text-sm text-[var(--text-muted)]">No active sessions.</div>
                    ) : (
                      sessions.map((session, index) => (
                        <motion.div
                          key={session.id}
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: 0.1 + index * 0.05 }}
                          whileHover={{ scale: 1.01 }}
                          className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--panel-border)] bg-[var(--window-bg)]/40 px-4 py-4 transition-all hover:border-[#8fb0ff]/30"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <div className="text-sm font-semibold text-[var(--text-strong)]">{session.device_name}</div>
                              {session.current || session.id === currentSessionId ? (
                                <motion.span
                                  initial={{ scale: 0 }}
                                  animate={{ scale: 1 }}
                                  className="rounded-full bg-[rgba(143,176,255,0.14)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8fb0ff]"
                                >
                                  Current
                                </motion.span>
                              ) : null}
                            </div>
                            <div className="mt-1 text-xs text-[var(--text-muted)]">
                              {[session.platform, session.app_version, session.ip_address].filter(Boolean).join(" · ") || "Unknown device details"}
                            </div>
                            <div className="mt-1 text-xs text-[var(--text-soft)]">
                              Last active {new Date(session.last_used_at).toLocaleString()}
                            </div>
                          </div>
                          <motion.button
                            type="button"
                            onClick={() => onRevokeSession(session.id)}
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                            className="rounded-full border border-[rgba(232,106,118,0.22)] px-4 py-2 text-sm text-[#f28a94] transition hover:bg-[rgba(232,106,118,0.08)]"
                          >
                            Revoke
                          </motion.button>
                        </motion.div>
                      ))
                    )}
                  </div>
                </div>
              </motion.div>

              <motion.div 
                whileHover={{ scale: 1.01 }}
                className="overflow-hidden rounded-[28px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-6 shadow-sm"
              >
                <label className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--text-strong)]">
                  <UserRound size={16} />
                  Profile Status
                </label>
                <div className="flex items-center gap-4 rounded-2xl bg-[var(--window-bg)]/50 p-4">
                  <motion.div 
                    animate={{ scale: [1, 1.1, 1] }}
                    transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                    className={`mt-1 h-5 w-5 rounded-full ${
                      (currentUser.displayName || currentUser.bio) 
                        ? "bg-gradient-to-br from-[#4caf50] to-[#45a049] shadow-[0_0_12px_rgba(76,175,80,0.5)]" 
                        : "bg-gradient-to-br from-[#ff9800] to-[#f57c00] shadow-[0_0_12px_rgba(255,152,0,0.5)]"
                    }`} 
                  />
                  <div className="flex-1">
                    <div className="text-base font-medium text-[var(--text-strong)]">
                      {(currentUser.displayName || currentUser.bio) 
                        ? "Profile is complete" 
                        : "Profile incomplete"}
                    </div>
                    <div className="mt-1 text-sm text-[var(--text-muted)]">
                      {(currentUser.displayName || currentUser.bio) 
                        ? "Your profile is ready for contacts to view" 
                        : "Add a display name and bio to complete your profile"}
                    </div>
                  </div>
                </div>
              </motion.div>

              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25 }}
                className="group relative overflow-hidden rounded-[28px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-6 shadow-sm transition-all hover:shadow-lg hover:shadow-[#8fb0ff]/5"
              >
                <div className="absolute inset-0 bg-gradient-to-br from-[#8fb0ff]/3 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
                <div className="relative">
                  <label className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--text-strong)]">
                    <Bell size={16} />
                    Notifications
                  </label>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between rounded-2xl bg-[var(--window-bg)]/50 p-4">
                      <div>
                        <div className="text-base font-medium text-[var(--text-strong)]">Desktop notifications</div>
                        <div className="text-sm text-[var(--text-muted)]">Get notified about new messages</div>
                      </div>
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        className="relative h-10 w-16 rounded-full bg-gradient-to-r from-[#8fb0ff] to-[#7698ef] shadow-[0_4px_12px_rgba(143,176,255,0.35)]"
                      >
                        <motion.div
                          animate={{ x: 26 }}
                          transition={{ type: "spring", stiffness: 500, damping: 30 }}
                          className="absolute top-1 flex h-8 w-8 items-center justify-center rounded-full bg-white shadow-lg"
                        >
                          <Bell size={14} className="text-[#7698ef]" />
                        </motion.div>
                      </motion.button>
                    </div>
                  </div>
                </div>
              </motion.div>

              <motion.button
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                onClick={onLogout}
                whileHover={{ scale: 1.02, boxShadow: "0 12px 32px rgba(232,106,118,0.4)" }}
                whileTap={{ scale: 0.98 }}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#e86a76] to-[#de5966] text-base font-semibold text-white shadow-[0_8px_24px_rgba(232,106,118,0.3)] transition-all"
              >
                <LogOut size={18} />
                {t("profile.signOut")}
              </motion.button>
            </motion.div>
          )}

          {activeSection === "dev" && import.meta.env.DEV && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="mx-auto max-w-2xl space-y-6"
            >
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="rounded-[32px] border border-[var(--panel-border)] bg-gradient-to-br from-[var(--chat-surface-bg)] to-[var(--window-bg)] p-8 shadow-lg"
              >
                <div className="flex items-center gap-3">
                  <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-[#8fb0ff] to-[#7698ef] text-white shadow-lg shadow-[#8fb0ff]/30">
                    <Code2 size={22} />
                  </div>
                  <div>
                    <div className="text-xl font-bold text-[var(--text-strong)]">Queue diagnostics</div>
                    <div className="text-sm text-[var(--text-muted)]">Hidden dev view for side-effect channels</div>
                  </div>
                </div>
                <div className="mt-6 grid gap-4 md:grid-cols-3">
                  <QueueStatCard label="Writes" {...queueSnapshot.writes} />
                  <QueueStatCard label="Receipts" {...queueSnapshot.receipts} />
                  <QueueStatCard label="Profile" {...queueSnapshot.profile} />
                </div>
                <div className="mt-6 rounded-2xl border border-[var(--panel-border)] bg-[var(--window-bg)]/50 px-5 py-4 text-sm text-[var(--text-muted)]">
                  Shortcut: <span className="font-semibold text-[var(--text-strong)]">Shift + Alt + D</span>
                </div>
              </motion.div>
            </motion.div>
          )}

          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="mx-auto mt-10 max-w-2xl pb-4 text-center"
          >
            <div className="text-xs uppercase tracking-[0.18em] text-[var(--text-soft)]">
              Cotton Desktop {APP_VERSION}
            </div>
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}
