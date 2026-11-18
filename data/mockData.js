// data/mockData.js
// Demonstration Mock Data for E-Kisaan Smart Irrigation Prototype
// All values are clearly tagged as simulation/demo data.

export const defaultFarmer = {
  id: "FARMER_108",
  name: "Mallikarjun Patil",
  phone: "9876543210",
  preferredLanguage: "kn", // "kn", "hi", or "en"
  state: "Karnataka",
  district: "Dharwad",
  village: "Hebballi",
  pinCode: "580112",
  registeredAt: "2026-03-15",
  isLoggedIn: false,
};

export const defaultFarms = [
  {
    id: "FARM_01",
    name: "Sri Basaveshwara Farm",
    location: "Hebballi Village, Dharwad",
    totalArea: 6.5,
    areaUnit: "acres",
    waterSource: "Borewell + Rainwater Pond",
    irrigationType: "Drip Irrigation & Furrow",
  },
];

export const defaultFields = [
  {
    id: "FIELD_01",
    farmId: "FARM_01",
    name: "North Block - Cotton Field",
    area: 3.5,
    areaUnit: "acres",
    soilType: "Black Cotton Soil (Deep Clay)",
    cropType: "Bt Cotton",
    variety: "Bollgard II",
    sowingDate: "2026-07-10",
    growthStage: "Flowering & Boll Formation",
    expectedHarvestDate: "2026-12-20",
    primarySensorId: "S001",
    sensors: ["S001", "S003"],
  },
  {
    id: "FIELD_02",
    farmId: "FARM_01",
    name: "South Block - Groundnut Field",
    area: 3.0,
    areaUnit: "acres",
    soilType: "Red Sandy Loam",
    cropType: "Groundnut",
    variety: "TMV-2",
    sowingDate: "2026-08-01",
    growthStage: "Pod Development Stage",
    expectedHarvestDate: "2026-11-28",
    primarySensorId: "S002",
    sensors: ["S002"],
  },
];

export const defaultWeather = {
  location: "Dharwad, Karnataka",
  temperature: 29.5,
  airHumidity: 28,
  windSpeed: 4.6,
  rainProbability: 0,
  expectedRainfall: 0.0,
  condition: "Scattered Clouds & Sunny",
  conditionCode: "SUNNY", // RAIN, SUNNY, CLOUDY, HOT
  summary:
    "Live weather for Dharwad: Scattered clouds at 29.5°C, humidity 28%, wind 4.6 m/s. 24h rain probability 0%. Favorable conditions for scheduled drip irrigation.",
  uvIndex: "Moderate (5.2)",
  lastUpdated: "Just now (Live OpenWeatherMap)",
};

export const defaultSensors = [
  {
    id: "S001",
    name: "Field 1 Root Zone Probe",
    type: "Capacitive FMCW Soil Sensor",
    fieldId: "FIELD_01",
    fieldName: "North Block - Cotton",
    soilMoisture: 38.5, // optimal for black soil is ~35-45%
    soilTemperature: 26.2,
    soilHumidity: 78.0,
    status: "Online", // Online, Offline, Stale Data, Abnormal
    batteryLevel: 92,
    signalStrength: "Strong (4G LTE-M)",
    lastUpdated: "5 mins ago",
    installationDate: "2026-06-15",
    thresholds: {
      criticalLow: 25,
      warningLow: 32,
      optimalMin: 35,
      optimalMax: 50,
      criticalHigh: 65,
    },
  },
  {
    id: "S002",
    name: "Field 2 Sandy Subsurface Probe",
    type: "TDR Moisture Sensor",
    fieldId: "FIELD_02",
    fieldName: "South Block - Groundnut",
    soilMoisture: 24.0, // Low for sandy loam (threshold ~28%)
    soilTemperature: 29.8,
    soilHumidity: 62.0,
    status: "Online",
    batteryLevel: 78,
    signalStrength: "Good (LoRaWAN)",
    lastUpdated: "12 mins ago",
    installationDate: "2026-06-20",
    thresholds: {
      criticalLow: 20,
      warningLow: 28,
      optimalMin: 30,
      optimalMax: 45,
      criticalHigh: 55,
    },
  },
  {
    id: "S003",
    name: "Field 1 North Boundary Sensor",
    type: "Soil Moisture & EC Sensor",
    fieldId: "FIELD_01",
    fieldName: "North Block - Cotton",
    soilMoisture: null, // Offline sensor - no fake data
    soilTemperature: null,
    soilHumidity: null,
    status: "Offline",
    batteryLevel: 14,
    signalStrength: "Disconnected",
    lastUpdated: "6 hours ago (Outdated)",
    installationDate: "2026-07-01",
    thresholds: {
      criticalLow: 25,
      warningLow: 32,
      optimalMin: 35,
      optimalMax: 50,
      criticalHigh: 65,
    },
  },
];

export const defaultIrrigationAdvice = {
  fieldId: "FIELD_01",
  fieldName: "North Block - Cotton Field",
  needsIrrigation: false,
  urgency: "NO_IRRIGATION", // NO_IRRIGATION, ADVISABLE, CRITICAL
  recommendedTime: "Postpone until tomorrow evening",
  suggestedWaterQuantity: "0 Liters (Natural rain expected: ~18 mm)",
  reason:
    "Upcoming rain probability is 75% with expected rainfall of 18 mm. Current root zone moisture is healthy at 38.5%. Irrigating now may lead to fertilizer runoff and root asphyxiation.",
  action:
    "Keep motor pump turned off. Inspect drainage channels at the lower end of the cotton field to ensure easy rainwater runoff.",
  isDemoPrediction: true,
};

export const defaultAlerts = [
  {
    id: "ALT_01",
    severity: "Warning", // Critical, Warning, Information
    fieldId: "FIELD_01",
    fieldName: "North Block - Cotton Field",
    sensorId: "WEATHER_STATION",
    timestamp: "Today, 02:30 PM",
    title: "Heavy Rainfall Expected This Evening",
    explanation:
      "75% chance of moderate to heavy precipitation (approx 18 mm) in Dharwad region over the next 6 hours.",
    recommendedAction:
      "Do not start drip or furrow irrigation. Inspect water discharge outlets to prevent field waterlogging.",
    isRead: false,
  },
  {
    id: "ALT_02",
    severity: "Critical",
    fieldId: "FIELD_01",
    fieldName: "North Block - Cotton Field",
    sensorId: "S003",
    timestamp: "Today, 10:45 AM",
    title: "Sensor S003 Signal Lost & Offline",
    explanation:
      "Sensor S003 has not transmitted telemetry for over 6 hours. Battery level was last reported at 14%.",
    recommendedAction:
      "Inspect sensor node S003 in north boundary. Check solar recharging panel and replace backup 18650 cell if required. Do not rely on previous moisture values.",
    isRead: false,
  },
  {
    id: "ALT_03",
    severity: "Warning",
    fieldId: "FIELD_02",
    fieldName: "South Block - Groundnut Field",
    sensorId: "S002",
    timestamp: "Today, 08:15 AM",
    title: "Low Soil Moisture in Groundnut Pod Zone",
    explanation:
      "Moisture level in Field 2 is 24%, falling below the recommended 28% threshold for sandy loam soil during pod development.",
    recommendedAction:
      "If afternoon rain clouds pass without rain, schedule light 45-minute drip cycle during early morning tomorrow.",
    isRead: false,
  },
  {
    id: "ALT_04",
    severity: "Information",
    fieldId: "FIELD_01",
    fieldName: "North Block - Cotton Field",
    sensorId: "AI_ADVISOR",
    timestamp: "Yesterday, 06:00 PM",
    title: "Water Conservation Milestone",
    explanation:
      "Smart scheduling prevented 2 unnecessary irrigation cycles this week, saving an estimated 14,000 liters of groundwater.",
    recommendedAction: "Continue following daily predictive recommendations.",
    isRead: true,
  },
];

export const defaultHistory = {
  moistureTrend: [
    { day: "Mon", field1: 44, field2: 36, rain: 0 },
    { day: "Tue", field1: 41, field2: 32, rain: 0 },
    { day: "Wed", field1: 39, field2: 29, rain: 2 },
    { day: "Thu", field1: 46, field2: 38, rain: 15 },
    { day: "Fri", field1: 42, field2: 30, rain: 0 },
    { day: "Sat", field1: 39, field2: 26, rain: 0 },
    { day: "Sun (Today)", field1: 38.5, field2: 24, rain: 18 },
  ],
  waterUsage: [
    { week: "Week 1", standardUsage: 28000, smartUsage: 19500, saved: 8500 },
    { week: "Week 2", standardUsage: 31000, smartUsage: 21000, saved: 10000 },
    { week: "Week 3", standardUsage: 26000, smartUsage: 16000, saved: 10000 },
    { week: "Week 4", standardUsage: 30000, smartUsage: 18000, saved: 12000 },
  ],
  temperatureTrend: [
    { day: "Mon", temp: 29.2, humidity: 68 },
    { day: "Tue", temp: 30.1, humidity: 65 },
    { day: "Wed", temp: 29.8, humidity: 70 },
    { day: "Thu", temp: 27.5, humidity: 82 },
    { day: "Fri", temp: 28.0, humidity: 75 },
    { day: "Sat", temp: 29.5, humidity: 69 },
    { day: "Sun (Today)", temp: 28.5, humidity: 74 },
  ],
  recentIrrigations: [
    {
      date: "04 Nov 2026",
      field: "North Block - Cotton",
      method: "Drip Irrigation",
      duration: "1h 45m",
      volume: "6,200 L",
      status: "Completed",
    },
    {
      date: "02 Nov 2026",
      field: "South Block - Groundnut",
      method: "Micro-Sprinkler",
      duration: "1h 15m",
      volume: "4,100 L",
      status: "Completed",
    },
    {
      date: "29 Oct 2026",
      field: "North Block - Cotton",
      method: "Drip Irrigation",
      duration: "2h 00m",
      volume: "7,000 L",
      status: "Completed",
    },
  ],
};

