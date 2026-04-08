import type { ApiErrorPayload } from "../types/models";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, "") || "http://45.131.214.96";

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function toFriendlyError(error: unknown, fallback = "Request failed"): string {
  if (error instanceof ApiError) {
    if (error.code === "auth_error") return error.message;
    if (error.code === "bad_request") return error.message;
    if (error.code === "not_found") return error.message;
    if (error.status === 401) return "Session expired. Please sign in again.";
    if (error.status === 403) return "You do not have permission to do that.";
    if (error.status >= 500) return "Server error. Please try again later.";
    return error.message || fallback;
  }

  if (error instanceof Error) {
    if (error.message.includes("Failed to fetch")) return "Unable to reach the server.";
    return error.message;
  }

  return fallback;
}

interface RequestOptions extends RequestInit {
  token?: string | null;
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { token, headers, ...rest } = options;
  const isFormData = typeof FormData !== "undefined" && rest.body instanceof FormData;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });

  if (!response.ok) {
    let payload: ApiErrorPayload | null = null;

    try {
      payload = (await response.json()) as ApiErrorPayload;
    } catch {
      payload = null;
    }

    throw new ApiError(
      payload?.message || payload?.error || `Request failed with status ${response.status}`,
      response.status,
      payload?.code,
    );
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function checkBackendReady(): Promise<boolean> {
  const response = await fetch(`${API_BASE_URL}/ready`, { method: "GET" }).catch(() => null);
  return Boolean(response?.ok);
}

export { API_BASE_URL };
