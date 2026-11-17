"use client";

import {
  Sun,
  CloudSun,
  CloudRain,
  Thermometer,
  Droplets,
  Wind,
  Volume2,
  VolumeX,
  MapPin,
} from "lucide-react";
import { useApp } from "@/context/AppContext";

export default function WeatherCard({ compact = false }) {
  const {
    weather,
    weatherEvaluation,
    t,
    language,
    speak,
    stopVoice,
    isSpeaking,
    farmer,
  } = useApp();

  const handleVoiceWeather = () => {
    if (isSpeaking) {
      stopVoice();
      return;
    }

    const locationLabel = farmer.village
      ? `${farmer.village}, ${farmer.district}`
      : weather.location;

    let speech = "";
    if (language === "kn") {
      speech = `ಹವಾಮಾನ: ${locationLabel}. ತಾಪಮಾನ ${weather.temperature} ಡಿಗ್ರಿ. ${weatherEvaluation.hasRainAlert ? "ಇಂದು ಮಳೆಯಾಗುವ ಸಾಧ್ಯತೆ ಇದೆ, ನೀರು ಹಾಯಿಸಬೇಡಿ." : "ಹವಾಮಾನ ಸ್ಥಿರವಾಗಿದೆ."}`;
    } else if (language === "hi") {
      speech = `मौसम: ${locationLabel}. तापमान ${weather.temperature} डिग्री. ${weatherEvaluation.hasRainAlert ? "आज बारिश की संभावना है, पानी न दें।" : "मौसम साफ है।"}`;
    } else {
      speech = `Weather for ${locationLabel}: Temperature is ${weather.temperature} degrees Celsius. ${weatherEvaluation.hasRainAlert ? "Rain is likely today. Hold irrigation." : "Weather is clear."}`;
    }

    speak(speech);
  };

  const isRain = weather.conditionCode === "RAIN" || weatherEvaluation.hasRainAlert;
  const isCloudy = weather.conditionCode === "CLOUDY";

  // Simple localized weather condition name
  let conditionText = isRain ? "RAIN LIKELY" : isCloudy ? "CLOUDY" : "SUNNY & CLEAR";
  if (language === "kn") {
    conditionText = isRain ? "ಮಳೆ ಸಾಧ್ಯತೆ" : isCloudy ? "ಮೋಡ ಕವಿದಿದೆ" : "ಬಿಸಿಲು / ಸ್ಪಷ್ಟ";
  } else if (language === "hi") {
    conditionText = isRain ? "बारिश संभव" : isCloudy ? "बादल" : "धूप / साफ";
  }

  return (
    <section
      aria-label="Today's Weather"
      className="bg-white rounded-3xl p-5 sm:p-6 border-2 border-slate-200 shadow-sm space-y-5 h-full flex flex-col justify-between"
    >
      {/* Top Header: Location + Listen Button */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <Sun className="w-5 h-5 text-amber-600" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
              {farmer.village ? `${farmer.village}, ${farmer.district}` : weather.location?.split(",")[0] || "Dharwad"}
            </h2>
            <p className="text-xs text-slate-500 font-bold">
              {language === "kn" ? "ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ" : language === "hi" ? "मौसम का हाल" : "Today's Weather"}
            </p>
          </div>
        </div>

        {/* Listen Button */}
        <button
          type="button"
          onClick={handleVoiceWeather}
          className={`px-4 py-2.5 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 transition-all shadow-md active:scale-95 shrink-0 ${
            isSpeaking
              ? "bg-rose-600 text-white animate-pulse"
              : "bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-amber-500/20"
          }`}
          title="Click to hear weather spoken aloud"
        >
          {isSpeaking ? (
            <>
              <VolumeX className="w-5 h-5" />
              <span>{t.voiceStop}</span>
            </>
          ) : (
            <>
              <Volume2 className="w-5 h-5" />
              <span>{language === "kn" ? "ಹವಾಮಾನ ಕೇಳಿ" : language === "hi" ? "मौसम सुनें" : "Listen (Weather)"}</span>
            </>
          )}
        </button>
      </div>

      {/* Main Visual Weather Banner (Big Icon + Big Temp + Status) */}
      <div
        className={`p-5 rounded-3xl border-2 flex items-center justify-between gap-4 ${
          isRain
            ? "bg-blue-50 border-blue-300 text-blue-950"
            : isCloudy
            ? "bg-slate-50 border-slate-300 text-slate-900"
            : "bg-amber-50 border-amber-300 text-amber-950"
        }`}
      >
        <div className="flex items-center gap-4">
          <div
            className={`w-16 h-16 sm:w-18 sm:h-18 rounded-3xl flex items-center justify-center shadow-lg shrink-0 ${
              isRain
                ? "bg-blue-600 text-white"
                : isCloudy
                ? "bg-slate-700 text-white"
                : "bg-amber-500 text-slate-950"
            }`}
          >
            {isRain ? (
              <CloudRain className="w-10 h-10 stroke-[2.4]" />
            ) : isCloudy ? (
              <CloudSun className="w-10 h-10 stroke-[2.4]" />
            ) : (
              <Sun className="w-10 h-10 stroke-[2.4]" />
            )}
          </div>

          <div className="space-y-0.5">
            <span className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums block">
              {Math.round(weather.temperature)}°C
            </span>
            <span className="text-sm sm:text-base font-black tracking-tight uppercase block">
              {conditionText}
            </span>
          </div>
        </div>

        {/* Rain Alert Pill */}
        <div className="shrink-0">
          <span
            className={`px-3.5 py-2 rounded-2xl font-black text-xs sm:text-sm border-2 flex items-center gap-1.5 shadow-sm ${
              isRain
                ? "bg-blue-600 text-white border-blue-700 animate-bounce"
                : "bg-white text-slate-900 border-slate-200"
            }`}
          >
            <span>{isRain ? "🌧️" : "☀️"}</span>
            <span>{weather.rainProbability}% {language === "kn" ? "ಮಳೆ" : language === "hi" ? "बारिश" : "Rain"}</span>
          </span>
        </div>
      </div>

      {/* 3 Glanceable Metric Bubbles */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        {/* Temperature */}
        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-center flex flex-col items-center justify-center">
          <Thermometer className="w-5 h-5 text-amber-600 mb-1" />
          <span className="text-[11px] font-bold text-slate-500 uppercase">
            {language === "kn" ? "ತಾಪಮಾನ" : language === "hi" ? "तापमान" : "Heat"}
          </span>
          <span className="text-base sm:text-lg font-black text-slate-900 mt-0.5">
            {weather.temperature}°C
          </span>
        </div>

        {/* Rain Probability */}
        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-center flex flex-col items-center justify-center">
          <CloudRain className="w-5 h-5 text-blue-600 mb-1" />
          <span className="text-[11px] font-bold text-slate-500 uppercase">
            {language === "kn" ? "ಮಳೆ ಸಾಧ್ಯತೆ" : language === "hi" ? "बारिश" : "Rain"}
          </span>
          <span className="text-base sm:text-lg font-black text-slate-900 mt-0.5">
            {weather.rainProbability}%
          </span>
        </div>

        {/* Humidity */}
        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-center flex flex-col items-center justify-center">
          <Droplets className="w-5 h-5 text-sky-600 mb-1" />
          <span className="text-[11px] font-bold text-slate-500 uppercase">
            {language === "kn" ? "ತೇವಾಂಶ" : language === "hi" ? "नमी" : "Humidity"}
          </span>
          <span className="text-base sm:text-lg font-black text-slate-900 mt-0.5">
            {weather.airHumidity}%
          </span>
        </div>
      </div>
    </section>
  );
}
