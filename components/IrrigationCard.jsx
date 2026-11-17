"use client";

import {
  Droplets,
  Clock,
  Volume2,
  VolumeX,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  WifiOff,
  CloudRain,
  Sun,
  Power,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/context/AppContext";

export default function IrrigationCard({ advice, activeField: propField }) {
  const {
    t,
    language,
    speak,
    stopVoice,
    isSpeaking,
    irrigationAdvice,
    activeField: contextField,
  } = useApp();
  const irrT = t.irrigation;

  const currentAdvice = advice || irrigationAdvice;
  const field = propField || contextField;
  const isUnavailable = currentAdvice?.urgency === "UNAVAILABLE";
  const isCritical = currentAdvice?.urgency === "CRITICAL";
  const isAdvisable = currentAdvice?.urgency === "ADVISABLE";
  const isStandby = currentAdvice?.urgency === "STANDBY";

  // Simple, low-literacy labels (Big, clear, color-coded)
  let statusBadge = {
    text: "PUMP OFF • NO WATER NEEDED",
    subtext: "Soil has enough moisture today",
    bg: "bg-emerald-500",
    border: "border-emerald-400",
    lightBg: "bg-emerald-50",
    textColor: "text-emerald-950",
    iconBg: "bg-emerald-600",
    icon: CheckCircle2,
    pumpIcon: "🛑",
    pumpLabel: "PUMP OFF",
    pumpColor: "bg-slate-900 text-emerald-400 border-emerald-500/30",
  };

  if (language === "kn") {
    statusBadge.text = "ಮೋಟಾರ್ ಆಫ್ • ನೀರು ಬೇಡ";
    statusBadge.subtext = "ಮಣ್ಣಿನಲ್ಲಿ ಸಾಕಷ್ಟು ತೇವಾಂಶವಿದೆ";
    statusBadge.pumpLabel = "ಪಂಪ್ ಆಫ್";
  } else if (language === "hi") {
    statusBadge.text = "पंप बंद रखें • पानी की जरूरत नहीं";
    statusBadge.subtext = "मिट्टी में पर्याप्त नमी है";
    statusBadge.pumpLabel = "पंप बंद";
  }

  if (isCritical) {
    statusBadge = {
      text: language === "kn" ? "ಮೋಟಾರ್ ಆನ್ ಮಾಡಿ • ತುರ್ತು ನೀರು ಬೇಕು" : language === "hi" ? "पंप चलाएं • तुरंत पानी दें" : "TURN PUMP ON • WATER NOW",
      subtext: language === "kn" ? "ಮಣ್ಣು ಒಣಗಿದೆ" : language === "hi" ? "मिट्टी सूख गई है" : "Soil is critically dry",
      bg: "bg-rose-600",
      border: "border-rose-400",
      lightBg: "bg-rose-50",
      textColor: "text-rose-950",
      iconBg: "bg-rose-600",
      icon: AlertCircle,
      pumpIcon: "⚡",
      pumpLabel: language === "kn" ? "ಪಂಪ್ ಆನ್" : language === "hi" ? "पंप चालू" : "PUMP ON",
      pumpColor: "bg-rose-600 text-white border-rose-700 animate-pulse",
    };
  } else if (isStandby) {
    statusBadge = {
      text: language === "kn" ? "ಮಳೆ ಬರುವ ಸಾಧ್ಯತೆ • ಕಾಯಿರಿ" : language === "hi" ? "बारिश होगी • प्रतीक्षा करें" : "RAIN EXPECTED • HOLD PUMP",
      subtext: language === "kn" ? "ಮೋಟಾರ್ ಆನ್ ಮಾಡಬೇಡಿ" : language === "hi" ? "पंप न चलाएं" : "Do not pump before rain",
      bg: "bg-amber-500",
      border: "border-amber-400",
      lightBg: "bg-amber-50",
      textColor: "text-amber-950",
      iconBg: "bg-amber-500",
      icon: CloudRain,
      pumpIcon: "🌧️",
      pumpLabel: language === "kn" ? "ಕಾಯಿರಿ" : language === "hi" ? "रुकें" : "HOLD PUMP",
      pumpColor: "bg-amber-500 text-slate-950 border-amber-600",
    };
  } else if (isAdvisable) {
    statusBadge = {
      text: language === "kn" ? "ನೀರಾವರಿ ಮಾಡಿ • ಪಂಪ್ ಆನ್" : language === "hi" ? "सिंचाई करें • पंप चलाएं" : "WATER RECOMMENDED",
      subtext: language === "kn" ? "ಹಗುರ ನೀರಾವರಿ ಒಳಿತು" : language === "hi" ? "हल्की सिंचाई ठीक रहेगी" : "Normal watering cycle",
      bg: "bg-sky-600",
      border: "border-sky-400",
      lightBg: "bg-sky-50",
      textColor: "text-sky-950",
      iconBg: "bg-sky-600",
      icon: Droplets,
      pumpIcon: "💧",
      pumpLabel: language === "kn" ? "ಪಂಪ್ ಆನ್" : language === "hi" ? "पंप चालू" : "PUMP ON",
      pumpColor: "bg-sky-600 text-white border-sky-700",
    };
  } else if (isUnavailable) {
    statusBadge = {
      text: language === "kn" ? "ಸೆನ್ಸಾರ್ ಪರಿಶೀಲಿಸಿ" : language === "hi" ? "सेंसर जांचें" : "CHECK SENSOR HARDWARE",
      subtext: language === "kn" ? "ನೇರವಾಗಿ ಹೊಲ ನೋಡಿ" : language === "hi" ? "खेत सीधे जाकर देखें" : "Inspect field manually",
      bg: "bg-slate-600",
      border: "border-slate-400",
      lightBg: "bg-slate-100",
      textColor: "text-slate-900",
      iconBg: "bg-slate-700",
      icon: WifiOff,
      pumpIcon: "⚠️",
      pumpLabel: language === "kn" ? "ಆಫ್‌ಲೈನ್" : language === "hi" ? "ऑफलाइन" : "OFFLINE",
      pumpColor: "bg-slate-700 text-white border-slate-800",
    };
  }

  const handleVoiceAdvice = () => {
    if (isSpeaking) {
      stopVoice();
      return;
    }

    const fieldLabel = field?.name || "your field";
    let speech = "";
    if (language === "kn") {
      if (isUnavailable) {
        speech = `ಗಮನಿಸಿ: ${fieldLabel} ಸೆನ್ಸಾರ್ ಆಫ್‌ಲೈನ್ ಆಗಿದೆ. ದಯವಿಟ್ಟು ಹೊಲಕ್ಕೆ ಹೋಗಿ ನೇರವಾಗಿ ಪರಿಶೀಲಿಸಿ.`;
      } else if (isCritical || isAdvisable) {
        speech = `${fieldLabel} ಹೊಲಕ್ಕೆ ನೀರು ಬೇಕಾಗಿದೆ. ಮೋಟಾರ್ ಪಂಪ್ ಆನ್ ಮಾಡಿ. ಶಿಫಾರಸು ಸಮಯ: ${currentAdvice.recommendedTime}.`;
      } else if (isStandby) {
        speech = `ಮಳೆ ಬರುವ ಸಾಧ್ಯತೆ ಇದೆ. ಆದ್ದರಿಂದ ಇಂದು ಮೋಟಾರ್ ಆನ್ ಮಾಡಬೇಡಿ.`;
      } else {
        speech = `${fieldLabel} ಮಣ್ಣಿನಲ್ಲಿ ಉತ್ತಮ ತೇವಾಂಶವಿದೆ. ಇಂದು ಮೋಟಾರ್ ಪಂಪ್ ಆಫ್ ಆಗಿರಲಿ.`;
      }
    } else if (language === "hi") {
      if (isUnavailable) {
        speech = `ध्यान दें: ${fieldLabel} का सेंसर ऑफलाइन है। कृपया खेत जाकर खुद देखें।`;
      } else if (isCritical || isAdvisable) {
        speech = `${fieldLabel} खेत में पानी की जरूरत है। पंप चालू करें। समय: ${currentAdvice.recommendedTime}.`;
      } else if (isStandby) {
        speech = `बारिश की संभावना है। आज पंप न चलाएं।`;
      } else {
        speech = `${fieldLabel} की मिट्टी में अच्छी नमी है। आज पंप बंद रखें।`;
      }
    } else {
      speech = `Farm decision for ${fieldLabel}: ${statusBadge.text}. Recommended timing: ${currentAdvice.recommendedTime}. Suggested water: ${currentAdvice.suggestedWaterQuantity}.`;
    }

    speak(speech);
  };

  const StatusIcon = statusBadge.icon;

  return (
    <section
      aria-label="Today's Irrigation Advice"
      className="bg-white rounded-3xl p-5 sm:p-6 border-2 border-slate-200 shadow-sm space-y-5 h-full flex flex-col justify-between"
    >
      {/* Top Header: Field Name + Large Listen Button */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
            <Droplets className="w-5 h-5 text-emerald-700" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
              {field?.name || "My Field"}
            </h2>
            <p className="text-xs text-slate-500 font-bold">
              {field?.cropType || "Crop"}
            </p>
          </div>
        </div>

        {/* Large Accessible Listen Button */}
        <button
          type="button"
          onClick={handleVoiceAdvice}
          className={`px-4 py-2.5 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 transition-all shadow-md active:scale-95 shrink-0 ${
            isSpeaking
              ? "bg-rose-600 text-white animate-pulse"
              : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-700/20"
          }`}
          title="Click to hear spoken irrigation decision"
        >
          {isSpeaking ? (
            <>
              <VolumeX className="w-5 h-5" />
              <span>{t.voiceStop}</span>
            </>
          ) : (
            <>
              <Volume2 className="w-5 h-5" />
              <span>{language === "kn" ? "ಧ್ವನಿ ಕೇಳಿ" : language === "hi" ? "आवाज़ सुनें" : "Listen (Voice)"}</span>
            </>
          )}
        </button>
      </div>

      {/* Main Visual Decision Banner (Big Icon + 2 Words) */}
      <div
        className={`p-5 rounded-3xl border-2 flex flex-col sm:flex-row items-center sm:items-center justify-between gap-4 text-center sm:text-left ${statusBadge.lightBg} ${statusBadge.border}`}
      >
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div
            className={`w-16 h-16 sm:w-18 sm:h-18 rounded-3xl flex items-center justify-center text-white shadow-lg shrink-0 ${statusBadge.bg}`}
          >
            <StatusIcon className="w-9 h-9 stroke-[2.6]" />
          </div>

          <div className="space-y-1">
            <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-tight">
              {statusBadge.text}
            </h3>
            <p className="text-sm font-bold text-slate-600">
              {statusBadge.subtext}
            </p>
          </div>
        </div>

        {/* Big High-Contrast Pump Status Pill */}
        <div
          className={`px-4 py-2.5 rounded-2xl font-black text-sm sm:text-base border-2 flex items-center gap-2 shadow-sm shrink-0 ${statusBadge.pumpColor}`}
        >
          <span className="text-xl">{statusBadge.pumpIcon}</span>
          <span>{statusBadge.pumpLabel}</span>
        </div>
      </div>

      {/* 3 Simple Visual Action Cards (Clock, Bucket, Checkmark) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {/* Timing */}
        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center sm:text-left flex flex-col justify-between">
          <div className="flex items-center justify-center sm:justify-start gap-1.5 text-slate-500 font-bold text-xs uppercase">
            <Clock className="w-4 h-4 text-emerald-600" />
            <span>{language === "kn" ? "ಸಮಯ" : language === "hi" ? "समय" : "Best Time"}</span>
          </div>
          <p className="text-sm sm:text-base font-black text-slate-900 mt-2">
            {currentAdvice.recommendedTime?.split("(")[0]?.trim() || "Early Morning"}
          </p>
        </div>

        {/* Water Quantity */}
        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center sm:text-left flex flex-col justify-between">
          <div className="flex items-center justify-center sm:justify-start gap-1.5 text-slate-500 font-bold text-xs uppercase">
            <Droplets className="w-4 h-4 text-sky-600" />
            <span>{language === "kn" ? "ನೀರು" : language === "hi" ? "पानी" : "Water Amount"}</span>
          </div>
          <p className="text-sm sm:text-base font-black text-slate-900 mt-2">
            {currentAdvice.suggestedWaterQuantity?.split("(")[0]?.trim() || "Normal"}
          </p>
        </div>

        {/* Status */}
        <div className="col-span-2 sm:col-span-1 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center sm:text-left flex flex-col justify-between">
          <div className="flex items-center justify-center sm:justify-start gap-1.5 text-slate-500 font-bold text-xs uppercase">
            <Power className="w-4 h-4 text-amber-600" />
            <span>{language === "kn" ? "ಮೋಟಾರ್" : language === "hi" ? "मोटर" : "Motor Switch"}</span>
          </div>
          <p className="text-sm sm:text-base font-black text-slate-900 mt-2">
            {currentAdvice.pumpStatus}
          </p>
        </div>
      </div>
    </section>
  );
}
