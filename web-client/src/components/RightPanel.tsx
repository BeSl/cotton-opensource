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

export function RightPanel({ user }: RightPanelProps) {
  if (!user) return null;

  const avatarUrl = resolveMediaUrl(user.avatar_url);
  const userLabel = user.display_name || user.username;

  return (
    <aside className={styles.panel}>
      <div className={styles.body}>
        <div className={styles.profileRow}>
          <div className={styles.avatar}>
            <SafeImage src={avatarUrl ?? undefined} alt={userLabel} fallback={userLabel.slice(0, 2).toUpperCase()} />
          </div>
          <div>
            <div className={styles.name}>{userLabel}</div>
            <div className={styles.username}>@{user.username}</div>
          </div>
        </div>
        {user.bio && <div className={styles.bio}>{user.bio}</div>}
        {user.email && <div className={styles.email}>{user.email}</div>}
      </div>
    </aside>
  );
}