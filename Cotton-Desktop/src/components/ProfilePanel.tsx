import { motion, AnimatePresence } from "framer-motion";
import { Camera, LogOut, MoonStar, Palette, Settings2, SunMedium, UserRound, X } from "lucide-react";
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

  return (
    <>
      <div className="rounded-[28px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-5">
        <div className="flex items-center gap-4">
          <div className="relative">
            <Avatar
              from="#50637d"
              to="#c7d4ea"
              size="h-20 w-20"
              imageUrl={currentUser.avatarPreviewUrl || currentUser.avatarUrl}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-full bg-[#8fb0ff] text-white shadow-[0_10px_20px_rgba(143,176,255,0.3)]"
            >
              <Camera size={14} />
            </button>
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
          </div>
          <div className="min-w-0">
            <div className="truncate text-[18px] font-semibold text-[var(--text-strong)]">
              {currentUser.displayName || currentUser.username}
            </div>
            <div className="truncate pt-1 text-sm text-[var(--text-muted)]">
              @{currentUser.username}
            </div>
            <div className="truncate pt-1 text-sm text-[var(--text-soft)]">
              {currentUser.email}
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">
            {t("profile.displayName")}
          </div>
          <input
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            className="h-12 w-full rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-4 text-sm text-[var(--text-strong)] outline-none"
          />
        </div>

        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">
            {t("profile.bio")}
          </div>
          <textarea
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            rows={4}
            className="w-full rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-4 py-3 text-sm text-[var(--text-strong)] outline-none"
          />
        </div>

      </div>

      {error ? <div className="text-sm text-[#e86a76]">{error}</div> : null}

      <button
        onClick={() => onSaveProfile({ displayName, bio, accentColor: currentUser.accentColor ?? "#8fb0ff" })}
        disabled={isSaving}
        className="mt-auto flex h-12 w-full items-center justify-center rounded-2xl bg-[#8fb0ff] text-sm font-semibold text-white transition hover:bg-[#7ea2f8] disabled:opacity-60"
      >
        {isSaving ? t("profile.saving") : t("profile.saveProfile")}
      </button>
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

            <div className={`grid gap-2 border-b border-[var(--panel-border)] px-4 py-3 ${profileMode === "self" ? "grid-cols-3" : "grid-cols-1"}`}>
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
                  <button
                    key={item.id}
                    onClick={() => setActiveSection(item.id as Section)}
                    className={`flex h-10 items-center justify-center gap-2 rounded-2xl text-sm font-medium transition ${
                      active ? "bg-[var(--active-chat-bg)] text-[var(--text-strong)]" : "text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
                    }`}
                  >
                    <Icon size={15} />
                    {item.label}
                  </button>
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
                <div className="space-y-4">
                  <div className="rounded-[28px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-5">
                    <div className="flex items-center gap-4">
                      <Avatar
                        from="#50637d"
                        to="#c7d4ea"
                        size="h-20 w-20"
                        imageUrl={viewedUser.avatarPreviewUrl || viewedUser.avatarUrl}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-[18px] font-semibold text-[var(--text-strong)]">
                          {viewedUser.displayName || viewedUser.username}
                        </div>
                        <div className="truncate pt-1 text-sm text-[var(--text-muted)]">@{viewedUser.username}</div>
                        {viewedUser.email ? <div className="truncate pt-1 text-sm text-[var(--text-soft)]">{viewedUser.email}</div> : null}
                      </div>
                    </div>
                  </div>
                  <div className="rounded-[24px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-5">
                    <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">{t("profile.bio")}</div>
                    <div className="pt-3 text-sm leading-7 text-[var(--text-strong)]">{viewedUser.bio || "No bio yet."}</div>
                  </div>
                </div>
              ) : null}

              {activeSection === "appearance" && profileMode === "self" ? (
                <div className="space-y-4">
                  <div className="rounded-[24px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-5">
                    <div className="text-base font-semibold text-[var(--text-strong)]">{t("profile.appearanceTitle")}</div>
                    <div className="pt-1 text-sm text-[var(--text-muted)]">
                      {t("profile.appearanceBody")}
                    </div>
                  </div>
                  <div className="rounded-[24px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-5">
                    <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">{t("profile.theme")}</div>
                    <div className="pt-3 text-sm text-[var(--text-strong)]">
                      {theme === "light" ? "Light mode is active" : "Dark mode is active"}
                    </div>
                  </div>
                  <div className="rounded-[24px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-5">
                    <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">{t("profile.accentColor")}</div>
                    <div className="mt-3 flex items-center gap-3 rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-4 py-3">
                      <input
                        type="color"
                        value={currentUser.accentColor ?? "#8fb0ff"}
                        onChange={(event) =>
                          onSaveProfile({
                            displayName: currentUser.displayName ?? "",
                            bio: currentUser.bio ?? "",
                            accentColor: event.target.value,
                          })}
                        className="h-8 w-8 rounded-lg border-0 bg-transparent"
                      />
                      <div className="text-sm text-[var(--text-strong)]">{currentUser.accentColor ?? "#8fb0ff"}</div>
                    </div>
                  </div>
                  <div className="rounded-[24px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-5">
                    <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">{t("profile.language")}</div>
                    <div className="mt-3 inline-flex overflow-hidden rounded-2xl border border-[var(--panel-border)]">
                      <button
                        type="button"
                        onClick={() => onChangeLanguage("en")}
                        className={`px-4 py-2 text-sm font-medium ${language === "en" ? "bg-[var(--surface-hover)] text-[var(--text-strong)]" : "text-[var(--text-muted)]"}`}
                      >
                        {t("language.en")}
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeLanguage("ru")}
                        className={`px-4 py-2 text-sm font-medium ${language === "ru" ? "bg-[var(--surface-hover)] text-[var(--text-strong)]" : "text-[var(--text-muted)]"}`}
                      >
                        {t("language.ru")}
                      </button>
                    </div>
                  </div>
                  <button
                    onClick={onToggleTheme}
                    className="flex h-12 w-full items-center gap-3 rounded-2xl border border-[var(--panel-border)] px-4 text-left text-[var(--text-strong)] transition hover:bg-[var(--surface-hover)]"
                  >
                    {theme === "light" ? (
                      <MoonStar size={17} className="text-[var(--text-muted)]" />
                    ) : (
                      <SunMedium size={17} className="text-[var(--text-muted)]" />
                    )}
                    <span className="text-sm font-medium">
                      {theme === "light" ? t("profile.switchToDark") : t("profile.switchToLight")}
                    </span>
                  </button>
                </div>
              ) : null}

              {activeSection === "account" && profileMode === "self" ? (
                <div className="space-y-4">
                  <div className="rounded-[24px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-5">
                    <div className="text-base font-semibold text-[var(--text-strong)]">{t("profile.accountTitle")}</div>
                    <div className="pt-1 text-sm text-[var(--text-muted)]">
                      {t("profile.signedInAs")} @{currentUser.username}
                    </div>
                    <div className="pt-3 text-sm text-[var(--text-soft)]">{currentUser.email}</div>
                  </div>
                  <div className="rounded-[24px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-5">
                    <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">Profile status</div>
                    <div className="pt-3 text-sm text-[var(--text-strong)]">
                      {(currentUser.displayName || currentUser.bio) ? "Profile is ready for contacts" : "Add a display name and bio to complete your profile"}
                    </div>
                  </div>
                  <button
                    onClick={onLogout}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#e86a76] text-sm font-semibold text-white transition hover:bg-[#de5966]"
                  >
                    <LogOut size={16} />
                    {t("profile.signOut")}
                  </button>
                </div>
              ) : null}
            </div>
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );
}
