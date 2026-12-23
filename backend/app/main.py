import os
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

_BACKEND_ENV_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env")
load_dotenv(dotenv_path=_BACKEND_ENV_PATH, override=False)

from app.database import engine, Base, SessionLocal, redact_db_url
from app.models.models import Farmer, Farm, Field, Sensor, SensorReading
from app.api import (
    auth_router,
    farms_router,
    fields_router,
    sensors_router,
    readings_router,
    weather_router,
    dashboard_router,
    ml_router,
    sarvam_router,
    irrigation_router,
    alerts_router,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("ekisaan.app")


def seed_initial_data():
    """Seeds initial demonstration data if database is fresh."""
    db = SessionLocal()
    try:
        # Check if farmer exists
        if not db.query(Farmer).first():
            logger.info("Database is empty. Seeding initial baseline data...")
            farmer = Farmer(
                id="FARMER_108",
                name="Mallikarjun Patil",
                phone="9876543210",
                preferred_language="kn",
                state="Karnataka",
                district="Dharwad",
                village="Hebballi",
                pin_code="580112",
            )
            db.add(farmer)

            farm = Farm(
                id="FARM_01",
                farmer_id="FARMER_108",
                name="Sri Basaveshwara Farm",
                location="Hebballi Village, Dharwad",
                total_area=6.5,
                area_unit="acres",
                water_source="Borewell + Rainwater Pond",
                irrigation_type="Drip Irrigation & Furrow",
            )
            db.add(farm)

            f1 = Field(
                id="FIELD_01",
                farm_id="FARM_01",
                name="North Block - Cotton Field",
                latitude=15.4589,
                longitude=75.0078,
                area=3.5,
                area_unit="acres",
                soil_type="Black Cotton Soil (Deep Clay)",
                crop_type="Bt Cotton",
                variety="Bollgard II",
                sowing_date="2026-07-10",
                growth_stage="Flowering & Boll Formation",
                expected_harvest_date="2026-12-20",
                primary_sensor_id="S001",
            )
            f2 = Field(
                id="FIELD_02",
                farm_id="FARM_01",
                name="South Block - Groundnut Field",
                latitude=15.4612,
                longitude=75.0115,
                area=3.0,
                area_unit="acres",
                soil_type="Red Sandy Loam",
                crop_type="Groundnut",
                variety="TMV-2",
                sowing_date="2026-08-01",
                growth_stage="Pod Development Stage",
                expected_harvest_date="2026-11-28",
                primary_sensor_id="S002",
            )
            db.add_all([f1, f2])

            s1 = Sensor(
                id="S001",
                name="Field 1 Root Zone Probe",
                type="Capacitive FMCW Soil Sensor",
                farm_id="FARM_01",
                field_id="FIELD_01",
                field_name="North Block - Cotton Field",
                status="Online",
                battery_level=92,
                signal_strength="Strong (4G LTE-M)",
                installation_date="2026-06-15",
                last_updated="Just now",
                critical_low=25.0,
                warning_low=32.0,
                optimal_min=35.0,
                optimal_max=50.0,
                critical_high=65.0,
            )
            s2 = Sensor(
                id="S002",
                name="Field 2 Subsurface Sensor",
                type="Time Domain Reflectometry (TDR)",
                farm_id="FARM_01",
                field_id="FIELD_02",
                field_name="South Block - Groundnut Field",
                status="Online",
                battery_level=88,
                signal_strength="Good (4G LTE-M)",
                installation_date="2026-07-01",
                last_updated="Just now",
                critical_low=18.0,
                warning_low=24.0,
                optimal_min=28.0,
                optimal_max=42.0,
                critical_high=55.0,
            )
            s3 = Sensor(
                id="S003",
                name="North Boundary Backup Probe",
                type="Capacitive FMCW Soil Sensor",
                farm_id="FARM_01",
                field_id="FIELD_01",
                field_name="North Block - Cotton Field",
                status="Online",
                battery_level=76,
                signal_strength="Moderate (NB-IoT)",
                installation_date="2026-06-20",
                last_updated="Just now",
                critical_low=25.0,
                warning_low=32.0,
                optimal_min=35.0,
                optimal_max=50.0,
                critical_high=65.0,
            )
            db.add_all([s1, s2, s3])

            # Baseline readings
            r1 = SensorReading(
                sensor_id="S001",
                field_id="FIELD_01",
                soil_moisture=38.5,
                soil_temperature=26.2,
                soil_humidity=78.0,
                status="Online",
            )
            r2 = SensorReading(
                sensor_id="S002",
                field_id="FIELD_02",
                soil_moisture=31.0,
                soil_temperature=25.8,
                soil_humidity=71.0,
                status="Online",
            )
            r3 = SensorReading(
                sensor_id="S003",
                field_id="FIELD_01",
                soil_moisture=37.2,
                soil_temperature=26.0,
                soil_humidity=76.0,
                status="Online",
            )
            db.add_all([r1, r2, r3])

            db.commit()
            logger.info("Seed data successfully committed.")
    except Exception as e:
        db.rollback()
        logger.error(f"Seeding failed: {e}")
    finally:
        db.close()


def ensure_schema():
    """Creates tables and adds any missing columns on legacy SQLite/PostgreSQL databases."""
    Base.metadata.create_all(bind=engine)
    try:
        from sqlalchemy import inspect, text
        inspector = inspect(engine)
        cols = [c["name"] for c in inspector.get_columns("fields")]
        if "location" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE fields ADD COLUMN location VARCHAR(255) DEFAULT ''"))
        if inspector.has_table("farmers"):
            farmer_cols = [c["name"] for c in inspector.get_columns("farmers")]
            with engine.begin() as conn:
                if "email" not in farmer_cols:
                    conn.execute(text("ALTER TABLE farmers ADD COLUMN email VARCHAR(160)"))
                if "password_hash" not in farmer_cols:
                    conn.execute(text("ALTER TABLE farmers ADD COLUMN password_hash VARCHAR(255)"))
        if inspector.has_table("field_alert_configs"):
            cfg_cols = [c["name"] for c in inspector.get_columns("field_alert_configs")]
            with engine.begin() as conn:
                if "enable_telegram" not in cfg_cols:
                    conn.execute(text("ALTER TABLE field_alert_configs ADD COLUMN enable_telegram BOOLEAN DEFAULT FALSE"))
        if engine.dialect.name == "postgresql" and inspector.has_table("auth_sessions"):
            session_cols = {c["name"]: c for c in inspector.get_columns("auth_sessions")}
            tok_col = session_cols.get("token")
            tok_len = getattr(tok_col.get("type"), "length", None) if tok_col else None
            if tok_len and tok_len < 512:
                with engine.begin() as conn:
                    conn.execute(text("ALTER TABLE auth_sessions ALTER COLUMN token TYPE VARCHAR(512)"))
    except Exception as exc:
        logger.warning(f"Schema check notice: {redact_db_url(str(exc))}")


ensure_schema()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: ensure schema, seed, and launch MQTT
    ensure_schema()
    seed_initial_data()
    from app.services.sensor_consumer import SensorConsumerService
    from app.services.telegram_service import TelegramService
    SensorConsumerService.start_background()
    TelegramService.start_polling()
    yield
    # Shutdown
    TelegramService.stop_polling()
    SensorConsumerService.stop_background()


app = FastAPI(
    title="E-Kisaan Smart Irrigation API",
    description="REST API for field registration, real-time sensor telemetry ingestion, data validation, and weather forecasting.",
    version="1.0.0",
    servers=[
        {"url": "http://127.0.0.1:8000", "description": "Local FastAPI server"},
        {"url": "http://localhost:8000", "description": "Localhost FastAPI server"},
    ],
    lifespan=lifespan,
)

# Configure CORS for Next.js frontend (supports localhost, 127.0.0.1, LAN IPs like 192.168.x.x, and any port)
origins_str = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
origins = [o.strip() for o in origins_str.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|0\.0\.0\.0)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API Routers
app.include_router(auth_router, prefix="/api")
app.include_router(farms_router, prefix="/api")
app.include_router(fields_router, prefix="/api")
app.include_router(sensors_router, prefix="/api")
app.include_router(readings_router, prefix="/api")
app.include_router(weather_router, prefix="/api")
app.include_router(dashboard_router, prefix="/api")
app.include_router(ml_router, prefix="/api")
app.include_router(sarvam_router, prefix="/api")
app.include_router(irrigation_router, prefix="/api")
app.include_router(alerts_router, prefix="/api")


@app.get("/", tags=["Health Check"])
def root():
    return {
        "system": "E-Kisaan Smart Irrigation Backend",
        "status": "online",
        "version": "1.0.0",
        "docs": "/docs"
    }


@app.get("/api/health", tags=["Health Check"])
def health():
    return {"status": "healthy"}


@app.post("/api/sensor/refresh", tags=["Sensors"])
def refresh_sensors_alias(field_id: str = None):
    """Singular alias for /api/sensors/refresh."""
    from app.services.sensor_consumer import SensorConsumerService
    db = SessionLocal()
    try:
        latest = SensorConsumerService.fetch_latest(db, field_id=field_id)
        return {"success": True, "count": len(latest), "sensors": latest}
    finally:
        db.close()

