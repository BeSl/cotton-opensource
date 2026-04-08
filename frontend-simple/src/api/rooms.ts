import { request } from "./client";
import type { Room } from "../types/models";

export interface CreateRoomPayload {
  name: string;
  topic?: string;
  is_direct: boolean;
  member_ids?: string[];
  room_kind?: "group" | "server" | "server_text" | "server_voice" | "dm";
  server_id?: string;
  icon_url?: string;
}

export interface UpdateRoomPayload {
  name?: string;
  topic?: string;
  icon_url?: string;
}

export function getRooms(token: string, query?: string) {
  const search = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
  return request<Room[]>(`/rooms${search}`, { token });
}

export function getRoom(token: string, roomId: string) {
  return request<Room>(`/rooms/${roomId}`, { token });
}

export function createRoom(token: string, payload: CreateRoomPayload) {
  return request<Room>("/rooms", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export function createDirectRoom(token: string, userId: string) {
  return request<Room>("/rooms/direct", {
    method: "POST",
    token,
    body: JSON.stringify({ user_id: userId }),
  });
}

export function updateRoom(token: string, roomId: string, payload: UpdateRoomPayload) {
  return request<Room>(`/rooms/${roomId}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(payload),
  });
}

export function addRoomMembers(token: string, roomId: string, memberIds: string[]) {
  return request<Room>(`/rooms/${roomId}/members`, {
    method: "POST",
    token,
    body: JSON.stringify({ member_ids: memberIds }),
  });
}
