import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./SettingsPanel.module.scss";
import { updateProfile, uploadAvatar } from "../../api/auth";
import type { User } from "../../types/models";
import { prepareAvatarFile } from "../../utils/images";

interface SettingsPanelProps {
  token: string;
  user: User;
  onUserChange: (user: User) => void;
}

const toggles = [
  { label: "Desktop notifications", enabled: true },
  { label: "Message previews", enabled: true },
  { label: "Presence visibility", enabled: true },
];

function getProfileLabel(user: User) {
  return user.display_name || user.username;
}

export function SettingsPanel({ token, user, onUserChange }: SettingsPanelProps) {
  const [displayName, setDisplayName] = useState(user.display_name ?? "");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrl = useMemo(() => localPreviewUrl ?? user.avatar_url ?? null, [localPreviewUrl, user.avatar_url]);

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
        <div className={styles.switchRow}><span className={styles.label}>Theme</span><span className={styles.value}>Cotton Night</span></div>
        <div className={styles.switchRow}><span className={styles.label}>Density</span><span className={styles.value}>Dense</span></div>
      </div>
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Preferences</h2>
        {toggles.map((toggle) => (
          <div key={toggle.label} className={styles.switchRow}>
            <span className={styles.label}>{toggle.label}</span>
            <span className={`${styles.switch} ${toggle.enabled ? styles.switchOn : ""}`} />
          </div>
        ))}
      </div>
    </section>
  );
}
