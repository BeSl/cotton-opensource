import { request } from "./client";
import type { Message, MessageAttachment, PaginatedMessagesQuery } from "../types/models";

export interface SendMessagePayload {
  content: string;
  message_type?: string;
  attachments?: MessageAttachment[];
  reply_to_message_id?: string;
}

export interface UploadAttachmentResponse {
  attachment: MessageAttachment;
}

function receiptsBody(messageIds: string[]) {
  return JSON.stringify({ message_ids: messageIds });
}

export function getMessages(token: string, roomId: string) {
  return request<Message[]>(`/messages/${roomId}`, { token });
}

export function getMessagesPage(token: string, roomId: string, query: PaginatedMessagesQuery = {}) {
  const params = new URLSearchParams();
  if (query.limit) params.set("limit", String(query.limit));
  if (query.before_created_at) params.set("before_created_at", query.before_created_at);
  if (query.before_id) params.set("before_id", query.before_id);
  const suffix = params.size ? `?${params.toString()}` : "";

  return request<Message[]>(`/messages/${roomId}${suffix}`, { token });
}

export function sendMessage(token: string, roomId: string, payload: SendMessagePayload) {
  return request<Message>(`/messages/${roomId}`, {
    method: "POST",
    token,
    body: JSON.stringify(payload),
  });
}

export function uploadAttachment(token: string, roomId: string, file: File) {
  const formData = new FormData();
  formData.append("file", file);

  return request<UploadAttachmentResponse>(`/messages/${roomId}/attachments`, {
    method: "POST",
    token,
    body: formData,
  });
}

export function markMessagesDelivered(token: string, roomId: string, messageIds: string[]) {
  if (messageIds.length === 0) return Promise.resolve({ ok: true });
  return request<{ ok: boolean }>(`/messages/${roomId}/receipts/delivered`, {
    method: "POST",
    token,
    body: receiptsBody(messageIds),
  });
}

export function markMessagesRead(token: string, roomId: string, messageIds: string[]) {
  if (messageIds.length === 0) return Promise.resolve({ ok: true });
  return request<{ ok: boolean }>(`/messages/${roomId}/receipts/read`, {
    method: "POST",
    token,
    body: receiptsBody(messageIds),
  });
}
