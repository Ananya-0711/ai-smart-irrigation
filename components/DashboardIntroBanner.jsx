"use client";

import {
  Sprout,
  Volume2,
  VolumeX,
  X,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/context/AppContext";

export default function DashboardIntroBanner({ onDismiss }) {
  const { language, t, speak, stopVoice, isSpeaking } = useApp();
  const dashT = t.dashboard;

  const handleToggleVoiceIntro = () => {
    if (isSpeaking) {
      stopVoice();
      return;
    }

    let introSpeech = "";
    if (language === "kn") {
      introSpeech =
        "ಇ-ಕಿಸಾನ್‌ಗೆ ನಿಮಗೆ ಸ್ವಾಗತ. ನಾನು ನಿಮ್ಮ ಸ್ಮಾರ್ಟ್ ಕೃಷಿ ಸಹಾಯಕ. ನಿಮ್ಮ ಹೊಲದ ಮಣ್ಣಿನ ತೇವಾಂಶ ಮತ್ತು ಹವಾಮಾನವನ್ನು ಪರಿಶೀಲಿಸಿ, ನಿಮ್ಮ ಬೆಳೆಗೆ ಯಾವಾಗ ಮತ್ತು ಎಷ್ಟು ನೀರು ಹಾಯಿಸಬೇಕು ಎಂದು ನಾನು ತಿಳಿಸುತ್ತೇನೆ. ನೀವು ನನ್ನೊಂದಿಗೆ ಕನ್ನಡ, ಹಿಂದಿ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಮಾತನಾಡಬಹುದು.";
    } else if (language === "hi") {
      introSpeech =
        "ई-किसान में आपका स्वागत है। मैं आपका स्मार्ट कृषि सहायक हूँ। मैं आपके खेत की नमी और स्थानीय मौसम की निगरानी करता हूँ ताकि आपको पता चल सके कि कब और कितना पानी देना है। आप मुझसे हिंदी, कन्नड़ या अंग्रेजी में बात कर सकते हैं।";
    } else {
      introSpeech =
        "Welcome to E-Kisaan. I am your smart farming assistant. I monitor your soil moisture and local weather to tell you exactly when and how much to irrigate your crops. You can talk to me in Kannada, Hindi, or English.";
    }

    speak(introSpeech);
  };

  return (
    <section
      aria-label="E-Kisaan Quick Introduction"
      className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-emerald-50/90 via-white to-amber-50/60 border border-emerald-200/90 p-4 sm:p-5 shadow-[0_4px_20px_rgba(15,31,23,0.05)] transition-all animate-in fade-in space-y-3.5"
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-600 to-green-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-600/20 mt-0.5">
            <Sprout className="w-5 h-5 stroke-[2.4]" />
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-black text-slate-900 tracking-tight">
                {dashT.introTitle}
              </h2>
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-500" />
                {dashT.systemGuideBtn}
              </span>
            </div>
            <p className="text-xs text-slate-600 font-medium leading-relaxed max-w-3xl">
              {dashT.introSubtitle}
            </p>
          </div>
        </div>

        {/* Right Action Buttons */}
        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
          <button
            type="button"
            onClick={handleToggleVoiceIntro}
            className={`px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs active:scale-95 ${
              isSpeaking
                ? "bg-rose-600 text-white animate-pulse"
                : "bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300"
            }`}
            title="Hear how E-Kisaan works spoken aloud"
          >
            {isSpeaking ? (
              <>
                <VolumeX className="w-4 h-4" />
                <span>{t.voiceStop}</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4 text-amber-700" />
                <span>{dashT.introVoiceBtn}</span>
              </>
            )}
          </button>

          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              title={dashT.dismiss}
              aria-label={dashT.dismiss}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 3-Color Visual Status Indicator Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-emerald-100/80 text-xs">
        <div className="flex items-center gap-2 p-2 rounded-xl bg-white/80 border border-emerald-200 text-emerald-950 font-semibold">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="truncate">{dashT.introGreen}</span>
        </div>

        <div className="flex items-center gap-2 p-2 rounded-xl bg-white/80 border border-amber-200 text-amber-950 font-semibold">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="truncate">{dashT.introYellow}</span>
        </div>

        <div className="flex items-center gap-2 p-2 rounded-xl bg-white/80 border border-rose-200 text-rose-950 font-semibold">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span className="truncate">{dashT.introRed}</span>
        </div>
      </div>
    </section>
  );
}

