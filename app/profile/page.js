"use client";

import { useState } from "react";
import {
  User,
  Phone,
  MapPin,
  Languages,
  CheckCircle2,
  Save,
  RotateCcw,
  Sparkles,
  Building,
} from "lucide-react";
import { useApp } from "@/context/AppContext";

export default function ProfilePage() {
  const { farmer, updateFarmer, language, setLanguage, t } = useApp();

  const [formData, setFormData] = useState({
    name: farmer.name || "",
    phone: farmer.phone || "",
    village: farmer.village || "",
    district: farmer.district || "",
    state: farmer.state || "Karnataka",
  });

  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setSavedSuccess(false);
  };

  const handleSave = (e) => {
    e.preventDefault();
    updateFarmer(formData);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleResetToDemo = () => {
    const demoData = {
      name: "Mallikarjun Patil",
      phone: "9876543210",
      village: "Hebballi",
      district: "Dharwad",
      state: "Karnataka",
    };
    setFormData(demoData);
    updateFarmer(demoData);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const languagesList = [
    { code: "kn", label: "ಕನ್ನಡ", sub: "Kannada" },
    { code: "hi", label: "हिंदी", sub: "Hindi" },
    { code: "en", label: "English", sub: "English" },
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Profile Header */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-emerald-600 to-green-500 text-white font-black text-2xl flex items-center justify-center shadow-md shadow-emerald-700/20 ring-4 ring-emerald-100 shrink-0">
            {formData.name ? formData.name.charAt(0) : "K"}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                {formData.name || "Farmer Profile"}
              </h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                Verified Farmer
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 flex items-center gap-1.5 font-medium">
              <MapPin className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {formData.village ? `${formData.village}, ${formData.district}` : "Hebballi, Dharwad"}
              </span>
              <span>•</span>
              <span>+91 {formData.phone || "9876543210"}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleResetToDemo}
          className="text-xs font-bold text-slate-500 hover:text-emerald-700 p-2 rounded-xl border border-slate-200 hover:bg-slate-50 transition-colors flex items-center gap-1.5 self-end sm:self-center"
          title="Reset to default demo data"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Demo Farmer</span>
        </button>
      </div>

      {/* Edit Form */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-lg font-black text-slate-900">
            Edit Farmer Details
          </h2>
          <p className="text-xs text-slate-500">
            Changes are saved to your device immediately and update your dashboard greeting and recommendations.
          </p>
        </div>

        {savedSuccess && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-semibold flex items-center gap-2.5 animate-in fade-in">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>Profile successfully updated and saved locally!</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Farmer Name */}
            <div className="space-y-1.5 sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Farmer Full Name
              </label>
              <div className="relative flex items-center">
                <User className="w-5 h-5 text-slate-400 absolute left-3.5" />
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="e.g. Ramesh Kumar"
                  className="w-full pl-11 pr-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-bold text-slate-900 outline-none transition-all"
                  required
                />
              </div>
            </div>

            {/* Mobile Number */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Mobile Number
              </label>
              <div className="relative flex items-center">
                <Phone className="w-5 h-5 text-slate-400 absolute left-3.5" />
                <input
                  type="tel"
                  name="phone"
                  maxLength={10}
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="9876543210"
                  className="w-full pl-11 pr-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-bold text-slate-900 outline-none transition-all"
                  required
                />
              </div>
            </div>

            {/* State */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                State
              </label>
              <input
                type="text"
                name="state"
                value={formData.state}
                onChange={handleChange}
                className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none transition-all"
                required
              />
            </div>

            {/* District */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                District
              </label>
              <div className="relative flex items-center">
                <Building className="w-5 h-5 text-slate-400 absolute left-3.5" />
                <input
                  type="text"
                  name="district"
                  value={formData.district}
                  onChange={handleChange}
                  placeholder="e.g. Dharwad"
                  className="w-full pl-11 pr-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none transition-all"
                  required
                />
              </div>
            </div>

            {/* Village */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Village / Town
              </label>
              <div className="relative flex items-center">
                <MapPin className="w-5 h-5 text-slate-400 absolute left-3.5" />
                <input
                  type="text"
                  name="village"
                  value={formData.village}
                  onChange={handleChange}
                  placeholder="e.g. Hebballi"
                  className="w-full pl-11 pr-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none transition-all"
                  required
                />
              </div>
            </div>
          </div>

          {/* Preferred Language Buttons */}
          <div className="space-y-2 pt-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
              Preferred Language
            </label>
            <div className="grid grid-cols-3 gap-2">
              {languagesList.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLanguage(l.code)}
                  className={`py-2.5 px-3 rounded-xl border-2 text-xs font-bold flex flex-col items-center transition-all ${
                    language === l.code
                      ? "border-emerald-600 bg-emerald-50 text-emerald-900 shadow-xs"
                      : "border-slate-200 hover:border-slate-300 text-slate-700"
                  }`}
                >
                  <span className="text-sm">{l.label}</span>
                  <span className="text-[10px] text-slate-500">{l.sub}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Save Button */}
          <div className="pt-3">
            <button
              type="submit"
              className="w-full sm:w-auto px-8 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-black text-sm shadow-md shadow-emerald-700/25 transition-all flex items-center justify-center gap-2 min-h-[48px]"
            >
              <Save className="w-4 h-4" />
              <span>Save Profile Changes</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

