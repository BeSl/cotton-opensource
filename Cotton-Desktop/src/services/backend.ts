import type {
  BackendAuthResponse,
  BackendMessage,
  BackendRoomSummary,
  BackendUser,
  BackendWsEvent,
} from "../types/chat";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://45.131.214.96/api/v1";
const WS_BASE_URL = import.meta.env.VITE_WS_BASE_URL ?? "ws://45.131.214.96/ws";
const ORIGIN_BASE_URL = API_BASE_URL.replace(/\/api\/v1$/, "");

type HttpMethod = "GET" | "POST" | "PATCH";

type ApiErrorPayload = {
  code?: string;
  error?: string;
  message?: string;
};

class BackendError extends Error {
  status: number;
  code?: string;

  constructor(
    message: string,
    status: number,
    code?: string,
  ) {
    super(message);
    this.name = "BackendError";
    this.status = status;
    this.code = code;
  }
}

async function request<T>(
  path: string,
  options: {
    method?: HttpMethod;
    token?: string | null;
    body?: unknown;
  } = {},
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  }).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Network request failed";
    throw new BackendError(`Failed to fetch: ${message}`, 0);
  });

  if (!response.ok) {
    let payload: ApiErrorPayload | null;
    try {
      payload = (await response.json()) as ApiErrorPayload;
    } catch {
      payload = null;
    }

    const message = payload?.message ?? payload?.error ?? `${response.status} ${response.statusText}`;
    throw new BackendError(message, response.status, payload?.code);
  }

  return response.json() as Promise<T>;
}

export const backend = {
  login: (username: string, password: string) =>
    request<BackendAuthResponse>("/auth/login", {
      method: "POST",
      body: { username, password },
    }),

  register: (payload: {
    username: string;
    email: string;
    password: string;
    displayName?: string;
  }) =>
    request<BackendAuthResponse>("/auth/register", {
      method: "POST",
      body: {
        username: payload.username,
        email: payload.email,
        password: payload.password,
        display_name: payload.displayName || null,
      },
    }),

  getCurrentUser: (token: string) =>
    request<BackendUser>("/users/me", {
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
    request<BackendUser>("/users/me", {
      method: "PATCH",
      token,
      body: payload,
    }),

  async uploadAvatar(token: string, file: File): Promise<BackendUser> {
    const formData = new FormData();
    formData.append("avatar", file);

    const response = await fetch(`${API_BASE_URL}/users/me/avatar`, {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    }).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Network request failed";
      throw new BackendError(`Failed to fetch: ${message}`, 0);
    });

    if (!response.ok) {
      throw new BackendError(`${response.status} ${response.statusText}`, response.status);
    }

    return response.json() as Promise<BackendUser>;
  },

  getRooms: (token: string) =>
    request<BackendRoomSummary[]>("/rooms", {
      token,
    }),

  checkReady: () =>
    fetch(`${ORIGIN_BASE_URL}/ready`, {
      method: "GET",
    }).then(async (response) => {
      if (!response.ok) {
        throw new BackendError(`${response.status} ${response.statusText}`, response.status);
      }
      return response.json() as Promise<{ status: string }>;
    }),

  getMessages: (token: string, roomId: string) =>
    request<BackendMessage[]>(`/messages/${roomId}`, {
      token,
    }),

  sendMessage: (token: string, roomId: string, content: string) =>
    request<BackendMessage>(`/messages/${roomId}`, {
      method: "POST",
      token,
      body: {
        content,
        message_type: "text",
      },
    }),

  createLiveKitToken: (token: string, roomId: string) =>
    request<{
      url: string;
      token: string;
      room_name: string;
    }>(`/livekit/rooms/${roomId}/token`, {
      method: "POST",
      token,
    }),

  connectWebSocket(token: string) {
    return new WebSocket(`${WS_BASE_URL}?token=${encodeURIComponent(token)}`);
  },

  resolveMediaUrl(path: string | null | undefined) {
    if (!path) return null;
    if (/^https?:\/\//i.test(path)) return path;
    return `${ORIGIN_BASE_URL}${path}`;
  },
};

export type BackendEventHandler = (event: BackendWsEvent) => void;
