import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./SettingsPanel.module.scss";
import { updateProfile, uploadAvatar } from "../../api/auth";
import { toFriendlyError } from "../../api/client";
import type { AppDensity, AppTheme, User } from "../../types/models";
import { prepareAvatarFile } from "../../utils/images";
import { useAppStore } from "../../store/useAppStore";
import { resolveMediaUrl } from "../../utils/media";

interface SettingsPanelProps {
  token: string;
  user: User;
  onUserChange: (user: User) => void;
}

function getProfileLabel(user: User) {
  return user.display_name || user.username;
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
    <button type="button" className={styles.toggleRow} onClick={() => onChange(!enabled)} aria-pressed={enabled}>
      <div className={styles.toggleMeta}>
        <span className={styles.label}>{label}</span>
        <span className={styles.helper}>{description}</span>
      </div>
      <span className={`${styles.switch} ${enabled ? styles.switchOn : ""}`} />
    </button>
  );
}

function OptionButton<T extends string>({
  value,
  current,
  label,
  onSelect,
}: {
  value: T;
  current: T;
  label: string;
  onSelect: (value: T) => void;
}) {
  return (
    <button type="button" className={`${styles.option} ${current === value ? styles.optionActive : ""}`} onClick={() => onSelect(value)}>
      {label}
    </button>
  );
}

export function SettingsPanel({ token, user, onUserChange }: SettingsPanelProps) {
  const [displayName, setDisplayName] = useState(user.display_name ?? "");
  const [bio, setBio] = useState(user.bio ?? "");
  const [accentColor, setAccentColor] = useState(user.accent_color ?? "#7c8cff");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrl = useMemo(() => localPreviewUrl ?? resolveMediaUrl(user.avatar_url) ?? null, [localPreviewUrl, user.avatar_url]);

  const preferences = useAppStore((state) => state.preferences);
  const setTheme = useAppStore((state) => state.setTheme);
  const setDensity = useAppStore((state) => state.setDensity);
  const setDesktopNotifications = useAppStore((state) => state.setDesktopNotifications);
  const setMessagePreviews = useAppStore((state) => state.setMessagePreviews);
  const setPresenceVisibility = useAppStore((state) => state.setPresenceVisibility);
  const setReducedMotion = useAppStore((state) => state.setReducedMotion);
  const setEnterToSend = useAppStore((state) => state.setEnterToSend);
  const setSelectedInputDeviceId = useAppStore((state) => state.setSelectedInputDeviceId);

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
      const nextUser = await updateProfile(token, {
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
      const nextUser = await uploadAvatar(token, processed);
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

  return (
    <section className={styles.panel}>
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Profile</h2>
        <div className={styles.profileRow}>
          <div className={styles.avatar} style={{ boxShadow: `0 0 0 3px ${accentColor}22, 0 20px 40px ${accentColor}26` }}>
            {previewUrl ? <img className={styles.avatarImage} src={previewUrl} alt={getProfileLabel(user)} /> : getProfileLabel(user).slice(0, 2).toUpperCase()}
          </div>
          <div className={styles.profileMeta}>
            <div className={styles.profileName}>{getProfileLabel(user)}</div>
            <div className={styles.value}>@{user.username}</div>
            {localPreviewUrl ? <div className={styles.previewHint}>Preview before upload</div> : null}
          </div>
          <button type="button" className={styles.saveButton} disabled={uploading} onClick={() => fileInputRef.current?.click()}>
            {uploading ? "Uploading..." : "Choose photo"}
          </button>
          <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => void handleFileChange(event.target.files?.[0] ?? null)} />
        </div>
        <div className={styles.row}><div className={styles.label}>Email</div><div className={styles.value}>{user.email}</div></div>
        <label className={styles.row}>
          <span className={styles.label}>Display name</span>
          <input className={styles.input} value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="How people see you" />
        </label>
        <label className={styles.row}>
          <span className={styles.label}>Bio</span>
          <textarea className={styles.textarea} value={bio} onChange={(event) => setBio(event.target.value)} placeholder="A short intro for your profile card" />
        </label>
        <label className={styles.row}>
          <span className={styles.label}>Accent color</span>
          <div className={styles.colorRow}>
            <input className={styles.colorPicker} type="color" value={accentColor} onChange={(event) => setAccentColor(event.target.value)} />
            <input className={styles.input} value={accentColor} onChange={(event) => setAccentColor(event.target.value)} />
          </div>
        </label>
        <div className={styles.actions}>
          <button type="button" className={styles.saveButton} disabled={saving} onClick={() => void handleSave()}>
            {saving ? "Saving..." : "Save profile"}
          </button>
          {status ? <div className={styles.status}>{status}</div> : null}
        </div>
      </div>
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Appearance</h2>
        <div className={styles.optionGroup}>
          <div className={styles.optionHeader}>Theme</div>
          <div className={styles.optionRow}>
            <OptionButton value="night" current={preferences.theme} label="Night" onSelect={applyTheme} />
            <OptionButton value="dusk" current={preferences.theme} label="Dusk" onSelect={applyTheme} />
            <OptionButton value="paper" current={preferences.theme} label="Paper" onSelect={applyTheme} />
            <OptionButton value="forest" current={preferences.theme} label="Forest" onSelect={applyTheme} />
          </div>
        </div>
        <div className={styles.optionGroup}>
          <div className={styles.optionHeader}>Density</div>
          <div className={styles.optionRow}>
            <OptionButton value="compact" current={preferences.density} label="Compact" onSelect={applyDensity} />
            <OptionButton value="comfortable" current={preferences.density} label="Comfortable" onSelect={applyDensity} />
          </div>
        </div>
      </div>
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Calls and devices</h2>
        <label className={styles.row}>
          <span className={styles.label}>Preferred microphone</span>
          <select className={styles.select} value={preferences.selectedInputDeviceId ?? ""} onChange={(event) => setSelectedInputDeviceId(event.target.value || null)}>
            <option value="">System default</option>
            {audioInputs.map((device) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Microphone ${device.deviceId.slice(0, 6)}`}</option>)}
          </select>
        </label>
      </div>
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Preferences</h2>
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
      </div>
    </section>
  );
}
