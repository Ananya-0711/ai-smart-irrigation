"use client";

import {
  AlertCircle,
  AlertTriangle,
  Info,
  CheckCircle2,
  Clock,
  Radio,
  Layers,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useApp } from "@/context/AppContext";

function formatAlertTime(ts) {
  if (!ts) return "Recently";
  const parsed = new Date(ts);
  if (Number.isNaN(parsed.getTime())) return String(ts);
  return parsed.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AlertCard({ alert }) {
  const { t, markAlertAsRead, speak, stopVoice, isSpeaking } = useApp();
  const alertT = t.alertSection;

  const isCritical = alert.severity === "Critical";
  const isWarning = alert.severity === "Warning";
  const isInfo = alert.severity === "Information";

  const handleSpeakAlert = () => {
    if (isSpeaking) {
      stopVoice();
      return;
    }
    const alertSpeech = `${alert.severity} alert for ${alert.fieldName}. ${alert.title}. ${alert.explanation}. Recommended action: ${alert.recommendedAction}`;
    speak(alertSpeech);
  };

  const getSeverityBadge = () => {
    if (isCritical) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-100 text-rose-800 border border-rose-300">
          <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
          <span>{alertT.critical}</span>
        </span>
      );
    }
    if (isWarning) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-amber-100 text-amber-900 border border-amber-300">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
          <span>{alertT.warning}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-sky-100 text-sky-800 border border-sky-300">
        <Info className="w-3.5 h-3.5 text-sky-600" />
        <span>{alertT.info}</span>
      </span>
    );
  };

  return (
    <div
      className={`p-5 rounded-3xl border-2 transition-all duration-200 bg-white shadow-xs space-y-3.5 ${
        alert.isRead ? "opacity-75 bg-slate-50/70 border-slate-200" : ""
      } ${
        !alert.isRead && isCritical
          ? "border-rose-300 ring-2 ring-rose-100"
          : !alert.isRead && isWarning
          ? "border-amber-300 hover:border-amber-400"
          : "border-slate-200 hover:border-emerald-300"
      }`}
    >
      {/* Top Meta Line: Severity, Field, Sensor, Timestamp */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          {getSeverityBadge()}

          <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700">
            <Layers className="w-3.5 h-3.5 text-emerald-600" />
            <span>{alert.fieldName}</span>
          </span>

          {alert.sensorId && alert.sensorId !== "AI_ADVISOR" && (
            <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
              <Radio className="w-3 h-3 text-slate-500" />
              <span>{alert.sensorId}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400 font-medium">
          <Clock className="w-3.5 h-3.5" />
          <span>{formatAlertTime(alert.timestamp)}</span>
        </div>
      </div>

      {/* Alert Title & Explanation */}
      <div className="space-y-1">
        <div className="flex items-start justify-between gap-3">
          <h4 className="font-black text-slate-900 text-base sm:text-lg leading-snug">
            {alert.title}
          </h4>

          {/* Audio Speaker Button */}
          <button
            type="button"
            onClick={handleSpeakAlert}
            className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-slate-100 transition-colors shrink-0"
            title="Hear alert spoken"
          >
            <Volume2 className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium">
          {alert.explanation}
        </p>
      </div>

      {/* Recommended Action Box (only when non-empty) */}
      {alert.recommendedAction && String(alert.recommendedAction).trim() && (
        <div
          className={`p-3.5 rounded-2xl text-xs sm:text-sm font-semibold space-y-0.5 ${
            isCritical
              ? "bg-rose-50 border border-rose-200 text-rose-950"
              : isWarning
              ? "bg-amber-50 border border-amber-200 text-amber-950"
              : "bg-emerald-50 border border-emerald-200 text-emerald-950"
          }`}
        >
          <span className="text-[10px] uppercase font-black tracking-wider block opacity-75">
            {alertT.recommendedAction}
          </span>
          <p className="font-bold">{alert.recommendedAction}</p>
        </div>
      )}

      {/* Footer: Mark as Read Status */}
      <div className="flex items-center justify-between pt-1">
        {alert.isRead ? (
          <span className="inline-flex items-center gap-1 text-xs text-slate-400 font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{alertT.read}</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => markAlertAsRead(alert.id)}
            className="text-xs font-bold text-emerald-700 hover:text-emerald-900 p-1.5 rounded-lg hover:bg-emerald-50 transition-colors inline-flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{alertT.markRead}</span>
          </button>
        )}
      </div>
    </div>
  );
}

