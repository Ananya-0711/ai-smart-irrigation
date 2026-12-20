"use client";

import { useState, useEffect } from "react";
import {
  Sparkles,
  Bot,
  Droplets,
  Sun,
  Clock,
  RotateCw,
  Send,
  MapPin,
  CheckCircle2,
  Copy,
  Check,
  Volume2,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { ekisaanApi } from "@/services/api";
import { voiceService } from "@/services/voiceService";

export default function SarvamAdvisor() {
  const { fields, activeFieldId, setActiveFieldId, language } = useApp();

  const [selectedFieldId, setSelectedFieldId] = useState(activeFieldId || "FIELD_01");
  const [selectedLang, setSelectedLang] = useState(language || "kn");
  const [customPrompt, setCustomPrompt] = useState("");
  const [activeQuery, setActiveQuery] = useState(null);
  const [chatHistory, setChatHistory] = useState([]);
  const [loadingAdvisory, setLoadingAdvisory] = useState(false);
  const [advisoryData, setAdvisoryData] = useState(null);
  const [copied, setCopied] = useState(false);

  const handleCopyAdvice = () => {
    if (!advisoryData?.advisory_text) return;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(advisoryData.advisory_text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Sync field selection
  useEffect(() => {
    if (activeFieldId) setSelectedFieldId(activeFieldId);
  }, [activeFieldId]);

  // Load initial advisory
  useEffect(() => {
    fetchAdvisory();
  }, [selectedFieldId, selectedLang]);

  const fetchAdvisory = async (query = null) => {
    setLoadingAdvisory(true);
    setActiveQuery(query);
    try {
      const data = await ekisaanApi.getSarvamAdvisory({
        fieldId: selectedFieldId,
        language: selectedLang,
        query: query,
      });
      setAdvisoryData(data);
      if (query && data?.advisory_text) {
        setChatHistory((prev) => [
          {
            id: Date.now(),
            query: query,
            text: data.advisory_text,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            model: data.synthesis?.model_engine || "Sarvam-105B Indic LLM",
          },
          ...prev,
        ]);
      }
    } catch (err) {
      console.error("Advisory error:", err);
    } finally {
      setLoadingAdvisory(false);
    }
  };

  const handlePromptSubmit = (e) => {
    if (e) e.preventDefault();
    if (!customPrompt.trim()) return;
    fetchAdvisory(customPrompt);
    setCustomPrompt("");
  };

  const handleQuickChip = (promptText) => {
    fetchAdvisory(promptText);
  };

  const synth = advisoryData?.synthesis || {};

  // Practical farmer queries aligned with ICAR / KVK knowledge base
  const quickQuestions = [
    {
      icon: "🍂",
      label: selectedLang === "kn" ? "ಎಲೆಗಳು ಹಳದಿಯಾಗುತ್ತಿವೆ" : selectedLang === "hi" ? "पत्तियां पीली होना" : "Yellow Leaves",
      text: selectedLang === "kn" ? "ಬೆಳೆಯ ಎಲೆಗಳು ಹಳದಿಯಾಗಲು ಕಾರಣವೇನು ಮತ್ತು ಏನು ಮಾಡಬೇಕು?" : selectedLang === "hi" ? "फसल की पत्तियां पीली क्यों हो रही हैं और क्या करें?" : "Why are my crop leaves turning yellow and how do I fix it?",
    },
    {
      icon: "💧",
      label: selectedLang === "kn" ? "ನೀರಾವರಿ ಎಷ್ಟು ಬಾರಿ?" : selectedLang === "hi" ? "सिंचाई कितनी बार?" : "Watering Frequency",
      text: selectedLang === "kn" ? "ಬೆಳೆಗೆ ಎಷ್ಟು ದಿನಗಳಿಗೊಮ್ಮೆ ಮತ್ತು ಎಷ್ಟು ನೀರು ಹಾಯಿಸಬೇಕು?" : selectedLang === "hi" ? "फसल में कितने दिनों के अंतराल पर पानी देना चाहिए?" : "How frequently should I water my crop to prevent stress?",
    },
    {
      icon: "🚿",
      label: selectedLang === "kn" ? "ನೀರು ಉಳಿತಾಯ ಕ್ರಮ" : selectedLang === "hi" ? "पानी की बचत" : "Water Conservation",
      text: selectedLang === "kn" ? "ನೀರಾವರಿಯಲ್ಲಿ ನೀರನ್ನು ಹೇಗೆ ಉಳಿತಾಯ ಮಾಡಬಹುದು?" : selectedLang === "hi" ? "सिंचाई में पानी की बचत कैसे करें?" : "How can I save water and improve efficiency while irrigating?",
    },
    {
      icon: "🐛",
      label: selectedLang === "kn" ? "ಕೀಟ & ರೋಗ ನಿಯಂತ್ರಣ" : selectedLang === "hi" ? "कीट व रोग रोकथाम" : "Pest & Disease Control",
      text: selectedLang === "kn" ? "ಕೀಟ ಮತ್ತು ರೋಗ ನಿಯಂತ್ರಣಕ್ಕೆ ಸುರಕ್ಷಿತ ಕ್ರಮಗಳೇನು?" : selectedLang === "hi" ? "फसल को कीड़ों और रोगों से बचाने के सुरक्षित उपाय क्या हैं?" : "What are safe integrated pest management measures for common pests?",
    },
    {
      icon: "🌦️",
      label: selectedLang === "kn" ? "ಭಾರಿ ಮಳೆ ಮುನ್ನೆಚ್ಚರಿಕೆ" : selectedLang === "hi" ? "भारी बारिश सावधानी" : "Heavy Rain Caution",
      text: selectedLang === "kn" ? "ಭಾರಿ ಮಳೆಯ ಮುನ್ಸೂಚನೆ ಇದ್ದಾಗ ಹೊಲದಲ್ಲಿ ಏನು ಮಾಡಬೇಕು?" : selectedLang === "hi" ? "भारी बारिश का अनुमान होने पर खेत में क्या सावधानी बरतें?" : "What precautions should I take when heavy rain is forecasted?",
    },
    {
      icon: "🧪",
      label: selectedLang === "kn" ? "ಗೊಬ್ಬರ ಮುನ್ನೆಚ್ಚರಿಕೆಗಳು" : selectedLang === "hi" ? "उर्वरक सावधानियां" : "Fertilizer Precautions",
      text: selectedLang === "kn" ? "ರಸಗೊಬ್ಬರ ಮತ್ತು ಯೂರಿಯಾ ಹಾಕುವಾಗ ಯಾವ ಮುನ್ನೆಚ್ಚರಿಕೆ ವಹಿಸಬೇಕು?" : selectedLang === "hi" ? "यूरिया और खाद डालते समय क्या सावधानियां रखनी चाहिए?" : "What are essential precautions when applying fertilizer and urea?",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-emerald-950 via-slate-900 to-teal-950 rounded-3xl p-6 sm:p-8 text-white border border-emerald-900/60 shadow-xl relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Sarvam AI Indic Agro-Mitra</span>
              </span>
              <span className="text-xs bg-slate-800 text-slate-300 px-2.5 py-0.5 rounded-lg border border-slate-700 font-medium">
                ICAR Grounded
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight flex items-center gap-3">
              <span>Smart Agricultural Assistant</span>
            </h1>
            <p className="text-slate-300 text-sm max-w-2xl leading-relaxed mt-1">
              Ask any farming question in <strong>Kannada</strong>, <strong>Hindi</strong>, or <strong>English</strong>. Provides concise, practical agronomic advice grounded in verified agricultural practices, live field sensors, and local weather forecasts.
            </p>
          </div>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Controls & Telemetry Context Panel (Left 4 cols) */}
        <div className="lg:col-span-4 space-y-6">
          {/* Field & Language Selectors */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-sm space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 block">
                Select Field / Crop
              </label>
              <select
                value={selectedFieldId}
                onChange={(e) => {
                  setSelectedFieldId(e.target.value);
                  if (setActiveFieldId) setActiveFieldId(e.target.value);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-sm font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              >
                {fields && fields.length > 0 ? (
                  fields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.cropType || f.crop_type})
                    </option>
                  ))
                ) : (
                  <>
                    <option value="FIELD_01">North Block - Bt Cotton (3.5 ac)</option>
                    <option value="FIELD_02">South Block - Groundnut (3.0 ac)</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 block">
                Indic Language (ಸರ್ವಂ ಭಾಷೆ)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { code: "kn", label: "ಕನ್ನಡ", sub: "Kannada" },
                  { code: "hi", label: "हिंदी", sub: "Hindi" },
                  { code: "en", label: "English", sub: "Global" },
                ].map((l) => (
                  <button
                    key={l.code}
                    onClick={() => setSelectedLang(l.code)}
                    className={`p-2.5 rounded-xl border text-center transition-all ${
                      selectedLang === l.code
                        ? "border-emerald-600 bg-emerald-50 text-emerald-800 font-bold shadow-sm"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    <div className="text-sm font-black">{l.label}</div>
                    <div className="text-[10px] text-slate-400">{l.sub}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Telemetry Snapshot (Context only, kept clean) */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-sm space-y-4">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
              <span>Field Context Snapshot</span>
              <span className="text-emerald-700 font-bold text-[11px] bg-emerald-50 px-2 py-0.5 rounded-full">
                Active Telemetry
              </span>
            </h3>

            <div className="space-y-3">
              {/* Soil Moisture */}
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                    <Droplets className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Root-Zone Moisture</div>
                    <div className="text-sm font-bold text-slate-800">
                      {synth.soil_moisture_current ?? 38.0}%
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs font-semibold text-emerald-600">
                    {synth.soil_moisture_current > 35 ? "Optimal" : "Low Moisture"}
                  </span>
                </div>
              </div>

              {/* Weather Forecast */}
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                    <Sun className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Weather Context</div>
                    <div className="text-sm font-bold text-slate-800">
                      {synth.weather_temperature ?? "28.5°C"} • {synth.weather_condition ?? "Clear"}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-400 block">Rain Risk</span>
                  <span className="text-xs font-bold text-emerald-600">
                    {synth.rain_probability ?? "0%"}
                  </span>
                </div>
              </div>

              {/* Scheduled Irrigation Plan */}
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs text-emerald-800 font-medium">Scheduled Drip Window</div>
                    <div className="text-sm font-black text-emerald-950">
                      {synth.recommended_hours > 0 ? `${synth.recommended_hours} hrs @ 5:30 PM` : "Optimal • Hold"}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-emerald-700 block">Volume</span>
                  <span className="text-xs font-black text-emerald-800">
                    {synth.recommended_liters ? `${synth.recommended_liters.toLocaleString()} L` : "0 L"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* AI Advisory & Chat Console (Right 8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          {/* Main Advisory Display Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-md relative overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center shadow-md">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-800 flex flex-wrap items-center gap-2">
                    <span>Agro-Mitra Advisor</span>
                    {synth.api_connected && (
                      <span className="text-[11px] bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-md font-semibold flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        Sarvam AI Active
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {advisoryData?.field_name || "Active Field"} • {advisoryData?.crop_type || "Crop"}
                  </p>
                </div>
              </div>
            </div>

            {/* Advisory Body */}
            {loadingAdvisory ? (
              <div className="py-12 text-center space-y-3">
                <RotateCw className="w-8 h-8 text-emerald-600 animate-spin mx-auto" />
                <p className="text-sm font-medium text-slate-500">
                  Sarvam Indic AI is generating your concise agricultural recommendation...
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Active Question Bubble if Asked */}
                {activeQuery && (
                  <div className="p-4 rounded-2xl bg-slate-900 text-white flex items-start gap-3 shadow-sm border border-slate-800">
                    <div className="w-7 h-7 rounded-lg bg-emerald-500 text-white flex items-center justify-center font-black text-xs shrink-0">
                      Q
                    </div>
                    <div className="flex-1">
                      <span className="text-[10px] uppercase font-bold text-emerald-400 block tracking-wider">
                        {selectedLang === "kn" ? "ರೈತರ ಪ್ರಶ್ನೆ" : selectedLang === "hi" ? "किसान का प्रश्न" : "Farmer's Question"}
                      </span>
                      <p className="text-sm font-bold text-white mt-0.5">{activeQuery}</p>
                    </div>
                  </div>
                )}

                {/* Concise Farmer-Friendly Answer Box */}
                <div className="p-5 sm:p-6 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 text-slate-800 text-sm sm:text-base leading-relaxed whitespace-pre-line font-medium shadow-2xs relative group">
                  <div className="pr-16">
                    {advisoryData?.advisory_text || "Click a question chip below or type your inquiry to ask Sarvam AI."}
                  </div>
                  {advisoryData?.advisory_text && (
                    <button
                      type="button"
                      onClick={handleCopyAdvice}
                      className="absolute top-3 right-3 px-2.5 py-1.5 rounded-xl bg-white/90 hover:bg-emerald-100 text-slate-600 hover:text-emerald-800 border border-slate-200 text-xs font-bold flex items-center gap-1.5 transition-all shadow-2xs"
                      title="Copy advice"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? "Copied" : "Copy"}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Quick Farming Questions Chips */}
            <div className="mt-6 pt-5 border-t border-slate-100 space-y-2.5">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                {selectedLang === "kn"
                  ? "ತ್ವರಿತ ಕೃಷಿ ಪ್ರಶ್ನೆಗಳು (ಪ್ರಶ್ನೆ ಆಯ್ಕೆಮಾಡಿ):"
                  : selectedLang === "hi"
                  ? "त्वरित कृषि प्रश्न (विषय चुनें):"
                  : "Quick Farming Questions:"}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {quickQuestions.map((chip, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleQuickChip(chip.text)}
                    className="p-2.5 rounded-xl bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-slate-800 text-xs font-semibold border border-slate-200 transition-all text-left flex items-center gap-2 group shadow-2xs"
                  >
                    <span className="text-base shrink-0">{chip.icon}</span>
                    <span className="truncate group-hover:text-emerald-900">{chip.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Prompt Input */}
            <form onSubmit={handlePromptSubmit} className="mt-4 flex items-center gap-2">
              <input
                type="text"
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder={
                  selectedLang === "kn"
                    ? "ಕೃಷಿ ಪ್ರಶ್ನೆ ಕೇಳಿ (ಉದಾ: 'ಎಲೆಗಳು ಹಳದಿಯಾಗುತ್ತಿವೆ, ಏನು ಮಾಡಬೇಕು?')..."
                    : selectedLang === "hi"
                    ? "कृषि प्रश्न पूछें (उदा: 'पत्तियां पीली क्यों हो रही हैं?')..."
                    : "Ask any farming question (e.g. 'Why are leaves turning yellow?')..."
                }
                className="flex-1 px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-all text-slate-800"
              />
              <button
                type="submit"
                disabled={loadingAdvisory || !customPrompt.trim()}
                className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center gap-2 shadow-md shadow-emerald-600/20 disabled:opacity-50 transition-all shrink-0"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Ask</span>
              </button>
            </form>
          </div>

          {/* Previous Q&A Stream */}
          {chatHistory.length > 0 && (
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span>
                    {selectedLang === "kn"
                      ? "ಹಿಂದಿನ ಪ್ರಶ್ನೋತ್ತರಗಳು (Conversation History)"
                      : selectedLang === "hi"
                      ? "पिछली बातचीत (Conversation History)"
                      : "Previous Questions & Answers"}
                  </span>
                </h3>
                <button
                  onClick={() => setChatHistory([])}
                  className="text-xs text-slate-400 hover:text-rose-600 font-bold"
                >
                  Clear History
                </button>
              </div>

              <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
                {chatHistory.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        {item.query}
                      </span>
                      <span>{item.timestamp}</span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line leading-relaxed font-medium bg-white p-3 rounded-xl border border-slate-100">
                      {item.text}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
