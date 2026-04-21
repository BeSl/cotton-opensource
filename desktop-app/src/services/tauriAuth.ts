import { invoke } from "@tauri-apps/api/core";
import type { BackendAuthResponse, BackendUser, BackendUserSessionSummary } from "../types/chat";

type AuthCommandPayload = {
  username: string;
  password: string;
  email?: string | null;
  display_name?: string | null;
};

export const tauriAuth = {
  login: (username: string, password: string) =>
    invoke<BackendAuthResponse>("auth_login", {
      payload: { username, password } satisfies AuthCommandPayload,
    }),
  register: (payload: { username: string; email: string; password: string; display_name?: string | null }) =>
    invoke<BackendAuthResponse>("auth_register", {
      payload: {
        username: payload.username,
        email: payload.email,
        password: payload.password,
        display_name: payload.display_name ?? null,
      } satisfies AuthCommandPayload,
    }),
  refresh: (refreshToken: string) =>
    invoke<BackendAuthResponse>("auth_refresh", { refresh_token: refreshToken }),
  logout: (token: string) =>
    invoke<{ ok: boolean; session_id?: string | null; revoked_count?: number | null }>("auth_logout", { token }),
  listSessions: (token: string) =>
    invoke<BackendUserSessionSummary[]>("auth_list_sessions", { token }),
  revokeSession: (token: string, sessionId: string) =>
    invoke<{ ok: boolean; session_id?: string | null; revoked_count?: number | null }>("auth_revoke_session", {
      token,
      session_id: sessionId,
    }),
  revokeOtherSessions: (token: string) =>
    invoke<{ ok: boolean; session_id?: string | null; revoked_count?: number | null }>("auth_revoke_other_sessions", {
      token,
    }),
  getCurrentUser: (token: string) =>
    invoke<{ user: BackendUser }>("auth_get_current_user", { token }),
};
