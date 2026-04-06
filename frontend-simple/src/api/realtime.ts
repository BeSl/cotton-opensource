import { API_BASE_URL } from "./client";

export function createRealtimeSocket(token: string) {
  const url = new URL("/ws", API_BASE_URL);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.searchParams.set("token", token);
  return new WebSocket(url);
}
