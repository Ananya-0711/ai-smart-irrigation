"use client";

import { Droplets, Zap } from "lucide-react";
import { useApp } from "@/context/AppContext";
import IrrigationCard from "@/components/IrrigationCard";
import RecommendationCard from "@/components/RecommendationCard";

export default function IrrigationPage() {
  const {
    fields,
    activeField,
    setActiveFieldId,
    irrigationAdvice,
    getIrrigationAdviceForField,
    weather,
    language,
  } = useApp();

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
      <IrrigationCard advice={irrigationAdvice} activeField={activeField} />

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
