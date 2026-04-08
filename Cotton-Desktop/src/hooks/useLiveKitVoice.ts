import { useEffect, useRef, useState } from "react";
import { backend } from "../services/backend";

type LiveKitModule = typeof import("livekit-client");
type LiveKitRoom = import("livekit-client").Room;
type LiveKitRemoteParticipant = import("livekit-client").RemoteParticipant;
type LiveKitRemoteTrack = import("livekit-client").RemoteTrack;

interface UseLiveKitVoiceOptions {
  token: string | null;
  roomId: string | null;
  enabled: boolean;
  muted: boolean;
  deafened: boolean;
}

export function useLiveKitVoice({ token, roomId, enabled, muted, deafened }: UseLiveKitVoiceOptions) {
  const [connected, setConnected] = useState(false);
  const [participantCount, setParticipantCount] = useState(0);
  const [mode, setMode] = useState<"idle" | "livekit" | "fallback">("idle");
  const [error, setError] = useState<string | null>(null);
  const roomRef = useRef<LiveKitRoom | null>(null);
  const audioElementsRef = useRef<Map<string, HTMLMediaElement>>(new Map());
  const audioHostRef = useRef<HTMLDivElement | null>(null);

  function syncParticipantCount(room: LiveKitRoom | null) {
    setParticipantCount(room ? room.remoteParticipants.size + 1 : 0);
  }

  async function disconnect() {
    const room = roomRef.current;
    roomRef.current = null;
    if (room) {
      room.removeAllListeners();
      await room.disconnect();
    }
    audioElementsRef.current.forEach((element) => element.remove());
    audioElementsRef.current.clear();
    setConnected(false);
    setParticipantCount(0);
    setMode("idle");
    setError(null);
  }

  useEffect(() => {
    if (!enabled || !roomId || !token) {
      void disconnect();
      return;
    }

    let cancelled = false;

    async function connect() {
      try {
        setError(null);
        if (!token) throw new Error("Missing auth token");
        if (!roomId) throw new Error("Missing room id");
        const credentials = await backend.createLiveKitToken(token, roomId);
        if (cancelled) return;
        const livekit = (await import("livekit-client")) as LiveKitModule;
        if (cancelled) return;

        const room = new livekit.Room();
        roomRef.current = room;
        setMode("livekit");

        room
          .on(livekit.RoomEvent.TrackSubscribed, (track: LiveKitRemoteTrack, _publication, participant: LiveKitRemoteParticipant) => {
            if (track.kind !== livekit.Track.Kind.Audio || !audioHostRef.current) return;
            const element = track.attach();
            element.setAttribute("playsinline", "true");
            element.volume = deafened ? 0 : 1;
            audioHostRef.current.appendChild(element);
            audioElementsRef.current.set(participant.identity, element);
            syncParticipantCount(room);
          })
          .on(livekit.RoomEvent.TrackUnsubscribed, (_track, _publication, participant: LiveKitRemoteParticipant) => {
            const element = audioElementsRef.current.get(participant.identity);
            if (element) {
              element.remove();
              audioElementsRef.current.delete(participant.identity);
            }
            syncParticipantCount(room);
          })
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
        await room.localParticipant.setMicrophoneEnabled(!muted);
        setConnected(true);
        syncParticipantCount(room);
      } catch {
        setError("Unable to start voice call");
        setMode("fallback");
      }
    }

    void connect();

    return () => {
      cancelled = true;
      void disconnect();
    };
  }, [deafened, enabled, roomId, token, muted]);

  useEffect(() => {
    const room = roomRef.current;
    if (!room || mode !== "livekit" || !connected) return;
    void room.localParticipant.setMicrophoneEnabled(!muted);
  }, [connected, mode, muted]);

  useEffect(() => {
    audioElementsRef.current.forEach((element) => {
      element.volume = deafened ? 0 : 1;
    });
  }, [deafened]);

  return {
    connected,
    participantCount,
    mode,
    error,
    disconnect,
    audioHostRef,
  };
}
