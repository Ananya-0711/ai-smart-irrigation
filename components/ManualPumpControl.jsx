"use client";

import { useEffect, useState } from "react";
import { Power, AlertTriangle, CheckCircle2 } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { ekisaanApi } from "@/services/api";

export default function ManualPumpControl({ pumpOverride, onPumpChange }) {
  const { activeField, activeFieldSummary, language } = useApp();
  const [maxDuration, setMaxDuration] = useState(30);
  const [confirmOn, setConfirmOn] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [lastUpdated, setLastUpdated] = useState("");

  useEffect(() => {
    setConfirmOn(false);
    setStatusMessage("");
  }, [activeField?.id]);

  if (!activeField?.id) return null;

  const isPumpOn = pumpOverride === "ON";
  const sensorOffline = !activeFieldSummary?.hasValidReading;

  const handleCommand = async (action) => {
    setConfirmOn(false);
    setIsSending(true);
    if (onPumpChange) onPumpChange(action);
    setLastUpdated(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));

    if (action === "ON") {
      setStatusMessage(
        language === "kn"
          ? `ಪಂಪ್ ಆನ್ ಮಾಡಲಾಗಿದೆ (${maxDuration} ನಿಮಿಷಗಳು).`
          : language === "hi"
          ? `पंप चालू किया गया (${maxDuration} मिनट के लिए)।`
          : `Pump turned ON for ${maxDuration} minutes.`
      );
    } else {
      setStatusMessage(
        language === "kn"
          ? "ಪಂಪ್ ಆಫ್ ಮಾಡಲಾಗಿದೆ."
          : language === "hi"
          ? "पंप बंद किया गया।"
          : "Pump turned OFF."
      );
    }

    try {
      if (ekisaanApi.getToken()) {
        await ekisaanApi.sendPumpCommand(activeField.id, {
          action,
          maxDurationMinutes: maxDuration,
          inspectedField: true,
        });
      }
    } catch (err) {
      if (err?.status === 400 && err?.message) {
        setStatusMessage(err.message);
        if (action === "ON" && onPumpChange) onPumpChange("OFF");
      }
    } finally {
      setIsSending(false);
    }
  };

  return (
    <section
      aria-label="Pump Switch"
      className="bg-white rounded-3xl p-5 sm:p-6 border-2 border-slate-200 shadow-sm space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
            <Power className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-black text-slate-900">
              {language === "kn"
                ? "ಪಂಪ್ ಸ್ವಿಚ್ (ಆನ್ / ಆಫ್)"
                : language === "hi"
                ? "पंप स्विच (चालू / बंद)"
                : "Pump Switch (ON / OFF)"}
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              {activeField.name}
            </p>
          </div>
        </div>

        <span
          className={`text-xs font-black px-3 py-1 rounded-full border ${
            isPumpOn
              ? "bg-emerald-600 text-white border-emerald-700"
              : "bg-slate-100 text-slate-800 border-slate-300"
          }`}
        >
          {isPumpOn
            ? language === "kn"
              ? "ಪಂಪ್ ಆನ್"
              : language === "hi"
              ? "पंप चालू"
              : "PUMP ON"
            : language === "kn"
            ? "ಪಂಪ್ ಆಫ್"
            : language === "hi"
            ? "पंप बंद"
            : "PUMP OFF"}
        </span>
      </div>

      {sensorOffline && (
        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 text-xs font-bold text-amber-950 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            {language === "kn"
              ? "ಮಣ್ಣಿನ ಸೆನ್ಸಾರ್ ಆಫ್‌ಲೈನ್ ಆಗಿದೆ. ಪಂಪ್ ಆನ್ ಮಾಡುವ ಮೊದಲು ಹೊಲವನ್ನು ಪರಿಶೀಲಿಸಿ."
              : language === "hi"
              ? "सेंसर बंद है। पंप चालू करने से पहले खेत में नमी देख लें।"
              : "Soil sensor is offline. Please check your field once before turning the pump ON."}
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-xs font-bold text-slate-700 flex items-center gap-2">
          <span>
            {language === "kn"
              ? "ಸಮಯ:"
              : language === "hi"
              ? "समय:"
              : "Run Time:"}
          </span>
          <select
            value={maxDuration}
            onChange={(e) => setMaxDuration(Number(e.target.value))}
            className="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900"
          >
            {[15, 30, 45, 60, 90, 120].map((m) => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <button
            type="button"
            disabled={isSending}
            onClick={() => setConfirmOn(true)}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-colors ${
              isPumpOn
                ? "bg-emerald-700 text-white ring-2 ring-emerald-300"
                : "bg-emerald-600 hover:bg-emerald-700 text-white"
            }`}
          >
            {language === "kn"
              ? "ಪಂಪ್ ಆನ್ ಮಾಡಿ"
              : language === "hi"
              ? "पंप चालू करें"
              : "Turn Pump ON"}
          </button>
          <button
            type="button"
            disabled={isSending}
            onClick={() => handleCommand("OFF")}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-colors ${
              !isPumpOn
                ? "bg-slate-800 text-white"
                : "bg-rose-600 hover:bg-rose-700 text-white"
            }`}
          >
            {language === "kn"
              ? "ಪಂಪ್ ಆಫ್ ಮಾಡಿ"
              : language === "hi"
              ? "पंप बंद करें"
              : "Turn Pump OFF"}
          </button>
        </div>
      </div>

      {confirmOn && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border-2 border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs font-bold text-amber-950">
            {language === "kn"
              ? `${maxDuration} ನಿಮಿಷಗಳವರೆಗೆ ಪಂಪ್ ಆನ್ ಮಾಡಲು ಖಚಿತವೇ?`
              : language === "hi"
              ? `क्या आप ${maxDuration} मिनट के लिए पंप चालू करना चाहते हैं?`
              : `Turn the pump ON for ${maxDuration} minutes?`}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleCommand("ON")}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black"
            >
              {language === "kn" ? "ಹೌದು, ಆನ್ ಮಾಡಿ" : language === "hi" ? "हाँ, चालू करें" : "Yes, Turn ON"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmOn(false)}
              className="px-3.5 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold"
            >
              {language === "kn" ? "ರದ್ದು" : language === "hi" ? "रद्द करें" : "Cancel"}
            </button>
          </div>
        </div>
      )}

      {statusMessage && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{statusMessage}</span>
          </span>
          {lastUpdated && (
            <span className="text-[11px] text-slate-500 shrink-0">{lastUpdated}</span>
          )}
        </div>
      )}
    </section>
  );
}
