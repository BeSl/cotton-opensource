import type { WsEvent, WsEventKind } from "./types";

const wsEventKinds = new Set<WsEventKind>([
  "chat.created",
  "chat.updated",
  "chat.deleted",
  "message.created",
  "message.updated",
  "message.deleted",
  "message.reaction",
  "message.receipt",
  "typing.updated",
  "presence.updated",
  "call.signal",
  "voice.updated",
]);

export function parseRealtimeEvent(payload: unknown): WsEvent | null {
  if (!payload) return null;

  if (typeof payload === "string") {
    try {
      return JSON.parse(payload) as WsEvent;
    } catch {
      return null;
    }
  }

  if (
    typeof payload === "object" &&
    payload !== null &&
    "kind" in payload &&
    typeof (payload as { kind?: unknown }).kind === "string" &&
    wsEventKinds.has((payload as { kind: WsEventKind }).kind)
  ) {
    return payload as WsEvent;
  }

  return null;
}
