import { describe, it, expect, beforeEach } from "vitest";
import { audioController } from "../utils/audioController";

describe("audioController", () => {
  let audio1: HTMLAudioElement;
  let audio2: HTMLAudioElement;

  beforeEach(() => {
    audio1 = document.createElement("audio");
    audio2 = document.createElement("audio");
  });

  it("starts with no current audio", () => {
    expect(audioController.getCurrentAudio()).toBeNull();
  });

  it("sets current audio on play", () => {
    audioController.play(audio1);
    expect(audioController.getCurrentAudio()).toBe(audio1);
  });

  it("pauses previous audio when new one plays", () => {
    const pauseSpy = vi.fn();
    audio1.pause = pauseSpy;

    audioController.play(audio1);
    audioController.play(audio2);

    expect(pauseSpy).toHaveBeenCalledOnce();
    expect(audioController.getCurrentAudio()).toBe(audio2);
  });

  it("clears current audio on pause if same", () => {
    audioController.play(audio1);
    audioController.pause(audio1);
    expect(audioController.getCurrentAudio()).toBeNull();
  });

  it("does not clear current audio on pause if different", () => {
    audioController.play(audio1);
    audioController.pause(audio2);
    expect(audioController.getCurrentAudio()).toBe(audio1);
  });
});
