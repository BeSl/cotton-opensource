import styles from "./RightPanel.module.scss";
import type { Room, User } from "../types/models";

interface RightPanelProps {
  room: Room | null;
  user: User | null;
}

export function RightPanel({ room, user }: RightPanelProps) {
  return (
    <aside className={styles.panel}>
      <div className={styles.header}><h2 className={styles.title}>Context</h2></div>
      <div className={styles.body}>
        <div className={styles.section}>
          <div className={styles.sectionTitle}>Room</div>
          <div className={styles.card}>
            <div>{room?.name || "No room selected"}</div>
            <div className={styles.muted}>{room?.topic || "No topic configured"}</div>
          </div>
        </div>
        <div className={styles.section}>
          <div className={styles.sectionTitle}>Participants</div>
          <div className={styles.card}>
            <div>{user?.display_name || user?.username || "Current user"}</div>
            <div className={styles.muted}>online</div>
          </div>
        </div>
        <div className={styles.section}>
          <div className={styles.sectionTitle}>Media</div>
          <div className={styles.card}><div className={styles.muted}>Attachments and media indexes will appear here.</div></div>
        </div>
      </div>
    </aside>
  );
}
