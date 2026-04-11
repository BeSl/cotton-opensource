import { createChatApi } from "@cotton/chat-core/client";
import type { WsEvent } from "@cotton/chat-core/types";

const DEFAULT_API_BASE_URL = "http://127.0.0.1:8008/api/v1";
const DEFAULT_WS_BASE_URL = "ws://127.0.0.1:8008/ws";
const API_BASE_URL = import.meta.env.DEV
  ? "/api/v1"
  : (import.meta.env.VITE_API_BASE_URL ?? DEFAULT_API_BASE_URL);
const WS_BASE_URL = import.meta.env.DEV
  ? `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws`
  : (import.meta.env.VITE_WS_BASE_URL ?? DEFAULT_WS_BASE_URL);

export const backend = createChatApi(API_BASE_URL, WS_BASE_URL);

export type BackendEventHandler = (event: WsEvent) => void;
