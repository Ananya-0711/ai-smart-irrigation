"use client";

import { useEffect, useState } from "react";
import {
  Sparkles,
  CloudRain,
  Sun,
  Droplets,
  Volume2,
  AlertTriangle,
  Clock,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { ekisaanApi } from "@/services/api";

export default function RecommendationCard() {
  const {
    activeField,
    activeFieldSummary,
    dailyRecommendations,
    speak,
    stopVoice,
    isSpeaking,
    language,
  } = useApp();

  const [adviceData, setAdviceData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setAdviceData(null);
    if (!activeField?.id || !ekisaanApi.getToken()) {
      return;
    }
    setIsLoading(true);
    ekisaanApi
      .getFieldAdvice(activeField.id, language, "xgboost")
      .then((res) => {
        if (!cancelled && res?.recommendations) {
          setAdviceData(res);
        }
      })
      .catch(() => {
        // Fallback to local context recommendations if backend unavailable
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeField?.id, language]);

  const handleSpeakRec = (spokenText) => {
    if (isSpeaking) {
      stopVoice();
      return;
    }
    speak(spokenText);
  };

  const getIcon = (type) => {
    if (type === "RAIN") return CloudRain;
    if (type === "TEMP") return Sun;
    return Droplets;
  };

  const backendCards = adviceData?.recommendations || [];
  const fallbackCards = dailyRecommendations || [];
  const count = backendCards.length > 0 ? backendCards.length : fallbackCards.length;

  return (
    <section
      aria-label="Personalized Crop-Specific Advice"
      className="bg-white rounded-3xl p-5 sm:p-6 border-2 border-slate-200 shadow-sm space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 text-amber-600" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight break-words">
              {language === "kn"
                ? "ಬೆಳೆ-ಆಧಾರಿತ ನೀರಾವರಿ ಸಲಹೆ"
                : language === "hi"
                ? "फसल-विशिष्ट सिंचाई सलाह"
                : "Crop-Specific Irrigation Advice"}
            </h2>
            <p className="text-xs text-slate-500 font-bold break-words">
              {adviceData
                ? `${adviceData.crop_type} • ${adviceData.growth_stage} • ${adviceData.irrigation_type}`
                : language === "kn"
                ? "ಸರಳ ಕೃಷಿ ಸಲಹೆಗಳು"
                : language === "hi"
                ? "सरल कृषि सलाह"
                : "Practical field actions"}
            </p>
          </div>
        </div>

        <span className="text-[11px] font-black px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 shrink-0">
          {count} {language === "kn" ? "ಕ್ರಮಗಳು" : language === "hi" ? "सुझाव" : "Actions"}
        </span>
      </div>

      {/* Sensor Offline / Stale Warning */}
      {(adviceData?.sensor_warning || !activeFieldSummary?.hasValidReading) && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 text-xs font-bold text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="leading-snug break-words">
            {adviceData?.sensor_warning ||
              (language === "kn"
                ? "ಸೆನ್ಸಾರ್ ಆಫ್‌ಲೈನ್ ಅಥವಾ ಹಳೆಯದಾಗಿದೆ. ಕೊನೆಯ ರೀಡಿಂಗ್ ಆಧರಿಸಿ ಸಲಹೆ ನೀಡಲಾಗಿದೆ; ದಯವಿಟ್ಟು ಹೊಲವನ್ನು ಸ್ವತಃ ಪರಿಶೀಲಿಸಿ."
                : language === "hi"
                ? "सेंसर ऑफलाइन या पुराना है। सलाह अंतिम रीडिंग पर आधारित है; कृपया खेत की स्वयं जांच करें।"
                : "Sensor is offline or stale. Advice is based on the last known reading — please inspect the field manually before irrigating.")}
          </p>
        </div>
      )}

      {isLoading ? (
        <div className="py-6 text-center text-xs font-bold text-slate-400">
          Generating personalized crop advice...
        </div>
      ) : backendCards.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {backendCards.map((card) => (
            <div
              key={card.id}
              className="p-4 rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 space-y-2.5 flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 block">
                    {card.crop_and_stage}
                  </span>
                  <p className="text-xs font-semibold text-slate-600 mt-0.5 break-words">
                    {card.current_condition}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleSpeakRec(
                      `${card.crop_and_stage}. ${card.recommended_action} ${card.when_to_act}`
                    )
                  }
                  className="p-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 transition-colors shadow-xs border border-slate-200 shrink-0"
                  title="Listen to this advice"
                >
                  <Volume2 className="w-4 h-4 text-emerald-800" />
                </button>
              </div>

              <p className="text-sm font-black text-slate-900 leading-snug break-words">
                {card.recommended_action}
              </p>

              <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                <div className="p-2 rounded-xl bg-white border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    {language === "kn" ? "ನೀರಿನ ಪ್ರಮಾಣ" : language === "hi" ? "पानी की मात्रा" : "Water Quantity"}
                  </span>
                  <span className="font-black text-slate-800 break-words">
                    {card.water_quantity}
                  </span>
                </div>
                <div className="p-2 rounded-xl bg-white border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    {language === "kn" ? "ಯಾವಾಗ" : language === "hi" ? "कब करें" : "When To Act"}
                  </span>
                  <span className="font-black text-emerald-800 flex items-center gap-1 break-words">
                    <Clock className="w-3 h-3 shrink-0" />
                    <span>{card.when_to_act}</span>
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-snug border-t border-emerald-200/70 pt-2 break-words">
                <span className="font-bold text-slate-700">
                  {language === "kn" ? "ಕಾರಣ: " : language === "hi" ? "कारण: " : "Why: "}
                </span>
                {card.reason}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {fallbackCards.slice(0, 3).map((rec, idx) => {
            const Icon = getIcon(rec.type);
            const isWarning =
              rec.tone === "critical" || rec.tone === "rain" || rec.tone === "heat";
            return (
              <div
                key={idx}
                className={`p-4 rounded-2xl border-2 transition-all flex items-start justify-between gap-3 ${
                  isWarning
                    ? "bg-amber-50/70 border-amber-300 text-slate-900"
                    : "bg-emerald-50/70 border-emerald-300 text-slate-900"
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${
                      isWarning
                        ? "bg-amber-500 text-slate-950"
                        : "bg-emerald-600 text-white"
                    }`}
                  >
                    <Icon className="w-6 h-6 stroke-[2.4]" />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                      {activeField?.cropType || "Crop"} •{" "}
                      {activeField?.growthStage || "Active Stage"}
                    </span>
                    <p className="text-sm font-black text-slate-900 leading-snug break-words">
                      {rec.action || rec.precaution}
                    </p>
                  </div>
                </div>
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
      )}
    </section>
  );
}
