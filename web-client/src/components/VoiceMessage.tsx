import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { audioController } from "../utils/audioController";
import styles from "./VoiceMessage.module.scss";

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
      className={`${styles.player} ${isOwn ? styles.own : styles.other}`}
    >
      <audio ref={audioRef} src={src} preload="metadata" />
      <div className={styles.inner}>
        <button onClick={togglePlay} className={`${styles.playButton} ${isOwn ? styles.playOwn : styles.playOther}`}>
          {isPlaying ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg>
          )}
        </button>
        <div className={styles.waveformWrap}>
          <div className={styles.waveformHeader}>
            <span className={isOwn ? styles.labelOwn : styles.labelOther}>Voice message</span>
            <span className={isOwn ? styles.timeOwn : styles.timeOther}>{formatTime(duration)}</span>
          </div>
          <div className={styles.waveform}>
            {waveformData.map((height, index) => {
              const barProgress = index / waveformData.length;
              const isActive = barProgress <= progress;
              return (
                <div
                  key={index}
                  className={`${styles.bar} ${isActive ? (isOwn ? styles.barActiveOwn : styles.barActiveOther) : (isOwn ? styles.barInactiveOwn : styles.barInactiveOther)}`}
                  style={{
                    width: index % 6 === 0 ? "4px" : "3px",
                    height: `${Math.max(24, height * 100)}%`,
                  }}
                />
              );
            })}
          </div>
          <div className={styles.waveformFooter}>
            <span className={isOwn ? styles.timeOwn : styles.timeOther}>{formatTime(currentTime)}</span>
            <span className={isOwn ? styles.hintOwn : styles.hintOther}>Tap to {isPlaying ? "pause" : "listen"}</span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
