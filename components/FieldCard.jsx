"use client";

import {
  Layers,
  Sprout,
  Calendar,
  Clock,
  Radio,
  MapPin,
  CheckCircle2,
  Volume2,
  VolumeX,
  Compass,
  ArrowRight,
  Trash2,
} from "lucide-react";
import { useApp } from "@/context/AppContext";

export default function FieldCard({ field }) {
  const {
    activeFieldId,
    setActiveFieldId,
    deleteField,
    sensors,
    language,
    speak,
    stopVoice,
    isSpeaking,
    t,
  } = useApp();

  const isSelected = activeFieldId === field.id;

  // Linked sensors lookup
  const fieldSensors = sensors.filter(
    (s) => field.sensors?.includes(s.id) || s.fieldId === field.id
  );

  const handleSpeakField = () => {
    if (isSpeaking) {
      stopVoice();
      return;
    }

    let speech = "";
    if (language === "kn") {
      speech = `ಹೊಲದ ವಿವರ: ${field.name}. ಬೆಳೆ: ${field.cropType}. ವಿಸ್ತೀರ್ಣ: ${field.area} ${field.areaUnit}. ಮಣ್ಣಿನ ವಿಧ: ${field.soilType}. ಬಿತ್ತನೆ ದಿನಾಂಕ: ${field.sowingDate}. ಬೆಳವಣಿಗೆಯ ಹಂತ: ${field.growthStage || "ಹೂವಾಡುವ ಹಂತ"}.`;
    } else if (language === "hi") {
      speech = `खेत विवरण: ${field.name}. फसल: ${field.cropType}. क्षेत्रफल: ${field.area} ${field.areaUnit}. मिट्टी का प्रकार: ${field.soilType}. बुवाई तिथि: ${field.sowingDate}. विकास चरण: ${field.growthStage || "फूल आने की अवस्था"}.`;
    } else {
      speech = `Field details for ${field.name}. Crop: ${field.cropType}. Total area: ${field.area} ${field.areaUnit}. Soil type: ${field.soilType}. Sowing date: ${field.sowingDate}. Growth stage: ${field.growthStage || "Flowering stage"}.`;
    }

    speak(speech);
  };

  const handleDeleteField = (e) => {
    e.stopPropagation();
    if (typeof window !== "undefined") {
      const confirmed = window.confirm(
        `Are you sure you want to remove field "${field.name}"? Registered sensors will be unassigned.`
      );
      if (confirmed) {
        deleteField(field.id);
      }
    }
  };

  return (
    <div
      className={`rounded-3xl p-5 sm:p-6 transition-all duration-200 border-2 bg-white flex flex-col justify-between shadow-xs ${
        isSelected
          ? "border-emerald-500 ring-4 ring-emerald-100 shadow-md"
          : "border-slate-200 hover:border-slate-300"
      }`}
    >
      <div>
        {/* Top Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-sm shrink-0 shadow-xs ${
                isSelected
                  ? "bg-emerald-600 text-white"
                  : "bg-emerald-100 text-emerald-800"
              }`}
            >
              <Sprout className="w-6 h-6 stroke-[2.3]" />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black text-slate-900 leading-snug">
                  {field.name}
                </h3>
                {isSelected && (
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                    Active Field
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 font-medium">
                {field.cropType} {field.variety ? `(${field.variety})` : ""}
              </p>
            </div>
          </div>

          {/* Action Buttons: Voice Speaker & Delete */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleSpeakField}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-emerald-800 transition-colors flex items-center gap-1 text-xs font-bold"
              title="Hear field details spoken"
            >
              <Volume2 className="w-4 h-4 text-emerald-700" />
              <span className="hidden sm:inline">Listen</span>
            </button>
            <button
              type="button"
              onClick={handleDeleteField}
              className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
              title="Remove field"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Key Metrics Grid */}
        <div className="grid grid-cols-2 gap-2.5 mt-4 text-xs">
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
            <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">
              Field Area
            </span>
            <span className="text-sm font-black text-slate-800 mt-0.5 block">
              {field.area} {field.areaUnit}
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
            <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">
              Soil Type
            </span>
            <span className="text-xs font-bold text-slate-800 mt-0.5 block truncate">
              {field.soilType}
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
            <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">
              Sowing Date
            </span>
            <span className="text-xs font-bold text-slate-800 mt-0.5 block">
              {field.sowingDate}
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
            <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">
              Growth Stage
            </span>
            <span className="text-xs font-bold text-emerald-700 mt-0.5 block truncate">
              {field.growthStage || "Active Growth"}
            </span>
          </div>
        </div>

        {/* Expected Harvest Date */}
        {field.expectedHarvestDate && (
          <div className="mt-3 p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs flex items-center justify-between text-emerald-950 font-medium">
            <span className="text-slate-500 font-semibold">Expected Harvest:</span>
            <span className="font-bold text-emerald-800">{field.expectedHarvestDate}</span>
          </div>
        )}

        {/* Linked Sensors List */}
        <div className="mt-3 space-y-1.5">
          <span className="text-[10px] font-black uppercase text-slate-400 block tracking-wider">
            Linked Sensors ({fieldSensors.length})
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {fieldSensors.length > 0 ? (
              fieldSensors.map((s) => (
                <span
                  key={s.id}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-mono font-bold border ${
                    s.status === "Online"
                      ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                      : s.status === "Stale Data"
                      ? "bg-amber-50 text-amber-900 border-amber-300"
                      : s.status === "Abnormal"
                      ? "bg-purple-50 text-purple-900 border-purple-300"
                      : "bg-rose-50 text-rose-800 border-rose-300"
                  }`}
                >
                  <Radio className="w-3 h-3" />
                  <span>
                    {s.id}:{" "}
                    {s.status === "Online" && s.soilMoisture !== null && s.soilMoisture !== undefined
                      ? `${s.soilMoisture}%`
                      : s.status}
                  </span>
                </span>
              ))
            ) : (
              <span className="text-xs text-slate-400 italic">No sensors registered yet</span>
            )}
          </div>
        </div>
      </div>

      {/* Action Footer: Select Active Field */}
      <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setActiveFieldId(field.id)}
          className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 min-h-[42px] ${
            isSelected
              ? "bg-emerald-100 text-emerald-900 border border-emerald-300 cursor-default"
              : "bg-slate-900 hover:bg-emerald-700 text-white shadow-xs active:scale-95"
          }`}
        >
          {isSelected ? (
            <>
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>Active Field on Dashboard</span>
            </>
          ) : (
            <>
              <span>Switch Dashboard to This Field</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
