import { request } from "./client";
import type { AuthResponse, User } from "../types/models";

export interface LoginPayload {
  username: string;
  password: string;
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
  display_name?: string;
}

export function login(payload: LoginPayload) {
  return request<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function register(payload: RegisterPayload) {
  return request<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getCurrentUser(token: string) {
  return request<User>("/users/me", { token });
}

export interface UpdateProfilePayload {
  display_name?: string | null;
  bio?: string | null;
  accent_color?: string | null;
}

export function updateProfile(token: string, payload: UpdateProfilePayload) {
  return request<User>("/users/me", {
    method: "PATCH",
    token,
    body: JSON.stringify(payload),
  });
}

export function uploadAvatar(token: string, file: File) {
  const formData = new FormData();
  formData.append("avatar", file);

  return request<User>("/users/me/avatar", {
    method: "POST",
    token,
    body: formData,
  });
}
