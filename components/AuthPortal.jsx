"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sprout,
  Phone,
  Lock,
  Eye,
  EyeOff,
  User,
  Mail,
  Globe,
  ArrowLeft,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { translations } from "@/utils/translations";
import sarvamPublicCache from "@/utils/sarvam_public_cache.json";

export default function AuthPortal({ initialTab = "login" }) {
  const router = useRouter();
  const { language, setLanguage, login, register } = useApp();
  const staticLang = translations[language] || translations.en;
  const cachedLang = sarvamPublicCache?.[language] || {};
  const authT = cachedLang.authUI || staticLang.authUI;
  const landingT = cachedLang.landing || staticLang.landing;

  const isRegister = initialTab === "register";

  // Form states
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [prefLang, setPrefLang] = useState(language || "en");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (language) setPrefLang(language);
  }, [language]);

  const cleanPhone = (val) => String(val || "").replace(/\D/g, "").slice(-10);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    const digits = cleanPhone(phone);
    if (digits.length !== 10) {
      setErrorMsg("Please enter a valid 10-digit mobile number.");
      return;
    }
    if (!password || password.length < 8) {
      setErrorMsg("Password must be at least 8 characters long.");
      return;
    }

    if (isRegister) {
      if (!name.trim()) {
        setErrorMsg("Please enter your full name.");
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg("Passwords do not match.");
        return;
      }
    }

    setLoading(true);
    try {
      const res = isRegister
        ? await register({
            name: name.trim(),
            phone: digits,
            email: email.trim() || null,
            password,
            preferredLanguage: prefLang,
          })
        : await login(digits, password);

      if (res?.success) {
        router.push("/dashboard");
      } else {
        setErrorMsg(res?.error || "Authentication failed. Please try again.");
      }
    } catch (err) {
      setErrorMsg(err?.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F5EB] text-[#17251C] relative flex flex-col justify-between overflow-hidden">
      {/* Subtle Topographic & Botanical Background Accents */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 300"
        className="pointer-events-none fixed top-0 right-0 w-72 sm:w-[420px] text-[#073D28]/10"
        fill="none"
      >
        <path d="M90 -10 C150 50, 240 40, 310 110 C355 155, 390 150, 420 190" stroke="currentColor" strokeWidth="1.2" />
        <path d="M140 -10 C195 45, 280 30, 345 95 C385 135, 405 130, 430 160" stroke="currentColor" strokeWidth="1.2" />
        <path d="M195 -10 C245 35, 315 20, 375 75 C405 105, 420 100, 440 125" stroke="currentColor" strokeWidth="1" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 300 240"
        className="pointer-events-none fixed bottom-0 left-0 w-56 sm:w-80 text-[#86B94F]/15"
        fill="none"
      >
        <path d="M-20 220 C40 160, 110 175, 165 115 C200 75, 215 35, 240 -10" stroke="currentColor" strokeWidth="1.5" />
        <path d="M-10 250 C60 190, 140 205, 195 145 C230 105, 250 65, 275 15" stroke="currentColor" strokeWidth="1.2" />
      </svg>

      {/* Top Bar */}
      <header className="relative z-10 max-w-6xl mx-auto w-full px-4 sm:px-6 pt-5 flex items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#073D28] hover:text-[#052E20] py-2 px-2 rounded-xl min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{authT.backToHome}</span>
        </Link>

        <div className="inline-flex items-center rounded-full bg-[#E8EDDA] border border-[#073D28]/15 p-1">
          {[
            { code: "en", label: "EN" },
            { code: "hi", label: "हिं" },
            { code: "kn", label: "ಕ" },
          ].map((opt) => (
            <button
              key={opt.code}
              type="button"
              onClick={() => setLanguage(opt.code)}
              className={`px-3 py-1 rounded-full text-xs font-bold min-h-[34px] transition-colors ${
                language === opt.code
                  ? "bg-[#073D28] text-[#F8F5EB]"
                  : "text-[#073D28] hover:bg-white/60"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </header>

      {/* Centered Auth Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#073D28]/12 shadow-xl p-6 sm:p-9 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-[#073D28] text-[#86B94F] flex items-center justify-center mx-auto shadow-sm">
              <Sprout className="w-6 h-6" />
            </div>
            <h1 className="font-serif text-3xl font-bold text-[#17251C]">
              {isRegister ? authT.createHeading : authT.signInHeading}
            </h1>
            <p className="text-sm text-[#17251C]/70">
              {isRegister ? authT.createSub : authT.signInSub}
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-medium"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#17251C]/80">{authT.fullName}</span>
                <div className="relative">
                  <User className="w-4 h-4 text-[#073D28]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={authT.fullNamePlaceholder}
                    className="w-full pl-10 pr-4 py-3 rounded-2xl border border-[#073D28]/20 bg-[#F8F5EB]/50 text-sm text-[#17251C] focus:outline-none focus:ring-2 focus:ring-[#073D28] min-h-[44px]"
                  />
                </div>
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#17251C]/80">{authT.mobileNumber}</span>
              <div className="relative">
                <Phone className="w-4 h-4 text-[#073D28]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  inputMode="numeric"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={authT.mobilePlaceholder}
                  className="w-full pl-10 pr-4 py-3 rounded-2xl border border-[#073D28]/20 bg-[#F8F5EB]/50 text-sm text-[#17251C] focus:outline-none focus:ring-2 focus:ring-[#073D28] min-h-[44px]"
                />
              </div>
            </label>

            {isRegister && (
              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#17251C]/80">{authT.emailOptional}</span>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#073D28]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={authT.emailPlaceholder}
                    className="w-full pl-10 pr-4 py-3 rounded-2xl border border-[#073D28]/20 bg-[#F8F5EB]/50 text-sm text-[#17251C] focus:outline-none focus:ring-2 focus:ring-[#073D28] min-h-[44px]"
                  />
                </div>
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[#17251C]/80">{authT.password}</span>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#073D28]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={authT.passwordPlaceholder}
                  className="w-full pl-10 pr-11 py-3 rounded-2xl border border-[#073D28]/20 bg-[#F8F5EB]/50 text-sm text-[#17251C] focus:outline-none focus:ring-2 focus:ring-[#073D28] min-h-[44px]"
                />
                <button
                  type="button"
                  aria-label={showPassword ? authT.hidePassword : authT.showPassword}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#073D28]/70 hover:text-[#073D28] min-w-[36px] min-h-[36px] flex items-center justify-center"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {isRegister && (
                <p className="text-[11px] text-[#17251C]/60">{authT.passwordHint}</p>
              )}
            </label>

            {isRegister && (
              <>
                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-[#17251C]/80">{authT.confirmPassword}</span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#073D28]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showConfirm ? "text" : "password"}
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={authT.confirmPasswordPlaceholder}
                      className="w-full pl-10 pr-11 py-3 rounded-2xl border border-[#073D28]/20 bg-[#F8F5EB]/50 text-sm text-[#17251C] focus:outline-none focus:ring-2 focus:ring-[#073D28] min-h-[44px]"
                    />
                    <button
                      type="button"
                      aria-label={showConfirm ? authT.hidePassword : authT.showPassword}
                      onClick={() => setShowConfirm((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#073D28]/70 hover:text-[#073D28] min-w-[36px] min-h-[36px] flex items-center justify-center"
                    >
                      {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-[#17251C]/80">{authT.preferredLanguage}</span>
                  <div className="relative">
                    <Globe className="w-4 h-4 text-[#073D28]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <select
                      value={prefLang}
                      onChange={(e) => setPrefLang(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 rounded-2xl border border-[#073D28]/20 bg-[#F8F5EB]/50 text-sm text-[#17251C] focus:outline-none focus:ring-2 focus:ring-[#073D28] min-h-[44px]"
                    >
                      <option value="en">English</option>
                      <option value="hi">हिन्दी (Hindi)</option>
                      <option value="kn">ಕನ್ನಡ (Kannada)</option>
                    </select>
                  </div>
                </label>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-6 rounded-full bg-[#073D28] hover:bg-[#052E20] text-[#F8F5EB] font-bold text-sm sm:text-base transition-colors flex items-center justify-center gap-2 min-h-[48px] disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {loading
                  ? isRegister
                    ? authT.creatingBtn
                    : authT.signingInBtn
                  : isRegister
                  ? authT.createBtn
                  : authT.signInBtn}
              </span>
            </button>
          </form>

          <div className="pt-2 text-center border-t border-[#073D28]/10">
            <Link
              href={isRegister ? "/login" : "/register"}
              className="inline-flex items-center justify-center text-sm font-semibold text-[#073D28] hover:text-[#052E20] underline underline-offset-4 py-2 min-h-[44px]"
            >
              {isRegister ? authT.alreadyHaveLink : authT.createNewLink}
            </Link>
          </div>
        </div>
      </main>

      <footer className="relative z-10 py-4 text-center text-xs text-[#17251C]/60">
        {landingT.copyright}
      </footer>
    </div>
  );
}
