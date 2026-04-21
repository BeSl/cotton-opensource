import { createChatApi } from "@cotton/chat-core/client";
import type { UserProfileMediaResponse, WsEvent } from "@cotton/chat-core/types";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { resolveRuntimeEndpoints } from "./runtimeProfile";

const runtimeEndpoints = resolveRuntimeEndpoints(import.meta.env, { location: window.location });
const runtimeFetch: typeof fetch = import.meta.env.DEV ? fetch : (tauriFetch as typeof fetch);

export const backend = createChatApi(
  runtimeEndpoints.apiBaseUrl,
  runtimeEndpoints.wsBaseUrl,
  runtimeFetch,
);

export type BackendEventHandler = (event: WsEvent) => void;

export async function fetchUserProfileMedia(token: string, userId: string) {
  return backend.getUserProfileMedia(token, userId) as Promise<UserProfileMediaResponse>;
}

export async function fetchPresenceSnapshot(token: string) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 8000);
  try {
    const response = await runtimeFetch(`${runtimeEndpoints.apiBaseUrl}/presence`, {
      signal: controller.signal,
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
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function addMessageReaction(token: string, roomId: string, messageId: string, emoji: string) {
  const response = await runtimeFetch(`${runtimeEndpoints.apiBaseUrl}/messages/${roomId}/${messageId}/reactions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ emoji }),
  });
  if (!response.ok) {
    throw new Error(`reaction add failed: ${response.status}`);
  }
  return response.json();
}

export async function removeMessageReaction(token: string, roomId: string, messageId: string, emoji: string) {
  const response = await runtimeFetch(`${runtimeEndpoints.apiBaseUrl}/messages/${roomId}/${messageId}/reactions/${encodeURIComponent(emoji)}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!response.ok) {
    throw new Error(`reaction remove failed: ${response.status}`);
  }
  return response.json();
}
