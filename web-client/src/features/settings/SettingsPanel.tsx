import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import styles from "./SettingsPanel.module.scss";
import { SafeImage } from "../../components/SafeImage";
import { backend, toFriendlyError } from "../../services/backend";
import type { AppDensity, AppTheme, ProfileLink, User } from "../../types/models";
import { prepareAvatarFile } from "../../utils/images";
import { useAppStore } from "../../store/useAppStore";
import { resolveMediaUrl } from "../../utils/media";

interface SettingsPanelProps {
  token: string;
  user: User;
  onUserChange: (user: User) => void;
}

const APP_VERSION = "v1.0.0";

function getProfileLabel(user: User) {
  return user.display_name || user.username;
}

function getInitials(user: User) {
  return getProfileLabel(user)
    .split(/\s+/)
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function ToggleRow({
  label,
  description,
  enabled,
  onChange,
}: {
  label: string;
  description: string;
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}) {
  return (
    <motion.button
      type="button"
      className={styles.toggleRow}
      onClick={() => onChange(!enabled)}
      aria-pressed={enabled}
      whileHover={{ scale: 1.01, borderColor: "rgba(168, 85, 247, 0.2)" }}
      whileTap={{ scale: 0.99 }}
    >
      <div className={styles.toggleMeta}>
        <span className={styles.label}>{label}</span>
        <span className={styles.helper}>{description}</span>
      </div>
      <motion.span
        className={`${styles.switch} ${enabled ? styles.switchOn : ""}`}
        onClick={(e) => {
          e.stopPropagation();
          onChange(!enabled);
        }}
        whileTap={{ scale: 0.9 }}
      />
    </motion.button>
  );
}

function OptionButton<T extends string>({
  value,
  current,
  label,
  onSelect,
  preview,
}: {
  value: T;
  current: T;
  label: string;
  onSelect: (value: T) => void;
  preview?: React.ReactNode;
}) {
  return (
    <motion.button
      type="button"
      className={`${styles.option} ${current === value ? styles.optionActive : ""}`}
      onClick={() => onSelect(value)}
      whileHover={{ scale: 1.02, borderColor: "rgba(168, 85, 247, 0.3)" }}
      whileTap={{ scale: 0.98 }}
    >
      {preview && <span className={styles.optionPreview}>{preview}</span>}
      <span className={styles.optionLabel}>{label}</span>
    </motion.button>
  );
}

export function SettingsPanel({ token, user, onUserChange }: SettingsPanelProps) {
  const preferences = useAppStore((state) => state.preferences);
  const setTheme = useAppStore((state) => state.setTheme);
  const setDensity = useAppStore((state) => state.setDensity);
  const setDesktopNotifications = useAppStore((state) => state.setDesktopNotifications);
  const setMessagePreviews = useAppStore((state) => state.setMessagePreviews);
  const setPresenceVisibility = useAppStore((state) => state.setPresenceVisibility);
  const setReducedMotion = useAppStore((state) => state.setReducedMotion);
  const setEnterToSend = useAppStore((state) => state.setEnterToSend);
  const setSelectedInputDeviceId = useAppStore((state) => state.setSelectedInputDeviceId);
  const storeBannerUrl = useAppStore((state) => state.bannerUrl);
  const storeProfileLinks = useAppStore((state) => state.profileLinks);
  const setStoreBannerUrl = useAppStore((state) => state.setBannerUrl);
  const setStoreProfileLinks = useAppStore((state) => state.setProfileLinks);

  const [displayName, setDisplayName] = useState(user.display_name ?? "");
  const [bio, setBio] = useState(user.bio ?? "");
  const [accentColor, setAccentColor] = useState(user.accent_color ?? "#7c8cff");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [localBannerUrl, setLocalBannerUrl] = useState<string | null>(null);
  const [profileLinks, setProfileLinksLocal] = useState<ProfileLink[]>(storeProfileLinks);
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bannerFileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrl = useMemo(() => localPreviewUrl ?? resolveMediaUrl(user.avatar_url) ?? null, [localPreviewUrl, user.avatar_url]);
  const bannerPreviewUrl = useMemo(() => localBannerUrl ?? storeBannerUrl, [localBannerUrl, storeBannerUrl]);

  useEffect(() => {
    setDisplayName(user.display_name ?? "");
    setBio(user.bio ?? "");
    setAccentColor(user.accent_color ?? "#7c8cff");
  }, [user.accent_color, user.bio, user.display_name]);

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  useEffect(() => {
    async function loadDevices() {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        setAudioInputs(devices.filter((device) => device.kind === "audioinput"));
      } catch {
        setAudioInputs([]);
      }
    }

    void loadDevices();
  }, []);

  async function handleSave() {
    setSaving(true);
    setStatus(null);
    const previousUser = user;
    const optimisticUser: User = {
      ...user,
      display_name: displayName.trim() || null,
      bio: bio.trim() || null,
      accent_color: accentColor.trim() || null,
    };
    onUserChange(optimisticUser);

    try {
      const nextUser = await backend.updateCurrentUser(token, {
        display_name: displayName.trim() || null,
        bio: bio.trim() || null,
        accent_color: accentColor.trim() || null,
      });
      onUserChange(nextUser);
      setStatus("Profile updated");
    } catch (error) {
      onUserChange(previousUser);
      setStatus(toFriendlyError(error, "Failed to update profile"));
    } finally {
      setSaving(false);
    }
  }

  async function handleFileChange(file: File | null) {
    if (!file) return;

    const objectUrl = URL.createObjectURL(file);
    setLocalPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return objectUrl;
    });
    setUploading(true);
    setStatus(null);
    try {
      const processed = await prepareAvatarFile(file);
      const nextUser = await backend.uploadAvatar(token, processed);
      setLocalPreviewUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return null;
      });
      onUserChange(nextUser);
      setStatus("Avatar updated");
    } catch (error) {
      setLocalPreviewUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return null;
      });
      setStatus(toFriendlyError(error, "Failed to upload avatar"));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function requestBrowserNotifications(enabled: boolean) {
    if (!enabled) {
      setDesktopNotifications(false);
      return;
    }

    if (!("Notification" in window)) {
      setStatus("Browser notifications are not supported");
      setDesktopNotifications(false);
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      setDesktopNotifications(true);
      setStatus("Notifications enabled");
    } else {
      setDesktopNotifications(false);
      setStatus("Notifications are blocked by the browser");
    }
  }

  function applyTheme(theme: AppTheme) {
    setTheme(theme);
    setStatus(`Theme changed to ${theme}`);
  }

  function applyDensity(density: AppDensity) {
    setDensity(density);
    setStatus(`Density set to ${density}`);
  }

  async function handleBannerChange(file: File | null) {
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setLocalBannerUrl(objectUrl);
    setUploading(true);
    setStatus(null);
    try {
      const processed = await prepareAvatarFile(file);
      const nextUser = await backend.uploadAvatar(token, processed);
      onUserChange(nextUser);
      const bannerUrl = resolveMediaUrl(nextUser.avatar_url);
      setStoreBannerUrl(bannerUrl);
      setStatus("Banner updated");
    } catch (error) {
      setStatus(toFriendlyError(error, "Failed to upload banner"));
    } finally {
      setUploading(false);
      if (bannerFileInputRef.current) bannerFileInputRef.current.value = "";
    }
  }

  function addProfileLink() {
    setProfileLinksLocal((current) => [...current, { label: "", url: "" }]);
  }

  function updateProfileLink(index: number, field: "label" | "url", value: string) {
    setProfileLinksLocal((current) => current.map((link, i) => i === index ? { ...link, [field]: value } : link));
  }

  function removeProfileLink(index: number) {
    setProfileLinksLocal((current) => current.filter((_, i) => i !== index));
  }

  function saveProfileLinks() {
    const valid = profileLinks.filter((link) => link.label.trim() && link.url.trim());
    setStoreProfileLinks(valid);
    setStatus("Links saved");
  }

  const profileLabel = getProfileLabel(user);
  const initials = getInitials(user);

  return (
    <motion.section
      className={styles.panel}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
    >
      <motion.div
        className={styles.section}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1 }}
      >
        <div className={styles.sectionHeader}>
          <div>
            <h2 className={styles.sectionTitle}>Profile</h2>
            <p className={styles.sectionLead}>Shape how your identity appears across rooms, mentions, and voice sessions.</p>
          </div>
          {status ? (
            <motion.div
              className={styles.statusBadge}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
            >
              {status}
            </motion.div>
          ) : null}
        </div>

        <motion.div
          className={styles.profileHero}
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.15 }}
        >
          <div className={styles.profileHeroMain}>
            <motion.div
              className={styles.avatar}
              style={{ boxShadow: `0 0 0 3px ${accentColor}22, 0 20px 40px ${accentColor}26` }}
              whileHover={{ scale: 1.05, boxShadow: `0 0 0 3px ${accentColor}33, 0 24px 48px ${accentColor}33` }}
            >
              <SafeImage className={styles.avatarImage} src={previewUrl ?? undefined} alt={profileLabel} fallback={initials} />
            </motion.div>
            <div className={styles.profileMeta}>
              <div className={styles.profileName}>{profileLabel}</div>
              <div className={styles.value}>@{user.username}</div>
              <div className={styles.heroMetaRow}>
                <span className={styles.metaPill}>{user.email}</span>
                <span className={styles.metaPill}>Accent {accentColor.toUpperCase()}</span>
                {localPreviewUrl ? <span className={styles.previewHint}>Preview before upload</span> : null}
              </div>
            </div>
          </div>

          <div className={styles.heroActions}>
            <motion.button
              type="button"
              className={styles.saveButton}
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.98 }}
            >
              {uploading ? "Uploading..." : "Choose photo"}
            </motion.button>
            <span className={styles.heroHint}>PNG, JPG or WebP. Optimized automatically before upload.</span>
          </div>

          <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => void handleFileChange(event.target.files?.[0] ?? null)} />
        </motion.div>

        {bannerPreviewUrl && (
          <motion.div
            className={styles.bannerPreview}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <img src={bannerPreviewUrl} alt="Banner" className={styles.bannerImage} />
          </motion.div>
        )}

        <motion.div
          className={styles.profileHero}
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.17 }}
        >
          <div className={styles.heroActions}>
            <motion.button
              type="button"
              className={styles.saveButton}
              disabled={uploading}
              onClick={() => bannerFileInputRef.current?.click()}
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.98 }}
            >
              {uploading ? "Uploading..." : "Choose banner"}
            </motion.button>
            <span className={styles.heroHint}>PNG, JPG or WebP. Displayed on your profile.</span>
          </div>
          <input ref={bannerFileInputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => void handleBannerChange(event.target.files?.[0] ?? null)} />
          {bannerPreviewUrl && (
            <motion.button
              type="button"
              className={styles.removeButton}
              onClick={() => { setLocalBannerUrl(null); setStoreBannerUrl(null); }}
              whileHover={{ scale: 1.02 }}
            >
              Remove banner
            </motion.button>
          )}
        </motion.div>

        <motion.div
          className={styles.subsection}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
        >
          <div className={styles.subsectionHeader}>
            <div className={styles.optionHeader}>Identity</div>
            <div className={styles.helper}>Basic details shown in profile cards and conversation headers.</div>
          </div>
          <label className={styles.row}>
            <span className={styles.label}>Display name</span>
            <motion.input
              className={styles.input}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="How people see you"
              whileFocus={{ borderColor: "rgba(168, 85, 247, 0.4)", backgroundColor: "rgba(255, 255, 255, 0.05)" }}
            />
          </label>
          <label className={styles.row}>
            <span className={styles.label}>Bio</span>
            <motion.textarea
              className={styles.textarea}
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              placeholder="A short intro for your profile card"
              whileFocus={{ borderColor: "rgba(168, 85, 247, 0.4)", backgroundColor: "rgba(255, 255, 255, 0.05)" }}
            />
          </label>
        </motion.div>

        <motion.div
          className={styles.subsection}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.25 }}
        >
          <div className={styles.subsectionHeader}>
            <div className={styles.optionHeader}>Brand tone</div>
            <div className={styles.helper}>Accent and visual cues that tint your profile surfaces.</div>
          </div>
          <label className={styles.row}>
            <span className={styles.label}>Accent color</span>
            <div className={styles.colorRow}>
              <motion.input
                className={styles.colorPicker}
                type="color"
                value={accentColor}
                onChange={(event) => setAccentColor(event.target.value)}
                whileHover={{ scale: 1.05 }}
              />
              <motion.input
                className={styles.input}
                value={accentColor}
                onChange={(event) => setAccentColor(event.target.value)}
                whileFocus={{ borderColor: "rgba(168, 85, 247, 0.4)" }}
              />
            </div>
          </label>
        </motion.div>

        <motion.div
          className={styles.subsection}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.27 }}
        >
          <div className={styles.subsectionHeader}>
            <div className={styles.optionHeader}>Profile links</div>
            <div className={styles.helper}>Social media, website, or any links displayed on your profile.</div>
          </div>
          {profileLinks.map((link, index) => (
            <div key={index} className={styles.linkRow}>
              <input
                className={styles.input}
                value={link.label}
                onChange={(e) => updateProfileLink(index, "label", e.target.value)}
                placeholder="Label (e.g. GitHub)"
              />
              <input
                className={styles.input}
                value={link.url}
                onChange={(e) => updateProfileLink(index, "url", e.target.value)}
                placeholder="URL (e.g. https://github.com/user)"
              />
              <button type="button" className={styles.removeLink} onClick={() => removeProfileLink(index)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>
          ))}
          <div className={styles.linkActions}>
            <button type="button" className={styles.addLink} onClick={addProfileLink}>+ Add link</button>
            {profileLinks.length > 0 && (
              <button type="button" className={styles.saveButton} onClick={saveProfileLinks}>Save links</button>
            )}
          </div>
        </motion.div>

        <motion.div
          className={styles.actions}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
        >
          <motion.button
            type="button"
            className={styles.saveButton}
            disabled={saving}
            onClick={() => void handleSave()}
            whileHover={!saving ? { scale: 1.02, y: -2, boxShadow: "0 8px 30px rgba(168, 85, 247, 0.4)" } : {}}
            whileTap={!saving ? { scale: 0.98 } : {}}
          >
            {saving ? "Saving..." : "Save profile"}
          </motion.button>
          <div className={styles.helper}>Changes apply immediately in your current session after save.</div>
        </motion.div>
      </motion.div>

      <motion.div
        className={styles.section}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.15 }}
      >
        <div className={styles.sectionHeader}>
          <div>
            <h2 className={styles.sectionTitle}>Appearance</h2>
            <p className={styles.sectionLead}>Tune the tone of the workspace and how dense information feels on screen.</p>
          </div>
        </div>

        <motion.div
          className={styles.subsection}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
        >
          <div className={styles.subsectionHeader}>
            <div className={styles.optionHeader}>Theme</div>
            <div className={styles.helper}>Switch the overall mood of the app shell.</div>
          </div>
          <div className={styles.optionRow}>
            <OptionButton value="night" current={preferences.theme} label="Night" preview={<span className={styles.themePreview} style={{ background: "linear-gradient(135deg, #1a1a2e, #16213e)" }} />} onSelect={applyTheme} />
            <OptionButton value="dusk" current={preferences.theme} label="Dusk" preview={<span className={styles.themePreview} style={{ background: "linear-gradient(135deg, #2d1b4e, #1f1b3d)" }} />} onSelect={applyTheme} />
            <OptionButton value="paper" current={preferences.theme} label="Paper" preview={<span className={styles.themePreview} style={{ background: "linear-gradient(135deg, #f5f5f5, #e8e8e8)" }} />} onSelect={applyTheme} />
            <OptionButton value="forest" current={preferences.theme} label="Forest" preview={<span className={styles.themePreview} style={{ background: "linear-gradient(135deg, #1a3a2a, #0d2018)" }} />} onSelect={applyTheme} />
          </div>
        </motion.div>

        <motion.div
          className={styles.subsection}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.25 }}
        >
          <div className={styles.subsectionHeader}>
            <div className={styles.optionHeader}>Density</div>
            <div className={styles.helper}>Control spacing and visual breathing room inside lists and panels.</div>
          </div>
          <div className={styles.optionRow}>
            <OptionButton value="compact" current={preferences.density} label="Compact" preview={<span className={styles.densityPreview}><span /><span /><span /></span>} onSelect={applyDensity} />
            <OptionButton value="comfortable" current={preferences.density} label="Comfortable" preview={<span className={styles.densityPreview}><span /><span /><span /></span>} onSelect={applyDensity} />
          </div>
        </motion.div>
      </motion.div>

      <motion.div
        className={styles.section}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.2 }}
      >
        <div className={styles.sectionHeader}>
          <div>
            <h2 className={styles.sectionTitle}>Calls and devices</h2>
            <p className={styles.sectionLead}>Pick the input route Cotton should favor when you jump into voice.</p>
          </div>
        </div>

        <motion.div
          className={styles.subsection}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.25 }}
        >
          <div className={styles.subsectionHeader}>
            <div className={styles.optionHeader}>Capture</div>
            <div className={styles.helper}>Choose a microphone now and keep it sticky across sessions.</div>
          </div>
          <label className={styles.row}>
            <span className={styles.label}>Preferred microphone</span>
            <motion.select
              className={styles.select}
              value={preferences.selectedInputDeviceId ?? ""}
              onChange={(event) => setSelectedInputDeviceId(event.target.value || null)}
              whileFocus={{ borderColor: "rgba(168, 85, 247, 0.4)" }}
            >
              <option value="">System default</option>
              {audioInputs.map((device) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Microphone ${device.deviceId.slice(0, 6)}`}</option>)}
            </motion.select>
          </label>
        </motion.div>
      </motion.div>

      <motion.div
        className={styles.section}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.25 }}
      >
        <div className={styles.sectionHeader}>
          <div>
            <h2 className={styles.sectionTitle}>Preferences</h2>
            <p className={styles.sectionLead}>Small behavioral toggles for notifications, message composition, and motion.</p>
          </div>
        </div>

        <motion.div
          className={styles.preferenceGrid}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
        >
          <ToggleRow
            label="Desktop notifications"
            description="Show native notifications when new messages arrive."
            enabled={preferences.desktopNotifications}
            onChange={(enabled) => void requestBrowserNotifications(enabled)}
          />
          <ToggleRow
            label="Message previews"
            description="Show last message text in the chat list and notifications."
            enabled={preferences.messagePreviews}
            onChange={setMessagePreviews}
          />
          <ToggleRow
            label="Presence visibility"
            description="Show online status and presence badges in direct chats."
            enabled={preferences.presenceVisibility}
            onChange={setPresenceVisibility}
          />
          <ToggleRow
            label="Reduced motion"
            description="Lower transitions and movement in the interface."
            enabled={preferences.reducedMotion}
            onChange={setReducedMotion}
          />
          <ToggleRow
            label="Enter sends"
            description="Send messages with Enter instead of adding a new line."
            enabled={preferences.enterToSend}
            onChange={setEnterToSend}
          />
        </motion.div>

        <motion.div
          className={styles.helper}
          style={{ marginTop: 20, textAlign: "center", letterSpacing: "0.18em", textTransform: "uppercase" }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.35 }}
        >
          Cotton {APP_VERSION}
        </motion.div>
      </motion.div>
    </motion.section>
  );
}