import { request } from "./client";
import type { User } from "../types/models";

export function getUsers(token: string, query?: string) {
  const search = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
  return request<User[]>(`/api/v1/users${search}`, { token });
}
