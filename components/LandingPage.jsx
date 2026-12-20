"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Sprout,
  Clock,
  BellRing,
  Globe,
  Menu,
  X,
  UserPlus,
  Radio,
  Cpu,
  CheckCircle2,
  Droplets,
  CloudSun,
  Leaf,
  CalendarClock,
  Send,
  FileSpreadsheet,
  ArrowRight,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { ekisaanApi } from "@/services/api";
import { translations } from "@/utils/translations";
import sarvamPublicCache from "@/utils/sarvam_public_cache.json";

const FEATURE_ASSETS = [
  { image: "/images/landing/feature-sensors.jpg", icon: Radio, bg: "bg-[#E8EDDA]" },
  { image: "/images/landing/feature-weather.jpg", icon: CloudSun, bg: "bg-[#F5EDD5]" },
  { image: "/images/landing/feature-crops.jpg", icon: Leaf, bg: "bg-[#E8EDDA]" },
  { image: "/images/landing/feature-irrigation.jpg", icon: CalendarClock, bg: "bg-[#F5EDD5]" },
  { image: "/images/landing/feature-notifications.jpg", icon: Send, bg: "bg-[#E8EDDA]" },
  { image: "/images/landing/feature-reports.jpg", icon: FileSpreadsheet, bg: "bg-[#F5EDD5]" },
];

const STEP_ICONS = [UserPlus, Radio, Cpu, BellRing];

export default function LandingPage() {
  const { language, setLanguage, farmer } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const l =
    sarvamPublicCache?.[language]?.landing ||
    (translations[language] || translations.en).landing;
  const isLoggedIn = Boolean(
    farmer?.isLoggedIn &&
      ekisaanApi.getToken() &&
      !ekisaanApi.getToken().startsWith("local_session_")
  );

  const navLinks = [
    { href: "#product", label: l.navProduct },
    { href: "#benefits", label: l.navBenefits },
    { href: "#how-it-works", label: l.navHowItWorks },
    { href: "#resources", label: l.navResources },
  ];

  const langOptions = [
    { code: "en", label: "English" },
    { code: "hi", label: "हिन्दी" },
    { code: "kn", label: "ಕನ್ನಡ" },
  ];

  return (
    <div className="min-h-screen bg-[#F8F5EB] text-[#17251C] overflow-x-hidden">
      {/* Top Navigation */}
      <header className="sticky top-0 z-50 bg-[#073D28] text-[#F8F5EB] border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#86B94F] rounded-lg px-1">
            <div className="w-9 h-9 rounded-xl bg-[#052E20] border border-[#86B94F]/40 flex items-center justify-center">
              <Sprout className="w-5 h-5 text-[#86B94F]" />
            </div>
            <span className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-[#F8F5EB]">
              E-Kisaan
            </span>
          </Link>

          <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-[#F8F5EB]/90 hover:text-[#86B94F] transition-colors py-2"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <div className="inline-flex items-center rounded-full bg-[#052E20] border border-white/15 p-1">
              {langOptions.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLanguage(opt.code)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors min-h-[34px] ${
                    language === opt.code
                      ? "bg-[#86B94F] text-[#052E20]"
                      : "text-[#F8F5EB]/80 hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <Link
              href={isLoggedIn ? "/dashboard" : "/login"}
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-full border border-[#F8F5EB]/40 text-sm font-semibold text-[#F8F5EB] hover:bg-[#F8F5EB] hover:text-[#073D28] transition-colors min-h-[44px]"
            >
              {isLoggedIn ? l.goToDashboard : l.signIn}
            </Link>
          </div>

          <button
            type="button"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-2.5 rounded-xl border border-white/20 text-[#F8F5EB] min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-[#052E20] border-t border-white/10 px-4 py-4 space-y-3">
            <div className="flex flex-col space-y-1">
              {navLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2.5 px-3 rounded-xl text-sm font-medium text-[#F8F5EB] hover:bg-white/10 min-h-[44px] flex items-center"
                >
                  {item.label}
                </a>
              ))}
            </div>

            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-2">
              {langOptions.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLanguage(opt.code)}
                  className={`px-3.5 py-2 rounded-full text-xs font-semibold min-h-[44px] ${
                    language === opt.code
                      ? "bg-[#86B94F] text-[#052E20]"
                      : "bg-white/10 text-[#F8F5EB]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <Link
              href={isLoggedIn ? "/dashboard" : "/login"}
              onClick={() => setMobileMenuOpen(false)}
              className="w-full inline-flex items-center justify-center px-5 py-3 rounded-full border border-[#F8F5EB]/40 text-sm font-semibold text-[#F8F5EB] min-h-[44px]"
            >
              {isLoggedIn ? l.goToDashboard : l.signIn}
            </Link>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative bg-[#073D28] text-[#F8F5EB] overflow-hidden">
        <div className="relative min-h-[500px] sm:min-h-[560px] lg:min-h-[620px] flex items-center">
          <Image
            src="/images/landing/hero-fields.jpg"
            alt="Lush green agricultural fields at golden hour"
            fill
            priority
            sizes="100vw"
            className="object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#052E20]/90 via-[#073D28]/75 to-[#052E20]/50" />

          {/* Subtle Topographic Contour Lines (Upper Right) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 400 260"
            className="pointer-events-none absolute top-0 right-0 w-72 sm:w-96 opacity-20 text-[#F8F5EB]"
            fill="none"
          >
            <path d="M120 -20 C180 40, 260 20, 320 90 C360 135, 390 130, 420 170" stroke="currentColor" strokeWidth="1.2" />
            <path d="M160 -20 C210 35, 290 15, 345 75 C380 115, 405 110, 430 140" stroke="currentColor" strokeWidth="1.2" />
            <path d="M205 -20 C250 25, 315 10, 365 60 C395 90, 415 85, 440 110" stroke="currentColor" strokeWidth="1.2" />
            <path d="M80 -20 C145 55, 235 45, 295 115 C340 165, 380 165, 420 205" stroke="currentColor" strokeWidth="1" />
          </svg>

          <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-14 pb-28 sm:pt-20 sm:pb-32">
            <div className="max-w-2xl space-y-6">
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-bold leading-[1.12] tracking-tight text-[#F8F5EB]">
                {l.heroTitle}
              </h1>
              <p className="text-base sm:text-xl text-[#F8F5EB]/90 leading-relaxed max-w-xl">
                {l.heroSubtitle}
              </p>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-2">
                <Link
                  href={isLoggedIn ? "/dashboard" : "/register"}
                  className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#86B94F] hover:bg-[#77aa42] text-[#052E20] font-bold text-sm sm:text-base transition-colors min-h-[48px] shadow-md"
                >
                  <span>{isLoggedIn ? l.goToDashboard : l.heroPrimaryCta}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center justify-center px-7 py-3.5 rounded-full border border-[#F8F5EB]/55 text-[#F8F5EB] hover:bg-[#F8F5EB]/10 font-semibold text-sm sm:text-base transition-colors min-h-[48px]"
                >
                  {l.heroSecondaryCta}
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Floating Highlights Card */}
      <section aria-label="Key Highlights" className="relative z-20 max-w-6xl mx-auto px-4 sm:px-6 -mt-14 sm:-mt-16">
        <div className="bg-[#F8F5EB] rounded-3xl border border-[#073D28]/10 shadow-lg p-6 sm:p-8 grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#073D28]/15">
          {[Clock, BellRing, Globe].map((Icon, idx) => {
            const item = l.highlights[idx];
            return (
              <div
                key={item.title}
                className="flex items-start gap-4 py-4 md:py-1 md:px-6 first:pt-1 last:pb-1 first:md:pl-2 last:md:pr-2"
              >
                <div className="w-12 h-12 rounded-2xl border-2 border-[#073D28]/25 bg-[#E8EDDA] text-[#073D28] flex items-center justify-center shrink-0">
                  <Icon className="w-6 h-6" strokeWidth={1.75} />
                </div>
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#17251C]">{item.title}</h2>
                  <p className="text-sm text-[#17251C]/75 mt-1 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Product Features Section */}
      <section id="product" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="text-center max-w-2xl mx-auto space-y-3 mb-12 sm:mb-16">
          <p className="text-xs font-bold tracking-[0.2em] uppercase text-[#073D28]">
            {l.productLabel}
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#17251C]">
            {l.productHeading}
          </h2>
          <p className="text-base text-[#17251C]/75">{l.productDesc}</p>
        </div>

        <div className="space-y-8">
          {l.features.map((feat, idx) => {
            const asset = FEATURE_ASSETS[idx];
            const Icon = asset.icon;
            const imageFirst = idx % 2 === 0;
            return (
              <div
                key={feat.title}
                className={`${asset.bg} rounded-3xl border border-[#073D28]/10 overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-center`}
              >
                <div
                  className={`relative h-60 sm:h-72 lg:h-80 lg:col-span-6 ${
                    imageFirst ? "lg:order-1" : "lg:order-2"
                  }`}
                >
                  <Image
                    src={asset.image}
                    alt={feat.title}
                    fill
                    sizes="(max-width: 1024px) 100vw, 50vw"
                    className="object-cover"
                  />
                </div>
                <div
                  className={`p-7 sm:p-10 lg:p-12 lg:col-span-6 space-y-4 ${
                    imageFirst ? "lg:order-2" : "lg:order-1"
                  }`}
                >
                  <div className="w-11 h-11 rounded-2xl bg-[#073D28] text-[#F8F5EB] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-serif text-2xl sm:text-3xl font-bold text-[#17251C]">
                    {feat.title}
                  </h3>
                  <p className="text-sm sm:text-base text-[#17251C]/80 leading-relaxed">
                    {feat.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="bg-[#E8EDDA]/60 border-y border-[#073D28]/10 py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto space-y-3 mb-12">
            <p className="text-xs font-bold tracking-[0.2em] uppercase text-[#073D28]">
              {l.howLabel}
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#17251C]">
              {l.howHeading}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {l.steps.map((step, idx) => {
              const Icon = STEP_ICONS[idx];
              return (
                <div
                  key={step.title}
                  className="bg-[#F8F5EB] rounded-3xl p-6 border border-[#073D28]/10 shadow-sm flex flex-col gap-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-2xl bg-[#073D28] text-[#F8F5EB] flex items-center justify-center">
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className="font-serif text-2xl font-bold text-[#073D28]/35">
                      0{idx + 1}
                    </span>
                  </div>
                  <h3 className="font-serif text-xl font-bold text-[#17251C] leading-snug">
                    {step.title}
                  </h3>
                  <p className="text-sm text-[#17251C]/75 leading-relaxed">{step.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Benefits Section */}
      <section id="benefits" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="text-center max-w-2xl mx-auto space-y-3 mb-12">
          <p className="text-xs font-bold tracking-[0.2em] uppercase text-[#073D28]">
            {l.benefitsLabel}
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#17251C]">
            {l.benefitsHeading}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {l.benefits.map((b) => (
            <div
              key={b.title}
              className="bg-[#F5EDD5]/65 rounded-3xl p-6 border border-[#073D28]/10 flex items-start gap-4"
            >
              <CheckCircle2 className="w-6 h-6 text-[#073D28] shrink-0 mt-0.5" />
              <div>
                <h3 className="font-serif text-lg font-bold text-[#17251C]">{b.title}</h3>
                <p className="text-sm text-[#17251C]/75 mt-1 leading-relaxed">{b.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-[#073D28] text-[#F8F5EB] py-16 sm:py-20 relative overflow-hidden">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-6 relative z-10">
          <Droplets className="w-10 h-10 text-[#86B94F] mx-auto" />
          <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight">
            {l.ctaHeading}
          </h2>
          <div>
            <Link
              href={isLoggedIn ? "/dashboard" : "/register"}
              className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full bg-[#86B94F] hover:bg-[#77aa42] text-[#052E20] font-bold text-base transition-colors min-h-[48px] shadow-md"
            >
              <span>{isLoggedIn ? l.goToDashboard : l.ctaButton}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer id="resources" className="bg-[#052E20] text-[#F8F5EB]/85 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Sprout className="w-5 h-5 text-[#86B94F]" />
              <span className="font-serif text-xl font-bold text-[#F8F5EB]">E-Kisaan</span>
            </div>
            <p className="text-sm text-[#F8F5EB]/70 leading-relaxed max-w-sm">
              {l.footerDesc}
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#86B94F]">
              {l.footerProduct}
            </h3>
            <ul className="space-y-2 text-sm">
              {navLinks.map((item) => (
                <li key={item.href}>
                  <a href={item.href} className="hover:text-[#86B94F] transition-colors">
                    {item.label}
                  </a>
                </li>
              ))}
              <li>
                <Link href="/login" className="hover:text-[#86B94F] transition-colors">
                  {l.signIn}
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#86B94F]">
              {l.footerLanguage}
            </h3>
            <div className="flex flex-wrap gap-2">
              {langOptions.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLanguage(opt.code)}
                  className={`px-3.5 py-2 rounded-full text-xs font-semibold min-h-[40px] border transition-colors ${
                    language === opt.code
                      ? "bg-[#86B94F] text-[#052E20] border-[#86B94F]"
                      : "border-white/20 text-[#F8F5EB] hover:border-[#86B94F]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 py-5 px-4 text-center text-xs text-[#F8F5EB]/60">
          {l.copyright}
        </div>
      </footer>
    </div>
  );
}
