import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

type RealtimeStatus =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "degraded"
  | "offline";

type RealtimeStatusPayload = {
  status: RealtimeStatus;
  reason?: string | null;
};

let eventUnlisten: UnlistenFn | null = null;
let statusUnlisten: UnlistenFn | null = null;
let bridgeReady = false;

async function ensureBridge(
  onEvent: (payload: string) => void,
  onStatus: (payload: RealtimeStatusPayload) => void,
) {
  if (bridgeReady) return;
  eventUnlisten = await listen<string>("realtime:event", (event) => onEvent(event.payload));
  statusUnlisten = await listen<RealtimeStatusPayload>("realtime:status", (event) => onStatus(event.payload));
  bridgeReady = true;
}

export const tauriRealtime = {
  async connect(
    token: string,
    onEvent: (payload: string) => void,
    onStatus: (payload: RealtimeStatusPayload) => void,
  ) {
    await ensureBridge(onEvent, onStatus);
    await invoke("realtime_disconnect").catch(() => undefined);
    await invoke("realtime_connect", { token });
  },
  disconnect: () => invoke("realtime_disconnect"),
  sendCommand: (command: unknown) => invoke("realtime_send", { payload: JSON.stringify(command) }),
  async dispose() {
    await Promise.all([eventUnlisten?.(), statusUnlisten?.()].filter(Boolean));
    eventUnlisten = null;
    statusUnlisten = null;
    bridgeReady = false;
  },
};
