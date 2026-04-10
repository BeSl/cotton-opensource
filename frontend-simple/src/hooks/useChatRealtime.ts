import { useMemo } from "react";
import { API_BASE_URL } from "../api/client";
import { markMessagesDelivered, markMessagesRead } from "../api/messages";
import { useWebSocket } from "./useWebSocket";
import type { CallEvent, Message, MessageReceiptSummary, PresenceEvent, PresenceState, Room, VoiceEvent, WsEvent } from "../types/models";

type SocketStatus = "connecting" | "connected" | "reconnecting" | "offline";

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

const withReceipt = (message: Message, receipt: MessageReceiptSummary) => ({ ...message, receipts: receipt });

interface UseChatRealtimeOptions {
  currentToken: string;
  currentUser: { id: string };
  messagePreviews: boolean;
  selectedRoomIdRef: React.RefObject<string | null>;
  setLiveAnnouncement: React.Dispatch<React.SetStateAction<string>>;
  setLocalLastReadAt: (roomId: string, iso: string) => void;
  setMessages: React.Dispatch<React.SetStateAction<Record<string, Message[]>>>;
  setPresenceByUser: React.Dispatch<React.SetStateAction<Record<string, PresenceState>>>;
  setRooms: React.Dispatch<React.SetStateAction<Room[]>>;
  setTypingByRoom: React.Dispatch<React.SetStateAction<Record<string, string[]>>>;
  onVoiceEvent: (voice: VoiceEvent) => void;
  onCallEvent: (call: CallEvent) => void;
}

export function useChatRealtime({
  currentToken,
  currentUser,
  messagePreviews,
  selectedRoomIdRef,
  setLiveAnnouncement,
  setLocalLastReadAt,
  setMessages,
  setPresenceByUser,
  setRooms,
  setTypingByRoom,
  onVoiceEvent,
  onCallEvent,
}: UseChatRealtimeOptions) {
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
          setLiveAnnouncement(`${incoming.sender.display_name || incoming.sender.username}: ${messagePreviews ? incoming.content : "New message"}`);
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
        onVoiceEvent(payload.voice as VoiceEvent);
      } else if (payload.kind === "call.signal" && payload.call) {
        onCallEvent(payload.call as CallEvent);
      }
    },
  });

  const socketStatus: SocketStatus = useMemo(
    () => (!navigator.onLine ? "offline" : !isConnected && reconnectCount > 0 ? "reconnecting" : isConnected ? "connected" : "connecting"),
    [isConnected, reconnectCount],
  );

  return {
    isConnected,
    send,
    socketStatus,
  };
}
