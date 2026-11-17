// services/voiceService.js
// Browser Speech Synthesis (TTS) & fallback management for Kannada, Hindi & English

class VoiceService {
  constructor() {
    this.synth = typeof window !== "undefined" ? window.speechSynthesis : null;
    this.currentUtterance = null;
    this.voices = [];
    if (typeof window !== "undefined" && window.speechSynthesis) {
      this.loadVoices();
      if (window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.onvoiceschanged = () => this.loadVoices();
      }
    }
  }

  isSupported() {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }

  loadVoices() {
    if (!this.synth) return;
    try {
      this.voices = this.synth.getVoices() || [];
    } catch {
      this.voices = [];
    }
  }

  getBestVoice(langCode) {
    if (!this.voices || this.voices.length === 0) {
      this.loadVoices();
    }
    const prefix = langCode === "kn" ? "kn" : langCode === "hi" ? "hi" : "en";
    let match = this.voices.find(
      (v) => v.lang && v.lang.toLowerCase().startsWith(prefix)
    );
    if (!match && prefix === "en") {
      match = this.voices.find((v) => v.lang && v.lang.includes("IN"));
    }
    return match || null;
  }

  speak(text, langCode = "en", callbacks = {}) {
    const { onStart, onEnd, onError } = callbacks;

    if (!this.isSupported()) {
      if (onError) onError(new Error("Speech synthesis not supported in this browser"));
      return false;
    }

    this.stop();

    try {
      const utterance = new SpeechSynthesisUtterance(text);
      const langTag =
        langCode === "kn" ? "kn-IN" : langCode === "hi" ? "hi-IN" : "en-IN";
      utterance.lang = langTag;
      utterance.rate = 0.95; // Farmer-friendly, clear cadence
      utterance.pitch = 1.0;

      const voice = this.getBestVoice(langCode);
      if (voice) {
        utterance.voice = voice;
      }

      utterance.onstart = () => {
        if (onStart) onStart();
      };
      utterance.onend = () => {
        this.currentUtterance = null;
        if (onEnd) onEnd();
      };
      utterance.onerror = (err) => {
        this.currentUtterance = null;
        if (onError) onError(err);
      };

      this.currentUtterance = utterance;
      this.synth.speak(utterance);
      return true;
    } catch (err) {
      if (onError) onError(err);
      return false;
    }
  }

  stop() {
    if (this.synth) {
      try {
        this.synth.cancel();
      } catch {
        // ignore
      }
      this.currentUtterance = null;
    }
  }
}

export const voiceService = new VoiceService();

