import { motion } from "framer-motion";
import { Camera, CameraOff, ChevronDown, Mic, MicOff, MonitorUp, Phone, PhoneOff, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, type RefObject } from "react";
import { Avatar } from "./Avatar";

function useTrackPreview(track: MediaStreamTrack | null, videoRef: RefObject<HTMLVideoElement | null>) {
  useEffect(() => {
    const node = videoRef.current;
    if (!node || !track) {
      if (node) node.srcObject = null;
      return;
    }

    const stream = new MediaStream([track]);
    node.srcObject = stream;
    void node.play().catch(() => undefined);

    return () => {
      if (node.srcObject === stream) {
        node.srcObject = null;
      }
    };
  }, [track, videoRef]);
}

export function CallScreen({
  contactName,
  contactAvatar,
  avatarFrom,
  avatarTo,
  callStatus,
  participantCount,
  participantNames,
  voiceDeviceLabel,
  mode,
  isMuted,
  isDeafened,
  isVideoEnabled,
  isScreenShareEnabled,
  inputDevices,
  outputDevices,
  selectedInputDeviceId,
  selectedOutputDeviceId,
  onSelectInputDevice,
  onSelectOutputDevice,
  onToggleMute,
  onToggleVideo,
  onToggleDeafen,
  onToggleScreenShare,
  canToggleScreenShare,
  onAcceptCall,
  onDeclineCall,
  onLeaveCall,
  onMinimize,
  onHide,
  voiceAudioHostRef,
  localVideoTrack,
  localScreenTrack,
}: {
  contactName: string;
  contactAvatar?: string;
  avatarFrom: string;
  avatarTo: string;
  callStatus: string;
  participantCount: number;
  participantNames: string[];
  voiceDeviceLabel: string | null;
  mode: "incoming" | "outgoing" | "active";
  isMuted: boolean;
  isDeafened: boolean;
  isVideoEnabled: boolean;
  isScreenShareEnabled: boolean;
  inputDevices: MediaDeviceInfo[];
  outputDevices: MediaDeviceInfo[];
  selectedInputDeviceId: string | null;
  selectedOutputDeviceId: string | null;
  onSelectInputDevice: (deviceId: string) => void;
  onSelectOutputDevice: (deviceId: string) => void;
  onToggleMute: () => void;
  onToggleVideo: () => void;
  onToggleDeafen: () => void;
  onToggleScreenShare: () => void;
  canToggleScreenShare: boolean;
  onAcceptCall?: () => void;
  onDeclineCall?: () => void;
  onLeaveCall: () => void;
  onMinimize: () => void;
  onHide: () => void;
  voiceAudioHostRef: RefObject<HTMLDivElement | null>;
  localVideoTrack: MediaStreamTrack | null;
  localScreenTrack: MediaStreamTrack | null;
}) {
  const cameraRef = useRef<HTMLVideoElement | null>(null);
  const screenRef = useRef<HTMLVideoElement | null>(null);

  useTrackPreview(localVideoTrack, cameraRef);
  useTrackPreview(localScreenTrack, screenRef);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 grid grid-cols-[minmax(0,1fr)_360px] overflow-hidden bg-[radial-gradient(circle_at_top,_rgba(126,180,255,0.18),transparent_28%),linear-gradient(160deg,#08111d_0%,#0f1725_45%,#111d2f_100%)] text-white"
    >
      <div className="relative min-w-0 overflow-hidden border-r border-white/10">
        {isScreenShareEnabled && localScreenTrack ? (
          <video ref={screenRef} autoPlay muted playsInline className="h-full w-full object-cover" />
        ) : isVideoEnabled && localVideoTrack ? (
          <video ref={cameraRef} autoPlay muted playsInline className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-6 px-10">
            <Avatar from={avatarFrom} to={avatarTo} imageUrl={contactAvatar} size="h-40 w-40" />
            <div className="text-center">
              <div className="text-4xl font-semibold tracking-[-0.03em]">{contactName}</div>
              <div className="mt-3 text-base text-white/60">{callStatus}</div>
            </div>
          </div>
        )}

        <div className="absolute left-6 top-6 flex items-center gap-3">
          <button onClick={onMinimize} className="rounded-full border border-white/10 bg-black/25 px-4 py-2 text-sm text-white/80 backdrop-blur-md">
            <span className="inline-flex items-center gap-2"><ChevronDown size={16} /> Minimize</span>
          </button>
          <button onClick={onHide} className="rounded-full border border-white/10 bg-black/25 px-4 py-2 text-sm text-white/80 backdrop-blur-md">
            Hide overlay
          </button>
        </div>

        <div className="absolute bottom-6 left-6 right-6 rounded-[28px] border border-white/10 bg-black/28 p-5 backdrop-blur-xl">
          <div className="flex items-end justify-between gap-6">
            <div>
              <div className="text-3xl font-semibold tracking-[-0.03em]">{contactName}</div>
              <div className="mt-2 text-sm uppercase tracking-[0.16em] text-white/50">
                {callStatus} · {participantCount} live
              </div>
              {participantNames.length > 0 ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {participantNames.map((name) => (
                    <span key={name} className="rounded-full border border-white/10 bg-white/6 px-3 py-1 text-xs text-white/75">
                      {name}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
            {voiceDeviceLabel ? <div className="text-xs uppercase tracking-[0.14em] text-white/45">{voiceDeviceLabel}</div> : null}
          </div>
        </div>
      </div>

      <aside className="flex flex-col gap-5 bg-[linear-gradient(180deg,rgba(255,255,255,0.04),rgba(255,255,255,0.02))] p-6">
        <div className="rounded-[28px] border border-white/10 bg-white/5 p-5">
          <div className="text-xs uppercase tracking-[0.16em] text-white/45">Session</div>
          <div className="mt-3 text-2xl font-semibold">{callStatus}</div>
          <div className="mt-2 text-sm text-white/60">Keep the call visible, minimize it, or hide it while you keep chatting.</div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button onClick={onToggleMute} className={`rounded-[24px] border p-4 text-left ${isMuted ? "border-white/8 bg-white/6" : "border-[#8fb0ff]/40 bg-[#8fb0ff]/18"}`}>
            {isMuted ? <MicOff size={18} /> : <Mic size={18} />}
            <div className="mt-4 text-sm font-medium">{isMuted ? "Muted" : "Mic live"}</div>
          </button>
          <button onClick={onToggleVideo} className={`rounded-[24px] border p-4 text-left ${isVideoEnabled ? "border-[#8fb0ff]/40 bg-[#8fb0ff]/18" : "border-white/8 bg-white/6"}`}>
            {isVideoEnabled ? <Camera size={18} /> : <CameraOff size={18} />}
            <div className="mt-4 text-sm font-medium">{isVideoEnabled ? "Camera on" : "Camera off"}</div>
          </button>
          <button onClick={onToggleDeafen} className={`rounded-[24px] border p-4 text-left ${isDeafened ? "border-white/8 bg-white/6" : "border-[#8fb0ff]/40 bg-[#8fb0ff]/18"}`}>
            {isDeafened ? <VolumeX size={18} /> : <Volume2 size={18} />}
            <div className="mt-4 text-sm font-medium">{isDeafened ? "Speakers off" : "Speakers on"}</div>
          </button>
          <button
            onClick={onToggleScreenShare}
            disabled={!canToggleScreenShare}
            className={`rounded-[24px] border p-4 text-left ${isScreenShareEnabled ? "border-[#8fb0ff]/40 bg-[#8fb0ff]/18" : "border-white/8 bg-white/6"} disabled:cursor-not-allowed disabled:opacity-45`}
          >
            <MonitorUp size={18} />
            <div className="mt-4 text-sm font-medium">{isScreenShareEnabled ? "Sharing screen" : "Share demo"}</div>
          </button>
        </div>

        {mode === "active" ? (
          <div className="grid gap-3">
            <label className="rounded-[24px] border border-white/10 bg-white/5 px-4 py-3">
              <div className="mb-2 text-[11px] uppercase tracking-[0.16em] text-white/45">Microphone</div>
              <select value={selectedInputDeviceId ?? ""} onChange={(e) => onSelectInputDevice(e.target.value)} className="w-full bg-transparent text-sm outline-none">
                {inputDevices.map((device) => <option key={device.deviceId} value={device.deviceId} className="bg-slate-900">{device.label || "Audio input"}</option>)}
              </select>
            </label>
            <label className="rounded-[24px] border border-white/10 bg-white/5 px-4 py-3">
              <div className="mb-2 text-[11px] uppercase tracking-[0.16em] text-white/45">Speaker</div>
              <select value={selectedOutputDeviceId ?? ""} onChange={(e) => onSelectOutputDevice(e.target.value)} className="w-full bg-transparent text-sm outline-none">
                {outputDevices.map((device) => <option key={device.deviceId} value={device.deviceId} className="bg-slate-900">{device.label || "Audio output"}</option>)}
              </select>
            </label>
          </div>
        ) : null}

        <div className="mt-auto flex items-center justify-center gap-4">
          {mode === "incoming" ? (
            <button onClick={onAcceptCall} className="flex h-16 w-16 items-center justify-center rounded-full bg-[#42d598] text-white shadow-[0_12px_32px_rgba(66,213,152,0.4)]">
              <Phone size={24} />
            </button>
          ) : null}
          <button onClick={mode === "incoming" ? onDeclineCall : onLeaveCall} className="flex h-18 w-18 items-center justify-center rounded-full bg-[#e35e68] px-6 py-5 text-white shadow-[0_14px_36px_rgba(227,94,104,0.42)]">
            {mode === "incoming" ? <PhoneOff size={24} /> : <PhoneOff size={24} />}
          </button>
        </div>

        <div ref={voiceAudioHostRef} className="sr-only" />
      </aside>
    </motion.div>
  );
}
