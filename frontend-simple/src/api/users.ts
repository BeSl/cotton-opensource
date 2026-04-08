import { request } from "./client";
import type { User } from "../types/models";

export function getUsers(token: string, query?: string) {
  const search = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
  return request<User[]>(`/users${search}`, { token });
}

export function getUserById(token: string, userId: string) {
  return request<User>(`/users/${userId}`, { token });
}
