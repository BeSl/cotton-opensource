import { invoke } from "@tauri-apps/api/core";
import type {
  BackendMessage,
  BackendRoomSummary,
  BackendUser,
  LiveKitTokenResponse,
  DeleteMessageResponse,
  UserProfileMediaResponse,
} from "../types/chat";

function buildQueryString(query: Record<string, string | number | undefined | null>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }
  const next = params.toString();
  return next ? `?${next}` : "";
}

export const tauriBackend = {
  getRooms: (token: string) => invoke<BackendRoomSummary[]>("rooms_list", { token }),
  searchRooms: (token: string, query?: string) => invoke<BackendRoomSummary[]>("rooms_search", { token, query: query ?? null }),
  getRoom: (token: string, roomId: string) => invoke<BackendRoomSummary>("room_get", { token, room_id: roomId }),
  createRoom: (token: string, payload: object, idempotencyKey?: string) =>
    invoke<BackendRoomSummary>("room_create", { token, payload, idempotency_key: idempotencyKey ?? null }),
  createDirectRoom: (token: string, userId: string, idempotencyKey?: string) =>
    invoke<BackendRoomSummary>("room_create_direct", { token, user_id: userId, idempotency_key: idempotencyKey ?? null }),
  updateRoom: (token: string, roomId: string, payload: object, idempotencyKey?: string) =>
    invoke<BackendRoomSummary>("room_update", { token, room_id: roomId, payload, idempotency_key: idempotencyKey ?? null }),
  deleteRoom: (token: string, roomId: string) =>
    invoke<{ ok: boolean; room_id: string }>("room_delete", { token, room_id: roomId }),
  setRoomPinned: (token: string, roomId: string, pinned: boolean) =>
    invoke<BackendRoomSummary>("room_set_pinned", { token, room_id: roomId, pinned }),
  addRoomMembers: (token: string, roomId: string, memberIds: string[], idempotencyKey?: string) =>
    invoke<BackendRoomSummary>("room_add_members", { token, room_id: roomId, member_ids: memberIds, idempotency_key: idempotencyKey ?? null }),
  getMessages: async (token: string, roomId: string, query?: string) => {
    const page = await invoke<{ items: BackendMessage[] }>("messages_list", { token, room_id: roomId, query: query ?? null });
    return page.items;
  },
  getMessagesPage: (token: string, roomId: string, query = {}) =>
    invoke<{ items: BackendMessage[]; limit: number; has_more: boolean; next_cursor: unknown }>("messages_list", {
      token,
      room_id: roomId,
      query: buildQueryString(query as Record<string, string | number | undefined | null>),
    }),
  searchMessages: (token: string, roomId: string, query: string, limit = 50) =>
    invoke<{ items: BackendMessage[]; limit: number; has_more: boolean; next_cursor: unknown }>("messages_search", {
      token,
      room_id: roomId,
      q: query,
      limit,
    }),
  getMessageContext: (token: string, roomId: string, messageId: string, before = 18, after = 18) =>
    invoke<{ items: BackendMessage[]; anchor_message_id: string }>("message_context", {
      token,
      room_id: roomId,
      message_id: messageId,
      before,
      after,
    }),
  getThreadMessagesPage: (token: string, roomId: string, threadRootMessageId: string, query = {}) =>
    invoke<{ items: BackendMessage[]; limit: number; has_more: boolean; next_cursor: unknown }>("thread_messages", {
      token,
      room_id: roomId,
      thread_root_message_id: threadRootMessageId,
      query: buildQueryString(query as Record<string, string | number | undefined | null>),
    }),
  markMessagesDelivered: (token: string, roomId: string, messageIds: string[], idempotencyKey?: string) =>
    invoke<{ ok: boolean }>("messages_mark_delivered", { token, room_id: roomId, message_ids: messageIds, idempotency_key: idempotencyKey ?? null }),
  markMessagesRead: (token: string, roomId: string, messageIds: string[], idempotencyKey?: string) =>
    invoke<{ ok: boolean }>("messages_mark_read", { token, room_id: roomId, message_ids: messageIds, idempotency_key: idempotencyKey ?? null }),
  sendMessage: (token: string, roomId: string, payload: object, idempotencyKey?: string) =>
    invoke<BackendMessage>("message_send", { token, room_id: roomId, payload, idempotency_key: idempotencyKey ?? null }),
  updateMessage: (token: string, roomId: string, messageId: string, payload: object) =>
    invoke<BackendMessage>("message_update", { token, room_id: roomId, message_id: messageId, payload }),
  deleteMessage: (token: string, roomId: string, messageId: string) =>
    invoke<DeleteMessageResponse>("message_delete", { token, room_id: roomId, message_id: messageId }),
  getUsers: (token: string, query?: string) =>
    invoke<BackendUser[]>("users_search", { token, query: query ?? null }),
  getUserById: (token: string, userId: string) =>
    invoke<BackendUser>("user_get", { token, user_id: userId }),
  updateCurrentUser: (token: string, payload: object) =>
    invoke<BackendUser>("current_user_update", { token, payload }),
  getUserProfileMedia: (token: string, userId: string) =>
    invoke<UserProfileMediaResponse>("user_profile_media", { token, user_id: userId }),
  createLiveKitToken: (token: string, roomId: string) =>
    invoke<LiveKitTokenResponse>("livekit_create_token", { token, room_id: roomId }),
};
