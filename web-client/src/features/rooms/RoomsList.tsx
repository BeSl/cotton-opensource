import styles from "./RoomsList.module.scss";
import { RoomListItem } from "./RoomListItem";
import { SafeImage } from "../../components/SafeImage";
import { SearchIcon } from "../../assets/icons";
import type { PresenceState, Room } from "../../types/models";
import { initials, resolveMediaUrl } from "../../utils/media";

interface RoomsListProps {
  rooms: Room[];
  selectedRoomId: string | null;
  loading: boolean;
  searchValue: string;
  roomPresence: Record<string, PresenceState>;
  roomTyping: Record<string, string | null>;
  showMessagePreview?: boolean;
  activeServer: Room | null;
  onCreateGroup: () => void;
  onCreateServer: () => void;
  onSearchChange: (value: string) => void;
  onSelectRoom: (roomId: string) => void;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function RoomsList({
  rooms,
  selectedRoomId,
  loading,
  searchValue,
  roomPresence,
  roomTyping,
  showMessagePreview = true,
  activeServer,
  onCreateGroup,
  onCreateServer,
  onSearchChange,
  onSelectRoom,
}: RoomsListProps) {
  const textChannels = rooms.filter((room) => room.room_kind === "server_text");
  const dmAndGroupRooms = rooms.filter((room) => !["server_text", "server_voice"].includes(room.room_kind));
  const heading = activeServer ? activeServer.name : "Messages";

  return (
    <aside className={styles.panel}>
      <div className={styles.toolbar}>
        <div className={styles.toolbarTop}>
          <div>
            <h2 className={styles.title}>{heading}</h2>
            <div className={styles.subtitle}>{activeServer ? "Channels" : "Chats & messages"}</div>
          </div>
          <div className={styles.headerActions}>
            <button type="button" className={styles.createButton} onClick={onCreateGroup}>New</button>
            <button type="button" className={styles.createButtonSecondary} onClick={onCreateServer}>Server</button>
          </div>
        </div>
        {activeServer ? (
          <div className={styles.serverCard}>
            <div className={styles.serverAvatar}>
              <SafeImage src={resolveMediaUrl(activeServer.icon_url) ?? undefined} alt={activeServer.name} fallback={initials(activeServer.name)} />
            </div>
            <div className={styles.serverMeta}>
              <div className={styles.serverName}>{activeServer.name}</div>
              <div className={styles.serverTopic}>{activeServer.topic || "Workspace"}</div>
            </div>
          </div>
        ) : null}
        <div className={styles.searchWrap}>
          <SearchIcon width={14} height={14} className={styles.searchIcon} />
          <input className={styles.search} placeholder="Search..." value={searchValue} onChange={(e) => onSearchChange(e.target.value)} />
        </div>
      </div>
      <div className={styles.list}>
        {loading ? <div className={styles.skeleton} /> : null}
        {!loading && textChannels.map((room) => (
          <RoomListItem
            key={room.id}
            room={room}
            active={selectedRoomId === room.id}
            preview={showMessagePreview ? room.last_message?.content || room.topic || "No messages" : room.topic || "Channel"}
            timeLabel={formatTime(room.last_message?.created_at || room.updated_at)}
            unreadCount={room.unread_count}
            hasUnread={room.unread_count > 0}
            presence={room.direct_user ? roomPresence[room.direct_user.id] : undefined}
            typingLabel={roomTyping[room.id] ?? null}
            onClick={() => onSelectRoom(room.id)}
          />
        ))}
        {!loading && dmAndGroupRooms.map((room) => (
          <RoomListItem
            key={room.id}
            room={room}
            active={selectedRoomId === room.id}
            preview={showMessagePreview ? room.last_message?.content || room.topic || "No messages" : room.topic || "Chat"}
            timeLabel={formatTime(room.last_message?.created_at || room.updated_at)}
            unreadCount={room.unread_count}
            hasUnread={room.unread_count > 0}
            presence={room.direct_user ? roomPresence[room.direct_user.id] : undefined}
            typingLabel={roomTyping[room.id] ?? null}
            onClick={() => onSelectRoom(room.id)}
          />
        ))}
        {!loading && rooms.length === 0 ? <div className={styles.empty}>No chats</div> : null}
      </div>
    </aside>
  );
}