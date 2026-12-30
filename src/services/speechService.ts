import type { SpeechSettings } from "@/types/recognition";

export interface AvailableVoice {
  voiceURI: string;
  name: string;
  lang: string;
  default: boolean;
}

/**
 * Browser Web Speech API wrapper with automatic local `espeak-ng` WAV fallback.
 *
 * 1. Uses `window.speechSynthesis` when browser TTS voices are available.
 * 2. If `getVoices()` is empty or `speechSynthesis` fails with `synthesis-failed`
 *    (common in sandboxed Linux browsers), automatically falls back to `/api/speak`
 *    served by the local Vite dev/preview middleware using `espeak-ng`.
 */
class SpeechService {
  private synth: SpeechSynthesis | null =
    typeof window !== "undefined" && "speechSynthesis" in window
      ? window.speechSynthesis
      : null;

  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private pendingTimer: number | null = null;
  private preferLocalFallback = false;

  isSupported(): boolean {
    return this.synth !== null || typeof Audio !== "undefined";
  }

  isUsingLocalFallback(): boolean {
    if (!this.synth) return true;
    return this.preferLocalFallback || this.synth.getVoices().length === 0;
  }

  unlock(): void {
    if (!this.synth) return;
    try {
      this.synth.resume();
    } catch {
      // Ignore resume errors
    }
  }

  getVoices(languagePrefix = "en"): AvailableVoice[] {
    if (!this.synth) return [];
    const all = this.synth.getVoices();
    const filtered = languagePrefix
      ? all.filter((v) =>
          v.lang.toLowerCase().startsWith(languagePrefix.toLowerCase())
        )
      : all;

    const list = filtered.length > 0 ? filtered : all;
    return list.map((v) => ({
      voiceURI: v.voiceURI,
      name: v.name,
      lang: v.lang,
      default: v.default,
    }));
  }

  subscribeVoicesChanged(callback: () => void): () => void {
    if (!this.synth) return () => {};
    this.synth.addEventListener("voiceschanged", callback);
    return () => {
      this.synth?.removeEventListener("voiceschanged", callback);
    };
  }

  private playLocalFallback(
    text: string,
    rate: number,
    callbacks?: {
      onStart?: () => void;
      onEnd?: () => void;
      onError?: (reason: string) => void;
    }
  ): boolean {
    if (typeof Audio === "undefined") {
      callbacks?.onError?.("audio-playback-unsupported");
      return false;
    }

    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.src = "";
      this.currentAudio = null;
    }

    const params = new URLSearchParams({
      text: text.trim(),
      rate: String(Math.min(2, Math.max(0.5, rate))),
    });
    const audio = new Audio(`/api/speak?${params.toString()}`);
    this.currentAudio = audio;

    audio.onplay = () => callbacks?.onStart?.();
    audio.onended = () => {
      if (this.currentAudio === audio) {
        this.currentAudio = null;
      }
      callbacks?.onEnd?.();
    };
    audio.onerror = () => {
      if (this.currentAudio === audio) {
        this.currentAudio = null;
      }
      callbacks?.onError?.("local-tts-unavailable");
    };

    audio.play().catch(() => {
      callbacks?.onError?.("audio-autoplay-blocked");
    });
    return true;
  }

  speak(
    text: string,
    settings: Pick<SpeechSettings, "muted" | "rate" | "voiceURI" | "language">,
    callbacks?: {
      onStart?: () => void;
      onEnd?: () => void;
      onError?: (reason: string) => void;
    }
  ): boolean {
    if (settings.muted || !text.trim()) {
      return false;
    }

    if (this.pendingTimer !== null) {
      window.clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }

    // If browser has no voices or previously failed synthesis, go straight to local fallback
    if (!this.synth || this.isUsingLocalFallback()) {
      return this.playLocalFallback(text, settings.rate, callbacks);
    }

    const attemptSpeak = (useVoiceURI: string, allowFallback: boolean) => {
      if (!this.synth) return;

      const utterance = new SpeechSynthesisUtterance(text.trim());
      utterance.volume = 1;
      utterance.rate = Math.min(2, Math.max(0.5, settings.rate));
      utterance.lang = settings.language || "en-US";

      const voices = this.synth.getVoices();
      if (useVoiceURI) {
        const selected = voices.find((v) => v.voiceURI === useVoiceURI);
        if (selected) {
          utterance.voice = selected;
          utterance.lang = selected.lang;
        }
      }

      utterance.onstart = () => callbacks?.onStart?.();
      utterance.onend = () => {
        if (this.currentUtterance === utterance) {
          this.currentUtterance = null;
        }
        callbacks?.onEnd?.();
      };
      utterance.onerror = (event) => {
        if (this.currentUtterance === utterance) {
          this.currentUtterance = null;
        }
        if (event.error === "interrupted" || event.error === "canceled") {
          callbacks?.onEnd?.();
          return;
        }

        if (allowFallback && useVoiceURI) {
          const fallbackVoice = voices.find(
            (v) =>
              v.voiceURI !== useVoiceURI &&
              (v.name.includes("Google") || v.default)
          );
          attemptSpeak(fallbackVoice?.voiceURI ?? "", false);
          return;
        }

        // Web Speech failed -> switch to local espeak-ng fallback
        this.preferLocalFallback = true;
        this.playLocalFallback(text, settings.rate, callbacks);
      };

      this.currentUtterance = utterance;
      this.synth.resume();
      this.synth.speak(utterance);
    };

    if (this.synth.speaking || this.synth.pending) {
      this.synth.cancel();
      this.pendingTimer = window.setTimeout(() => {
        this.pendingTimer = null;
        attemptSpeak(settings.voiceURI, true);
      }, 60);
    } else {
      attemptSpeak(settings.voiceURI, true);
    }

    return true;
  }

  stop(): void {
    if (this.pendingTimer !== null) {
      window.clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
    this.currentUtterance = null;
    this.synth?.cancel();
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.src = "";
      this.currentAudio = null;
    }
  }
}

export const speechService = new SpeechService();
