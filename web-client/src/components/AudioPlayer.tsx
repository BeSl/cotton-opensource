import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { audioController } from "../utils/audioController";
import styles from "./AudioPlayer.module.scss";

export function AudioPlayer({
  src,
  fileName,
  isOwn,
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

  const cleanFileName = fileName
    ? fileName.replace(/\.(mp3|m4a|wav|ogg|flac|aac|wma|webm|opus)$/i, "")
    : "Audio file";

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const handleLoadedMetadata = () => setDuration(audio.duration);
    const handleTimeUpdate = () => setCurrentTime(audio.currentTime);
    const handleEnded = () => { setIsPlaying(false); setCurrentTime(0); audioController.pause(audio); };
    const handlePause = () => { if (audioController.getCurrentAudio() !== audio) setIsPlaying(false); };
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
    audio.currentTime = percentage * duration;
    setCurrentTime(audio.currentTime);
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
      className={`${styles.player} ${isOwn ? styles.own : styles.other}`}
    >
      <audio ref={audioRef} src={src} preload="metadata" />
      <div className={styles.inner}>
        <div className={styles.artWrap}>
          <div className={`${styles.art} ${isOwn ? styles.artOwn : styles.artOther}`}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/>
            </svg>
          </div>
          <button onClick={togglePlay} className={`${styles.playButton} ${isOwn ? styles.playOwn : styles.playOther}`}>
            {isPlaying ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg>
            )}
          </button>
        </div>
        <div className={styles.info}>
          <div className={styles.badgeWrap}>
            <span className={`${styles.badge} ${isOwn ? styles.badgeOwn : styles.badgeOther}`}>Audio</span>
          </div>
          <div className={styles.fileName}>{cleanFileName}</div>
          <div onClick={handleSeek} className={styles.seekBar}>
            <div className={`${styles.seekFill} ${isOwn ? styles.seekFillOwn : styles.seekFillOther}`} style={{ width: `${progress}%` }} />
            <div className={`${styles.seekThumb} ${isOwn ? styles.thumbOwn : styles.thumbOther}`} style={{ left: `${progress}%` }} />
          </div>
          <div className={styles.footer}>
            <div className={styles.time}>{formatTime(currentTime)} / {formatTime(duration)}</div>
            <div className={styles.volume}>
              <label className={styles.volumeLabel}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z"/>
                </svg>
                <input
                  type="range"
                  min="0" max="1" step="0.01"
                  value={volume}
                  onChange={handleVolumeChange}
                  className={styles.volumeSlider}
                  style={{
                    background: `linear-gradient(to right, ${isOwn ? "#c7d8ff" : "#8fb0ff"} 0%, ${isOwn ? "#c7d8ff" : "#8fb0ff"} ${volume * 100}%, rgba(0,0,0,0.1) ${volume * 100}%, rgba(0,0,0,0.1) 100%)`,
                  }}
                />
              </label>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
