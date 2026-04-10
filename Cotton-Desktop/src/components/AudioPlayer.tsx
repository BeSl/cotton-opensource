import { Play, Pause, Music, Volume2 } from "lucide-react";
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
    ? fileName.replace(/\.(mp3|m4a|wav|ogg|flac|aac|wma|webm|opus)$/i, '')
    : 'Audio file';

  useEffect(() => {
    // Try to extract metadata from audio file
    const audio = audioRef.current;
    if (!audio) return;

    // Use jsmediatags library if available, otherwise use filename
    if (typeof window !== 'undefined' && 'jsmediatags' in window) {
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
      className={`overflow-hidden rounded-[24px] ${
        isOwn
          ? "bg-gradient-to-br from-[#8fb0ff]/15 to-[#7698ef]/10 border border-[#8fb0ff]/25"
          : "bg-[var(--bubble-left)] border border-[var(--panel-border)]"
      }`}
      style={{ width: "380px", maxWidth: "100%" }}
    >
      <audio ref={audioRef} src={src} preload="metadata" />

      <div className="flex items-center gap-4 p-4">
        {/* Album art or icon */}
        {albumArt ? (
          <img
            src={albumArt}
            alt="Album art"
            className="h-16 w-16 flex-shrink-0 rounded-[16px] object-cover"
          />
        ) : (
          <div
            className={`flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-[16px] ${
              isOwn
                ? "bg-gradient-to-br from-[#8fb0ff] to-[#7698ef]"
                : "bg-gradient-to-br from-[#6b7789] to-[#4a5568]"
            }`}
          >
            <Music size={28} className="text-white" />
          </div>
        )}

        <div className="flex flex-1 flex-col gap-2">
          {/* Track title and artist */}
          <div className="flex flex-col gap-0.5">
            <div className={`truncate text-sm font-semibold ${
              isOwn ? "text-[var(--text-strong)]" : "text-[var(--text-strong)]"
            }`}>
              {trackTitle || cleanFileName}
            </div>
            {artist && (
              <div className={`truncate text-xs ${
                isOwn ? "text-[#8fb0ff]/80" : "text-[var(--text-muted)]"
              }`}>
                {artist}
              </div>
            )}
          </div>

          {/* Progress bar */}
          <div
            onClick={handleSeek}
            className="group relative h-2 cursor-pointer rounded-full bg-black/10"
          >
            <div
              className={`h-full rounded-full transition-all ${
                isOwn
                  ? "bg-gradient-to-r from-[#8fb0ff] to-[#7698ef]"
                  : "bg-[var(--text-strong)]"
              }`}
              style={{ width: `${progress}%` }}
            />
            <div
              className={`absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full opacity-0 transition-opacity group-hover:opacity-100 ${
                isOwn ? "bg-[#8fb0ff]" : "bg-[var(--text-strong)]"
              }`}
              style={{ left: `${progress}%`, transform: "translate(-50%, -50%)" }}
            />
          </div>

          {/* Time and controls */}
          <div className="flex items-center justify-between">
            <span className={`text-xs ${
              isOwn ? "text-[#8fb0ff]" : "text-[var(--text-muted)]"
            }`}>
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>

            <div className="flex items-center gap-2">
              <Volume2 size={14} className={isOwn ? "text-[#8fb0ff]" : "text-[var(--text-muted)]"} />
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
                    isOwn ? "#8fb0ff" : "var(--text-strong)"
                  } 0%, ${
                    isOwn ? "#8fb0ff" : "var(--text-strong)"
                  } ${volume * 100}%, rgba(0,0,0,0.1) ${volume * 100}%, rgba(0,0,0,0.1) 100%)`,
                }}
              />
            </div>
          </div>
        </div>

        {/* Play button */}
        <button
          onClick={togglePlay}
          className={`flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full transition-all ${
            isOwn
              ? "bg-gradient-to-br from-[#8fb0ff] to-[#7698ef] text-white hover:scale-105 shadow-lg"
              : "bg-[var(--text-strong)]/10 text-[var(--text-strong)] hover:bg-[var(--text-strong)]/15"
          }`}
        >
          {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
        </button>
      </div>
    </motion.div>
  );
}
