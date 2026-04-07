import { useEffect, useRef, useState } from "react";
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
import type { Message, MessageReceiptSummary, PresenceEvent, PresenceState, Room, User, WsEvent } from "../types/models";
import { InfoIcon, LogoutIcon } from "../assets/icons";

type SocketStatus = "connecting" | "connected" | "reconnecting" | "offline";
type TimelineEntry =
  | { kind: "date"; key: string; label: string }
  | { kind: "unread"; key: string; label: string }
  | { kind: "message"; key: string; message: Message; showSender: boolean };

const PAGE_SIZE = 40;

const sortChats = (items: Room[]) =>
  [...items].sort((a, b) => new Date(b.last_message?.created_at || b.updated_at).getTime() - new Date(a.last_message?.created_at || a.updated_at).getTime());

const upsertMessage = (list: Message[], message: Message) =>
  list.some((item) => item.id === message.id)
    ? list.map((item) => (item.id === message.id ? message : item))
    : [...list, message].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

function mergeMessages(current: Message[], next: Message[]) {
  const map = new Map(current.map((message) => [message.id, message]));
  next.forEach((message) => map.set(message.id, message));
  return [...map.values()].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
}

const withReceipt = (message: Message, receipt: MessageReceiptSummary) => ({ ...message, receipts: receipt });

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
  return { title: room.name, subtitle: room.topic || "Private group conversation", meta: `${room.participants.length} members`, heroUser: null };
}

function buildTimeline(messages: Message[], unreadCount: number): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  let lastDay = "";
  const unreadIndex = unreadCount > 0 && unreadCount < messages.length ? messages.length - unreadCount : -1;

  messages.forEach((message, index) => {
    if (index === unreadIndex) entries.push({ kind: "unread", key: `unread-${message.id}`, label: "Unread messages" });
    const dayLabel = new Date(message.created_at).toLocaleDateString([], { day: "numeric", month: "long" });
    if (dayLabel !== lastDay) {
      entries.push({ kind: "date", key: `date-${message.id}`, label: dayLabel });
      lastDay = dayLabel;
    }
    entries.push({ kind: "message", key: message.id, message, showSender: index === 0 || messages[index - 1]?.sender_id !== message.sender_id });
  });

  return entries;
}

function buildTimelineFromReadAt(messages: Message[], lastReadAt?: string | null): TimelineEntry[] {
  if (!lastReadAt) return buildTimeline(messages, 0);
  const unreadStartIndex = messages.findIndex((message) => new Date(message.created_at).getTime() > new Date(lastReadAt).getTime());
  const unreadCount = unreadStartIndex === -1 ? 0 : messages.length - unreadStartIndex;
  return buildTimeline(messages, unreadCount);
}

const getTypingLabel = (room: Room | null, userId: string, users: Map<string, User>, ids: string[]) => {
  if (!room) return null;
  const names = ids.filter((id) => id !== userId).map((id) => {
    const profile = room.participants.find((p) => p.id === id) ?? room.direct_user ?? users.get(id) ?? null;
    return profile?.display_name || profile?.username || "Someone";
  });
  if (names.length === 0) return null;
  return names.length === 1 ? `${names[0]} is typing...` : `${names.slice(0, 2).join(", ")} are typing...`;
};

export function AppLayout() {
  const navigate = useNavigate();
  const token = useAppStore((state) => state.token);
  const user = useAppStore((state) => state.user);
  const clearAuth = useAppStore((state) => state.clearAuth);
  const setUser = useAppStore((state) => state.setUser);
  const preferences = useAppStore((state) => state.preferences);
  const localLastReadAtByRoom = useAppStore((state) => state.localLastReadAtByRoom);
  const setLocalLastReadAt = useAppStore((state) => state.setLocalLastReadAt);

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
  const [replyTarget, setReplyTarget] = useState<Message | null>(null);
  const [activeThreadRootId, setActiveThreadRootId] = useState<string | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const selectedRoomIdRef = useRef<string | null>(null);
  const userDirectoryRef = useRef<Map<string, User>>(new Map());
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});

  if (!token || !user) return null;
  const currentToken = token;
  const currentUser = user;
  const selectedRoom = rooms.find((room) => room.id === selectedRoomId) ?? null;
  const activeMessages = selectedRoomId ? messages[selectedRoomId] ?? [] : [];
  const effectiveLastReadAt = selectedRoomId ? [selectedRoom?.last_read_at, localLastReadAtByRoom[selectedRoomId]].filter(Boolean).sort().at(-1) ?? null : null;
  const timelineEntries = buildTimelineFromReadAt(activeMessages, effectiveLastReadAt);
  const roomLabel = selectedRoom ? getRoomLabel(selectedRoom, currentUser.id, preferences.presenceVisibility && selectedRoom.direct_user ? presenceByUser[selectedRoom.direct_user.id] : undefined) : null;
  const typingLabel = getTypingLabel(selectedRoom, currentUser.id, userDirectoryRef.current, typingByRoom[selectedRoomId ?? ""] ?? []);
  const roomTypingLabels = Object.fromEntries(rooms.map((room) => [room.id, getTypingLabel(room, currentUser.id, userDirectoryRef.current, typingByRoom[room.id] ?? [])])) as Record<string, string | null>;
  const replyLabel = replyTarget ? `${replyTarget.sender.display_name || replyTarget.sender.username}: ${replyTarget.content}` : null;
  const activeThreadMessages = activeThreadRootId ? activeMessages.filter((message) => message.id === activeThreadRootId || message.thread_root_message_id === activeThreadRootId) : [];

  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme;
    document.documentElement.dataset.density = preferences.density;
  }, [preferences.density, preferences.theme]);

  useEffect(() => {
    selectedRoomIdRef.current = selectedRoomId;
    setReplyTarget(null);
    setActiveThreadRootId(null);
  }, [selectedRoomId]);

  useEffect(() => {
    if (!highlightedMessageId) return;
    const node = messageRefs.current[highlightedMessageId];
    if (!node) return;
    node.scrollIntoView({ behavior: "smooth", block: "center" });
    const timer = window.setTimeout(() => setHighlightedMessageId(null), 1800);
    return () => window.clearTimeout(timer);
  }, [highlightedMessageId]);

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
    void getRoom(currentToken, selectedRoomId).then((room) => {
        setRooms((current) => sortChats(current.map((entry) => (entry.id === room.id ? { ...entry, ...room } : entry))));
    }).catch(() => undefined);
  }, [currentToken, selectedRoomId]);

  useEffect(() => {
    rooms.forEach((room) => {
      room.participants.forEach((participant) => userDirectoryRef.current.set(participant.id, { id: participant.id, username: participant.username, display_name: participant.display_name, avatar_url: participant.avatar_url, email: "", created_at: "", updated_at: "" }));
      if (room.direct_user) userDirectoryRef.current.set(room.direct_user.id, { id: room.direct_user.id, username: room.direct_user.username, display_name: room.direct_user.display_name, avatar_url: room.direct_user.avatar_url, email: "", created_at: "", updated_at: "" });
    });
  }, [rooms]);

  useEffect(() => {
    const query = chatSearch.trim();
    if (query.length < 2) {
      setSearchUsers([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearchUsersLoading(true);
      try {
        const foundUsers = await getUsers(currentToken, query);
        foundUsers.forEach((candidate) => userDirectoryRef.current.set(candidate.id, candidate));
        setSearchUsers(foundUsers.filter((candidate) => candidate.id !== currentUser.id));
      } finally {
        setSearchUsersLoading(false);
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [chatSearch, currentToken, currentUser.id]);

  async function loadMessages(roomId: string, mode: "replace" | "prepend") {
    if (mode === "replace") setMessagesLoading(true);
    else setPagingRoomId(roomId);
    try {
      const oldest = (messages[roomId] ?? [])[0];
      const page = await getMessagesPage(currentToken, roomId, {
        limit: PAGE_SIZE,
        before_created_at: mode === "prepend" ? oldest?.created_at : undefined,
        before_id: mode === "prepend" ? oldest?.id : undefined,
      });
      const ordered = [...page].reverse();
      setMessages((current) => ({ ...current, [roomId]: mode === "replace" ? ordered : mergeMessages(ordered, current[roomId] ?? []) }));
      setRoomHasMore((current) => ({ ...current, [roomId]: page.length >= PAGE_SIZE }));
      if (mode === "replace") {
        const incomingIds = ordered.filter((message) => message.sender_id !== currentUser.id).map((message) => message.id);
        await markMessagesDelivered(currentToken, roomId, incomingIds);
        await markMessagesRead(currentToken, roomId, incomingIds);
        const now = new Date().toISOString();
        setLocalLastReadAt(roomId, now);
        setRooms((current) => current.map((room) => room.id === roomId ? { ...room, unread_count: 0, last_read_at: now } : room));
      }
    } finally {
      if (mode === "replace") setMessagesLoading(false);
      else setPagingRoomId(null);
    }
  }

  useEffect(() => {
    if (!selectedRoomId) return;
    void loadMessages(selectedRoomId, "replace");
  }, [selectedRoomId]);

  useEffect(() => {
    if (!preferences.desktopNotifications || !liveAnnouncement) return;
    if (!("Notification" in window) || Notification.permission !== "granted" || document.visibilityState === "visible") return;
    const notification = new Notification("Cotton", { body: liveAnnouncement });
    return () => notification.close();
  }, [liveAnnouncement, preferences.desktopNotifications]);

  const { isConnected, reconnectCount, send } = useWebSocket({
    url: `${API_BASE_URL}/ws`,
    token: currentToken,
    onMessage: (data) => {
      const payload = data as WsEvent;
      if (payload.kind === "message.created" && payload.message) {
        const incoming = payload.message;
        setMessages((current) => ({ ...current, [incoming.room_id]: upsertMessage(current[incoming.room_id] ?? [], incoming) }));
        setRooms((current) => sortChats(current.map((room) => room.id === incoming.room_id ? { ...room, updated_at: incoming.created_at, unread_count: selectedRoomIdRef.current === incoming.room_id || incoming.sender_id === currentUser.id ? 0 : room.unread_count + 1, last_message: { id: incoming.id, content: incoming.content, created_at: incoming.created_at, sender_id: incoming.sender_id, sender_display_name: incoming.sender.display_name } } : room)));
        if (incoming.sender_id !== currentUser.id) {
          setLiveAnnouncement(`${incoming.sender.display_name || incoming.sender.username}: ${preferences.messagePreviews ? incoming.content : "New message"}`);
          void markMessagesDelivered(currentToken, incoming.room_id, [incoming.id]);
          if (selectedRoomIdRef.current === incoming.room_id) {
            void markMessagesRead(currentToken, incoming.room_id, [incoming.id]);
            const now = new Date().toISOString();
            setLocalLastReadAt(incoming.room_id, now);
            setRooms((current) => current.map((room) => room.id === incoming.room_id ? { ...room, last_read_at: now } : room));
          }
        }
        setTypingByRoom((current) => ({ ...current, [incoming.room_id]: (current[incoming.room_id] ?? []).filter((id) => id !== incoming.sender_id) }));
      } else if ((payload.kind === "chat.created" || payload.kind === "chat.updated") && payload.room) {
        setRooms((current) => sortChats(current.some((room) => room.id === payload.room!.id) ? current.map((room) => room.id === payload.room!.id ? { ...room, ...payload.room! } : room) : [payload.room!, ...current]));
      } else if (payload.kind === "message.receipt" && payload.receipt && payload.room_id) {
        setMessages((current) => ({ ...current, [payload.room_id!]: (current[payload.room_id!] ?? []).map((message) => message.id === payload.receipt?.message_id ? withReceipt(message, payload.receipt) : message) }));
      } else if (payload.kind === "typing.updated" && payload.typing) {
        setTypingByRoom((current) => ({ ...current, [payload.typing!.room_id]: payload.typing!.is_typing ? [...new Set([...(current[payload.typing!.room_id] ?? []), payload.typing!.user_id])] : (current[payload.typing!.room_id] ?? []).filter((id) => id !== payload.typing!.user_id) }));
      } else if (payload.kind === "presence.updated" && payload.presence) {
        const presence = payload.presence as PresenceEvent;
        setPresenceByUser((current) => ({ ...current, [presence.user_id]: presence.state }));
      }
    },
  });

  const socketStatus: SocketStatus = !navigator.onLine ? "offline" : !isConnected && reconnectCount > 0 ? "reconnecting" : isConnected ? "connected" : "connecting";

  async function handleSendMessage(text: string) {
    if (!selectedRoomId) return;
    const roomId = selectedRoomId;
    const message = await sendMessage(currentToken, roomId, { content: text, message_type: "text", reply_to_message_id: replyTarget?.id });
    setMessages((current) => ({ ...current, [roomId]: upsertMessage(current[roomId] ?? [], message) }));
    const now = new Date().toISOString();
    setLocalLastReadAt(roomId, now);
    setRooms((current) => sortChats(current.map((room) => room.id === roomId ? { ...room, unread_count: 0, last_read_at: now, updated_at: message.created_at, last_message: { id: message.id, content: message.content, created_at: message.created_at, sender_id: message.sender_id, sender_display_name: message.sender.display_name } } : room)));
    setReplyTarget(null);
    timelineRef.current?.scrollTo({ top: timelineRef.current.scrollHeight, behavior: "smooth" });
  }

  async function handleSelectChat(roomId: string) {
    setSelectedRoomId(roomId);
    const now = new Date().toISOString();
    setLocalLastReadAt(roomId, now);
    setRooms((current) => current.map((room) => room.id === roomId ? { ...room, unread_count: 0, last_read_at: now } : room));
    const incomingIds = (messages[roomId] ?? []).filter((message) => message.sender_id !== currentUser.id).map((message) => message.id);
    await markMessagesRead(currentToken, roomId, incomingIds);
  }

  async function handleOpenUserChat(targetUser: User) {
    const existingRoom = rooms.find((room) => room.is_direct && room.direct_user?.id === targetUser.id);
    if (existingRoom) return void handleSelectChat(existingRoom.id);
    setNewChatOpen(false);
    handleSelectChat((await createDirectRoom(currentToken, targetUser.id)).id);
  }

  if (activeSection === "settings") {
    return (
      <div className={`${styles.shell} ${styles[`theme${preferences.theme[0].toUpperCase()}${preferences.theme.slice(1)}`]} ${styles[`density${preferences.density[0].toUpperCase()}${preferences.density.slice(1)}`]}`}>
        <Sidebar activeSection={activeSection} profileLabel={currentUser.username.slice(0, 2).toUpperCase()} onSectionChange={setActiveSection} />
        <div className={styles.workspace}><SettingsPanel token={currentToken} user={currentUser} onUserChange={setUser} /></div>
      </div>
    );
  }

  return (
    <div className={`${styles.shell} ${styles[`theme${preferences.theme[0].toUpperCase()}${preferences.theme.slice(1)}`]} ${styles[`density${preferences.density[0].toUpperCase()}${preferences.density.slice(1)}`]}`}>
      <Sidebar activeSection={activeSection} profileLabel={currentUser.username.slice(0, 2).toUpperCase()} onSectionChange={setActiveSection} />
      <div className={styles.workspace}>
        <RoomsList rooms={rooms} selectedRoomId={selectedRoomId} loading={roomsLoading} searchValue={chatSearch} searchUsers={searchUsers} searchLoading={searchUsersLoading} roomPresence={preferences.presenceVisibility ? presenceByUser : {}} roomTyping={roomTypingLabels} showMessagePreview={preferences.messagePreviews} onCreateGroup={() => setNewChatOpen(true)} onSearchChange={setChatSearch} onOpenUser={(targetUser) => void handleOpenUserChat(targetUser)} onSelectRoom={(roomId) => void handleSelectChat(roomId)} />
        <div className={styles.main}>
          <section className={styles.chat}>
            <div className={styles.chatHeader}>
              <div className={styles.chatIdentity}>
                <div className={styles.chatHeroAvatar}>
                  {roomLabel?.heroUser?.avatar_url ? <img className={styles.chatAvatarImage} src={roomLabel.heroUser.avatar_url} alt={roomLabel.title} /> : roomLabel?.title?.slice(0, 2).toUpperCase() || "CH"}
                  {preferences.presenceVisibility && selectedRoom?.direct_user ? <span className={`${styles.chatPresenceDot} ${presenceByUser[selectedRoom.direct_user.id] === "online" ? styles.chatPresenceOnline : styles.chatPresenceOffline}`} /> : null}
                </div>
                <div className={styles.chatHeroContent}>
                  <div className={styles.chatHeroTopline}><h1 className={styles.chatTitle}>{roomLabel?.title || "Chats"}</h1>{selectedRoom ? <span className={styles.chatPill}>{roomLabel?.meta}</span> : null}</div>
                  <div className={styles.chatStatus}>{typingLabel || roomLabel?.subtitle || "Select a chat to start messaging"}</div>
                </div>
              </div>
              <div className={styles.chatActions}>
                <div className={`${styles.socketStatus} ${styles[`socketStatus${socketStatus[0].toUpperCase()}${socketStatus.slice(1)}`]}`}>{socketStatus}</div>
                {selectedRoom && !selectedRoom.is_direct && selectedRoom.creator_id === currentUser.id ? <button type="button" className={styles.iconButton} aria-label="Edit group" onClick={() => setEditChatOpen(true)}><InfoIcon width={16} height={16} /></button> : null}
                <button type="button" className={styles.iconButton} aria-label="Logout" onClick={() => { clearAuth(); navigate("/login"); }}><LogoutIcon width={16} height={16} /></button>
              </div>
            </div>
            {selectedRoom ? (
              <>
                <div className={styles.srOnly} role="status" aria-live="polite">{liveAnnouncement}</div>
                <div className={styles.timelineWrap}>
                  <div ref={timelineRef} className={styles.timeline} onScroll={(event) => {
                    const node = event.currentTarget;
                    const distance = node.scrollHeight - node.scrollTop - node.clientHeight;
                    setShowJumpToLatest(distance > 180);
                    if (node.scrollTop < 140 && selectedRoomId && roomHasMore[selectedRoomId] && pagingRoomId !== selectedRoomId && !messagesLoading) {
                      void loadMessages(selectedRoomId, "prepend");
                    }
                  }}>
                    {pagingRoomId === selectedRoomId ? <div className={styles.paginationHint}>Loading older messages...</div> : null}
                    {messagesLoading ? <div className={styles.emptyState}>Loading messages...</div> : null}
                    {!messagesLoading && activeMessages.length === 0 ? <div className={styles.timelineEmpty}>No messages yet. Start the conversation.</div> : null}
                    {timelineEntries.map((entry) =>
                      entry.kind === "date" ? (
                        <div key={entry.key} className={styles.dateDivider}><span>{entry.label}</span></div>
                      ) : entry.kind === "unread" ? (
                        <div key={entry.key} className={styles.unreadDivider}><span>{entry.label}</span></div>
                      ) : (
                        <div
                          key={entry.key}
                          ref={(node) => { messageRefs.current[entry.message.id] = node; }}
                          className={entry.message.id === highlightedMessageId ? styles.highlightedMessage : ""}
                        >
                          <MessageItem
                            message={entry.message}
                            mine={entry.message.sender_id === currentUser.id}
                            showSender={entry.showSender}
                            inThread={Boolean(entry.message.thread_root_message_id)}
                            onReply={setReplyTarget}
                            onOpenThread={(message) => setActiveThreadRootId(message.thread_root_message_id || message.id)}
                            onJumpToMessage={(messageId) => setHighlightedMessageId(messageId)}
                          />
                        </div>
                      ),
                    )}
                  </div>
                  {showJumpToLatest ? <button type="button" className={styles.jumpToLatest} onClick={() => timelineRef.current?.scrollTo({ top: timelineRef.current.scrollHeight, behavior: "smooth" })}>Jump to latest</button> : null}
                </div>
                <MessageComposer loading={messagesLoading} replyLabel={replyLabel} onCancelReply={() => setReplyTarget(null)} onSend={handleSendMessage} onTypingChange={(isTyping) => { if (selectedRoomId && isConnected) send({ kind: "typing", typing: { room_id: selectedRoomId, is_typing: isTyping } }); }} />
              </>
            ) : <div className={styles.emptyState}><motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={styles.emptyCard}><h2 className={styles.emptyTitle}>No active conversation</h2><p className={styles.emptyText}>Open an existing chat or create a direct chat or group from the left panel.</p></motion.div></div>}
          </section>
          {activeThreadRootId ? (
            <aside className={styles.threadPanel}>
              <div className={styles.threadHeader}>
                <div>
                  <div className={styles.threadTitle}>Thread</div>
                  <div className={styles.threadMeta}>{activeThreadMessages.length} messages</div>
                </div>
                <button type="button" className={styles.iconButton} onClick={() => setActiveThreadRootId(null)}>Close</button>
              </div>
              <div className={styles.threadBody}>
                {activeThreadMessages.map((message) => (
                  <MessageItem
                    key={`thread-${message.id}`}
                    message={message}
                    mine={message.sender_id === currentUser.id}
                    showSender
                    inThread={message.id !== activeThreadRootId}
                    onReply={setReplyTarget}
                    onOpenThread={() => setActiveThreadRootId(activeThreadRootId)}
                    onJumpToMessage={(messageId) => {
                      setHighlightedMessageId(messageId);
                      setActiveThreadRootId(null);
                    }}
                  />
                ))}
              </div>
            </aside>
          ) : null}
        </div>
      </div>
      <NewChatModal token={currentToken} open={newChatOpen} onClose={() => setNewChatOpen(false)} onCreated={(room) => { setRooms((current) => sortChats([room, ...current.filter((entry) => entry.id !== room.id)])); setSelectedRoomId(room.id); }} />
      <EditChatModal token={currentToken} room={selectedRoom} open={editChatOpen} onClose={() => setEditChatOpen(false)} onUpdated={(room) => setRooms((current) => sortChats(current.map((entry) => (entry.id === room.id ? room : entry))))} />
    </div>
  );
}
