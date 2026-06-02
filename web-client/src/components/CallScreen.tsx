import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useRef, useState, type RefObject } from "react";
import { SafeImage } from "./SafeImage";
import styles from "./CallScreen.module.scss";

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

interface CallScreenProps {
  contactName: string;
  contactAvatar?: string;
  callStatus: string;
  mode: "incoming" | "outgoing" | "active";
  isMuted: boolean;
  isVideoEnabled: boolean;
  minimized: boolean;
  inputDevices: MediaDeviceInfo[];
  outputDevices: MediaDeviceInfo[];
  selectedInputDeviceId: string | null;
  selectedOutputDeviceId: string | null;
  onSelectInputDevice: (deviceId: string) => void;
  onSelectOutputDevice: (deviceId: string) => void;
  onToggleMute: () => void;
  onAcceptCall?: () => void;
  onDeclineCall?: () => void;
  onLeaveCall: () => void;
  onMinimize: () => void;
  onMaximize: () => void;
  onHide: () => void;
  voiceAudioHostRef: RefObject<HTMLDivElement | null>;
  localVideoTrack: MediaStreamTrack | null;
}

export function CallScreen({
  contactName,
  contactAvatar,
  callStatus,
  mode,
  isMuted,
  isVideoEnabled,
  minimized,
  inputDevices,
  outputDevices,
  selectedInputDeviceId,
  selectedOutputDeviceId,
  onSelectInputDevice,
  onSelectOutputDevice,
  onToggleMute,
  onAcceptCall,
  onDeclineCall,
  onLeaveCall,
  onMinimize,
  onMaximize,
  onHide,
  voiceAudioHostRef,
  localVideoTrack,
}: CallScreenProps) {
  const cameraRef = useRef<HTMLVideoElement | null>(null);
  const [showDevices, setShowDevices] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  useTrackPreview(localVideoTrack, cameraRef);

  useEffect(() => {
    if (mode !== "active") { setElapsed(0); return; }
    const id = setInterval(() => setElapsed((c) => c + 1), 1000);
    return () => clearInterval(id);
  }, [mode]);

  function formatElapsed(seconds: number) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  const statusLine = mode === "active" ? formatElapsed(elapsed) : callStatus;

  if (minimized) {
    return (
      <motion.button
        className={styles.minimizedPill}
        initial={{ y: 80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 80, opacity: 0 }}
        onClick={onMaximize}
      >
        <div className={styles.miniAvatar}>
          <SafeImage src={contactAvatar} alt={contactName} fallback={contactName.slice(0, 2).toUpperCase()} />
        </div>
        <div className={styles.miniInfo}>
          <div className={styles.miniName}>{contactName}</div>
          <div className={`${styles.miniStatus} ${mode === "active" ? styles.miniStatusActive : ""}`}>{isMuted ? "Muted" : statusLine}</div>
        </div>
        <div className={styles.miniActions}>
          <span className={styles.miniDot} />
          <button
            onClick={(e) => { e.stopPropagation(); onLeaveCall(); }}
            className={styles.miniEnd}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6.5 4.5h3l1.2 4-1.8 1.8a16 16 0 005.3 5.3l1.8-1.8 4 1.2v3A2 2 0 0118 20C10.3 20 4 13.7 4 6a2 2 0 012.5-1.5z"/>
              <path d="M23 1l-6 6M17 1l6 6"/>
            </svg>
          </button>
        </div>
      </motion.button>
    );
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.92 }}
        className={styles.overlay}
      >
        <div className={styles.glassBg} />

        <div className={styles.topBar}>
          <div className={styles.topLabel}>
            <span className={styles.topDot} />
            {statusLine}
          </div>
          <div className={styles.topActions}>
            <button onClick={onMinimize} className={styles.topBtn} title="Minimize">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 15l-6-6-6 6"/>
              </svg>
            </button>
            <button onClick={onHide} className={styles.topBtn} title="Hide">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 4L20 20M20 4L4 20"/>
              </svg>
            </button>
          </div>
        </div>

        {isVideoEnabled && localVideoTrack ? (
          <video ref={cameraRef} autoPlay muted playsInline className={styles.videoFull} />
        ) : (
          <div className={styles.center}>
            <div className={`${styles.avatarLarge} ${mode === "incoming" ? styles.avatarRinging : ""}`}>
              <SafeImage src={contactAvatar} alt={contactName} fallback={contactName.slice(0, 2).toUpperCase()} />
            </div>
            <div className={styles.name}>{contactName}</div>
            <div className={styles.status}>{statusLine}</div>
          </div>
        )}

        <div className={styles.controls}>
          <button onClick={onToggleMute} className={`${styles.circleBtn} ${isMuted ? styles.circleOff : styles.circleOn}`} title={isMuted ? "Unmute" : "Mute"}>
            {isMuted ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 4L20 20"/><path d="M9 9V6a3 3 0 116 0v8"/><path d="M6 11a6 6 0 0010.3 4.2"/><path d="M12 17v4M8 21h8"/>
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0012 0M12 17v4M8 21h8"/>
              </svg>
            )}
          </button>
          <button onClick={() => setShowDevices(!showDevices)} className={`${styles.circleBtn} ${showDevices ? styles.circleActive : styles.circleOn}`} title="Device settings">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v4M8 23h8"/>
            </svg>
          </button>
          {mode === "incoming" && onAcceptCall ? (
            <button onClick={onAcceptCall} className={`${styles.circleBtn} ${styles.circleAccept}`} title="Accept">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6.5 4.5h3l1.2 4-1.8 1.8a16 16 0 005.3 5.3l1.8-1.8 4 1.2v3A2 2 0 0118 20C10.3 20 4 13.7 4 6a2 2 0 012.5-1.5z"/>
              </svg>
            </button>
          ) : null}
          <button onClick={mode === "incoming" && onDeclineCall ? onDeclineCall : onLeaveCall} className={`${styles.circleBtn} ${styles.circleEnd}`} title={mode === "incoming" ? "Decline" : "End call"}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6.5 4.5h3l1.2 4-1.8 1.8a16 16 0 005.3 5.3l1.8-1.8 4 1.2v3A2 2 0 0118 20C10.3 20 4 13.7 4 6a2 2 0 012.5-1.5z"/>
              <path d="M23 1l-6 6M17 1l6 6"/>
            </svg>
          </button>
        </div>

        {showDevices && (
          <motion.div
            className={styles.devicePanel}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className={styles.deviceGroup}>
              <label className={styles.deviceLabel}>Microphone</label>
              <select
                value={selectedInputDeviceId ?? ""}
                onChange={(e) => onSelectInputDevice(e.target.value)}
                className={styles.deviceSelect}
              >
                {inputDevices.length === 0 && <option value="">Default</option>}
                {inputDevices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>{d.label || `Microphone ${d.deviceId.slice(0, 8)}`}</option>
                ))}
              </select>
            </div>
            <div className={styles.deviceGroup}>
              <label className={styles.deviceLabel}>Speaker</label>
              <select
                value={selectedOutputDeviceId ?? ""}
                onChange={(e) => onSelectOutputDevice(e.target.value)}
                className={styles.deviceSelect}
              >
                {outputDevices.length === 0 && <option value="">Default</option>}
                {outputDevices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>{d.label || `Speaker ${d.deviceId.slice(0, 8)}`}</option>
                ))}
              </select>
            </div>
          </motion.div>
        )}

        <div ref={voiceAudioHostRef} className={styles.audioHost} />
      </motion.div>
    </AnimatePresence>
  );
}