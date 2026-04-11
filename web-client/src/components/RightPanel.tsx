import styles from "./RightPanel.module.scss";
import { SafeImage } from "./SafeImage";
import type { Room, User } from "../types/models";
import { resolveMediaUrl } from "../utils/media";

interface RightPanelProps {
  room: Room | null;
  user: User | null;
  voiceLabel?: string | null;
  onCloseUser?: () => void;
}

function profileLabel(user: User | null) {
  if (!user) return "No profile selected";
  return user.display_name || user.username;
}

export function RightPanel({ room, user, voiceLabel, onCloseUser }: RightPanelProps) {
  const avatarUrl = resolveMediaUrl(user?.avatar_url);

  return (
    <aside className={styles.panel}>
      <div className={styles.header}>
        <h2 className={styles.title}>{user ? "Profile" : "Context"}</h2>
        {user ? <button type="button" className={styles.close} onClick={onCloseUser}>Close</button> : null}
      </div>
      <div className={styles.body}>
        <div className={styles.section}>
          <div className={styles.sectionTitle}>Room</div>
          <div className={styles.card}>
            <div className={styles.primary}>{room?.name || "No room selected"}</div>
            <div className={styles.muted}>{room?.topic || "No topic configured"}</div>
            {voiceLabel ? <div className={styles.voiceBadge}>{voiceLabel}</div> : null}
          </div>
        </div>
        <div className={styles.section}>
          <div className={styles.sectionTitle}>User</div>
          <div className={styles.card}>
            <div className={styles.profileRow}>
              <div className={styles.avatar}>
                <SafeImage
                  className={styles.avatarImage}
                  src={avatarUrl ?? undefined}
                  alt={profileLabel(user)}
                  fallback={profileLabel(user).slice(0, 2).toUpperCase()}
                />
              </div>
              <div>
                <div className={styles.primary}>{profileLabel(user)}</div>
                {user ? <div className={styles.muted}>@{user.username}</div> : <div className={styles.muted}>Click any user in chat, thread or members list</div>}
              </div>
            </div>
            {user?.bio ? <div className={styles.bio}>{user.bio}</div> : null}
            {user?.email ? <div className={styles.metaLine}>{user.email}</div> : null}
          </div>
        </div>
      </div>
    </aside>
  );
}
