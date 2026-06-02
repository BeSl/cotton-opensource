import type {
  ApiErrorPayload,
  AuthResponse,
  LiveKitTokenResponse,
  Message,
  MessageAttachment,
  DeleteMessageResponse,
  MessageContext,
  MessagePage,
  Room,
  UploadedAttachmentResponse,
  User,
  UserSessionSummary,
  UserProfileMediaResponse,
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

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
  display_name?: string | null;
}

export interface UpdateProfilePayload {
  display_name?: string | null;
  bio?: string | null;
  accent_color?: string | null;
}

export interface CreateRoomPayload {
  name: string;
  topic?: string;
  is_direct: boolean;
  member_ids?: string[];
  room_kind?: "group" | "server" | "server_text" | "server_voice" | "dm";
  server_id?: string;
  icon_url?: string;
}

export interface UpdateRoomPayload {
  name?: string;
  topic?: string;
  icon_url?: string;
}

export interface UpdateMessagePayload {
  content: string;
}

export interface SendMessagePayload {
  content: string;
  message_type?: string;
  attachments?: MessageAttachment[];
  reply_to_message_id?: string;
}

export interface PaginatedMessagesQuery {
  limit?: number;
  before_created_at?: string;
  before_id?: string;
}

export interface RequestMutationOptions {
  idempotencyKey?: string;
}

type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

type RequestOptions = {
  method?: HttpMethod;
  token?: string | null;
  body?: BodyInit | object | null;
  idempotencyKey?: string;
  headers?: Record<string, string>;
};

type FetchLike = typeof fetch;

function normalizeBody(body: RequestOptions["body"]) {
  if (!body) return undefined;
  if (body instanceof FormData) return body;
  if (typeof body === "string") return body;
  return JSON.stringify(body);
}

function isFormData(body: RequestOptions["body"]): body is FormData {
  return typeof FormData !== "undefined" && body instanceof FormData;
}

function buildNetworkFailureMessage(apiBaseUrl: string, wsBaseUrl?: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "unknown";
  const protocol = typeof window !== "undefined" ? window.location.protocol : "unknown";
  const online = typeof navigator !== "undefined" ? navigator.onLine : true;
  const hints: string[] = [];

  if (protocol === "https:" && apiBaseUrl.startsWith("http://")) {
    hints.push("possible_mixed_content");
  }

  return `Unable to reach the server. origin=${origin} protocol=${protocol} api=${apiBaseUrl}${wsBaseUrl ? ` ws=${wsBaseUrl}` : ""} online=${online}${hints.length ? ` hint=${hints.join(",")}` : ""}`;
}

export function createChatApi(apiBaseUrl: string, wsBaseUrl: string, fetchImpl: FetchLike = fetch) {
  const normalizedApiBaseUrl = apiBaseUrl.replace(/\/+$/, "");
  const normalizedWsBaseUrl = wsBaseUrl.replace(/\/+$/, "");
  const originBaseUrl = normalizedApiBaseUrl.replace(/\/api\/v1$/, "");

  const deviceHeaders = {
    "X-Device-Name":
      typeof navigator !== "undefined"
        ? `${navigator.platform || "Desktop"} ${navigator.userAgent.includes("Tauri") ? "Tauri" : "Web"}`
        : "Unknown device",
    "X-Device-Platform": typeof navigator !== "undefined" ? navigator.platform || "unknown" : "unknown",
  };

  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const response = await fetchImpl(`${normalizedApiBaseUrl}${path}`, {
      method: options.method ?? "GET",
      headers: {
        ...(isFormData(options.body) ? {} : { "Content-Type": "application/json" }),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        ...(options.idempotencyKey ? { "X-Idempotency-Key": options.idempotencyKey } : {}),
        ...options.headers,
      },
      body: normalizeBody(options.body),
    }).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Network request failed";
      throw new ChatApiError(
        buildNetworkFailureMessage(normalizedApiBaseUrl, normalizedWsBaseUrl) + ` cause=${message}`,
        0,
      );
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
    const response = await fetchImpl(`${originBaseUrl}/ready`, { method: "GET" }).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Network request failed";
      throw new ChatApiError(buildNetworkFailureMessage(originBaseUrl, normalizedWsBaseUrl) + ` cause=${message}`, 0);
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
    const response = await fetchImpl(`${originBaseUrl}/health`, { method: "GET" }).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Network request failed";
      throw new ChatApiError(buildNetworkFailureMessage(originBaseUrl, normalizedWsBaseUrl) + ` cause=${message}`, 0);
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
        headers: deviceHeaders,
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
        headers: deviceHeaders,
      }),
    refreshAuth: (refreshToken: string) =>
      request<AuthResponse>("/auth/refresh", {
        method: "POST",
        body: { refresh_token: refreshToken },
        headers: deviceHeaders,
      }),
    listSessions: (token: string) =>
      request<UserSessionSummary[]>("/auth/sessions", {
        token,
      }),
    revokeSession: (token: string, sessionId: string) =>
      request<{ ok: boolean; session_id: string }>(`/auth/sessions/${sessionId}`, {
        method: "DELETE",
        token,
      }),
    revokeOtherSessions: (token: string) =>
      request<{ ok: boolean; revoked_count: number }>("/auth/sessions/revoke-others", {
        method: "POST",
        token,
      }),
    logout: (token: string) =>
      request<{ ok: boolean }>("/auth/logout", {
        method: "POST",
        token,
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
    searchRooms: (token: string, query?: string) =>
      request<Room[]>(`/rooms${query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`, {
        token,
      }),
    getRoom: (token: string, roomId: string) =>
      request<Room>(`/rooms/${roomId}`, {
        token,
      }),
    createRoom: (token: string, payload: CreateRoomPayload, options: RequestMutationOptions = {}) =>
      request<Room>("/rooms", {
        method: "POST",
        token,
        body: payload,
        idempotencyKey: options.idempotencyKey,
      }),
    createDirectRoom: (token: string, userId: string, options: RequestMutationOptions = {}) =>
      request<Room>("/rooms/direct", {
        method: "POST",
        token,
        body: { user_id: userId },
        idempotencyKey: options.idempotencyKey,
      }),
    updateRoom: (token: string, roomId: string, payload: UpdateRoomPayload, options: RequestMutationOptions = {}) =>
      request<Room>(`/rooms/${roomId}`, {
        method: "PATCH",
        token,
        body: payload,
        idempotencyKey: options.idempotencyKey,
      }),
    deleteRoom: (token: string, roomId: string) =>
      request<{ ok: boolean; room_id: string }>(`/rooms/${roomId}`, {
        method: "DELETE",
        token,
      }),
    setRoomPinned: (token: string, roomId: string, pinned: boolean) =>
      request<Room>(`/rooms/${roomId}/pin`, {
        method: "PATCH",
        token,
        body: { pinned },
      }),
    addRoomMembers: (token: string, roomId: string, memberIds: string[], options: RequestMutationOptions = {}) =>
      request<Room>(`/rooms/${roomId}/members`, {
        method: "POST",
        token,
        body: { member_ids: memberIds },
        idempotencyKey: options.idempotencyKey,
      }),
    getThreadMessagesPage: (token: string, roomId: string, threadRootMessageId: string, query: PaginatedMessagesQuery = {}) => {
      const params = new URLSearchParams();
      if (query.limit) params.set("limit", String(query.limit));
      if (query.before_created_at) params.set("before_created_at", query.before_created_at);
      if (query.before_id) params.set("before_id", query.before_id);
      const suffix = params.size ? `?${params.toString()}` : "";

      return request<MessagePage<Message>>(`/messages/${roomId}/threads/${threadRootMessageId}${suffix}`, {
        token,
      });
    },
    getMessages: (token: string, roomId: string) =>
      request<MessagePage<Message>>(`/messages/${roomId}`, {
        token,
      }).then((page) => page.items),
    getMessagesPage: (token: string, roomId: string, query: PaginatedMessagesQuery = {}) => {
      const params = new URLSearchParams();
      if (query.limit) params.set("limit", String(query.limit));
      if (query.before_created_at) params.set("before_created_at", query.before_created_at);
      if (query.before_id) params.set("before_id", query.before_id);
      const suffix = params.size ? `?${params.toString()}` : "";

      return request<MessagePage<Message>>(`/messages/${roomId}${suffix}`, {
        token,
      });
    },
    searchMessages: (token: string, roomId: string, query: string, limit = 50) =>
      request<MessagePage<Message>>(
        `/messages/${roomId}/search?q=${encodeURIComponent(query.trim())}&limit=${encodeURIComponent(String(limit))}`,
        { token },
      ),
    getMessageContext: (token: string, roomId: string, messageId: string, before = 18, after = 18) =>
      request<MessageContext<Message>>(
        `/messages/${roomId}/context/${messageId}?before=${encodeURIComponent(String(before))}&after=${encodeURIComponent(String(after))}`,
        { token },
      ),
    markMessagesDelivered: (token: string, roomId: string, messageIds: string[], options: RequestMutationOptions = {}) =>
      request<{ ok: boolean }>(`/messages/${roomId}/receipts/delivered`, {
        method: "POST",
        token,
        body: { message_ids: messageIds },
        idempotencyKey: options.idempotencyKey,
      }),
    markMessagesRead: (token: string, roomId: string, messageIds: string[], options: RequestMutationOptions = {}) =>
      request<{ ok: boolean }>(`/messages/${roomId}/receipts/read`, {
        method: "POST",
        token,
        body: { message_ids: messageIds },
        idempotencyKey: options.idempotencyKey,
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
      options: RequestMutationOptions = {},
    ) =>
      request<Message>(`/messages/${roomId}`, {
        method: "POST",
        token,
        body: payload,
        idempotencyKey: options.idempotencyKey,
      }),
    updateMessage: (token: string, roomId: string, messageId: string, payload: UpdateMessagePayload) =>
      request<Message>(`/messages/${roomId}/${messageId}`, {
        method: "PATCH",
        token,
        body: payload,
      }),
    deleteMessage: (token: string, roomId: string, messageId: string) =>
      request<DeleteMessageResponse>(`/messages/${roomId}/${messageId}`, {
        method: "DELETE",
        token,
      }),
    uploadAttachment: (token: string, roomId: string, file: File, kind?: MessageAttachment["kind"]) => {
      const formData = new FormData();
      formData.append("file", file);
      if (kind) {
        formData.append("kind", kind);
      }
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
    getUsers: (token: string, query?: string) =>
      request<User[]>(`/users${query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`, {
        token,
      }),
    getUserById: (token: string, userId: string) =>
      request<User>(`/users/${userId}`, {
        token,
      }),
    getUserProfileMedia: (token: string, userId: string) =>
      request<UserProfileMediaResponse>(`/users/${userId}/media`, {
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
