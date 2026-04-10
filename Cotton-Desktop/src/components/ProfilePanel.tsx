import { motion, AnimatePresence } from "framer-motion";
import { Camera, LogOut, MoonStar, Palette, Settings2, SunMedium, UserRound, X, Check, Globe, Bell, Shield, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import { useI18n } from "../i18n/useI18n";
import { Avatar } from "./Avatar";
import type { CurrentUser, Language, ProfileUser, ThemeMode } from "../types/chat";

type Section = "profile" | "appearance" | "account";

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
    <>
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-[32px] border border-[var(--panel-border)] bg-gradient-to-br from-[var(--chat-surface-bg)] to-[var(--window-bg)] p-6 shadow-lg"
      >
        <div className="absolute inset-0 bg-gradient-to-br from-[#8fb0ff]/5 to-transparent pointer-events-none" />
        <div className="relative flex items-center gap-5">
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
                size="h-24 w-24"
                imageUrl={currentUser.avatarPreviewUrl || currentUser.avatarUrl}
              />
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: isHoveringAvatar ? 1 : 0 }}
                className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 backdrop-blur-sm"
              >
                <Camera size={20} className="text-white" />
              </motion.div>
            </div>
            <motion.button
              onClick={() => fileInputRef.current?.click()}
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.95 }}
              className="absolute -bottom-2 -right-2 grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-[#8fb0ff] to-[#7698ef] text-white shadow-[0_8px_24px_rgba(143,176,255,0.4)]"
            >
              <Camera size={16} />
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
            <div className="truncate text-[20px] font-bold text-[var(--text-strong)]">
              {currentUser.displayName || currentUser.username}
            </div>
            <div className="mt-1 flex items-center gap-2 truncate text-sm text-[var(--text-muted)]">
              <span>@{currentUser.username}</span>
            </div>
            <div className="mt-1 truncate text-xs text-[var(--text-soft)]">
              {currentUser.email}
            </div>
          </div>
        </div>
      </motion.div>

      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="space-y-5"
      >
        <div>
          <label className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">
            <UserRound size={12} />
            {t("profile.displayName")}
          </label>
          <motion.input
            whileFocus={{ scale: 1.01 }}
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="Enter your display name"
            className="h-12 w-full rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-4 text-sm text-[var(--text-strong)] outline-none transition-all focus:border-[#8fb0ff]/50 focus:shadow-[0_0_0_3px_rgba(143,176,255,0.1)]"
          />
        </div>

        <div>
          <label className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">
            <Sparkles size={12} />
            {t("profile.bio")}
          </label>
          <motion.textarea
            whileFocus={{ scale: 1.01 }}
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            placeholder="Tell us about yourself..."
            rows={4}
            className="w-full rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-4 py-3 text-sm text-[var(--text-strong)] outline-none transition-all focus:border-[#8fb0ff]/50 focus:shadow-[0_0_0_3px_rgba(143,176,255,0.1)] resize-none"
          />
          <div className="mt-2 text-right text-xs text-[var(--text-soft)]">
            {bio.length} / 200
          </div>
        </div>
      </motion.div>

      <AnimatePresence>
        {error ? (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="rounded-2xl bg-[#e86a76]/10 border border-[#e86a76]/20 px-4 py-3 text-sm text-[#e86a76]"
          >
            {error}
          </motion.div>
        ) : null}
      </AnimatePresence>

      <motion.button
        onClick={() => onSaveProfile({ displayName, bio, accentColor: currentUser.accentColor ?? "#8fb0ff" })}
        disabled={isSaving}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        className="mt-auto flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#8fb0ff] to-[#7698ef] text-sm font-semibold text-white shadow-[0_8px_24px_rgba(143,176,255,0.3)] transition-all hover:shadow-[0_12px_32px_rgba(143,176,255,0.4)] disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {isSaving ? (
          <>
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
              className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white"
            />
            {t("profile.saving")}
          </>
        ) : (
          <>
            <Check size={16} />
            {t("profile.saveProfile")}
          </>
        )}
      </motion.button>
    </>
  );
}

export function ProfilePanel({
  isOpen,
  currentUser,
  profileUser,
  profileMode,
  theme,
  language,
  isSaving,
  error,
  onClose,
  onLogout,
  onToggleTheme,
  onChangeLanguage,
  onSaveProfile,
  onUploadAvatar,
}: {
  isOpen: boolean;
  currentUser: CurrentUser;
  profileUser: ProfileUser | null;
  profileMode: "self" | "user";
  theme: ThemeMode;
  language: Language;
  isSaving: boolean;
  error: string | null;
  onClose: () => void;
  onLogout: () => void;
  onToggleTheme: () => void;
  onChangeLanguage: (language: Language) => void;
  onSaveProfile: (payload: { displayName: string; bio: string; accentColor: string }) => void;
  onUploadAvatar: (file: File) => void;
}) {
  const [activeSection, setActiveSection] = useState<Section>("profile");
  const { t } = useI18n();
  const viewedUser = profileUser ?? {
    id: currentUser.id,
    username: currentUser.username,
    email: currentUser.email,
    displayName: currentUser.displayName,
    avatarUrl: currentUser.avatarUrl,
    avatarPreviewUrl: currentUser.avatarPreviewUrl,
    bio: currentUser.bio,
    accentColor: currentUser.accentColor,
  };

  return (
    <AnimatePresence>
      {isOpen ? (
        <>
          <motion.button
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 z-20 bg-slate-950/22"
            aria-label={t("profile.close")}
          />
          <motion.aside
            initial={{ x: 360, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 360, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-y-0 right-0 z-30 flex w-[360px] flex-col border-l border-[var(--panel-border)] bg-[var(--window-bg)]"
          >
            <div className="flex h-16 items-center justify-between border-b border-[var(--panel-border)] px-5">
              <div className="text-sm font-semibold tracking-[-0.03em] text-[var(--text-strong)]">
                {t("profile.title")}
              </div>
              <button
                onClick={onClose}
                className="grid h-8 w-8 place-items-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-hover)]"
              >
                <X size={16} />
              </button>
            </div>

            <div className={`grid gap-2 border-b border-[var(--panel-border)] px-4 py-4 ${profileMode === "self" ? "grid-cols-3" : "grid-cols-1"}`}>
              {(profileMode === "self"
                ? [
                { id: "profile", label: t("profile.profile"), icon: UserRound },
                { id: "appearance", label: t("profile.theme"), icon: Palette },
                { id: "account", label: t("profile.account"), icon: Settings2 },
                ]
                : [{ id: "profile", label: t("profile.profile"), icon: UserRound }]).map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <motion.button
                    key={item.id}
                    onClick={() => setActiveSection(item.id as Section)}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    className={`relative flex h-11 items-center justify-center gap-2 rounded-2xl text-sm font-semibold transition-all ${
                      active 
                        ? "bg-gradient-to-br from-[#8fb0ff] to-[#7698ef] text-white shadow-[0_4px_16px_rgba(143,176,255,0.3)]" 
                        : "text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-strong)]"
                    }`}
                  >
                    {active && (
                      <motion.div
                        layoutId="activeTab"
                        className="absolute inset-0 rounded-2xl bg-gradient-to-br from-[#8fb0ff] to-[#7698ef]"
                        transition={{ type: "spring", stiffness: 300, damping: 30 }}
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-2">
                      <Icon size={16} />
                      {item.label}
                    </span>
                  </motion.button>
                );
              })}
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-auto p-5">
              {activeSection === "profile" && profileMode === "self" ? (
                <ProfileEditor
                  key={`${currentUser.id}:${currentUser.displayName ?? ""}:${currentUser.bio ?? ""}:${currentUser.accentColor ?? ""}:${currentUser.avatarUrl ?? ""}`}
                  currentUser={currentUser}
                  isSaving={isSaving}
                  error={error}
                  onSaveProfile={onSaveProfile}
                  onUploadAvatar={onUploadAvatar}
                />
              ) : null}

              {activeSection === "profile" && profileMode === "user" ? (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-5"
                >
                  {/* Hero Card with Avatar */}
                  <div className="relative overflow-hidden rounded-[32px] border border-[var(--panel-border)] bg-gradient-to-br from-[var(--chat-surface-bg)] to-[var(--window-bg)] shadow-lg">
                    {/* Decorative Background */}
                    <div className="absolute inset-0 bg-gradient-to-br from-[#8fb0ff]/10 via-[#ab47bc]/5 to-transparent pointer-events-none" />
                    <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-gradient-to-br from-[#8fb0ff]/20 to-transparent blur-3xl" />
                    <div className="absolute -bottom-10 -left-10 h-40 w-40 rounded-full bg-gradient-to-br from-[#ab47bc]/20 to-transparent blur-3xl" />
                    
                    <div className="relative p-6">
                      {/* Avatar Section */}
                      <div className="flex flex-col items-center">
                        <motion.div
                          initial={{ scale: 0.8, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ type: "spring", stiffness: 200 }}
                          className="relative"
                        >
                          <div className="absolute inset-0 rounded-full bg-gradient-to-br from-[#8fb0ff] to-[#ab47bc] blur-xl opacity-30" />
                          <Avatar
                            from="#50637d"
                            to="#c7d4ea"
                            size="h-28 w-28"
                            imageUrl={viewedUser.avatarPreviewUrl || viewedUser.avatarUrl}
                          />
                          {/* Online Status Indicator */}
                          <motion.div
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            transition={{ delay: 0.2 }}
                            className="absolute bottom-1 right-1 h-6 w-6 rounded-full border-4 border-[var(--window-bg)] bg-gradient-to-br from-[#4caf50] to-[#45a049] shadow-[0_0_12px_rgba(76,175,80,0.6)]"
                          />
                        </motion.div>

                        {/* User Info */}
                        <motion.div
                          initial={{ y: 10, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          transition={{ delay: 0.1 }}
                          className="mt-5 text-center"
                        >
                          <h2 className="text-[22px] font-bold text-[var(--text-strong)]">
                            {viewedUser.displayName || viewedUser.username}
                          </h2>
                          <div className="mt-1 flex items-center justify-center gap-2">
                            <div className="text-sm text-[var(--text-muted)]">@{viewedUser.username}</div>
                            {viewedUser.displayName && (
                              <motion.div
                                initial={{ scale: 0 }}
                                animate={{ scale: 1 }}
                                transition={{ delay: 0.2 }}
                                className="grid h-5 w-5 place-items-center rounded-full bg-gradient-to-br from-[#8fb0ff] to-[#7698ef]"
                                title="Verified user"
                              >
                                <Check size={12} className="text-white" />
                              </motion.div>
                            )}
                          </div>
                        </motion.div>
                      </div>
                    </div>
                  </div>

                  {/* Bio Card */}
                  <motion.div 
                    initial={{ y: 10, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.15 }}
                    whileHover={{ scale: 1.01 }}
                    className="overflow-hidden rounded-[28px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] shadow-sm"
                  >
                    <div className="p-5">
                      <label className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">
                        <Sparkles size={12} />
                        About
                      </label>
                      <div className="text-sm leading-relaxed text-[var(--text-strong)]">
                        {viewedUser.bio || (
                          <span className="italic text-[var(--text-muted)]">
                            This user hasn't added a bio yet.
                          </span>
                        )}
                      </div>
                    </div>
                  </motion.div>

                  {/* Stats Cards */}
                  <motion.div
                    initial={{ y: 10, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.2 }}
                    className="grid grid-cols-2 gap-3"
                  >
                    <div className="overflow-hidden rounded-[24px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-4 shadow-sm">
                      <div className="flex items-center gap-2 mb-2">
                        <div className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-[#8fb0ff]/20 to-[#7698ef]/10">
                          <UserRound size={14} className="text-[#8fb0ff]" />
                        </div>
                      </div>
                      <div className="text-xs text-[var(--text-soft)]">Member since</div>
                      <div className="mt-1 text-sm font-semibold text-[var(--text-strong)]">Recently</div>
                    </div>

                    <div className="overflow-hidden rounded-[24px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-4 shadow-sm">
                      <div className="flex items-center gap-2 mb-2">
                        <div className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-[#4caf50]/20 to-[#45a049]/10">
                          <div className="h-2 w-2 rounded-full bg-[#4caf50]" />
                        </div>
                      </div>
                      <div className="text-xs text-[var(--text-soft)]">Status</div>
                      <div className="mt-1 text-sm font-semibold text-[#4caf50]">Online</div>
                    </div>
                  </motion.div>

                  {/* Action Buttons */}
                  <motion.div
                    initial={{ y: 10, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.25 }}
                    className="space-y-3"
                  >
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#8fb0ff] to-[#7698ef] text-sm font-semibold text-white shadow-[0_8px_24px_rgba(143,176,255,0.3)] transition-all hover:shadow-[0_12px_32px_rgba(143,176,255,0.4)]"
                    >
                      <UserRound size={16} />
                      Send Message
                    </motion.button>
                  </motion.div>
                </motion.div>
              ) : null}

              {activeSection === "appearance" && profileMode === "self" ? (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-5"
                >
                  <div className="relative overflow-hidden rounded-[32px] border border-[var(--panel-border)] bg-gradient-to-br from-[var(--chat-surface-bg)] to-[var(--window-bg)] p-6 shadow-lg">
                    <div className="absolute inset-0 bg-gradient-to-br from-[#8fb0ff]/5 to-transparent pointer-events-none" />
                    <div className="relative">
                      <div className="flex items-center gap-3 mb-2">
                        <div className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-[#8fb0ff] to-[#7698ef]">
                          <Palette size={20} className="text-white" />
                        </div>
                        <div>
                          <div className="text-base font-bold text-[var(--text-strong)]">{t("profile.appearanceTitle")}</div>
                          <div className="text-xs text-[var(--text-muted)]">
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
                    <div className="p-5">
                      <label className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">
                        {theme === "light" ? <SunMedium size={12} /> : <MoonStar size={12} />}
                        {t("profile.theme")}
                      </label>
                      <div className="flex items-center justify-between">
                        <div className="text-sm text-[var(--text-strong)]">
                          {theme === "light" ? "Light mode" : "Dark mode"}
                        </div>
                        <motion.button
                          onClick={onToggleTheme}
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          className="relative h-8 w-16 rounded-full bg-gradient-to-r from-[#8fb0ff] to-[#7698ef] shadow-[0_4px_16px_rgba(143,176,255,0.3)]"
                        >
                          <motion.div
                            animate={{ x: theme === "light" ? 2 : 34 }}
                            transition={{ type: "spring", stiffness: 500, damping: 30 }}
                            className="absolute top-1 h-6 w-6 rounded-full bg-white shadow-md flex items-center justify-center"
                          >
                            {theme === "light" ? (
                              <SunMedium size={14} className="text-[#8fb0ff]" />
                            ) : (
                              <MoonStar size={14} className="text-[#7698ef]" />
                            )}
                          </motion.div>
                        </motion.button>
                      </div>
                    </div>
                    <motion.button
                      onClick={onToggleTheme}
                      whileHover={{ backgroundColor: "var(--surface-hover)" }}
                      className="flex h-12 w-full items-center justify-center gap-2 border-t border-[var(--panel-border)] text-sm font-medium text-[var(--text-strong)] transition-colors"
                    >
                      {theme === "light" ? (
                        <>
                          <MoonStar size={16} />
                          {t("profile.switchToDark")}
                        </>
                      ) : (
                        <>
                          <SunMedium size={16} />
                          {t("profile.switchToLight")}
                        </>
                      )}
                    </motion.button>
                  </motion.div>

                  {/* Language Card */}
                  <motion.div 
                    whileHover={{ scale: 1.01 }}
                    className="overflow-hidden rounded-[28px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-5 shadow-sm"
                  >
                    <label className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">
                      <Globe size={12} />
                      {t("profile.language")}
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      {(["en", "ru"] as const).map((lang) => (
                        <motion.button
                          key={lang}
                          type="button"
                          onClick={() => onChangeLanguage(lang)}
                          whileHover={{ scale: 1.03 }}
                          whileTap={{ scale: 0.97 }}
                          className={`relative flex h-12 items-center justify-center gap-2 rounded-2xl border-2 text-sm font-semibold transition-all ${
                            language === lang
                              ? "border-[#8fb0ff] bg-gradient-to-br from-[#8fb0ff]/10 to-[#7698ef]/5 text-[#8fb0ff] shadow-[0_4px_16px_rgba(143,176,255,0.15)]"
                              : "border-[var(--panel-border)] text-[var(--text-muted)] hover:border-[var(--text-soft)] hover:text-[var(--text-strong)]"
                          }`}
                        >
                          {language === lang && (
                            <motion.div
                              layoutId="selectedLanguage"
                              className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-gradient-to-br from-[#8fb0ff] to-[#7698ef] shadow-md"
                            >
                              <Check size={12} className="text-white" />
                            </motion.div>
                          )}
                          {t(`language.${lang}`)}
                        </motion.button>
                      ))}
                    </div>
                  </motion.div>
                </motion.div>
              ) : null}

              {activeSection === "account" && profileMode === "self" ? (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-5"
                >
                  <div className="relative overflow-hidden rounded-[32px] border border-[var(--panel-border)] bg-gradient-to-br from-[var(--chat-surface-bg)] to-[var(--window-bg)] p-6 shadow-lg">
                    <div className="absolute inset-0 bg-gradient-to-br from-[#8fb0ff]/5 to-transparent pointer-events-none" />
                    <div className="relative">
                      <div className="flex items-center gap-3 mb-3">
                        <div className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-[#8fb0ff] to-[#7698ef]">
                          <Shield size={20} className="text-white" />
                        </div>
                        <div>
                          <div className="text-base font-bold text-[var(--text-strong)]">{t("profile.accountTitle")}</div>
                          <div className="text-xs text-[var(--text-muted)]">
                            {t("profile.signedInAs")} @{currentUser.username}
                          </div>
                        </div>
                      </div>
                      <div className="mt-4 rounded-2xl bg-[var(--window-bg)]/50 px-4 py-3 backdrop-blur-sm">
                        <div className="text-xs text-[var(--text-soft)]">Email</div>
                        <div className="mt-1 text-sm font-medium text-[var(--text-strong)]">{currentUser.email}</div>
                      </div>
                    </div>
                  </div>

                  <motion.div 
                    whileHover={{ scale: 1.01 }}
                    className="overflow-hidden rounded-[28px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-5 shadow-sm"
                  >
                    <label className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">
                      <UserRound size={12} />
                      Profile Status
                    </label>
                    <div className="flex items-start gap-3">
                      <div className={`mt-1 h-3 w-3 rounded-full ${
                        (currentUser.displayName || currentUser.bio) 
                          ? "bg-gradient-to-br from-[#4caf50] to-[#45a049] shadow-[0_0_8px_rgba(76,175,80,0.4)]" 
                          : "bg-gradient-to-br from-[#ff9800] to-[#f57c00] shadow-[0_0_8px_rgba(255,152,0,0.4)]"
                      }`} />
                      <div className="flex-1">
                        <div className="text-sm font-medium text-[var(--text-strong)]">
                          {(currentUser.displayName || currentUser.bio) 
                            ? "Profile is complete" 
                            : "Profile incomplete"}
                        </div>
                        <div className="mt-1 text-xs text-[var(--text-muted)]">
                          {(currentUser.displayName || currentUser.bio) 
                            ? "Your profile is ready for contacts to view" 
                            : "Add a display name and bio to complete your profile"}
                        </div>
                      </div>
                    </div>
                  </motion.div>

                  <motion.div 
                    whileHover={{ scale: 1.01 }}
                    className="overflow-hidden rounded-[28px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-5 shadow-sm"
                  >
                    <label className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">
                      <Bell size={12} />
                      Notifications
                    </label>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-sm font-medium text-[var(--text-strong)]">Desktop notifications</div>
                          <div className="text-xs text-[var(--text-muted)]">Get notified about new messages</div>
                        </div>
                        <div className="h-6 w-11 rounded-full bg-gradient-to-r from-[#8fb0ff] to-[#7698ef] shadow-[0_2px_8px_rgba(143,176,255,0.3)]">
                          <div className="ml-auto mr-0.5 mt-0.5 h-5 w-5 rounded-full bg-white shadow-sm" />
                        </div>
                      </div>
                    </div>
                  </motion.div>

                  <motion.button
                    onClick={onLogout}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#e86a76] to-[#de5966] text-sm font-semibold text-white shadow-[0_8px_24px_rgba(232,106,118,0.3)] transition-all hover:shadow-[0_12px_32px_rgba(232,106,118,0.4)]"
                  >
                    <LogOut size={16} />
                    {t("profile.signOut")}
                  </motion.button>
                </motion.div>
              ) : null}
            </div>
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );
}
