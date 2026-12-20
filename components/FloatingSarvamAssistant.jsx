"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Sparkles,
  X,
  Minus,
  Send,
  Volume2,
  VolumeX,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { ekisaanApi } from "@/services/api";

function detectTypedLanguage(text, fallback = "en") {
  if (/[\u0C80-\u0CFF]/.test(text)) return "kn";
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  return fallback;
}

function getSuggestedQuestions(pathname, language, activeField) {
  const crop = activeField?.cropType || "crop";
  const map = {
    "/dashboard": {
      en: ["Should I irrigate today?", "Will it rain this week?"],
      hi: ["क्या मुझे आज सिंचाई करनी चाहिए?", "क्या इस सप्ताह बारिश होगी?"],
      kn: ["ನಾನು ಇಂದು ನೀರಾವರಿ ಮಾಡಬೇಕೇ?", "ಈ ವಾರ ಮಳೆಯಾಗುತ್ತದೆಯೇ?"],
    },
    "/farms": {
      en: ["How are my farms performing?", "Which field needs attention?"],
      hi: ["मेरे खेतों की स्थिति कैसी है?", "किस खेत पर ध्यान देने की जरूरत है?"],
      kn: ["ನನ್ನ ತೋಟಗಳು ಹೇಗೆ ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತಿವೆ?", "ಯಾವ ಹೊಲಕ್ಕೆ ಗಮನ ಬೇಕು?"],
    },
    "/fields": {
      en: [
        `How much water does ${crop} need?`,
        `What is the ideal soil moisture for ${crop}?`,
      ],
      hi: [
        `${crop} को कितने पानी की जरूरत है?`,
        `${crop} के लिए आदर्श मिट्टी की नमी क्या है?`,
      ],
      kn: [
        `${crop} ಬೆಳೆಗೆ ಎಷ್ಟು ನೀರು ಬೇಕು?`,
        `${crop} ಬೆಳೆಗೆ ಸೂಕ್ತ ಮಣ್ಣಿನ ತೇವಾಂಶ ಎಷ್ಟು?`,
      ],
    },
    "/sensors": {
      en: ["Why is my soil moisture low?", "Is my sensor working correctly?"],
      hi: ["मेरी मिट्टी की नमी कम क्यों है?", "क्या मेरा सेंसर सही काम कर रहा है?"],
      kn: ["ನನ್ನ ಮಣ್ಣಿನ ತೇವಾಂಶ ಏಕೆ ಕಡಿಮೆಯಾಗಿದೆ?", "ನನ್ನ ಸೆನ್ಸಾರ್ ಸರಿಯಾಗಿ ಕೆಲಸ ಮಾಡುತ್ತಿದೆಯೇ?"],
    },
    "/irrigation": {
      en: ["When should I irrigate?", "How much water should I use?"],
      hi: ["मुझे सिंचाई कब करनी चाहिए?", "मुझे कितना पानी देना चाहिए?"],
      kn: ["ನಾನು ಯಾವಾಗ ನೀರಾವರಿ ಮಾಡಬೇಕು?", "ಎಷ್ಟು ನೀರು ಬಳಸಬೇಕು?"],
    },
    "/history": {
      en: ["How much water did I use this week?", "How has my soil moisture changed?"],
      hi: ["मैंने इस सप्ताह कितना पानी इस्तेमाल किया?", "मेरी मिट्टी की नमी कैसे बदली है?"],
      kn: ["ಈ ವಾರ ನಾನು ಎಷ್ಟು ನೀರು ಬಳಸಿದ್ದೇನೆ?", "ನನ್ನ ಮಣ್ಣಿನ ತೇವಾಂಶ ಹೇಗೆ ಬದಲಾಗಿದೆ?"],
    },
    "/alerts": {
      en: ["Why did I receive this warning?", "What should I do next?"],
      hi: ["मुझे यह चेतावनी क्यों मिली?", "मुझे आगे क्या करना चाहिए?"],
      kn: ["ನನಗೆ ಈ ಎಚ್ಚರಿಕೆ ಏಕೆ ಬಂದಿದೆ?", "ಮುಂದೆ ನಾನು ಏನು ಮಾಡಬೇಕು?"],
    },
  };

  const matchedKey = Object.keys(map).find((k) => pathname?.startsWith(k)) || "/dashboard";
  const langKey = language === "kn" || language === "hi" ? language : "en";
  return map[matchedKey][langKey];
}

export default function FloatingSarvamAssistant() {
  const pathname = usePathname();
  const {
    farmer,
    activeField,
    activeFieldId,
    language,
    speak,
    stopVoice,
    isSpeaking,
  } = useApp();

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState(null);

  const scrollRef = useRef(null);
  const lastFarmerKeyRef = useRef(null);

  const farmerKey = farmer?.id || farmer?.phone || "anon";
  const storageKey = `ekisaan_floating_chat_${farmerKey}`;

  // Load persisted conversation per authenticated farmer & clear when account switches/logs out
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!farmer?.isLoggedIn) {
      setMessages([]);
      setIsOpen(false);
      return;
    }

    if (lastFarmerKeyRef.current && lastFarmerKeyRef.current !== farmerKey) {
      // Account switched — clear previous account's in-memory messages
      setMessages([]);
    }
    lastFarmerKeyRef.current = farmerKey;

    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setMessages(parsed);
        }
      } else {
        setMessages([]);
      }
    } catch {
      setMessages([]);
    }
  }, [farmer?.isLoggedIn, farmerKey, storageKey]);

  // Save conversation to sessionStorage on change
  useEffect(() => {
    if (typeof window === "undefined" || !farmer?.isLoggedIn) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-30)));
    } catch {
      // ignore storage quota errors
    }
  }, [messages, storageKey, farmer?.isLoggedIn]);

  // Auto-scroll to latest message
  useEffect(() => {
    if (scrollRef.current && isOpen && !isMinimized) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen, isMinimized, isLoading]);

  useEffect(() => {
    if (!isSpeaking) {
      setSpeakingMsgId(null);
    }
  }, [isSpeaking]);

  const suggestedQuestions = useMemo(
    () => getSuggestedQuestions(pathname, language, activeField),
    [pathname, language, activeField]
  );

  const welcomeText =
    language === "kn"
      ? `ನಮಸ್ಕಾರ${farmer?.name ? ` ${farmer.name}` : ""}! ನಿಮ್ಮ ${activeField?.name || "ಹೊಲ"} ಬಗ್ಗೆ ಏನಾದರೂ ಕೇಳಿ.`
      : language === "hi"
      ? `नमस्ते${farmer?.name ? ` ${farmer.name}` : ""}! अपने ${activeField?.name || "खेत"} के बारे में कुछ भी पूछें।`
      : `Namaste${farmer?.name ? ` ${farmer.name}` : ""}! Ask anything about ${activeField?.name || "your farm"} (${activeField?.cropType || "crops"}).`;

  const sendMessage = async (textToSend) => {
    const trimmed = String(textToSend || "").trim();
    if (!trimmed || isLoading) return;

    const userMsg = {
      id: `u_${Date.now()}`,
      role: "user",
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    try {
      const targetFieldId = activeFieldId || activeField?.id;
      if (!targetFieldId) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: "assistant",
            text:
              language === "kn"
                ? "ದಯವಿಟ್ಟು ಮೊದಲು ಒಂದು ಹೊಲವನ್ನು ನೋಂದಾಯಿಸಿ ಅಥವಾ ಆಯ್ಕೆಮಾಡಿ."
                : language === "hi"
                ? "कृपया पहले एक खेत पंजीकृत करें या चुनें।"
                : "No registered field is selected yet. Please register or select a field first so I can give accurate advice.",
          },
        ]);
        return;
      }

      const detectedLang = detectTypedLanguage(trimmed, language || "en");
      const res = await ekisaanApi.getSarvamAdvisory({
        fieldId: targetFieldId,
        language: detectedLang,
        query: trimmed,
      });

      const replyText =
        res?.advisory_text ||
        (language === "kn"
          ? "ಕ್ಷಮಿಸಿ, ಸಲಹೆಯನ್ನು ಪಡೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ."
          : language === "hi"
          ? "क्षमा करें, अभी सलाह प्राप्त नहीं हो सकी। कृपया पुनः प्रयास करें।"
          : "I could not retrieve advisory details right now. Please try again.");

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          text: replyText,
          engine: res?.engine || "Sarvam AI",
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          text:
            language === "kn"
              ? "ನೆಟ್‌ವರ್ಕ್ ದೋಷ: ಸರ್ವಂ AI ಅನ್ನು ಸಂಪರ್ಕಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ."
              : language === "hi"
              ? "नेटवर्क त्रुटि: सर्वम AI से संपर्क नहीं हो सका।"
              : "Unable to reach Sarvam AI right now. Please check your connection.",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSpeakMessage = (msg) => {
    if (isSpeaking && speakingMsgId === msg.id) {
      stopVoice();
      setSpeakingMsgId(null);
      return;
    }
    setSpeakingMsgId(msg.id);
    speak(msg.text);
  };

  return (
    <div className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-50 flex flex-col items-end gap-3">
      {/* Floating Chat Panel */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Sarvam AI Assistant"
          className="w-[300px] sm:w-[330px] max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-emerald-950/15 shadow-2xl overflow-hidden flex flex-col"
        >
          {/* Header */}
          <div className="bg-emerald-800 text-white px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-5 h-5 text-emerald-200 shrink-0" />
              <div className="min-w-0">
                <h2 className="text-sm font-bold truncate">Sarvam AI Assistant</h2>
                {activeField?.name && (
                  <p className="text-[11px] text-emerald-200 truncate">
                    {activeField.name} • {activeField.cropType}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <Link
                href="/advisor"
                title="Open Full Advisor"
                className="p-1.5 rounded-lg hover:bg-white/15 text-emerald-100 hover:text-white transition-colors"
                aria-label="Open Full Advisor Page"
              >
                <ExternalLink className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={() => setIsMinimized((m) => !m)}
                className="p-1.5 rounded-lg hover:bg-white/15 text-emerald-100 hover:text-white transition-colors"
                aria-label={isMinimized ? "Expand chat" : "Minimize chat"}
                title={isMinimized ? "Expand" : "Minimize"}
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setIsMinimized(false);
                }}
                className="p-1.5 rounded-lg hover:bg-white/15 text-emerald-100 hover:text-white transition-colors"
                aria-label="Close chat"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!isMinimized && (
            <>
              {/* Messages */}
              <div
                ref={scrollRef}
                className="p-3.5 space-y-3 h-72 sm:h-80 overflow-y-auto bg-slate-50/70"
              >
                {/* Welcome Message */}
                <div className="flex items-start gap-2">
                  <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                    <Sparkles className="w-3.5 h-3.5" />
                  </div>
                  <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed shadow-2xs">
                    {welcomeText}
                  </div>
                </div>

                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${
                      msg.role === "user" ? "justify-end" : "items-start gap-2"
                    }`}
                  >
                    {msg.role === "assistant" && (
                      <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                        <Sparkles className="w-3.5 h-3.5" />
                      </div>
                    )}
                    <div
                      className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        msg.role === "user"
                          ? "bg-emerald-700 text-white rounded-tr-sm"
                          : "bg-white border border-slate-200 text-slate-800 rounded-tl-sm shadow-2xs space-y-1.5"
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      {msg.role === "assistant" && (
                        <div className="flex items-center justify-end pt-1 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => handleSpeakMessage(msg)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
                            aria-label="Read response aloud"
                          >
                            {isSpeaking && speakingMsgId === msg.id ? (
                              <>
                                <VolumeX className="w-3.5 h-3.5" />
                                <span>Stop</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>Listen</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {isLoading && (
                  <div className="flex items-center gap-2 text-xs text-slate-500 pl-1">
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                    <span>Thinking...</span>
                  </div>
                )}
              </div>

              {/* Context-Aware Suggested Questions */}
              <div className="px-3 py-2 bg-white border-t border-slate-100 flex flex-wrap gap-1.5">
                {suggestedQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={isLoading}
                    onClick={() => sendMessage(q)}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/80 transition-colors disabled:opacity-50 text-left"
                  >
                    {q}
                  </button>
                ))}
              </div>

              {/* Input Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage(input);
                }}
                className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={
                    language === "kn"
                      ? "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಟೈಪ್ ಮಾಡಿ..."
                      : language === "hi"
                      ? "अपना सवाल लिखें..."
                      : "Ask about your farm..."
                  }
                  disabled={isLoading}
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />

                <button
                  type="submit"
                  disabled={isLoading || !input.trim()}
                  className="p-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-40 transition-colors shrink-0"
                  aria-label="Send message"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </div>
      )}

      {/* Compact Circular Floating Sparkles Button (44px) */}
      <button
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
          setIsMinimized(false);
        }}
        title="Sarvam AI Assistant"
        aria-label="Open Sarvam AI Assistant"
        className="w-11 h-11 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white shadow-lg hover:shadow-xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center focus:outline-none focus:ring-4 focus:ring-emerald-300"
      >
        <Sparkles className="w-5 h-5 text-white" />
      </button>
    </div>
  );
}
