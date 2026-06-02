import type { Message, Room } from "./types";

export function upsertById<T extends { id: string }>(current: T[], nextItem: T) {
  return current.some((entry) => entry.id === nextItem.id)
    ? current.map((entry) => (entry.id === nextItem.id ? nextItem : entry))
    : [nextItem, ...current];
}

export function sortRooms<T extends Pick<Room, "id" | "room_kind" | "server_id" | "position" | "updated_at" | "last_message" | "is_pinned" | "pinned_at">>(
  items: T[],
) {
  return [...items].sort((a, b) => {
    if ((a.is_pinned ?? false) !== (b.is_pinned ?? false)) {
      return a.is_pinned ? -1 : 1;
    }
    if (a.is_pinned && b.is_pinned) {
      const pinnedDelta = new Date(b.pinned_at || 0).getTime() - new Date(a.pinned_at || 0).getTime();
      if (pinnedDelta !== 0) return pinnedDelta;
    }
    if (a.room_kind === "server" && b.room_kind !== "server") return -1;
    if (b.room_kind === "server" && a.room_kind !== "server") return 1;
    if ((a.server_id || a.id) === (b.server_id || b.id)) return (a.position ?? 0) - (b.position ?? 0);
    return new Date(b.last_message?.created_at || b.updated_at).getTime() - new Date(a.last_message?.created_at || a.updated_at).getTime();
  });
}

export function upsertMessage<T extends Pick<Message, "id" | "created_at">>(list: T[], message: T) {
  return list.some((item) => item.id === message.id)
    ? list.map((item) => (item.id === message.id ? message : item))
    : [...list, message].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
}

export function mergeMessages<T extends Pick<Message, "id" | "created_at">>(current: T[], next: T[]) {
  const map = new Map(current.map((message) => [message.id, message]));
  next.forEach((message) => map.set(message.id, message));
  return [...map.values()].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
}

export function upsertRoom<T extends Pick<Room, "id" | "room_kind" | "server_id" | "position" | "updated_at" | "last_message" | "is_pinned" | "pinned_at">>(
  current: T[],
  nextRoom: T,
) {
  return sortRooms(
    current.some((entry) => entry.id === nextRoom.id)
      ? current.map((entry) => (entry.id === nextRoom.id ? nextRoom : entry))
      : [nextRoom, ...current],
  );
}

export function getPendingReceiptMessageIds<T extends Pick<Message, "sender_id" | "id" | "receipts">>(
  messages: T[],
  currentUserId: string,
) {
  return messages
    .filter((message) => message.sender_id !== currentUserId)
    .filter((message) => message.receipts.read_count < message.receipts.total_recipients)
    .map((message) => message.id);
}
