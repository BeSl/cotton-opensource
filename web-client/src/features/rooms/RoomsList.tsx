import { useDeferredValue, useMemo, useState } from "react";
import styles from "./RoomsList.module.scss";
import { RoomListItem } from "./RoomListItem";
import { SafeImage } from "../../components/SafeImage";
import { SearchIcon } from "../../assets/icons";
import type { PresenceState, Room, User } from "../../types/models";
import { initials, resolveMediaUrl } from "../../utils/media";

interface RoomsListProps {
  rooms: Room[];
  selectedRoomId: string | null;
  loading: boolean;
  searchValue: string;
  searchUsers: User[];
  searchLoading: boolean;
  roomPresence: Record<string, PresenceState>;
  roomTyping: Record<string, string | null>;
  showMessagePreview?: boolean;
  activeServer: Room | null;
  onCreateGroup: () => void;
  onCreateServer: () => void;
  onSearchChange: (value: string) => void;
  onOpenUser: (user: User) => void;
  onSelectRoom: (roomId: string) => void;
}

type FilterMode = "all" | "unread";

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function getUserLabel(user: User) {
  return user.display_name || user.username;
}

export function RoomsList({
  rooms,
  selectedRoomId,
  loading,
  searchValue,
  searchUsers,
  searchLoading,
  roomPresence,
  roomTyping,
  showMessagePreview = true,
  activeServer,
  onCreateGroup,
  onCreateServer,
  onSearchChange,
  onOpenUser,
  onSelectRoom,
}: RoomsListProps) {
  const [filter, setFilter] = useState<FilterMode>("all");
  const deferredSearchValue = useDeferredValue(searchValue);

  const visibleRooms = useMemo(() => {
    return rooms.filter((room) => {
      const query = deferredSearchValue.trim().toLowerCase();
      const haystack = [
        room.name,
        room.topic ?? "",
        room.direct_user?.username ?? "",
        room.direct_user?.display_name ?? "",
        ...room.participants.map((participant) => `${participant.display_name ?? ""} ${participant.username}`),
      ]
        .join(" ")
        .toLowerCase();
      const matchesQuery = !query || haystack.includes(query);
      const matchesFilter = filter === "all" ? true : room.unread_count > 0;
      return matchesQuery && matchesFilter;
    });
  }, [deferredSearchValue, filter, rooms]);

  const textChannels = visibleRooms.filter((room) => room.room_kind === "server_text");
  const voiceChannels = visibleRooms.filter((room) => room.room_kind === "server_voice");
  const dmAndGroupRooms = visibleRooms.filter((room) => !["server_text", "server_voice"].includes(room.room_kind));
  const heading = activeServer ? activeServer.name : "Messages";

  return (
    <aside className={styles.panel}>
      <div className={styles.toolbar}>
        <div className={styles.toolbarTop}>
          <div>
            <h2 className={styles.title}>{heading}</h2>
            <div className={styles.subtitle}>{activeServer ? "Server channels" : "Directs, groups and channels"}</div>
          </div>
          <div className={styles.headerActions}>
            <button type="button" className={styles.createButton} onClick={onCreateGroup}>New chat</button>
            <button type="button" className={styles.createButtonSecondary} onClick={onCreateServer}>New server</button>
          </div>
        </div>
        {activeServer ? (
          <div className={styles.serverCard}>
            <div className={styles.serverAvatar}>
              <SafeImage
                className={styles.serverAvatarImage}
                src={resolveMediaUrl(activeServer.icon_url) ?? undefined}
                alt={activeServer.name}
                fallback={initials(activeServer.name)}
              />
            </div>
            <div className={styles.serverMeta}>
              <div className={styles.serverName}>{activeServer.name}</div>
              <div className={styles.serverTopic}>{activeServer.topic || "Collaborative workspace"}</div>
            </div>
          </div>
        ) : null}
        <div className={styles.searchWrap}>
          <SearchIcon width={15} height={15} className={styles.searchIcon} />
          <input className={styles.search} placeholder="Search chats or people" value={searchValue} onChange={(event) => onSearchChange(event.target.value)} />
        </div>
        <div className={styles.filters}>
          <button type="button" className={`${styles.filter} ${filter === "all" ? styles.filterActive : ""}`} onClick={() => setFilter("all")}>All</button>
          <button type="button" className={`${styles.filter} ${filter === "unread" ? styles.filterActive : ""}`} onClick={() => setFilter("unread")}>Unread</button>
        </div>
      </div>
      <div className={styles.list}>
        {searchValue.trim().length >= 2 ? (
          <div className={styles.section}>
            <div className={styles.sectionLabel}>People</div>
            {searchLoading ? <div className={styles.empty}>Searching people...</div> : null}
            {!searchLoading && searchUsers.length === 0 ? <div className={styles.empty}>No people found.</div> : null}
            {!searchLoading ? searchUsers.map((user) => (
              <button key={user.id} type="button" className={styles.userResult} onClick={() => onOpenUser(user)}>
                <div className={styles.userAvatar}>
                  <SafeImage
                    className={styles.userAvatarImage}
                    src={resolveMediaUrl(user.avatar_url) ?? undefined}
                    alt={getUserLabel(user)}
                    fallback={getUserLabel(user).slice(0, 2).toUpperCase()}
                  />
                </div>
                <div className={styles.userMetaWrap}>
                  <div className={styles.userName}>{getUserLabel(user)}</div>
                  <div className={styles.userMeta}>@{user.username}</div>
                </div>
                <div className={styles.userAction}>Open profile</div>
              </button>
            )) : null}
          </div>
        ) : null}
        {loading ? (
          <>
            <div className={styles.skeleton} />
            <div className={styles.skeleton} />
            <div className={styles.skeleton} />
          </>
        ) : null}
        {!loading && activeServer && textChannels.length > 0 ? <div className={styles.sectionLabel}>Text channels</div> : null}
        {!loading ? textChannels.map((room) => (
          <RoomListItem
            key={room.id}
            room={room}
            active={selectedRoomId === room.id}
            preview={showMessagePreview ? room.last_message?.content || room.topic || "No messages yet" : room.topic || "Channel updated"}
            timeLabel={formatTime(room.last_message?.created_at || room.updated_at)}
            unreadCount={selectedRoomId === room.id ? 0 : room.unread_count}
            hasUnread={selectedRoomId !== room.id && room.unread_count > 0}
            presence={room.direct_user ? roomPresence[room.direct_user.id] : undefined}
            typingLabel={roomTyping[room.id] ?? null}
            onClick={() => onSelectRoom(room.id)}
          />
        )) : null}
        {!loading && activeServer && voiceChannels.length > 0 ? <div className={styles.sectionLabel}>Voice channels</div> : null}
        {!loading ? voiceChannels.map((room) => (
          <RoomListItem
            key={room.id}
            room={room}
            active={selectedRoomId === room.id}
            preview={room.topic || "Join voice room"}
            timeLabel={formatTime(room.updated_at)}
            unreadCount={0}
            hasUnread={false}
            typingLabel={null}
            onClick={() => onSelectRoom(room.id)}
          />
        )) : null}
        {!loading && dmAndGroupRooms.length > 0 ? <div className={styles.sectionLabel}>{activeServer ? "Other rooms" : "Conversations"}</div> : null}
        {!loading ? dmAndGroupRooms.map((room) => (
          <RoomListItem
            key={room.id}
            room={room}
            active={selectedRoomId === room.id}
            preview={showMessagePreview ? room.last_message?.content || room.topic || "No messages yet" : room.topic || "Chat updated"}
            timeLabel={formatTime(room.last_message?.created_at || room.updated_at)}
            unreadCount={selectedRoomId === room.id ? 0 : room.unread_count}
            hasUnread={selectedRoomId !== room.id && room.unread_count > 0}
            presence={room.direct_user ? roomPresence[room.direct_user.id] : undefined}
            typingLabel={roomTyping[room.id] ?? null}
            onClick={() => onSelectRoom(room.id)}
          />
        )) : null}
        {!loading && visibleRooms.length === 0 ? <div className={styles.empty}>No chats found.</div> : null}
      </div>
    </aside>
  );
}
