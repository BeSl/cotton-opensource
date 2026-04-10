import type { WsEvent } from "./types";

export function parseRealtimeEvent(payload: unknown): WsEvent | null {
  if (!payload) return null;

  if (typeof payload === "string") {
    try {
      return JSON.parse(payload) as WsEvent;
    } catch {
      return null;
    }
  }

  if (typeof payload === "object" && "kind" in payload) {
    return payload as WsEvent;
  }

  return null;
}
