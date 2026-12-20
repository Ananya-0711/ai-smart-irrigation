"use client";

import { createContext, useContext, useState, useEffect, useMemo, useCallback } from "react";
import { translations } from "@/utils/translations";
import i18n from "@/utils/i18n";
import { voiceService } from "@/services/voiceService";
import { ekisaanApi } from "@/services/api";
import {
  computeIrrigationAdvice,
  generateDailyRecommendations,
  getFieldMoistureSummary,
  evaluateWeatherConditions,
} from "@/utils/dataProcessing";
import {
  defaultFarmer,
  defaultFarms,
  defaultFields,
  defaultWeather,
  defaultSensors,
  defaultAlerts,
  defaultHistory,
} from "@/data/mockData";

function collectTranslationStrings(obj, out = new Set()) {
  if (typeof obj === "string") {
    const s = obj.trim();
    if (s && /[A-Za-z]{2,}/.test(s)) out.add(s);
  } else if (obj && typeof obj === "object") {
    Object.values(obj).forEach((v) => collectTranslationStrings(v, out));
  }
  return Array.from(out);
}

function applyTranslationMap(obj, map) {
  if (typeof obj === "string") {
    const s = obj.trim();
    return map[s] || obj;
  }
  if (Array.isArray(obj)) {
    return obj.map((v) => applyTranslationMap(v, map));
  }
  if (obj && typeof obj === "object") {
    const res = {};
    for (const [k, v] of Object.entries(obj)) {
      res[k] = applyTranslationMap(v, map);
    }
    return res;
  }
  return obj;
}

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [language, setLanguageState] = useState("en");
  const [farmer, setFarmer] = useState(defaultFarmer);
  const [farms, setFarms] = useState(defaultFarms);
  const [fields, setFields] = useState(defaultFields);
  const [activeFieldId, setActiveFieldId] = useState(defaultFields[0]?.id || "");
  const [sensors, setSensors] = useState(defaultSensors);
  const [weather, setWeather] = useState(defaultWeather);
  const [alerts, setAlerts] = useState(defaultAlerts);
  const [history] = useState(defaultHistory);
  const [backendReadings, setBackendReadings] = useState([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const clearSessionState = useCallback(() => {
    ekisaanApi.clearToken();
    setFarmer({ ...defaultFarmer, isLoggedIn: false });
    setFarms([]);
    setFields([]);
    setSensors([]);
    setAlerts([]);
    setActiveFieldId("");
    if (typeof window !== "undefined") {
      localStorage.removeItem("ekisaan_farmer");
      localStorage.removeItem("ekisaan_token");
      localStorage.removeItem("ekisaan_farms");
      localStorage.removeItem("ekisaan_fields");
      localStorage.removeItem("ekisaan_sensors");
      localStorage.removeItem("ekisaan_alerts");
      localStorage.removeItem("ekisaan_weather");
    }
  }, []);

  const syncDashboardFromBackend = useCallback(async () => {
    const token = ekisaanApi.getToken();
    if (!token || token.startsWith("local_session_")) {
      clearSessionState();
      return null;
    }
    try {
      const summary = await ekisaanApi.getDashboardSummary();
      if (!summary) return null;

      if (Array.isArray(summary.fields)) {
        setFields(summary.fields);
        if (typeof window !== "undefined") {
          localStorage.setItem("ekisaan_fields", JSON.stringify(summary.fields));
        }
        setActiveFieldId((prev) => {
          if (prev && summary.fields.some((f) => f.id === prev)) {
            return prev;
          }
          if (
            summary.active_field_id &&
            summary.fields.some((f) => f.id === summary.active_field_id)
          ) {
            return summary.active_field_id;
          }
          return summary.fields[0]?.id || "";
        });
      }

      if (Array.isArray(summary.sensors)) {
        setSensors(summary.sensors);
        if (typeof window !== "undefined") {
          localStorage.setItem("ekisaan_sensors", JSON.stringify(summary.sensors));
        }
      }

      if (summary.weather) {
        setWeather((prev) => ({
          ...prev,
          ...summary.weather,
        }));
        if (typeof window !== "undefined") {
          localStorage.setItem("ekisaan_weather", JSON.stringify(summary.weather));
        }
      }

      const histReadings = await ekisaanApi.getHistoricalReadings({ timeRange: "7D" });
      if (Array.isArray(histReadings)) {
        setBackendReadings(histReadings);
      }

      try {
        await ekisaanApi.evaluateAlerts();
        const alertsRes = await ekisaanApi.getAlerts();
        if (Array.isArray(alertsRes?.alerts)) {
          setAlerts(alertsRes.alerts);
          if (typeof window !== "undefined") {
            localStorage.setItem("ekisaan_alerts", JSON.stringify(alertsRes.alerts));
          }
        }
      } catch {
        // ignore if alerts unavailable
      }

      return summary;
    } catch (err) {
      if (err?.status === 401) {
        clearSessionState();
        return null;
      }
      console.warn("[AppContext] Backend dashboard sync failed:", err.message);
      return null;
    }
  }, [clearSessionState]);

  // Initialize from localStorage safely on client mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedLang = localStorage.getItem("ekisaan_language");
      if (savedLang && ["en", "hi", "kn"].includes(savedLang)) {
        setLanguageState(savedLang);
      }

      const token = ekisaanApi.getToken();
      if (!token || token.startsWith("local_session_")) {
        clearSessionState();
        return;
      }

      const savedFarmer = localStorage.getItem("ekisaan_farmer");
      if (savedFarmer) {
        try {
          const parsed = JSON.parse(savedFarmer);
          setFarmer(parsed);
          if (parsed.preferredLanguage) {
            setLanguageState(parsed.preferredLanguage);
          }
        } catch {
          // ignore corrupted local storage
        }
      }

      const savedFields = localStorage.getItem("ekisaan_fields");
      if (savedFields) {
        try {
          const parsedFields = JSON.parse(savedFields);
          setFields(parsedFields);
          if (Array.isArray(parsedFields) && parsedFields.length > 0) {
            setActiveFieldId((prev) =>
              parsedFields.some((f) => f.id === prev) ? prev : parsedFields[0].id
            );
          }
        } catch { }
      }

      const savedFarms = localStorage.getItem("ekisaan_farms");
      if (savedFarms) {
        try {
          setFarms(JSON.parse(savedFarms));
        } catch { }
      }

      const savedSensors = localStorage.getItem("ekisaan_sensors");
      if (savedSensors) {
        try {
          setSensors(JSON.parse(savedSensors));
        } catch { }
      }

      const savedAlerts = localStorage.getItem("ekisaan_alerts");
      if (savedAlerts) {
        try {
          setAlerts(JSON.parse(savedAlerts));
        } catch { }
      }

      // Progressive Live Backend Sync (FastAPI on Port 8000) when authenticated
      syncDashboardFromBackend();
    }
  }, [clearSessionState, syncDashboardFromBackend]);

  const setLanguage = (lang) => {
    voiceService.stop();
    setIsSpeaking(false);
    setLanguageState(lang);
    if (i18n?.language !== lang) {
      i18n.changeLanguage(lang).catch(() => {});
    }
    if (typeof window !== "undefined") {
      localStorage.setItem("ekisaan_language", lang);
    }
    const token = ekisaanApi.getToken();
    if (token && !token.startsWith("local_session_")) {
      ekisaanApi.updatePreferredLanguage(lang).catch(() => {});
    }
  };

  const login = async (phone, password) => {
    try {
      const data = await ekisaanApi.login(phone, password);
      if (data && data.farmer) {
        const authedFarmer = {
          ...defaultFarmer,
          ...data.farmer,
          preferredLanguage: data.farmer.preferred_language || "kn",
          pinCode: data.farmer.pin_code || "580112",
          isLoggedIn: true,
        };
        setFarmer(authedFarmer);
        if (authedFarmer.preferredLanguage) {
          setLanguage(authedFarmer.preferredLanguage);
        }
        if (typeof window !== "undefined") {
          localStorage.setItem("ekisaan_farmer", JSON.stringify(authedFarmer));
        }
        await syncDashboardFromBackend();
        return { success: true, farmer: authedFarmer };
      }
      return { success: false, error: "Failed to authenticate with server." };
    } catch (err) {
      console.warn("[AppContext] Login error:", err.message);
      return { success: false, error: err.message || "Login failed." };
    }
  };

  const updateFarmer = (partialData) => {
    setFarmer((prev) => {
      const updated = { ...prev, ...partialData };
      if (typeof window !== "undefined") {
        localStorage.setItem("ekisaan_farmer", JSON.stringify(updated));
      }
      return updated;
    });
  };

  const register = async (farmerData) => {
    try {
      const data = await ekisaanApi.register(farmerData);
      if (data && data.farmer) {
        const newFarmer = {
          ...defaultFarmer,
          ...data.farmer,
          preferredLanguage: data.farmer.preferred_language || farmerData.preferredLanguage || "kn",
          pinCode: data.farmer.pin_code || farmerData.pinCode || "580112",
          isLoggedIn: true,
          registeredAt: new Date().toISOString().split("T")[0],
        };
        setFarmer(newFarmer);
        if (newFarmer.preferredLanguage) {
          setLanguage(newFarmer.preferredLanguage);
        }
        if (typeof window !== "undefined") {
          localStorage.setItem("ekisaan_farmer", JSON.stringify(newFarmer));
        }
        await syncDashboardFromBackend();
        return { success: true, farmer: newFarmer };
      }
      return { success: false, error: "Registration failed." };
    } catch (err) {
      console.warn("[AppContext] Register error:", err.message);
      return { success: false, error: err.message || "Registration failed." };
    }
  };

  const logout = async () => {
    try {
      await ekisaanApi.logout();
    } catch { }
    clearSessionState();
  };

  const addFarm = (newFarm) => {
    const created = { ...newFarm, id: newFarm.id || `FARM_${Date.now()}` };
    const updated = [...farms, created];
    setFarms(updated);
    if (typeof window !== "undefined") {
      localStorage.setItem("ekisaan_farms", JSON.stringify(updated));
    }
    // Persist farm to backend
    ekisaanApi.createFarm(created).catch((err) => {
      console.warn("[AppContext] Backend createFarm notice:", err.message);
    });
  };

  const deleteFarm = (farmId) => {
    const updated = farms.filter((f) => f.id !== farmId);
    setFarms(updated);
    if (typeof window !== "undefined") {
      localStorage.setItem("ekisaan_farms", JSON.stringify(updated));
    }
    ekisaanApi.deleteFarm(farmId).catch((err) => {
      console.warn("[AppContext] Backend deleteFarm notice:", err.message);
    });
  };

  const addField = (newField) => {
    const created = {
      ...newField,
      id: newField.id || `FIELD_${Date.now()}`,
      sensors: newField.sensors || [],
    };
    const updated = [...fields, created];
    setFields(updated);
    if (typeof window !== "undefined") {
      localStorage.setItem("ekisaan_fields", JSON.stringify(updated));
    }
    // Asynchronously persist to FastAPI backend and sync geocoded coordinates
    ekisaanApi
      .createField(created)
      .then((saved) => {
        if (saved && saved.id) {
          setFields((prev) => {
            const synced = prev.map((f) =>
              f.id === created.id
                ? {
                    ...f,
                    latitude: saved.latitude ?? f.latitude,
                    longitude: saved.longitude ?? f.longitude,
                    location: saved.location ?? f.location,
                  }
                : f
            );
            if (typeof window !== "undefined") {
              localStorage.setItem("ekisaan_fields", JSON.stringify(synced));
            }
            return synced;
          });
        }
      })
      .catch((err) => {
        console.warn("[AppContext] Backend createField notice:", err.message);
      });
    return created;
  };

  const deleteField = (fieldId) => {
    const updated = fields.filter((f) => f.id !== fieldId);
    setFields(updated);
    if (typeof window !== "undefined") {
      localStorage.setItem("ekisaan_fields", JSON.stringify(updated));
    }
    if (activeFieldId === fieldId) {
      const nextId = updated.length > 0 ? updated[0].id : "";
      setActiveFieldId(nextId);
    }
    setSensors((prev) => {
      const updatedSensors = prev.map((s) => (s.fieldId === fieldId ? { ...s, fieldId: null, fieldName: "Unassigned" } : s));
      if (typeof window !== "undefined") {
        localStorage.setItem("ekisaan_sensors", JSON.stringify(updatedSensors));
      }
      return updatedSensors;
    });
    ekisaanApi.deleteField(fieldId).catch((err) => {
      console.warn("[AppContext] Backend deleteField notice:", err.message);
    });
  };

  const addSensor = (newSensor) => {
    const created = {
      ...newSensor,
      id: newSensor.id || `S00${sensors.length + 1}`,
      lastUpdated: "Just registered",
    };
    setSensors((prev) => {
      const updated = [...prev, created];
      if (typeof window !== "undefined") {
        localStorage.setItem("ekisaan_sensors", JSON.stringify(updated));
      }
      return updated;
    });

    if (created.fieldId) {
      setFields((prev) => {
        const updatedFields = prev.map((f) => {
          if (f.id === created.fieldId && !f.sensors?.includes(created.id)) {
            return { ...f, sensors: [...(f.sensors || []), created.id] };
          }
          return f;
        });
        if (typeof window !== "undefined") {
          localStorage.setItem("ekisaan_fields", JSON.stringify(updatedFields));
        }
        return updatedFields;
      });
    }

    // Asynchronously persist to FastAPI backend
    ekisaanApi.createSensor(created).catch((err) => {
      console.warn("[AppContext] Backend createSensor notice:", err.message);
    });

    return created;
  };

  const deleteSensor = (sensorId) => {
    const updated = sensors.filter((s) => s.id !== sensorId);
    setSensors(updated);
    if (typeof window !== "undefined") {
      localStorage.setItem("ekisaan_sensors", JSON.stringify(updated));
    }
    setFields((prev) => {
      const updatedFields = prev.map((f) => ({
        ...f,
        sensors: (f.sensors || []).filter((id) => id !== sensorId),
      }));
      if (typeof window !== "undefined") {
        localStorage.setItem("ekisaan_fields", JSON.stringify(updatedFields));
      }
      return updatedFields;
    });
    ekisaanApi.deleteSensor(sensorId).catch((err) => {
      console.warn("[AppContext] Backend deleteSensor notice:", err.message);
    });
  };

const updateSensorReading = (sensorId, readings) => {
  setSensors((prev) => {
    const updated = prev.map((s) => {
      if (s.id === sensorId) {
        return {
          ...s,
          ...readings,
          lastUpdated: readings.lastUpdated || "Just now (Manual Input)",
          status: readings.status || s.status || "Online",
        };
      }
      return s;
    });
    if (typeof window !== "undefined") {
      localStorage.setItem("ekisaan_sensors", JSON.stringify(updated));
    }
    return updated;
  });

  // Ingest into backend database
  const targetSensor = sensors.find((s) => s.id === sensorId);
  const targetFieldId = readings.fieldId || targetSensor?.fieldId || fields[0]?.id;
  if (targetFieldId && readings.soilMoisture !== undefined) {
    ekisaanApi
      .ingestSensorReading({
        sensorId,
        fieldId: targetFieldId,
        soilMoisture: readings.soilMoisture,
        soilTemperature: readings.soilTemperature,
        soilHumidity: readings.soilHumidity,
        status: readings.status,
      })
      .catch((err) => {
        console.warn("[AppContext] Backend reading ingest notice:", err.message);
      });
  }
};

const addAlert = (newAlert) => {
  setAlerts((prev) => {
    const updated = [newAlert, ...prev];
    if (typeof window !== "undefined") {
      localStorage.setItem("ekisaan_alerts", JSON.stringify(updated));
    }
    return updated;
  });
};

const markAlertAsRead = (alertId) => {
  setAlerts((prev) => {
    const updated = prev.map((a) => (a.id === alertId ? { ...a, isRead: true } : a));
    if (typeof window !== "undefined") {
      localStorage.setItem("ekisaan_alerts", JSON.stringify(updated));
    }
    return updated;
  });
  if (ekisaanApi.getToken() && typeof alertId === "number") {
    ekisaanApi.markAlertRead(alertId).catch(() => {});
  }
};

const markAllAlertsAsRead = () => {
  setAlerts((prev) => {
    const updated = prev.map((a) => ({ ...a, isRead: true }));
    if (typeof window !== "undefined") {
      localStorage.setItem("ekisaan_alerts", JSON.stringify(updated));
    }
    return updated;
  });
  if (ekisaanApi.getToken()) {
    ekisaanApi.markAllAlertsRead().catch(() => {});
  }
};

const speak = (text) => {
  if (isSpeaking) {
    voiceService.stop();
    setIsSpeaking(false);
    return;
  }
  voiceService.speak(text, language, {
    onStart: () => setIsSpeaking(true),
    onEnd: () => setIsSpeaking(false),
    onError: () => setIsSpeaking(false),
  });
};

const stopVoice = () => {
  voiceService.stop();
  setIsSpeaking(false);
};

const [sarvamT, setSarvamT] = useState(null);

useEffect(() => {
  let cancelled = false;
  if (language === "en") {
    setSarvamT(null);
    return;
  }
  if (typeof window === "undefined") return;

  const { landing: _l, authUI: _a, ...appTranslationSource } = translations.en;
  const allStrings = collectTranslationStrings(appTranslationSource);
  const cacheKey = `ekisaan_sarvam_t_mayura_v1_${language}_${allStrings.length}`;
  setSarvamT(null);
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      setSarvamT(JSON.parse(cached));
      return;
    }
  } catch {
    // ignore storage errors
  }

  const token = ekisaanApi.getToken();
  if (!token || token.startsWith("local_session_")) {
    setSarvamT(null);
    return;
  }

  (async () => {
    const mergedMap = {};
    try {
      for (let i = 0; i < allStrings.length; i += 60) {
        const chunk = allStrings.slice(i, i + 60);
        const resMap = await ekisaanApi.translateBatch(chunk, language, "en");
        Object.assign(mergedMap, resMap);
      }
      if (!cancelled && Object.keys(mergedMap).length > 0) {
        const translatedTree = applyTranslationMap(translations.en, mergedMap);
        setSarvamT(translatedTree);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(translatedTree));
        } catch {
          // ignore
        }
      }
    } catch {
      if (!cancelled) setSarvamT(null);
    }
  })();

  return () => {
    cancelled = true;
  };
}, [language, farmer?.isLoggedIn]);

const baseT = translations[language] || translations.en;
const t =
  language === "en"
    ? translations.en
    : sarvamT
    ? { ...baseT, ...sarvamT }
    : baseT;

const activeField = fields.find((f) => f.id === activeFieldId) || fields[0];

// Live weather synchronizer: updates weather specifically for the selected field/area
useEffect(() => {
  if (!activeField) return;

  const lat = Number(activeField.latitude || 15.4589);
  const lon = Number(activeField.longitude || 75.0078);
  const fieldId = activeField.id;

  // Find associated farm for geographic context
  const matchedFarm = farms.find((f) => f.id === activeField.farmId);
  const areaName = activeField.name || "Selected Field";
  const farmLoc = matchedFarm?.location ? `, ${matchedFarm.location}` : "";

  ekisaanApi
    .getWeatherForecast(lat, lon, fieldId)
    .then((data) => {
      if (data) {
        setWeather((prev) => ({
          ...prev,
          ...data,
          fieldName: areaName,
          areaLabel: `${areaName}${farmLoc}`,
          latitude: data.latitude ?? lat,
          longitude: data.longitude ?? lon,
        }));
      }
    })
    .catch((err) => {
      console.warn("[AppContext] Weather update for field area failed:", err);
    });
}, [activeFieldId, activeField?.id, activeField?.latitude, activeField?.longitude, farms]);

const activeFieldSummary = useMemo(
  () => getFieldMoistureSummary(activeField, sensors),
  [activeField, sensors]
);

const weatherEvaluation = useMemo(
  () => evaluateWeatherConditions(weather),
  [weather]
);

const irrigationAdvice = useMemo(
  () => computeIrrigationAdvice(activeField, sensors, weather),
  [activeField, sensors, weather]
);

const dailyRecommendations = useMemo(
  () =>
    generateDailyRecommendations(
      activeField,
      fields,
      sensors,
      weather,
      irrigationAdvice
    ),
  [activeField, fields, sensors, weather, irrigationAdvice]
);

const liveHistory = useMemo(() => {
  if (!ekisaanApi.getToken()) {
    return history;
  }
  const byDay = new Map();
  const f1Id = fields[0]?.id;
  const f2Id = fields[1]?.id;

  backendReadings.forEach((r) => {
    const dt = r.timestamp ? new Date(r.timestamp) : null;
    const dayKey = dt && !Number.isNaN(dt.getTime())
      ? dt.toLocaleDateString("en-IN", { month: "short", day: "numeric" })
      : "Recent";
    if (!byDay.has(dayKey)) {
      byDay.set(dayKey, { day: dayKey, field1: null, field2: null, rain: Number(weather?.expectedRainfall || 0) });
    }
    const entry = byDay.get(dayKey);
    if (r.field_id === f1Id) entry.field1 = Number(r.soil_moisture);
    if (r.field_id === f2Id) entry.field2 = Number(r.soil_moisture);
  });

  return {
    moistureTrend: Array.from(byDay.values()).slice(-14),
    waterUsage: [],
    temperatureTrend: [],
  };
}, [history, backendReadings, fields, weather?.expectedRainfall]);

const getIrrigationAdviceForField = (field) =>
  computeIrrigationAdvice(field, sensors, weather);

const getFieldSummary = (field) => getFieldMoistureSummary(field, sensors);

const contextValue = useMemo(
  () => ({
    language,
    setLanguage,
    t,
    farmer,
    updateFarmer,
    login,
    register,
    logout,
    farms,
    addFarm,
    deleteFarm,
    fields,
    addField,
    deleteField,
    activeFieldId,
    setActiveFieldId,
    activeField,
    activeFieldSummary,
    sensors,
    addSensor,
    deleteSensor,
    updateSensorReading,
    weather,
    setWeather,
    weatherEvaluation,
    irrigationAdvice,
    getIrrigationAdviceForField,
    getFieldSummary,
    dailyRecommendations,
    alerts,
    addAlert,
    markAlertAsRead,
    markAllAlertsAsRead,
    history: liveHistory,
    speak,
    stopVoice,
    isSpeaking,
    isSidebarCollapsed,
    setIsSidebarCollapsed,
    isMobileMenuOpen,
    setIsMobileMenuOpen,
  }),
  [
    language,
    t,
    farmer,
    farms,
    fields,
    activeFieldId,
    activeField,
    activeFieldSummary,
    sensors,
    weather,
    weatherEvaluation,
    irrigationAdvice,
    dailyRecommendations,
    alerts,
    liveHistory,
    isSpeaking,
    isSidebarCollapsed,
    isMobileMenuOpen,
  ]
);

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
}

