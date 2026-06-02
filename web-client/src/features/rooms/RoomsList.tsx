import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./RoomsList.module.scss";
import { RoomListItem } from "./RoomListItem";
import { SafeImage } from "../../components/SafeImage";
import { backend } from "../../services/backend";
import { HashtagIcon, SearchIcon, VolumeIcon, ShieldIcon, PlusIcon } from "../../assets/icons";
import { resolveMediaUrl } from "../../utils/media";
import type { PresenceState, Room, User } from "../../types/models";
import { useServerRolesStore } from "../../store/useServerRolesStore";

interface RoomsListProps {
  token: string;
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
  onStartDirect: (userId: string) => void;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function RoomsList({
  token,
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
  onStartDirect,
  onCreateChannel,
  onOpenRoleManager,
  currentUserId,
}: RoomsListProps & { onCreateChannel?: () => void; onOpenRoleManager?: () => void; currentUserId?: string }) {
  const [userResults, setUserResults] = useState<User[]>([]);
  const [searching, setSearching] = useState(false);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (searchValue.trim().length < 2) {
      setUserResults([]);
      setSearching(false);
      return;
    }

    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

    searchTimerRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const users = await backend.getUsers(token, searchValue);
        setUserResults(users);
      } catch {
        setUserResults([]);
      } finally {
        setSearching(false);
      }
    }, 220);

    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [searchValue, token]);

  const filteredRooms = useMemo(() => {
    if (!searchValue.trim()) return rooms;
    const q = searchValue.toLowerCase();
    return rooms.filter((room) => {
      const nameMatch = room.name?.toLowerCase().includes(q);
      const topicMatch = room.topic?.toLowerCase().includes(q);
      const directUserMatch = room.direct_user?.username?.toLowerCase().includes(q) || room.direct_user?.display_name?.toLowerCase().includes(q);
      return nameMatch || topicMatch || directUserMatch;
    });
  }, [rooms, searchValue]);

  const rolesByServer = useServerRolesStore((state) => state.rolesByServer);
  const memberRolesByServer = useServerRolesStore((state) => state.memberRolesByServer);
  const textChannels = filteredRooms.filter((room) => room.room_kind === "server_text");
  const voiceChannels = filteredRooms.filter((room) => room.room_kind === "server_voice");
  const dmAndGroupRooms = filteredRooms.filter((room) => !["server_text", "server_voice", "server"].includes(room.room_kind));
  const isSearching = searchValue.trim().length >= 2;

  const serverRoles = activeServer ? (rolesByServer[activeServer.id] || []) : [];
  const serverMemberRoles = activeServer ? (memberRolesByServer[activeServer.id] || {}) : {};
  const sortedServerRoles = [...serverRoles].sort((a, b) => b.position - a.position);

  return (
    <aside className={styles.panel}>
      <div className={styles.toolbar}>
        <div className={styles.toolbarTop}>
          {activeServer ? null : <h2 className={styles.title}>Messages</h2>}
          {!activeServer && <div className={styles.headerActions}><button type="button" className={styles.createButton} onClick={onCreateGroup}>New</button><button type="button" className={styles.createButtonSecondary} onClick={onCreateServer}>Server</button></div>}
        </div>
        {activeServer ? (
          <div className={styles.serverHeader}>
            <div className={styles.serverAvatar}>
              <SafeImage src={resolveMediaUrl(activeServer.icon_url) ?? undefined} alt={activeServer.name} fallback={activeServer.name.slice(0, 2).toUpperCase()} />
            </div>
            <div className={styles.serverHeaderInfo}>
              <div className={styles.serverName}>{activeServer.name}</div>
              <div className={styles.serverTopic}>{activeServer.topic || "Workspace"}</div>
            </div>
            {activeServer.creator_id === currentUserId ? (
              <div className={styles.serverActions}>
                <button type="button" className={styles.serverActionButton} onClick={onOpenRoleManager} title="Roles & permissions">
                  <ShieldIcon width={14} height={14} />
                </button>
                <button type="button" className={styles.serverActionButton} onClick={onCreateChannel} title="Create channel">
                  <PlusIcon width={14} height={14} />
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
        <div className={styles.searchWrap}>
          <SearchIcon width={14} height={14} className={styles.searchIcon} />
          <input className={styles.search} placeholder={activeServer ? "Search channels..." : "Search chats, people..."} value={searchValue} onChange={(e) => onSearchChange(e.target.value)} />
        </div>
      </div>
      <div className={styles.list}>
        {loading ? <div className={styles.skeleton} /> : null}

        {isSearching && userResults.length > 0 ? (
          <div className={styles.section}>
            <div className={styles.sectionLabel}>People</div>
            {userResults.map((user) => (
              <button
                key={user.id}
                type="button"
                className={styles.userRow}
                onClick={() => onStartDirect(user.id)}
              >
                <div className={styles.userAvatar}>
                  <SafeImage
                    src={resolveMediaUrl(user.avatar_url) ?? undefined}
                    alt={user.display_name || user.username}
                    fallback={(user.display_name || user.username).slice(0, 2).toUpperCase()}
                  />
                </div>
                <div className={styles.userBody}>
                  <div className={styles.userName}>{user.display_name || user.username}</div>
                  <div className={styles.userMeta}>@{user.username}</div>
                </div>
              </button>
            ))}
          </div>
        ) : null}

        {isSearching && searching ? <div className={styles.empty}>Searching...</div> : null}

        {textChannels.length > 0 && (
          <div className={styles.section}>
            <div className={styles.sectionLabel}>
              <HashtagIcon width={10} height={10} />
              Text channels
            </div>
            {textChannels.map((room) => (
              <RoomListItem
                key={room.id}
                room={room}
                compact
                active={selectedRoomId === room.id}
                preview={showMessagePreview ? room.last_message?.content || room.topic || "No messages" : room.topic || ""}
                timeLabel={formatTime(room.last_message?.created_at || room.updated_at)}
                unreadCount={room.unread_count}
                hasUnread={room.unread_count > 0}
                typingLabel={roomTyping[room.id] ?? null}
                onClick={() => onSelectRoom(room.id)}
              />
            ))}
          </div>
        )}

        {voiceChannels.length > 0 && (
          <div className={styles.section}>
            <div className={styles.sectionLabel}>
              <VolumeIcon width={10} height={10} />
              Voice
            </div>
            {voiceChannels.map((room) => (
              <RoomListItem
                key={room.id}
                room={room}
                compact
                active={selectedRoomId === room.id}
                preview={room.topic || `${room.participants?.length || 0} members`}
                timeLabel=""
                unreadCount={0}
                hasUnread={false}
                onClick={() => onSelectRoom(room.id)}
              />
            ))}
          </div>
        )}

        {activeServer && !isSearching && sortedServerRoles.map((role) => {
          const roleMembers = (activeServer.participants || []).filter((p) => serverMemberRoles[p.id] === role.id);
          if (roleMembers.length === 0) return null;
          return (
            <div key={role.id} className={styles.section}>
              <div className={styles.sectionLabel}>
                <span className={styles.roleSectionDot} style={{ background: role.color || "var(--text-muted)" }} />
                {role.name} &mdash; {roleMembers.length}
              </div>
              {roleMembers.map((member) => (
                <button key={member.id} type="button" className={styles.userRow} onClick={() => onStartDirect(member.id)}>
                  <div className={styles.userAvatar}>
                    <SafeImage
                      src={resolveMediaUrl(member.avatar_url) ?? undefined}
                      alt={member.display_name || member.username}
                      fallback={(member.display_name || member.username).slice(0, 2).toUpperCase()}
                    />
                  </div>
                  <div className={styles.userBody}>
                    <div className={styles.userName} style={{ color: role.color || undefined }}>
                      {member.display_name || member.username}
                    </div>
                    <div className={styles.userMeta}>@{member.username}</div>
                  </div>
                </button>
              ))}
            </div>
          );
        })}

        {dmAndGroupRooms.length > 0 && (
          <div className={styles.section}>
            {!activeServer && <div className={styles.sectionLabel}>Direct messages</div>}
            {dmAndGroupRooms.map((room) => (
              <RoomListItem
                key={room.id}
                room={room}
                active={selectedRoomId === room.id}
                preview={showMessagePreview ? room.last_message?.content || room.topic || "No messages" : room.topic || ""}
                timeLabel={formatTime(room.last_message?.created_at || room.updated_at)}
                unreadCount={room.unread_count}
                hasUnread={room.unread_count > 0}
                presence={room.direct_user ? roomPresence[room.direct_user.id] : undefined}
                typingLabel={roomTyping[room.id] ?? null}
                onClick={() => onSelectRoom(room.id)}
              />
            ))}
          </div>
        )}

        {!loading && !isSearching && filteredRooms.length === 0 ? <div className={styles.empty}>No chats yet</div> : null}
        {isSearching && !searching && textChannels.length === 0 && voiceChannels.length === 0 && dmAndGroupRooms.length === 0 && userResults.length === 0 ? <div className={styles.empty}>Nothing found</div> : null}
      </div>
    </aside>
  );
}