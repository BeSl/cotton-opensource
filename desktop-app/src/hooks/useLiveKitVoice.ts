import { useEffect, useRef, useState } from "react";
import { tauriBackend } from "../services/tauriBackend";

type LiveKitModule = typeof import("livekit-client");
type LiveKitRoom = import("livekit-client").Room;
type LiveKitRemoteParticipant = import("livekit-client").RemoteParticipant;
type LiveKitRemoteTrack = import("livekit-client").RemoteTrack;
type LiveKitLocalTrackPublication = import("livekit-client").LocalTrackPublication;

interface UseLiveKitVoiceOptions {
  token: string | null;
  roomId: string | null;
  enabled: boolean;
  muted: boolean;
  deafened: boolean;
  videoEnabled: boolean;
  screenShareEnabled: boolean;
}

export function useLiveKitVoice({ token, roomId, enabled, muted, deafened, videoEnabled, screenShareEnabled }: UseLiveKitVoiceOptions) {
  const [connected, setConnected] = useState(false);
  const [participantCount, setParticipantCount] = useState(0);
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [mode, setMode] = useState<"idle" | "livekit" | "fallback">("idle");
  const [connectionState, setConnectionState] = useState<"idle" | "connecting" | "connected" | "reconnecting" | "disconnected">("idle");
  const [deviceLabel, setDeviceLabel] = useState<string | null>(null);
  const [inputDevices, setInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [outputDevices, setOutputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedInputDeviceId, setSelectedInputDeviceId] = useState<string | null>(null);
  const [selectedOutputDeviceId, setSelectedOutputDeviceId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [screenShareSupported, setScreenShareSupported] = useState<boolean>(typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia);
  const roomRef = useRef<LiveKitRoom | null>(null);
  const audioElementsRef = useRef<Map<string, HTMLMediaElement>>(new Map());
  const audioHostRef = useRef<HTMLDivElement | null>(null);
  const localVideoTrack = useRef<MediaStreamTrack | null>(null);
  const localScreenTrack = useRef<MediaStreamTrack | null>(null);

  function findLocalTrack(room: LiveKitRoom | null, sourceName: string) {
    if (!room) return null;
    const publications = Array.from(room.localParticipant.trackPublications.values()) as LiveKitLocalTrackPublication[];
    const publication = publications.find((entry) => String(entry.source).toLowerCase().includes(sourceName));
    return publication?.track?.mediaStreamTrack ?? null;
  }

  function syncParticipantCount(room: LiveKitRoom | null) {
    setParticipantCount(room ? room.remoteParticipants.size + 1 : 0);
    setParticipantIds(
      room
        ? [room.localParticipant.identity, ...Array.from(room.remoteParticipants.values()).map((participant) => participant.identity)]
        : [],
    );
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
    setParticipantIds([]);
    setMode("idle");
    setConnectionState("idle");
    setDeviceLabel(null);
    setError(null);
    localVideoTrack.current?.stop();
    localScreenTrack.current?.stop();
    localVideoTrack.current = null;
    localScreenTrack.current = null;
  }

  async function syncDevices() {
    const devices = await navigator.mediaDevices.enumerateDevices().catch(() => [] as MediaDeviceInfo[]);
    setInputDevices(devices.filter((device) => device.kind === "audioinput"));
    setOutputDevices(devices.filter((device) => device.kind === "audiooutput"));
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
        setConnectionState("connecting");
        if (!token) throw new Error("Missing auth token");
        if (!roomId) throw new Error("Missing room id");
        const credentials = await tauriBackend.createLiveKitToken(token, roomId);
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
            setConnectionState("disconnected");
            syncParticipantCount(null);
          })
          .on(livekit.RoomEvent.Reconnecting, () => {
            setConnectionState("reconnecting");
            setError("Reconnecting voice call...");
          })
          .on(livekit.RoomEvent.Reconnected, () => {
            setConnectionState("connected");
            setError(null);
          })
          .on(livekit.RoomEvent.MediaDevicesError, () => {
            setError("Audio device error. Check microphone permissions and selected device.");
          });

        await room.connect(credentials.url, credentials.token);
        await room.localParticipant.setMicrophoneEnabled(!muted);
        if (videoEnabled) {
          await room.localParticipant.setCameraEnabled(true).catch(() => undefined);
        }
        await syncDevices();
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        const preferredInput = devices.find((device) => device.kind === "audioinput" && device.label);
        const preferredOutput = devices.find((device) => device.kind === "audiooutput" && device.label);
        setSelectedInputDeviceId(preferredInput?.deviceId ?? null);
        setSelectedOutputDeviceId(preferredOutput?.deviceId ?? null);
        setDeviceLabel(preferredInput?.label ?? "Default microphone");
        setConnected(true);
        setConnectionState("connected");
        syncParticipantCount(room);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to start voice call";
        setError(message.includes("Permission") ? "Microphone access was denied" : "Unable to start voice call");
        setMode("fallback");
        setConnectionState("disconnected");
      }
    }

    void connect();

    return () => {
      cancelled = true;
      void disconnect();
    };
  }, [deafened, enabled, roomId, token, muted, videoEnabled]);

  useEffect(() => {
    const room = roomRef.current;
    if (!room || mode !== "livekit" || !connected) return;
    void room.localParticipant.setMicrophoneEnabled(!muted);
  }, [connected, mode, muted]);

  useEffect(() => {
    const room = roomRef.current;
    if (!room || mode !== "livekit" || !connected) return;

    void room.localParticipant.setCameraEnabled(videoEnabled).then(() => {
      localVideoTrack.current = findLocalTrack(room, "camera");
    }).catch(() => {
      setError("Unable to access camera");
    });
  }, [connected, mode, videoEnabled]);

  useEffect(() => {
    const room = roomRef.current;
    if (!room || mode !== "livekit" || !connected) return;

    if (!screenShareEnabled) {
      void room.localParticipant.setScreenShareEnabled(false).catch(() => undefined);
      localScreenTrack.current?.stop();
      localScreenTrack.current = null;
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setScreenShareSupported(false);
      setError("Screen sharing is not available on this device");
      return;
    }

    void room.localParticipant.setScreenShareEnabled(true).then(() => {
      localScreenTrack.current = findLocalTrack(room, "screen");
    }).catch(() => {
      setError("Unable to start screen sharing");
    });
  }, [connected, mode, screenShareEnabled]);

  useEffect(() => {
    audioElementsRef.current.forEach((element) => {
      element.volume = deafened ? 0 : 1;
    });
  }, [deafened]);

  useEffect(() => {
    void syncDevices();
  }, []);

  async function switchInputDevice(deviceId: string) {
    setSelectedInputDeviceId(deviceId);
    const room = roomRef.current as unknown as { switchActiveDevice?: (kind: string, id: string) => Promise<void> } | null;
    const input = inputDevices.find((device) => device.deviceId === deviceId);
    setDeviceLabel(input?.label ?? "Selected microphone");
    if (room?.switchActiveDevice) {
      try {
        await room.switchActiveDevice("audioinput", deviceId);
        setError(null);
      } catch {
        setError("Unable to switch microphone");
      }
    }
  }

  async function switchOutputDevice(deviceId: string) {
    setSelectedOutputDeviceId(deviceId);
    const targetLabel = outputDevices.find((device) => device.deviceId === deviceId)?.label ?? null;
    audioElementsRef.current.forEach((element) => {
      const sinkCapable = element as HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> };
      if (sinkCapable.setSinkId) {
        void sinkCapable.setSinkId(deviceId).catch(() => {
          setError("Unable to switch speaker output");
        });
      }
    });
    if (targetLabel) {
      setError(null);
    }
  }

  return {
    connected,
    participantCount,
    participantIds,
    mode,
    connectionState,
    deviceLabel,
    inputDevices,
    outputDevices,
    selectedInputDeviceId,
    selectedOutputDeviceId,
    switchInputDevice,
    switchOutputDevice,
    error,
    disconnect,
    audioHostRef,
    screenShareSupported,
    localVideoTrack: localVideoTrack.current,
    localScreenTrack: localScreenTrack.current,
  };
}
