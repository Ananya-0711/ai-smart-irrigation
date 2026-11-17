"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Menu,
  Languages,
  Volume2,
  VolumeX,
  MapPin,
  Calendar,
  Sparkles,
  ShieldCheck,
  User,
  ChevronDown,
} from "lucide-react";
import { useApp } from "@/context/AppContext";

export default function Header() {
  const {
    t,
    farmer,
    language,
    setLanguage,
    speak,
    stopVoice,
    isSpeaking,
    isSidebarCollapsed,
    setIsMobileMenuOpen,
    weather,
    irrigationAdvice,
    activeField,
    activeFieldSummary,
  } = useApp();

  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);

  // Spoken summary generator for voice button
  const handleVoiceSummary = () => {
    if (isSpeaking) {
      stopVoice();
      return;
    }

    const hasMoisture = activeFieldSummary?.hasValidReading;
    const moistureVal = activeFieldSummary?.moisture;
    const fieldName = activeField?.name || "your field";

    let speechText = "";
    if (language === "kn") {
      const moisturePart = hasMoisture
        ? `ನಿಮ್ಮ ${fieldName} ಮಣ್ಣಿನ ತೇವಾಂಶ ಶೇಕಡಾ ${moistureVal} ರಷ್ಟಿದೆ.`
        : `ನಿಮ್ಮ ${fieldName} ಸೆನ್ಸಾರ್ ಆಫ್‌ಲೈನ್ ಅಥವಾ ಹಳೆಯ ಮಾಹಿತಿ ನೀಡುತ್ತಿದೆ.`;
      speechText = `ನಮಸ್ಕಾರ ${farmer.name || "ರೈತರೇ"}. ಇಂದಿನ ಹವಾಮಾನ ${weather.temperature} ಡಿಗ್ರಿ ಸೆಲ್ಸಿಯಸ್. ಮಳೆಯಾಗುವ ಸಾಧ್ಯತೆ ಶೇಕಡಾ ${weather.rainProbability}. ${moisturePart} ${irrigationAdvice.needsIrrigation ? "ನೀರಾವರಿ ಅಗತ್ಯವಿದೆ." : "ಇಂದು ಪಂಪ್ ಆನ್ ಮಾಡುವ ಅಗತ್ಯವಿಲ್ಲ."}`;
    } else if (language === "hi") {
      const moisturePart = hasMoisture
        ? `आपके ${fieldName} की नमी ${moistureVal} प्रतिशत है.`
        : `आपके ${fieldName} का सेंसर ऑफलाइन या पुराना डेटा दिखा रहा है.`;
      speechText = `नमस्ते ${farmer.name || "किसान भाई"}. आज का तापमान ${weather.temperature} डिग्री सेल्सियस है. बारिश की संभावना ${weather.rainProbability} प्रतिशत है. ${moisturePart} ${irrigationAdvice.needsIrrigation ? "सिंचाई की आवश्यकता है." : "अतिरिक्त सिंचाई की आवश्यकता नहीं है."}`;
    } else {
      const moisturePart = hasMoisture
        ? `Soil moisture in ${fieldName} is ${moistureVal} percent.`
        : `Live sensor moisture for ${fieldName} is currently unavailable because the sensor is offline or stale.`;
      speechText = `Namaste ${farmer.name || "Kisan"}. Today's temperature is ${weather.temperature} degrees Celsius. Rain probability is ${weather.rainProbability} percent. ${moisturePart} ${irrigationAdvice.action}`;
    }

    speak(speechText);
  };

  const currentDateFormatted = new Date().toLocaleDateString(
    language === "kn" ? "kn-IN" : language === "hi" ? "hi-IN" : "en-IN",
    {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    }
  );

  const languages = [
    { code: "kn", label: "ಕನ್ನಡ", sub: "Kannada" },
    { code: "hi", label: "हिंदी", sub: "Hindi" },
    { code: "en", label: "English", sub: "English" },
  ];

  return (
    <header className="sticky top-0 z-20 bg-white/85 backdrop-blur-xl border-b border-emerald-950/10 shadow-[0_1px_12px_rgba(15,31,23,0.04)]">
      <div className="px-4 py-3 sm:px-6 lg:px-8 max-w-7xl mx-auto flex items-center justify-between gap-3">
        {/* Left Side: Hamburger & Greeting */}
        <div className="flex items-center gap-3">
          {/* Mobile Hamburger Menu Toggle */}
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            className="md:hidden p-2 text-slate-700 hover:text-emerald-800 hover:bg-emerald-50 rounded-xl transition-colors"
            aria-label={t.openMenu}
          >
            <Menu className="w-6 h-6" />
          </button>

          {/* Farmer Greeting & Location */}
          <div className="flex flex-col">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-black text-slate-900 tracking-tight leading-tight">
                {t.greeting},{" "}
                <span className="text-emerald-700">
                  {farmer.name || t.farmerDefault}
                </span>
              </h1>
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                <Sparkles className="w-3 h-3 text-emerald-600" />
                {t.demoBadge}
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-600 mt-0.5 font-medium">
              <span className="inline-flex items-center gap-1 text-emerald-800">
                <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate max-w-[140px] sm:max-w-none">
                  {farmer.village
                    ? `${farmer.village}, ${farmer.district}`
                    : t.locationDefault}
                </span>
              </span>
              <span className="hidden lg:inline-flex items-center gap-1 text-slate-500">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{currentDateFormatted}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Right Side: Voice Assistant & Language Selector & Profile */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Prominent Voice Assistant Button */}
          <button
            type="button"
            suppressHydrationWarning
            onClick={handleVoiceSummary}
            className={`px-3 sm:px-4 py-2 rounded-2xl font-bold text-xs sm:text-sm flex items-center gap-2 transition-all shadow-sm active:scale-95 min-h-[44px] ${
              isSpeaking
                ? "bg-rose-600 text-white animate-pulse shadow-rose-600/30"
                : "bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 hover:from-amber-400 hover:to-amber-300 shadow-amber-500/20 ring-2 ring-amber-300/40"
            }`}
            title="Listen to today's farm and irrigation summary"
          >
            {isSpeaking ? (
              <>
                <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="hidden xs:inline">{t.voiceStop}</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="hidden xs:inline">{t.voiceBtn}</span>
              </>
            )}
          </button>

          {/* Language Selector Dropdown / Pills */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsLangMenuOpen(!isLangMenuOpen)}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-bold border border-slate-200 transition-colors min-h-[44px]"
              aria-label={t.selectLanguage}
            >
              <Languages className="w-4 h-4 text-emerald-700" />
              <span className="hidden sm:inline">
                {languages.find((l) => l.code === language)?.label}
              </span>
              <span className="sm:hidden uppercase text-xs">{language}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
            </button>

            {isLangMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setIsLangMenuOpen(false)}
                />
                <div className="absolute right-0 mt-2 w-44 rounded-2xl bg-white shadow-xl border border-slate-200 py-1.5 z-30 animate-in fade-in zoom-in-95">
                  <div className="px-3 py-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                    {t.selectLanguage}
                  </div>
                  {languages.map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => {
                        setLanguage(item.code);
                        setIsLangMenuOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2.5 text-sm flex items-center justify-between transition-colors ${
                        language === item.code
                          ? "bg-emerald-50 text-emerald-800 font-bold"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="font-semibold">{item.label}</span>
                      <span className="text-xs text-slate-400 font-normal">
                        {item.sub}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Quick Profile Icon Button */}
          <Link
            href="/profile"
            className="w-10 h-10 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 flex items-center justify-center font-bold text-sm transition-transform active:scale-95 shrink-0"
            title={t.nav.profile}
          >
            <User className="w-5 h-5 text-emerald-700" />
          </Link>
        </div>
      </div>
    </header>
  );
}

