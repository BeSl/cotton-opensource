import { motion } from "framer-motion";
import { 
  ArrowLeft, 
  Camera, 
  Check, 
  Globe, 
  LogOut, 
  MoonStar, 
  Palette, 
  Settings2, 
  Shield, 
  Sparkles, 
  SunMedium, 
  UserRound,
  Bell,
  SquareDashedBottomCode
} from "lucide-react";
import { useRef, useState } from "react";
import { useI18n } from "../i18n/useI18n";
import { Avatar } from "./Avatar";
import type { BackendUserSessionSummary, CurrentUser, Language, ThemeMode } from "../types/chat";

type Section = "profile" | "appearance" | "account";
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
    <div className="mx-auto max-w-2xl space-y-6">
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-[32px] border border-[var(--panel-border)] bg-gradient-to-br from-[var(--chat-surface-bg)] to-[var(--window-bg)] p-8 shadow-lg"
      >
        <div className="absolute inset-0 bg-gradient-to-br from-[#8fb0ff]/5 to-transparent pointer-events-none" />
        <div className="relative flex items-center gap-6">
          <motion.div 
            className="relative"
            onHoverStart={() => setIsHoveringAvatar(true)}
            onHoverEnd={() => setIsHoveringAvatar(false)}
            whileHover={{ scale: 1.05 }}
            transition={{ type: "spring", stiffness: 300 }}
          >
            <div className="relative">
              <Avatar
                from="#50637d"
                to="#c7d4ea"
                size="h-32 w-32"
                imageUrl={currentUser.avatarPreviewUrl || currentUser.avatarUrl}
              />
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
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.95 }}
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
            <div className="text-[24px] font-bold text-[var(--text-strong)]">
              {currentUser.displayName || currentUser.username}
            </div>
            <div className="mt-2 flex items-center gap-2 text-base text-[var(--text-muted)]">
              <span>@{currentUser.username}</span>
            </div>
            <div className="mt-1 text-sm text-[var(--text-soft)]">
              {currentUser.email}
            </div>
          </div>
        </div>
      </motion.div>

      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="space-y-6"
      >
        <div>
          <label className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text-strong)]">
            <UserRound size={16} />
            {t("profile.displayName")}
          </label>
          <motion.input
            whileFocus={{ scale: 1.01 }}
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="Enter your display name"
            className="h-14 w-full rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-5 text-base text-[var(--text-strong)] outline-none transition-all focus:border-[#8fb0ff]/50 focus:shadow-[0_0_0_3px_rgba(143,176,255,0.1)]"
          />
        </div>

        <div>
          <label className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text-strong)]">
            <Sparkles size={16} />
            {t("profile.bio")}
          </label>
          <motion.textarea
            whileFocus={{ scale: 1.01 }}
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            placeholder="Tell us about yourself..."
            rows={4}
            className="w-full rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-5 py-4 text-base text-[var(--text-strong)] outline-none transition-all focus:border-[#8fb0ff]/50 focus:shadow-[0_0_0_3px_rgba(143,176,255,0.1)] resize-none"
          />
          <div className="mt-2 text-right text-sm text-[var(--text-soft)]">
            {bio.length} / 200
          </div>
        </div>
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
    </div>
  );
}

export function SettingsScreen({
  isOpen,
  currentUser,
  sessions,
  currentSessionId,
  theme,
  language,
  isFramelessWindow,
  isSessionsLoading,
  isSaving,
  error,
  onClose,
  onLogout,
  onLoadSessions,
  onRevokeSession,
  onRevokeOtherSessions,
  onToggleTheme,
  onChangeLanguage,
  onToggleFramelessWindow,
  onSaveProfile,
  onUploadAvatar,
}: {
  isOpen: boolean;
  currentUser: CurrentUser;
  sessions: BackendUserSessionSummary[];
  currentSessionId: string | null;
  theme: ThemeMode;
  language: Language;
  isFramelessWindow: boolean;
  isSessionsLoading: boolean;
  isSaving: boolean;
  error: string | null;
  onClose: () => void;
  onLogout: () => void;
  onLoadSessions: () => void;
  onRevokeSession: (sessionId: string) => void;
  onRevokeOtherSessions: () => void;
  onToggleTheme: () => void;
  onChangeLanguage: (language: Language) => void;
  onToggleFramelessWindow: (value: boolean) => void;
  onSaveProfile: (payload: { displayName: string; bio: string; accentColor: string }) => void;
  onUploadAvatar: (file: File) => void;
}) {
  const [activeSection, setActiveSection] = useState<Section>("profile");
  const { t } = useI18n();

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
      {/* Header */}
      <div className="flex h-20 items-center justify-between border-b border-[var(--panel-border)] px-8">
        <div className="flex items-center gap-4">
          <motion.button
            onClick={onClose}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="grid h-10 w-10 place-items-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-hover)]"
          >
            <ArrowLeft size={20} />
          </motion.button>
          <div>
            <h1 className="text-xl font-bold text-[var(--text-strong)]">Settings</h1>
            <p className="text-sm text-[var(--text-muted)]">Manage your account and preferences</p>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Sidebar */}
        <div className="w-72 border-r border-[var(--panel-border)] p-6">
          <nav className="space-y-2">
            {[
              { id: "profile", label: t("profile.profile"), icon: UserRound, description: "Personal information" },
              { id: "appearance", label: t("profile.theme"), icon: Palette, description: "Theme and language" },
              { id: "account", label: t("profile.account"), icon: Settings2, description: "Account settings" },
            ].map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <motion.button
                  key={item.id}
                  onClick={() => setActiveSection(item.id as Section)}
                  whileHover={{ x: 4 }}
                  className={`flex w-full items-start gap-4 rounded-2xl p-4 text-left transition-all ${
                    active 
                      ? "bg-gradient-to-br from-[#8fb0ff]/15 to-[#7698ef]/5 shadow-sm" 
                      : "hover:bg-[var(--surface-hover)]"
                  }`}
                >
                  <div className={`mt-0.5 grid h-10 w-10 flex-shrink-0 place-items-center rounded-xl ${
                    active 
                      ? "bg-gradient-to-br from-[#8fb0ff] to-[#7698ef] text-white shadow-md" 
                      : "bg-[var(--search-bg)] text-[var(--text-muted)]"
                  }`}>
                    <Icon size={18} />
                  </div>
                  <div className="flex-1">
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
        </div>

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
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mx-auto max-w-2xl space-y-6"
            >
              <div className="relative overflow-hidden rounded-[32px] border border-[var(--panel-border)] bg-gradient-to-br from-[var(--chat-surface-bg)] to-[var(--window-bg)] p-8 shadow-lg">
                <div className="absolute inset-0 bg-gradient-to-br from-[#8fb0ff]/5 to-transparent pointer-events-none" />
                <div className="relative">
                  <div className="flex items-center gap-4 mb-3">
                    <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-[#8fb0ff] to-[#7698ef]">
                      <Palette size={24} className="text-white" />
                    </div>
                    <div>
                      <div className="text-xl font-bold text-[var(--text-strong)]">{t("profile.appearanceTitle")}</div>
                      <div className="text-sm text-[var(--text-muted)]">
                        {t("profile.appearanceBody")}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Theme Toggle Card */}
              <motion.div 
                whileHover={{ scale: 1.01 }}
                className="overflow-hidden rounded-[28px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] shadow-sm"
              >
                <div className="p-6">
                  <label className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--text-strong)]">
                    {theme === "light" ? <SunMedium size={16} /> : <MoonStar size={16} />}
                    {t("profile.theme")}
                  </label>
                  <div className="flex items-center justify-between">
                    <div className="text-base text-[var(--text-strong)]">
                      {theme === "light" ? "Light mode" : "Dark mode"}
                    </div>
                    <motion.button
                      onClick={onToggleTheme}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      className="relative h-10 w-20 rounded-full bg-gradient-to-r from-[#8fb0ff] to-[#7698ef] shadow-[0_4px_16px_rgba(143,176,255,0.3)]"
                    >
                      <motion.div
                        animate={{ x: theme === "light" ? 2 : 42 }}
                        transition={{ type: "spring", stiffness: 500, damping: 30 }}
                        className="absolute top-1 h-8 w-8 rounded-full bg-white shadow-md flex items-center justify-center"
                      >
                        {theme === "light" ? (
                          <SunMedium size={16} className="text-[#8fb0ff]" />
                        ) : (
                          <MoonStar size={16} className="text-[#7698ef]" />
                        )}
                      </motion.div>
                    </motion.button>
                  </div>
                </div>
                <motion.button
                  onClick={onToggleTheme}
                  whileHover={{ backgroundColor: "var(--surface-hover)" }}
                  className="flex h-14 w-full items-center justify-center gap-2 border-t border-[var(--panel-border)] text-base font-medium text-[var(--text-strong)] transition-colors"
                >
                  {theme === "light" ? (
                    <>
                      <MoonStar size={18} />
                      {t("profile.switchToDark")}
                    </>
                  ) : (
                    <>
                      <SunMedium size={18} />
                      {t("profile.switchToLight")}
                    </>
                  )}
                </motion.button>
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

              <motion.div 
                whileHover={{ scale: 1.01 }}
                className="overflow-hidden rounded-[28px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-6 shadow-sm"
              >
                <label className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--text-strong)]">
                  <SquareDashedBottomCode size={16} />
                  Frameless windows
                </label>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-base text-[var(--text-strong)]">Use custom glass title bar</div>
                    <div className="mt-1 text-sm text-[var(--text-muted)]">
                      Hide the native window frame and keep Cotton chrome only.
                    </div>
                  </div>
                  <motion.button
                    type="button"
                    onClick={() => onToggleFramelessWindow(!isFramelessWindow)}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className={`relative h-10 w-20 rounded-full shadow-[0_4px_16px_rgba(143,176,255,0.18)] transition ${
                      isFramelessWindow
                        ? "bg-gradient-to-r from-[#8fb0ff] to-[#7698ef]"
                        : "bg-[rgba(255,255,255,0.08)]"
                    }`}
                    aria-pressed={isFramelessWindow}
                  >
                    <motion.div
                      animate={{ x: isFramelessWindow ? 42 : 2 }}
                      transition={{ type: "spring", stiffness: 500, damping: 30 }}
                      className="absolute top-1 flex h-8 w-8 items-center justify-center rounded-full bg-white shadow-md"
                    >
                      <SquareDashedBottomCode size={14} className={isFramelessWindow ? "text-[#7698ef]" : "text-[var(--text-muted)]"} />
                    </motion.div>
                  </motion.button>
                </div>
              </motion.div>
            </motion.div>
          )}

          {activeSection === "account" && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mx-auto max-w-2xl space-y-6"
            >
              <div className="relative overflow-hidden rounded-[32px] border border-[var(--panel-border)] bg-gradient-to-br from-[var(--chat-surface-bg)] to-[var(--window-bg)] p-8 shadow-lg">
                <div className="absolute inset-0 bg-gradient-to-br from-[#8fb0ff]/5 to-transparent pointer-events-none" />
                <div className="relative">
                  <div className="flex items-center gap-4 mb-4">
                    <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-[#8fb0ff] to-[#7698ef]">
                      <Shield size={24} className="text-white" />
                    </div>
                    <div>
                      <div className="text-xl font-bold text-[var(--text-strong)]">{t("profile.accountTitle")}</div>
                      <div className="text-sm text-[var(--text-muted)]">
                        {t("profile.signedInAs")} @{currentUser.username}
                      </div>
                    </div>
                  </div>
                  <div className="mt-5 rounded-2xl bg-[var(--window-bg)]/50 px-5 py-4 backdrop-blur-sm">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-soft)]">Email</div>
                    <div className="mt-2 text-base font-medium text-[var(--text-strong)]">{currentUser.email}</div>
                  </div>
                </div>
              </div>

              <motion.div 
                whileHover={{ scale: 1.01 }}
                className="overflow-hidden rounded-[28px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-6 shadow-sm"
              >
                <div className="mb-4 flex items-center justify-between gap-4">
                  <label className="flex items-center gap-2 text-sm font-semibold text-[var(--text-strong)]">
                    <Shield size={16} />
                    Active Sessions
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onLoadSessions}
                      className="rounded-full border border-[var(--panel-border)] px-4 py-2 text-sm text-[var(--text-strong)] transition hover:bg-[rgba(255,255,255,0.06)]"
                    >
                      Refresh
                    </button>
                    <button
                      type="button"
                      onClick={onRevokeOtherSessions}
                      className="rounded-full border border-[rgba(232,106,118,0.22)] px-4 py-2 text-sm text-[#f28a94] transition hover:bg-[rgba(232,106,118,0.08)]"
                    >
                      Log out others
                    </button>
                  </div>
                </div>
                <div className="space-y-3">
                  {isSessionsLoading ? (
                    <div className="text-sm text-[var(--text-muted)]">Loading devices…</div>
                  ) : sessions.length === 0 ? (
                    <div className="text-sm text-[var(--text-muted)]">No active sessions.</div>
                  ) : (
                    sessions.map((session) => (
                      <div key={session.id} className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--panel-border)] bg-[var(--window-bg)]/40 px-4 py-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <div className="text-sm font-semibold text-[var(--text-strong)]">{session.device_name}</div>
                            {session.current || session.id === currentSessionId ? (
                              <span className="rounded-full bg-[rgba(143,176,255,0.14)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8fb0ff]">
                                Current
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-1 text-xs text-[var(--text-muted)]">
                            {[session.platform, session.app_version, session.ip_address].filter(Boolean).join(" · ") || "Unknown device details"}
                          </div>
                          <div className="mt-1 text-xs text-[var(--text-soft)]">
                            Last active {new Date(session.last_used_at).toLocaleString()}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRevokeSession(session.id)}
                          className="rounded-full border border-[rgba(232,106,118,0.22)] px-4 py-2 text-sm text-[#f28a94] transition hover:bg-[rgba(232,106,118,0.08)]"
                        >
                          Revoke
                        </button>
                      </div>
                    ))
                  )}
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
                <div className="flex items-start gap-4">
                  <div className={`mt-1 h-4 w-4 rounded-full ${
                    (currentUser.displayName || currentUser.bio) 
                      ? "bg-gradient-to-br from-[#4caf50] to-[#45a049] shadow-[0_0_8px_rgba(76,175,80,0.4)]" 
                      : "bg-gradient-to-br from-[#ff9800] to-[#f57c00] shadow-[0_0_8px_rgba(255,152,0,0.4)]"
                  }`} />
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
                whileHover={{ scale: 1.01 }}
                className="overflow-hidden rounded-[28px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-6 shadow-sm"
              >
                <label className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--text-strong)]">
                  <Bell size={16} />
                  Notifications
                </label>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-base font-medium text-[var(--text-strong)]">Desktop notifications</div>
                      <div className="text-sm text-[var(--text-muted)]">Get notified about new messages</div>
                    </div>
                    <div className="h-7 w-14 rounded-full bg-gradient-to-r from-[#8fb0ff] to-[#7698ef] shadow-[0_2px_8px_rgba(143,176,255,0.3)]">
                      <div className="ml-auto mr-0.5 mt-0.5 h-6 w-6 rounded-full bg-white shadow-sm" />
                    </div>
                  </div>
                </div>
              </motion.div>

              <motion.button
                onClick={onLogout}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#e86a76] to-[#de5966] text-base font-semibold text-white shadow-[0_8px_24px_rgba(232,106,118,0.3)] transition-all hover:shadow-[0_12px_32px_rgba(232,106,118,0.4)]"
              >
                <LogOut size={18} />
                {t("profile.signOut")}
              </motion.button>
            </motion.div>
          )}

          <div className="mx-auto mt-10 max-w-2xl pb-4 text-center text-xs uppercase tracking-[0.18em] text-[var(--text-soft)]">
            Cotton Desktop {APP_VERSION}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
