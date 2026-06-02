import { invoke } from "@tauri-apps/api/core";
import type { UploadedAttachmentResponse } from "@cotton/chat-core/types";
import type { BackendUser } from "../types/chat";

const CHUNK_SIZE = 256 * 1024;

async function uploadFileInChunks(file: File) {
  const { session_id } = await invoke<{ session_id: string }>("upload_begin", {
    file_name: file.name,
    mime_type: file.type || "application/octet-stream",
  });

  const buffer = await file.arrayBuffer();
  for (let offset = 0; offset < buffer.byteLength; offset += CHUNK_SIZE) {
    const chunk = Array.from(new Uint8Array(buffer.slice(offset, offset + CHUNK_SIZE)));
    await invoke("upload_append_chunk", { session_id, chunk });
  }

  return session_id;
}

export const tauriUpload = {
  async uploadMessageAttachment(token: string, roomId: string, file: File, kind?: string) {
    const sessionId = await uploadFileInChunks(file);
    return invoke<UploadedAttachmentResponse>("upload_commit_message_attachment", {
      token,
      room_id: roomId,
      session_id: sessionId,
      kind: kind ?? null,
    });
  },
  async uploadAvatar(token: string, file: File) {
    const sessionId = await uploadFileInChunks(file);
    return invoke<BackendUser>("upload_commit_avatar", {
      token,
      session_id: sessionId,
    });
  },
};
