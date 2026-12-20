from datetime import datetime
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field as PydanticField, field_validator


# --- FARMER & AUTH SCHEMAS ---
class FarmerBase(BaseModel):
    name: str
    phone: str
    email: Optional[str] = None
    preferred_language: str = "kn"
    state: str = "Karnataka"
    district: str = "Dharwad"
    village: str = "Hebballi"
    pin_code: str = "580112"


class FarmerCreate(FarmerBase):
    id: Optional[str] = None
    password: str


class FarmerLogin(BaseModel):
    phone: str
    password: str


class FarmerResponse(FarmerBase):
    id: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class AuthTokenResponse(BaseModel):
    token: str
    token_type: str = "bearer"
    farmer: FarmerResponse



# --- FARM SCHEMAS ---
class FarmBase(BaseModel):
    name: str
    location: str
    total_area: float = 1.0
    area_unit: str = "acres"
    water_source: str = "Borewell"
    irrigation_type: str = "Drip Irrigation"


class FarmCreate(FarmBase):
    id: Optional[str] = None
    farmer_id: Optional[str] = None


class FarmResponse(FarmBase):
    id: str
    farmer_id: Optional[str] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# --- FIELD SCHEMAS ---
class FieldBase(BaseModel):
    name: str
    location: Optional[str] = ""
    area: float
    area_unit: str = "acres"
    latitude: Optional[float] = 15.4589
    longitude: Optional[float] = 75.0078
    soil_type: str = "Black Cotton Soil (Deep Clay)"
    crop_type: str = "Bt Cotton"
    variety: Optional[str] = ""
    sowing_date: Optional[str] = ""
    growth_stage: Optional[str] = "Vegetative Stage"
    expected_harvest_date: Optional[str] = ""
    primary_sensor_id: Optional[str] = None


class FieldCreate(FieldBase):
    id: Optional[str] = None
    farm_id: Optional[str] = None
    sensors: Optional[List[str]] = []


class FieldUpdate(BaseModel):
    name: Optional[str] = None
    location: Optional[str] = None
    area: Optional[float] = None
    area_unit: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    soil_type: Optional[str] = None
    crop_type: Optional[str] = None
    variety: Optional[str] = None
    sowing_date: Optional[str] = None
    growth_stage: Optional[str] = None
    expected_harvest_date: Optional[str] = None
    primary_sensor_id: Optional[str] = None
    sensors: Optional[List[str]] = None


class FieldResponse(FieldBase):
    id: str
    farm_id: Optional[str] = None
    sensors: List[str] = []
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# --- SENSOR SCHEMAS ---
class ThresholdsConfig(BaseModel):
    critical_low: float = 22.0
    warning_low: float = 28.0
    optimal_min: float = 32.0
    optimal_max: float = 48.0
    critical_high: float = 60.0


class SensorBase(BaseModel):
    id: str
    name: str
    type: str = "Capacitive FMCW Soil Sensor"
    farm_id: Optional[str] = None
    field_id: Optional[str] = None
    field_name: Optional[str] = ""
    status: str = "Online"
    battery_level: int = 95
    signal_strength: str = "Strong (4G LTE-M)"
    installation_date: Optional[str] = ""
    thresholds: Optional[ThresholdsConfig] = None


class SensorCreate(SensorBase):
    soil_moisture: Optional[float] = 36.0
    soil_temperature: Optional[float] = 26.0
    soil_humidity: Optional[float] = 72.0


class SensorResponse(SensorBase):
    last_updated: str = "Just now"
    soil_moisture: Optional[float] = None
    soil_temperature: Optional[float] = None
    soil_humidity: Optional[float] = None

    class Config:
        from_attributes = True


# --- SENSOR READING INGEST SCHEMAS ---
class SensorReadingIngest(BaseModel):
    sensor_id: str = PydanticField(..., description="Unique hardware sensor ID (e.g. S001)")
    field_id: str = PydanticField(..., description="Registered Field ID")
    soil_moisture: float = PydanticField(..., description="Soil moisture percentage (0 - 100)")
    soil_temperature: Optional[float] = PydanticField(default=25.0, description="Soil temperature in °C")
    soil_humidity: Optional[float] = PydanticField(default=70.0, description="Ambient soil relative humidity (%)")
    status: Optional[str] = PydanticField(default="Online", description="Online, Offline, Stale Data, Abnormal")
    timestamp: Optional[datetime] = PydanticField(default=None, description="ISO timestamp. Defaults to server time")

    @field_validator("sensor_id")
    @classmethod
    def validate_sensor_id(cls, v: str) -> str:
        v = v.strip().upper()
        if not v:
            raise ValueError("Sensor ID cannot be empty.")
        return v

    @field_validator("field_id")
    @classmethod
    def validate_field_id(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Field ID cannot be empty.")
        return v

    @field_validator("soil_moisture")
    @classmethod
    def validate_moisture(cls, v: float) -> float:
        if v < 0.0 or v > 100.0:
            raise ValueError(f"Soil moisture percentage must be between 0.0% and 100.0%. Received: {v}%")
        return round(float(v), 2)


class SensorReadingResponse(BaseModel):
    id: int
    sensor_id: str
    field_id: str
    soil_moisture: float
    soil_temperature: float
    soil_humidity: float
    status: str
    timestamp: datetime

    class Config:
        from_attributes = True


# --- WEATHER SCHEMAS ---
class DailyForecastItem(BaseModel):
    dt: int
    date: str
    day_label: str
    date_label: str
    temp_min: float
    temp_max: float
    humidity: float
    rain_probability: float
    expected_rainfall_mm: float
    condition: str
    description: str
    condition_code: str
    icon: str = "01d"
    is_today: bool = False


class WeatherResponse(BaseModel):
    location: str
    latitude: float
    longitude: float
    temperature: float
    air_humidity: float
    wind_speed: float
    rain_probability: float
    expected_rainfall: float
    condition: str
    condition_code: str
    summary: str
    uv_index: str = "Moderate (5.0)"
    last_updated: str = "Just now"
    is_cached: bool = False
    timezone: str = "Asia/Kolkata"
    timezone_offset: int = 19800
    daily_forecast: List[DailyForecastItem] = []
    forecast_days_available: int = 0
    seven_day_supported: bool = False
    forecast_source: str = "OpenWeatherMap"
    forecast_limitation: Optional[str] = None
    weather_status: str = "live"


# --- DASHBOARD SUMMARY OPTIMIZED SCHEMAS ---
class LatestSensorData(BaseModel):
    sensor_id: str
    name: str
    field_id: str
    soil_moisture: float
    soil_temperature: float
    soil_humidity: float
    status: str
    battery_level: int
    signal_strength: str
    last_updated: str


class DashboardSummaryResponse(BaseModel):
    fields: List[Dict[str, Any]]
    sensors: List[Dict[str, Any]]
    weather: WeatherResponse
    active_field_id: str

