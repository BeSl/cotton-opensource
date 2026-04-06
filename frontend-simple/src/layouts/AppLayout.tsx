import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import styles from "./AppLayout.module.scss";
import { Sidebar, type AppSection } from "../components/Sidebar";
import { SettingsPanel } from "../features/settings/SettingsPanel";
import { RoomsList } from "../features/rooms/RoomsList";
import { EditChatModal } from "../features/rooms/EditChatModal";
import { NewChatModal } from "../features/rooms/NewChatModal";
import { MessageItem } from "../features/messages/MessageItem";
import { MessageComposer } from "../features/messages/MessageComposer";
import { useWebSocket } from "../hooks/useWebSocket";
import { API_BASE_URL } from "../api/client";
import { createDirectRoom, getRoom, getRooms } from "../api/rooms";
import { getMessagesPage, markMessagesDelivered, markMessagesRead, sendMessage } from "../api/messages";
import { getUsers } from "../api/users";
import { useAppStore } from "../store/useAppStore";
import type {
  Message,
  MessageReceiptSummary,
  PresenceEvent,
  PresenceState,
  Room,
  RoomMemberProfile,
  TypingEvent,
  User,
  WsEvent,
} from "../types/models";
import { InfoIcon, LogoutIcon } from "../assets/icons";

type SocketStatus = "connecting" | "connected" | "reconnecting" | "offline";
type TimelineEntry =
  | { kind: "date"; key: string; label: string }
  | { kind: "message"; key: string; message: Message; showSender: boolean };

const PAGE_SIZE = 40;
const DATE_ENTRY_HEIGHT = 42;
const MESSAGE_ENTRY_HEIGHT = 92;
const VIRTUAL_OVERSCAN = 10;

function sortChats(items: Room[]) {
  return [...items].sort((a, b) => {
    const aTime = a.last_message?.created_at || a.updated_at;
    const bTime = b.last_message?.created_at || b.updated_at;
    return new Date(bTime).getTime() - new Date(aTime).getTime();
  });
}

function upsertMessage(list: Message[], message: Message) {
  if (list.some((item) => item.id === message.id)) {
    return list.map((item) => (item.id === message.id ? message : item));
  }
  return [...list, message].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
}

function mergeMessages(current: Message[], next: Message[]) {
  const map = new Map(current.map((message) => [message.id, message]));
  next.forEach((message) => map.set(message.id, message));
  return [...map.values()].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
}

function withReceipt(message: Message, receipt: MessageReceiptSummary) {
  return { ...message, receipts: receipt };
}

function mergeRoom(current: Room, next: Room) {
  return {
    ...current,
    ...next,
    direct_user: next.direct_user ?? current.direct_user ?? null,
    participants: next.participants.length ? next.participants : current.participants,
    last_message: next.last_message ?? current.last_message ?? null,
  };
}

function getRoomLabel(room: Room, currentUserId: string, presenceState?: PresenceState) {
  if (room.is_direct) {
    const otherUser = room.direct_user ?? room.participants.find((participant) => participant.id !== currentUserId) ?? null;
    return {
      title: otherUser?.display_name || otherUser?.username || room.name,
      subtitle: otherUser ? `@${otherUser.username}` : "Direct chat",
      meta: presenceState === "online" ? "Online" : "Direct chat",
      heroUser: otherUser,
    };
  }

  return {
    title: room.name,
    subtitle: room.topic || "Private group conversation",
    meta: `${room.participants.length} members`,
    heroUser: null,
  };
}

function getParticipantInitials(participant: RoomMemberProfile) {
  return (participant.display_name || participant.username).slice(0, 2).toUpperCase();
}

function formatDayLabel(iso: string) {
  const date = new Date(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((today - target) / 86400000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return date.toLocaleDateString([], { day: "numeric", month: "long" });
}

function buildTimeline(messages: Message[]): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  let lastDay = "";

  messages.forEach((message, index) => {
    const dayLabel = formatDayLabel(message.created_at);
    if (dayLabel !== lastDay) {
      entries.push({ kind: "date", key: `date-${message.id}`, label: dayLabel });
      lastDay = dayLabel;
    }

    entries.push({
      kind: "message",
      key: message.id,
      message,
      showSender: index === 0 || messages[index - 1]?.sender_id !== message.sender_id,
    });
  });

  return entries;
}

function getTypingLabel(room: Room | null, userId: string, users: Map<string, User>, typingUsers: string[]) {
  if (!room || typingUsers.length === 0) return null;

  const names = typingUsers
    .filter((id) => id !== userId)
    .map((id) => {
      const directMatch = room.participants.find((participant) => participant.id === id) ?? room.direct_user ?? null;
      const profile = directMatch ?? users.get(id) ?? null;
      return profile?.display_name || profile?.username || "Someone";
    });

  if (names.length === 0) return null;
  if (names.length === 1) return `${names[0]} is typing...`;
  return `${names.slice(0, 2).join(", ")} are typing...`;
}

function entryHeight(entry: TimelineEntry) {
  return entry.kind === "date" ? DATE_ENTRY_HEIGHT : MESSAGE_ENTRY_HEIGHT;
}

function lowerBound(offsets: number[], target: number) {
  let low = 0;
  let high = offsets.length - 1;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (offsets[mid] < target) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  return low;
}

export function AppLayout() {
  const navigate = useNavigate();
  const token = useAppStore((state) => state.token);
  const user = useAppStore((state) => state.user);
  const clearAuth = useAppStore((state) => state.clearAuth);
  const setUser = useAppStore((state) => state.setUser);

  const [activeSection, setActiveSection] = useState<AppSection>("chats");
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Record<string, Message[]>>({});
  const [roomHasMore, setRoomHasMore] = useState<Record<string, boolean>>({});
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [pagingRoomId, setPagingRoomId] = useState<string | null>(null);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [editChatOpen, setEditChatOpen] = useState(false);
  const [chatSearch, setChatSearch] = useState("");
  const [searchUsers, setSearchUsers] = useState<User[]>([]);
  const [searchUsersLoading, setSearchUsersLoading] = useState(false);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [presenceByUser, setPresenceByUser] = useState<Record<string, PresenceState>>({});
  const [typingByRoom, setTypingByRoom] = useState<Record<string, string[]>>({});
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [viewportHeight, setViewportHeight] = useState(720);
  const [scrollTop, setScrollTop] = useState(0);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const roomsRef = useRef<Room[]>([]);
  const selectedRoomIdRef = useRef<string | null>(null);
  const shouldStickToBottomRef = useRef(true);
  const prependSnapshotRef = useRef<{ roomId: string; height: number } | null>(null);
  const userDirectoryRef = useRef<Map<string, User>>(new Map());

  if (!token || !user) {
    return null;
  }

  const currentToken = token;
  const currentUser = user;

  const selectedRoom = useMemo(() => rooms.find((room) => room.id === selectedRoomId) ?? null, [rooms, selectedRoomId]);
  const activeMessages = selectedRoomId ? messages[selectedRoomId] ?? [] : [];
  const timelineEntries = useMemo(() => buildTimeline(activeMessages), [activeMessages]);
  const roomLabel = useMemo(
    () =>
      selectedRoom
        ? getRoomLabel(
            selectedRoom,
            currentUser.id,
            selectedRoom.direct_user ? presenceByUser[selectedRoom.direct_user.id] : undefined,
          )
        : null,
    [currentUser.id, presenceByUser, selectedRoom],
  );
  const typingLabel = useMemo(
    () => getTypingLabel(selectedRoom, currentUser.id, userDirectoryRef.current, typingByRoom[selectedRoomId ?? ""] ?? []),
    [currentUser.id, selectedRoom, selectedRoomId, typingByRoom],
  );
  const roomTypingLabels = useMemo(
    () =>
      Object.fromEntries(
        rooms.map((room) => [room.id, getTypingLabel(room, currentUser.id, userDirectoryRef.current, typingByRoom[room.id] ?? [])]),
      ) as Record<string, string | null>,
    [currentUser.id, rooms, typingByRoom],
  );

  const measurements = useMemo(() => {
    const offsets: number[] = new Array(timelineEntries.length + 1).fill(0);
    for (let index = 0; index < timelineEntries.length; index += 1) {
      offsets[index + 1] = offsets[index] + entryHeight(timelineEntries[index]);
    }
    return offsets;
  }, [timelineEntries]);

  const virtualWindow = useMemo(() => {
    if (timelineEntries.length <= 80) {
      return {
        start: 0,
        end: timelineEntries.length,
        topSpacer: 0,
        bottomSpacer: 0,
      };
    }

    const startIndex = Math.max(0, lowerBound(measurements, Math.max(0, scrollTop - viewportHeight)) - VIRTUAL_OVERSCAN);
    const endIndex = Math.min(
      timelineEntries.length,
      lowerBound(measurements, scrollTop + viewportHeight * 2) + VIRTUAL_OVERSCAN,
    );
    return {
      start: startIndex,
      end: endIndex,
      topSpacer: measurements[startIndex],
      bottomSpacer: measurements[timelineEntries.length] - measurements[endIndex],
    };
  }, [measurements, scrollTop, timelineEntries.length, viewportHeight]);

  const visibleEntries = timelineEntries.slice(virtualWindow.start, virtualWindow.end);

  useEffect(() => {
    selectedRoomIdRef.current = selectedRoomId;
  }, [selectedRoomId]);

  useEffect(() => {
    roomsRef.current = rooms;
  }, [rooms]);

  useEffect(() => {
    rooms.forEach((room) => {
      if (room.direct_user) {
        userDirectoryRef.current.set(room.direct_user.id, {
          id: room.direct_user.id,
          username: room.direct_user.username,
          display_name: room.direct_user.display_name,
          avatar_url: room.direct_user.avatar_url,
          email: "",
          created_at: "",
          updated_at: "",
        });
      }
      room.participants.forEach((participant) => {
        userDirectoryRef.current.set(participant.id, {
          id: participant.id,
          username: participant.username,
          display_name: participant.display_name,
          avatar_url: participant.avatar_url,
          email: "",
          created_at: "",
          updated_at: "",
        });
      });
    });
  }, [rooms]);

  useEffect(() => {
    async function loadChats() {
      setRoomsLoading(true);
      try {
        const nextRooms = await getRooms(currentToken);
        setRooms(sortChats(nextRooms));
        setSelectedRoomId((current) => current ?? nextRooms[0]?.id ?? null);
      } finally {
        setRoomsLoading(false);
      }
    }
    void loadChats();
  }, [currentToken]);

  useEffect(() => {
    if (!selectedRoomId) return;
    const roomId = selectedRoomId;

    let cancelled = false;
    async function loadRoomDetails() {
      try {
        const room = await getRoom(currentToken, roomId);
        if (cancelled) return;
        setRooms((current) => sortChats(current.map((entry) => (entry.id === room.id ? mergeRoom(entry, room) : entry))));
      } catch {
        // Ignore background refresh errors.
      }
    }

    void loadRoomDetails();
    return () => {
      cancelled = true;
    };
  }, [currentToken, selectedRoomId]);

  useEffect(() => {
    const query = chatSearch.trim();
    if (query.length < 2) {
      setSearchUsers([]);
      setSearchUsersLoading(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchUsersLoading(true);
      try {
        const foundUsers = await getUsers(currentToken, query);
        if (cancelled) return;
        foundUsers.forEach((candidate) => userDirectoryRef.current.set(candidate.id, candidate));
        const roomUserIds = new Set(
          rooms.flatMap((room) =>
            room.is_direct && room.direct_user ? [room.direct_user.id] : room.participants.map((participant) => participant.id),
          ),
        );
        setSearchUsers(foundUsers.filter((candidate) => candidate.id !== currentUser.id && !roomUserIds.has(candidate.id)));
      } catch {
        if (!cancelled) setSearchUsers([]);
      } finally {
        if (!cancelled) setSearchUsersLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [chatSearch, currentToken, currentUser.id, rooms]);

  async function loadMessages(roomId: string, mode: "replace" | "prepend") {
    const timeline = timelineRef.current;
    if (mode === "prepend" && timeline) {
      prependSnapshotRef.current = { roomId, height: timeline.scrollHeight };
    }

    if (mode === "replace") {
      setMessagesLoading(true);
    } else {
      setPagingRoomId(roomId);
    }

    try {
      const currentRoomMessages = messages[roomId] ?? [];
      const oldest = currentRoomMessages[0];
      const page = await getMessagesPage(currentToken, roomId, {
        limit: PAGE_SIZE,
        before_created_at: mode === "prepend" ? oldest?.created_at : undefined,
        before_id: mode === "prepend" ? oldest?.id : undefined,
      });
      const ordered = [...page].reverse();

      startTransition(() => {
        setMessages((current) => ({
          ...current,
          [roomId]: mode === "replace" ? ordered : mergeMessages(ordered, current[roomId] ?? []),
        }));
        setRoomHasMore((current) => ({
          ...current,
          [roomId]: page.length >= PAGE_SIZE,
        }));
        setRooms((current) => current.map((room) => (room.id === roomId ? { ...room, unread_count: 0 } : room)));
      });

      if (mode === "replace") {
        const incomingIds = ordered.filter((message) => message.sender_id !== currentUser.id).map((message) => message.id);
        await markMessagesDelivered(currentToken, roomId, incomingIds);
        await markMessagesRead(currentToken, roomId, incomingIds);
      }
    } finally {
      if (mode === "replace") {
        setMessagesLoading(false);
      } else {
        setPagingRoomId((current) => (current === roomId ? null : current));
      }
    }
  }

  useEffect(() => {
    if (!selectedRoomId) return;
    void loadMessages(selectedRoomId, "replace");
  }, [selectedRoomId]);

  useEffect(() => {
    const node = timelineRef.current;
    if (!node) return;
    setViewportHeight(node.clientHeight);

    const pending = prependSnapshotRef.current;
    if (pending && pending.roomId === selectedRoomId) {
      const heightDelta = node.scrollHeight - pending.height;
      node.scrollTop += heightDelta;
      prependSnapshotRef.current = null;
      return;
    }

    if (shouldStickToBottomRef.current) {
      node.scrollTop = node.scrollHeight;
      setShowJumpToLatest(false);
    }
  }, [activeMessages, selectedRoomId, visibleEntries.length]);

  function handleTimelineScroll() {
    const node = timelineRef.current;
    if (!node) return;
    setScrollTop(node.scrollTop);
    setViewportHeight(node.clientHeight);
    const distance = node.scrollHeight - node.scrollTop - node.clientHeight;
    const nearBottom = distance < 120;
    shouldStickToBottomRef.current = nearBottom;
    setShowJumpToLatest(!nearBottom);

    if (
      node.scrollTop < 160 &&
      selectedRoomId &&
      roomHasMore[selectedRoomId] &&
      pagingRoomId !== selectedRoomId &&
      !messagesLoading
    ) {
      void loadMessages(selectedRoomId, "prepend");
    }
  }

  const { isConnected, reconnectCount, send } = useWebSocket({
    url: `${API_BASE_URL}/ws`,
    token: currentToken,
    onMessage: (data) => {
      const payload = data as WsEvent;

      if (payload.kind === "message.created" && payload.message) {
        const incoming = payload.message;
        shouldStickToBottomRef.current = selectedRoomIdRef.current === incoming.room_id;
        setMessages((current) => ({
          ...current,
          [incoming.room_id]: upsertMessage(current[incoming.room_id] ?? [], incoming),
        }));

        setRooms((current) =>
          sortChats(
            current.map((room) =>
              room.id === incoming.room_id
                ? {
                    ...room,
                    updated_at: incoming.created_at,
                    unread_count:
                      selectedRoomIdRef.current === incoming.room_id || incoming.sender_id === currentUser.id
                        ? 0
                        : room.unread_count + 1,
                    last_message: {
                      id: incoming.id,
                      content: incoming.content,
                      created_at: incoming.created_at,
                      sender_id: incoming.sender_id,
                    },
                  }
                : room,
            ),
          ),
        );

        if (!roomsRef.current.some((room) => room.id === incoming.room_id)) {
          void getRoom(currentToken, incoming.room_id)
            .then((room) => {
              setRooms((current) => sortChats(current.some((entry) => entry.id === room.id) ? current : [room, ...current]));
            })
            .catch(() => undefined);
        }

        if (incoming.sender_id !== currentUser.id) {
          setLiveAnnouncement(`${incoming.sender.display_name || incoming.sender.username}: ${incoming.content}`);
          void markMessagesDelivered(currentToken, incoming.room_id, [incoming.id]);
          if (selectedRoomIdRef.current === incoming.room_id) {
            void markMessagesRead(currentToken, incoming.room_id, [incoming.id]);
          }
        }

        setTypingByRoom((current) => ({
          ...current,
          [incoming.room_id]: (current[incoming.room_id] ?? []).filter((id) => id !== incoming.sender_id),
        }));
        return;
      }

      if ((payload.kind === "chat.created" || payload.kind === "chat.updated") && payload.room) {
        setRooms((current) => {
          const existing = current.find((room) => room.id === payload.room!.id);
          const nextRooms = existing
            ? current.map((room) => (room.id === payload.room!.id ? mergeRoom(room, payload.room!) : room))
            : [payload.room!, ...current];
          return sortChats(nextRooms);
        });
        return;
      }

      if (payload.kind === "message.receipt" && payload.receipt && payload.room_id) {
        setMessages((current) => ({
          ...current,
          [payload.room_id!]: (current[payload.room_id!] ?? []).map((message) =>
            message.id === payload.receipt?.message_id ? withReceipt(message, payload.receipt) : message,
          ),
        }));
        return;
      }

      if (payload.kind === "typing.updated" && payload.typing) {
        const typing = payload.typing as TypingEvent;
        setTypingByRoom((current) => {
          const next = new Set(current[typing.room_id] ?? []);
          if (typing.is_typing) {
            next.add(typing.user_id);
          } else {
            next.delete(typing.user_id);
          }
          return { ...current, [typing.room_id]: [...next] };
        });
        return;
      }

      if (payload.kind === "presence.updated" && payload.presence) {
        const presence = payload.presence as PresenceEvent;
        setPresenceByUser((current) => ({ ...current, [presence.user_id]: presence.state }));
      }
    },
  });

  const socketStatus: SocketStatus = !navigator.onLine
    ? "offline"
    : !isConnected && reconnectCount > 0
      ? "reconnecting"
      : isConnected
        ? "connected"
        : "connecting";

  function handleChatCreated(room: Room) {
    setRooms((current) => sortChats([room, ...current.filter((entry) => entry.id !== room.id)]));
    setSelectedRoomId(room.id);
    setActiveSection("chats");
    setChatSearch("");
    setSearchUsers([]);
  }

  function handleChatUpdated(room: Room) {
    setRooms((current) => sortChats(current.map((entry) => (entry.id === room.id ? room : entry))));
  }

  async function handleSendMessage(text: string) {
    if (!selectedRoomId) return;
    const roomId = selectedRoomId;
    shouldStickToBottomRef.current = true;
    const message = await sendMessage(currentToken, roomId, { content: text, message_type: "text" });
    setMessages((current) => ({
      ...current,
      [roomId]: upsertMessage(current[roomId] ?? [], message),
    }));
    setRooms((current) =>
      sortChats(
        current.map((room) =>
          room.id === roomId
            ? {
                ...room,
                updated_at: message.created_at,
                unread_count: 0,
                last_message: {
                  id: message.id,
                  content: message.content,
                  created_at: message.created_at,
                  sender_id: message.sender_id,
                },
              }
            : room,
        ),
      ),
    );
    setTypingByRoom((current) => ({ ...current, [roomId]: [] }));
  }

  async function handleSelectChat(roomId: string) {
    setSelectedRoomId(roomId);
    setRooms((current) => current.map((room) => (room.id === roomId ? { ...room, unread_count: 0 } : room)));
    const currentMessages = messages[roomId] ?? [];
    const incomingIds = currentMessages.filter((message) => message.sender_id !== currentUser.id).map((message) => message.id);
    await markMessagesRead(currentToken, roomId, incomingIds);
  }

  async function handleOpenUserChat(targetUser: User) {
    const existingRoom = rooms.find((room) => room.is_direct && room.direct_user?.id === targetUser.id);
    if (existingRoom) {
      await handleSelectChat(existingRoom.id);
      setChatSearch("");
      setSearchUsers([]);
      return;
    }

    setNewChatOpen(false);
    const room = await createDirectRoom(currentToken, targetUser.id);
    handleChatCreated(room);
  }

  function handleTypingChange(isTyping: boolean) {
    if (!selectedRoomId || !isConnected) return;
    send({ kind: "typing", typing: { room_id: selectedRoomId, is_typing: isTyping } });
  }

  function handleLogout() {
    clearAuth();
    navigate("/login");
  }

  if (activeSection === "settings") {
    return (
      <div className={styles.shell}>
        <Sidebar activeSection={activeSection} profileLabel={currentUser.username.slice(0, 2).toUpperCase()} onSectionChange={setActiveSection} />
        <div className={styles.workspace}><SettingsPanel token={currentToken} user={currentUser} onUserChange={setUser} /></div>
      </div>
    );
  }

  return (
    <div className={styles.shell}>
      <Sidebar activeSection={activeSection} profileLabel={currentUser.username.slice(0, 2).toUpperCase()} onSectionChange={setActiveSection} />
      <div className={styles.workspace}>
        <RoomsList
          rooms={rooms}
          selectedRoomId={selectedRoomId}
          loading={roomsLoading}
          searchValue={chatSearch}
          searchUsers={searchUsers}
          searchLoading={searchUsersLoading}
          roomPresence={presenceByUser}
          roomTyping={roomTypingLabels}
          onCreateGroup={() => setNewChatOpen(true)}
          onSearchChange={setChatSearch}
          onOpenUser={(targetUser) => void handleOpenUserChat(targetUser)}
          onSelectRoom={(roomId) => void handleSelectChat(roomId)}
        />
        <div className={styles.main}>
          <section className={styles.chat}>
            <div className={styles.chatHeader}>
              <div className={styles.chatIdentity}>
                <div className={styles.chatHeroAvatar}>
                  {roomLabel?.heroUser?.avatar_url ? (
                    <img className={styles.chatAvatarImage} src={roomLabel.heroUser.avatar_url} alt={roomLabel.title} />
                  ) : (
                    roomLabel?.title?.slice(0, 2).toUpperCase() || "CH"
                  )}
                  {selectedRoom?.direct_user ? (
                    <span
                      className={`${styles.chatPresenceDot} ${
                        presenceByUser[selectedRoom.direct_user.id] === "online" ? styles.chatPresenceOnline : styles.chatPresenceOffline
                      }`}
                    />
                  ) : null}
                </div>
                <div className={styles.chatHeroContent}>
                  <div className={styles.chatHeroTopline}>
                    <h1 className={styles.chatTitle}>{roomLabel?.title || "Chats"}</h1>
                    {selectedRoom ? <span className={styles.chatPill}>{roomLabel?.meta}</span> : null}
                  </div>
                  <div className={styles.chatStatus}>{typingLabel || roomLabel?.subtitle || "Select a chat to start messaging"}</div>
                  {selectedRoom ? (
                    <div className={styles.chatMetaRow}>
                      {selectedRoom.is_direct ? (
                        <div className={styles.chatMetaText}>
                          {presenceByUser[selectedRoom.direct_user?.id ?? ""] === "online" ? "Available now" : "Offline"}
                        </div>
                      ) : (
                        <>
                          <div className={styles.chatParticipants}>
                            {selectedRoom.participants.slice(0, 5).map((participant) => (
                              <div key={participant.id} className={styles.participantChip}>
                                <div className={styles.participantAvatar}>
                                  {participant.avatar_url ? (
                                    <img className={styles.chatAvatarImage} src={participant.avatar_url} alt={participant.username} />
                                  ) : (
                                    getParticipantInitials(participant)
                                  )}
                                </div>
                                <span>{participant.display_name || participant.username}</span>
                              </div>
                            ))}
                          </div>
                          {selectedRoom.participants.length > 5 ? (
                            <div className={styles.chatMetaText}>+{selectedRoom.participants.length - 5} more</div>
                          ) : null}
                        </>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
              <div className={styles.chatActions}>
                <div className={`${styles.socketStatus} ${styles[`socketStatus${socketStatus[0].toUpperCase()}${socketStatus.slice(1)}`]}`}>
                  {socketStatus}
                </div>
                {selectedRoom && !selectedRoom.is_direct && selectedRoom.creator_id === currentUser.id ? (
                  <button type="button" className={styles.iconButton} aria-label="Edit group" onClick={() => setEditChatOpen(true)}>
                    <InfoIcon width={16} height={16} />
                  </button>
                ) : null}
                <button type="button" className={styles.iconButton} aria-label="Logout" onClick={handleLogout}>
                  <LogoutIcon width={16} height={16} />
                </button>
              </div>
            </div>
            {selectedRoom ? (
              <>
                <div className={styles.srOnly} role="status" aria-live="polite">{liveAnnouncement}</div>
                <div className={styles.timelineWrap}>
                  <div
                    ref={timelineRef}
                    className={styles.timeline}
                    onScroll={handleTimelineScroll}
                    role="log"
                    aria-live="polite"
                    aria-relevant="additions text"
                    aria-busy={messagesLoading || pagingRoomId === selectedRoomId}
                  >
                    {pagingRoomId === selectedRoomId ? <div className={styles.paginationHint}>Loading older messages...</div> : null}
                    {virtualWindow.topSpacer > 0 ? <div style={{ height: virtualWindow.topSpacer }} /> : null}
                    {messagesLoading ? <div className={styles.emptyState}>Loading messages...</div> : null}
                    {!messagesLoading && activeMessages.length === 0 ? (
                      <div className={styles.timelineEmpty}>No messages yet. Start the conversation.</div>
                    ) : null}
                    {!messagesLoading ? visibleEntries.map((entry) => (
                      entry.kind === "date" ? (
                        <div key={entry.key} className={styles.dateDivider}><span>{entry.label}</span></div>
                      ) : (
                        <div key={entry.key} className={styles.virtualRow}>
                          <MessageItem
                            message={entry.message}
                            mine={entry.message.sender_id === currentUser.id}
                            showSender={entry.showSender}
                          />
                        </div>
                      )
                    )) : null}
                    {virtualWindow.bottomSpacer > 0 ? <div style={{ height: virtualWindow.bottomSpacer }} /> : null}
                  </div>
                  {showJumpToLatest ? (
                    <button
                      type="button"
                      className={styles.jumpToLatest}
                      onClick={() => {
                        shouldStickToBottomRef.current = true;
                        timelineRef.current?.scrollTo({ top: timelineRef.current.scrollHeight, behavior: "smooth" });
                      }}
                    >
                      Jump to latest
                    </button>
                  ) : null}
                </div>
                <MessageComposer loading={messagesLoading} onSend={handleSendMessage} onTypingChange={handleTypingChange} />
              </>
            ) : (
              <div className={styles.emptyState}>
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={styles.emptyCard}>
                  <h2 className={styles.emptyTitle}>No active conversation</h2>
                  <p className={styles.emptyText}>Open an existing chat or create a direct chat or group from the left panel.</p>
                </motion.div>
              </div>
            )}
          </section>
        </div>
      </div>
      <NewChatModal token={currentToken} open={newChatOpen} onClose={() => setNewChatOpen(false)} onCreated={handleChatCreated} />
      <EditChatModal token={currentToken} room={selectedRoom} open={editChatOpen} onClose={() => setEditChatOpen(false)} onUpdated={handleChatUpdated} />
    </div>
  );
}
