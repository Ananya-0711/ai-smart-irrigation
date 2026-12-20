// services/voiceService.js
// Sarvam AI Bulbul TTS (via authenticated backend) with browser SpeechSynthesis fallback

function resolveApiBaseUrl() {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host && host !== "localhost" && host !== "127.0.0.1") {
      return `${window.location.protocol}//${host}:8000/api`;
    }
  }
  return "http://127.0.0.1:8000/api";
}

const API_BASE_URL = resolveApiBaseUrl();

class VoiceService {
  constructor() {
    this.synth = typeof window !== "undefined" ? window.speechSynthesis : null;
    this.currentUtterance = null;
    this.currentAudio = null;
    this.abortController = null;
    this.audioCache = new Map();
    this.voices = [];
    if (typeof window !== "undefined" && window.speechSynthesis) {
      this.loadVoices();
      if (window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.onvoiceschanged = () => this.loadVoices();
      }
    }
  }

  isSupported() {
    return typeof window !== "undefined" && ("speechSynthesis" in window || "Audio" in window);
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

  async speak(text, langCode = "en", callbacks = {}) {
    const { onStart, onEnd, onError } = callbacks;
    if (!text || !text.trim()) return false;

    this.stop();

    // Auto-detect Indic script so Kannada/Hindi text always uses matching voice language
    let effectiveLang = langCode;
    if (/[\u0C80-\u0CFF]/.test(text)) {
      effectiveLang = "kn";
    } else if (/[\u0900-\u097F]/.test(text)) {
      effectiveLang = "hi";
    }

    // 1. Try authenticated Sarvam AI Bulbul TTS (cached to avoid repeated API calls)
    const token =
      typeof window !== "undefined" ? localStorage.getItem("ekisaan_token") : null;
    if (token && !token.startsWith("local_session_")) {
      const cleanSnippet = text.trim().slice(0, 1500);
      const cacheKey = `${effectiveLang}:${cleanSnippet}`;
      try {
        let audioB64 = this.audioCache.get(cacheKey);
        if (!audioB64) {
          this.abortController = new AbortController();
          const res = await fetch(`${API_BASE_URL}/sarvam/tts`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ text: cleanSnippet, language: effectiveLang }),
            signal: this.abortController.signal,
          });
          if (res.ok) {
            const data = await res.json();
            if (!data.fallback && data.audio_base64) {
              audioB64 = data.audio_base64;
              this.audioCache.set(cacheKey, audioB64);
            }
          }
        }

        if (audioB64 && typeof Audio !== "undefined") {
          const audio = new Audio(`data:audio/wav;base64,${audioB64}`);
          this.currentAudio = audio;
          audio.onplay = () => {
            if (onStart) onStart();
          };
          audio.onended = () => {
            this.currentAudio = null;
            if (onEnd) onEnd();
          };
          audio.onerror = () => {
            this.currentAudio = null;
            this._speakBrowser(text, effectiveLang, callbacks);
          };
          await audio.play();
          return true;
        }
      } catch (err) {
        if (err?.name === "AbortError") return false;
      }
    }

    // 2. Fallback to browser SpeechSynthesis
    return this._speakBrowser(text, effectiveLang, callbacks);
  }

  async playBase64Audio(audioBase64, format = "wav", callbacks = {}) {
    const { onStart, onEnd, onError } = callbacks;
    if (!audioBase64 || typeof Audio === "undefined") return false;
    this.stop();
    try {
      const mime = format === "mp3" ? "audio/mpeg" : "audio/wav";
      const audio = new Audio(`data:${mime};base64,${audioBase64}`);
      this.currentAudio = audio;
      audio.onplay = () => {
        if (onStart) onStart();
      };
      audio.onended = () => {
        this.currentAudio = null;
        if (onEnd) onEnd();
      };
      audio.onerror = (e) => {
        this.currentAudio = null;
        if (onError) onError(e);
      };
      await audio.play();
      return true;
    } catch (err) {
      if (onError) onError(err);
      return false;
    }
  }

  _speakBrowser(text, langCode, { onStart, onEnd, onError } = {}) {
    if (!this.synth) {
      if (onError) onError(new Error("Speech synthesis not supported in this browser"));
      return false;
    }

    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang =
        langCode === "kn" ? "kn-IN" : langCode === "hi" ? "hi-IN" : "en-IN";
      utterance.rate = 0.95;
      utterance.pitch = 1.0;

      const voice = this.getBestVoice(langCode);
      if (voice) utterance.voice = voice;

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
    if (this.abortController) {
      try {
        this.abortController.abort();
      } catch {}
      this.abortController = null;
    }
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {}
      this.currentAudio = null;
    }
    if (this.synth) {
      try {
        this.synth.cancel();
      } catch {}
      this.currentUtterance = null;
    }
  }
}

export const voiceService = new VoiceService();
