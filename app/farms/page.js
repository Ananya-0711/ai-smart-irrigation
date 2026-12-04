"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Tractor,
  Plus,
  MapPin,
  Droplets,
  Layers,
  X,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Trash2,
  Sun,
  CloudRain,
  RefreshCw,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { ekisaanApi } from "@/services/api";

export default function FarmsPage() {
  const { farms, addFarm, deleteFarm, fields, farmer, activeFieldId } = useApp();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [weatherBadge, setWeatherBadge] = useState(null);
  const [refreshingSensors, setRefreshingSensors] = useState(false);

  useEffect(() => {
    const targetField = activeFieldId || fields?.[0]?.id || "FIELD_01";
    ekisaanApi.getWeatherByField(targetField).then((data) => {
      if (data) setWeatherBadge(data);
    });
  }, [activeFieldId, fields]);

  const handleRefreshSensors = async () => {
    setRefreshingSensors(true);
    try {
      const res = await ekisaanApi.refreshSensors();
      setSuccessMsg(`Refreshed ${res?.count ?? 0} sensor nodes from live telemetry.`);
      setTimeout(() => setSuccessMsg(""), 3500);
    } catch (err) {
      setErrorMsg("Could not reach sensor refresh endpoint.");
    } finally {
      setRefreshingSensors(false);
    }
  };

  const [formData, setFormData] = useState({
    name: "",
    location: farmer.village ? `${farmer.village}, ${farmer.district}` : "Dharwad, Karnataka",
    totalArea: "",
    areaUnit: "acres",
    waterSource: "Borewell + Rainwater Pond",
    irrigationType: "Drip Irrigation & Micro-Sprinkler",
  });

  const waterSources = [
    "Borewell + Rainwater Pond",
    "Deep Borewell (Solar Pumped)",
    "Canal Irrigation",
    "Open Well / Farm Pond",
    "River Lift Irrigation",
  ];

  const irrigationTypes = [
    "Drip Irrigation (Subsurface & Surface)",
    "Micro-Sprinkler",
    "Furrow & Basin Irrigation",
    "Combined Drip & Rain Guns",
  ];

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setErrorMsg("");
  };

  const handleDeleteFarm = (farmId, farmName) => {
    if (typeof window !== "undefined") {
      const confirmed = window.confirm(
        `Are you sure you want to remove farm "${farmName}"? Associated fields will be unassigned or removed.`
      );
      if (confirmed) {
        deleteFarm(farmId);
        setSuccessMsg(`Farm "${farmName}" deleted successfully.`);
        setTimeout(() => setSuccessMsg(""), 3500);
      }
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setErrorMsg("");

    if (!formData.name.trim()) {
      setErrorMsg("Please enter a farm name.");
      return;
    }

    if (!formData.totalArea || Number(formData.totalArea) <= 0) {
      setErrorMsg("Please enter a valid farm acreage greater than 0.");
      return;
    }

    addFarm({
      ...formData,
      name: formData.name.trim(),
      totalArea: Number(formData.totalArea),
    });

    setSuccessMsg(`Farm "${formData.name.trim()}" successfully registered!`);
    setIsModalOpen(false);
    setFormData({
      name: "",
      location: farmer.village ? `${farmer.village}, ${farmer.district}` : "Dharwad, Karnataka",
      totalArea: "",
      areaUnit: "acres",
      waterSource: "Borewell + Rainwater Pond",
      irrigationType: "Drip Irrigation & Micro-Sprinkler",
    });

    setTimeout(() => setSuccessMsg(""), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
              <Tractor className="w-5 h-5 text-emerald-700" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                My Farms & Estates
              </h1>
              <p className="text-xs text-slate-500">
                Manage your parent agricultural landholdings, water sources, and pumps.
              </p>
            </div>
          </div>
        </div>

        {/* Weather Badge, Refresh Sensors & Add Farm Button */}
        <div className="flex flex-wrap items-center gap-2.5 self-stretch sm:self-auto">
          {weatherBadge && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-sky-50 border border-sky-200 text-sky-900 flex items-center gap-2 text-xs font-bold">
              {Number(weatherBadge.rain_probability) >= 50 ? (
                <CloudRain className="w-4 h-4 text-sky-600 shrink-0" />
              ) : (
                <Sun className="w-4 h-4 text-amber-500 shrink-0" />
              )}
              <span>
                {weatherBadge.temperature}°C • {weatherBadge.rain_probability}% Rain
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={handleRefreshSensors}
            disabled={refreshingSensors}
            className="px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs sm:text-sm active:scale-95 transition-all flex items-center gap-2 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${refreshingSensors ? "animate-spin" : ""}`} />
            <span>Refresh Sensors</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsModalOpen(true);
              setErrorMsg("");
            }}
            className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm shadow-md shadow-emerald-700/20 active:scale-95 transition-all flex items-center gap-2 shrink-0 justify-center"
          >
            <Plus className="w-5 h-5 stroke-[2.5]" />
            <span>Add New Farm</span>
          </button>
        </div>
      </div>

      {/* Success Notification */}
      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-bold flex items-center gap-2.5 animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Farms List */}
      <div className="space-y-5">
        {farms.map((farm) => {
          const farmFields = fields.filter(
            (f) => f.farmId === farm.id || !f.farmId
          );
          return (
            <div
              key={farm.id}
              className="bg-white rounded-3xl p-6 sm:p-7 border-2 border-slate-200 hover:border-emerald-300 transition-all shadow-xs space-y-5"
            >
              {/* Farm Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-900 flex items-center justify-center font-black">
                    <Tractor className="w-6 h-6 text-emerald-700" />
                  </div>
                  <div>
                    <h3 className="text-lg sm:text-xl font-black text-slate-900 leading-snug">
                      {farm.name}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{farm.location}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-black px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                    {farm.totalArea} {farm.areaUnit || "Acres"} Total
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteFarm(farm.id, farm.name)}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                    title="Remove farm"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Water & Irrigation Infrastructure Attributes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider flex items-center gap-1">
                    <Droplets className="w-3.5 h-3.5 text-sky-600" />
                    Primary Water Source
                  </span>
                  <p className="font-bold text-slate-800">
                    {farm.waterSource || "Borewell + Rainwater Pond"}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    Irrigation System
                  </span>
                  <p className="font-bold text-slate-800">
                    {farm.irrigationType || "Drip Irrigation"}
                  </p>
                </div>
              </div>

              {/* Sub-Fields inside this Farm */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-black text-slate-700 uppercase tracking-wider text-[11px]">
                    Registered Fields Under This Farm ({farmFields.length})
                  </span>
                  <Link
                    href="/fields"
                    className="font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 hover:underline"
                  >
                    <span>Manage Fields</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {farmFields.map((f) => (
                    <div
                      key={f.id}
                      className="p-3 rounded-2xl bg-slate-50/70 border border-slate-200 flex items-center justify-between"
                    >
                      <div>
                        <span className="font-bold text-slate-900 text-xs block">
                          {f.name}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {f.cropType} • {f.area} {f.areaUnit}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-emerald-800">
                        {f.soilType?.split("(")[0]}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal: Add New Farm */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsModalOpen(false)}
          />

          <div className="relative bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl border border-slate-200 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900">
                  Add Agricultural Farm
                </h2>
                <p className="text-xs text-slate-500">
                  Register landholding name, location, and irrigation setup.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="mt-4 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                  Farm Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleInputChange}
                  placeholder="e.g. Sri Siddharoodha Krishi Farm"
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                    Total Area <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    name="totalArea"
                    value={formData.totalArea}
                    onChange={handleInputChange}
                    placeholder="e.g. 7.5"
                    className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                    Unit
                  </label>
                  <select
                    name="areaUnit"
                    value={formData.areaUnit}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none bg-white"
                  >
                    <option value="acres">Acres</option>
                    <option value="hectares">Hectares</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                  Location / Village <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  name="location"
                  value={formData.location}
                  onChange={handleInputChange}
                  placeholder="e.g. Hebballi Village, Dharwad"
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                  Water Source
                </label>
                <select
                  name="waterSource"
                  value={formData.waterSource}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none bg-white"
                >
                  {waterSources.map((ws) => (
                    <option key={ws} value={ws}>
                      {ws}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                  Irrigation Infrastructure
                </label>
                <select
                  name="irrigationType"
                  value={formData.irrigationType}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none bg-white"
                >
                  {irrigationTypes.map((it) => (
                    <option key={it} value={it}>
                      {it}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-3 rounded-2xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-black text-xs shadow-md shadow-emerald-700/20 flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>Save Farm</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
