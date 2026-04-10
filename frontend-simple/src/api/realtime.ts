import { API_BASE_URL } from "./client";

export function createRealtimeSocket(token: string) {
  if (!API_BASE_URL) {
    const url = new URL(`${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws`);
    url.searchParams.set("token", token);
    return new WebSocket(url);
  }

  const url = new URL("/ws", API_BASE_URL);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.searchParams.set("token", token);
  return new WebSocket(url);
}
