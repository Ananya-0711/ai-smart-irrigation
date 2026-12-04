import os
import sys
from datetime import datetime
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import Base
from app.models.models import Farm, Field, Sensor, SensorReading
from app.services.sensor_consumer import SensorConsumerService


def _make_test_db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = TestingSession()
    db.add(Farm(id="FARM_01", name="Test Farm", location="Dharwad"))
    db.add(Field(id="FIELD_01", farm_id="FARM_01", name="Test Field", area=2.0))
    db.add(Sensor(id="S001", name="Probe 1", farm_id="FARM_01", field_id="FIELD_01"))
    db.commit()
    return db


def test_mqtt_ingest_persists_and_prunes_to_14():
    db = _make_test_db()
    try:
        topic = "ekisaan/FARM_01/FIELD_01/sensor/S001"
        for i in range(18):
            payload = {
                "sensor_id": "S001",
                "moisture": 35.0 + (i % 10),
                "temperature": 26.5,
                "ts": datetime(2026, 11, 27, 10, i, 0).isoformat(),
            }
            reading = SensorConsumerService.ingest_payload(db, payload, topic=topic)
            assert reading is not None

        count = db.query(SensorReading).filter(SensorReading.sensor_id == "S001").count()
        assert count == 14

        latest = (
            db.query(SensorReading)
            .filter(SensorReading.sensor_id == "S001")
            .order_by(SensorReading.timestamp.desc())
            .first()
        )
        assert latest is not None
        assert latest.field_id == "FIELD_01"
        assert latest.soil_moisture == 42.0
    finally:
        db.close()


def test_mqtt_invalid_moisture_rejected():
    db = _make_test_db()
    try:
        res = SensorConsumerService.ingest_payload(
            db,
            {"sensor_id": "S001", "moisture": 150.0, "temperature": 25.0},
            topic="ekisaan/FARM_01/FIELD_01/sensor/S001",
        )
        assert res is None
    finally:
        db.close()


def test_mqtt_unregistered_sensor_and_cross_field_rejected():
    db = _make_test_db()
    try:
        db.add(Farm(id="FARM_02", name="Other Farm", location="Hubballi"))
        db.add(Field(id="FIELD_02", farm_id="FARM_02", name="Other Field", area=2.0))
        db.commit()

        # Unregistered sensor must be rejected
        res_unreg = SensorConsumerService.ingest_payload(
            db,
            {"sensor_id": "UNKNOWN_99", "moisture": 40.0, "temperature": 25.0},
            topic="ekisaan/FARM_01/FIELD_01/sensor/UNKNOWN_99",
        )
        assert res_unreg is None

        # Cross-field / cross-farm spoofing with registered sensor S001 must be rejected
        res_cross = SensorConsumerService.ingest_payload(
            db,
            {"sensor_id": "S001", "field_id": "FIELD_02", "moisture": 40.0, "temperature": 25.0},
            topic="ekisaan/FARM_02/FIELD_02/sensor/S001",
        )
        assert res_cross is None
    finally:
        db.close()
