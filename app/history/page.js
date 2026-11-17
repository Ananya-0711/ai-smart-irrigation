"use client";

import { useState } from "react";
import {
  LineChart,
  Calendar,
  Droplets,
  TrendingDown,
  Zap,
  Clock,
  Sparkles,
  Volume2,
  VolumeX,
  Layers,
  CheckCircle2,
  Download,
  Database,
  FileSpreadsheet,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import MoistureChart from "@/components/charts/MoistureChart";
import WaterUsageChart from "@/components/charts/WaterUsageChart";
import TemperatureTrendChart from "@/components/charts/TemperatureTrendChart";

export default function HistoryPage() {
  const { history, t, language, speak, stopVoice, isSpeaking, farmer } =
    useApp();

  const [activeTab, setActiveTab] = useState("MOISTURE"); // MOISTURE, WATER, TEMP
  const [timeRange, setTimeRange] = useState("7D"); // 7D, 30D, SEASON

  const handleVoiceHistory = () => {
    if (isSpeaking) {
      stopVoice();
      return;
    }

    let speech = "";
    if (language === "kn") {
      speech = `ಕಳೆದ 30 ದಿನಗಳಲ್ಲಿ ನಿಮ್ಮ ಕೃಷಿ ಇತಿಹಾಸ: ಒಟ್ಟು 40,500 ಲೀಟರ್ ನೀರು ಉಳಿತಾಯವಾಗಿದೆ. ಅನಗತ್ಯ ಮೋಟಾರ್ ಪಂಪಿಂಗ್ ತಪ್ಪಿಸಿ 52 ಯುನಿಟ್ ವಿದ್ಯುತ್ ಉಳಿಸಲಾಗಿದೆ. ನಿಮ್ಮ ಹತ್ತಿ ಹೊಲದ ಮಣ್ಣಿನ ತೇವಾಂಶ ಸರಾಸರಿ ಶೇಕಡಾ 38 ರಷ್ಟಿದೆ.`;
    } else if (language === "hi") {
      speech = `पिछले 30 दिनों में आपके खेत का इतिहास: कुल 40,500 लीटर पानी बचाया गया है और 52 यूनिट बिजली बची है। कपास के खेत की औसत नमी 38 प्रतिशत रही है।`;
    } else {
      speech = `Farm history summary for ${farmer.name || "Kisan"}. In the last 30 days, 40,500 liters of groundwater and 52 kilowatt-hours of pumping electricity were saved. Average root zone moisture is healthy at 38 percent.`;
    }

    speak(speech);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
              <LineChart className="w-5 h-5 text-emerald-700" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Farm History & Analytics
              </h1>
              <p className="text-xs text-slate-500">
                Track soil moisture trends, water conservation milestones, and past irrigation events.
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons: ML Dataset Export + Audio Summary */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <a
            href="http://localhost:8000/api/ml/dataset/export"
            download="ekisaan_irrigation_dataset.csv"
            className="px-3.5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm flex items-center gap-2 transition-all bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 active:scale-95 shadow-2xs"
            title="Download structured training dataset for ML models (CSV)"
          >
            <Download className="w-4 h-4 text-emerald-700" />
            <span>Export ML Dataset (CSV)</span>
          </a>

          <button
            type="button"
            onClick={handleVoiceHistory}
            className={`px-4 py-2.5 rounded-2xl font-bold text-xs sm:text-sm flex items-center gap-2 transition-all shadow-xs active:scale-95 shrink-0 ${
              isSpeaking
                ? "bg-rose-600 text-white animate-pulse"
                : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-700/20"
            }`}
            title="Listen to farm history audio summary"
          >
            {isSpeaking ? (
              <>
                <VolumeX className="w-4 h-4" />
                <span>{t.voiceStop}</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4" />
                <span>Listen to History Summary</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
          <div className="flex items-center gap-2 text-emerald-700 text-xs font-bold uppercase tracking-wider">
            <Droplets className="w-4 h-4" />
            <span>Water Saved</span>
          </div>
          <span className="text-2xl font-black text-emerald-700 mt-1 block">
            40,500 L
          </span>
          <span className="text-[11px] text-slate-500 font-medium mt-0.5 block">
            Last 30 days vs traditional
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
          <div className="flex items-center gap-2 text-amber-600 text-xs font-bold uppercase tracking-wider">
            <Zap className="w-4 h-4" />
            <span>Electricity Saved</span>
          </div>
          <span className="text-2xl font-black text-slate-900 mt-1 block">
            52 kWh
          </span>
          <span className="text-[11px] text-slate-500 font-medium mt-0.5 block">
            ~₹340 pumping bill saved
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
          <div className="flex items-center gap-2 text-sky-600 text-xs font-bold uppercase tracking-wider">
            <Clock className="w-4 h-4" />
            <span>Avg Soil Moisture</span>
          </div>
          <span className="text-2xl font-black text-slate-900 mt-1 block">
            36.8%
          </span>
          <span className="text-[11px] text-emerald-600 font-medium mt-0.5 block">
            Consistently in target band
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
          <div className="flex items-center gap-2 text-indigo-600 text-xs font-bold uppercase tracking-wider">
            <CheckCircle2 className="w-4 h-4" />
            <span>Irrigation Cycles</span>
          </div>
          <span className="text-2xl font-black text-slate-900 mt-1 block">
            6 Cycles
          </span>
          <span className="text-[11px] text-slate-500 font-medium mt-0.5 block">
            4 unnecessary cycles avoided
          </span>
        </div>
      </div>

      {/* Chart Selector Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: "MOISTURE", label: "Soil Moisture Trends" },
          { id: "WATER", label: "Water Savings (Liters)" },
          { id: "TEMP", label: "Temperature & Humidity" },
          { id: "DATASET", label: "ML Training Dataset" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all shrink-0 ${
              activeTab === tab.id
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Render Selected Chart or Dataset */}
      <div className="space-y-6">
        {activeTab === "MOISTURE" && (
          <MoistureChart data={history.moistureTrend} />
        )}
        {activeTab === "WATER" && (
          <WaterUsageChart data={history.waterUsage} />
        )}
        {activeTab === "TEMP" && (
          <TemperatureTrendChart data={history.temperatureTrend} />
        )}
        {activeTab === "DATASET" && (
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <Database className="w-5 h-5 text-emerald-600" />
                  <h3 className="font-black text-slate-900 text-base sm:text-lg">
                    Preprocessed ML Irrigation Dataset
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Normalized multi-feature dataset joining sensor telemetry, soil physics, and live weather for predictive water management.
                </p>
              </div>
              <a
                href="http://localhost:8000/api/ml/dataset/export"
                download="ekisaan_irrigation_dataset.csv"
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 shadow-xs shrink-0 active:scale-95 transition-all"
              >
                <Download className="w-4 h-4" />
                <span>Download Full CSV</span>
              </a>
            </div>

            {/* Feature Table Preview */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold bg-slate-50">
                    <th className="py-2.5 px-3">Field / Crop</th>
                    <th className="py-2.5 px-3">Growth Stage</th>
                    <th className="py-2.5 px-3">Soil Moisture</th>
                    <th className="py-2.5 px-3">Soil Temp</th>
                    <th className="py-2.5 px-3">Rain Prob</th>
                    <th className="py-2.5 px-3">Moisture Deficit</th>
                    <th className="py-2.5 px-3">Target: Irrigation</th>
                    <th className="py-2.5 px-3 text-right">Target: Urgency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {[
                    { field: "North Block (Bt Cotton)", stage: "Flowering & Boll", moisture: "39.0%", temp: "25.0°C", rain: "35%", deficit: "1.0%", target: "0 (No)", urgency: "0 (None)" },
                    { field: "South Block (Groundnut)", stage: "Pod Development", moisture: "32.0%", temp: "26.5°C", rain: "35%", deficit: "8.0%", target: "0 (No)", urgency: "0 (None)" },
                    { field: "Sugarcane Block", stage: "Vegetative", moisture: "19.5%", temp: "28.0°C", rain: "10%", deficit: "20.5%", target: "1 (Yes)", urgency: "3 (Critical)" },
                    { field: "North Block (Bt Cotton)", stage: "Flowering & Boll", moisture: "27.2%", temp: "27.5°C", rain: "15%", deficit: "12.8%", target: "1 (Yes)", urgency: "2 (Advisable)" },
                    { field: "South Block (Groundnut)", stage: "Pod Development", moisture: "38.5%", temp: "25.2°C", rain: "40%", deficit: "1.5%", target: "0 (No)", urgency: "0 (None)" },
                  ].map((row, i) => (
                    <tr key={i} className="hover:bg-slate-50 transition-colors">
                      <td className="py-2.5 px-3 font-sans font-semibold text-slate-800">{row.field}</td>
                      <td className="py-2.5 px-3 font-sans text-slate-600">{row.stage}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-800">{row.moisture}</td>
                      <td className="py-2.5 px-3 text-slate-600">{row.temp}</td>
                      <td className="py-2.5 px-3 text-slate-600">{row.rain}</td>
                      <td className="py-2.5 px-3 text-amber-700">{row.deficit}</td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          row.target.includes("Yes") ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"
                        }`}>
                          {row.target}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          row.urgency.includes("Critical") ? "bg-rose-100 text-rose-800" :
                          row.urgency.includes("Advisable") ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"
                        }`}>
                          {row.urgency}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pt-2 flex items-center justify-between text-xs text-slate-500">
              <span>Includes 126+ historical time-series observations across multiple growth stages.</span>
              <span className="font-mono text-emerald-700 font-semibold">Saved at: data/ekisaan_irrigation_dataset.csv</span>
            </div>
          </div>
        )}
      </div>

      {/* Recent Irrigation Event Log Table */}
      <section
        aria-label="Recent Irrigation Events"
        className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-black text-slate-900 text-base sm:text-lg">
              Recent Irrigation Log
            </h3>
            <p className="text-xs text-slate-500">
              Verified records of motorized water applications
            </p>
          </div>
          <span className="text-xs text-slate-400 font-mono">
            {history.recentIrrigations.length} Events Logged
          </span>
        </div>

        {/* Responsive Table / Cards */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-400 uppercase text-[10px] font-bold">
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Field</th>
                <th className="py-3 px-3">Method</th>
                <th className="py-3 px-3">Duration</th>
                <th className="py-3 px-3">Volume</th>
                <th className="py-3 px-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.recentIrrigations.map((item, idx) => (
                <tr key={idx} className="hover:bg-slate-50 transition-colors">
                  <td className="py-3 px-3 font-semibold text-slate-900 whitespace-nowrap">
                    {item.date}
                  </td>
                  <td className="py-3 px-3 font-medium text-slate-700">
                    {item.field}
                  </td>
                  <td className="py-3 px-3 text-slate-600">
                    {item.method}
                  </td>
                  <td className="py-3 px-3 text-slate-600">
                    {item.duration}
                  </td>
                  <td className="py-3 px-3 font-bold text-emerald-700">
                    {item.volume}
                  </td>
                  <td className="py-3 px-3 text-right">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{item.status}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

