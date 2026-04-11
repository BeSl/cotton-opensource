import { useEffect, useRef, useState } from "react";
import { backend } from "../services/backend";

type LiveKitModule = typeof import("livekit-client");
type LiveKitRoom = import("livekit-client").Room;
type LiveKitRemoteParticipant = import("livekit-client").RemoteParticipant;
type LiveKitRemoteTrack = import("livekit-client").RemoteTrack;

interface UseLiveKitVoiceOptions {
  token: string;
  roomId: string | null;
  enabled: boolean;
  muted: boolean;
  inputDeviceId: string | null;
}

export function useLiveKitVoice({ token, roomId, enabled, muted, inputDeviceId }: UseLiveKitVoiceOptions) {
  const [connected, setConnected] = useState(false);
  const [participantCount, setParticipantCount] = useState(0);
  const [mode, setMode] = useState<"idle" | "livekit" | "fallback">("idle");
  const roomRef = useRef<LiveKitRoom | null>(null);
  const audioElementsRef = useRef<Map<string, HTMLMediaElement>>(new Map());
  const audioHostRef = useRef<HTMLDivElement | null>(null);

  function syncParticipantCount(room: LiveKitRoom | null) {
    if (!room) {
      setParticipantCount(0);
      return;
    }
    setParticipantCount(room.remoteParticipants.size + 1);
  }

  async function disconnect() {
    const room = roomRef.current;
    roomRef.current = null;
    if (room) {
      room.removeAllListeners();
      await room.disconnect();
    }
    audioElementsRef.current.forEach((element) => {
      element.remove();
    });
    audioElementsRef.current.clear();
    setConnected(false);
    setParticipantCount(0);
    setMode("idle");
  }

  useEffect(() => {
    if (!enabled || !roomId) {
      void disconnect();
      return;
    }
    const currentRoomId = roomId;

    let cancelled = false;

    async function connect() {
      try {
        const credentials = await backend.createLiveKitToken(token, currentRoomId);
        if (cancelled) return;
        const livekit = (await import("livekit-client")) as LiveKitModule;
        if (cancelled) return;

        const room = new livekit.Room();
        roomRef.current = room;
        setMode("livekit");

        room
          .on(
            livekit.RoomEvent.TrackSubscribed,
            (track: LiveKitRemoteTrack, _publication, participant: LiveKitRemoteParticipant) => {
              if (track.kind !== livekit.Track.Kind.Audio || !audioHostRef.current) return;
              const element = track.attach();
              element.setAttribute("playsinline", "true");
              audioHostRef.current.appendChild(element);
              audioElementsRef.current.set(participant.identity, element);
              syncParticipantCount(room);
            },
          )
          .on(
            livekit.RoomEvent.TrackUnsubscribed,
            (_track, _publication, participant: LiveKitRemoteParticipant) => {
              const element = audioElementsRef.current.get(participant.identity);
              if (element) {
                element.remove();
                audioElementsRef.current.delete(participant.identity);
              }
              syncParticipantCount(room);
            },
          )
          .on(livekit.RoomEvent.ParticipantConnected, () => syncParticipantCount(room))
          .on(livekit.RoomEvent.ParticipantDisconnected, (participant: LiveKitRemoteParticipant) => {
            const element = audioElementsRef.current.get(participant.identity);
            if (element) {
              element.remove();
              audioElementsRef.current.delete(participant.identity);
            }
            syncParticipantCount(room);
          })
          .on(livekit.RoomEvent.Disconnected, () => {
            setConnected(false);
            syncParticipantCount(null);
          });

        await room.connect(credentials.url, credentials.token);
        await room.localParticipant.setMicrophoneEnabled(true, inputDeviceId ? { deviceId: inputDeviceId } : undefined);
        if (muted) {
          await room.localParticipant.setMicrophoneEnabled(false);
        }
        setConnected(true);
        syncParticipantCount(room);
      } catch {
        setMode("fallback");
      }
    }

    void connect();

    return () => {
      cancelled = true;
      void disconnect();
    };
  }, [enabled, roomId, token]);

  useEffect(() => {
    const room = roomRef.current;
    if (!room || mode !== "livekit" || !connected) return;
    void room.localParticipant.setMicrophoneEnabled(!muted, inputDeviceId ? { deviceId: inputDeviceId } : undefined);
  }, [connected, inputDeviceId, mode, muted]);

  return {
    connected,
    participantCount,
    mode,
    disconnect,
    audioHostRef,
  };
}
