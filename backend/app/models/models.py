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

    token = Column(String(128), primary_key=True, index=True)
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


