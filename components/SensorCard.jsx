"use client";

import {
  Droplets,
  Wifi,
  WifiOff,
  Battery,
  BatteryWarning,
  Volume2,
  VolumeX,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Sprout,
  Trash2,
} from "lucide-react";
import { useApp } from "@/context/AppContext";

export default function SensorCard({ sensor }) {
  const { language, speak, stopVoice, isSpeaking, deleteSensor } = useApp();

  const isOffline = sensor.status === "Offline";
  const moisture = Number(sensor.soilMoisture || 0);

  // Simple classification for low-literacy:
  // < 28: Dry (Red)
  // 28 - 48: Good (Green)
  // > 48: Wet (Blue)
  let status = {
    label: "GOOD MOISTURE",
    color: "bg-emerald-500 text-white",
    lightBg: "bg-emerald-50 border-emerald-300",
    meterPercent: Math.min(100, Math.max(0, (moisture / 60) * 100)),
    meterColor: "bg-emerald-500",
    icon: CheckCircle2,
    advice: "No water needed",
  };

  if (language === "kn") {
    status.label = "ಉತ್ತಮ ತೇವಾಂಶ";
    status.advice = "ನೀರು ಬೇಕಾಗಿಲ್ಲ";
  } else if (language === "hi") {
    status.label = "सही नमी";
    status.advice = "पानी की जरूरत नहीं";
  }

  if (isOffline) {
    status = {
      label: language === "kn" ? "ಆಫ್‌ಲೈನ್" : language === "hi" ? "ऑफलाइन" : "OFFLINE",
      color: "bg-slate-600 text-white",
      lightBg: "bg-slate-100 border-slate-300",
      meterPercent: 0,
      meterColor: "bg-slate-400",
      icon: WifiOff,
      advice: language === "kn" ? "ಸೆನ್ಸಾರ್ ಪರಿಶೀಲಿಸಿ" : language === "hi" ? "सेंसर जांचें" : "Check sensor hardware",
    };
  } else if (moisture < 28) {
    status = {
      label: language === "kn" ? "ಒಣಗಿದೆ • ನೀರು ಬೇಕು" : language === "hi" ? "सूखा • पानी दें" : "DRY • NEEDS WATER",
      color: "bg-rose-600 text-white animate-pulse",
      lightBg: "bg-rose-50 border-rose-300",
      meterPercent: Math.max(10, (moisture / 60) * 100),
      meterColor: "bg-rose-600",
      icon: AlertCircle,
      advice: language === "kn" ? "ಪಂಪ್ ಆನ್ ಮಾಡಿ" : language === "hi" ? "पंप चलाएं" : "Turn pump on",
    };
  } else if (moisture > 48) {
    status = {
      label: language === "kn" ? "ಹೆಚ್ಚು ತೇವಾಂಶ (ತೇವ)" : language === "hi" ? "अधिक गीला" : "VERY WET",
      color: "bg-sky-600 text-white",
      lightBg: "bg-sky-50 border-sky-300",
      meterPercent: Math.min(100, (moisture / 60) * 100),
      meterColor: "bg-sky-600",
      icon: Droplets,
      advice: language === "kn" ? "ನೀರು ಹಾಯಿಸಬೇಡಿ" : language === "hi" ? "पानी न दें" : "Do not irrigate",
    };
  }

  const handleSpeak = () => {
    if (isSpeaking) {
      stopVoice();
      return;
    }

    let speech = "";
    if (isOffline) {
      speech = language === "kn" ? `ಸೆನ್ಸಾರ್ ${sensor.id} ಆಫ್‌ಲೈನ್ ಆಗಿದೆ.` : language === "hi" ? `सेंसर ${sensor.id} ऑफलाइन है।` : `Sensor ${sensor.id} is offline.`;
    } else {
      speech = language === "kn"
        ? `${sensor.fieldName || "ಹೊಲ"}: ಮಣ್ಣಿನ ತೇವಾಂಶ ಶೇಕಡಾ ${moisture}. ${status.label}.`
        : language === "hi"
        ? `${sensor.fieldName || "खेत"}: मिट्टी की नमी ${moisture} प्रतिशत है। ${status.label}।`
        : `Field ${sensor.fieldName || "Sensor"}: Soil moisture is ${moisture} percent. ${status.label}.`;
    }
    speak(speech);
  };

  const handleDeleteSensor = (e) => {
    e.stopPropagation();
    if (typeof window !== "undefined") {
      const confirmed = window.confirm(
        `Are you sure you want to remove sensor ${sensor.id} (${sensor.name})? Use this for faulty hardware, decommissioned probes, or unowned nodes.`
      );
      if (confirmed) {
        deleteSensor(sensor.id);
      }
    }
  };

  const StatusIcon = status.icon;

  return (
    <div
      className={`p-5 rounded-3xl border-2 transition-all flex flex-col justify-between space-y-4 shadow-sm hover:shadow-md bg-white ${status.lightBg}`}
    >
      {/* Top Header: Sensor ID / Field + Listen Button + Delete Button */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/60 pb-3">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-black text-xs shrink-0">
            {sensor.id}
          </div>
          <div>
            <h4 className="font-black text-slate-900 text-sm truncate max-w-[150px]">
              {sensor.fieldName || "Field Probe"}
            </h4>
            <span className="text-[11px] font-bold text-slate-500">
              {sensor.name}
            </span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleSpeak}
            className="p-2 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-900 transition-colors shadow-xs"
            title="Listen to moisture reading"
          >
            {isSpeaking ? (
              <VolumeX className="w-4 h-4 text-rose-600 animate-pulse" />
            ) : (
              <Volume2 className="w-4 h-4 text-emerald-800" />
            )}
          </button>
          <button
            type="button"
            onClick={handleDeleteSensor}
            className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
            title="Remove faulty or unowned sensor"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Moisture Display (Big Bold Number + Status Badge) */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-black uppercase text-slate-500 block">
            {language === "kn" ? "ಮಣ್ಣಿನ ತೇವಾಂಶ" : language === "hi" ? "मिट्टी की नमी" : "Soil Moisture"}
          </span>
          <div className="text-3xl sm:text-4xl font-black text-slate-900 tabular-nums">
            {isOffline ? "--" : `${moisture}%`}
          </div>
        </div>

        <div className={`px-3 py-1.5 rounded-2xl font-black text-xs border flex items-center gap-1.5 shadow-xs ${status.color}`}>
          <StatusIcon className="w-4 h-4" />
          <span>{status.label}</span>
        </div>
      </div>

      {/* Visual Color Meter (Low, Good, High) */}
      <div className="space-y-1.5">
        <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden flex">
          <div
            className={`h-full transition-all duration-500 rounded-full ${status.meterColor}`}
            style={{ width: `${isOffline ? 0 : status.meterPercent}%` }}
          />
        </div>
        <div className="flex justify-between text-[10px] font-black text-slate-500 px-0.5">
          <span className="text-rose-600 font-bold">{language === "kn" ? "ಒಣ" : language === "hi" ? "सूखा" : "DRY"}</span>
          <span className="text-emerald-700 font-bold">{language === "kn" ? "ಉತ್ತಮ" : language === "hi" ? "सही" : "GOOD"}</span>
          <span className="text-sky-700 font-bold">{language === "kn" ? "ತೇವ" : language === "hi" ? "गीला" : "WET"}</span>
        </div>
      </div>

      {/* Footer Info: Battery & Signal Icons Only */}
      <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between text-xs font-bold text-slate-600">
        <div className="flex items-center gap-1.5">
          <Battery className="w-4 h-4 text-emerald-700" />
          <span>{sensor.batteryLevel || 95}%</span>
        </div>

        <div className="flex items-center gap-1.5">
          {isOffline ? (
            <span className="text-rose-600 flex items-center gap-1">
              <WifiOff className="w-4 h-4" /> Offline
            </span>
          ) : (
            <span className="text-emerald-700 flex items-center gap-1">
              <Wifi className="w-4 h-4" /> Online
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
