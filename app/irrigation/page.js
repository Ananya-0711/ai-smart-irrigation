"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Droplets, Zap, Clock, Calendar } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { ekisaanApi } from "@/services/api";
import IrrigationCard from "@/components/IrrigationCard";
import ManualPumpControl from "@/components/ManualPumpControl";
import RecommendationCard from "@/components/RecommendationCard";

export default function IrrigationPage() {
  const router = useRouter();
  const {
    fields,
    activeField,
    setActiveFieldId,
    irrigationAdvice,
    getIrrigationAdviceForField,
    weather,
    language,
    logout,
  } = useApp();

  const [schedulePlan, setSchedulePlan] = useState(null);
  const [allSchedules, setAllSchedules] = useState([]);
  const [isLoadingSchedule, setIsLoadingSchedule] = useState(false);
  const [scheduleError, setScheduleError] = useState(null);
  const [authExpired, setAuthExpired] = useState(false);
  const [pumpOverride, setPumpOverride] = useState(null);

  useEffect(() => {
    setPumpOverride(null);
  }, [activeField?.id]);

  useEffect(() => {
    let cancelled = false;
    setSchedulePlan(null);
    setAllSchedules([]);
    setScheduleError(null);
    setAuthExpired(false);

    if (!ekisaanApi.getToken()) {
      setAuthExpired(true);
      return;
    }

    if (!activeField?.id) {
      return;
    }

    setIsLoadingSchedule(true);
    ekisaanApi
      .getAllFieldSchedules("xgboost")
      .then((data) => {
        if (cancelled) return;
        const schedules = Array.isArray(data?.schedules) ? data.schedules : [];
        setAllSchedules(schedules);
        const matched = schedules.find((s) => s.field_id === activeField.id) || null;
        setSchedulePlan(matched);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 401) {
          ekisaanApi.clearToken();
          setAuthExpired(true);
        } else {
          setScheduleError(err?.message || "Unable to load watering schedule.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingSchedule(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeField?.id]);

  const authoritativeAdvice =
    schedulePlan && irrigationAdvice?.hasValidReading
      ? {
          ...irrigationAdvice,
          recommendedTime:
            schedulePlan.slots?.[0]?.time_window || irrigationAdvice.recommendedTime,
          suggestedWaterQuantity:
            Number(schedulePlan.total_water_liters || 0) > 0
              ? `${Math.round(Number(schedulePlan.total_water_liters)).toLocaleString()} L (ML Schedule)`
              : "0 L (Not required)",
        }
      : irrigationAdvice;

  const displayedAdvice =
    pumpOverride === "ON"
      ? {
          ...authoritativeAdvice,
          urgency: "ADVISABLE",
          pumpStatus: "ON",
          recommendedTime: "Running Now (Manual ON)",
          suggestedWaterQuantity:
            authoritativeAdvice?.suggestedWaterQuantity === "0 L"
              ? "Active Cycle"
              : authoritativeAdvice?.suggestedWaterQuantity,
        }
      : pumpOverride === "OFF"
      ? {
          ...authoritativeAdvice,
          urgency: "OPTIMAL",
          pumpStatus: "OFF",
          recommendedTime: "Pump Stopped",
        }
      : authoritativeAdvice;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center text-2xl">
            💧
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {language === "kn"
                ? "ನೀರಾವರಿ ಸಲಹೆ"
                : language === "hi"
                ? "सिंचाई की सलाह"
                : "Water & Irrigation"}
            </h1>
            <p className="text-xs text-slate-500 font-medium">
              {language === "kn"
                ? "ನಿಮ್ಮ ಹೊಲಕ್ಕೆ ನೀರು ಬೇಕೇ ಅಥವಾ ಬೇಡವೇ ಎಂಬುದನ್ನು ಪರಿಶೀಲಿಸಿ"
                : language === "hi"
                ? "खेत में पानी कब और कितना देना है"
                : "Smart water recommendations for your crops"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 bg-emerald-50 px-3.5 py-2 rounded-2xl border border-emerald-200">
          <span className="text-lg">🌧️</span>
          <span>
            {language === "kn" ? "ಮಳೆ ಸಾಧ್ಯತೆ" : language === "hi" ? "बारिश" : "Rain Chance"}: {weather.rainProbability}%
          </span>
        </div>
      </div>

      {/* Primary Card: Today's Irrigation Advice */}
      <IrrigationCard advice={displayedAdvice} activeField={activeField} />

      {/* Simple Pump Switch (ON / OFF) */}
      <ManualPumpControl pumpOverride={pumpOverride} onPumpChange={setPumpOverride} />

      {/* Time-Slotted Watering Schedule */}
      <section
        aria-label="Today's Watering Plan"
        className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4"
      >
        <div className="border-b border-slate-100 pb-3">
          <h3 className="font-black text-slate-900 text-base sm:text-lg flex items-center gap-2">
            <Clock className="w-5 h-5 text-emerald-700" />
            <span>
              {language === "kn"
                ? "ಇಂದಿನ ನೀರಾವರಿ ವೇಳಾಪಟ್ಟಿ"
                : language === "hi"
                ? "आज की सिंचाई का समय"
                : "Today's Watering Schedule"}
            </span>
          </h3>
          <p className="text-xs text-slate-500 break-words">
            {language === "kn"
              ? "ನಿಮ್ಮ ಹೊಲಕ್ಕೆ ನೀರು ಬಿಡಲು ಉತ್ತಮ ಸಮಯ"
              : language === "hi"
              ? "आपके खेत में पानी देने का सही समय और मात्रा"
              : "Best time windows and water amount for your field"}
          </p>
        </div>

        {isLoadingSchedule ? (
          <div className="py-6 text-center text-xs font-bold text-slate-400">
            Generating optimal time slots...
          </div>
        ) : authExpired ? (
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3">
            <span className="text-xs font-bold text-amber-950">
              Your authentication session has expired or you are not logged in. Please log in to load live backend schedules.
            </span>
            <button
              type="button"
              onClick={async () => {
                await logout();
                router.push("/login");
              }}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold text-center shrink-0"
            >
              Log in again
            </button>
          </div>
        ) : scheduleError ? (
          <div className="py-4 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-bold text-rose-800">
            {scheduleError}
          </div>
        ) : schedulePlan?.slots?.length > 0 ? (
          <div className="space-y-4">
            {/* Simple 3-Tile Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 min-w-0">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  {language === "kn" ? "ಹೊಲ ಮತ್ತು ಬೆಳೆ" : language === "hi" ? "खेत और फसल" : "Field & Crop"}
                </span>
                <span className="text-xs sm:text-sm font-black text-slate-900 block truncate">
                  {schedulePlan.field_name}
                </span>
                <span className="text-[11px] font-semibold text-slate-600 block truncate">
                  {schedulePlan.crop_type} • {schedulePlan.area} {schedulePlan.area_unit}
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 min-w-0">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  {language === "kn" ? "ನೀರಾವರಿ ವಿಧಾನ" : language === "hi" ? "सिंचाई विधि" : "Watering Method"}
                </span>
                <span className="text-xs sm:text-sm font-black text-slate-900 block break-words">
                  {schedulePlan.irrigation_type}
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 min-w-0">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  {language === "kn" ? "ಒಟ್ಟು ನೀರು ಮತ್ತು ಸಮಯ" : language === "hi" ? "कुल पानी और समय" : "Total Water & Time"}
                </span>
                <span className="text-xs sm:text-sm font-black text-emerald-800 block">
                  {(schedulePlan.total_water_liters || 0).toLocaleString()} L • {schedulePlan.total_duration_minutes || 0} min
                </span>
              </div>
            </div>

            {schedulePlan.action_summary && (
              <div className="p-3 rounded-2xl bg-emerald-50/60 border border-emerald-200 text-xs font-bold text-emerald-950 break-words">
                {schedulePlan.action_summary}
              </div>
            )}

            {/* Time Slots */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {schedulePlan.slots.map((slot) => {
                const isOn = slot.pump_action === "ON";
                const isHold = slot.pump_action === "HOLD";
                return (
                  <div
                    key={slot.slot_id}
                    className={`p-4 rounded-2xl border-2 space-y-2.5 ${
                      isOn
                        ? "bg-emerald-50/70 border-emerald-300"
                        : isHold
                        ? "bg-amber-50/70 border-amber-300"
                        : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-black text-slate-900 break-words">
                        {slot.label}
                      </span>
                      <span
                        className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full shrink-0 ${
                          isOn
                            ? "bg-emerald-600 text-white"
                            : isHold
                            ? "bg-amber-500 text-slate-950"
                            : "bg-slate-600 text-white"
                        }`}
                      >
                        PUMP {slot.pump_action}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-700">
                      <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                        <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                        {slot.date}
                      </span>
                      <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                        <Clock className="w-3.5 h-3.5 text-emerald-700" />
                        {slot.time_window}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                      <div className="p-2 rounded-xl bg-white border border-slate-200">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          {language === "kn" ? "ಸಮಯ" : language === "hi" ? "अवधि" : "Duration"}
                        </span>
                        <span className="font-black text-slate-900">
                          {slot.duration_minutes} min
                        </span>
                      </div>
                      <div className="p-2 rounded-xl bg-white border border-slate-200">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          {language === "kn" ? "ನೀರಿನ ಪ್ರಮಾಣ" : language === "hi" ? "पानी की मात्रा" : "Water Amount"}
                        </span>
                        <span className="font-black text-slate-900">
                          {slot.water_liters.toLocaleString()} L
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-700 leading-snug break-words">
                      {slot.notes}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Staggered Multi-Field Queue Overview (when farmer has multiple fields) */}
            {allSchedules.length > 1 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 block">
                  All Fields Pump Queue ({allSchedules.length} Fields)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {allSchedules.map((sched) => {
                    const firstSlot = sched.slots?.[0];
                    const isCurrent = sched.field_id === activeField?.id;
                    return (
                      <button
                        key={sched.field_id}
                        type="button"
                        onClick={() => setActiveFieldId(sched.field_id)}
                        className={`text-left p-2.5 rounded-xl border text-xs transition-colors ${
                          isCurrent
                            ? "bg-emerald-50 border-emerald-400"
                            : "bg-slate-50 border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 font-black text-slate-900">
                          <span className="truncate">{sched.field_name}</span>
                          <span className="text-[10px] uppercase text-emerald-800 shrink-0">
                            {firstSlot?.pump_action || "OFF"}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-600 block truncate">
                          {firstSlot?.time_window || "No slot"} • {(sched.total_water_liters || 0).toLocaleString()} L
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="py-4 text-xs text-slate-500">
            No irrigation schedule is available for this field yet.
          </div>
        )}
      </section>

      {/* AI Precautions: What Should I Do Today? */}
      <RecommendationCard />

      {/* Field-by-Field Irrigation Summary */}
      <section
        aria-label="All Fields Irrigation Status"
        className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4"
      >
        <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
          <div>
            <h3 className="font-black text-slate-900 text-base sm:text-lg flex items-center gap-2">
              <span>🌾</span>
              <span>
                {language === "kn"
                  ? "ಎಲ್ಲಾ ಹೊಲಗಳ ಸ್ಥಿತಿ"
                  : language === "hi"
                  ? "सभी खेतों की स्थिति"
                  : "All Fields Water Status"}
              </span>
            </h3>
            <p className="text-xs text-slate-500">
              {language === "kn"
                ? "ಯಾವುದಾದರೂ ಹೊಲದ ಮೇಲೆ ಒತ್ತಿ ವಿವರ ವೀಕ್ಷಿಸಿ"
                : language === "hi"
                ? "किसी भी खेत पर क्लिक करके जानकारी देखें"
                : "Tap any field to view its water recommendations"}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {fields.map((field, index) => {
            const fieldAdvice = getIrrigationAdviceForField(field);
            const isSelected = field.id === activeField?.id;
            const isUnavailable = fieldAdvice.urgency === "UNAVAILABLE";
            const isCritical = fieldAdvice.urgency === "CRITICAL";
            const isAttention =
              fieldAdvice.urgency === "ADVISABLE" || fieldAdvice.urgency === "STANDBY";

            const cardColors = isUnavailable
              ? "bg-slate-50 border-slate-300"
              : isCritical
              ? "bg-rose-50/70 border-rose-300"
              : isAttention
              ? "bg-amber-50/60 border-amber-300"
              : "bg-emerald-50/60 border-emerald-300";

            const badgeColors = isUnavailable
              ? "bg-slate-700 text-white"
              : isCritical
              ? "bg-rose-600 text-white"
              : isAttention
              ? "bg-amber-500 text-slate-950"
              : "bg-emerald-600 text-white";

            return (
              <button
                key={field.id}
                type="button"
                onClick={() => setActiveFieldId(field.id)}
                className={`text-left p-5 rounded-2xl border-2 space-y-3 transition-all ${cardColors} ${
                  isSelected ? "ring-2 ring-emerald-500/40 shadow-sm" : "hover:shadow-xs"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl">🌾</span>
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 block">
                        {field.area} {field.areaUnit}
                        {isSelected ? " • Active" : ""}
                      </span>
                      <h4 className="text-base font-black text-slate-900">
                        {field.name}
                      </h4>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-black px-2.5 py-1 rounded-full shrink-0 ${badgeColors}`}
                  >
                    {fieldAdvice.hasValidReading
                      ? `${fieldAdvice.moistureValue}%`
                      : "--"}
                  </span>
                </div>

                <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-2 text-xs font-bold text-slate-900">
                  <span className="flex items-center gap-1.5">
                    {fieldAdvice.pumpStatus === "RUNNING" || fieldAdvice.pumpStatus === "ON" ? "⚡" : "🚫"}
                    <span>
                      {language === "kn"
                        ? `ಪಂಪ್: ${fieldAdvice.pumpStatus}`
                        : language === "hi"
                        ? `पंप: ${fieldAdvice.pumpStatus}`
                        : `Pump: ${fieldAdvice.pumpStatus}`}
                    </span>
                  </span>
                  <span className="text-emerald-700 font-extrabold">
                    {isSelected ? "✓ Selected" : "Tap to Select"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
