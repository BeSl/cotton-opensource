import { Play, Pause } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { audioController } from "../utils/audioController";

function buildWaveformSeed(seed: string) {
  let value = 0;
  for (let index = 0; index < seed.length; index += 1) {
    value = (value * 31 + seed.charCodeAt(index)) % 2147483647;
  }

  return Array.from({ length: 36 }, (_, index) => {
    value = (value * 48271) % 2147483647;
    const base = 0.32 + (value / 2147483647) * 0.68;
    const shape = 0.78 + Math.sin((index / 35) * Math.PI) * 0.26;
    return Math.min(1, base * shape);
  });
}

export function VoiceMessage({ src, isOwn }: { src: string; isOwn: boolean }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [waveformData, setWaveformData] = useState<number[]>([]);

  useEffect(() => {
    setWaveformData(buildWaveformSeed(src));
  }, [src]);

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
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`overflow-hidden rounded-[28px] border px-4 py-3 backdrop-blur-[24px] ${
        isOwn
          ? "border-[#8fb0ff]/20 bg-[linear-gradient(180deg,rgba(160,189,255,0.16),rgba(112,144,214,0.08))]"
          : "border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0.03)),rgba(17,25,38,0.28)]"
      }`}
      style={{ width: "315px", maxWidth: "100%" }}
    >
      <audio ref={audioRef} src={src} preload="metadata" />

      <div className="flex items-center gap-3">
        <button
          onClick={togglePlay}
          className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full transition-all ${
            isOwn
              ? "bg-[linear-gradient(160deg,#c2d5ff,#8fb0ff)] text-[#19325f] hover:scale-105 shadow-[0_10px_24px_rgba(143,176,255,0.34)]"
              : "bg-[linear-gradient(160deg,#95b4ff,#7e9ef0)] text-white hover:scale-105 shadow-[0_10px_24px_rgba(76,102,164,0.26)]"
          }`}
        >
          {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
        </button>

        <div className="flex flex-1 flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-semibold uppercase tracking-[0.16em] ${
              isOwn ? "text-[#dce7ff]" : "text-[var(--text-soft)]"
            }`}>
              Voice message
            </span>
            <span className={`text-xs ${isOwn ? "text-[#dce7ff]" : "text-[var(--text-muted)]"}`}>
              {formatTime(duration)}
            </span>
          </div>

          <div className="flex h-9 items-center gap-[3px]">
          {waveformData.map((height, index) => {
            const barProgress = index / waveformData.length;
            const isActive = barProgress <= progress;
            return (
              <motion.div
                key={index}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ delay: index * 0.01, duration: 0.2 }}
                className={`rounded-full transition-all ${
                  isActive
                    ? isOwn
                      ? "bg-[#dbe7ff]"
                      : "bg-[#9cb8ff]"
                    : isOwn
                      ? "bg-white/24"
                      : "bg-white/18"
                }`}
                style={{
                  width: index % 6 === 0 ? "4px" : "3px",
                  height: `${Math.max(24, height * 100)}%`,
                }}
              />
            );
          })}
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className={isOwn ? "text-[#dce7ff]" : "text-[var(--text-muted)]"}>
              {formatTime(currentTime)}
            </span>
            <span className={isOwn ? "text-white/50" : "text-[var(--text-soft)]"}>
              Tap to {isPlaying ? "pause" : "listen"}
            </span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
