// Global audio controller to ensure only one audio plays at a time
class AudioController {
  private currentAudio: HTMLAudioElement | null = null;

  play(audio: HTMLAudioElement) {
    // Pause the currently playing audio if it exists and is different
    if (this.currentAudio && this.currentAudio !== audio) {
      this.currentAudio.pause();
    }
    this.currentAudio = audio;
  }

  pause(audio: HTMLAudioElement) {
    if (this.currentAudio === audio) {
      this.currentAudio = null;
    }
  }

  getCurrentAudio() {
    return this.currentAudio;
  }
}

export const audioController = new AudioController();
