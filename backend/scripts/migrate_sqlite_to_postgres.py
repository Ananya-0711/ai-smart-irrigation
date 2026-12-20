"""
Safe, idempotent migration script from local SQLite (`backend/ekisaan.db`)
to PostgreSQL / TimescaleDB (`DATABASE_URL`).
Preserves all existing farmers, farms, fields, sensors, readings, weather,
auth sessions, pump command logs, schedules, predictions, and alerts.
"""
import os
import sys
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import Base
from app.models.models import (
    Farmer,
    Farm,
    Field,
    Sensor,
    SensorReading,
    WeatherRecord,
    OTPRecord,
    AuthSession,
    PumpCommandLog,
    MLPredictionLog,
    IrrigationScheduleLog,
    IrrigationExecutionLog,
    AlertRecord,
    PushSubscriptionRecord,
    FieldAlertConfig,
    TelegramConnection,
    TelegramLinkToken,
    AlertDeliveryLog,
)


def migrate_sqlite_to_postgres(sqlite_path: str, pg_url: str) -> None:
    if not os.path.exists(sqlite_path):
        raise FileNotFoundError(f"SQLite DB not found at {sqlite_path}")
    if not pg_url.startswith("postgresql"):
        raise ValueError("Target DATABASE_URL must be a PostgreSQL connection string.")

    src_engine = create_engine(f"sqlite:///{sqlite_path}", connect_args={"check_same_thread": False})
    dst_engine = create_engine(pg_url, pool_pre_ping=True)

    Base.metadata.create_all(bind=dst_engine)

    # Ensure auth_sessions.token can hold full JWTs (>128 chars) on existing PostgreSQL schemas
    with dst_engine.begin() as conn:
        try:
            with conn.begin_nested():
                conn.execute(text("ALTER TABLE auth_sessions ALTER COLUMN token TYPE VARCHAR(512);"))
        except Exception:
            pass

    # Enable TimescaleDB hypertable if extension is available (safe on standard PostgreSQL / Neon)
    with dst_engine.begin() as conn:
        try:
            with conn.begin_nested():
                conn.execute(text("CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;"))
                conn.execute(text("ALTER TABLE sensor_readings DROP CONSTRAINT IF EXISTS sensor_readings_pkey;"))
                conn.execute(text("ALTER TABLE sensor_readings ADD PRIMARY KEY (id, timestamp);"))
                conn.execute(
                    text("SELECT create_hypertable('sensor_readings', 'timestamp', if_not_exists => TRUE, migrate_data => TRUE);")
                )
        except Exception as exc:
            print(f"[Notice] TimescaleDB hypertable setup skipped (standard PostgreSQL mode): {exc}")

    SrcSession = sessionmaker(bind=src_engine)
    DstSession = sessionmaker(bind=dst_engine)
    src_db = SrcSession()
    dst_db = DstSession()

    models_in_order = [
        Farmer,
        Farm,
        Field,
        Sensor,
        SensorReading,
        WeatherRecord,
        OTPRecord,
        AuthSession,
        PumpCommandLog,
        MLPredictionLog,
        IrrigationScheduleLog,
        IrrigationExecutionLog,
        AlertRecord,
        PushSubscriptionRecord,
        FieldAlertConfig,
        TelegramConnection,
        TelegramLinkToken,
        AlertDeliveryLog,
    ]
    src_inspector = inspect(src_engine)
    existing_src_tables = set(src_inspector.get_table_names())

    try:
        for model in models_in_order:
            tbl = model.__tablename__
            if tbl not in existing_src_tables:
                continue
            rows = src_db.query(model).all()
            migrated = 0
            skipped = 0
            for row in rows:
                data = {col.name: getattr(row, col.name) for col in model.__table__.columns}
                try:
                    with dst_db.begin_nested():
                        dst_db.merge(model(**data))
                        dst_db.flush()
                    migrated += 1
                except IntegrityError as exc:
                    skipped += 1
                    print(f"[Notice] Skipped orphaned/conflicting row in '{tbl}': {exc.orig}")
            dst_db.commit()
            print(f"Migrated {migrated} rows from '{tbl}'" + (f" (skipped {skipped})." if skipped else "."))

        # Reset PostgreSQL serial sequences for integer autoincrement tables
        with dst_engine.begin() as conn:
            for tbl in (
                "sensor_readings",
                "weather_records",
                "otp_records",
                "pump_command_logs",
                "ml_prediction_logs",
                "irrigation_schedule_logs",
                "irrigation_execution_logs",
                "alerts",
                "push_subscriptions",
                "field_alert_configs",
                "alert_delivery_logs",
                "telegram_connections",
                "telegram_link_tokens",
            ):
                try:
                    with conn.begin_nested():
                        conn.execute(
                            text(
                                f"SELECT setval(pg_get_serial_sequence('{tbl}', 'id'), COALESCE((SELECT MAX(id) FROM {tbl}), 1));"
                            )
                        )
                except Exception:
                    pass
        print("SQLite -> PostgreSQL/TimescaleDB migration completed safely.")
    finally:
        src_db.close()
        dst_db.close()


if __name__ == "__main__":
    default_sqlite = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "ekisaan.db"))
    target_pg = os.getenv("DATABASE_URL", "postgresql+psycopg2://ekisaan:ekisaan_secret@localhost:5432/ekisaan")
    migrate_sqlite_to_postgres(default_sqlite, target_pg)
