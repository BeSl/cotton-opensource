class AudioController {
  private currentAudio: HTMLAudioElement | null = null;

  play(audio: HTMLAudioElement) {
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
