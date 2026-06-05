import { useEffect, useMemo, useRef, useState } from "react";
import { mergeMessages, sortRooms, upsertMessage, upsertRoom as upsertRoomInList } from "@cotton/chat-core/domain";
import { backend, toFriendlyError } from "../services/backend";
import type { Message, PresenceState, Room, User } from "../types/models";

const PAGE_SIZE = 40;

interface UseChatScreenStateOptions {
  currentToken: string;
  currentUser: User;
  localLastReadAtByRoom: Record<string, string>;
  selectedServerId: string | null;
  setLocalLastReadAt: (roomId: string, iso: string) => void;
  setSelectedServerId: React.Dispatch<React.SetStateAction<string | null>>;
}

export function useChatScreenState({
  currentToken,
  currentUser,
  localLastReadAtByRoom,
  selectedServerId,
  setLocalLastReadAt,
  setSelectedServerId,
}: UseChatScreenStateOptions) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Record<string, Message[]>>({});
  const [roomHasMore, setRoomHasMore] = useState<Record<string, boolean>>({});
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [pagingRoomId, setPagingRoomId] = useState<string | null>(null);
  const [presenceByUser, setPresenceByUser] = useState<Record<string, PresenceState>>({});
  const [typingByRoom, setTypingByRoom] = useState<Record<string, string[]>>({});
  const [selectedProfileUser, setSelectedProfileUser] = useState<User | null>(null);
  const [replyTarget, setReplyTarget] = useState<Message | null>(null);
  const [activeThreadRootId, setActiveThreadRootId] = useState<string | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  const userDirectoryRef = useRef<Map<string, User>>(new Map());
  const pendingSendIdempotencyRef = useRef<Record<string, { key: string; signature: string }>>({});

  const servers = useMemo(() => rooms.filter((room) => room.room_kind === "server"), [rooms]);
  const selectedServer = useMemo(
    () => servers.find((room) => room.id === selectedServerId) ?? null,
    [selectedServerId, servers],
  );
  const visibleRooms = useMemo(
    () =>
      rooms.filter((room) => {
        if (room.room_kind === "server") return false;
        if (!selectedServerId) return !room.server_id;
        return room.server_id === selectedServerId;
      }),
    [rooms, selectedServerId],
  );
  const selectedRoom = useMemo(
    () => rooms.find((room) => room.id === selectedRoomId) ?? null,
    [rooms, selectedRoomId],
  );
  const activeMessages = selectedRoomId ? messages[selectedRoomId] ?? [] : [];
  const effectiveLastReadAt = selectedRoomId
    ? [selectedRoom?.last_read_at, localLastReadAtByRoom[selectedRoomId]].filter(Boolean).sort().at(-1) ?? null
    : null;
  const activeThreadMessages = activeThreadRootId
    ? activeMessages.filter((message) => message.id === activeThreadRootId || message.thread_root_message_id === activeThreadRootId)
    : [];

  useEffect(() => {
    async function loadChats() {
      setRoomsLoading(true);
      try {
        const nextRooms = await backend.getRooms(currentToken);
        setRooms(sortRooms(nextRooms));
        const firstServer = nextRooms.find((room) => room.room_kind === "server") ?? null;
        const firstRoom = nextRooms.find((room) => room.room_kind !== "server") ?? null;
        setSelectedServerId((current) => current ?? firstServer?.id ?? null);
        setSelectedRoomId((current) => current ?? firstRoom?.id ?? null);
      } finally {
        setRoomsLoading(false);
      }
    }
    void loadChats();
  }, [currentToken, setSelectedServerId]);

  useEffect(() => {
    if (!selectedRoomId) return;
    void backend.getRoom(currentToken, selectedRoomId)
      .then((room) => {
        setRooms((current) => sortRooms(current.map((entry) => (entry.id === room.id ? { ...entry, ...room } : entry))));
      })
      .catch(() => undefined);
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

  async function loadMessages(roomId: string, mode: "replace" | "prepend") {
    if (mode === "replace") setMessagesLoading(true);
    else setPagingRoomId(roomId);
    try {
      const oldest = (messages[roomId] ?? [])[0];
      const page = await backend.getMessagesPage(currentToken, roomId, {
        limit: PAGE_SIZE,
        before_created_at: mode === "prepend" ? oldest?.created_at : undefined,
        before_id: mode === "prepend" ? oldest?.id : undefined,
      });
      const ordered = [...page.items].reverse();
      setMessages((current) => ({ ...current, [roomId]: mode === "replace" ? ordered : mergeMessages(ordered, current[roomId] ?? []) }));
      setRoomHasMore((current) => ({ ...current, [roomId]: page.has_more }));
      if (mode === "replace") {
        const incomingIds = ordered.filter((message) => message.sender_id !== currentUser.id).map((message) => message.id);
        await backend.markMessagesDelivered(currentToken, roomId, incomingIds);
        await backend.markMessagesRead(currentToken, roomId, incomingIds);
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

  async function handleSendMessage(
    payload: { text: string; messageType: "text" | "image" | "video" | "audio" | "voice_note" | "file"; attachments: File[] },
    onSent?: () => void,
    overrideReplyTarget?: Message | null,
  ) {
    if (!selectedRoomId) return;
    const roomId = selectedRoomId;
    const activeReplyTarget = overrideReplyTarget !== undefined ? overrideReplyTarget : replyTarget;
    const text = payload.text.trim();
    const hasAttachments = payload.attachments.length > 0;
    const optimisticContent = text || (payload.messageType === "voice_note" ? "Voice note" : payload.attachments[0]?.name || "Attachment");
    const optimisticId = `optimistic-${crypto.randomUUID()}`;
    const payloadSignature = JSON.stringify({
      roomId,
      text,
      messageType: hasAttachments ? payload.messageType : "text",
      replyToMessageId: activeReplyTarget?.id ?? null,
      attachments: payload.attachments.map((file) => ({
        name: file.name,
        size: file.size,
        type: file.type,
        lastModified: file.lastModified,
      })),
    });
    const existingPending = pendingSendIdempotencyRef.current[roomId];
    const idempotencyKey =
      existingPending?.signature === payloadSignature
        ? existingPending.key
        : `msg:${roomId}:${crypto.randomUUID()}`;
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
      reply_to: activeReplyTarget
        ? {
            id: activeReplyTarget.id,
            content: activeReplyTarget.content,
            created_at: activeReplyTarget.created_at,
            sender_id: activeReplyTarget.sender_id,
            sender_display_name: activeReplyTarget.sender.display_name,
          }
        : null,
      thread_root_message_id: activeReplyTarget?.thread_root_message_id || activeReplyTarget?.id || null,
    };

    // Object URLs created for optimistic previews must be revoked once the
    // optimistic message is gone (both on success and failure) or they leak.
    const revokeOptimisticBlobUrls = () => {
      optimisticMessage.attachments?.forEach((attachment) => {
        if (attachment.url.startsWith("blob:")) URL.revokeObjectURL(attachment.url);
      });
    };

    setMessages((current) => ({ ...current, [roomId]: upsertMessage(current[roomId] ?? [], optimisticMessage) }));
    setRooms((current) =>
      sortRooms(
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
      pendingSendIdempotencyRef.current[roomId] = {
        key: idempotencyKey,
        signature: payloadSignature,
      };
      const uploadedAttachments = hasAttachments
        ? await Promise.all(payload.attachments.map(async (file) => {
            const uploadKind =
              payload.messageType === "voice_note"
                ? "voice_note"
                : file.type.startsWith("image/")
                  ? "image"
                  : file.type.startsWith("video/")
                    ? "video"
                    : file.type.startsWith("audio/")
                      ? "audio"
                      : "file";
            return (await backend.uploadAttachment(currentToken, roomId, file, uploadKind)).attachment;
          }))
        : [];
      const message = await backend.sendMessage(currentToken, roomId, {
        content: text,
        message_type: hasAttachments ? payload.messageType : "text",
        attachments: uploadedAttachments,
        reply_to_message_id: activeReplyTarget?.id,
      }, { idempotencyKey });
      setSendError(null);
      setMessages((current) => ({
        ...current,
        [roomId]: upsertMessage((current[roomId] ?? []).filter((entry) => entry.id !== optimisticId), message),
      }));
      revokeOptimisticBlobUrls();
      const now = new Date().toISOString();
      setLocalLastReadAt(roomId, now);
      setRooms((current) => sortRooms(current.map((room) => room.id === roomId ? { ...room, unread_count: 0, last_read_at: now, updated_at: message.created_at, last_message: { id: message.id, content: message.content || message.attachments?.[0]?.file_name || optimisticContent, created_at: message.created_at, sender_id: message.sender_id, sender_display_name: message.sender.display_name } } : room)));
      setReplyTarget(null);
      delete pendingSendIdempotencyRef.current[roomId];
      onSent?.();
    } catch (error) {
      setMessages((current) => ({
        ...current,
        [roomId]: (current[roomId] ?? []).filter((entry) => entry.id !== optimisticId),
      }));
      revokeOptimisticBlobUrls();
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
      await backend.markMessagesRead(currentToken, roomId, incomingIds);
    }
  }

  async function handleOpenUserChat(targetUser: User) {
    setSelectedProfileUser(targetUser);
    const existingRoom = rooms.find((room) => room.is_direct && room.direct_user?.id === targetUser.id);
    if (existingRoom) return void handleSelectChat(existingRoom.id);
    const created = await backend.createDirectRoom(currentToken, targetUser.id);
    setRooms((current) => upsertRoomInList(current, created));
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
      const nextUser = await backend.getUserById(currentToken, userId);
      userDirectoryRef.current.set(userId, nextUser);
      setSelectedProfileUser(nextUser);
    } catch {
      if (cached) setSelectedProfileUser(cached);
    }
  }

  function replaceRooms(nextRooms: Room[]) {
    setRooms(sortRooms(nextRooms));
  }

  function upsertRoom(nextRoom: Room) {
    setRooms((current) => upsertRoomInList(current, nextRoom));
  }

  return {
    activeMessages,
    activeThreadMessages,
    effectiveLastReadAt,
    loadMessages,
    messageState: {
      messages,
      messagesLoading,
      pagingRoomId,
      roomHasMore,
      sendError,
      setMessages,
    },
    openUserProfile,
    presenceState: {
      presenceByUser,
      setPresenceByUser,
      typingByRoom,
      setTypingByRoom,
    },
    profileState: {
      selectedProfileUser,
      setSelectedProfileUser,
    },
    replyState: {
      activeThreadRootId,
      highlightedMessageId,
      replyTarget,
      setActiveThreadRootId,
      setHighlightedMessageId,
      setReplyTarget,
    },
    roomState: {
      rooms,
      roomsLoading,
      replaceRooms,
      selectedRoom,
      selectedRoomId,
      selectedServer,
      servers,
      setRooms,
      setSelectedRoomId,
      upsertRoom,
      visibleRooms,
    },
    searchState: {
      userDirectoryRef,
    },
    selectionActions: {
      handleOpenUserChat,
      handleSelectChat,
      handleSendMessage,
    },
  };
}
