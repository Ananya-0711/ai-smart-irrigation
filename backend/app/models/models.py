from datetime import datetime
from sqlalchemy import (
    Column,
    String,
    Float,
    Integer,
    Boolean,
    DateTime,
    ForeignKey,
    Text,
    Index,
)
from sqlalchemy.orm import relationship
from app.database import Base


class Farmer(Base):
    __tablename__ = "farmers"

    id = Column(String(64), primary_key=True, index=True)
    name = Column(String(128), nullable=False)
    phone = Column(String(20), unique=True, index=True, nullable=False)
    email = Column(String(160), nullable=True)
    password_hash = Column(String(255), nullable=True)
    preferred_language = Column(String(10), default="kn")
    state = Column(String(64), default="Karnataka")
    district = Column(String(64), default="Dharwad")
    village = Column(String(64), default="Hebballi")
    pin_code = Column(String(10), default="580112")
    created_at = Column(DateTime, default=datetime.utcnow)

    farms = relationship("Farm", back_populates="farmer", cascade="all, delete-orphan")


class Farm(Base):
    __tablename__ = "farms"

    id = Column(String(64), primary_key=True, index=True)
    farmer_id = Column(String(64), ForeignKey("farmers.id"), nullable=True)
    name = Column(String(128), nullable=False)
    location = Column(String(255), nullable=False)
    total_area = Column(Float, default=1.0)
    area_unit = Column(String(20), default="acres")
    water_source = Column(String(128), default="Borewell")
    irrigation_type = Column(String(128), default="Drip Irrigation")
    created_at = Column(DateTime, default=datetime.utcnow)

    farmer = relationship("Farmer", back_populates="farms")
    fields = relationship("Field", back_populates="farm", cascade="all, delete-orphan")


class Field(Base):
    __tablename__ = "fields"

    id = Column(String(64), primary_key=True, index=True)
    farm_id = Column(String(64), ForeignKey("farms.id"), nullable=True)
    name = Column(String(128), nullable=False)
    location = Column(String(255), default="")
    latitude = Column(Float, default=15.4589)
    longitude = Column(Float, default=75.0078)
    area = Column(Float, nullable=False)
    area_unit = Column(String(20), default="acres")
    soil_type = Column(String(128), default="Black Cotton Soil (Deep Clay)")
    crop_type = Column(String(128), default="Bt Cotton")
    variety = Column(String(128), default="")
    sowing_date = Column(String(30), default="")
    growth_stage = Column(String(128), default="Vegetative Stage")
    expected_harvest_date = Column(String(30), default="")
    primary_sensor_id = Column(String(64), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    farm = relationship("Farm", back_populates="fields")
    sensors = relationship("Sensor", back_populates="field", cascade="all, delete-orphan")
    readings = relationship("SensorReading", back_populates="field", cascade="all, delete-orphan")


class Sensor(Base):
    __tablename__ = "sensors"

    id = Column(String(64), primary_key=True, index=True)
    name = Column(String(128), nullable=False)
    type = Column(String(128), default="Capacitive FMCW Soil Sensor")
    farm_id = Column(String(64), ForeignKey("farms.id"), nullable=True)
    field_id = Column(String(64), ForeignKey("fields.id"), nullable=True)
    field_name = Column(String(128), default="")
    status = Column(String(30), default="Online")  # Online, Offline, Stale Data, Abnormal
    battery_level = Column(Integer, default=95)
    signal_strength = Column(String(64), default="Strong (4G LTE-M)")
    installation_date = Column(String(30), default="")
    last_updated = Column(String(64), default="Just now")
    critical_low = Column(Float, default=22.0)
    warning_low = Column(Float, default=28.0)
    optimal_min = Column(Float, default=32.0)
    optimal_max = Column(Float, default=48.0)
    critical_high = Column(Float, default=60.0)
    created_at = Column(DateTime, default=datetime.utcnow)

    field = relationship("Field", back_populates="sensors")
    readings = relationship("SensorReading", back_populates="sensor", cascade="all, delete-orphan")


class SensorReading(Base):
    __tablename__ = "sensor_readings"

    id = Column(Integer, primary_key=True, autoincrement=True)
    sensor_id = Column(String(64), ForeignKey("sensors.id"), nullable=False, index=True)
    field_id = Column(String(64), ForeignKey("fields.id"), nullable=False, index=True)
    soil_moisture = Column(Float, nullable=False)
    soil_temperature = Column(Float, default=25.0)
    soil_humidity = Column(Float, default=70.0)
    status = Column(String(30), default="Online")
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)

    sensor = relationship("Sensor", back_populates="readings")
    field = relationship("Field", back_populates="readings")

    __table_args__ = (
        Index("idx_sensor_timestamp", "sensor_id", "timestamp"),
        Index("idx_field_timestamp", "field_id", "timestamp"),
    )


class WeatherRecord(Base):
    __tablename__ = "weather_records"

    id = Column(Integer, primary_key=True, autoincrement=True)
    location = Column(String(128), default="Dharwad, Karnataka")
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    temperature = Column(Float, nullable=False)
    air_humidity = Column(Float, nullable=False)
    wind_speed = Column(Float, default=10.0)
    rain_probability = Column(Float, default=0.0)
    expected_rainfall = Column(Float, default=0.0)
    condition = Column(String(64), default="Clear")
    condition_code = Column(String(20), default="SUNNY")
    summary = Column(Text, default="")
    recorded_at = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (
        Index("idx_weather_lat_lon_time", "latitude", "longitude", "recorded_at"),
    )


class OTPRecord(Base):
    __tablename__ = "otp_records"

    id = Column(Integer, primary_key=True, autoincrement=True)
    phone = Column(String(20), index=True, nullable=False)
    otp = Column(String(10), nullable=False)
    purpose = Column(String(20), default="login")  # 'login' or 'register'
    created_at = Column(DateTime, default=datetime.utcnow)
    expires_at = Column(DateTime, nullable=False)
    is_used = Column(Boolean, default=False)


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    token = Column(String(512), primary_key=True, index=True)
    farmer_id = Column(String(64), ForeignKey("farmers.id"), nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    expires_at = Column(DateTime, nullable=False)

    farmer = relationship("Farmer")


class PumpCommandLog(Base):
    __tablename__ = "pump_command_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    field_id = Column(String(64), ForeignKey("fields.id"), nullable=False, index=True)
    farmer_id = Column(String(64), ForeignKey("farmers.id"), nullable=False, index=True)
    action = Column(String(16), nullable=False)  # ON | OFF
    mode = Column(String(20), default="MANUAL")  # MANUAL | AUTOMATIC
    max_duration_minutes = Column(Integer, default=30)
    status = Column(String(24), nullable=False)  # PENDING | ACKNOWLEDGED | FAILED
    acknowledged = Column(Boolean, default=False)
    reason = Column(Text, default="")
    initiated_by = Column(String(128), default="")
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    acknowledged_at = Column(DateTime, nullable=True)


class MLPredictionLog(Base):
    __tablename__ = "ml_prediction_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    field_id = Column(String(64), ForeignKey("fields.id"), nullable=False, index=True)
    farmer_id = Column(String(64), ForeignKey("farmers.id"), nullable=False, index=True)
    model_used = Column(String(64), default="XGBoost")
    irrigation_required = Column(Integer, default=0)
    urgency_level = Column(Integer, default=0)
    recommended_water_liters = Column(Float, default=0.0)
    confidence = Column(Float, default=0.0)
    soil_moisture = Column(Float, nullable=True)
    rain_probability = Column(Float, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)


class IrrigationScheduleLog(Base):
    __tablename__ = "irrigation_schedule_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    field_id = Column(String(64), ForeignKey("fields.id"), nullable=False, index=True)
    farmer_id = Column(String(64), ForeignKey("farmers.id"), nullable=False, index=True)
    prediction_id = Column(Integer, ForeignKey("ml_prediction_logs.id"), nullable=True)
    schedule_date = Column(String(16), nullable=False, index=True)
    model_used = Column(String(64), default="XGBoost")
    urgency_level = Column(Integer, default=0)
    recommended_water_liters = Column(Float, default=0.0)
    total_duration_minutes = Column(Integer, default=0)
    slots_json = Column(Text, default="[]")
    status = Column(String(24), default="PLANNED")  # PLANNED | SKIPPED (never treated as EXECUTED)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)


class IrrigationExecutionLog(Base):
    __tablename__ = "irrigation_execution_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    field_id = Column(String(64), ForeignKey("fields.id"), nullable=False, index=True)
    farmer_id = Column(String(64), ForeignKey("farmers.id"), nullable=False, index=True)
    schedule_id = Column(Integer, ForeignKey("irrigation_schedule_logs.id"), nullable=True)
    start_time = Column(DateTime, nullable=False, index=True)
    end_time = Column(DateTime, nullable=False)
    duration_minutes = Column(Integer, nullable=False)
    estimated_water_liters = Column(Float, default=0.0)
    actual_water_liters = Column(Float, nullable=False)
    source = Column(String(24), default="RECORDED")  # RECORDED | MANUAL | AUTOMATIC
    notes = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow, index=True)


class AlertRecord(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, autoincrement=True)
    farmer_id = Column(String(64), ForeignKey("farmers.id"), nullable=False, index=True)
    field_id = Column(String(64), ForeignKey("fields.id"), nullable=False, index=True)
    sensor_id = Column(String(64), nullable=True)
    alert_type = Column(String(32), nullable=False, index=True)
    severity = Column(String(24), nullable=False)  # Critical | Warning | Information
    title_en = Column(String(200), nullable=False)
    title_hi = Column(String(200), default="")
    title_kn = Column(String(200), default="")
    message_en = Column(Text, nullable=False)
    message_hi = Column(Text, default="")
    message_kn = Column(Text, default="")
    is_read = Column(Boolean, default=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)


class PushSubscriptionRecord(Base):
    __tablename__ = "push_subscriptions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    farmer_id = Column(String(64), ForeignKey("farmers.id"), nullable=False, index=True)
    endpoint = Column(Text, nullable=False)
    p256dh = Column(Text, default="")
    auth = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)


class FieldAlertConfig(Base):
    __tablename__ = "field_alert_configs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    field_id = Column(String(64), ForeignKey("fields.id"), unique=True, nullable=False, index=True)
    farmer_id = Column(String(64), ForeignKey("farmers.id"), nullable=False, index=True)
    critical_low = Column(Float, default=22.0)
    warning_low = Column(Float, default=28.0)
    optimal_min = Column(Float, default=32.0)
    optimal_max = Column(Float, default=48.0)
    critical_high = Column(Float, default=60.0)
    rain_probability_threshold = Column(Float, default=70.0)
    ml_urgency_threshold = Column(Integer, default=2)  # 2=Advisable+, 3=Critical only
    enable_web_push = Column(Boolean, default=True)
    enable_sms = Column(Boolean, default=False)
    enable_telegram = Column(Boolean, default=False)
    enable_email = Column(Boolean, default=False)
    sms_phone = Column(String(32), default="")
    supervisor_email = Column(String(160), default="")
    updated_at = Column(DateTime, default=datetime.utcnow)


class TelegramConnection(Base):
    __tablename__ = "telegram_connections"

    id = Column(Integer, primary_key=True, autoincrement=True)
    farmer_id = Column(String(64), ForeignKey("farmers.id"), unique=True, nullable=False, index=True)
    chat_id = Column(String(64), nullable=False, index=True)
    telegram_username = Column(String(128), default="")
    first_name = Column(String(128), default="")
    is_active = Column(Boolean, default=True)
    connected_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)


class TelegramLinkToken(Base):
    __tablename__ = "telegram_link_tokens"

    id = Column(Integer, primary_key=True, autoincrement=True)
    farmer_id = Column(String(64), ForeignKey("farmers.id"), nullable=False, index=True)
    token = Column(String(64), unique=True, nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False)
    used_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class AlertDeliveryLog(Base):
    __tablename__ = "alert_delivery_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    alert_id = Column(Integer, ForeignKey("alerts.id"), nullable=True, index=True)
    farmer_id = Column(String(64), ForeignKey("farmers.id"), nullable=False, index=True)
    field_id = Column(String(64), ForeignKey("fields.id"), nullable=False, index=True)
    channel = Column(String(24), nullable=False)  # WEB_PUSH | SMS | TELEGRAM | EMAIL
    recipient = Column(String(200), default="")
    status = Column(String(32), nullable=False)  # SENT | SKIPPED_UNCONFIGURED | FAILED
    detail = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow, index=True)


