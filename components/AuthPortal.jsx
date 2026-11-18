"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sprout,
  Phone,
  User,
  MapPin,
  KeyRound,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  Languages,
  Volume2,
  VolumeX,
  UserPlus,
  LogIn,
  RefreshCw,
  Info,
  ShieldCheck,
  Building,
  HeartHandshake,
  Wifi,
  X,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { ekisaanApi } from "@/services/api";

export default function AuthPortal({ initialTab = "login" }) {
  const router = useRouter();
  const {
    language,
    setLanguage,
    t,
    login,
    register,
    speak,
    stopVoice,
    isSpeaking,
  } = useApp();

  const [activeTab, setActiveTab] = useState(initialTab); // "login" | "register"

  // Login Form State
  const [loginPhone, setLoginPhone] = useState("");
  const [loginStep, setLoginStep] = useState(1); // 1 = Phone, 2 = OTP
  const [loginOtp, setLoginOtp] = useState(["", "", "", ""]);
  const [loginSimulatedOtp, setLoginSimulatedOtp] = useState("");

  // Registration Form State
  const [regStep, setRegStep] = useState(1); // 1 = Form, 2 = OTP
  const [regForm, setRegForm] = useState({
    name: "",
    phone: "",
    preferredLanguage: language || "kn",
    state: "Karnataka",
    district: "",
    village: "",
  });
  const [regOtp, setRegOtp] = useState(["", "", "", ""]);
  const [regSimulatedOtp, setRegSimulatedOtp] = useState("");

  // Shared state
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [incomingSms, setIncomingSms] = useState(null);

  const authT = t.auth;

  // Speak page instructions for farmers
  const handleVoiceHelp = () => {
    if (isSpeaking) {
      stopVoice();
      return;
    }

    let helpText = "";
    if (activeTab === "login") {
      if (language === "kn") {
        helpText =
          loginStep === 1
            ? "ರೈತರೇ, ನಿಮ್ಮ 10 ಅಂಕಿಗಳ ನೋಂದಾಯಿತ ಮೊಬೈಲ್ ಸಂಖ್ಯೆಯನ್ನು ನಮೂದಿಸಿ OTP ಕಳುಹಿಸಿ ಬಟನ್ ಒತ್ತಿರಿ."
            : `ನಿಮ್ಮ ಮೊಬೈಲ್ ಸಂಖ್ಯೆಗೆ 4 ಅಂಕಿಗಳ OTP ಬಂದಿದೆ: ${loginSimulatedOtp}. ಕೆಳಗಿನ ಬಾಕ್ಸ್‌ನಲ್ಲಿ ನಮೂದಿಸಿ ಪರಿಶೀಲಿಸಿ.`;
      } else if (language === "hi") {
        helpText =
          loginStep === 1
            ? "किसान भाई, अपना 10 अंकों का पंजीकृत मोबाइल नंबर दर्ज करें और ओटीपी भेजें दबाएं।"
            : `आपके मोबाइल पर 4 अंकों का ओटीपी उत्पन्न हुआ है: ${loginSimulatedOtp}. इसे दर्ज करें और सत्यापित करें।`;
      } else {
        helpText =
          loginStep === 1
            ? "Farmer, please enter your 10-digit registered mobile number and click Send OTP."
            : `A 4-digit verification OTP has been generated: ${loginSimulatedOtp}. Please enter it and verify.`;
      }
    } else {
      if (language === "kn") {
        helpText =
          regStep === 1
            ? "ರೈತರೇ, ನಿಮ್ಮ ಪೂರ್ಣ ಹೆಸರು, ಮೊಬೈಲ್ ಸಂಖ್ಯೆ, ಜಿಲ್ಲೆ ಮತ್ತು ಗ್ರಾಮದ ಹೆಸರನ್ನು ನಮೂದಿಸಿ OTP ಕಳುಹಿಸಿ ಬಟನ್ ಒತ್ತಿರಿ."
            : `ನಿಮ್ಮ ನೋಂದಣಿಗಾಗಿ ಡೆಮೊ OTP ಬಂದಿದೆ: ${regSimulatedOtp}. ನಮೂದಿಸಿ ನೋಂದಣಿ ಪೂರ್ಣಗೊಳಿಸಿ.`;
      } else if (language === "hi") {
        helpText =
          regStep === 1
            ? "किसान भाई, अपना पूरा नाम, मोबाइल नंबर, जिला और गांव का नाम दर्ज करें और ओटीपी भेजें दबाएं।"
            : `आपके पंजीकरण के लिए डेमो ओटीपी उत्पन्न हुआ है: ${regSimulatedOtp}. इसे दर्ज करें और पूरा करें।`;
      } else {
        helpText =
          regStep === 1
            ? "Please enter your full name, 10-digit mobile number, district, and village, then click Send OTP."
            : `A simulated demo registration OTP has been generated: ${regSimulatedOtp}. Enter it to complete registration.`;
      }
    }

    speak(helpText);
  };

  // Switch Tab
  const handleTabSwitch = (tab) => {
    setActiveTab(tab);
    setErrorMsg("");
    setSuccessMsg("");
    setLoginStep(1);
    setRegStep(1);
    setLoginOtp(["", "", "", ""]);
    setRegOtp(["", "", "", ""]);
  };

  // --- LOGIN HANDLERS ---
  const handleLoginSendOtp = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    const cleanPhone = loginPhone.trim().replace(/\D/g, "").slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setErrorMsg(authT.errPhone);
      return;
    }

    setIsLoading(true);
    try {
      const res = await ekisaanApi.sendOtp(cleanPhone, "login");
      const code = res.otp || "1234";
      setLoginSimulatedOtp(code);
      setLoginStep(2);
      setSuccessMsg(res.message || `OTP dispatched via SMS to +91 ${cleanPhone}.`);
      setIncomingSms({
        phone: cleanPhone,
        otp: code,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      });
    } catch (err) {
      setErrorMsg(err.message || "Unable to send OTP. Please check your mobile number.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendLoginOtp = async () => {
    setErrorMsg("");
    setSuccessMsg("");
    setIsLoading(true);
    try {
      const cleanPhone = loginPhone.trim().replace(/\D/g, "").slice(-10);
      const res = await ekisaanApi.sendOtp(cleanPhone, "login");
      const code = res.otp || "1234";
      setLoginSimulatedOtp(code);
      setLoginOtp(["", "", "", ""]);
      setSuccessMsg(`New OTP sent to +91 ${cleanPhone}.`);
      setIncomingSms({
        phone: cleanPhone,
        otp: code,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      });
    } catch (err) {
      setErrorMsg(err.message || "Failed to resend OTP.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickDemoLogin = async () => {
    setErrorMsg("");
    setSuccessMsg("");
    setIsLoading(true);
    try {
      const res = await login("9876543210", "1234");
      if (res.success) {
        setSuccessMsg(authT.successLogin || "Login successful! Redirecting...");
        setTimeout(() => {
          router.push("/dashboard");
        }, 400);
      } else {
        setErrorMsg(res.error || "Demo login failed.");
      }
    } catch (err) {
      setErrorMsg(err.message || "Demo login failed.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoginOtpChange = (index, value) => {
    if (value && !/^\d+$/.test(value)) return;
    const newOtp = [...loginOtp];
    newOtp[index] = value ? value.slice(-1) : "";
    setLoginOtp(newOtp);

    if (value && index < 3) {
      const nextInput = document.getElementById(`login-otp-${index + 1}`);
      if (nextInput) nextInput.focus();
    }
  };

  const handleLoginOtpKeyDown = (index, e) => {
    if (e.key === "Backspace" && !loginOtp[index] && index > 0) {
      const prevInput = document.getElementById(`login-otp-${index - 1}`);
      if (prevInput) prevInput.focus();
    }
  };

  const handleLoginVerifyOtp = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");
    const entered = loginOtp.join("");

    if (entered.length !== 4) {
      setErrorMsg(authT.errOtp);
      return;
    }

    setIsLoading(true);
    try {
      const cleanPhone = loginPhone.trim().replace(/\D/g, "");
      const res = await login(cleanPhone, entered);
      if (res.success) {
        setSuccessMsg(authT.successLogin || "Login successful! Redirecting...");
        setTimeout(() => {
          router.push("/dashboard");
        }, 400);
      } else {
        setErrorMsg(res.error || "Incorrect OTP or authentication failed.");
      }
    } catch (err) {
      setErrorMsg(err.message || "Authentication error.");
    } finally {
      setIsLoading(false);
    }
  };

  // --- REGISTRATION HANDLERS ---
  const handleRegInputChange = (e) => {
    const { name, value } = e.target;
    setRegForm((prev) => ({ ...prev, [name]: value }));
    setErrorMsg("");
  };

  const handleRegSendOtp = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    if (!regForm.name.trim()) {
      setErrorMsg(authT.errName);
      return;
    }

    const cleanPhone = regForm.phone.trim().replace(/\D/g, "").slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setErrorMsg(authT.errPhone);
      return;
    }

    if (!regForm.district.trim()) {
      setErrorMsg(authT.errDistrict);
      return;
    }

    if (!regForm.village.trim()) {
      setErrorMsg(authT.errVillage);
      return;
    }

    setIsLoading(true);
    try {
      const res = await ekisaanApi.sendOtp(cleanPhone, "register");
      const code = res.otp || "1234";
      setRegSimulatedOtp(code);
      setRegStep(2);
      setSuccessMsg(res.message || `OTP dispatched via SMS to +91 ${cleanPhone}.`);
      setIncomingSms({
        phone: cleanPhone,
        otp: code,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      });
    } catch (err) {
      setErrorMsg(err.message || "Unable to send OTP. Please check mobile number.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendRegOtp = async () => {
    setErrorMsg("");
    setSuccessMsg("");
    setIsLoading(true);
    try {
      const cleanPhone = regForm.phone.trim().replace(/\D/g, "").slice(-10);
      const res = await ekisaanApi.sendOtp(cleanPhone, "register");
      const code = res.otp || "1234";
      setRegSimulatedOtp(code);
      setRegOtp(["", "", "", ""]);
      setSuccessMsg(`New OTP sent to +91 ${cleanPhone}.`);
      setIncomingSms({
        phone: cleanPhone,
        otp: code,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      });
    } catch (err) {
      setErrorMsg(err.message || "Failed to resend OTP.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegOtpChange = (index, value) => {
    if (value && !/^\d+$/.test(value)) return;
    const newOtp = [...regOtp];
    newOtp[index] = value ? value.slice(-1) : "";
    setRegOtp(newOtp);

    if (value && index < 3) {
      const nextInput = document.getElementById(`reg-otp-${index + 1}`);
      if (nextInput) nextInput.focus();
    }
  };

  const handleRegOtpKeyDown = (index, e) => {
    if (e.key === "Backspace" && !regOtp[index] && index > 0) {
      const prevInput = document.getElementById(`reg-otp-${index - 1}`);
      if (prevInput) prevInput.focus();
    }
  };

  const handleRegVerify = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");
    const entered = regOtp.join("");

    if (entered.length !== 4) {
      setErrorMsg(authT.errOtp);
      return;
    }

    setIsLoading(true);
    try {
      const res = await register(
        {
          name: regForm.name.trim(),
          phone: regForm.phone.trim(),
          preferredLanguage: regForm.preferredLanguage,
          state: regForm.state,
          district: regForm.district.trim(),
          village: regForm.village.trim(),
        },
        entered
      );

      if (res.success) {
        setSuccessMsg(authT.successRegister || "Registration successful! Redirecting...");
        setTimeout(() => {
          router.push("/dashboard");
        }, 400);
      } else {
        setErrorMsg(res.error || "Registration failed. Please check OTP.");
      }
    } catch (err) {
      setErrorMsg(err.message || "Registration failed.");
    } finally {
      setIsLoading(false);
    }
  };

  const languagesList = [
    { code: "kn", label: "ಕನ್ನಡ", sub: "Kannada" },
    { code: "hi", label: "हिंदी", sub: "Hindi" },
    { code: "en", label: "English", sub: "English" },
  ];

  const statesList = [
    "Karnataka",
    "Maharashtra",
    "Andhra Pradesh",
    "Telangana",
    "Tamil Nadu",
    "Gujarat",
    "Madhya Pradesh",
    "Punjab",
    "Haryana",
    "Uttar Pradesh",
    "Rajasthan",
  ];

  return (
    <div className="min-h-screen ek-canvas text-slate-900 flex flex-col justify-between selection:bg-emerald-200 relative">
      {/* Real-time SMS Notification Toast (Popup) */}
      {incomingSms && (
        <aside
          aria-label="Incoming SMS Notification"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[94%] max-w-md bg-slate-950/95 text-white backdrop-blur-xl rounded-3xl shadow-2xl border-2 border-emerald-500/50 p-4 animate-in slide-in-from-top-6 duration-300 ring-4 ring-emerald-500/10"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-600 to-lime-400 flex items-center justify-center text-slate-950 shadow-md shadow-emerald-500/20 shrink-0">
                <Phone className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    Incoming SMS • Messages
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">{incomingSms.time}</span>
                </div>
                <p className="text-xs text-slate-200 mt-0.5 leading-snug">
                  E-Kisaan OTP for <span className="font-bold text-white font-mono">+91 {incomingSms.phone}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIncomingSms(null)}
              className="text-slate-400 hover:text-white p-1 rounded-xl hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-2xl font-mono font-black text-lime-300 bg-emerald-950/90 px-3 py-1 rounded-xl border border-emerald-500/50 tracking-widest shadow-inner">
                {incomingSms.otp}
              </span>
              <span className="text-[10px] text-slate-400 hidden sm:inline">Valid for 10m</span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (activeTab === "login") {
                  setLoginOtp(incomingSms.otp.split(""));
                } else {
                  setRegOtp(incomingSms.otp.split(""));
                }
                setErrorMsg("");
                setIncomingSms(null);
              }}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-lime-400 hover:from-emerald-400 hover:to-lime-300 active:scale-95 text-slate-950 font-black text-xs transition-all flex items-center gap-1.5 shadow-lg shadow-emerald-500/20"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Tap to Auto-fill</span>
            </button>
          </div>
        </aside>
      )}

      {/* Top Header */}
      <header className="sticky top-0 z-20 bg-white/85 backdrop-blur-xl border-b border-emerald-950/10 shadow-[0_1px_12px_rgba(15,31,23,0.04)]">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          {/* Brand Logo */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-600 via-emerald-500 to-lime-400 flex items-center justify-center text-slate-950 shadow-md shadow-emerald-600/20 shrink-0">
              <Sprout className="w-6 h-6 stroke-[2.4]" />
            </div>
            <div>
              <span className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-1.5">
                E-Kisaan
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300">
                  AI
                </span>
              </span>
              <p className="text-[11px] text-emerald-700 font-semibold hidden sm:block">
                {t.tagline}
              </p>
            </div>
          </div>

          {/* Right Controls: Voice Help & Language Switcher */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              suppressHydrationWarning
              onClick={handleVoiceHelp}
              className={`p-2 sm:px-3 sm:py-1.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all shadow-xs ${
                isSpeaking
                  ? "bg-rose-600 text-white animate-pulse"
                  : "bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300"
              }`}
              title="Hear voice instructions"
            >
              {isSpeaking ? (
                <>
                  <VolumeX className="w-4 h-4" />
                  <span className="hidden sm:inline">{t.voiceStop}</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4 text-amber-700" />
                  <span className="hidden sm:inline">{t.voiceBtn}</span>
                </>
              )}
            </button>

            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
              <Languages className="w-4 h-4 text-slate-500 mx-1.5 hidden sm:block" />
              {languagesList.map((item) => {
                const active = language === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => {
                      setLanguage(item.code);
                      setRegForm((p) => ({ ...p, preferredLanguage: item.code }));
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                      active
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "text-slate-700 hover:bg-slate-200/70"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-6xl mx-auto px-4 py-6 md:py-10 w-full flex-1 flex items-center justify-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Column: Visual Farmer Guidance (Desktop/Tablet) */}
          <div className="lg:col-span-5 space-y-6 hidden lg:block pr-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-300">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>Smart Farming Made Simple</span>
            </div>

            <h1 className="text-3xl xl:text-4xl font-black text-slate-900 tracking-tight leading-tight">
              {activeTab === "login" ? authT.loginTitle : authT.regTitle}
            </h1>

            <p className="text-sm xl:text-base text-slate-600 leading-relaxed font-medium">
              {activeTab === "login" ? authT.loginSubtitle : authT.regSubtitle}
            </p>

            {/* Feature Checklist */}
            <div className="space-y-3 pt-1">
              <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white border border-emerald-950/10 shadow-xs">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Live Soil Moisture Telemetry
                  </h4>
                  <p className="text-xs text-slate-500">
                    Track root zone conditions so you never over-irrigate or underwater.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white border border-emerald-950/10 shadow-xs">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <Sprout className="w-5 h-5 text-amber-600" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Rain &amp; Weather Alerts
                  </h4>
                  <p className="text-xs text-slate-500">
                    Postpone irrigation before heavy rainfall to avoid fertilizer loss and power bills.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white border border-emerald-950/10 shadow-xs">
                <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-800 flex items-center justify-center shrink-0">
                  <Volume2 className="w-5 h-5 text-sky-600" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Kannada, Hindi &amp; English Voice
                  </h4>
                  <p className="text-xs text-slate-500">
                    Every recommendation can be spoken out loud for ease of use.
                  </p>
                </div>
              </div>
            </div>

            {/* Trust factors */}
            <div className="pt-2 flex items-center gap-4 text-xs font-semibold text-slate-500">
              <span className="flex items-center gap-1.5">
                <HeartHandshake className="w-4 h-4 text-emerald-600" />
                Indian Farmers
              </span>
              <span>•</span>
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Simulated OTP
              </span>
              <span>•</span>
              <span className="flex items-center gap-1.5">
                <Wifi className="w-4 h-4 text-emerald-600" />
                Low Bandwidth
              </span>
            </div>
          </div>

          {/* Right Column: Unified Auth Card */}
          <div className="lg:col-span-7 w-full max-w-lg mx-auto">
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-emerald-950/10 shadow-[0_8px_32px_rgba(15,31,23,0.08)] space-y-5">
              {/* Segmented Tab Switcher */}
              <div className="p-1 rounded-2xl bg-slate-100 border border-slate-200 grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => handleTabSwitch("login")}
                  className={`py-2.5 px-4 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 ${
                    activeTab === "login"
                      ? "bg-white text-emerald-950 shadow-sm ring-1 ring-emerald-300"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <LogIn className="w-4 h-4" />
                  <span>{authT.loginTitle}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleTabSwitch("register")}
                  className={`py-2.5 px-4 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 ${
                    activeTab === "register"
                      ? "bg-white text-emerald-950 shadow-sm ring-1 ring-emerald-300"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{authT.regTitle}</span>
                </button>
              </div>

              {/* Messages */}
              {errorMsg && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-medium flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 animate-in fade-in">
                  <div className="flex items-start gap-2.5">
                    <Info className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                  {(errorMsg.toLowerCase().includes("not registered") || errorMsg.toLowerCase().includes("register first")) && (
                    <button
                      type="button"
                      onClick={() => handleTabSwitch("register")}
                      className="shrink-0 px-2.5 py-1 rounded-lg bg-rose-200/60 hover:bg-rose-200 text-rose-900 text-xs font-bold underline"
                    >
                      Go to Register &rarr;
                    </button>
                  )}
                  {(errorMsg.toLowerCase().includes("already registered") || errorMsg.toLowerCase().includes("login instead")) && (
                    <button
                      type="button"
                      onClick={() => handleTabSwitch("login")}
                      className="shrink-0 px-2.5 py-1 rounded-lg bg-rose-200/60 hover:bg-rose-200 text-rose-900 text-xs font-bold underline"
                    >
                      Go to Login &rarr;
                    </button>
                  )}
                </div>
              )}

              {successMsg && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-medium flex items-start gap-2.5 animate-in fade-in">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* TAB 1: LOGIN FLOW */}
              {activeTab === "login" && (
                <div className="space-y-5">
                  {loginStep === 1 && (
                    <form onSubmit={handleLoginSendOtp} className="space-y-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="login-phone-input"
                          className="block text-xs font-bold uppercase tracking-wider text-slate-700"
                        >
                          {authT.mobileNumber}
                        </label>

                        <div className="relative flex items-center">
                          <div className="absolute left-3.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs font-black text-slate-700 flex items-center gap-1 select-none">
                            <span>🇮🇳</span>
                            <span>+91</span>
                          </div>
                          <input
                            id="login-phone-input"
                            suppressHydrationWarning
                            type="tel"
                            maxLength={10}
                            value={loginPhone}
                            onChange={(e) => {
                              setLoginPhone(e.target.value.replace(/\D/g, ""));
                              setErrorMsg("");
                            }}
                            placeholder="9876543210"
                            className="w-full pl-24 pr-4 py-3.5 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-base font-bold text-slate-900 placeholder:text-slate-400 outline-none transition-all"
                            required
                            autoFocus
                          />
                        </div>
                        <p className="text-[11px] text-slate-500 pt-0.5">
                          Enter 10-digit mobile number to receive simulated OTP.
                        </p>
                      </div>

                      <button
                        type="submit"
                        suppressHydrationWarning
                        disabled={isLoading}
                        className="w-full py-3.5 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-black text-base shadow-lg shadow-emerald-700/25 transition-all flex items-center justify-center gap-2 min-h-[50px]"
                      >
                        {isLoading ? (
                          <RefreshCw className="w-5 h-5 animate-spin" />
                        ) : (
                          <>
                            <span>{authT.sendOtp}</span>
                            <ArrowRight className="w-5 h-5" />
                          </>
                        )}
                      </button>

                      <div className="relative flex items-center justify-center my-1">
                        <div className="border-t border-slate-200 w-full" />
                        <span className="bg-white px-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                          or
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={handleQuickDemoLogin}
                        disabled={isLoading}
                        className="w-full py-3 px-4 rounded-2xl border-2 border-emerald-600/25 bg-emerald-50/70 hover:bg-emerald-100/70 active:scale-[0.99] text-emerald-800 text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 shadow-xs"
                      >
                        <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{authT.demoQuickLogin || "One-Click Demo Farmer Login (9876543210)"}</span>
                      </button>
                    </form>
                  )}

                  {loginStep === 2 && (
                    <form onSubmit={handleLoginVerifyOtp} className="space-y-5">
                      <div className="p-4 rounded-3xl bg-gradient-to-tr from-emerald-50 via-lime-50/60 to-emerald-100/50 border-2 border-emerald-400 text-slate-900 space-y-3 shadow-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
                            SMS Sent to +91 {loginPhone}
                          </span>
                          <span className="text-xl font-mono font-black text-emerald-950 bg-white px-3 py-1 rounded-xl border border-emerald-400 tracking-wider shadow-xs">
                            {loginSimulatedOtp}
                          </span>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-emerald-200/80 gap-2">
                          <p className="text-[11px] text-emerald-800 font-medium">
                            Auto-fill into the 4 boxes below:
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              if (loginSimulatedOtp) {
                                setLoginOtp(loginSimulatedOtp.split(""));
                                setErrorMsg("");
                              }
                            }}
                            className="text-xs font-black text-slate-950 bg-emerald-400 hover:bg-emerald-300 active:scale-95 px-3 py-1.5 rounded-xl border border-emerald-500 shadow-xs flex items-center gap-1 transition-all"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Auto-fill {loginSimulatedOtp}</span>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                            {authT.enterOtp}
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setLoginStep(1);
                              setLoginOtp(["", "", "", ""]);
                              setErrorMsg("");
                            }}
                            className="text-xs text-emerald-700 font-bold hover:underline"
                          >
                            Change Number
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2.5">
                          {loginOtp.map((digit, idx) => (
                            <input
                              key={idx}
                              id={`login-otp-${idx}`}
                              type="text"
                              inputMode="numeric"
                              maxLength={1}
                              value={digit}
                              onChange={(e) =>
                                handleLoginOtpChange(idx, e.target.value)
                              }
                              onKeyDown={(e) => handleLoginOtpKeyDown(idx, e)}
                              className="w-14 h-16 text-center text-2xl font-black rounded-2xl border-2 border-slate-300 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100 outline-none transition-all bg-slate-50 focus:bg-white text-slate-900"
                            />
                          ))}
                        </div>
                      </div>

                      <button
                        type="submit"
                        suppressHydrationWarning
                        disabled={isLoading}
                        className="w-full py-3.5 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-black text-base shadow-lg shadow-emerald-700/25 transition-all flex items-center justify-center gap-2 min-h-[50px]"
                      >
                        {isLoading ? (
                          <RefreshCw className="w-5 h-5 animate-spin" />
                        ) : (
                          <>
                            <KeyRound className="w-5 h-5" />
                            <span>{authT.verifyLogin}</span>
                          </>
                        )}
                      </button>

                      <div className="text-center">
                        <button
                          type="button"
                          onClick={handleResendLoginOtp}
                          disabled={isLoading}
                          className="text-xs font-bold text-slate-500 hover:text-emerald-700 transition-colors inline-flex items-center gap-1.5"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
                          <span>{authT.resendOtp}</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* TAB 2: REGISTRATION FLOW */}
              {activeTab === "register" && (
                <div className="space-y-4">
                  {regStep === 1 && (
                    <form onSubmit={handleRegSendOtp} className="space-y-3.5">
                      {/* Name */}
                      <div className="space-y-1">
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                          {authT.farmerName} <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative flex items-center">
                          <User className="w-5 h-5 text-slate-400 absolute left-3.5" />
                          <input
                            type="text"
                            name="name"
                            value={regForm.name}
                            onChange={handleRegInputChange}
                            placeholder={authT.namePlaceholder}
                            className="w-full pl-11 pr-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-bold text-slate-900 outline-none transition-all"
                            required
                          />
                        </div>
                      </div>

                      {/* Phone */}
                      <div className="space-y-1">
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                          {authT.mobileNumber} <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative flex items-center">
                          <div className="absolute left-3 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-black text-slate-700 flex items-center gap-1 select-none">
                            <span>+91</span>
                          </div>
                          <input
                            type="tel"
                            name="phone"
                            maxLength={10}
                            value={regForm.phone}
                            onChange={handleRegInputChange}
                            placeholder={authT.mobilePlaceholder}
                            className="w-full pl-16 pr-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-bold text-slate-900 outline-none transition-all"
                            required
                          />
                        </div>
                      </div>

                      {/* State & District */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                            {authT.state}
                          </label>
                          <select
                            name="state"
                            value={regForm.state}
                            onChange={handleRegInputChange}
                            className="w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-xs font-bold text-slate-900 outline-none bg-white"
                          >
                            {statesList.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                            {authT.district} <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            name="district"
                            value={regForm.district}
                            onChange={handleRegInputChange}
                            placeholder={authT.districtPlaceholder}
                            className="w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-xs font-bold text-slate-900 outline-none transition-all"
                            required
                          />
                        </div>
                      </div>

                      {/* Village */}
                      <div className="space-y-1">
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                          {authT.village} <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative flex items-center">
                          <MapPin className="w-4 h-4 text-slate-400 absolute left-3" />
                          <input
                            type="text"
                            name="village"
                            value={regForm.village}
                            onChange={handleRegInputChange}
                            placeholder={authT.villagePlaceholder}
                            className="w-full pl-9 pr-3 py-2.5 rounded-xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-xs font-bold text-slate-900 outline-none transition-all"
                            required
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={isLoading}
                        className="w-full py-3.5 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-black text-sm sm:text-base shadow-lg shadow-emerald-700/25 transition-all flex items-center justify-center gap-2 min-h-[48px] mt-2"
                      >
                        {isLoading ? (
                          <RefreshCw className="w-5 h-5 animate-spin" />
                        ) : (
                          <>
                            <span>{authT.sendOtp}</span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </form>
                  )}

                  {regStep === 2 && (
                    <form onSubmit={handleRegVerify} className="space-y-5">
                      <div className="p-4 rounded-3xl bg-gradient-to-tr from-emerald-50 via-lime-50/60 to-emerald-100/50 border-2 border-emerald-400 text-slate-900 space-y-3 shadow-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
                            SMS Sent to +91 {regForm.phone}
                          </span>
                          <span className="text-xl font-mono font-black text-emerald-950 bg-white px-3 py-1 rounded-xl border border-emerald-400 tracking-wider shadow-xs">
                            {regSimulatedOtp}
                          </span>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-emerald-200/80 gap-2">
                          <p className="text-[11px] text-emerald-800 font-medium">
                            Auto-fill into the 4 boxes below:
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              if (regSimulatedOtp) {
                                setRegOtp(regSimulatedOtp.split(""));
                                setErrorMsg("");
                              }
                            }}
                            className="text-xs font-black text-slate-950 bg-emerald-400 hover:bg-emerald-300 active:scale-95 px-3 py-1.5 rounded-xl border border-emerald-500 shadow-xs flex items-center gap-1 transition-all"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Auto-fill {regSimulatedOtp}</span>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                            {authT.enterOtp}
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setRegStep(1);
                              setRegOtp(["", "", "", ""]);
                              setErrorMsg("");
                            }}
                            className="text-xs text-emerald-700 font-bold hover:underline"
                          >
                            Edit Details
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2.5">
                          {regOtp.map((digit, idx) => (
                            <input
                              key={idx}
                              id={`reg-otp-${idx}`}
                              type="text"
                              inputMode="numeric"
                              maxLength={1}
                              value={digit}
                              onChange={(e) =>
                                handleRegOtpChange(idx, e.target.value)
                              }
                              onKeyDown={(e) => handleRegOtpKeyDown(idx, e)}
                              className="w-14 h-16 text-center text-2xl font-black rounded-2xl border-2 border-slate-300 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100 outline-none transition-all bg-slate-50 focus:bg-white text-slate-900"
                            />
                          ))}
                        </div>
                      </div>

                      <button
                        type="submit"
                        suppressHydrationWarning
                        disabled={isLoading}
                        className="w-full py-3.5 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-black text-base shadow-lg shadow-emerald-700/25 transition-all flex items-center justify-center gap-2 min-h-[50px]"
                      >
                        {isLoading ? (
                          <RefreshCw className="w-5 h-5 animate-spin" />
                        ) : (
                          <>
                            <CheckCircle2 className="w-5 h-5" />
                            <span>{authT.verifyRegister}</span>
                          </>
                        )}
                      </button>

                      <div className="text-center">
                        <button
                          type="button"
                          onClick={handleResendRegOtp}
                          disabled={isLoading}
                          className="text-xs font-bold text-slate-500 hover:text-emerald-700 transition-colors inline-flex items-center gap-1.5"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
                          <span>{authT.resendOtp}</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* Simulation Notice */}
              <p className="text-[11px] text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-200/90 leading-relaxed text-center sm:text-left">
                ℹ️ {authT.demoNotice}
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-white py-3 px-4 text-center text-xs text-slate-500">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-1">
          <span>E-Kisaan Prototype • Smart Irrigation &amp; Predictive Water Management</span>
          <div className="flex items-center gap-2 text-slate-400">
            <span>ಕನ್ನಡ</span> • <span>हिंदी</span> • <span>English</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

