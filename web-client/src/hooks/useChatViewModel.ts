import { useMemo } from "react";
import type { Message, PresenceState, Room, User, VoiceEvent } from "../types/models";

export type TimelineEntry =
  | { kind: "date"; key: string; label: string }
  | { kind: "unread"; key: string; label: string }
  | { kind: "message"; key: string; message: Message; showSender: boolean };

interface UseChatViewModelOptions {
  activeMessages: Message[];
  activeThreadRootId: string | null;
  activeVoiceRoomId: string | null;
  currentUser: User;
  effectiveLastReadAt?: string | null;
  presenceByUser: Record<string, PresenceState>;
  presenceVisibility: boolean;
  replyTarget: Message | null;
  selectedRoom: Room | null;
  selectedRoomId: string | null;
  typingByRoom: Record<string, string[]>;
  userDirectory: Map<string, User>;
  visibleRooms: Room[];
  voiceAudience: VoiceEvent[];
  liveKitConnected: boolean;
  liveKitMode: "idle" | "livekit" | "fallback";
  liveKitParticipantCount: number;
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
    entries.push({
      kind: "message",
      key: message.id,
      message,
      showSender: index === 0 || messages[index - 1]?.sender_id !== message.sender_id,
    });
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
    const profile = room.participants.find((participant) => participant.id === id) ?? room.direct_user ?? users.get(id) ?? null;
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

  if (room.room_kind === "server_voice") {
    return {
      title: room.name,
      subtitle: room.topic || "Voice room",
      meta: "Voice channel",
      heroUser: null,
    };
  }

  return {
    title: room.name,
    subtitle: room.topic || "Team conversation",
    meta: `${room.participants.length} members`,
    heroUser: null,
  };
}

export function useChatViewModel({
  activeMessages,
  activeThreadRootId,
  activeVoiceRoomId,
  currentUser,
  effectiveLastReadAt,
  liveKitConnected,
  liveKitMode,
  liveKitParticipantCount,
  presenceByUser,
  presenceVisibility,
  replyTarget,
  selectedRoom,
  selectedRoomId,
  typingByRoom,
  userDirectory,
  visibleRooms,
  voiceAudience,
}: UseChatViewModelOptions) {
  const activeThreadMessages = useMemo(
    () =>
      activeThreadRootId
        ? activeMessages.filter((message) => message.id === activeThreadRootId || message.thread_root_message_id === activeThreadRootId)
        : [],
    [activeMessages, activeThreadRootId],
  );

  const timelineEntries = useMemo(
    () => buildTimelineFromReadAt(activeMessages, effectiveLastReadAt),
    [activeMessages, effectiveLastReadAt],
  );

  const roomLabel = useMemo(
    () =>
      selectedRoom
        ? getRoomLabel(
            selectedRoom,
            currentUser.id,
            presenceVisibility && selectedRoom.direct_user ? presenceByUser[selectedRoom.direct_user.id] : undefined,
          )
        : null,
    [currentUser.id, presenceByUser, presenceVisibility, selectedRoom],
  );

  const typingLabel = useMemo(
    () => getTypingLabel(selectedRoom, currentUser.id, userDirectory, typingByRoom[selectedRoomId ?? ""] ?? []),
    [currentUser.id, selectedRoom, selectedRoomId, typingByRoom, userDirectory],
  );

  const roomTypingLabels = useMemo(
    () =>
      Object.fromEntries(
        visibleRooms.map((room) => [room.id, getTypingLabel(room, currentUser.id, userDirectory, typingByRoom[room.id] ?? [])]),
      ) as Record<string, string | null>,
    [currentUser.id, typingByRoom, userDirectory, visibleRooms],
  );

  const replyLabel = useMemo(
    () => (replyTarget ? `${replyTarget.sender.display_name || replyTarget.sender.username}: ${replyTarget.content}` : null),
    [replyTarget],
  );

  const chatMembers = useMemo(() => selectedRoom?.participants ?? [], [selectedRoom]);

  const activeVoiceCount = useMemo(
    () => (liveKitMode === "livekit" && liveKitConnected ? liveKitParticipantCount : voiceAudience.length || (activeVoiceRoomId ? 1 : 0)),
    [activeVoiceRoomId, liveKitConnected, liveKitMode, liveKitParticipantCount, voiceAudience.length],
  );

  const voiceBanner = useMemo(
    () =>
      activeVoiceRoomId
        ? `Voice active with ${activeVoiceCount} participant${activeVoiceCount === 1 ? "" : "s"}${liveKitMode === "livekit" ? " via LiveKit" : ""}`
        : null,
    [activeVoiceCount, activeVoiceRoomId, liveKitMode],
  );

  return {
    activeThreadMessages,
    chatMembers,
    replyLabel,
    roomLabel,
    roomTypingLabels,
    timelineEntries,
    typingLabel,
    voiceBanner,
  };
}
