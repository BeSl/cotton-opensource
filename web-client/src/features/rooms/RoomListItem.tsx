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
  compact?: boolean;
  presence?: PresenceState;
  typingLabel?: string | null;
  onClick: () => void;
}

export function RoomListItem({ room, active, preview, timeLabel, unreadCount, hasUnread, compact, presence, typingLabel, onClick }: RoomListItemProps) {
  const avatarUrl = resolveMediaUrl(room.direct_user?.avatar_url || room.icon_url);
  const isVoice = room.room_kind === "server_voice";

  if (compact) {
    return (
      <button type="button" className={`${styles.compact} ${active ? styles.compactActive : ""} ${hasUnread ? styles.compactUnread : ""}`} onClick={onClick}>
        <div className={styles.compactIcon}>
          {isVoice ? <VolumeIcon width={14} height={14} /> : <HashtagIcon width={14} height={14} />}
        </div>
        <div className={styles.compactName}>{room.name}</div>
        {unreadCount > 0 && <div className={styles.compactBadge}>{unreadCount}</div>}
      </button>
    );
  }

  return (
    <button type="button" className={`${styles.item} ${active ? styles.itemActive : ""} ${hasUnread ? styles.itemUnread : ""}`} onClick={onClick}>
      <div className={styles.avatar}>
        <SafeImage src={avatarUrl ?? undefined} alt={room.name} fallback={initials(room.name)} />
        {room.is_direct && <span className={`${styles.presenceDot} ${presence === "online" ? styles.presenceOnline : styles.presenceOffline}`} />}
      </div>
      <div className={styles.body}>
        <div className={styles.row}>
          <div className={styles.name}>
            <span>{room.name}</span>
          </div>
          <div className={styles.time}>{timeLabel}</div>
        </div>
        <div className={`${styles.preview} ${hasUnread ? styles.previewUnread : ""} ${typingLabel ? styles.previewTyping : ""}`}>{typingLabel || preview}</div>
      </div>
      {unreadCount > 0 && <div className={styles.badge}>{unreadCount}</div>}
    </button>
  );
}