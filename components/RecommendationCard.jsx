"use client";

import {
  Sparkles,
  CloudRain,
  Sun,
  Droplets,
  Volume2,
  VolumeX,
  Tractor,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { useApp } from "@/context/AppContext";

export default function RecommendationCard() {
  const { t, dailyRecommendations, speak, stopVoice, isSpeaking, language } = useApp();
  const recT = t.aiPrecautions;
  const recommendations = dailyRecommendations || [];

  const handleSpeakRec = (spokenText) => {
    if (isSpeaking) {
      stopVoice();
      return;
    }
    speak(spokenText);
  };

  // Simple icon selector
  const getIcon = (type) => {
    if (type === "RAIN") return CloudRain;
    if (type === "TEMP") return Sun;
    return Droplets;
  };

  return (
    <section
      aria-label="What Should I Do Today?"
      className="bg-white rounded-3xl p-5 sm:p-6 border-2 border-slate-200 shadow-sm space-y-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 text-amber-600" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
              {language === "kn" ? "ಇಂದು ನಾನು ಏನು ಮಾಡಬೇಕು?" : language === "hi" ? "आज मुझे क्या करना चाहिए?" : "What To Do Today"}
            </h2>
            <p className="text-xs text-slate-500 font-bold">
              {language === "kn" ? "ಸರಳ ಕೃಷಿ ಸಲಹೆಗಳು" : language === "hi" ? "सरल कृषि सलाह" : "Simple field actions"}
            </p>
          </div>
        </div>

        <span className="text-[11px] font-black px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300">
          {recommendations.length} {language === "kn" ? "ಕ್ರಮಗಳು" : language === "hi" ? "सुझाव" : "Actions"}
        </span>
      </div>

      {/* Action Cards (Icon + 1 Bold Line + Listen Button) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {recommendations.slice(0, 3).map((rec, idx) => {
          const Icon = getIcon(rec.type);
          const isWarning = rec.tone === "critical" || rec.tone === "rain" || rec.tone === "heat";

          return (
            <div
              key={idx}
              className={`p-4 rounded-2xl border-2 transition-all flex items-start justify-between gap-3 ${
                isWarning
                  ? "bg-amber-50/70 border-amber-300 text-slate-900"
                  : "bg-emerald-50/70 border-emerald-300 text-slate-900"
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${
                    isWarning ? "bg-amber-500 text-slate-950" : "bg-emerald-600 text-white"
                  }`}
                >
                  <Icon className="w-6 h-6 stroke-[2.4]" />
                </div>

                <div className="space-y-0.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                    {language === "kn" ? `ಕ್ರಮ ${idx + 1}` : language === "hi" ? `कदम ${idx + 1}` : `Action ${idx + 1}`}
                  </span>
                  <p className="text-sm font-black text-slate-900 leading-snug">
                    {rec.action || rec.precaution}
                  </p>
                </div>
              </div>

              {/* Tap to Listen */}
              <button
                type="button"
                onClick={() => handleSpeakRec(rec.spokenText || rec.action)}
                className="p-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 transition-colors shadow-xs border border-slate-200 shrink-0"
                title="Listen to this advice"
              >
                <Volume2 className="w-4 h-4 text-emerald-800" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
