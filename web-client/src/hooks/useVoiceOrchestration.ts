import { useEffect, useMemo, useRef, useState } from "react";
import type { CallEvent, User, VoiceEvent, WsClientCommand } from "../types/models";

interface UseVoiceOrchestrationOptions {
  activeVoiceRoomId: string | null;
  currentUser: User;
  liveKitMode: "idle" | "livekit" | "fallback";
  muted: boolean;
  selectedInputDeviceId: string | null;
  selectedRoomId: string | null;
  send: (data: WsClientCommand) => void;
  setActiveVoiceRoomId: React.Dispatch<React.SetStateAction<string | null>>;
}

export function useVoiceOrchestration({
  activeVoiceRoomId,
  currentUser,
  liveKitMode,
  muted,
  selectedInputDeviceId,
  send,
  selectedRoomId,
  setActiveVoiceRoomId,
}: UseVoiceOrchestrationOptions) {
  const [voicePresenceByRoom, setVoicePresenceByRoom] = useState<Record<string, Record<string, VoiceEvent>>>({});

  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const audioElementsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const audioHostRef = useRef<HTMLDivElement | null>(null);

  const voiceAudience = useMemo(
    () => (activeVoiceRoomId ? Object.values(voicePresenceByRoom[activeVoiceRoomId] ?? {}).filter((entry) => entry.joined) : []),
    [activeVoiceRoomId, voicePresenceByRoom],
  );

  function sendCallSignal(roomId: string, targetUserId: string, payload: { action: "offer" | "answer" | "ice"; sdp?: string | null; candidate?: string | null; mid?: string | null; mline_index?: number | null }) {
    send({
      kind: "call.signal",
      call: {
        room_id: roomId,
        target_user_id: targetUserId,
        action: payload.action,
        sdp: payload.sdp ?? null,
        candidate: payload.candidate ?? null,
        mid: payload.mid ?? null,
        mline_index: payload.mline_index ?? null,
      },
    });
  }

  function removeRemoteAudio(userId: string) {
    const audio = audioElementsRef.current.get(userId);
    if (audio) {
      audio.srcObject = null;
      audio.remove();
      audioElementsRef.current.delete(userId);
    }
  }

  function cleanupPeer(userId: string) {
    const peer = peersRef.current.get(userId);
    if (peer) {
      peer.onicecandidate = null;
      peer.ontrack = null;
      peer.onconnectionstatechange = null;
      peer.close();
      peersRef.current.delete(userId);
    }
    removeRemoteAudio(userId);
  }

  function cleanupAllVoice() {
    peersRef.current.forEach((_, userId) => cleanupPeer(userId));
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
  }

  async function ensureLocalStream() {
    if (localStreamRef.current) return localStreamRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedInputDeviceId ? { deviceId: { exact: selectedInputDeviceId } } : true,
        video: false,
      });
      stream.getAudioTracks().forEach((track) => {
        track.enabled = !muted;
      });
      localStreamRef.current = stream;
      return stream;
    } catch {
      console.warn("Failed to access microphone");
      return null;
    }
  }

  async function refreshLocalStream() {
    if (!activeVoiceRoomId) return;
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        audio: selectedInputDeviceId ? { deviceId: { exact: selectedInputDeviceId } } : true,
        video: false,
      });
      nextStream.getAudioTracks().forEach((track) => {
        track.enabled = !muted;
      });
      const oldStream = localStreamRef.current;
      localStreamRef.current = nextStream;
      peersRef.current.forEach((peer) => {
        const newTrack = nextStream.getAudioTracks()[0];
        const sender = peer.getSenders().find((item) => item.track?.kind === "audio");
        if (sender && newTrack) {
          void sender.replaceTrack(newTrack);
        }
      });
      oldStream?.getTracks().forEach((track) => track.stop());
    } catch {
      console.warn("Failed to refresh microphone stream");
    }
  }

  function ensureRemoteAudio(userId: string, stream: MediaStream) {
    if (!audioHostRef.current) return;
    let audio = audioElementsRef.current.get(userId);
    if (!audio) {
      audio = document.createElement("audio");
      audio.autoplay = true;
      audio.setAttribute("playsinline", "true");
      audio.dataset.userId = userId;
      audioHostRef.current.appendChild(audio);
      audioElementsRef.current.set(userId, audio);
    }
    audio.srcObject = stream;
    void audio.play().catch(() => {
      const resume = () => { void audio?.play().catch(() => undefined); document.removeEventListener("click", resume); };
      document.addEventListener("click", resume, { once: true });
    });
  }

  async function ensurePeerConnection(roomId: string, remoteUserId: string) {
    const existing = peersRef.current.get(remoteUserId);
    if (existing) return existing;

    const stream = await ensureLocalStream();
    if (!stream) return null;

    const peer = new RTCPeerConnection({
      iceServers: [{ urls: ["stun:stun.l.google.com:19302"] }],
    });

    stream.getTracks().forEach((track) => peer.addTrack(track, stream));
    peer.onicecandidate = (event) => {
      if (!event.candidate) return;
      sendCallSignal(roomId, remoteUserId, {
        action: "ice",
        candidate: event.candidate.candidate,
        mid: event.candidate.sdpMid ?? null,
        mline_index: event.candidate.sdpMLineIndex ?? null,
      });
    };
    peer.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (remoteStream) ensureRemoteAudio(remoteUserId, remoteStream);
    };
    peer.onconnectionstatechange = () => {
      if (["failed", "closed", "disconnected"].includes(peer.connectionState)) {
        cleanupPeer(remoteUserId);
      }
    };

    peersRef.current.set(remoteUserId, peer);
    return peer;
  }

  async function startOfferWith(remoteUserId: string, roomId: string) {
    const peer = await ensurePeerConnection(roomId, remoteUserId);
    if (!peer || peer.signalingState !== "stable") return;
    const offer = await peer.createOffer({ offerToReceiveAudio: true });
    await peer.setLocalDescription(offer);
    sendCallSignal(roomId, remoteUserId, {
      action: "offer",
      sdp: offer.sdp,
    });
  }

  async function handleIncomingCallSignal(call: CallEvent) {
    if (call.user_id === currentUser.id) return;
    if (call.room_id !== activeVoiceRoomId) return;

    const peer = await ensurePeerConnection(call.room_id, call.user_id);
    if (!peer) return;

    if ((call.action === "offer" || call.action === "answer") && call.sdp) {
      const description = new RTCSessionDescription({
        type: call.action,
        sdp: call.sdp,
      });
      await peer.setRemoteDescription(description);
      if (call.action === "offer") {
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        sendCallSignal(call.room_id, call.user_id, {
          action: "answer",
          sdp: answer.sdp,
        });
      }
      return;
    }

    if (call.action === "ice" && call.candidate) {
      await peer.addIceCandidate(new RTCIceCandidate({
        candidate: call.candidate,
        sdpMid: call.mid ?? undefined,
        sdpMLineIndex: call.mline_index ?? undefined,
      }));
    }
  }

  function handleVoiceEvent(voice: VoiceEvent) {
    setVoicePresenceByRoom((current) => ({
      ...current,
      [voice.room_id]: {
        ...(current[voice.room_id] ?? {}),
        [voice.user_id]: voice,
      },
    }));

    if (liveKitMode !== "livekit" && voice.room_id === activeVoiceRoomId && voice.user_id !== currentUser.id) {
      if (!voice.joined) {
        cleanupPeer(voice.user_id);
      } else if (currentUser.id.localeCompare(voice.user_id) < 0) {
        void startOfferWith(voice.user_id, voice.room_id);
      }
    }
  }

  function handleCallEvent(call: CallEvent) {
    if (liveKitMode !== "livekit") {
      void handleIncomingCallSignal(call);
    }
  }

  function toggleVoiceRoom() {
    if (!selectedRoomId) return;
    const roomId = selectedRoomId;
    const nextJoined = activeVoiceRoomId !== roomId;
    setActiveVoiceRoomId(nextJoined ? roomId : null);
    if (!nextJoined) {
      cleanupAllVoice();
      setVoicePresenceByRoom((current) => ({
        ...current,
        [roomId]: {
          ...(current[roomId] ?? {}),
          [currentUser.id]: {
            room_id: roomId,
            user_id: currentUser.id,
            joined: false,
            muted,
            preferred_input_id: selectedInputDeviceId,
            video_enabled: false,
            screen_share_enabled: false,
          },
        },
      }));
    }
    send({
      kind: "voice.state",
      voice: {
        room_id: roomId,
        joined: nextJoined,
        muted,
        preferred_input_id: selectedInputDeviceId,
        video_enabled: false,
        screen_share_enabled: false,
      },
    });
  }

  useEffect(() => {
    if (!activeVoiceRoomId) return;
    send({
      kind: "voice.state",
      voice: {
        room_id: activeVoiceRoomId,
        joined: true,
        muted,
        preferred_input_id: selectedInputDeviceId,
        video_enabled: false,
        screen_share_enabled: false,
      },
    });
  }, [activeVoiceRoomId, muted, selectedInputDeviceId, send]);

  useEffect(() => {
    if (!activeVoiceRoomId) return;
    setVoicePresenceByRoom((current) => ({
      ...current,
      [activeVoiceRoomId]: {
        ...(current[activeVoiceRoomId] ?? {}),
        [currentUser.id]: {
          room_id: activeVoiceRoomId,
          user_id: currentUser.id,
          joined: true,
          muted,
          preferred_input_id: selectedInputDeviceId,
          video_enabled: false,
          screen_share_enabled: false,
        },
      },
    }));
  }, [activeVoiceRoomId, currentUser.id, muted, selectedInputDeviceId]);

  useEffect(() => {
    if (!activeVoiceRoomId) return;
    void refreshLocalStream();
  }, [activeVoiceRoomId, selectedInputDeviceId]);

  useEffect(() => {
    if (!localStreamRef.current) return;
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
  }, [muted]);

  useEffect(() => () => {
    cleanupAllVoice();
  }, []);

  return {
    audioHostRef,
    handleCallEvent,
    handleVoiceEvent,
    toggleVoiceRoom,
    voiceAudience,
    voicePresenceByRoom,
  };
}
