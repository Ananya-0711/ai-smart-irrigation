"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Radio,
  Wifi,
  WifiOff,
  AlertTriangle,
  RefreshCw,
  Plus,
  Filter,
  CheckCircle2,
  Clock,
  Sparkles,
  Layers,
  ArrowRight,
  Edit3,
  X,
  Droplets,
  Thermometer,
  Calendar,
  ShieldCheck,
  Info,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import SensorCard from "@/components/SensorCard";
import {
  validateSensorRegistration,
  validateManualSensorData,
} from "@/utils/validation";
import {
  normalizeSensorPayload,
  generateAlertForReading,
  classifySoilMoisture,
  THRESHOLDS,
} from "@/utils/dataProcessing";

export default function SensorsPage() {
  const {
    sensors,
    addSensor,
    updateSensorReading,
    fields,
    farms,
    addAlert,
    t,
  } = useApp();

  const [activeFilter, setActiveFilter] = useState("ALL");
  const [isSimulating, setIsSimulating] = useState(false);
  const [simulationMsg, setSimulationMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Modals state
  const [isRegModalOpen, setIsRegModalOpen] = useState(false);
  const [isDataModalOpen, setIsDataModalOpen] = useState(false);

  // Registration Form Data
  const [regData, setRegData] = useState({
    id: `S00${sensors.length + 1}`,
    name: "Subsurface Moisture Probe",
    type: "Capacitive FMCW Soil Sensor",
    farmId: farms[0]?.id || "",
    fieldId: fields[0]?.id || "",
    fieldName: fields[0]?.name || "North Block - Cotton Field",
    installationDate: new Date().toISOString().split("T")[0],
    description: "Root Zone Depth 30cm, Center Block",
    batteryLevel: 98,
    signalStrength: "Strong (4G LTE-M)",
    status: "Online",
    soilMoisture: 36.0,
    soilTemperature: 26.5,
    soilHumidity: 72.0,
  });
  const [regErrors, setRegErrors] = useState({});

  // Manual Input Form Data
  const [inputData, setInputData] = useState({
    sensorId: sensors[0]?.id || "S001",
    soilMoisture: "",
    soilTemperature: "",
    soilHumidity: "",
    status: "Online",
  });
  const [inputErrors, setInputErrors] = useState({});

  // Sensor types list
  const sensorTypes = [
    "Capacitive FMCW Soil Sensor",
    "Time Domain Reflectometry (TDR)",
    "Soil Moisture & Electrical Conductivity (EC)",
    "Gypsum Block Sensor",
    "Tensiometric Matrix Potential Probe",
  ];

  // Filter sensors based on selected tab
  const filteredSensors = sensors.filter((s) => {
    if (activeFilter === "ALL") return true;
    if (activeFilter === "ONLINE") return s.status === "Online";
    if (activeFilter === "OFFLINE") return s.status === "Offline";
    if (activeFilter === "ABNORMAL") return s.status === "Abnormal";
    if (activeFilter === "STALE") return s.status === "Stale Data";
    return true;
  });

  const onlineCount = sensors.filter((s) => s.status === "Online").length;
  const offlineCount = sensors.filter((s) => s.status === "Offline").length;
  const staleCount = sensors.filter((s) => s.status === "Stale Data").length;
  const abnormalCount = sensors.filter((s) => s.status === "Abnormal").length;
  const offlineIds = sensors
    .filter((s) => s.status === "Offline")
    .map((s) => s.id);

  // Handle live simulation for currently Online sensors
  const handleSimulateUpdate = () => {
    setIsSimulating(true);
    setSimulationMsg("Simulating live telemetry packets from online agricultural field nodes...");

    setTimeout(() => {
      sensors
        .filter((s) => s.status === "Online" && s.soilMoisture !== null)
        .forEach((sensor) => {
          const randomDelta = Number((Math.random() * 1.4 - 0.7).toFixed(1));
          const nextMoisture = Math.max(
            15,
            Math.min(65, Number((Number(sensor.soilMoisture) + randomDelta).toFixed(1)))
          );
          const nextTemp =
            sensor.soilTemperature !== null && sensor.soilTemperature !== undefined
              ? Number((Number(sensor.soilTemperature) + (Math.random() * 0.4 - 0.2)).toFixed(1))
              : 27.0;

          updateSensorReading(sensor.id, {
            soilMoisture: nextMoisture,
            soilTemperature: nextTemp,
            lastUpdated: "Just now (Live Packet)",
          });
        });

      setIsSimulating(false);
      setSimulationMsg("Telemetry updated! Online sensor readings and irrigation advice refreshed.");
      setTimeout(() => setSimulationMsg(""), 3500);
    }, 700);
  };

  // Submit New Sensor Registration
  const handleRegSubmit = (e) => {
    e.preventDefault();
    const validation = validateSensorRegistration(regData);
    if (!validation.isValid) {
      setRegErrors(validation.errors);
      return;
    }

    const fieldObj = fields.find((f) => f.id === regData.fieldId);
    const created = addSensor({
      ...regData,
      id: regData.id.trim().toUpperCase(),
      fieldName: fieldObj?.name || "Registered Field",
      soilMoisture: Number(regData.soilMoisture),
      soilTemperature: Number(regData.soilTemperature),
      soilHumidity: Number(regData.soilHumidity),
      thresholds: {
        criticalLow: 22,
        warningLow: 28,
        optimalMin: 32,
        optimalMax: 48,
        criticalHigh: 60,
      },
    });

    setSuccessMsg(`Sensor node "${created.id}" successfully registered to ${created.fieldName}!`);
    setIsRegModalOpen(false);
    setRegErrors({});
    setTimeout(() => setSuccessMsg(""), 4000);
  };

  // Submit Manual Sensor Reading Input
  const handleManualInputSubmit = (e) => {
    e.preventDefault();
    const validation = validateManualSensorData(inputData);
    if (!validation.isValid) {
      setInputErrors(validation.errors);
      return;
    }

    const normalized = normalizeSensorPayload(inputData);
    const targetSensor = sensors.find((s) => s.id === inputData.sensorId);
    const targetField = fields.find((f) => f.id === targetSensor?.fieldId) || {
      name: targetSensor?.fieldName || "Active Field",
    };

    // Update sensor state
    updateSensorReading(inputData.sensorId, normalized);

    // Automated Alert generation (handles Online thresholds as well as Offline/Stale/Abnormal notices)
    const generatedAlert = generateAlertForReading(
      inputData.sensorId,
      targetField.name,
      normalized.soilMoisture,
      normalized.soilTemperature,
      normalized.status,
      targetSensor?.thresholds
    );
    if (generatedAlert) {
      addAlert(generatedAlert);
    }

    const classification =
      normalized.status === "Online"
        ? classifySoilMoisture(normalized.soilMoisture, "general", targetSensor?.thresholds)
        : null;

    setSuccessMsg(
      normalized.status === "Online"
        ? `Sensor ${inputData.sensorId} updated with ${normalized.soilMoisture}% moisture (${classification?.label}). Dashboard & irrigation advice refreshed.`
        : `Sensor ${inputData.sensorId} marked ${normalized.status}. Excluded from automated irrigation advice.`
    );
    setIsDataModalOpen(false);
    setInputErrors({});
    setInputData({
      sensorId: sensors[0]?.id || "S001",
      soilMoisture: "",
      soilTemperature: "",
      soilHumidity: "",
      status: "Online",
    });

    setTimeout(() => setSuccessMsg(""), 4500);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-sky-100 text-sky-800 flex items-center justify-center text-2xl">
            📡
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Soil Moisture Sensors
            </h1>
            <p className="text-xs text-slate-500 font-medium">
              Check moisture in your fields
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2.5 flex-wrap self-stretch sm:self-auto">
          {/* Manual Sensor Data Input Button */}
          <button
            type="button"
            onClick={() => {
              setIsDataModalOpen(true);
              setInputErrors({});
            }}
            className="px-4 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm shadow-sm active:scale-95 transition-all flex items-center gap-2"
          >
            <Edit3 className="w-4 h-4" />
            <span>Manual Data Input</span>
          </button>

          {/* Register New Sensor Button */}
          <button
            type="button"
            onClick={() => {
              setIsRegModalOpen(true);
              setRegErrors({});
            }}
            className="px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-emerald-700/20 active:scale-95 transition-all flex items-center gap-2"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Register Sensor</span>
          </button>

          {/* Quick Simulation Fluctuation */}
          <button
            type="button"
            onClick={handleSimulateUpdate}
            disabled={isSimulating}
            className="px-3.5 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors flex items-center gap-1.5"
            title="Simulate live packet fluctuation"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-slate-600 ${
                isSimulating ? "animate-spin" : ""
              }`}
            />
            <span className="hidden sm:inline">Simulate Packet</span>
          </button>
        </div>
      </div>

      {/* Feedback Messages */}
      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-bold flex items-center gap-2.5 animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {simulationMsg && (
        <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 text-sky-900 text-xs sm:text-sm font-semibold flex items-center gap-2.5 animate-in fade-in">
          <Sparkles className="w-4 h-4 text-sky-600 shrink-0" />
          <span>{simulationMsg}</span>
        </div>
      )}

      {/* Summary Stat Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Total Probes
          </span>
          <span className="text-2xl font-black text-slate-900 mt-0.5 block">
            {sensors.length} Nodes
          </span>
          <span className="text-[11px] text-slate-500 font-medium mt-1 block">
            Across {fields.length} Registered Fields
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 block">
            Online & Active
          </span>
          <span className="text-2xl font-black text-emerald-700 mt-0.5 block">
            {onlineCount} Online
          </span>
          <span className="text-[11px] text-emerald-600 font-medium mt-1 block">
            Transmitting Telemetry
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 block">
            Offline / Disconnected
          </span>
          <span className="text-2xl font-black text-rose-700 mt-0.5 block">
            {offlineCount} Offline
          </span>
          <span className="text-[11px] text-rose-600 font-medium mt-1 block">
            {offlineIds.length > 0
              ? `${offlineIds.join(", ")} Telemetry Lost`
              : "All Nodes Connected"}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 block">
            Target Moisture Band
          </span>
          <span className="text-xl font-black text-slate-900 mt-0.5 block">
            {THRESHOLDS.moisture.optimalMin}% - {THRESHOLDS.moisture.optimalMax}%
          </span>
          <span className="text-[11px] text-amber-700 font-medium mt-1 block">
            Optimal Root Zone Capacity
          </span>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: "ALL", label: `All Sensors (${sensors.length})` },
          { id: "ONLINE", label: `Online (${onlineCount})` },
          { id: "OFFLINE", label: `Offline (${offlineCount})` },
          { id: "STALE", label: `Stale Data (${staleCount})` },
          { id: "ABNORMAL", label: `Abnormal (${abnormalCount})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveFilter(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all shrink-0 ${
              activeFilter === tab.id
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Sensors Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {filteredSensors.map((sensor) => (
          <SensorCard key={sensor.id} sensor={sensor} />
        ))}
      </div>

      {/* MODAL 1: MANUAL SENSOR DATA INPUT */}
      {isDataModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsDataModalOpen(false)}
          />

          <div className="relative bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl border border-slate-200 animate-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-black text-slate-900">
                    Manual Sensor Data Input
                  </h2>
                  <p className="text-xs text-slate-500">
                    Enter field measurements to update dashboard telemetry and alerts.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsDataModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleManualInputSubmit} className="mt-4 space-y-4">
              {/* Select Sensor Node */}
              <div className="space-y-1">
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                  Target Sensor Node <span className="text-rose-500">*</span>
                </label>
                <select
                  value={inputData.sensorId}
                  onChange={(e) =>
                    setInputData((p) => ({ ...p, sensorId: e.target.value }))
                  }
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none bg-white font-mono"
                >
                  {sensors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.id} - {s.fieldName} ({s.status})
                    </option>
                  ))}
                </select>
                {inputErrors.sensorId && (
                  <p className="text-xs text-rose-600">{inputErrors.sensorId}</p>
                )}
              </div>

              {/* Soil Moisture Input */}
              <div className="space-y-1">
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                  Soil Moisture (%){" "}
                  {inputData.status !== "Offline" && (
                    <span className="text-rose-500">*</span>
                  )}
                </label>
                <div className="relative flex items-center">
                  <Droplets className="w-5 h-5 text-sky-600 absolute left-3.5" />
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={inputData.soilMoisture}
                    onChange={(e) =>
                      setInputData((p) => ({ ...p, soilMoisture: e.target.value }))
                    }
                    placeholder={
                      inputData.status === "Offline"
                        ? "Cleared when marked Offline"
                        : "e.g. 23.5 (Low) or 38.0 (Optimal)"
                    }
                    disabled={inputData.status === "Offline"}
                    className="w-full pl-11 pr-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-bold text-slate-900 outline-none disabled:bg-slate-100 disabled:text-slate-400"
                    required={inputData.status !== "Offline"}
                  />
                </div>
                {inputErrors.soilMoisture && (
                  <p className="text-xs text-rose-600">{inputErrors.soilMoisture}</p>
                )}
                <p className="text-[11px] text-slate-400">
                  Tip: Entering below 20% triggers a Critical Alert; below 28% triggers Warning.
                </p>
              </div>

              {/* Soil Temperature Input */}
              <div className="space-y-1">
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                  Soil Temperature (°C)
                </label>
                <div className="relative flex items-center">
                  <Thermometer className="w-5 h-5 text-amber-600 absolute left-3.5" />
                  <input
                    type="number"
                    step="0.1"
                    value={inputData.soilTemperature}
                    onChange={(e) =>
                      setInputData((p) => ({ ...p, soilTemperature: e.target.value }))
                    }
                    placeholder="e.g. 27.2"
                    className="w-full pl-11 pr-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none"
                  />
                </div>
                {inputErrors.soilTemperature && (
                  <p className="text-xs text-rose-600">{inputErrors.soilTemperature}</p>
                )}
              </div>

              {/* Air Humidity Input */}
              <div className="space-y-1">
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                  Relative Air Humidity (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={inputData.soilHumidity}
                  onChange={(e) =>
                    setInputData((p) => ({ ...p, soilHumidity: e.target.value }))
                  }
                  placeholder="e.g. 70.0"
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none"
                />
                {inputErrors.soilHumidity && (
                  <p className="text-xs text-rose-600">{inputErrors.soilHumidity}</p>
                )}
              </div>

              {/* Sensor Status */}
              <div className="space-y-1">
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                  Connection Status
                </label>
                <select
                  value={inputData.status}
                  onChange={(e) =>
                    setInputData((p) => ({ ...p, status: e.target.value }))
                  }
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none bg-white"
                >
                  <option value="Online">Online (Active)</option>
                  <option value="Offline">Offline (Disconnected)</option>
                  <option value="Stale Data">Stale Data (Outdated)</option>
                  <option value="Abnormal">Abnormal Reading</option>
                </select>
              </div>

              {/* Buttons */}
              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsDataModalOpen(false)}
                  className="px-5 py-3 rounded-2xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-md shadow-amber-500/20 active:scale-95"
                >
                  Update Sensor Reading
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: REGISTER NEW SENSOR NODE */}
      {isRegModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsRegModalOpen(false)}
          />

          <div className="relative bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl border border-slate-200 animate-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
                  <Radio className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-black text-slate-900">
                    Register New Sensor Node
                  </h2>
                  <p className="text-xs text-slate-500">
                    Pair an FMCW capacitive or TDR moisture probe with a field block.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsRegModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRegSubmit} className="mt-4 space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                  Sensor ID <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={regData.id}
                  onChange={(e) =>
                    setRegData((p) => ({ ...p, id: e.target.value }))
                  }
                  placeholder="e.g. S004"
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-mono font-bold text-slate-900 outline-none uppercase"
                  required
                />
                {regErrors.id && (
                  <p className="text-xs text-rose-600">{regErrors.id}</p>
                )}
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                  Hardware Sensor Type <span className="text-rose-500">*</span>
                </label>
                <select
                  value={regData.type}
                  onChange={(e) =>
                    setRegData((p) => ({ ...p, type: e.target.value }))
                  }
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none bg-white"
                >
                  {sensorTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                  Associated Field <span className="text-rose-500">*</span>
                </label>
                <select
                  value={regData.fieldId}
                  onChange={(e) => {
                    const fieldObj = fields.find((f) => f.id === e.target.value);
                    setRegData((p) => ({
                      ...p,
                      fieldId: e.target.value,
                      fieldName: fieldObj?.name || "",
                    }));
                  }}
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none bg-white"
                >
                  {fields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.cropType})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                    Installation Date
                  </label>
                  <input
                    type="date"
                    value={regData.installationDate}
                    onChange={(e) =>
                      setRegData((p) => ({ ...p, installationDate: e.target.value }))
                    }
                    className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none bg-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                    Initial Moisture (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={regData.soilMoisture}
                    onChange={(e) =>
                      setRegData((p) => ({ ...p, soilMoisture: e.target.value }))
                    }
                    placeholder="36.0"
                    className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold uppercase text-slate-700 tracking-wider">
                  Sensor Location / Depth Description
                </label>
                <input
                  type="text"
                  value={regData.description}
                  onChange={(e) =>
                    setRegData((p) => ({ ...p, description: e.target.value }))
                  }
                  placeholder="e.g. Root Zone Depth 30cm, Center Block"
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 text-sm font-semibold text-slate-900 outline-none"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsRegModalOpen(false)}
                  className="px-5 py-3 rounded-2xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-black text-xs shadow-md shadow-emerald-700/20"
                >
                  Pair & Register Node
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
