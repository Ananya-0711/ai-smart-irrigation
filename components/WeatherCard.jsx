"use client";

import {
  Sun,
  CloudSun,
  CloudRain,
  Thermometer,
  Droplets,
  Wind,
  MapPin,
} from "lucide-react";
import { useApp } from "@/context/AppContext";

export default function WeatherCard({ compact = false }) {
  const {
    weather,
    weatherEvaluation,
    t,
    language,
    farmer,
    activeField,
    farms,
  } = useApp();

  // Find farm and area details for the currently selected field
  const activeFarm = farms?.find((f) => f.id === activeField?.farmId);
  const selectedFieldName = activeField?.name || weather.fieldName || "Selected Field";
  const resolvedCity =
    weather.location?.split(",")[0] ||
    activeFarm?.location?.split(",")[0] ||
    farmer.district ||
    "Dharwad";
  const geoCoords = `${Number(weather.latitude || activeField?.latitude || 15.4589).toFixed(2)}°N, ${Number(
    weather.longitude || activeField?.longitude || 75.0078
  ).toFixed(2)}°E`;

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
      {/* Top Header: Location Details */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <Sun className="w-5 h-5 text-amber-600" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight truncate">
                {selectedFieldName}
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                {resolvedCity}
              </span>
            </div>
            <p className="text-xs text-slate-500 font-bold flex items-center gap-1.5 mt-0.5">
              <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>{geoCoords}</span>
              <span className="text-slate-400">•</span>
              <span>{language === "kn" ? "ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ" : language === "hi" ? "मौसम का हाल" : "Field Weather"}</span>
            </p>
          </div>
        </div>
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
