import { Play, Pause, Music2, Volume2, Disc3 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { audioController } from "../utils/audioController";

export function AudioPlayer({ 
  src, 
  fileName, 
  isOwn 
}: { 
  src: string; 
  fileName?: string;
  isOwn: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [albumArt, setAlbumArt] = useState<string | null>(null);
  const [trackTitle, setTrackTitle] = useState<string>("");
  const [artist, setArtist] = useState<string>("");

  // Clean filename - remove extension
  const cleanFileName = fileName 
    ? fileName.replace(/\.(mp3|m4a|wav|ogg|flac|aac|wma|webm|opus)$/i, "")
    : "Audio file";

  useEffect(() => {
    // Try to extract metadata from audio file
    const audio = audioRef.current;
    if (!audio) return;

    if (typeof window !== "undefined" && "jsmediatags" in window) {
      // @ts-ignore
      window.jsmediatags.read(src, {
        onSuccess: (tag: any) => {
          if (tag.tags.title) setTrackTitle(tag.tags.title);
          if (tag.tags.artist) setArtist(tag.tags.artist);
          if (tag.tags.picture) {
            const { data, format } = tag.tags.picture;
            const base64String = data.reduce((acc: string, byte: number) => acc + String.fromCharCode(byte), '');
            setAlbumArt(`data:${format};base64,${btoa(base64String)}`);
          }
        },
        onError: () => {
          // Fallback to filename
          setTrackTitle(cleanFileName);
        }
      });
    } else {
      // Fallback to filename
      setTrackTitle(cleanFileName);
    }
  }, [src, cleanFileName]);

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

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percentage = x / rect.width;
    const newTime = percentage * duration;
    
    audio.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    const newVolume = parseFloat(e.target.value);
    setVolume(newVolume);
    if (audio) audio.volume = newVolume;
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`group overflow-hidden rounded-[28px] backdrop-blur-[28px] ${
        isOwn
          ? "border border-[#8fb0ff]/22 bg-[linear-gradient(180deg,rgba(160,189,255,0.16),rgba(112,144,214,0.08))]"
          : "border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0.03)),rgba(17,25,38,0.28)]"
      }`}
      style={{ width: "360px", maxWidth: "100%" }}
    >
      <audio ref={audioRef} src={src} preload="metadata" />

      <div className="relative overflow-hidden p-4">
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),transparent_45%)]" />
        <div className="relative flex items-center gap-4">
        {albumArt ? (
          <img
            src={albumArt}
            alt="Album art"
            className="h-16 w-16 flex-shrink-0 rounded-[20px] object-cover shadow-[0_10px_24px_rgba(0,0,0,0.18)]"
          />
        ) : (
          <div
            className={`relative flex h-16 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded-[20px] ${
              isOwn
                ? "bg-[linear-gradient(160deg,#8fb0ff,#7698ef)]"
                : "bg-[linear-gradient(160deg,#47556e,#212c40)]"
            }`}
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.25),transparent_50%)]" />
            <Disc3 size={24} className="text-white/95" />
          </div>
        )}

        <div className="flex flex-1 flex-col gap-2">
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <span className={`inline-flex h-5 items-center rounded-full px-2 text-[10px] font-semibold uppercase tracking-[0.14em] ${
                isOwn ? "bg-white/16 text-white/78" : "bg-white/8 text-white/65"
              }`}>
                Audio
              </span>
              {artist ? (
                <span className="truncate text-[11px] text-[var(--text-soft)]">
                  {artist}
                </span>
              ) : null}
            </div>
            <div className="truncate text-[15px] font-semibold text-[var(--text-strong)]">
              {trackTitle || cleanFileName}
            </div>
          </div>

          <div
            onClick={handleSeek}
            className="group relative h-2.5 cursor-pointer rounded-full bg-black/12"
          >
            <div
              className={`h-full rounded-full transition-all ${
                isOwn
                  ? "bg-[linear-gradient(90deg,#c5d7ff,#8fb0ff)]"
                  : "bg-[linear-gradient(90deg,rgba(255,255,255,0.82),rgba(143,176,255,0.9))]"
              }`}
              style={{ width: `${progress}%` }}
            />
            <div
              className={`absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border border-white/50 opacity-0 shadow-[0_6px_12px_rgba(0,0,0,0.14)] transition-opacity group-hover:opacity-100 ${
                isOwn ? "bg-[#8fb0ff]" : "bg-[#b8ceff]"
              }`}
              style={{ left: `${progress}%`, transform: "translate(-50%, -50%)" }}
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs">
              <Music2 size={12} className={isOwn ? "text-[#d7e4ff]" : "text-[var(--text-soft)]"} />
              <span className={isOwn ? "text-[#dce7ff]" : "text-[var(--text-muted)]"}>
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>

            <div className="flex items-center gap-2 rounded-full bg-black/10 px-2.5 py-1">
              <Volume2 size={13} className={isOwn ? "text-[#d7e4ff]" : "text-[var(--text-muted)]"} />
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={volume}
                onChange={handleVolumeChange}
                className="h-1 w-16 cursor-pointer appearance-none rounded-full bg-black/10"
                style={{
                  background: `linear-gradient(to right, ${
                    isOwn ? "#c7d8ff" : "#8fb0ff"
                  } 0%, ${
                    isOwn ? "#c7d8ff" : "#8fb0ff"
                  } ${volume * 100}%, rgba(0,0,0,0.1) ${volume * 100}%, rgba(0,0,0,0.1) 100%)`,
                }}
              />
            </div>
          </div>
        </div>

        <button
          onClick={togglePlay}
          className={`flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full transition-all ${
            isOwn
              ? "bg-[linear-gradient(160deg,#c2d5ff,#8fb0ff)] text-[#19325f] hover:scale-105 shadow-[0_10px_24px_rgba(143,176,255,0.34)]"
              : "bg-[linear-gradient(160deg,#95b4ff,#7e9ef0)] text-white hover:scale-105 shadow-[0_10px_24px_rgba(76,102,164,0.26)]"
          }`}
        >
          {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
        </button>
        </div>
      </div>
    </motion.div>
  );
}
