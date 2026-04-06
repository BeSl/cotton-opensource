import styles from "./RoomListItem.module.scss";
import type { PresenceState, Room } from "../../types/models";

interface RoomListItemProps {
  room: Room;
  active: boolean;
  preview: string;
  timeLabel: string;
  unreadCount: number;
  hasUnread: boolean;
  presence?: PresenceState;
  typingLabel?: string | null;
  onClick: () => void;
}

function getInitials(name: string) {
  return name.split(/\s+/).map((part) => part[0]?.toUpperCase()).slice(0, 2).join("");
}

export function RoomListItem({ room, active, preview, timeLabel, unreadCount, hasUnread, presence, typingLabel, onClick }: RoomListItemProps) {
  return (
    <button type="button" className={`${styles.item} ${active ? styles.itemActive : ""} ${hasUnread ? styles.itemUnread : ""}`} onClick={onClick}>
      <div className={styles.avatar}>
        {room.direct_user?.avatar_url ? (
          <img className={styles.avatarImage} src={room.direct_user.avatar_url} alt={room.name} />
        ) : (
          getInitials(room.name)
        )}
        {room.is_direct ? <span className={`${styles.presenceDot} ${presence === "online" ? styles.presenceOnline : styles.presenceOffline}`} /> : null}
      </div>
      <div className={styles.body}>
        <div className={styles.row}><div className={styles.name}>{room.name}</div></div>
        <div className={`${styles.preview} ${hasUnread ? styles.previewUnread : ""} ${typingLabel ? styles.previewTyping : ""}`}>{typingLabel || preview}</div>
      </div>
      <div className={styles.meta}>
        <div className={styles.time}>{timeLabel}</div>
        {unreadCount > 0 ? <div className={styles.badge}>{unreadCount}</div> : null}
      </div>
    </button>
  );
}
