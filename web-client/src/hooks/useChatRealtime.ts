import { useMemo } from "react";
import { sortRooms, upsertMessage, upsertRoom } from "@cotton/chat-core/domain";
import { backend, WS_BASE_URL } from "../services/backend";
import { useWebSocket } from "./useWebSocket";
import type { CallEvent, Message, MessageReceiptSummary, PresenceEvent, PresenceState, Room, VoiceEvent, WsEvent } from "../types/models";

type SocketStatus = "connecting" | "connected" | "reconnecting" | "offline";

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
    url: WS_BASE_URL,
    token: currentToken,
    onMessage: (data) => {
      const payload = data as WsEvent;
      if (payload.kind === "message.created" && payload.message) {
        const incoming = payload.message;
        setMessages((current) => ({ ...current, [incoming.room_id]: upsertMessage(current[incoming.room_id] ?? [], incoming) }));
        setRooms((current) => sortRooms(current.map((room) => room.id === incoming.room_id ? { ...room, updated_at: incoming.created_at, unread_count: selectedRoomIdRef.current === incoming.room_id || incoming.sender_id === currentUser.id ? 0 : room.unread_count + 1, last_message: { id: incoming.id, content: incoming.content, created_at: incoming.created_at, sender_id: incoming.sender_id, sender_display_name: incoming.sender.display_name } } : room)));
        if (incoming.sender_id !== currentUser.id) {
          setLiveAnnouncement(`${incoming.sender.display_name || incoming.sender.username}: ${messagePreviews ? incoming.content : "New message"}`);
          void backend.markMessagesDelivered(currentToken, incoming.room_id, [incoming.id]);
          if (selectedRoomIdRef.current === incoming.room_id) {
            void backend.markMessagesRead(currentToken, incoming.room_id, [incoming.id]);
            const now = new Date().toISOString();
            setLocalLastReadAt(incoming.room_id, now);
            setRooms((current) => current.map((room) => room.id === incoming.room_id ? { ...room, last_read_at: now } : room));
          }
        }
        setTypingByRoom((current) => ({ ...current, [incoming.room_id]: (current[incoming.room_id] ?? []).filter((id) => id !== incoming.sender_id) }));
      } else if ((payload.kind === "chat.created" || payload.kind === "chat.updated") && payload.room) {
        setRooms((current) => upsertRoom(current, payload.room!));
      } else if (payload.kind === "chat.deleted" && payload.room_id) {
        setRooms((current) => current.filter((room) => room.id !== payload.room_id));
        setMessages((current) => { const updated = { ...current }; delete updated[payload.room_id!]; return updated; });
      } else if (payload.kind === "message.updated" && payload.message) {
        const updatedMsg = payload.message;
        setMessages((current) => ({ ...current, [updatedMsg.room_id]: (current[updatedMsg.room_id] ?? []).map((m) => m.id === updatedMsg.id ? { ...m, ...updatedMsg } : m) }));
      } else if (payload.kind === "message.deleted" && payload.room_id && payload.message_id) {
        setMessages((current) => ({ ...current, [payload.room_id!]: (current[payload.room_id!] ?? []).filter((m) => m.id !== payload.message_id) }));
      } else if (payload.kind === "message.reaction" && payload.reaction && payload.room_id) {
        const { message_id, emoji, action } = payload.reaction;
        setMessages((current) => ({ ...current, [payload.room_id!]: (current[payload.room_id!] ?? []).map((m) => {
          if (m.id !== message_id) return m;
          const reactions = [...(m.reactions ?? [])];
          if (action === "add") {
            const existing = reactions.findIndex((r) => r.emoji === emoji);
            if (existing >= 0) {
              reactions[existing] = { ...reactions[existing], count: reactions[existing].count + 1 };
            } else {
              reactions.push({ emoji, count: 1, reacted_by_viewer: true });
            }
          } else {
            const existing = reactions.findIndex((r) => r.emoji === emoji);
            if (existing >= 0) {
              if (reactions[existing].count <= 1) {
                reactions.splice(existing, 1);
              } else {
                reactions[existing] = { ...reactions[existing], count: reactions[existing].count - 1 };
              }
            }
          }
          return { ...m, reactions };
        }) }));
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
