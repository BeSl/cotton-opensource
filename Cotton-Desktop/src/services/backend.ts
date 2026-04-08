import { createChatApi } from "../../../shared/chat-core/client";
import type { WsEvent } from "../../../shared/chat-core/types";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://45.131.214.96/api/v1";
const WS_BASE_URL = import.meta.env.VITE_WS_BASE_URL ?? "ws://45.131.214.96/ws";

export const backend = createChatApi(API_BASE_URL, WS_BASE_URL);

export type BackendEventHandler = (event: WsEvent) => void;
