import type {
  ApiErrorPayload,
  AuthResponse,
  LiveKitTokenResponse,
  Message,
  MessageAttachment,
  Room,
  UploadedAttachmentResponse,
  User,
} from "./types";

export class ChatApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ChatApiError";
    this.status = status;
    this.code = code;
  }
}

type HttpMethod = "GET" | "POST" | "PATCH";

type RequestOptions = {
  method?: HttpMethod;
  token?: string | null;
  body?: BodyInit | Record<string, unknown> | null;
};

function normalizeBody(body: RequestOptions["body"]) {
  if (!body) return undefined;
  if (body instanceof FormData) return body;
  if (typeof body === "string") return body;
  return JSON.stringify(body);
}

function isFormData(body: RequestOptions["body"]): body is FormData {
  return typeof FormData !== "undefined" && body instanceof FormData;
}

export function createChatApi(apiBaseUrl: string, wsBaseUrl: string) {
  const normalizedApiBaseUrl = apiBaseUrl.replace(/\/+$/, "");
  const normalizedWsBaseUrl = wsBaseUrl.replace(/\/+$/, "");
  const originBaseUrl = normalizedApiBaseUrl.replace(/\/api\/v1$/, "");

  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const response = await fetch(`${normalizedApiBaseUrl}${path}`, {
      method: options.method ?? "GET",
      headers: {
        ...(isFormData(options.body) ? {} : { "Content-Type": "application/json" }),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: normalizeBody(options.body),
    }).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Network request failed";
      throw new ChatApiError(`Failed to fetch: ${message}`, 0);
    });

    if (!response.ok) {
      let payload: ApiErrorPayload | null = null;
      try {
        payload = (await response.json()) as ApiErrorPayload;
      } catch {
        payload = null;
      }

      throw new ChatApiError(
        payload?.message ?? payload?.error ?? `${response.status} ${response.statusText}`,
        response.status,
        payload?.code,
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return response.json() as Promise<T>;
  }

  async function checkReady(): Promise<{ status: string }> {
    const response = await fetch(`${originBaseUrl}/ready`, { method: "GET" }).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Network request failed";
      throw new ChatApiError(`Failed to fetch: ${message}`, 0);
    });

    if (!response.ok) {
      let payload: ApiErrorPayload | null = null;
      try {
        payload = (await response.json()) as ApiErrorPayload;
      } catch {
        payload = null;
      }
      throw new ChatApiError(
        payload?.message ?? payload?.error ?? `${response.status} ${response.statusText}`,
        response.status,
        payload?.code,
      );
    }

    return response.json() as Promise<{ status: string }>;
  }

  async function checkHealth(): Promise<{ status: string }> {
    const response = await fetch(`${originBaseUrl}/health`, { method: "GET" }).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Network request failed";
      throw new ChatApiError(`Failed to fetch: ${message}`, 0);
    });

    if (!response.ok) {
      let payload: ApiErrorPayload | null = null;
      try {
        payload = (await response.json()) as ApiErrorPayload;
      } catch {
        payload = null;
      }
      throw new ChatApiError(
        payload?.message ?? payload?.error ?? `${response.status} ${response.statusText}`,
        response.status,
        payload?.code,
      );
    }

    return response.json() as Promise<{ status: string }>;
  }

  function connectWebSocket(token: string) {
    return new WebSocket(`${normalizedWsBaseUrl}?token=${encodeURIComponent(token)}`);
  }

  function resolveMediaUrl(path: string | null | undefined) {
    if (!path) return null;
    if (/^https?:\/\//i.test(path)) return path;
    return `${originBaseUrl}${path}`;
  }

  return {
    request,
    checkReady,
    checkHealth,
    connectWebSocket,
    resolveMediaUrl,
    login: (username: string, password: string) =>
      request<AuthResponse>("/auth/login", {
        method: "POST",
        body: { username, password },
      }),
    register: (payload: {
      username: string;
      email: string;
      password: string;
      display_name?: string | null;
    }) =>
      request<AuthResponse>("/auth/register", {
        method: "POST",
        body: payload,
      }),
    getCurrentUser: (token: string) =>
      request<User>("/users/me", {
        token,
      }),
    updateCurrentUser: (
      token: string,
      payload: {
        display_name?: string | null;
        bio?: string | null;
        accent_color?: string | null;
      },
    ) =>
      request<User>("/users/me", {
        method: "PATCH",
        token,
        body: payload,
      }),
    uploadAvatar: (token: string, file: File) => {
      const formData = new FormData();
      formData.append("avatar", file);
      return request<User>("/users/me/avatar", {
        method: "POST",
        token,
        body: formData,
      });
    },
    getRooms: (token: string) =>
      request<Room[]>("/rooms", {
        token,
      }),
    getMessages: (token: string, roomId: string) =>
      request<Message[]>(`/messages/${roomId}`, {
        token,
      }),
    markMessagesDelivered: (token: string, roomId: string, messageIds: string[]) =>
      request<{ ok: boolean }>(`/messages/${roomId}/receipts/delivered`, {
        method: "POST",
        token,
        body: { message_ids: messageIds },
      }),
    markMessagesRead: (token: string, roomId: string, messageIds: string[]) =>
      request<{ ok: boolean }>(`/messages/${roomId}/receipts/read`, {
        method: "POST",
        token,
        body: { message_ids: messageIds },
      }),
    sendMessage: (
      token: string,
      roomId: string,
      payload: {
        content: string;
        message_type?: string;
        attachments?: MessageAttachment[];
        reply_to_message_id?: string;
      },
    ) =>
      request<Message>(`/messages/${roomId}`, {
        method: "POST",
        token,
        body: payload,
      }),
    uploadAttachment: (token: string, roomId: string, file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      return request<UploadedAttachmentResponse>(`/messages/${roomId}/attachments`, {
        method: "POST",
        token,
        body: formData,
      });
    },
    createLiveKitToken: (token: string, roomId: string) =>
      request<LiveKitTokenResponse>(`/livekit/rooms/${roomId}/token`, {
        method: "POST",
        token,
      }),
  };
}

export function toFriendlyError(error: unknown, fallback = "Request failed"): string {
  if (error instanceof ChatApiError) {
    if (error.code === "auth_error") return error.message;
    if (error.code === "bad_request") return error.message;
    if (error.code === "not_found") return error.message;
    if (error.code === "rate_limited") return "Too many requests. Please slow down.";
    if (error.status === 401) return "Session expired. Please sign in again.";
    if (error.status === 403) return "You do not have permission to do that.";
    if (error.status >= 500) return "Server error. Please try again later.";
    return error.message || fallback;
  }

  if (error instanceof Error) {
    if (error.message.toLowerCase().includes("failed to fetch")) {
      return "Unable to reach the server.";
    }
    return error.message;
  }

  return fallback;
}
