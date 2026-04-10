import styles from "./RoomListItem.module.scss";
import { SafeImage } from "../../components/SafeImage";
import type { PresenceState, Room } from "../../types/models";
import { HashtagIcon, VolumeIcon } from "../../assets/icons";
import { initials, resolveMediaUrl } from "../../utils/media";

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

export function RoomListItem({ room, active, preview, timeLabel, unreadCount, hasUnread, presence, typingLabel, onClick }: RoomListItemProps) {
  const avatarUrl = resolveMediaUrl(room.direct_user?.avatar_url || room.icon_url);
  const isVoice = room.room_kind === "server_voice";

  return (
    <button type="button" className={`${styles.item} ${active ? styles.itemActive : ""} ${hasUnread ? styles.itemUnread : ""}`} onClick={onClick}>
      <div className={styles.avatar}>
        <SafeImage className={styles.avatarImage} src={avatarUrl ?? undefined} alt={room.name} fallback={initials(room.name)} />
        {room.is_direct ? <span className={`${styles.presenceDot} ${presence === "online" ? styles.presenceOnline : styles.presenceOffline}`} /> : null}
      </div>
      <div className={styles.body}>
        <div className={styles.row}>
          <div className={styles.name}>
            {room.room_kind === "server_text" ? <HashtagIcon width={12} height={12} /> : null}
            {isVoice ? <VolumeIcon width={12} height={12} /> : null}
            <span>{room.name}</span>
          </div>
        </div>
        <div className={`${styles.preview} ${hasUnread ? styles.previewUnread : ""} ${typingLabel ? styles.previewTyping : ""}`}>{typingLabel || preview}</div>
      </div>
      <div className={styles.meta}>
        <div className={styles.time}>{timeLabel}</div>
        {unreadCount > 0 ? <div className={styles.badge}>{unreadCount}</div> : null}
      </div>
    </button>
  );
}
