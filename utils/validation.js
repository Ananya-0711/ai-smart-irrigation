// utils/validation.js
// Input validation utilities for E-Kisaan agricultural forms

export function validatePhone(phone) {
  if (!phone) return "Phone number is required";
  const clean = phone.toString().trim().replace(/\D/g, "");
  if (!/^[6-9]\d{9}$/.test(clean)) {
    return "Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9";
  }
  return null;
}

export function validateFarmer(data) {
  const errors = {};
  if (!data.name || !data.name.trim()) {
    errors.name = "Farmer full name is required";
  }
  const phoneErr = validatePhone(data.phone);
  if (phoneErr) errors.phone = phoneErr;

  if (!data.district || !data.district.trim()) {
    errors.district = "District is required";
  }
  if (!data.village || !data.village.trim()) {
    errors.village = "Village name is required";
  }
  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateField(data) {
  const errors = {};
  if (!data.name || !data.name.trim()) {
    errors.name = "Field name is required";
  }
  const area = Number(data.area);
  if (isNaN(area) || area <= 0) {
    errors.area = "Field area must be a valid positive number";
  } else if (area > 1000) {
    errors.area = "Area seems unusually large. Please enter a value under 1,000 acres";
  }
  if (!data.soilType) {
    errors.soilType = "Soil type selection is required";
  }
  if (!data.cropType) {
    errors.cropType = "Crop type selection is required";
  }
  if (!data.sowingDate) {
    errors.sowingDate = "Sowing date is required";
  }
  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateSensorRegistration(data) {
  const errors = {};
  if (!data.id || !data.id.trim()) {
    errors.id = "Sensor ID is required";
  } else if (!/^[A-Za-z0-9_-]{3,16}$/.test(data.id.trim())) {
    errors.id = "Sensor ID should be 3-16 alphanumeric characters (e.g. S001, NODE_A)";
  }
  if (!data.type) {
    errors.type = "Sensor hardware type is required";
  }
  if (!data.fieldId) {
    errors.fieldId = "Associated field selection is required";
  }
  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateManualSensorData(data) {
  const errors = {};
  if (!data.sensorId) {
    errors.sensorId = "Please select a sensor node";
  }

  // Soil moisture validation (0% to 100%; optional when marking sensor Offline)
  const isOffline = data.status === "Offline";
  if (
    !isOffline &&
    (data.soilMoisture === "" || data.soilMoisture === null || data.soilMoisture === undefined)
  ) {
    errors.soilMoisture = "Soil moisture percentage is required";
  } else if (
    data.soilMoisture !== "" &&
    data.soilMoisture !== null &&
    data.soilMoisture !== undefined
  ) {
    const moisture = Number(data.soilMoisture);
    if (isNaN(moisture) || moisture < 0 || moisture > 100) {
      errors.soilMoisture =
        "Soil moisture must be between 0% (completely dry) and 100% (saturated water)";
    }
  }

  // Soil temperature validation (-5°C to 60°C for Indian agricultural conditions)
  if (data.soilTemperature !== "" && data.soilTemperature !== null && data.soilTemperature !== undefined) {
    const temp = Number(data.soilTemperature);
    if (isNaN(temp) || temp < -5 || temp > 65) {
      errors.soilTemperature = "Soil temperature must be between -5°C and 65°C";
    }
  }

  // Air humidity validation (0% to 100%)
  if (data.soilHumidity !== "" && data.soilHumidity !== null && data.soilHumidity !== undefined) {
    const hum = Number(data.soilHumidity);
    if (isNaN(hum) || hum < 0 || hum > 100) {
      errors.soilHumidity = "Soil humidity must be between 0% and 100%";
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

