import { Play, Pause } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { audioController } from "../utils/audioController";

export function VoiceMessage({ src, isOwn }: { src: string; isOwn: boolean }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [waveformData, setWaveformData] = useState<number[]>([]);

  useEffect(() => {
    // Generate random waveform for visual effect
    const data = Array.from({ length: 40 }, () => Math.random() * 0.6 + 0.4);
    setWaveformData(data);
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleLoadedMetadata = () => {
      setDuration(audio.duration);
    };

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
      audioController.pause(audio);
    };

    const handlePause = () => {
      // Check if this audio was paused by another audio
      if (audioController.getCurrentAudio() !== audio) {
        setIsPlaying(false);
      }
    };

    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("pause", handlePause);

    return () => {
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("pause", handlePause);
    };
  }, []);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      audioController.pause(audio);
    } else {
      audioController.play(audio);
      void audio.play();
    }
    setIsPlaying(!isPlaying);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const progress = duration > 0 ? currentTime / duration : 0;

  return (
    <div
      className={`flex items-center gap-3 rounded-[24px] px-4 py-3 ${
        isOwn
          ? "bg-gradient-to-br from-[#8fb0ff]/20 to-[#7698ef]/10 border border-[#8fb0ff]/20"
          : "bg-[var(--bubble-left)] border border-[var(--panel-border)]"
      }`}
      style={{ width: "315px", maxWidth: "100%" }}
    >
      <audio ref={audioRef} src={src} preload="metadata" />

      <button
        onClick={togglePlay}
        className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full transition-all ${
          isOwn
            ? "bg-gradient-to-br from-[#8fb0ff] to-[#7698ef] text-white hover:scale-105 shadow-lg"
            : "bg-[var(--text-strong)]/10 text-[var(--text-strong)] hover:bg-[var(--text-strong)]/15"
        }`}
      >
        {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
      </button>

      <div className="flex flex-1 flex-col gap-2">
        <div className="flex h-8 items-center gap-0.5">
          {waveformData.map((height, index) => {
            const barProgress = index / waveformData.length;
            const isActive = barProgress <= progress;
            return (
              <motion.div
                key={index}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ delay: index * 0.01, duration: 0.2 }}
                className={`w-1 rounded-full transition-all ${
                  isActive
                    ? isOwn
                      ? "bg-[#8fb0ff]"
                      : "bg-[var(--text-strong)]"
                    : isOwn
                      ? "bg-[#8fb0ff]/30"
                      : "bg-[var(--text-soft)]"
                }`}
                style={{
                  height: `${height * 100}%`,
                }}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between text-xs">
          <span className={isOwn ? "text-[#8fb0ff]" : "text-[var(--text-muted)]"}>
            {formatTime(currentTime)}
          </span>
          <span className={isOwn ? "text-[#8fb0ff]/60" : "text-[var(--text-soft)]"}>
            {formatTime(duration)}
          </span>
        </div>
      </div>
    </div>
  );
}
