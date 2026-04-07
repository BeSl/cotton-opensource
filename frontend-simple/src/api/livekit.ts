import { request } from "./client";
import type { LiveKitTokenResponse } from "../types/models";

export function getLiveKitRoomToken(token: string, roomId: string) {
  return request<LiveKitTokenResponse>(`/api/v1/livekit/rooms/${roomId}/token`, {
    method: "POST",
    token,
  });
}
