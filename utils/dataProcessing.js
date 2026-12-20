// utils/dataProcessing.js
// Data processing, normalization, demonstration irrigation rules, and alert generation for E-Kisaan

export const THRESHOLDS = {
  moisture: {
    criticalLow: 20,
    warningLow: 28,
    optimalMin: 30,
    optimalMax: 48,
    saturatedHigh: 60,
  },
  temperature: {
    cold: 18,
    optimalMax: 32,
    heatStress: 38,
  },
  weather: {
    highRainProb: 60,
    significantRainMm: 10,
    heavyRainMm: 15,
    heatStressTemp: 32,
    warmTemp: 27,
  },
};

/**
 * Returns true only when a sensor is Online and has a valid numeric moisture reading.
 * Offline, Stale Data, and Abnormal sensors are never treated as current live telemetry.
 */
export function isSensorReadingValid(sensor) {
  if (!sensor || sensor.status !== "Online") return false;
  const val = sensor.soilMoisture;
  return val !== null && val !== undefined && val !== "" && !Number.isNaN(Number(val));
}

/**
 * Returns all sensors linked to a given field.
 */
export function getFieldSensors(field, sensors = []) {
  if (!field) return [];
  return sensors.filter(
    (s) => field.sensors?.includes(s.id) || s.fieldId === field.id
  );
}

export function getCropMoistureThresholds(cropType = "", growthStage = "") {
  const c = String(cropType || "").toLowerCase();
  const s = String(growthStage || "").toLowerCase();
  if (c.includes("groundnut")) {
    if (s.includes("pod") || s.includes("pegging") || s.includes("flower")) {
      return { criticalLow: 22, warningLow: 30, optimalMin: 36, optimalMax: 46, saturatedHigh: 58 };
    }
    return { criticalLow: 22, warningLow: 29, optimalMin: 35, optimalMax: 45, saturatedHigh: 58 };
  }
  if (c.includes("sugarcane")) {
    return { criticalLow: 25, warningLow: 34, optimalMin: 40, optimalMax: 55, saturatedHigh: 68 };
  }
  if (c.includes("maize")) {
    return { criticalLow: 22, warningLow: 28, optimalMin: 34, optimalMax: 48, saturatedHigh: 60 };
  }
  if (c.includes("cotton")) {
    if (s.includes("flower") || s.includes("boll")) {
      return { criticalLow: 20, warningLow: 27, optimalMin: 32, optimalMax: 48, saturatedHigh: 60 };
    }
    return { criticalLow: 20, warningLow: 26, optimalMin: 30, optimalMax: 46, saturatedHigh: 60 };
  }
  return { criticalLow: 20, warningLow: 27, optimalMin: 32, optimalMax: 46, saturatedHigh: 60 };
}

/**
 * Resolves effective moisture thresholds for a sensor/field, falling back to crop-specific defaults.
 */
export function getEffectiveThresholds(thresholds = null, cropType = "", growthStage = "") {
  const cropDefaults = getCropMoistureThresholds(cropType, growthStage);
  if (cropType) {
    return cropDefaults;
  }
  return {
    criticalLow: thresholds?.criticalLow ?? cropDefaults.criticalLow,
    warningLow: thresholds?.warningLow ?? cropDefaults.warningLow,
    optimalMin: thresholds?.optimalMin ?? cropDefaults.optimalMin,
    optimalMax: thresholds?.optimalMax ?? cropDefaults.optimalMax,
    saturatedHigh:
      thresholds?.criticalHigh ??
      thresholds?.saturatedHigh ??
      cropDefaults.saturatedHigh,
  };
}

/**
 * Summarizes live vs unavailable sensor telemetry for a field.
 */
export function getFieldMoistureSummary(field, sensors = []) {
  const linked = getFieldSensors(field, sensors);
  const validSensors = linked.filter(isSensorReadingValid);
  const offlineSensors = linked.filter((s) => s.status === "Offline");
  const staleSensors = linked.filter((s) => s.status === "Stale Data");
  const abnormalSensors = linked.filter((s) => s.status === "Abnormal");

  if (validSensors.length === 0) {
    let unavailableReason = "no_sensors";
    if (staleSensors.length > 0 && offlineSensors.length === 0 && abnormalSensors.length === 0) {
      unavailableReason = "stale";
    } else if (abnormalSensors.length > 0 && offlineSensors.length === 0 && staleSensors.length === 0) {
      unavailableReason = "abnormal";
    } else if (offlineSensors.length > 0 || staleSensors.length > 0 || abnormalSensors.length > 0) {
      unavailableReason = "offline_or_stale";
    }

    return {
      hasValidReading: false,
      moisture: null,
      soilTemperature: null,
      primarySensor: linked.find((s) => s.id === field?.primarySensorId) || linked[0] || null,
      validSensors: [],
      offlineSensors,
      staleSensors,
      abnormalSensors,
      linkedSensors: linked,
      thresholds: getEffectiveThresholds(linked[0]?.thresholds, field?.cropType, field?.growthStage),
      unavailableReason,
    };
  }

  const primaryValid =
    validSensors.find((s) => s.id === field?.primarySensorId) || validSensors[0];

  const avgMoisture = Number(
    (
      validSensors.reduce((sum, s) => sum + Number(s.soilMoisture), 0) /
      validSensors.length
    ).toFixed(1)
  );

  const temps = validSensors
    .map((s) => s.soilTemperature)
    .filter((t) => t !== null && t !== undefined && !Number.isNaN(Number(t)));
  const avgTemp =
    temps.length > 0
      ? Number((temps.reduce((sum, t) => sum + Number(t), 0) / temps.length).toFixed(1))
      : null;

  return {
    hasValidReading: true,
    moisture: validSensors.length === 1 ? Number(validSensors[0].soilMoisture) : avgMoisture,
    soilTemperature: avgTemp,
    primarySensor: primaryValid,
    validSensors,
    offlineSensors,
    staleSensors,
    abnormalSensors,
    linkedSensors: linked,
    thresholds: getEffectiveThresholds(primaryValid.thresholds, field?.cropType, field?.growthStage),
    unavailableReason: null,
  };
}

/**
 * Classifies soil moisture into farmer-friendly statuses using sensor or default thresholds.
 */
export function classifySoilMoisture(moisture, cropType = "general", customThresholds = null) {
  if (moisture === null || moisture === undefined || Number.isNaN(Number(moisture))) {
    return {
      category: "MISSING",
      label: "Reading Unavailable",
      shortLabel: "Unavailable",
      severity: "Warning",
      color: "text-slate-500",
      bgColor: "bg-slate-100",
      advice: "Sensor telemetry is unavailable. Verify node power and connectivity.",
    };
  }

  const val = Number(moisture);
  const t = getEffectiveThresholds(customThresholds, cropType);

  if (val < t.criticalLow) {
    return {
      category: "CRITICAL_LOW",
      label: "Critically Dry (Wilting Risk)",
      shortLabel: "Critically Dry",
      severity: "Critical",
      color: "text-rose-700",
      bgColor: "bg-rose-50",
      advice: `Soil moisture (${val}%) is below ${t.criticalLow}%. Root zone is experiencing severe water stress. Immediate irrigation check recommended.`,
    };
  }

  if (val < t.warningLow) {
    return {
      category: "WARNING_LOW",
      label: "Low Moisture (Irrigation Advisable)",
      shortLabel: "Low Moisture",
      severity: "Warning",
      color: "text-amber-800",
      bgColor: "bg-amber-50",
      advice: `Moisture (${val}%) has dropped below the ${t.warningLow}% threshold. Check weather forecast before turning on the motor.`,
    };
  }

  if (val <= t.optimalMax) {
    return {
      category: "OPTIMAL",
      label: "Optimal (Healthy)",
      shortLabel: "Optimal (Healthy)",
      severity: "Healthy",
      color: "text-emerald-700",
      bgColor: "bg-emerald-50",
      advice: `Moisture (${val}%) is within ideal root zone capacity (${t.optimalMin}% - ${t.optimalMax}%). No immediate irrigation required.`,
    };
  }

  if (val < t.saturatedHigh) {
    return {
      category: "HIGH_MOISTURE",
      label: "High Moisture (Above Optimal)",
      shortLabel: "High Moisture",
      severity: "Healthy",
      color: "text-sky-700",
      bgColor: "bg-sky-50",
      advice: `Moisture (${val}%) is above optimal range (${t.optimalMax}%). Hold irrigation until moisture recedes.`,
    };
  }

  return {
    category: "HIGH_SATURATED",
    label: "Saturated / Excessive Water",
    shortLabel: "Saturated",
    severity: "Warning",
    color: "text-blue-800",
    bgColor: "bg-blue-50",
    advice: `Soil is saturated (${val}%). Avoid any irrigation and ensure drainage outlets are free of debris to prevent root asphyxiation.`,
  };
}

/**
 * Classifies soil temperature.
 */
export function classifySoilTemperature(temp) {
  if (temp === null || temp === undefined || Number.isNaN(Number(temp))) {
    return { category: "MISSING", label: "Unavailable" };
  }
  const t = Number(temp);
  if (t < THRESHOLDS.temperature.cold) {
    return { category: "COLD", label: "Cold Soil (<18°C)" };
  }
  if (t <= THRESHOLDS.temperature.optimalMax) {
    return { category: "OPTIMAL", label: "Favorable (18°C - 32°C)" };
  }
  return { category: "HEAT_STRESS", label: "Elevated Heat Stress (>32°C)" };
}

/**
 * Derives display subtexts and farmer weather advisory from current weather state (Demonstration Rules).
 */
export function evaluateWeatherConditions(weather) {
  const temp = Number(weather?.temperature ?? 0);
  const humidity = Number(weather?.airHumidity ?? 0);
  const wind = Number(weather?.windSpeed ?? 0);
  const rainProb = Number(weather?.rainProbability ?? 0);
  const rainfall = Number(weather?.expectedRainfall ?? 0);

  const hasRainAlert =
    rainProb >= THRESHOLDS.weather.highRainProb ||
    rainfall >= THRESHOLDS.weather.significantRainMm;

  const tempSubtext =
    temp >= THRESHOLDS.weather.heatStressTemp
      ? "High Heat Stress"
      : temp >= THRESHOLDS.weather.warmTemp
      ? "Warm Daytime"
      : temp < 18
      ? "Cool Conditions"
      : "Optimal Range";

  const humiditySubtext =
    humidity >= 70 ? "High Moisture" : humidity >= 45 ? "Moderate Humidity" : "Dry Air";

  const windSubtext =
    wind >= 25 ? "Strong Wind" : wind >= 12 ? "Gentle Breeze" : "Calm Wind";

  const rainProbSubtext =
    rainProb >= 70
      ? "High Probability"
      : rainProb >= 40
      ? "Moderate Chance"
      : "Low Probability";

  const rainfallSubtext =
    rainfall >= 15
      ? "Moderate Shower"
      : rainfall >= 5
      ? "Light Rain"
      : rainfall > 0
      ? "Trace Drizzle"
      : "Dry Forecast";

  let conditionShort = weather?.condition || "Clear";
  if (weather?.conditionCode === "RAIN" || rainProb >= 60) {
    conditionShort = "Rain Likely";
  } else if (weather?.conditionCode === "SUNNY") {
    conditionShort = "Sunny / Clear";
  } else if (weather?.conditionCode === "CLOUDY") {
    conditionShort = "Partly Cloudy";
  } else if (weather?.conditionCode === "HOT") {
    conditionShort = "Hot & Dry";
  }

  const advisorySummary =
    weather?.summary ||
    (hasRainAlert
      ? `Rain probability is ${rainProb}% with ~${rainfall} mm expected. Postpone routine irrigation and check field drainage channels.`
      : temp >= THRESHOLDS.weather.heatStressTemp
      ? `High daytime temperature (${temp}°C) increases evaporation. Schedule any required irrigation for early morning or after sunset.`
      : `Clear micro-climate (${temp}°C, ${rainProb}% rain chance). Base irrigation strictly on live root-zone soil moisture.`);

  const badgeText = hasRainAlert
    ? `Rain Alert • ${rainProb}%`
    : temp >= THRESHOLDS.weather.heatStressTemp
    ? `Heat Watch • ${temp}°C`
    : `Clear Window`;

  return {
    hasRainAlert,
    tempSubtext,
    humiditySubtext,
    windSubtext,
    rainProbSubtext,
    rainfallSubtext,
    conditionShort,
    conditionSubtext: weather?.condition || conditionShort,
    advisorySummary,
    badgeText,
  };
}

/**
 * Computes field-specific irrigation advice from valid Online sensor readings and weather data.
 * Demonstration Rule Engine: never treats Offline, Stale Data, or Abnormal readings as current.
 */
export function computeIrrigationAdvice(field, sensors = [], weather = {}) {
  if (!field) {
    return {
      fieldId: "",
      fieldName: "Registered Field",
      needsIrrigation: null,
      urgency: "UNAVAILABLE",
      hasValidReading: false,
      moistureValue: null,
      pumpStatus: "Manual Check Required",
      recommendedTime: "Awaiting field selection",
      suggestedWaterQuantity: "Unavailable",
      timingNote: "Select a registered field to evaluate demonstration rules",
      quantityNote: "No active field selected",
      reason: "No active field is selected to evaluate sensor and weather conditions.",
      action: "Select or register a field with an active online sensor.",
      ruleLabel: "Demo Rule • No Field",
      isDemoPrediction: true,
      validSensorIds: [],
      ignoredSensorIds: [],
    };
  }

  const summary = getFieldMoistureSummary(field, sensors);
  const rainProb = Number(weather?.rainProbability ?? 0);
  const expectedRain = Number(weather?.expectedRainfall ?? 0);
  const areaAcres = Number(field.area || 1);
  const rainLikely =
    rainProb >= THRESHOLDS.weather.highRainProb ||
    expectedRain >= THRESHOLDS.weather.significantRainMm;

  const ignoredSensors = [
    ...summary.offlineSensors,
    ...summary.staleSensors,
    ...summary.abnormalSensors,
  ];
  const ignoredSensorIds = ignoredSensors.map((s) => s.id);
  const validSensorIds = summary.validSensors.map((s) => s.id);

  // Rule 0: Guard against missing, offline, stale, or abnormal sensor telemetry
  if (!summary.hasValidReading) {
    let reasonDetail =
      "No active online moisture sensors are linked to this field.";
    let actionDetail =
      "Inspect field soil manually and pair or restore an online moisture probe before automating irrigation.";

    if (summary.unavailableReason === "stale") {
      reasonDetail = `Linked sensor (${ignoredSensorIds.join(", ")}) is reporting Stale Data. Demonstration rules do not generate irrigation schedules from outdated readings.`;
      actionDetail =
        "Check sensor gateway sync or enter a verified manual field reading on the Sensors page.";
    } else if (summary.unavailableReason === "abnormal") {
      reasonDetail = `Linked sensor (${ignoredSensorIds.join(", ")}) reported an Abnormal reading. Excluded from automated advice to prevent false pumping.`;
      actionDetail =
        "Inspect probe wiring and soil contact, or record a verified manual measurement.";
    } else if (ignoredSensorIds.length > 0) {
      reasonDetail = `All linked sensors (${ignoredSensorIds.join(", ")}) are currently Offline or Stale. No current live moisture reading is available.`;
      actionDetail =
        "Check sensor battery/connectivity and inspect root-zone moisture manually before turning on the motor pump.";
    }

    return {
      fieldId: field.id,
      fieldName: field.name,
      needsIrrigation: null,
      urgency: "UNAVAILABLE",
      hasValidReading: false,
      moistureValue: null,
      pumpStatus: "Manual Check Required",
      recommendedTime: "Awaiting live sensor reading",
      suggestedWaterQuantity: "Cannot calculate (Sensor offline / stale)",
      timingNote: "Excluded offline, stale, and abnormal readings per safety rule",
      quantityNote: "Live moisture telemetry required before estimating liters",
      reason: reasonDetail,
      action: actionDetail,
      ruleLabel: "Demo Rule • Telemetry Unavailable",
      isDemoPrediction: true,
      validSensorIds: [],
      ignoredSensorIds,
    };
  }

  const m = summary.moisture;
  const t = summary.thresholds;
  const ignoredNote =
    ignoredSensorIds.length > 0
      ? ` (Ignored offline/stale node: ${ignoredSensorIds.join(", ")})`
      : "";

  // Rule 1: Saturated soil (>= saturatedHigh)
  if (m >= t.saturatedHigh) {
    return {
      fieldId: field.id,
      fieldName: field.name,
      needsIrrigation: false,
      urgency: "NO_IRRIGATION",
      hasValidReading: true,
      moistureValue: m,
      pumpStatus: "OFF (Saturated)",
      recommendedTime: "Do not irrigate • Monitor drainage",
      suggestedWaterQuantity: "0 Liters (Root zone saturated)",
      timingNote: "Hold pumping until moisture drops below optimal upper limit",
      quantityNote: `Current moisture ${m}% exceeds ${t.saturatedHigh}% saturation threshold`,
      reason: `Live sensor (${validSensorIds.join(", ")}) shows ${m}% soil moisture, above the ${t.saturatedHigh}% saturation limit${ignoredNote}. Additional water risks root asphyxiation.`,
      action:
        "Keep motor pump turned off. Open and clear field drainage trenches immediately.",
      ruleLabel: "Demo Rule • Saturation Guard",
      isDemoPrediction: true,
      validSensorIds,
      ignoredSensorIds,
    };
  }

  // Rule 2: Critically dry (< criticalLow)
  if (m < t.criticalLow) {
    if (rainProb >= 80 && expectedRain >= THRESHOLDS.weather.heavyRainMm) {
      return {
        fieldId: field.id,
        fieldName: field.name,
        needsIrrigation: false,
        urgency: "STANDBY",
        hasValidReading: true,
        moistureValue: m,
        pumpStatus: "STANDBY (Heavy Rain Imminent)",
        recommendedTime: "Wait 4-6 hrs for imminent rain, else irrigate immediately",
        suggestedWaterQuantity: `0 L now (If rain misses: ~${Math.round(areaAcres * 2200).toLocaleString()} L)`,
        timingNote: `Rain probability is ${rainProb}% (~${expectedRain} mm expected)`,
        quantityNote: "Emergency reserve dose calculated from field acreage",
        reason: `Live moisture is critically low at ${m}% (below ${t.criticalLow}%), but heavy rain (${rainProb}%, ~${expectedRain} mm) is imminent${ignoredNote}.`,
        action:
          "Keep drip system primed. If rain does not arrive within 4-6 hours, start emergency irrigation immediately.",
        ruleLabel: "Demo Rule • Critical Moisture + Rain Watch",
        isDemoPrediction: true,
        validSensorIds,
        ignoredSensorIds,
      };
    }

    const liters = Math.round(areaAcres * 2200);
    return {
      fieldId: field.id,
      fieldName: field.name,
      needsIrrigation: true,
      urgency: "CRITICAL",
      hasValidReading: true,
      moistureValue: m,
      pumpStatus: "ON (Emergency Irrigation)",
      recommendedTime: "Immediate (Early Morning / Post-Sunset)",
      suggestedWaterQuantity: `~${liters.toLocaleString()} Liters (${areaAcres} acres)`,
      timingNote: "Avoid midday heat (12 PM - 3 PM) to minimize evaporation loss",
      quantityNote: `Demo rule: ~2,200 L/acre recovery cycle for ${field.cropType}`,
      reason: `Live sensor (${validSensorIds.join(", ")}) reports critically low moisture at ${m}% (below ${t.criticalLow}% wilting threshold) with low rainfall relief (${rainProb}%)${ignoredNote}.`,
      action: `Start drip/irrigation cycle immediately for ${field.name} to prevent crop wilting stress.`,
      ruleLabel: "Demo Rule • Critical Low Moisture",
      isDemoPrediction: true,
      validSensorIds,
      ignoredSensorIds,
    };
  }

  // Rule 3: Low moisture (< warningLow)
  if (m < t.warningLow) {
    if (rainLikely) {
      const fallbackLiters = Math.round(areaAcres * 1500);
      return {
        fieldId: field.id,
        fieldName: field.name,
        needsIrrigation: false,
        urgency: "STANDBY",
        hasValidReading: true,
        moistureValue: m,
        pumpStatus: "OFF (Standby - Rain Pending)",
        recommendedTime: "Wait for rain window; else tomorrow 6:00 AM - 8:00 AM",
        suggestedWaterQuantity: `0 L now (Fallback: ~${fallbackLiters.toLocaleString()} L light drip)`,
        timingNote: `Coordinated with ${rainProb}% local rain probability (~${expectedRain} mm)`,
        quantityNote: "Natural rain can replenish soil without motorized pumping",
        reason: `Live moisture in ${field.name} is ${m}% (below ${t.warningLow}% threshold), but local forecast shows ${rainProb}% rain probability (~${expectedRain} mm)${ignoredNote}.`,
        action:
          "Hold motor pump for now. If afternoon rain bypasses this block, schedule a light 45-minute drip cycle tomorrow morning.",
        ruleLabel: "Demo Rule • Low Moisture + Rain Standby",
        isDemoPrediction: true,
        validSensorIds,
        ignoredSensorIds,
      };
    }

    const liters = Math.round(areaAcres * 1600);
    return {
      fieldId: field.id,
      fieldName: field.name,
      needsIrrigation: true,
      urgency: "ADVISABLE",
      hasValidReading: true,
      moistureValue: m,
      pumpStatus: "RECOMMENDED (Drip ON)",
      recommendedTime: "Tomorrow Early Morning (6:00 AM - 8:00 AM)",
      suggestedWaterQuantity: `~${liters.toLocaleString()} Liters (${areaAcres} acres)`,
      timingNote: "Early morning drip maximizes root absorption with minimal evaporation",
      quantityNote: `Demo rule: ~1,600 L/acre replenishment for ${field.cropType}`,
      reason: `Live sensor (${validSensorIds.join(", ")}) reads ${m}% moisture, below the ${t.warningLow}% threshold, and rain probability is low (${rainProb}%)${ignoredNote}.`,
      action: `Schedule a targeted drip irrigation cycle (~${liters.toLocaleString()} L) during cool morning hours.`,
      ruleLabel: "Demo Rule • Low Moisture Replenishment",
      isDemoPrediction: true,
      validSensorIds,
      ignoredSensorIds,
    };
  }

  // Rule 4: Optimal moisture (warningLow <= m <= optimalMax)
  if (m <= t.optimalMax) {
    return {
      fieldId: field.id,
      fieldName: field.name,
      needsIrrigation: false,
      urgency: "NO_IRRIGATION",
      hasValidReading: true,
      moistureValue: m,
      pumpStatus: "OFF",
      recommendedTime: rainLikely
        ? "Postpone until after rain window"
        : "Re-evaluate in 24-48 hours",
      suggestedWaterQuantity: rainLikely
        ? `0 Liters (Natural rain expected: ~${expectedRain} mm)`
        : "0 Liters (Root zone moisture optimal)",
      timingNote: rainLikely
        ? "Coordinated with local precipitation window"
        : "Moisture comfortably inside target root-zone band",
      quantityNote: rainLikely
        ? "Natural rainfall replaces motorized groundwater pumping"
        : `Target band ${t.optimalMin}% - ${t.optimalMax}% satisfied`,
      reason: rainLikely
        ? `Live moisture is healthy at ${m}% (target ${t.optimalMin}%-${t.optimalMax}%) and rain probability is ${rainProb}% (~${expectedRain} mm)${ignoredNote}. Irrigating now wastes power and risks runoff.`
        : `Live sensor (${validSensorIds.join(", ")}) confirms healthy root-zone moisture at ${m}% (within ${t.optimalMin}%-${t.optimalMax}%)${ignoredNote}.`,
      action: rainLikely
        ? "Keep motor pump turned off. Inspect drainage channels at the lower end of the field to ensure easy rainwater runoff."
        : "Keep motor pump turned off and continue routine telemetry monitoring.",
      ruleLabel: "Demo Rule • Optimal Moisture + Weather Check",
      isDemoPrediction: true,
      validSensorIds,
      ignoredSensorIds,
    };
  }

  // Rule 5: Above optimal (optimalMax < m < saturatedHigh)
  return {
    fieldId: field.id,
    fieldName: field.name,
    needsIrrigation: false,
    urgency: "NO_IRRIGATION",
    hasValidReading: true,
    moistureValue: m,
    pumpStatus: "OFF",
    recommendedTime: "Postpone until moisture drops below 48%",
    suggestedWaterQuantity: "0 Liters (Moisture above optimal band)",
    timingNote: "Allow natural soil drainage and crop uptake",
    quantityNote: `Current moisture ${m}% is above ${t.optimalMax}% optimal cap`,
    reason: `Live moisture is ${m}%, already above the ${t.optimalMax}% upper optimal limit${ignoredNote}.`,
    action:
      "Keep pump switched off and monitor drainage if additional rain falls.",
    ruleLabel: "Demo Rule • High Moisture Hold",
    isDemoPrediction: true,
    validSensorIds,
    ignoredSensorIds,
  };
}

/**
 * Generates dynamic, rule-driven "What Should I Do Today?" directives from live context state.
 */
export function generateDailyRecommendations(
  activeField,
  fields = [],
  sensors = [],
  weather = {},
  activeAdvice = null
) {
  const recommendations = [];
  const temp = Number(weather?.temperature ?? 0);
  const rainProb = Number(weather?.rainProbability ?? 0);
  const expectedRain = Number(weather?.expectedRainfall ?? 0);
  const weatherEval = evaluateWeatherConditions(weather);

  // Directive 1: Weather & Drainage / Evaporation
  if (weatherEval.hasRainAlert) {
    recommendations.push({
      id: "REC_WEATHER_RAIN",
      type: "RAIN",
      title: "Rain Forecast & Drainage Advisory",
      badge: `Rain Alert (${rainProb}%)`,
      tone: "rain",
      situation: `${rainProb}% probability of rainfall (expected ~${expectedRain} mm) in ${weather?.location || "your region"}.`,
      impact:
        "Waterlogging in low-lying root zones can suffocate roots and cause fertilizer leaching if outlets are blocked.",
      precaution:
        "Avoid unnecessary motor pumping today. Check that field bund outlets are clear.",
      action:
        "Inspect boundary drainage trenches and clear weeds or blockages before showers arrive.",
      reason:
        "Unrestricted drainage channels divert excess rainwater safely rather than flooding the root zone.",
      spokenSummary: `Rain probability is ${rainProb} percent with about ${expectedRain} millimeters expected. Avoid unnecessary irrigation and keep field drainage channels clear.`,
    });
  } else if (temp >= THRESHOLDS.weather.warmTemp) {
    recommendations.push({
      id: "REC_WEATHER_HEAT",
      type: "TEMP",
      title:
        temp >= THRESHOLDS.weather.heatStressTemp
          ? "High Heat & Evaporation Warning"
          : "Daytime Evaporation Precaution",
      badge: `Temp ${temp}°C`,
      tone: "heat",
      situation: `Daytime temperature is ${temp}°C with ${weather?.airHumidity ?? "--"}% air humidity and ${rainProb}% rain chance.`,
      impact:
        "Midday heat accelerates topsoil evaporation, reducing water reaching deep crop roots.",
      precaution:
        "Avoid irrigating during peak afternoon heat (12 PM - 3 PM) to prevent evaporation loss.",
      action:
        "Schedule any needed irrigation strictly in early morning (6 AM - 8 AM) or after sunset.",
      reason:
        "Cool-hour irrigation delivers maximum water penetration directly to roots with minimal evaporation waste.",
      spokenSummary: `Current temperature is ${temp} degrees Celsius. If irrigation is needed, run drip cycles in early morning or evening hours to avoid evaporation loss.`,
    });
  } else {
    recommendations.push({
      id: "REC_WEATHER_CLEAR",
      type: "TEMP",
      title: "Favorable Micro-Climate Window",
      badge: `${temp}°C • Low Rain`,
      tone: "optimal",
      situation: `Local weather is ${weather?.condition || "stable"} at ${temp}°C with ${rainProb}% rain probability.`,
      impact:
        "Low evaporation stress allows predictable root-zone moisture retention across blocks.",
      precaution:
        "Rely on verified online sensor readings rather than fixed calendar pumping.",
      action:
        "Follow each field's live moisture status before starting motorized irrigation.",
      reason:
        "Sensor-guided scheduling saves groundwater and electricity without risking crop stress.",
      spokenSummary: `Weather is stable at ${temp} degrees Celsius with low rain chance. Follow live online sensor moisture before running your pump.`,
    });
  }

  // Directive 2: Active Field (or Farm-wide Valid Moisture) Irrigation Guidance
  const advice =
    activeAdvice || computeIrrigationAdvice(activeField, sensors, weather);

  if (!advice.hasValidReading) {
    recommendations.push({
      id: "REC_FIELD_UNAVAILABLE",
      type: "MOISTURE",
      title: `${activeField?.name || "Active Field"} Telemetry Unavailable`,
      badge: "Offline / Stale Guard",
      tone: "warning",
      situation: advice.reason,
      impact:
        "Relying on offline or stale readings can cause silent over-watering or unexpected crop wilting.",
      precaution:
        "Do not run automated schedules from outdated numbers. Verify soil moisture by hand.",
      action: advice.action,
      reason:
        "E-Kisaan demonstration rules block stale/offline telemetry from driving irrigation advice.",
      spokenSummary: `Live sensor telemetry for ${activeField?.name || "the active field"} is unavailable because sensors are offline or stale. Inspect the field manually before irrigating.`,
    });
  } else if (advice.needsIrrigation) {
    recommendations.push({
      id: "REC_FIELD_IRRIGATE",
      type: "MOISTURE",
      title: `${activeField?.name || "Active Field"} Needs Irrigation`,
      badge:
        advice.urgency === "CRITICAL"
          ? `Critical (${advice.moistureValue}%)`
          : `Low Moisture (${advice.moistureValue}%)`,
      tone: advice.urgency === "CRITICAL" ? "critical" : "warning",
      situation: `Live moisture is ${advice.moistureValue}% in ${activeField?.name} (${activeField?.cropType}, ${activeField?.growthStage || "active stage"}).`,
      impact:
        "Continued moisture deficit during active crop growth can reduce yield and pod/boll fill.",
      precaution:
        "Irrigate during cool hours and avoid over-saturation beyond target capacity.",
      action: `${advice.action} Suggested volume: ${advice.suggestedWaterQuantity}.`,
      reason: advice.reason,
      spokenSummary: `${activeField?.name} moisture is low at ${advice.moistureValue} percent. ${advice.action}`,
    });
  } else {
    // Check if another registered field has valid low moisture worth flagging
    const otherLowField = fields
      .filter((f) => f.id !== activeField?.id)
      .map((f) => ({
        field: f,
        advice: computeIrrigationAdvice(f, sensors, weather),
      }))
      .find(
        (item) =>
          item.advice.hasValidReading &&
          (item.advice.needsIrrigation || item.advice.urgency === "STANDBY")
      );

    if (otherLowField) {
      const f = otherLowField.field;
      const a = otherLowField.advice;
      recommendations.push({
        id: "REC_OTHER_FIELD_LOW",
        type: "MOISTURE",
        title: `${f.name} Moisture Attention`,
        badge: `${a.moistureValue}% Moisture`,
        tone: "warning",
        situation: `Active block (${activeField?.name}) is at ${advice.moistureValue}%, while ${f.name} (${f.cropType}) reports ${a.moistureValue}% moisture.`,
        impact: `${f.soilType} drains faster; prolonged deficit during ${f.growthStage || "growth"} can stress roots.`,
        precaution:
          weatherEval.hasRainAlert
            ? "Wait to see if expected rainfall reaches this block before pumping."
            : "Prepare drip lines for scheduled morning irrigation.",
        action: a.action,
        reason: a.reason,
        spokenSummary: `${f.name} moisture is at ${a.moistureValue} percent. ${a.action}`,
      });
    } else {
      recommendations.push({
        id: "REC_FIELD_HEALTHY",
        type: "MOISTURE",
        title: `${activeField?.name || "Active Field"} Moisture Healthy`,
        badge: `${advice.moistureValue}% Optimal`,
        tone: "optimal",
        situation: `Live telemetry confirms ${advice.moistureValue}% root-zone moisture in ${activeField?.name}.`,
        impact:
          "Keeping moisture within target bounds supports healthy root respiration and saves pumping power.",
        precaution: "Keep motor pump switched off to avoid waterlogging or leaching.",
        action: advice.action,
        reason: advice.reason,
        spokenSummary: `${activeField?.name} soil moisture is healthy at ${advice.moistureValue} percent. Keep the pump off today.`,
      });
    }
  }

  // Directive 3: Hardware Health Check for any Offline / Stale / Abnormal sensors across the farm
  const unhealthySensors = sensors.filter((s) => s.status !== "Online");
  if (unhealthySensors.length > 0) {
    const ids = unhealthySensors.map((s) => `${s.id} (${s.status})`).join(", ");
    recommendations.push({
      id: "REC_SENSOR_HEALTH",
      type: "SENSOR",
      title: "Sensor Node Inspection Needed",
      badge: `${unhealthySensors.length} Node(s) Flagged`,
      tone: "warning",
      situation: `Unhealthy telemetry status detected on: ${ids}.`,
      impact:
        "Excluded nodes cannot contribute live readings to irrigation decisions until restored.",
      precaution:
        "Never use readings from offline, stale, or abnormal sensors as current soil status.",
      action:
        "Inspect node battery, solar panel, and gateway signal, or enter a verified manual reading on the Sensors page.",
      reason:
        "Accurate automated advisories depend on fresh, verified sensor packets.",
      spokenSummary: `${unhealthySensors.length} sensor node requires inspection: ${unhealthySensors.map((s) => s.id).join(", ")}. Do not rely on outdated readings.`,
    });
  }

  return recommendations;
}

/**
 * Normalizes and validates sensor telemetry payload.
 * Clears numeric readings when status is Offline so stale values are never mistaken for live data.
 */
export function normalizeSensorPayload(payload) {
  const requestedStatus = payload.status || "Online";

  if (requestedStatus === "Offline") {
    return {
      ...payload,
      soilMoisture: null,
      soilTemperature: null,
      soilHumidity: null,
      status: "Offline",
      lastUpdated: "Just marked Offline (Manual Input)",
    };
  }

  const moisture =
    payload.soilMoisture !== undefined && payload.soilMoisture !== "" && payload.soilMoisture !== null
      ? Number(Number(payload.soilMoisture).toFixed(1))
      : null;

  const temp =
    payload.soilTemperature !== undefined && payload.soilTemperature !== "" && payload.soilTemperature !== null
      ? Number(Number(payload.soilTemperature).toFixed(1))
      : null;

  const humidity =
    payload.soilHumidity !== undefined && payload.soilHumidity !== "" && payload.soilHumidity !== null
      ? Number(Number(payload.soilHumidity).toFixed(1))
      : null;

  // Check for physically impossible spikes (abnormal detection)
  let status = requestedStatus;
  if (
    status === "Online" &&
    moisture !== null &&
    (moisture > 95 || (moisture < 5 && temp !== null && temp > 45))
  ) {
    status = "Abnormal";
  }

  const lastUpdated =
    status === "Stale Data"
      ? "Stale / Outdated (Manual Input)"
      : status === "Abnormal"
      ? "Flagged Abnormal (Manual Input)"
      : "Just now (Manual Input)";

  return {
    ...payload,
    soilMoisture: moisture,
    soilTemperature: temp,
    soilHumidity: humidity,
    status,
    lastUpdated,
  };
}

/**
 * Generates an agricultural or hardware alert from manual or live sensor updates.
 * Skips moisture-threshold irrigation alerts when the sensor is Offline, Stale Data, or Abnormal.
 */
export function generateAlertForReading(
  sensorId,
  fieldName,
  moisture,
  temp,
  status = "Online",
  customThresholds = null
) {
  if (status === "Offline") {
    return {
      id: `ALT_MANUAL_${Date.now()}`,
      severity: "Critical",
      fieldName: fieldName || "Registered Field",
      sensorId,
      timestamp: "Just now",
      title: `Sensor ${sensorId} Marked Offline`,
      explanation: `Sensor ${sensorId} in ${fieldName || "field"} is Offline. Previous readings are excluded from irrigation recommendations.`,
      recommendedAction:
        "Inspect sensor power/connectivity before relying on automated schedules.",
      isRead: false,
    };
  }

  if (status === "Stale Data") {
    return {
      id: `ALT_MANUAL_${Date.now()}`,
      severity: "Warning",
      fieldName: fieldName || "Registered Field",
      sensorId,
      timestamp: "Just now",
      title: `Sensor ${sensorId} Reporting Stale Data`,
      explanation: `Sensor ${sensorId} telemetry is marked stale and will not be treated as current for irrigation advice.`,
      recommendedAction:
        "Check gateway sync or submit a fresh verified soil moisture reading.",
      isRead: false,
    };
  }

  if (status === "Abnormal") {
    return {
      id: `ALT_MANUAL_${Date.now()}`,
      severity: "Warning",
      fieldName: fieldName || "Registered Field",
      sensorId,
      timestamp: "Just now",
      title: `Abnormal Reading Detected on ${sensorId}`,
      explanation: `Sensor ${sensorId} recorded an anomalous reading (${moisture ?? "--"}%). Excluded from irrigation advice.`,
      recommendedAction:
        "Verify probe placement in root zone soil and recalibrate if needed.",
      isRead: false,
    };
  }

  if (moisture === null || moisture === undefined || Number.isNaN(Number(moisture))) {
    return null;
  }

  const mVal = Number(moisture);
  const t = getEffectiveThresholds(customThresholds);

  if (mVal < t.criticalLow) {
    return {
      id: `ALT_MANUAL_${Date.now()}`,
      severity: "Critical",
      fieldName: fieldName || "Registered Field",
      sensorId,
      timestamp: "Just now",
      title: `Critical Soil Moisture Alert (${mVal}%)`,
      explanation: `Sensor ${sensorId} reports root zone moisture at ${mVal}%, below the safe ${t.criticalLow}% wilting threshold.`,
      recommendedAction:
        "Inspect the field immediately. If weather does not show imminent rainfall, initiate emergency irrigation cycle.",
      isRead: false,
    };
  }

  if (mVal < t.warningLow) {
    return {
      id: `ALT_MANUAL_${Date.now()}`,
      severity: "Warning",
      fieldName: fieldName || "Registered Field",
      sensorId,
      timestamp: "Just now",
      title: `Low Soil Moisture Warning (${mVal}%)`,
      explanation: `Soil moisture in ${fieldName} has dropped to ${mVal}% (below ${t.warningLow}% threshold).`,
      recommendedAction:
        "Check afternoon weather forecast. If no rain is expected, schedule a light drip cycle early tomorrow morning.",
      isRead: false,
    };
  }

  if (mVal >= t.saturatedHigh) {
    return {
      id: `ALT_MANUAL_${Date.now()}`,
      severity: "Warning",
      fieldName: fieldName || "Registered Field",
      sensorId,
      timestamp: "Just now",
      title: `High Soil Water Saturation (${mVal}%)`,
      explanation: `Root zone moisture is at ${mVal}% (above ${t.saturatedHigh}%), indicating saturation or waterlogging risk.`,
      recommendedAction:
        "Ensure field drainage trenches are open and unblocked. Keep motorized pump turned off.",
      isRead: false,
    };
  }

  return null;
}
