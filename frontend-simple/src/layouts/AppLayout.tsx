import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import styles from "./AppLayout.module.scss";
import { Sidebar, type AppSection } from "../components/Sidebar";
import { RightPanel } from "../components/RightPanel";
import { SettingsPanel } from "../features/settings/SettingsPanel";
import { RoomsList } from "../features/rooms/RoomsList";
import { EditChatModal } from "../features/rooms/EditChatModal";
import { NewChatModal } from "../features/rooms/NewChatModal";
import { MessageItem } from "../features/messages/MessageItem";
import { MessageComposer } from "../features/messages/MessageComposer";
import { useWebSocket } from "../hooks/useWebSocket";
import { useLiveKitVoice } from "../hooks/useLiveKitVoice";
import { API_BASE_URL, checkBackendReady, toFriendlyError } from "../api/client";
import { createDirectRoom, getRoom, getRooms } from "../api/rooms";
import { getMessagesPage, markMessagesDelivered, markMessagesRead, sendMessage, uploadAttachment } from "../api/messages";
import { getUserById, getUsers } from "../api/users";
import { useAppStore } from "../store/useAppStore";
import type { CallEvent, Message, MessageReceiptSummary, PresenceEvent, PresenceState, Room, RoomMemberProfile, User, VoiceEvent, WsEvent } from "../types/models";
import { InfoIcon, LogoutIcon, MicIcon, MicOffIcon, PhoneIcon, UsersIcon, VolumeIcon } from "../assets/icons";
import { initials, resolveMediaUrl } from "../utils/media";

type SocketStatus = "connecting" | "connected" | "reconnecting" | "offline";
type TimelineEntry =
  | { kind: "date"; key: string; label: string }
  | { kind: "unread"; key: string; label: string }
  | { kind: "message"; key: string; message: Message; showSender: boolean };

const PAGE_SIZE = 40;

const sortChats = (items: Room[]) =>
  [...items].sort((a, b) => {
    if (a.room_kind === "server" && b.room_kind !== "server") return -1;
    if (b.room_kind === "server" && a.room_kind !== "server") return 1;
    if ((a.server_id || a.id) === (b.server_id || b.id)) return (a.position ?? 0) - (b.position ?? 0);
    return new Date(b.last_message?.created_at || b.updated_at).getTime() - new Date(a.last_message?.created_at || a.updated_at).getTime();
  });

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

function getTypingLabel(room: Room | null, userId: string, users: Map<string, User>, ids: string[]) {
  if (!room) return null;
  const names = ids.filter((id) => id !== userId).map((id) => {
    const profile = room.participants.find((p) => p.id === id) ?? room.direct_user ?? users.get(id) ?? null;
    return profile?.display_name || profile?.username || "Someone";
  });
  if (names.length === 0) return null;
  return names.length === 1 ? `${names[0]} is typing...` : `${names.slice(0, 2).join(", ")} are typing...`;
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
  if (room.room_kind === "server_voice") return { title: room.name, subtitle: room.topic || "Voice room", meta: "Voice channel", heroUser: null };
  return { title: room.name, subtitle: room.topic || "Team conversation", meta: `${room.participants.length} members`, heroUser: null };
}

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
  const [selectedServerId, setSelectedServerId] = useState<string | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Record<string, Message[]>>({});
  const [roomHasMore, setRoomHasMore] = useState<Record<string, boolean>>({});
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [pagingRoomId, setPagingRoomId] = useState<string | null>(null);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatMode, setNewChatMode] = useState<"direct" | "group" | "server">("group");
  const [editChatOpen, setEditChatOpen] = useState(false);
  const [chatSearch, setChatSearch] = useState("");
  const [searchUsers, setSearchUsers] = useState<User[]>([]);
  const [searchUsersLoading, setSearchUsersLoading] = useState(false);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [presenceByUser, setPresenceByUser] = useState<Record<string, PresenceState>>({});
  const [typingByRoom, setTypingByRoom] = useState<Record<string, string[]>>({});
  const [voicePresenceByRoom, setVoicePresenceByRoom] = useState<Record<string, Record<string, VoiceEvent>>>({});
  const [selectedProfileUser, setSelectedProfileUser] = useState<User | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [replyTarget, setReplyTarget] = useState<Message | null>(null);
  const [activeThreadRootId, setActiveThreadRootId] = useState<string | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [activeVoiceRoomId, setActiveVoiceRoomId] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [backendStatus, setBackendStatus] = useState<"checking" | "ready" | "offline">("checking");
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const selectedRoomIdRef = useRef<string | null>(null);
  const userDirectoryRef = useRef<Map<string, User>>(new Map());
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const audioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const audioHostRef = useRef<HTMLDivElement | null>(null);

  if (!token || !user) return null;
  const currentToken = token;
  const currentUser = user;
  const servers = rooms.filter((room) => room.room_kind === "server");
  const selectedServer = servers.find((room) => room.id === selectedServerId) ?? null;
  const visibleRooms = rooms.filter((room) => {
    if (room.room_kind === "server") return false;
    if (!selectedServerId) return !room.server_id;
    return room.server_id === selectedServerId;
  });
  const selectedRoom = rooms.find((room) => room.id === selectedRoomId) ?? null;
  const activeMessages = selectedRoomId ? messages[selectedRoomId] ?? [] : [];
  const effectiveLastReadAt = selectedRoomId ? [selectedRoom?.last_read_at, localLastReadAtByRoom[selectedRoomId]].filter(Boolean).sort().at(-1) ?? null : null;
  const timelineEntries = buildTimelineFromReadAt(activeMessages, effectiveLastReadAt);
  const roomLabel = selectedRoom ? getRoomLabel(selectedRoom, currentUser.id, preferences.presenceVisibility && selectedRoom.direct_user ? presenceByUser[selectedRoom.direct_user.id] : undefined) : null;
  const typingLabel = getTypingLabel(selectedRoom, currentUser.id, userDirectoryRef.current, typingByRoom[selectedRoomId ?? ""] ?? []);
  const roomTypingLabels = Object.fromEntries(visibleRooms.map((room) => [room.id, getTypingLabel(room, currentUser.id, userDirectoryRef.current, typingByRoom[room.id] ?? [])])) as Record<string, string | null>;
  const replyLabel = replyTarget ? `${replyTarget.sender.display_name || replyTarget.sender.username}: ${replyTarget.content}` : null;
  const activeThreadMessages = activeThreadRootId ? activeMessages.filter((message) => message.id === activeThreadRootId || message.thread_root_message_id === activeThreadRootId) : [];
  const voiceAudience = activeVoiceRoomId ? Object.values(voicePresenceByRoom[activeVoiceRoomId] ?? {}).filter((entry) => entry.joined) : [];
  const liveKitVoice = useLiveKitVoice({
    token: currentToken,
    roomId: activeVoiceRoomId,
    enabled: Boolean(activeVoiceRoomId),
    muted,
    inputDeviceId: preferences.selectedInputDeviceId,
  });

  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme;
    document.documentElement.dataset.density = preferences.density;
    document.documentElement.dataset.motion = preferences.reducedMotion ? "reduced" : "full";
  }, [preferences.density, preferences.reducedMotion, preferences.theme]);

  useEffect(() => {
    let active = true;

    const check = async () => {
      try {
        const ready = await checkBackendReady();
        if (active) setBackendStatus(ready ? "ready" : "offline");
      } catch {
        if (active) setBackendStatus("offline");
      }
    };

    void check();
    const interval = window.setInterval(() => void check(), 15000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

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
        const firstServer = nextRooms.find((room) => room.room_kind === "server") ?? null;
        const firstRoom = nextRooms.find((room) => room.room_kind !== "server") ?? null;
        setSelectedServerId((current) => current ?? firstServer?.id ?? null);
        setSelectedRoomId((current) => current ?? firstRoom?.id ?? null);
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
      room.participants.forEach((participant) => {
        const existing = userDirectoryRef.current.get(participant.id);
        userDirectoryRef.current.set(participant.id, {
          id: participant.id,
          username: participant.username,
          display_name: participant.display_name,
          avatar_url: participant.avatar_url,
          email: existing?.email ?? "",
          bio: existing?.bio ?? null,
          accent_color: existing?.accent_color ?? null,
          created_at: existing?.created_at ?? "",
          updated_at: existing?.updated_at ?? "",
        });
      });
      if (room.direct_user) {
        const existing = userDirectoryRef.current.get(room.direct_user.id);
        userDirectoryRef.current.set(room.direct_user.id, {
          id: room.direct_user.id,
          username: room.direct_user.username,
          display_name: room.direct_user.display_name,
          avatar_url: room.direct_user.avatar_url,
          email: existing?.email ?? "",
          bio: existing?.bio ?? null,
          accent_color: existing?.accent_color ?? null,
          created_at: existing?.created_at ?? "",
          updated_at: existing?.updated_at ?? "",
        });
      }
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
    if (!selectedRoomId || selectedRoom?.room_kind === "server_voice") return;
    void loadMessages(selectedRoomId, "replace");
  }, [selectedRoom?.room_kind, selectedRoomId]);

  useEffect(() => {
    if (!selectedServerId) return;
    const selectedRoomStillVisible = visibleRooms.some((room) => room.id === selectedRoomId);
    if (!selectedRoomStillVisible) {
      const fallback = visibleRooms.find((room) => room.room_kind !== "server_voice") ?? visibleRooms[0] ?? null;
      if (fallback) setSelectedRoomId(fallback.id);
    }
  }, [selectedRoomId, selectedServerId, visibleRooms]);

  useEffect(() => {
    if (!preferences.desktopNotifications || !liveAnnouncement) return;
    if (!("Notification" in window) || Notification.permission !== "granted" || document.visibilityState === "visible") return;
    const notification = new Notification("Cotton", { body: liveAnnouncement });
    return () => notification.close();
  }, [liveAnnouncement, preferences.desktopNotifications]);

  function removeRemoteAudio(userId: string) {
    const audio = audioElementsRef.current.get(userId);
    if (audio) {
      audio.srcObject = null;
      audio.remove();
      audioElementsRef.current.delete(userId);
    }
  }

  function cleanupPeer(userId: string) {
    const peer = peersRef.current.get(userId);
    if (peer) {
      peer.onicecandidate = null;
      peer.ontrack = null;
      peer.onconnectionstatechange = null;
      peer.close();
      peersRef.current.delete(userId);
    }
    removeRemoteAudio(userId);
  }

  function cleanupAllVoice() {
    peersRef.current.forEach((_, userId) => cleanupPeer(userId));
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
  }

  async function ensureLocalStream() {
    if (localStreamRef.current) return localStreamRef.current;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: preferences.selectedInputDeviceId ? { deviceId: { exact: preferences.selectedInputDeviceId } } : true,
      video: false,
    });
    stream.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    localStreamRef.current = stream;
    return stream;
  }

  async function refreshLocalStream() {
    if (!activeVoiceRoomId) return;
    const nextStream = await navigator.mediaDevices.getUserMedia({
      audio: preferences.selectedInputDeviceId ? { deviceId: { exact: preferences.selectedInputDeviceId } } : true,
      video: false,
    });
    nextStream.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    const oldStream = localStreamRef.current;
    localStreamRef.current = nextStream;
    peersRef.current.forEach((peer) => {
      const newTrack = nextStream.getAudioTracks()[0];
      const sender = peer.getSenders().find((item) => item.track?.kind === "audio");
      if (sender && newTrack) {
        void sender.replaceTrack(newTrack);
      }
    });
    oldStream?.getTracks().forEach((track) => track.stop());
  }

  function sendCallSignal(roomId: string, targetUserId: string, payload: { action: "offer" | "answer" | "ice"; sdp?: string | null; candidate?: string | null; mid?: string | null; mline_index?: number | null }) {
    send({
      kind: "call.signal",
      call: {
        room_id: roomId,
        target_user_id: targetUserId,
        action: payload.action,
        sdp: payload.sdp ?? null,
        candidate: payload.candidate ?? null,
        mid: payload.mid ?? null,
        mline_index: payload.mline_index ?? null,
      },
    });
  }

  function ensureRemoteAudio(userId: string, stream: MediaStream) {
    if (!audioHostRef.current) return;
    let audio = audioElementsRef.current.get(userId);
    if (!audio) {
      audio = document.createElement("audio");
      audio.autoplay = true;
      audio.setAttribute("playsinline", "true");
      audio.dataset.userId = userId;
      audioHostRef.current.appendChild(audio);
      audioElementsRef.current.set(userId, audio);
    }
    audio.srcObject = stream;
  }

  async function ensurePeerConnection(roomId: string, remoteUserId: string) {
    const existing = peersRef.current.get(remoteUserId);
    if (existing) return existing;

    const stream = await ensureLocalStream();
    const peer = new RTCPeerConnection({
      iceServers: [{ urls: ["stun:stun.l.google.com:19302"] }],
    });

    stream.getTracks().forEach((track) => peer.addTrack(track, stream));
    peer.onicecandidate = (event) => {
      if (!event.candidate) return;
      sendCallSignal(roomId, remoteUserId, {
        action: "ice",
        candidate: event.candidate.candidate,
        mid: event.candidate.sdpMid ?? null,
        mline_index: event.candidate.sdpMLineIndex ?? null,
      });
    };
    peer.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (remoteStream) ensureRemoteAudio(remoteUserId, remoteStream);
    };
    peer.onconnectionstatechange = () => {
      if (["failed", "closed", "disconnected"].includes(peer.connectionState)) {
        cleanupPeer(remoteUserId);
      }
    };

    peersRef.current.set(remoteUserId, peer);
    return peer;
  }

  async function startOfferWith(remoteUserId: string, roomId: string) {
    const peer = await ensurePeerConnection(roomId, remoteUserId);
    if (peer.signalingState !== "stable") return;
    const offer = await peer.createOffer({ offerToReceiveAudio: true });
    await peer.setLocalDescription(offer);
    sendCallSignal(roomId, remoteUserId, {
      action: "offer",
      sdp: offer.sdp,
    });
  }

  async function handleIncomingCallSignal(call: CallEvent) {
    if (call.user_id === currentUser.id) return;
    if (call.room_id !== activeVoiceRoomId) return;

    const peer = await ensurePeerConnection(call.room_id, call.user_id);

    if ((call.action === "offer" || call.action === "answer") && call.sdp) {
      const description = new RTCSessionDescription({
        type: call.action,
        sdp: call.sdp,
      });
      await peer.setRemoteDescription(description);
      if (call.action === "offer") {
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        sendCallSignal(call.room_id, call.user_id, {
          action: "answer",
          sdp: answer.sdp,
        });
      }
      return;
    }

    if (call.action === "ice" && call.candidate) {
      await peer.addIceCandidate(new RTCIceCandidate({
        candidate: call.candidate,
        sdpMid: call.mid ?? undefined,
        sdpMLineIndex: call.mline_index ?? undefined,
      }));
    }
  }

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
        setPresenceByUser((current) => ({ ...current, [presence.user_id]: presence.state as PresenceState }));
      } else if (payload.kind === "voice.updated" && payload.voice) {
        const voice = payload.voice as VoiceEvent;
        setVoicePresenceByRoom((current) => ({
          ...current,
          [voice.room_id]: {
            ...(current[voice.room_id] ?? {}),
            [voice.user_id]: voice,
          },
        }));
        if (liveKitVoice.mode !== "livekit" && voice.room_id === activeVoiceRoomId && voice.user_id !== currentUser.id) {
          if (!voice.joined) {
            cleanupPeer(voice.user_id);
          } else if (currentUser.id.localeCompare(voice.user_id) < 0) {
            void startOfferWith(voice.user_id, voice.room_id);
          }
        }
      } else if (payload.kind === "call.signal" && payload.call) {
        if (liveKitVoice.mode !== "livekit") {
          void handleIncomingCallSignal(payload.call as CallEvent);
        }
      }
    },
  });

  const socketStatus: SocketStatus = !navigator.onLine ? "offline" : !isConnected && reconnectCount > 0 ? "reconnecting" : isConnected ? "connected" : "connecting";

  async function handleSendMessage(payload: { text: string; messageType: "text" | "image" | "video" | "audio" | "voice_note" | "file"; attachments: File[] }) {
    if (!selectedRoomId || selectedRoom?.room_kind === "server_voice") return;
    const roomId = selectedRoomId;
    const text = payload.text.trim();
    const hasAttachments = payload.attachments.length > 0;
    const optimisticContent = text || (payload.messageType === "voice_note" ? "Voice note" : payload.attachments[0]?.name || "Attachment");
    const optimisticId = `optimistic-${crypto.randomUUID()}`;
    const optimisticTimestamp = new Date().toISOString();
    const optimisticMessage: Message = {
      id: optimisticId,
      room_id: roomId,
      sender_id: currentUser.id,
      content: text,
      message_type: hasAttachments ? payload.messageType : "text",
      attachments: payload.attachments.map((file, index) => ({
        id: `${optimisticId}-${index}`,
        kind: (payload.messageType === "voice_note" ? "voice_note" : payload.messageType) as "image" | "video" | "audio" | "voice_note" | "file",
        url: URL.createObjectURL(file),
        mime_type: file.type || "application/octet-stream",
        file_name: file.name,
        size_bytes: file.size,
      })),
      created_at: optimisticTimestamp,
      sender: {
        id: currentUser.id,
        username: currentUser.username,
        display_name: currentUser.display_name,
        avatar_url: currentUser.avatar_url,
      },
      receipts: {
        message_id: optimisticId,
        total_recipients: 0,
        delivered_count: 0,
        read_count: 0,
      },
      reply_to: replyTarget
        ? {
            id: replyTarget.id,
            content: replyTarget.content,
            created_at: replyTarget.created_at,
            sender_id: replyTarget.sender_id,
            sender_display_name: replyTarget.sender.display_name,
          }
        : null,
      thread_root_message_id: replyTarget?.thread_root_message_id || replyTarget?.id || null,
    };

    setMessages((current) => ({ ...current, [roomId]: upsertMessage(current[roomId] ?? [], optimisticMessage) }));
    setRooms((current) =>
      sortChats(
        current.map((room) =>
          room.id === roomId
            ? {
                  ...room,
                  unread_count: 0,
                  updated_at: optimisticTimestamp,
                  last_message: {
                    id: optimisticId,
                    content: optimisticContent,
                    created_at: optimisticTimestamp,
                    sender_id: currentUser.id,
                    sender_display_name: currentUser.display_name,
                },
              }
            : room,
        ),
      ),
      );
  
      try {
        const uploadedAttachments = hasAttachments
          ? await Promise.all(payload.attachments.map(async (file) => (await uploadAttachment(currentToken, roomId, file)).attachment))
          : [];
        const message = await sendMessage(currentToken, roomId, {
          content: text,
          message_type: hasAttachments ? payload.messageType : "text",
          attachments: uploadedAttachments,
          reply_to_message_id: replyTarget?.id,
        });
        setSendError(null);
        setMessages((current) => ({
          ...current,
        [roomId]: upsertMessage((current[roomId] ?? []).filter((entry) => entry.id !== optimisticId), message),
      }));
        const now = new Date().toISOString();
        setLocalLastReadAt(roomId, now);
        setRooms((current) => sortChats(current.map((room) => room.id === roomId ? { ...room, unread_count: 0, last_read_at: now, updated_at: message.created_at, last_message: { id: message.id, content: message.content || message.attachments?.[0]?.file_name || optimisticContent, created_at: message.created_at, sender_id: message.sender_id, sender_display_name: message.sender.display_name } } : room)));
        setReplyTarget(null);
        timelineRef.current?.scrollTo({ top: timelineRef.current.scrollHeight, behavior: "smooth" });
      } catch (error) {
      setMessages((current) => ({
          ...current,
          [roomId]: (current[roomId] ?? []).filter((entry) => entry.id !== optimisticId),
        }));
        optimisticMessage.attachments?.forEach((attachment) => {
          if (attachment.url.startsWith("blob:")) URL.revokeObjectURL(attachment.url);
        });
        setSendError(toFriendlyError(error, "Failed to send message"));
      }
    }

  async function handleSelectChat(roomId: string) {
    setSelectedRoomId(roomId);
    const room = rooms.find((entry) => entry.id === roomId) ?? null;
    if (room?.server_id) setSelectedServerId(room.server_id);
    const now = new Date().toISOString();
    setLocalLastReadAt(roomId, now);
    setRooms((current) => current.map((entry) => entry.id === roomId ? { ...entry, unread_count: 0, last_read_at: now } : entry));
    if (room?.room_kind !== "server_voice") {
      const incomingIds = (messages[roomId] ?? []).filter((message) => message.sender_id !== currentUser.id).map((message) => message.id);
      await markMessagesRead(currentToken, roomId, incomingIds);
    }
  }

  async function handleOpenUserChat(targetUser: User) {
    setSelectedProfileUser(targetUser);
    const existingRoom = rooms.find((room) => room.is_direct && room.direct_user?.id === targetUser.id);
    if (existingRoom) return void handleSelectChat(existingRoom.id);
    const created = await createDirectRoom(currentToken, targetUser.id);
    setRooms((current) => sortChats([created, ...current.filter((entry) => entry.id !== created.id)]));
    await handleSelectChat(created.id);
  }

  async function openUserProfile(userId: string) {
    if (userId === currentUser.id) {
      setSelectedProfileUser(currentUser);
      return;
    }
    const cached = userDirectoryRef.current.get(userId);
    if (cached?.email) {
      setSelectedProfileUser(cached);
      return;
    }
    try {
      const nextUser = await getUserById(currentToken, userId);
      userDirectoryRef.current.set(userId, nextUser);
      setSelectedProfileUser(nextUser);
    } catch {
      if (cached) setSelectedProfileUser(cached);
    }
  }

  function toggleVoiceRoom() {
    if (!selectedRoomId) return;
    const roomId = selectedRoomId;
    const nextJoined = activeVoiceRoomId !== roomId;
    setActiveVoiceRoomId(nextJoined ? roomId : null);
    if (!nextJoined) {
      cleanupAllVoice();
      setVoicePresenceByRoom((current) => ({
        ...current,
        [roomId]: {
          ...(current[roomId] ?? {}),
          [currentUser.id]: {
            room_id: roomId,
            user_id: currentUser.id,
            joined: false,
            muted,
            preferred_input_id: preferences.selectedInputDeviceId,
          },
        },
      }));
    }
    send({
      kind: "voice.state",
      voice: {
        room_id: roomId,
        joined: nextJoined,
        muted,
        preferred_input_id: preferences.selectedInputDeviceId,
      },
    });
  }

  useEffect(() => {
    if (!activeVoiceRoomId) return;
    send({
      kind: "voice.state",
      voice: {
        room_id: activeVoiceRoomId,
        joined: true,
        muted,
        preferred_input_id: preferences.selectedInputDeviceId,
      },
    });
  }, [activeVoiceRoomId, muted, preferences.selectedInputDeviceId, send]);

  useEffect(() => {
    if (!activeVoiceRoomId) return;
    setVoicePresenceByRoom((current) => ({
      ...current,
      [activeVoiceRoomId]: {
        ...(current[activeVoiceRoomId] ?? {}),
        [currentUser.id]: {
          room_id: activeVoiceRoomId,
          user_id: currentUser.id,
          joined: true,
          muted,
          preferred_input_id: preferences.selectedInputDeviceId,
        },
      },
    }));
  }, [activeVoiceRoomId, currentUser.id, muted, preferences.selectedInputDeviceId]);

  useEffect(() => {
    if (!activeVoiceRoomId) return;
    void refreshLocalStream();
  }, [activeVoiceRoomId, preferences.selectedInputDeviceId]);

  useEffect(() => {
    if (!localStreamRef.current) return;
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
  }, [muted]);

  useEffect(() => () => {
    cleanupAllVoice();
  }, []);

  const chatMembers: RoomMemberProfile[] = selectedRoom?.participants ?? [];
  const activeVoiceCount = liveKitVoice.mode === "livekit" && liveKitVoice.connected ? liveKitVoice.participantCount : (voiceAudience.length || (activeVoiceRoomId ? 1 : 0));
  const voiceBanner = activeVoiceRoomId ? `Voice active with ${activeVoiceCount} participant${activeVoiceCount === 1 ? "" : "s"}${liveKitVoice.mode === "livekit" ? " via LiveKit" : ""}` : null;

  if (activeSection === "settings") {
    return (
      <div className={`${styles.shell} ${styles[`theme${preferences.theme[0].toUpperCase()}${preferences.theme.slice(1)}`]} ${styles[`density${preferences.density[0].toUpperCase()}${preferences.density.slice(1)}`]}`}>
        <Sidebar activeSection={activeSection} activeServerId={selectedServerId} profileLabel={currentUser.username.slice(0, 2).toUpperCase()} servers={servers} theme={preferences.theme} onSectionChange={setActiveSection} onSelectServer={setSelectedServerId} />
        <div className={styles.workspace}><SettingsPanel token={currentToken} user={currentUser} onUserChange={setUser} /></div>
      </div>
    );
  }

  return (
    <div className={`${styles.shell} ${styles[`theme${preferences.theme[0].toUpperCase()}${preferences.theme.slice(1)}`]} ${styles[`density${preferences.density[0].toUpperCase()}${preferences.density.slice(1)}`]}`}>
      <Sidebar
        activeSection={activeSection}
        activeServerId={selectedServerId}
        profileLabel={currentUser.username.slice(0, 2).toUpperCase()}
        servers={servers}
        theme={preferences.theme}
        onSectionChange={setActiveSection}
        onSelectServer={(serverId) => {
          setSelectedServerId(serverId);
          const nextRoom = serverId ? rooms.find((room) => room.server_id === serverId && room.room_kind !== "server_voice") ?? rooms.find((room) => room.server_id === serverId) ?? null : rooms.find((room) => !room.server_id && room.room_kind !== "server") ?? null;
          if (nextRoom) setSelectedRoomId(nextRoom.id);
        }}
      />
      <div className={styles.workspace}>
        <RoomsList
          rooms={visibleRooms}
          selectedRoomId={selectedRoomId}
          loading={roomsLoading}
          searchValue={chatSearch}
          searchUsers={searchUsers}
          searchLoading={searchUsersLoading}
          roomPresence={preferences.presenceVisibility ? presenceByUser : {}}
          roomTyping={roomTypingLabels}
          showMessagePreview={preferences.messagePreviews}
          activeServer={selectedServer}
          onCreateGroup={() => { setNewChatMode("group"); setNewChatOpen(true); }}
          onCreateServer={() => { setNewChatMode("server"); setNewChatOpen(true); }}
          onSearchChange={setChatSearch}
          onOpenUser={(targetUser) => void handleOpenUserChat(targetUser)}
          onSelectRoom={(roomId) => void handleSelectChat(roomId)}
        />
        <div className={styles.main}>
          <section className={styles.chat}>
            <div className={styles.chatHeader}>
              <div className={styles.chatIdentity}>
                <div className={styles.chatHeroAvatar}>
                  {roomLabel?.heroUser?.avatar_url ? <img className={styles.chatAvatarImage} src={resolveMediaUrl(roomLabel.heroUser.avatar_url) ?? undefined} alt={roomLabel.title} /> : selectedRoom?.icon_url ? <img className={styles.chatAvatarImage} src={resolveMediaUrl(selectedRoom.icon_url) ?? undefined} alt={roomLabel?.title || selectedRoom.name} /> : roomLabel?.title?.slice(0, 2).toUpperCase() || "CH"}
                  {preferences.presenceVisibility && selectedRoom?.direct_user ? <span className={`${styles.chatPresenceDot} ${presenceByUser[selectedRoom.direct_user.id] === "online" ? styles.chatPresenceOnline : styles.chatPresenceOffline}`} /> : null}
                </div>
                <div className={styles.chatHeroContent}>
                  <div className={styles.chatHeroTopline}>
                    <h1 className={styles.chatTitle}>{roomLabel?.title || "Chats"}</h1>
                    {selectedRoom ? <span className={styles.chatPill}>{roomLabel?.meta}</span> : null}
                    {selectedServer ? <span className={styles.chatMetaText}>{selectedServer.name}</span> : null}
                  </div>
                  <div className={styles.chatStatus}>{typingLabel || roomLabel?.subtitle || "Select a chat to start messaging"}</div>
                  {selectedRoom && chatMembers.length > 0 ? (
                    <div className={styles.chatParticipants}>
                      {chatMembers.slice(0, 5).map((participant) => (
                        <button key={participant.id} type="button" className={styles.participantChip} onClick={() => void openUserProfile(participant.id)}>
                          <span className={styles.participantAvatar}>{resolveMediaUrl(participant.avatar_url) ? <img className={styles.chatAvatarImage} src={resolveMediaUrl(participant.avatar_url) ?? undefined} alt={participant.display_name || participant.username} /> : initials(participant.display_name || participant.username)}</span>
                          <span>{participant.display_name || participant.username}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
              <div className={styles.chatActions}>
                <div className={`${styles.socketStatus} ${styles[`socketStatus${socketStatus[0].toUpperCase()}${socketStatus.slice(1)}`]}`}>{socketStatus}</div>
                <div className={`${styles.socketStatus} ${styles[`socketStatus${backendStatus === "ready" ? "Connected" : backendStatus === "checking" ? "Connecting" : "Offline"}`]}`}>
                  {backendStatus === "ready" ? "backend online" : backendStatus === "checking" ? "checking backend" : "backend offline"}
                </div>
                {selectedRoom ? (
                  <button type="button" className={styles.iconButton} aria-label="Toggle voice" onClick={() => toggleVoiceRoom()}>
                    {activeVoiceRoomId === selectedRoom.id ? <VolumeIcon width={16} height={16} /> : <PhoneIcon width={16} height={16} />}
                  </button>
                ) : null}
                {activeVoiceRoomId ? (
                  <button type="button" className={styles.iconButton} aria-label={muted ? "Unmute microphone" : "Mute microphone"} onClick={() => setMuted((current) => !current)}>
                    {muted ? <MicOffIcon width={16} height={16} /> : <MicIcon width={16} height={16} />}
                  </button>
                ) : null}
                {selectedRoom && !selectedRoom.is_direct && selectedRoom.creator_id === currentUser.id ? <button type="button" className={styles.iconButton} aria-label="Edit room" onClick={() => setEditChatOpen(true)}><InfoIcon width={16} height={16} /></button> : null}
                <button type="button" className={styles.iconButton} aria-label="Logout" onClick={() => { clearAuth(); navigate("/login"); }}><LogoutIcon width={16} height={16} /></button>
              </div>
            </div>
            {voiceBanner ? <div className={styles.voiceBanner}><div className={styles.voiceBannerText}>{voiceBanner}</div><div className={styles.voiceBannerMeta}><UsersIcon width={14} height={14} /><span>{voiceAudience.length || 1}</span></div></div> : null}
            {selectedRoom ? (
              selectedRoom.room_kind === "server_voice" ? (
                <div className={styles.voiceStage}>
                  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={styles.voiceCard}>
                    <div className={styles.voiceCardTitle}>{selectedRoom.name}</div>
                    <div className={styles.voiceCardText}>{selectedRoom.topic || "Persistent voice room for the server"}</div>
                    <div className={styles.voiceAudience}>
                      {(voiceAudience.length ? voiceAudience : [{ user_id: currentUser.id, joined: true, muted, room_id: selectedRoom.id } as VoiceEvent]).map((entry) => {
                        const member = entry.user_id === currentUser.id ? currentUser : userDirectoryRef.current.get(entry.user_id) ?? null;
                        return <div key={entry.user_id} className={styles.voiceUser}>{member?.display_name || member?.username || "User"}</div>;
                      })}
                    </div>
                    <div className={styles.voiceControls}>
                      <button type="button" className={styles.primaryAction} onClick={() => toggleVoiceRoom()}>{activeVoiceRoomId === selectedRoom.id ? "Leave voice" : "Join voice"}</button>
                      <button type="button" className={styles.secondaryAction} onClick={() => setActiveSection("settings")}>Microphone settings</button>
                    </div>
                  </motion.div>
                </div>
              ) : (
                <>
                  <div className={styles.srOnly} role="status" aria-live="polite">{liveAnnouncement}</div>
                  <div className={styles.timelineWrap}>
                    <div ref={timelineRef} className={styles.timeline} role="log" aria-live="polite" onScroll={(event) => {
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
                          <div key={entry.key} ref={(node) => { messageRefs.current[entry.message.id] = node; }} className={entry.message.id === highlightedMessageId ? styles.highlightedMessage : ""}>
                            <MessageItem
                              message={entry.message}
                              mine={entry.message.sender_id === currentUser.id}
                              showSender={entry.showSender}
                              inThread={Boolean(entry.message.thread_root_message_id)}
                              members={chatMembers}
                              onReply={setReplyTarget}
                              onOpenThread={(message) => setActiveThreadRootId(message.thread_root_message_id || message.id)}
                              onJumpToMessage={(messageId) => setHighlightedMessageId(messageId)}
                              onOpenUser={(userId) => void openUserProfile(userId)}
                            />
                          </div>
                        ),
                      )}
                    </div>
                    {showJumpToLatest ? <button type="button" className={styles.jumpToLatest} onClick={() => timelineRef.current?.scrollTo({ top: timelineRef.current.scrollHeight, behavior: "smooth" })}>Jump to latest</button> : null}
                  </div>
                  <MessageComposer
                    loading={messagesLoading}
                    replyLabel={replyLabel}
                    enterToSend={preferences.enterToSend}
                    onCancelReply={() => setReplyTarget(null)}
                    onSend={handleSendMessage}
                    onTypingChange={(isTyping) => { if (selectedRoomId && isConnected) send({ kind: "typing", typing: { room_id: selectedRoomId, is_typing: isTyping } }); }}
                  />
                  {sendError ? <div className={styles.composerError}>{sendError}</div> : null}
                </>
              )
            ) : <div className={styles.emptyState}><motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={styles.emptyCard}><h2 className={styles.emptyTitle}>No active conversation</h2><p className={styles.emptyText}>Open an existing chat, server channel or direct message.</p></motion.div></div>}
          </section>
          {activeThreadRootId ? (
            <aside className={styles.threadPanel}>
              <div className={styles.threadHeader}>
                <div><div className={styles.threadTitle}>Thread</div><div className={styles.threadMeta}>{activeThreadMessages.length} messages</div></div>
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
                    members={chatMembers}
                    onReply={setReplyTarget}
                    onOpenThread={() => setActiveThreadRootId(activeThreadRootId)}
                    onJumpToMessage={(messageId) => { setHighlightedMessageId(messageId); setActiveThreadRootId(null); }}
                    onOpenUser={(userId) => void openUserProfile(userId)}
                  />
                ))}
              </div>
            </aside>
          ) : null}
          <RightPanel room={selectedRoom} user={selectedProfileUser} voiceLabel={voiceBanner} onCloseUser={() => setSelectedProfileUser(null)} />
        </div>
      </div>
      <NewChatModal token={currentToken} open={newChatOpen} initialMode={newChatMode} onClose={() => setNewChatOpen(false)} onCreated={(room) => {
        if (room.room_kind === "server") {
          void getRooms(currentToken).then((nextRooms) => {
            setRooms(sortChats(nextRooms));
            setSelectedServerId(room.id);
            const firstChannel = nextRooms.find((entry) => entry.server_id === room.id && entry.room_kind !== "server_voice") ?? nextRooms.find((entry) => entry.server_id === room.id) ?? null;
            if (firstChannel) setSelectedRoomId(firstChannel.id);
          });
          return;
        }
        setRooms((current) => sortChats([room, ...current.filter((entry) => entry.id !== room.id)]));
        setSelectedRoomId(room.id);
      }} />
      <EditChatModal token={currentToken} room={selectedRoom} open={editChatOpen} onClose={() => setEditChatOpen(false)} onUpdated={(room) => setRooms((current) => sortChats(current.map((entry) => (entry.id === room.id ? room : entry))))} />
      <div ref={audioHostRef} className={styles.hiddenAudioHost} />
      <div ref={liveKitVoice.audioHostRef} className={styles.hiddenAudioHost} />
    </div>
  );
}
