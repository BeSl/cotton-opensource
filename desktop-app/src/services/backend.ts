import { createChatApi } from "@cotton/chat-core/client";
import type { UserProfileMediaResponse, WsEvent } from "@cotton/chat-core/types";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";

const DEFAULT_API_BASE_URL = "http://45.131.214.96:8008/api/v1";
const DEFAULT_WS_BASE_URL = "ws://45.131.214.96:8008/ws";
const API_BASE_URL = import.meta.env.DEV
  ? "/api/v1"
  : (import.meta.env.VITE_API_BASE_URL ?? DEFAULT_API_BASE_URL);
const WS_BASE_URL = import.meta.env.DEV
  ? `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws`
  : (import.meta.env.VITE_WS_BASE_URL ?? DEFAULT_WS_BASE_URL);
const runtimeFetch: typeof fetch = import.meta.env.DEV ? fetch : (tauriFetch as typeof fetch);

export const backend = createChatApi(API_BASE_URL, WS_BASE_URL, runtimeFetch);

export type BackendEventHandler = (event: WsEvent) => void;

export async function fetchUserProfileMedia(token: string, userId: string) {
  return backend.getUserProfileMedia(token, userId) as Promise<UserProfileMediaResponse>;
}

export async function fetchPresenceSnapshot(token: string) {
  const response = await runtimeFetch(`${API_BASE_URL}/presence`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error(`presence snapshot failed: ${response.status}`);
  }

  return (await response.json()) as {
    presence_by_user_id: Record<string, { user_id: string; state: string; last_seen_at: string }>;
  };
}
