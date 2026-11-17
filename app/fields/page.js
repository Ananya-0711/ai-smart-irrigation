"use client";

import { useState } from "react";
import {
  Layers,
  Plus,
  Sprout,
  Calendar,
  X,
  CheckCircle2,
  Sparkles,
  Info,
  Radio,
  MapPin,
  Building,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import FieldCard from "@/components/FieldCard";

export default function FieldsPage() {
  const { fields, addField, sensors, farmer, t } = useApp();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [formData, setFormData] = useState({
    name: "",
    area: "",
    areaUnit: "acres",
    latitude: "15.4589",
    longitude: "75.0078",
    soilType: "Black Cotton Soil (Deep Clay)",
    cropType: "Bt Cotton",
    variety: "",
    sowingDate: new Date().toISOString().split("T")[0],
    growthStage: "Vegetative Stage",
    expectedHarvestDate: "",
    sensors: [],
  });

  const soilTypes = [
    "Black Cotton Soil (Deep Clay)",
    "Red Sandy Loam",
    "Alluvial Silt Loam",
    "Clay Loam (Medium Drainage)",
    "Laterite Soil",
  ];

  const cropTypes = [
    "Bt Cotton",
    "Groundnut",
    "Sugarcane",
    "Wheat",
    "Maize",
    "Soybean",
    "Paddy (Rice)",
    "Tomato / Vegetables",
    "Onion",
  ];

  const growthStages = [
    "Germination & Seedling",
    "Vegetative Stage",
    "Flowering & Pod / Boll Formation",
    "Grain / Boll Filling",
    "Maturity & Ripening",
  ];

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setErrorMsg("");
  };

  const handleSensorToggle = (sensorId) => {
    setFormData((prev) => {
      const exists = prev.sensors.includes(sensorId);
      return {
        ...prev,
        sensors: exists
          ? prev.sensors.filter((id) => id !== sensorId)
          : [...prev.sensors, sensorId],
      };
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setErrorMsg("");

    if (!formData.name.trim()) {
      setErrorMsg("Please enter a field name.");
      return;
    }

    if (!formData.area || Number(formData.area) <= 0) {
      setErrorMsg("Please enter a valid field area greater than 0.");
      return;
    }

    const created = addField({
      ...formData,
      name: formData.name.trim(),
      area: Number(formData.area),
    });

    setSuccessMsg(`Field "${created.name}" registered successfully!`);
    setIsModalOpen(false);
    setFormData({
      name: "",
      area: "",
      areaUnit: "acres",
      soilType: "Black Cotton Soil (Deep Clay)",
      cropType: "Bt Cotton",
      variety: "",
      sowingDate: new Date().toISOString().split("T")[0],
      growthStage: "Vegetative Stage",
      expectedHarvestDate: "",
      sensors: [],
    });

    setTimeout(() => setSuccessMsg(""), 4000);
  };

  const totalArea = fields.reduce((acc, f) => acc + (Number(f.area) || 0), 0);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
              <Layers className="w-5 h-5 text-emerald-700" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                My Fields & Crop Management
              </h1>
              <p className="text-xs text-slate-500">
                Register multiple farm blocks with soil types, crops, and IoT moisture probes.
              </p>
            </div>
          </div>
        </div>

        {/* Register Field Button */}
        <button
          type="button"
          onClick={() => {
            setIsModalOpen(true);
            setErrorMsg("");
          }}
          className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm shadow-md shadow-emerald-700/20 active:scale-95 transition-all flex items-center gap-2 shrink-0 self-stretch sm:self-auto justify-center"
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
          <span>Register New Field</span>
        </button>
      </div>

      {/* Success Notification */}
      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-bold flex items-center gap-2.5 animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Summary Stat Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Total Fields
          </span>
          <span className="text-2xl font-black text-slate-900 mt-0.5 block">
            {fields.length} Blocks
          </span>
          <span className="text-[11px] text-slate-500 font-medium mt-1 block">
            {farmer.village ? `${farmer.village}, ${farmer.district}` : "Dharwad, Karnataka"}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 block">
            Total Farm Acreage
          </span>
          <span className="text-2xl font-black text-emerald-700 mt-0.5 block">
            {totalArea.toFixed(1)} Acres
          </span>
          <span className="text-[11px] text-slate-500 font-medium mt-1 block">
            Under Smart Irrigation
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs col-span-2 sm:col-span-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-600 block">
            Active Soil Sensors
          </span>
          <span className="text-2xl font-black text-slate-900 mt-0.5 block">
            {sensors.length} Probes
          </span>
          <span className="text-[11px] text-slate-500 font-medium mt-1 block">
            FMCW & TDR Telemetry Nodes
          </span>
        </div>
      </div>

      {/* Fields Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {fields.map((field) => (
          <FieldCard key={field.id} field={field} />
        ))}
      </div>

      {/* Modal / Dialog: Register New Field */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsModalOpen(false)}
          />

          {/* Modal Container */}
          <div className="relative bg-white rounded-3xl p-6 sm:p-8 max-w-xl w-full shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto animate-in zoom-in-95">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900">
                  Register New Field
                </h2>
                <p className="text-xs text-slate-500">
                  Add field dimensions, soil characteristics, and crop schedule.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="mt-4 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                {errorMsg}
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {/* Field Name */}
              <div className="space-y-1">
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                  Field Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleInputChange}
                  placeholder="e.g. East Block - Sugarcane Field"
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none"
                  required
                />
              </div>

              {/* Area & Unit */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                    Field Area <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    name="area"
                    value={formData.area}
                    onChange={handleInputChange}
                    placeholder="e.g. 4.0"
                    className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                    Area Unit
                  </label>
                  <select
                    name="areaUnit"
                    value={formData.areaUnit}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none bg-white"
                  >
                    <option value="acres">Acres</option>
                    <option value="hectares">Hectares</option>
                    <option value="guntas">Guntas</option>
                  </select>
                </div>
              </div>

              {/* Coordinates (Latitude & Longitude for Weather API) */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                    Latitude (°N)
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    name="latitude"
                    value={formData.latitude}
                    onChange={handleInputChange}
                    placeholder="15.4589"
                    className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                    Longitude (°E)
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    name="longitude"
                    value={formData.longitude}
                    onChange={handleInputChange}
                    placeholder="75.0078"
                    className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none"
                  />
                </div>
              </div>

              {/* Soil Type */}
              <div className="space-y-1">
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                  Soil Type <span className="text-rose-500">*</span>
                </label>
                <select
                  name="soilType"
                  value={formData.soilType}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none bg-white"
                >
                  {soilTypes.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {/* Crop Type & Variety */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                    Crop Type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    name="cropType"
                    value={formData.cropType}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none bg-white"
                  >
                    {cropTypes.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                    Variety (Optional)
                  </label>
                  <input
                    type="text"
                    name="variety"
                    value={formData.variety}
                    onChange={handleInputChange}
                    placeholder="e.g. Co-86032"
                    className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none"
                  />
                </div>
              </div>

              {/* Sowing Date & Growth Stage */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                    Sowing Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    name="sowingDate"
                    value={formData.sowingDate}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none bg-white"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                    Growth Stage
                  </label>
                  <select
                    name="growthStage"
                    value={formData.growthStage}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none bg-white"
                  >
                    {growthStages.map((stg) => (
                      <option key={stg} value={stg}>
                        {stg}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Expected Harvest Date */}
              <div className="space-y-1">
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                  Expected Harvest Date (Optional)
                </label>
                <input
                  type="date"
                  name="expectedHarvestDate"
                  value={formData.expectedHarvestDate}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none bg-white"
                />
              </div>

              {/* Link Sensors to this Field */}
              <div className="space-y-2 pt-2">
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                  Link Sensors to Field
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {sensors.map((s) => {
                    const isChecked = formData.sensors.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleSensorToggle(s.id)}
                        className={`p-2.5 rounded-xl border-2 text-xs font-bold flex items-center justify-between transition-all ${
                          isChecked
                            ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                            : "border-slate-200 hover:border-slate-300 text-slate-700"
                        }`}
                      >
                        <span className="font-mono">{s.id}</span>
                        {isChecked && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Buttons */}
              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-3 rounded-2xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-black text-xs shadow-md shadow-emerald-700/20 transition-all flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>Register Field</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
