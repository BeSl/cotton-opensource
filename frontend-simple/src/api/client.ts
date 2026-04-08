import { ChatApiError, createChatApi, toFriendlyError } from "../../../shared/chat-core/client";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, "") || "http://45.131.214.96:8008";

const api = createChatApi(`${API_BASE_URL}/api/v1`, `${API_BASE_URL}/ws`);

export const request = api.request;
export const checkBackendReady = async () => {
  const result = await api.checkReady();
  return result.status === "ready";
};

export { API_BASE_URL, ChatApiError as ApiError, toFriendlyError };
