import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./SettingsPanel.module.scss";
import { updateProfile, uploadAvatar } from "../../api/auth";
import type { AppDensity, AppTheme, User } from "../../types/models";
import { prepareAvatarFile } from "../../utils/images";
import { useAppStore } from "../../store/useAppStore";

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
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrl = useMemo(() => localPreviewUrl ?? user.avatar_url ?? null, [localPreviewUrl, user.avatar_url]);

  const preferences = useAppStore((state) => state.preferences);
  const setTheme = useAppStore((state) => state.setTheme);
  const setDensity = useAppStore((state) => state.setDensity);
  const setDesktopNotifications = useAppStore((state) => state.setDesktopNotifications);
  const setMessagePreviews = useAppStore((state) => state.setMessagePreviews);
  const setPresenceVisibility = useAppStore((state) => state.setPresenceVisibility);

  useEffect(() => {
    setDisplayName(user.display_name ?? "");
  }, [user.display_name]);

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  async function handleSave() {
    setSaving(true);
    setStatus(null);

    try {
      const nextUser = await updateProfile(token, {
        display_name: displayName.trim() || null,
      });
      onUserChange(nextUser);
      setStatus("Profile updated");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to update profile");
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
      setStatus(error instanceof Error ? error.message : "Failed to upload avatar");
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
    setStatus(`Theme changed to ${theme === "night" ? "Cotton Night" : "Cotton Dusk"}`);
  }

  function applyDensity(density: AppDensity) {
    setDensity(density);
    setStatus(`Density set to ${density === "compact" ? "compact" : "comfortable"}`);
  }

  return (
    <section className={styles.panel}>
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Profile</h2>
        <div className={styles.profileRow}>
          <div className={styles.avatar}>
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
            <OptionButton value="night" current={preferences.theme} label="Cotton Night" onSelect={applyTheme} />
            <OptionButton value="dusk" current={preferences.theme} label="Cotton Dusk" onSelect={applyTheme} />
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
      </div>
    </section>
  );
}
