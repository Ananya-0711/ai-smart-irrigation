"use client";

import { createContext, useContext, useState, useEffect, useMemo, useCallback } from "react";
import { translations } from "@/utils/translations";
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
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Initialize from localStorage safely on client mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedLang = localStorage.getItem("ekisaan_language");
      if (savedLang && ["en", "hi", "kn"].includes(savedLang)) {
        setLanguageState(savedLang);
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
          setFields(JSON.parse(savedFields));
        } catch {}
      }

      const savedFarms = localStorage.getItem("ekisaan_farms");
      if (savedFarms) {
        try {
          setFarms(JSON.parse(savedFarms));
        } catch {}
      }

      const savedSensors = localStorage.getItem("ekisaan_sensors");
      if (savedSensors) {
        try {
          setSensors(JSON.parse(savedSensors));
        } catch {}
      }

      const savedAlerts = localStorage.getItem("ekisaan_alerts");
      if (savedAlerts) {
        try {
          setAlerts(JSON.parse(savedAlerts));
        } catch {}
      }

      // Progressive Live Backend Sync (FastAPI on Port 8000)
      ekisaanApi
        .getDashboardSummary()
        .then((summary) => {
          if (summary) {
            if (summary.fields && summary.fields.length > 0) {
              setFields(summary.fields);
              if (typeof window !== "undefined") {
                localStorage.setItem("ekisaan_fields", JSON.stringify(summary.fields));
              }
            }
            if (summary.sensors && summary.sensors.length > 0) {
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
            }
          }
        })
        .catch(() => {
          // Graceful fallback to existing mock/local storage
        });
    }
  }, []);

  const setLanguage = (lang) => {
    voiceService.stop();
    setIsSpeaking(false);
    setLanguageState(lang);
    if (typeof window !== "undefined") {
      localStorage.setItem("ekisaan_language", lang);
    }
  };

  const login = async (phone, otp = null) => {
    try {
      const data = await ekisaanApi.login(phone, otp);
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

  const register = async (farmerData, otp = null) => {
    try {
      const data = await ekisaanApi.register(farmerData, otp);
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
    } catch {}
    ekisaanApi.clearToken();
    const updated = { ...defaultFarmer, isLoggedIn: false };
    setFarmer(updated);
    if (typeof window !== "undefined") {
      localStorage.removeItem("ekisaan_farmer");
      localStorage.removeItem("ekisaan_token");
    }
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
    // Asynchronously persist to FastAPI backend
    ekisaanApi.createField(created).catch((err) => {
      console.warn("[AppContext] Backend createField notice:", err.message);
    });
    return created;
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
  };

  const markAllAlertsAsRead = () => {
    setAlerts((prev) => {
      const updated = prev.map((a) => ({ ...a, isRead: true }));
      if (typeof window !== "undefined") {
        localStorage.setItem("ekisaan_alerts", JSON.stringify(updated));
      }
      return updated;
    });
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

  const t = translations[language] || translations.en;

  const activeField = fields.find((f) => f.id === activeFieldId) || fields[0];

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
    const trend = [...(history.moistureTrend || [])];
    if (trend.length > 0) {
      const f1Summary = fields[0]
        ? getFieldMoistureSummary(fields[0], sensors)
        : null;
      const f2Summary = fields[1]
        ? getFieldMoistureSummary(fields[1], sensors)
        : null;
      const lastIdx = trend.length - 1;
      trend[lastIdx] = {
        ...trend[lastIdx],
        field1: f1Summary?.hasValidReading ? f1Summary.moisture : null,
        field2: f2Summary?.hasValidReading ? f2Summary.moisture : null,
        rain: Number(weather?.expectedRainfall ?? trend[lastIdx].rain ?? 0),
      };
    }
    return {
      ...history,
      moistureTrend: trend,
    };
  }, [history, fields, sensors, weather]);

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
      fields,
      addField,
      activeFieldId,
      setActiveFieldId,
      activeField,
      activeFieldSummary,
      sensors,
      addSensor,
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

