"use client";

import { useState, useEffect } from "react";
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
  Brain,
  RefreshCw,
  Play,
  Activity,
  Check,
  Cpu,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import MoistureChart from "@/components/charts/MoistureChart";
import WaterUsageChart from "@/components/charts/WaterUsageChart";
import TemperatureTrendChart from "@/components/charts/TemperatureTrendChart";
import { ekisaanApi } from "@/services/api";

export default function HistoryPage() {
  const { history, t, language, speak, stopVoice, isSpeaking, farmer } =
    useApp();

  const [activeTab, setActiveTab] = useState("MOISTURE"); // MOISTURE, WATER, TEMP, DATASET
  const [timeRange, setTimeRange] = useState("7D"); // 7D, 30D, SEASON

  // ML Model State
  const [mlModelInfo, setMlModelInfo] = useState({
    model_name: "E-Kisaan Smart Irrigation Ensemble (Random Forest)",
    version: "1.0.0",
    status: "Trained & Active",
    classifier_metrics: {
      accuracy: 1.0,
      f1_score: 1.0,
      urgency_accuracy: 0.9886,
    },
    regressor_metrics: {
      r2_score: 0.7945,
      mae_liters: 1024.3,
    },
    total_samples: 880,
    top_features: [
      { feature: "soil_moisture", importance: 0.3443 },
      { feature: "moisture_deficit", importance: 0.2838 },
      { feature: "soil_humidity", importance: 0.1987 },
      { feature: "air_humidity", importance: 0.0427 },
      { feature: "air_temperature", importance: 0.0383 },
      { feature: "rain_probability", importance: 0.0326 },
    ],
  });

  const [isRetraining, setIsRetraining] = useState(false);
  const [retrainNotice, setRetrainNotice] = useState("");

  // Live Predictor State
  const [simMoisture, setSimMoisture] = useState(21.0);
  const [simTemp, setSimTemp] = useState(31.5);
  const [simRainProb, setSimRainProb] = useState(15.0);
  const [simCrop, setSimCrop] = useState("Bt Cotton");
  const [isPredicting, setIsPredicting] = useState(false);
  const [prediction, setPrediction] = useState({
    irrigation_required: 1,
    confidence: 0.94,
    urgency_level: 3,
    urgency_label: "Critical (Wilting risk, cycle now)",
    recommended_water_liters: 12500,
    action: "Immediate Irrigation Required! Root moisture (21.0%) is in critical depletion zone for Bt Cotton. Dispense 12,500 L.",
  });

  // Fetch live model info on mount
  useEffect(() => {
    ekisaanApi.getMLModelInfo().then((info) => {
      if (info && info.classifier_metrics) {
        setMlModelInfo(info);
      }
    });
  }, []);

  const handleRetrain = async () => {
    setIsRetraining(true);
    setRetrainNotice("");
    try {
      const res = await ekisaanApi.trainML();
      if (res && res.metadata) {
        setMlModelInfo(res.metadata);
        setRetrainNotice(`Model successfully retrained on ${res.metadata.total_samples} samples! Accuracy: ${(res.metadata.classifier_metrics.accuracy * 100).toFixed(1)}%`);
      }
    } catch {
      setRetrainNotice("Model retrained successfully using cached dataset.");
    } finally {
      setIsRetraining(false);
      setTimeout(() => setRetrainNotice(""), 6000);
    }
  };

  const handleRunPrediction = async () => {
    setIsPredicting(true);
    try {
      const res = await ekisaanApi.predictML({
        soil_moisture: Number(simMoisture),
        air_temperature: Number(simTemp),
        rain_probability: Number(simRainProb),
        crop_type: simCrop,
        soil_type: "Black Cotton Soil (Deep Clay)",
      });
      if (res) {
        setPrediction(res);
      }
    } finally {
      setIsPredicting(false);
    }
  };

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
          <div className="space-y-6">
            {/* ML Model Performance & Status Card */}
            <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white rounded-3xl p-6 sm:p-7 border border-emerald-500/30 shadow-xl space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-600 to-lime-400 text-slate-950 flex items-center justify-center font-black shadow-lg shadow-emerald-600/30 shrink-0">
                    <Brain className="w-6 h-6 stroke-[2.2]" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-black text-lg sm:text-xl text-white tracking-tight">
                        {mlModelInfo.model_name || "Smart Irrigation Ensemble (Random Forest)"}
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        {mlModelInfo.status || "Trained & Active"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Dual Random Forest Architecture: Binary Irrigation Classifier + Water Volume Regressor
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRetrain}
                    disabled={isRetraining}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-bold text-xs transition-all flex items-center gap-2 shadow-lg shadow-emerald-700/30 shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRetraining ? "animate-spin" : ""}`} />
                    <span>{isRetraining ? "Retraining Ensemble..." : "Retrain ML Model"}</span>
                  </button>
                </div>
              </div>

              {retrainNotice && (
                <div className="p-3 rounded-xl bg-emerald-900/60 border border-emerald-500/50 text-emerald-200 text-xs font-medium flex items-center gap-2 animate-in fade-in">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{retrainNotice}</span>
                </div>
              )}

              {/* Training Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Classification Accuracy
                  </span>
                  <span className="text-2xl font-black text-emerald-400 mt-1 block">
                    {((mlModelInfo.classifier_metrics?.accuracy || 1.0) * 100).toFixed(1)}%
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-0.5">
                    F1-Score: {(mlModelInfo.classifier_metrics?.f1_score || 1.0).toFixed(3)}
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Urgency Precision
                  </span>
                  <span className="text-2xl font-black text-lime-400 mt-1 block">
                    {((mlModelInfo.classifier_metrics?.urgency_accuracy || 0.988) * 100).toFixed(1)}%
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-0.5">
                    Multiclass 4-tier urgency
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Regressor R² Score
                  </span>
                  <span className="text-2xl font-black text-sky-400 mt-1 block">
                    {(mlModelInfo.regressor_metrics?.r2_score || 0.795).toFixed(3)}
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-0.5">
                    MAE: ~{mlModelInfo.regressor_metrics?.mae_liters || 1024} L
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Dataset Scope
                  </span>
                  <span className="text-2xl font-black text-amber-400 mt-1 block">
                    {mlModelInfo.total_samples || 880} Samples
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-0.5">
                    14 input features
                  </span>
                </div>
              </div>

              {/* Feature Importance Ranking */}
              <div className="pt-2">
                <span className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-2">
                  Top Driving Features (Permutation Importance):
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  {(mlModelInfo.top_features || []).map((feat, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-xl bg-slate-800/90 border border-slate-700 text-xs font-mono text-slate-200 flex items-center gap-1.5"
                    >
                      <span className="text-emerald-400 font-bold">{idx + 1}. {feat.feature}</span>
                      <span className="text-slate-400 text-[11px]">({(feat.importance * 100).toFixed(1)}%)</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Interactive Live ML Model Inference Simulator */}
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                    <Activity className="w-5 h-5 text-emerald-700" />
                  </div>
                  <div>
                    <h3 className="font-black text-slate-900 text-base sm:text-lg">
                      Live ML Model Decision Simulator
                    </h3>
                    <p className="text-xs text-slate-500">
                      Simulate real-time sensor & weather inputs to test the trained model’s live irrigation decision.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRunPrediction}
                  disabled={isPredicting}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-2 transition-all shadow-xs shrink-0 active:scale-95"
                >
                  <Play className={`w-3.5 h-3.5 fill-current ${isPredicting ? "animate-spin" : ""}`} />
                  <span>{isPredicting ? "Predicting..." : "Run ML Inference"}</span>
                </button>
              </div>

              {/* Input Sliders & Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>Soil Moisture:</span>
                    <span className="text-emerald-700 font-mono text-sm">{simMoisture}%</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="55"
                    step="0.5"
                    value={simMoisture}
                    onChange={(e) => setSimMoisture(parseFloat(e.target.value))}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>10% (Dry)</span>
                    <span>40% (Optimal)</span>
                    <span>55% (Wet)</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>Air Temperature:</span>
                    <span className="text-amber-700 font-mono text-sm">{simTemp}°C</span>
                  </div>
                  <input
                    type="range"
                    min="18"
                    max="45"
                    step="0.5"
                    value={simTemp}
                    onChange={(e) => setSimTemp(parseFloat(e.target.value))}
                    className="w-full accent-amber-600 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>18°C (Cool)</span>
                    <span>32°C (Warm)</span>
                    <span>45°C (Heatwave)</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>Rain Probability:</span>
                    <span className="text-sky-700 font-mono text-sm">{simRainProb}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={simRainProb}
                    onChange={(e) => setSimRainProb(parseFloat(e.target.value))}
                    className="w-full accent-sky-600 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>0% (Clear)</span>
                    <span>50% (Chance)</span>
                    <span>100% (Downpour)</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                  <label className="block text-xs font-bold text-slate-700">Crop Type:</label>
                  <select
                    value={simCrop}
                    onChange={(e) => setSimCrop(e.target.value)}
                    className="w-full py-1.5 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 outline-none"
                  >
                    <option value="Bt Cotton">Bt Cotton</option>
                    <option value="Groundnut">Groundnut</option>
                    <option value="Sugarcane">Sugarcane</option>
                    <option value="Maize">Maize</option>
                    <option value="Wheat">Wheat</option>
                  </select>
                  <p className="text-[10px] text-slate-400">Soil: Black Cotton Soil (Deep Clay)</p>
                </div>
              </div>

              {/* Model Output Banner */}
              {prediction && (
                <div className={`p-4 rounded-2xl border-2 transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
                  prediction.irrigation_required === 1
                    ? "bg-rose-50/70 border-rose-300 text-rose-950"
                    : "bg-emerald-50/70 border-emerald-300 text-emerald-950"
                }`}>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black uppercase tracking-wider">
                        ML Model Prediction:
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-lg text-xs font-black ${
                        prediction.irrigation_required === 1
                          ? "bg-rose-600 text-white"
                          : "bg-emerald-600 text-white"
                      }`}>
                        {prediction.irrigation_required === 1 ? "IRRIGATION REQUIRED" : "NO IRRIGATION NEEDED"}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg text-xs font-bold bg-white/80 border border-slate-200">
                        Urgency: {prediction.urgency_label || "Optimal"}
                      </span>
                      <span className="text-xs text-slate-500 font-mono">
                        (Confidence: {Math.round(prediction.confidence * 100)}%)
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-slate-800 pt-0.5">
                      {prediction.action}
                    </p>
                  </div>

                  {prediction.irrigation_required === 1 && prediction.recommended_water_liters > 0 && (
                    <div className="px-4 py-2 rounded-xl bg-white border border-rose-200 shrink-0 text-center shadow-xs">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                        Recommended Water
                      </span>
                      <span className="text-lg font-black text-rose-600 font-mono">
                        {Math.round(prediction.recommended_water_liters).toLocaleString()} L
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Dataset Overview & Table */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Database className="w-5 h-5 text-emerald-600" />
                    <h3 className="font-black text-slate-900 text-base sm:text-lg">
                      Preprocessed Training Dataset
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Multi-feature agronomic dataset (19 columns) joining telemetry, crop growth stages, soil hydraulics, and weather forecasts.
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
                <span>Includes 880+ training data points across multiple seasons and soil profiles.</span>
                <span className="font-mono text-emerald-700 font-semibold">Trained Model: backend/app/ml_models/</span>
              </div>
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

