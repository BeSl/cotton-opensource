import { ChatApiError, createChatApi, toFriendlyError } from "@cotton/chat-core/client";

const API_BASE_URL =
  import.meta.env.DEV
    ? ""
    : (import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, "") || "http://127.0.0.1:8008");

const api = createChatApi(
  import.meta.env.DEV ? "/api/v1" : `${API_BASE_URL}/api/v1`,
  import.meta.env.DEV
    ? `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws`
    : `${API_BASE_URL}/ws`,
);

export const request = api.request;
export const checkBackendReady = async () => {
  const result = await api.checkReady();
  return result.status === "ready";
};

export const resolveBackendMediaUrl = api.resolveMediaUrl;
export { API_BASE_URL, ChatApiError as ApiError, toFriendlyError };
