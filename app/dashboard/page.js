"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  Droplets,
  Bell,
  ArrowRight,
  Volume2,
  VolumeX,
  Calendar,
  MapPin,
  Sun,
  CloudSun,
  Cloud,
  CloudRain,
  CloudLightning,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Thermometer,
  Wind,
  Info,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { ekisaanApi } from "@/services/api";
import { classifySoilMoisture } from "@/utils/dataProcessing";

const WeatherForecastChart = dynamic(
  () => import("@/components/WeatherForecastChart"),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 h-64 animate-pulse flex items-center justify-center text-xs font-semibold text-slate-400">
        Loading forecast chart...
      </div>
    ),
  }
);

function WeatherConditionIcon({ code, className = "w-6 h-6" }) {
  switch (code) {
    case "THUNDERSTORM":
      return <CloudLightning className={`${className} text-indigo-600`} />;
    case "RAIN":
      return <CloudRain className={`${className} text-blue-600`} />;
    case "PARTLY_CLOUDY":
      return <CloudSun className={`${className} text-amber-500`} />;
    case "CLOUDY":
      return <Cloud className={`${className} text-slate-500`} />;
    default:
      return <Sun className={`${className} text-amber-500`} />;
  }
}

function formatShortDate(dateStr, language = "en") {
  if (!dateStr) return language === "kn" ? "ಇಂದು" : language === "hi" ? "आज" : "Today";
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const tomorrow = new Date(today.getTime() + 86400000).toISOString().slice(0, 10);
  if (dateStr === todayIso) {
    return language === "kn" ? "ಇಂದು" : language === "hi" ? "आज" : "Today";
  }
  if (dateStr === tomorrow) {
    return language === "kn" ? "ನಾಳೆ" : language === "hi" ? "कल" : "Tomorrow";
  }
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function DashboardPage() {
  const {
    t,
    farmer,
    farms,
    language,
    fields,
    activeFieldId,
    setActiveFieldId,
    activeField,
    activeFieldSummary,
    weather,
    irrigationAdvice,
    alerts,
    speak,
    stopVoice,
    isSpeaking,
  } = useApp();

  const [schedulePlan, setSchedulePlan] = useState(null);
  const [loadingSchedule, setLoadingSchedule] = useState(false);

  // Fetch authoritative backend optimized schedule for the selected field
  useEffect(() => {
    let cancelled = false;
    setSchedulePlan(null);
    if (!activeField?.id || !ekisaanApi.getToken()) return;

    setLoadingSchedule(true);
    ekisaanApi
      .getFieldSchedule(activeField.id, "xgboost")
      .then((res) => {
        if (!cancelled && res) setSchedulePlan(res);
      })
      .catch(() => {
        // Gracefully fall back to context irrigationAdvice if offline
      })
      .finally(() => {
        if (!cancelled) setLoadingSchedule(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeField?.id]);

  const activeFarm = useMemo(
    () => farms.find((f) => f.id === activeField?.farmId),
    [farms, activeField]
  );

  const locationLabel =
    activeField?.location ||
    activeFarm?.location ||
    (farmer.village && farmer.district
      ? `${farmer.village}, ${farmer.district}`
      : weather?.location || "Dharwad, Karnataka");

  const moistureClass = useMemo(
    () =>
      classifySoilMoisture(
        activeFieldSummary?.hasValidReading ? activeFieldSummary.moisture : null,
        activeField?.cropType,
        activeFieldSummary?.thresholds
      ),
    [activeFieldSummary, activeField]
  );

  const activeAlerts = useMemo(
    () => alerts.filter((a) => !a.isRead),
    [alerts]
  );

  const highestSeverity = useMemo(() => {
    if (activeAlerts.some((a) => a.severity === "Critical")) return "Critical";
    if (activeAlerts.some((a) => a.severity === "Warning")) return "Warning";
    if (activeAlerts.length > 0) return "Info";
    return "None";
  }, [activeAlerts]);

  const firstSlot = schedulePlan?.slots?.[0] || null;
  const authoritativeIrrReq =
    schedulePlan != null
      ? Number(schedulePlan.irrigation_required || 0) === 1
      : Boolean(irrigationAdvice?.needsIrrigation);
  const authoritativeUrgency =
    schedulePlan != null
      ? Number(schedulePlan.urgency_level || 0)
      : irrigationAdvice?.urgency === "CRITICAL"
      ? 3
      : irrigationAdvice?.urgency === "ADVISABLE"
      ? 2
      : irrigationAdvice?.urgency === "STANDBY"
      ? 1
      : 0;

  const nextIrrigationWindow = firstSlot?.time_window
    ? firstSlot.time_window
    : irrigationAdvice?.recommendedTime || "Check Irrigation Plan";
  const nextIrrigationDateLabel = firstSlot?.date
    ? formatShortDate(firstSlot.date, language)
    : language === "kn"
    ? "ಇಂದು"
    : language === "hi"
    ? "आज"
    : "Today";

  const nextIrrigationStatusText = useMemo(() => {
    if (!activeFieldSummary?.hasValidReading) {
      return language === "kn"
        ? "ಸೆನ್ಸಾರ್ ಆಫ್‌ಲೈನ್ — ಹೊಲ ಪರಿಶೀಲಿಸಿ"
        : language === "hi"
        ? "सेंसर ऑफलाइन — खेत की जांच करें"
        : "Sensor offline — inspect field";
    }
    if (authoritativeUrgency === 3) {
      return language === "kn"
        ? "ತುರ್ತು ನೀರಾವರಿ ಶಿಫಾರಸು"
        : language === "hi"
        ? "तुरंत सिंचाई अनुशंसित"
        : "Urgent irrigation recommended";
    }
    if (authoritativeIrrReq) {
      return language === "kn"
        ? "ನೀರಾವರಿ ಶಿಫಾರಸು ಮಾಡಲಾಗಿದೆ"
        : language === "hi"
        ? "सिंचाई अनुशंसित है"
        : "Irrigation recommended";
    }
    if (authoritativeUrgency === 1) {
      return language === "kn"
        ? "ಮಳೆ ನಿರೀಕ್ಷೆ — ಕಾಯಿರಿ"
        : language === "hi"
        ? "बारिश संभावित — प्रतीक्षा करें"
        : "Rain expected — hold irrigation";
    }
    return language === "kn"
      ? "ತೇವಾಂಶ ಸೂಕ್ತವಾಗಿದೆ"
      : language === "hi"
      ? "नमी पर्याप्त है"
      : "Optimal moisture — no water needed";
  }, [activeFieldSummary?.hasValidReading, authoritativeUrgency, authoritativeIrrReq, language]);

  // Concise 1-2 sentence personalized Smart Advice
  const smartAdviceText = useMemo(() => {
    const crop = activeField?.cropType || "crop";
    const fieldName = activeField?.name || "your field";
    const rainProb = Number(weather?.rainProbability ?? 0);

    if (!activeFieldSummary?.hasValidReading) {
      if (language === "kn") {
        return `${fieldName} (${crop}) ಸೆನ್ಸಾರ್ ಆಫ್‌ಲೈನ್ ಅಥವಾ ಹಳೆಯ ಮಾಹಿತಿ ತೋರಿಸುತ್ತಿದೆ. ನೀರಾವರಿ ನಿರ್ಧಾರಕ್ಕೆ ಮೊದಲು ಮಣ್ಣಿನ ತೇವಾಂಶವನ್ನು ಕೈಯಿಂದ ಪರಿಶೀಲಿಸಿ.`;
      }
      if (language === "hi") {
        return `${fieldName} (${crop}) का सेंसर ऑफलाइन या पुराना है। सिंचाई शुरू करने से पहले खेत में मिट्टी की नमी की जांच करें।`;
      }
      return `Live sensor telemetry for ${fieldName} (${crop}) is currently unavailable. Inspect root-zone moisture manually before starting irrigation.`;
    }

    if (authoritativeUrgency === 1 || rainProb >= 60) {
      if (language === "kn") {
        return `ಮುಂದಿನ 24 ಗಂಟೆಗಳಲ್ಲಿ ಮಳೆಯ ಸಾಧ್ಯತೆ (${rainProb}%) ಇದೆ. ನೀರು ಕೊಡುವ ಮೊದಲು ನವೀಕರಿಸಿದ ನೀರಾವರಿ ಯೋಜನೆಯನ್ನು ಪರಿಶೀಲಿಸಿ.`;
      }
      if (language === "hi") {
        return `बारिश की संभावना (${rainProb}%) है। सिंचाई करने से पहले अपडेटेड सिंचाई योजना देखें।`;
      }
      return `Rain is expected (${rainProb}% chance). Hold pumping and check the updated irrigation plan before watering ${fieldName}.`;
    }

    if (authoritativeIrrReq) {
      if (language === "kn") {
        return `ನಿಮ್ಮ ${crop} ಬೆಳೆಗೆ ನೀರಿನ ಅಗತ್ಯವಿದೆ (${activeFieldSummary.moisture}%). ಶಿಫಾರಸು ಮಾಡಿದ ${nextIrrigationWindow} ಸಮಯದಲ್ಲಿ ನೀರಾವರಿ ಮಾಡಿ.`;
      }
      if (language === "hi") {
        return `आपकी ${crop} फसल को पानी की आवश्यकता है (${activeFieldSummary.moisture}%)। अनुशंसित समय (${nextIrrigationWindow}) पर सिंचाई करें।`;
      }
      return `Your ${crop} field needs water (${activeFieldSummary.moisture}% moisture). Follow the recommended ${nextIrrigationWindow} irrigation window.`;
    }

    if (language === "kn") {
      return `ನಿಮ್ಮ ${crop} ಹೊಲದಲ್ಲಿ (${activeFieldSummary.moisture}%) ಸೂಕ್ತ ತೇವಾಂಶವಿದೆ. ಇಂದು ನೀರಾವರಿ ಅಗತ್ಯವಿಲ್ಲ.`;
    }
    if (language === "hi") {
      return `आपके ${crop} खेत में पर्याप्त नमी (${activeFieldSummary.moisture}%) है। आज सिंचाई की आवश्यकता नहीं है।`;
    }
    return `Soil moisture in ${fieldName} (${activeFieldSummary.moisture}%) is within the target range for ${crop}. No irrigation is needed right now.`;
  }, [
    activeField,
    activeFieldSummary,
    weather?.rainProbability,
    authoritativeUrgency,
    authoritativeIrrReq,
    nextIrrigationWindow,
    language,
  ]);

  const handleDailyBriefing = () => {
    if (isSpeaking) {
      stopVoice();
      return;
    }
    const fieldLabel = activeField?.name || "your field";
    const moisturePart = activeFieldSummary?.hasValidReading
      ? language === "kn"
        ? `ಮಣ್ಣಿನ ತೇವಾಂಶ ಶೇಕಡಾ ${activeFieldSummary.moisture} ರಷ್ಟಿದೆ.`
        : language === "hi"
        ? `मिट्टी की नमी ${activeFieldSummary.moisture} प्रतिशत है।`
        : `Soil moisture is ${activeFieldSummary.moisture}%.`
      : language === "kn"
      ? `ಲೈವ್ ತೇವಾಂಶ ಲಭ್ಯವಿಲ್ಲ.`
      : language === "hi"
      ? `लाइव मिट्टी की नमी उपलब्ध नहीं है।`
      : `Live soil moisture is unavailable.`;

    const briefing =
      language === "kn"
        ? `ನಮಸ್ಕಾರ ${farmer.name || "ರೈತರೇ"}. ${fieldLabel} ವರದಿ: ${moisturePart} ${smartAdviceText}`
        : language === "hi"
        ? `नमस्ते ${farmer.name || "किसान भाई"}. ${fieldLabel} रिपोर्ट: ${moisturePart} ${smartAdviceText}`
        : `Namaste ${farmer.name || "Kisan"}. Daily briefing for ${fieldLabel}: ${moisturePart} ${smartAdviceText}`;

    speak(briefing);
  };

  const dailyForecast = Array.isArray(weather?.dailyForecast) ? weather.dailyForecast : [];

  return (
    <div className="space-y-5">
      {/* 1. Compact Field Selector & Daily Farm Briefing */}
      <section
        aria-label="Field Selector and Daily Briefing"
        className="bg-white rounded-2xl p-4 sm:p-5 border border-emerald-950/10 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-black text-slate-900 truncate">
                {activeField?.name || "Select Field"}
              </h1>
              {activeField?.cropType && (
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                  {activeField.cropType}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5 truncate">
              <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="truncate">{locationLabel}</span>
            </p>
          </div>

          {fields.length > 0 && (
            <div className="sm:ml-2">
              <label htmlFor="dashboard-field-select" className="sr-only">
                Select registered field
              </label>
              <select
                id="dashboard-field-select"
                value={activeFieldId || ""}
                onChange={(e) => setActiveFieldId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {fields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.cropType})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleDailyBriefing}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shrink-0 min-h-[44px] ${
            isSpeaking
              ? "bg-rose-600 text-white"
              : "bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs"
          }`}
        >
          {isSpeaking ? (
            <>
              <VolumeX className="w-4 h-4" />
              <span>{t.voiceStop || "Stop Briefing"}</span>
            </>
          ) : (
            <>
              <Volume2 className="w-4 h-4" />
              <span>
                {t.dashboardUI?.listenBriefing || "Listen to Daily Farm Briefing"}
              </span>
            </>
          )}
        </button>
      </section>

      {/* 2. Essential Farm Overview Cards (3 Balanced Cards) */}
      <section
        aria-label="Essential Farm Overview"
        className="grid grid-cols-1 md:grid-cols-3 gap-4"
      >
        {/* Card 1: Soil Moisture */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  moistureClass.category === "CRITICAL_LOW"
                    ? "bg-rose-100 text-rose-700"
                    : moistureClass.category === "WARNING_LOW" || moistureClass.category === "MISSING"
                    ? "bg-amber-100 text-amber-700"
                    : "bg-emerald-100 text-emerald-700"
                }`}
              >
                <Droplets className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  {t.dashboardUI?.soilMoisture || "Soil Moisture"}
                </p>
                <p className="text-2xl font-black text-slate-900 tabular-nums leading-tight">
                  {activeFieldSummary?.hasValidReading
                    ? `${activeFieldSummary.moisture}%`
                    : "--"}
                </p>
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                moistureClass.category === "CRITICAL_LOW"
                  ? "bg-rose-50 text-rose-800 border-rose-200"
                  : moistureClass.category === "WARNING_LOW" || moistureClass.category === "MISSING"
                  ? "bg-amber-50 text-amber-800 border-amber-200"
                  : "bg-emerald-50 text-emerald-800 border-emerald-200"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  moistureClass.category === "CRITICAL_LOW"
                    ? "bg-rose-500"
                    : moistureClass.category === "WARNING_LOW" || moistureClass.category === "MISSING"
                    ? "bg-amber-500"
                    : "bg-emerald-500"
                }`}
              />
              {moistureClass.shortLabel}
            </span>
          </div>

          <div className="text-xs text-slate-500 flex items-center justify-between pt-2 border-t border-slate-100">
            <span>
              {t.dashboardUI?.targetLabel || "Target"}: {activeFieldSummary?.thresholds?.optimalMin ?? 32}–
              {activeFieldSummary?.thresholds?.optimalMax ?? 46}%
            </span>
            <span className="truncate max-w-[140px]">
              {activeFieldSummary?.primarySensor?.lastUpdated || t.dashboardUI?.noReading || "No reading"}
            </span>
          </div>
        </div>

        {/* Card 2: Next Irrigation */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  {t.dashboardUI?.nextIrrigation || "Next Irrigation"}
                </p>
                <p className="text-base sm:text-lg font-black text-slate-900 truncate">
                  {loadingSchedule ? (t.dashboardUI?.calculating || "Calculating...") : nextIrrigationWindow}
                </p>
              </div>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 shrink-0">
              {nextIrrigationDateLabel}
            </span>
          </div>

          <div className="space-y-1 pt-2 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-700 truncate">
              {nextIrrigationStatusText}
            </p>
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>{t.dashboardUI?.pumpUnavailable || "Pump hardware: Telemetry unavailable"}</span>
              <Link
                href="/irrigation"
                className="font-bold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
              >
                <span>{t.dashboardUI?.irrigationAdvice || "Irrigation Advice"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Card 3: Active Alerts */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  highestSeverity === "Critical"
                    ? "bg-rose-100 text-rose-700"
                    : highestSeverity === "Warning"
                    ? "bg-amber-100 text-amber-700"
                    : "bg-emerald-100 text-emerald-700"
                }`}
              >
                <Bell className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  {t.dashboardUI?.activeAlerts || "Active Alerts"}
                </p>
                <p className="text-2xl font-black text-slate-900 tabular-nums leading-tight">
                  {activeAlerts.length}
                </p>
              </div>
            </div>

            <span
              className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                highestSeverity === "Critical"
                  ? "bg-rose-50 text-rose-800 border-rose-200"
                  : highestSeverity === "Warning"
                  ? "bg-amber-50 text-amber-800 border-amber-200"
                  : "bg-emerald-50 text-emerald-800 border-emerald-200"
              }`}
            >
              {highestSeverity === "None" ? (t.dashboardUI?.noActiveAlerts || "No Active Alerts") : highestSeverity}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
            <span className="text-slate-500">
              {activeAlerts.length > 0 ? (t.dashboardUI?.actionNeeded || "Action may be needed") : (t.dashboardUI?.noUnreadWarnings || "No unread warnings")}
            </span>
            <Link
              href="/alerts"
              className="font-bold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
            >
              <span>{t.dashboardUI?.alertsPrecautions || "Alerts & Precautions"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* 3. Seven-Day OpenWeatherMap Weather Forecast (Main Visual Highlight) */}
      <section
        aria-label="OpenWeatherMap Weather Forecast"
        className="bg-white rounded-2xl p-4 sm:p-5 border border-emerald-950/10 shadow-xs space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200/70 flex items-center justify-center shrink-0">
              <WeatherConditionIcon code={weather?.conditionCode} className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black text-slate-900">
                  {t.dashboardUI?.weatherForecast || "Weather Forecast"}
                </h2>
                <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  {weather?.location || locationLabel}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {weather?.forecastSource || "OpenWeatherMap"} • {weather?.lastUpdated || "Just now"}
              </p>
            </div>
          </div>

          {/* Integrated Current Weather Summary */}
          <div className="flex items-center gap-4 flex-wrap text-xs sm:text-sm">
            <div className="flex items-center gap-1.5 font-bold text-slate-900">
              <Thermometer className="w-4 h-4 text-amber-600" />
              <span className="text-lg font-black tabular-nums">
                {Math.round(Number(weather?.temperature ?? 0))}°C
              </span>
              <span className="text-xs font-medium text-slate-500 capitalize">
                {weather?.condition}
              </span>
            </div>
            <div className="flex items-center gap-1 text-slate-600 font-semibold">
              <Droplets className="w-4 h-4 text-sky-600" />
              <span>{Math.round(Number(weather?.airHumidity ?? 0))}% RH</span>
            </div>
            <div className="flex items-center gap-1 text-slate-600 font-semibold">
              <Wind className="w-4 h-4 text-slate-500" />
              <span>{weather?.windSpeed ?? 0} m/s</span>
            </div>
          </div>
        </div>

        {/* Honest subscription/availability notice when <7 days */}
        {weather?.forecastLimitation && (
          <div className="p-2.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{weather.forecastLimitation}</span>
          </div>
        )}

        {/* Daily Forecast Cards */}
        {dailyForecast.length > 0 ? (
          <div className="overflow-x-auto pb-1 -mx-1 px-1">
            <div
              className={`grid gap-2.5 ${
                dailyForecast.length >= 7
                  ? "min-w-[720px] lg:min-w-0 lg:grid-cols-7 grid-cols-7"
                  : "min-w-[620px] lg:min-w-0 grid-cols-6"
              }`}
            >
              {dailyForecast.map((day) => (
                <div
                  key={day.date}
                  className={`rounded-xl p-3 border text-center flex flex-col items-center justify-between gap-2 transition-colors ${
                    day.isToday
                      ? "bg-emerald-50/80 border-emerald-400 ring-1 ring-emerald-200"
                      : "bg-slate-50/70 border-slate-200/80 hover:border-slate-300"
                  }`}
                >
                  <div>
                    <p
                      className={`text-xs font-black ${
                        day.isToday ? "text-emerald-900" : "text-slate-800"
                      }`}
                    >
                      {day.dayLabel}
                    </p>
                    <p className="text-[11px] text-slate-500 font-medium">
                      {day.dateLabel}
                    </p>
                  </div>

                  <div className="my-0.5" title={day.description}>
                    <WeatherConditionIcon code={day.conditionCode} className="w-7 h-7" />
                  </div>

                  <div className="text-xs font-bold tabular-nums">
                    <span className="text-slate-900">{Math.round(day.tempMax)}°</span>
                    <span className="text-slate-400 mx-1">/</span>
                    <span className="text-slate-500">{Math.round(day.tempMin)}°</span>
                  </div>

                  <div className="w-full pt-1.5 border-t border-slate-200/70 text-[11px] space-y-0.5">
                    <div className="flex items-center justify-between text-sky-700 font-semibold">
                      <span>{t.dashboardUI?.rain || "Rain"}</span>
                      <span>{Math.round(day.rainProbability)}%</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>{t.dashboardUI?.vol || "Vol"}</span>
                      <span>{Number(day.expectedRainfallMm).toFixed(1)} mm</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 text-center">
            {t.dashboardUI?.forecastUnavailable || "Daily forecast data is currently unavailable."}
          </div>
        )}
      </section>

      {/* 4. Chart.js Rainfall & Temperature Visualization */}
      <WeatherForecastChart
        dailyForecast={dailyForecast}
        language={language}
        sevenDaySupported={Boolean(weather?.sevenDaySupported)}
      />

      {/* 5 & 6. Today's Smart Advice + Compact Farm Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 5. Today's Smart Advice */}
        <section
          aria-label="Today's Smart Advice"
          className="bg-white rounded-2xl p-4 sm:p-5 border border-emerald-200/90 shadow-xs flex flex-col justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-black text-slate-900">
                {t.dashboardUI?.smartAdvice || "Today's Smart Advice"}
              </h2>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed font-medium">
                {smartAdviceText}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-500">
              {activeField?.cropType} • {activeField?.growthStage || "Vegetative Stage"}
            </span>
            <Link
              href="/irrigation"
              className="font-bold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
            >
              <span>{t.dashboardUI?.viewIrrigationPlan || "View Irrigation Plan"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>

        {/* 6. Compact Farm Alerts Section */}
        <section
          aria-label="Compact Farm Alerts"
          className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-emerald-700" />
              <span>
                {t.dashboardUI?.farmAlerts || "Farm Alerts"}
              </span>
            </h2>
            <Link
              href="/alerts"
              className="text-xs font-bold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
            >
              <span>{t.dashboardUI?.viewAllAlerts || "View All Alerts"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {activeAlerts.length === 0 ? (
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{t.dashboardUI?.noActiveFarmAlerts || "No active farm alerts."}</span>
            </div>
          ) : (
            <div className="space-y-2">
              {activeAlerts.slice(0, 2).map((alert) => {
                const isCrit = alert.severity === "Critical";
                const isWarn = alert.severity === "Warning";
                return (
                  <div
                    key={alert.id}
                    className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                      isCrit
                        ? "bg-rose-50/70 border-rose-200"
                        : isWarn
                        ? "bg-amber-50/70 border-amber-200"
                        : "bg-emerald-50/60 border-emerald-200"
                    }`}
                  >
                    {isCrit ? (
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    ) : isWarn ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[10px] font-black uppercase px-1.5 py-0.5 rounded ${
                            isCrit
                              ? "bg-rose-100 text-rose-800"
                              : isWarn
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {alert.severity}
                        </span>
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {alert.title}
                        </span>
                        {alert.fieldName && (
                          <span className="text-[11px] text-slate-500 font-medium">
                            • {alert.fieldName}
                          </span>
                        )}
                      </div>
                      {(alert.recommendedAction || alert.explanation) && (
                        <p className="text-xs text-slate-600 mt-0.5 line-clamp-1">
                          {alert.recommendedAction || alert.explanation}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
