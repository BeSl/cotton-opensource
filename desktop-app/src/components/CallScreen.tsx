import { motion } from "framer-motion";
import { Mic, MicOff, Phone, PhoneOff, Volume2, VolumeX, ChevronDown } from "lucide-react";
import type { RefObject } from "react";
import { Avatar } from "./Avatar";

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
  inputDevices,
  outputDevices,
  selectedInputDeviceId,
  selectedOutputDeviceId,
  onSelectInputDevice,
  onSelectOutputDevice,
  onToggleMute,
  onToggleDeafen,
  onAcceptCall,
  onDeclineCall,
  onLeaveCall,
  onMinimize,
  voiceAudioHostRef,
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
  inputDevices: MediaDeviceInfo[];
  outputDevices: MediaDeviceInfo[];
  selectedInputDeviceId: string | null;
  selectedOutputDeviceId: string | null;
  onSelectInputDevice: (deviceId: string) => void;
  onSelectOutputDevice: (deviceId: string) => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onAcceptCall?: () => void;
  onDeclineCall?: () => void;
  onLeaveCall: () => void;
  onMinimize: () => void;
  voiceAudioHostRef: RefObject<HTMLDivElement | null>;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-br from-[#1a2332] via-[#0f1724] to-[#0a0f1a]"
    >
      {/* Background effects */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/3 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#8fb0ff] opacity-[0.08] blur-[120px]" />
        <div className="absolute right-1/4 top-1/2 h-[400px] w-[400px] -translate-y-1/2 rounded-full bg-[#ab47bc] opacity-[0.06] blur-[100px]" />
      </div>

      {/* Minimize button */}
      <button
        onClick={onMinimize}
        className="absolute left-6 top-6 z-10 flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-white/80 backdrop-blur-sm transition hover:bg-white/10"
      >
        <ChevronDown size={16} />
        Minimize
      </button>

      {/* Main content */}
      <div className="relative z-10 flex flex-col items-center">
        {/* Avatar */}
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.1 }}
          className="relative"
        >
          <div className="relative">
            <Avatar
              from={avatarFrom}
              to={avatarTo}
              imageUrl={contactAvatar}
              size="h-40 w-40"
            />
            {/* Pulse animation */}
            <div className="absolute inset-0 -z-10 animate-pulse rounded-full bg-[#8fb0ff] opacity-20 blur-2xl" />
          </div>
        </motion.div>

        {/* Contact name */}
        <motion.h1
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="mt-8 text-4xl font-semibold tracking-[-0.02em] text-white"
        >
          {contactName}
        </motion.h1>

        {/* Call status */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="mt-3 text-lg text-white/60"
        >
          {callStatus} · {participantCount} participant{participantCount === 1 ? "" : "s"}
        </motion.div>

        {participantNames.length > 0 ? (
          <div className="mt-5 flex max-w-2xl flex-wrap items-center justify-center gap-2 px-6">
            {participantNames.map((name) => (
              <div
                key={name}
                className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs uppercase tracking-[0.12em] text-white/72 backdrop-blur-sm"
              >
                {name}
              </div>
            ))}
          </div>
        ) : null}

        {voiceDeviceLabel ? (
          <div className="mt-2 text-sm uppercase tracking-[0.14em] text-white/40">
            {voiceDeviceLabel}
          </div>
        ) : null}

        {/* Control buttons */}
        <motion.div
          initial={{ y: 30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="mt-16 flex items-center gap-6"
        >
          {mode === "active" ? (
            <>
              <button
                onClick={onToggleMute}
                className={`group relative flex h-16 w-16 items-center justify-center rounded-full transition-all ${
                  isMuted
                    ? "bg-white/10 text-white hover:bg-white/15"
                    : "bg-white text-slate-900 hover:bg-white/90"
                }`}
              >
                {isMuted ? <MicOff size={24} /> : <Mic size={24} />}
                <div className="absolute -bottom-8 text-sm text-white/60">
                  {isMuted ? "Unmute" : "Mute"}
                </div>
              </button>

              <button
                onClick={onLeaveCall}
                className="group relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#e05b67] to-[#d64d5a] text-white shadow-[0_20px_50px_rgba(224,91,103,0.4)] transition-all hover:scale-105 hover:shadow-[0_25px_60px_rgba(224,91,103,0.5)]"
              >
                <PhoneOff size={28} />
                <div className="absolute -bottom-8 text-sm text-white/60">End call</div>
              </button>

              <button
                onClick={onToggleDeafen}
                className={`group relative flex h-16 w-16 items-center justify-center rounded-full transition-all ${
                  isDeafened
                    ? "bg-white/10 text-white hover:bg-white/15"
                    : "bg-white text-slate-900 hover:bg-white/90"
                }`}
              >
                {isDeafened ? <VolumeX size={24} /> : <Volume2 size={24} />}
                <div className="absolute -bottom-8 text-sm text-white/60">
                  {isDeafened ? "Unmute" : "Speaker"}
                </div>
              </button>
            </>
          ) : (
            <>
              {mode === "incoming" ? (
                <button
                  onClick={onAcceptCall}
                  className="group relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#41d89b] to-[#31b57f] text-white shadow-[0_20px_50px_rgba(65,216,155,0.35)] transition-all hover:scale-105"
                >
                  <Phone size={28} />
                  <div className="absolute -bottom-8 text-sm text-white/60">Accept</div>
                </button>
              ) : null}
              <button
                onClick={mode === "incoming" ? onDeclineCall : onLeaveCall}
                className="group relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#e05b67] to-[#d64d5a] text-white shadow-[0_20px_50px_rgba(224,91,103,0.4)] transition-all hover:scale-105 hover:shadow-[0_25px_60px_rgba(224,91,103,0.5)]"
              >
                <PhoneOff size={28} />
                <div className="absolute -bottom-8 text-sm text-white/60">{mode === "incoming" ? "Decline" : "Cancel"}</div>
              </button>
            </>
          )}
        </motion.div>

        {/* Device selectors */}
        {mode === "active" ? (
          <motion.div
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="mt-24 grid w-full max-w-2xl gap-4 px-8 md:grid-cols-2"
          >
            <label className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4 backdrop-blur-sm">
              <div className="mb-2 text-xs uppercase tracking-[0.14em] text-white/50">
                Microphone
              </div>
              <select
                value={selectedInputDeviceId ?? ""}
                onChange={(e) => onSelectInputDevice(e.target.value)}
                className="w-full bg-transparent text-sm text-white outline-none"
              >
                {inputDevices.map((device) => (
                  <option key={device.deviceId} value={device.deviceId} className="bg-slate-800">
                    {device.label || "Audio input"}
                  </option>
                ))}
              </select>
            </label>

            <label className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4 backdrop-blur-sm">
              <div className="mb-2 text-xs uppercase tracking-[0.14em] text-white/50">
                Speaker
              </div>
              <select
                value={selectedOutputDeviceId ?? ""}
                onChange={(e) => onSelectOutputDevice(e.target.value)}
                className="w-full bg-transparent text-sm text-white outline-none"
              >
                {outputDevices.map((device) => (
                  <option key={device.deviceId} value={device.deviceId} className="bg-slate-800">
                    {device.label || "Audio output"}
                  </option>
                ))}
              </select>
            </label>
          </motion.div>
        ) : null}
      </div>

      {/* Hidden audio host */}
      <div ref={voiceAudioHostRef} className="sr-only" />
    </motion.div>
  );
}
