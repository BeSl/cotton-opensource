import { ChatApiError, createChatApi, toFriendlyError } from "@cotton/chat-core/client";

const DEFAULT_API_ORIGIN = "http://127.0.0.1:8008";

export const API_BASE_URL =
  import.meta.env.DEV
    ? ""
    : (import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, "") || DEFAULT_API_ORIGIN);

export const WS_BASE_URL =
  import.meta.env.DEV
    ? `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws`
    : `${API_BASE_URL}/ws`;

export const backend = createChatApi(
  import.meta.env.DEV ? "/api/v1" : `${API_BASE_URL}/api/v1`,
  WS_BASE_URL,
);

export const checkBackendReady = async () => {
  const result = await backend.checkReady();
  return result.status === "ready";
};

export const resolveBackendMediaUrl = backend.resolveMediaUrl;
export { ChatApiError as ApiError, toFriendlyError };
