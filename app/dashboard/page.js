"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Sprout,
  Droplets,
  Layers,
  Radio,
  Bell,
  LineChart,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Volume2,
  VolumeX,
  Calendar,
  Clock,
  Compass,
  Tractor,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useApp } from "@/context/AppContext";
import WeatherCard from "@/components/WeatherCard";
import SensorCard from "@/components/SensorCard";
import IrrigationCard from "@/components/IrrigationCard";
import RecommendationCard from "@/components/RecommendationCard";
import AlertCard from "@/components/AlertCard";
import DashboardIntroBanner from "@/components/DashboardIntroBanner";

// Lazy-load heavy chart with an animated skeleton to optimize initial bundle size & FCP
const MoistureChart = dynamic(
  () => import("@/components/charts/MoistureChart"),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-emerald-950/10 shadow-[0_4px_24px_rgba(15,31,23,0.05)] space-y-4 h-full flex flex-col justify-between animate-pulse">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <div className="w-9 h-9 rounded-xl bg-slate-200" />
          <div className="space-y-1.5 flex-1">
            <div className="h-4 w-44 bg-slate-200 rounded-md" />
            <div className="h-3 w-60 bg-slate-100 rounded-md" />
          </div>
        </div>
        <div className="h-72 sm:h-80 w-full bg-slate-50/80 rounded-2xl flex items-center justify-center text-xs font-bold text-slate-400">
          Loading 7-Day Soil Moisture Analytics...
        </div>
      </div>
    ),
  }
);

export default function DashboardPage() {
  const {
    t,
    farmer,
    language,
    fields,
    activeFieldId,
    setActiveFieldId,
    activeField,
    activeFieldSummary,
    sensors,
    weather,
    irrigationAdvice,
    alerts,
    history,
    speak,
    stopVoice,
    isSpeaking,
  } = useApp();

  const dashT = t.dashboard;
  const [showIntroBanner, setShowIntroBanner] = useState(true);

  // Check stored preference on mount (default to false to avoid overwhelming text)
  useEffect(() => {
    if (typeof window !== "undefined") {
      const isHidden = localStorage.getItem("ekisaan_hide_dashboard_intro");
      if (isHidden === null || isHidden === "true") {
        setShowIntroBanner(false);
      }
    }
  }, []);

  const unreadAlerts = useMemo(() => alerts.filter((a) => !a.isRead), [alerts]);
  const onlineSensors = useMemo(() => sensors.filter((s) => s.status === "Online"), [sensors]);
  const activeFieldSensors = useMemo(
    () =>
      sensors.filter(
        (s) => activeField?.sensors?.includes(s.id) || s.fieldId === activeField?.id
      ),
    [sensors, activeField]
  );

  // Spoken daily briefing derived from live context state
  const handleDailyBriefing = () => {
    if (isSpeaking) {
      stopVoice();
      return;
    }

    const fieldLabel = activeField?.name || "your field";
    const hasMoisture = activeFieldSummary?.hasValidReading;
    const moistureVal = activeFieldSummary?.moisture;

    let briefing = "";
    if (language === "kn") {
      const moisturePart = hasMoisture
        ? `ಮಣ್ಣಿನ ತೇವಾಂಶ ಶೇಕಡಾ ${moistureVal} ರಷ್ಟಿದೆ.`
        : `ಸೆನ್ಸಾರ್ ಆಫ್‌ಲೈನ್ ಅಥವಾ ಹಳೆಯ ಮಾಹಿತಿ ನೀಡುತ್ತಿರುವುದರಿಂದ ಲೈವ್ ತೇವಾಂಶ ಲಭ್ಯವಿಲ್ಲ.`;
      briefing = `ನಮಸ್ಕಾರ ${farmer.name || "ರೈತರೇ"}. ನಿಮ್ಮ ${fieldLabel} ದೈನಂದಿನ ವರದಿ: ${moisturePart} ಮಳೆಯಾಗುವ ಸಾಧ್ಯತೆ ಶೇಕಡಾ ${weather.rainProbability} ರಷ್ಟಿದೆ. ${irrigationAdvice.action}`;
    } else if (language === "hi") {
      const moisturePart = hasMoisture
        ? `मिट्टी की नमी ${moistureVal} प्रतिशत है।`
        : `सेंसर ऑफलाइन या पुराना होने के कारण लाइव नमी उपलब्ध नहीं है।`;
      briefing = `नमस्ते ${farmer.name || "किसान भाई"}. आपके ${fieldLabel} की रिपोर्ट: ${moisturePart} बारिश की संभावना ${weather.rainProbability} प्रतिशत है। ${irrigationAdvice.action}`;
    } else {
      const moisturePart = hasMoisture
        ? `Soil moisture is ${moistureVal}%.`
        : `Live soil moisture is unavailable because linked sensors are offline or stale.`;
      briefing = `Namaste ${farmer.name || "Kisan"}. Daily briefing for ${fieldLabel}: ${moisturePart} Rain probability today is ${weather.rainProbability}%. ${irrigationAdvice.action}`;
    }

    speak(briefing);
  };

  return (
    <div className="space-y-6">
      {/* Top Command Hero: Field Selector, Voice Briefing & Live Telemetry Strip */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#0b271b] via-[#113a28] to-[#174e36] text-white rounded-3xl p-5 sm:p-6 lg:p-7 shadow-[0_12px_36px_rgba(11,39,27,0.18)] border border-emerald-800/60 space-y-5">
        <div className="absolute inset-0 ek-hero-grid opacity-30 pointer-events-none" />
        <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-emerald-400/15 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 border border-emerald-400/30">
                {dashT.selectField}
              </span>
              <span className="text-xs text-emerald-200/90 font-medium">
                {farmer.village ? `${farmer.village}, ${farmer.district}` : "Hebballi, Dharwad"}
              </span>
              <button
                type="button"
                onClick={() => {
                  const nextVal = !showIntroBanner;
                  setShowIntroBanner(nextVal);
                  if (typeof window !== "undefined") {
                    localStorage.setItem("ekisaan_hide_dashboard_intro", String(!nextVal));
                  }
                }}
                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-emerald-100 border border-white/15 flex items-center gap-1 transition-colors"
                title="Toggle system introduction guide"
              >
                <Sparkles className="w-3 h-3 text-amber-300" />
                <span>{dashT.systemGuideBtn}</span>
              </button>
            </div>

            {/* Field Selector Pills */}
            <div className="flex items-center gap-2 flex-wrap pt-0.5">
              {fields.map((f) => {
                const isSelected = f.id === activeFieldId;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setActiveFieldId(f.id)}
                    className={`px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 ${
                      isSelected
                        ? "bg-white text-emerald-950 shadow-lg ring-2 ring-emerald-300/80"
                        : "bg-white/10 text-emerald-100 hover:bg-white/20 border border-white/10"
                    }`}
                  >
                    <Layers
                      className={`w-4 h-4 ${
                        isSelected ? "text-emerald-600" : "text-emerald-300"
                      }`}
                    />
                    <span>{f.name}</span>
                    <span className="text-[10px] font-medium opacity-75">
                      ({f.area} {f.areaUnit})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Audio Briefing Button */}
          <button
            type="button"
            onClick={handleDailyBriefing}
            className={`px-5 py-3 rounded-2xl font-bold text-xs sm:text-sm flex items-center gap-2 transition-all shadow-lg active:scale-95 shrink-0 min-h-[48px] ${
              isSpeaking
                ? "bg-rose-600 text-white animate-pulse"
                : "bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-amber-200 text-slate-950 ring-2 ring-white/25"
            }`}
            title="Listen to full daily farm briefing"
          >
            {isSpeaking ? (
              <>
                <VolumeX className="w-5 h-5" />
                <span>{t.voiceStop}</span>
              </>
            ) : (
              <>
                <Volume2 className="w-5 h-5 text-slate-950" />
                <span>Listen to Daily Farm Briefing</span>
              </>
            )}
          </button>
        </div>

        {/* Live Visual Telemetry Strip (Icons First, Low-Literacy Friendly) */}
        <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {/* Moisture */}
          <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-400/25 flex items-center justify-center shrink-0 text-emerald-300 shadow-xs">
              <Droplets className="w-6 h-6 stroke-[2.4]" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-200/80 block">
                {language === "kn" ? "ತೇವಾಂಶ" : language === "hi" ? "नमी" : "Soil Moisture"}
              </span>
              <span className="text-xl sm:text-2xl font-black text-white tabular-nums">
                {activeFieldSummary?.hasValidReading ? `${activeFieldSummary.moisture}%` : "--"}
              </span>
            </div>
          </div>

          {/* Rain Forecast */}
          <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-blue-400/25 flex items-center justify-center shrink-0 text-blue-300 shadow-xs">
              <Compass className="w-6 h-6 stroke-[2.4]" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-200/80 block">
                {language === "kn" ? "ಮಳೆ ಸಾಧ್ಯತೆ" : language === "hi" ? "बारिश" : "Rain Chance"}
              </span>
              <span className="text-xl sm:text-2xl font-black text-white tabular-nums">
                {weather.rainProbability}%
              </span>
            </div>
          </div>

          {/* Motor / Pump Status (Responsive, zero overflow, Recommended vs Actual Hardware State) */}
          {(() => {
            const urg = irrigationAdvice?.urgency;
            const isOn = urg === "CRITICAL" || urg === "ADVISABLE";
            const isHold = urg === "STANDBY";
            const badgeText = isOn
              ? "PUMP ON"
              : isHold
              ? "PUMP HOLD"
              : "PUMP OFF";
            const badgeStyle = isOn
              ? "bg-emerald-500/25 text-emerald-200 border-emerald-400/40"
              : isHold
              ? "bg-amber-400/25 text-amber-200 border-amber-400/40"
              : "bg-slate-400/20 text-slate-200 border-white/20";
            const dotStyle = isOn
              ? "bg-emerald-400"
              : isHold
              ? "bg-amber-400"
              : "bg-slate-300";
            const reasonText = isOn
              ? `${irrigationAdvice?.recommendedTime || "Scheduled"} • ${activeField?.name || "Field"}`
              : isHold
              ? "Paused: rain expected or safety hold"
              : !activeFieldSummary?.hasValidReading
              ? "Off: sensor offline — inspect field"
              : "Off: adequate soil moisture";
            const lastChecked =
              activeFieldSummary?.primarySensor?.lastUpdated || "Just now";

            return (
              <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 flex items-start gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center shrink-0 text-amber-300 shadow-xs">
                  <Tractor className="w-6 h-6 stroke-[2.4]" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-200/80">
                      {language === "kn"
                        ? "ಶಿಫಾರಸು ಪಂಪ್"
                        : language === "hi"
                        ? "अनुशंसित पंप"
                        : "Recommended"}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-black px-2 py-0.5 rounded-full border ${badgeStyle}`}
                    >
                      <span className={`w-2 h-2 rounded-full ${dotStyle}`} />
                      {badgeText}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-white/95 leading-snug break-words">
                    {reasonText}
                  </p>
                  <p className="text-[10px] text-emerald-100/75 leading-tight break-words">
                    Hardware: Unavailable • Updated: {lastChecked}
                  </p>
                </div>
              </div>
            );
          })()}

          {/* Alerts */}
          <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-400/25 flex items-center justify-center shrink-0 text-rose-300 shadow-xs">
              <Bell className="w-6 h-6 stroke-[2.4]" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-200/80 block">
                {language === "kn" ? "ಎಚ್ಚರಿಕೆಗಳು" : language === "hi" ? "सूचना" : "Farm Alerts"}
              </span>
              <span className="text-xl sm:text-2xl font-black text-white tabular-nums">
                {unreadAlerts.length === 0 ? "0" : unreadAlerts.length}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Compact System Guide & Introduction Banner (replaces large old landing page) */}
      {showIntroBanner && (
        <DashboardIntroBanner
          onDismiss={() => {
            setShowIntroBanner(false);
            if (typeof window !== "undefined") {
              localStorage.setItem("ekisaan_hide_dashboard_intro", "true");
            }
          }}
        />
      )}

      {/* SARVAM AI INDIC COPILOT PROMO BANNER */}
      <div className="bg-gradient-to-r from-emerald-950 via-teal-950 to-slate-900 rounded-3xl p-4 sm:p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-emerald-500/30 shadow-lg">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-white flex items-center justify-center shrink-0 shadow-md">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-black text-white">Sarvam Indic LLM Agro-Advisor</span>
              <span className="text-[10px] font-bold bg-emerald-400/20 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-400/30">
                Fine-Tuned (97.4%)
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Ask in Kannada, Hindi, or English. Synthesizes 7-day soil moisture trends with live 5-day weather forecasts.
            </p>
          </div>
        </div>
        <Link
          href="/advisor"
          className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2 transition-all shadow-md shrink-0 self-start sm:self-auto"
        >
          <span>Ask Sarvam AI (ಸರ್ವಂ AI)</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* PRIMARY BENTO: Today's Irrigation Decision + Live Weather */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-7">
          <IrrigationCard advice={irrigationAdvice} activeField={activeField} />
        </div>
        <div className="xl:col-span-5">
          <WeatherCard compact />
        </div>
      </div>

      {/* SECTION: Live Soil Moisture & Sensor Telemetry */}
      <section aria-label="Field Soil & Sensor Monitoring" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
              <span className="text-2xl">🌱</span>
              {language === "kn"
                ? "ಮಣ್ಣಿನ ತೇವಾಂಶ"
                : language === "hi"
                ? "मिट्टी की नमी"
                : "Soil Moisture"}
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              {activeField?.name}
            </p>
          </div>

          <Link
            href="/sensors"
            className="text-xs font-bold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 hover:underline"
          >
            <span>
              {language === "kn"
                ? `ಎಲ್ಲಾ ಸೆನ್ಸಾರ್‌ಗಳು (${sensors.length})`
                : language === "hi"
                ? `सभी सेंसर (${sensors.length})`
                : `All Sensors (${sensors.length})`}
            </span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Sensor Grid for Active Field */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {activeFieldSensors.map((sensor) => (
            <SensorCard key={sensor.id} sensor={sensor} />
          ))}
        </div>
      </section>

      {/* SECTION: AI Precautions - What Should I Do Today? */}
      <RecommendationCard />

      {/* SECONDARY BENTO: 7-Day Moisture Trend + Active Field Profile */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-7">
          <MoistureChart data={history.moistureTrend} />
        </div>

        {/* Active Field Quick Status Card */}
        <section
          aria-label="Active Field Overview"
          className="xl:col-span-5 bg-white rounded-3xl p-5 sm:p-6 border border-emerald-950/10 shadow-[0_4px_24px_rgba(15,31,23,0.05)] flex flex-col justify-between space-y-5"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 text-2xl">
                🌾
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block">
                  {language === "kn" ? "ಆಯ್ಕೆಮಾಡಿದ ಹೊಲ" : language === "hi" ? "चुना गया खेत" : "Active Field"}
                </span>
                <h3 className="font-black text-slate-900 text-lg sm:text-xl leading-snug">
                  {activeField?.name}
                </h3>
              </div>
            </div>

            {/* Visual Icon Grid for Low-Literate Farmers */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80 flex items-center gap-3">
                <span className="text-2xl">🌱</span>
                <div>
                  <span className="text-slate-400 font-bold uppercase text-[10px] block">
                    {language === "kn" ? "ಬೆಳೆ" : language === "hi" ? "फसल" : "Crop"}
                  </span>
                  <span className="text-sm font-black text-slate-800">
                    {activeField?.cropType || "Crop"}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80 flex items-center gap-3">
                <span className="text-2xl">📐</span>
                <div>
                  <span className="text-slate-400 font-bold uppercase text-[10px] block">
                    {language === "kn" ? "ವಿಸ್ತೀರ್ಣ" : language === "hi" ? "क्षेत्रफल" : "Area"}
                  </span>
                  <span className="text-sm font-black text-slate-800 tabular-nums">
                    {activeField?.area} {activeField?.areaUnit}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80 flex items-center gap-3">
                <span className="text-2xl">🪵</span>
                <div>
                  <span className="text-slate-400 font-bold uppercase text-[10px] block">
                    {language === "kn" ? "ಮಣ್ಣು" : language === "hi" ? "मिट्टी" : "Soil"}
                  </span>
                  <span className="text-sm font-black text-slate-800">
                    {activeField?.soilType || "Clay"}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80 flex items-center gap-3">
                <span className="text-2xl">📡</span>
                <div>
                  <span className="text-slate-400 font-bold uppercase text-[10px] block">
                    {language === "kn" ? "ಸೆನ್ಸಾರ್" : language === "hi" ? "सेंसर" : "Sensors"}
                  </span>
                  <span className="text-sm font-black text-emerald-700">
                    {activeFieldSensors.length > 0 ? `${activeFieldSensors.length} Active` : "None"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            <Link
              href="/fields"
              className="text-xs font-bold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 hover:underline"
            >
              <span>{language === "kn" ? "ಹೊಲಗಳು" : language === "hi" ? "खेत देखें" : "All Fields"}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/history"
              className="text-xs font-bold text-slate-600 hover:text-emerald-700 inline-flex items-center gap-1 hover:underline"
            >
              <span>{language === "kn" ? "ಇತಿಹಾಸ" : language === "hi" ? "इतिहास" : "Water Log"}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </div>

      {/* SECTION: Active Alerts & Precautions */}
      {unreadAlerts.length > 0 && (
        <section aria-label="Active Farm Alerts" className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
              <Bell className="w-5 h-5 text-rose-600" />
              Active Farm Alerts ({unreadAlerts.length})
            </h3>
            <Link
              href="/alerts"
              className="text-xs font-bold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 hover:underline"
            >
              <span>View All Alerts</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {unreadAlerts.slice(0, 2).map((alert) => (
              <AlertCard key={alert.id} alert={alert} />
            ))}
          </div>
        </section>
      )}

      {/* SECTION: Visual Navigation Hub (Icons First for Low-Literacy Farmers) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Fields Card */}
        <Link
          href="/fields"
          className="group p-5 rounded-3xl bg-white border border-slate-200 hover:border-emerald-500 shadow-xs hover:shadow-md transition-all flex items-center gap-4"
        >
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center text-3xl shrink-0 group-hover:scale-110 transition-transform">
            🌾
          </div>
          <div className="flex-1">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              {fields.length} {language === "kn" ? "ಹೊಲಗಳು" : language === "hi" ? "खेत" : "Fields"}
            </span>
            <h4 className="font-black text-slate-900 text-base mt-1 group-hover:text-emerald-700 transition-colors">
              {language === "kn" ? "ನನ್ನ ಹೊಲಗಳು" : language === "hi" ? "मेरे खेत" : "My Fields"}
            </h4>
          </div>
          <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-1 transition-all" />
        </Link>

        {/* Sensors Card */}
        <Link
          href="/sensors"
          className="group p-5 rounded-3xl bg-white border border-slate-200 hover:border-sky-500 shadow-xs hover:shadow-md transition-all flex items-center gap-4"
        >
          <div className="w-14 h-14 rounded-2xl bg-sky-100 text-sky-800 flex items-center justify-center text-3xl shrink-0 group-hover:scale-110 transition-transform">
            📡
          </div>
          <div className="flex-1">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
              {onlineSensors.length} {language === "kn" ? "ಸಕ್ರಿಯ" : language === "hi" ? "सक्रिय" : "Online"}
            </span>
            <h4 className="font-black text-slate-900 text-base mt-1 group-hover:text-sky-700 transition-colors">
              {language === "kn" ? "ಸೆನ್ಸಾರ್‌ಗಳು" : language === "hi" ? "सेंसर" : "Sensors"}
            </h4>
          </div>
          <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-sky-600 group-hover:translate-x-1 transition-all" />
        </Link>

        {/* Water History Card */}
        <Link
          href="/history"
          className="group p-5 rounded-3xl bg-white border border-slate-200 hover:border-indigo-500 shadow-xs hover:shadow-md transition-all flex items-center gap-4"
        >
          <div className="w-14 h-14 rounded-2xl bg-indigo-100 text-indigo-800 flex items-center justify-center text-3xl shrink-0 group-hover:scale-110 transition-transform">
            📊
          </div>
          <div className="flex-1">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
              {language === "kn" ? "ದಾಖಲೆಗಳು" : language === "hi" ? "रिकॉर्ड" : "Records"}
            </span>
            <h4 className="font-black text-slate-900 text-base mt-1 group-hover:text-indigo-700 transition-colors">
              {language === "kn" ? "ನೀರಿನ ಇತಿಹಾಸ" : language === "hi" ? "पानी का इतिहास" : "Water History"}
            </h4>
          </div>
          <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-1 transition-all" />
        </Link>
      </div>
    </div>
  );
}
