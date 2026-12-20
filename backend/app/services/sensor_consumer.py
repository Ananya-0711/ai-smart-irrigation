import json
import logging
import os
import ssl
import threading
from datetime import datetime
from typing import Any, Dict, List, Optional

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.models import Farm, Field, Sensor, SensorReading

logger = logging.getLogger("ekisaan.mqtt")

MQTT_BROKER_HOST = os.getenv("MQTT_BROKER_HOST", "localhost")
MQTT_BROKER_PORT = int(os.getenv("MQTT_BROKER_PORT", "1883"))
MQTT_TOPIC = os.getenv("MQTT_SENSOR_TOPIC", "ekisaan/+/+/sensor/+")
MQTT_USERNAME = os.getenv("MQTT_USERNAME", "").strip()
MQTT_PASSWORD = os.getenv("MQTT_PASSWORD", "").strip()
MQTT_USE_TLS = os.getenv("MQTT_USE_TLS", "false").strip().lower() in ("1", "true", "yes") or MQTT_BROKER_PORT == 8883


class SensorConsumerService:
    """
    MQTT background consumer for E-Kisaan IoT soil moisture sensors.
    Subscribes to `ekisaan/+/+/sensor/+`, validates payloads, and persists
    all historical readings in PostgreSQL/TimescaleDB (or SQLite fallback).
    """

    _client: Optional[Any] = None
    _thread: Optional[threading.Thread] = None
    _running: bool = False

    @staticmethod
    def validate_payload(
        payload: Dict[str, Any], topic: Optional[str] = None
    ) -> Optional[Dict[str, Any]]:
        """
        Validates and normalizes an incoming sensor JSON payload:
        Expected keys: {sensor_id, moisture, temperature, ts}
        (also accepts soil_moisture / soil_temperature aliases).
        """
        if not isinstance(payload, dict):
            return None

        sensor_id = payload.get("sensor_id")
        field_id = payload.get("field_id")
        farm_id = payload.get("farm_id")

        # Extract farm/field/sensor from topic: ekisaan/<farm_id>/<field_id>/sensor/<sensor_id>
        if topic:
            parts = topic.split("/")
            if len(parts) >= 5 and parts[0] == "ekisaan" and parts[3] == "sensor":
                farm_id = farm_id or parts[1]
                field_id = field_id or parts[2]
                sensor_id = sensor_id or parts[4]

        if not sensor_id:
            logger.warning("MQTT payload missing sensor_id")
            return None

        raw_moisture = payload.get("moisture", payload.get("soil_moisture"))
        raw_temp = payload.get("temperature", payload.get("soil_temperature", 25.0))
        raw_humidity = payload.get("humidity", payload.get("soil_humidity", 70.0))

        if raw_moisture is None:
            logger.warning(f"MQTT payload for {sensor_id} missing moisture")
            return None

        try:
            moisture = float(raw_moisture)
            temperature = float(raw_temp)
            humidity = float(raw_humidity)
        except (TypeError, ValueError):
            logger.warning(f"Invalid numeric values in MQTT payload for {sensor_id}")
            return None

        if not (0.0 <= moisture <= 100.0):
            logger.warning(f"Out-of-bounds moisture {moisture}% for {sensor_id}")
            return None

        ts_raw = payload.get("ts") or payload.get("timestamp")
        if isinstance(ts_raw, str):
            try:
                ts = datetime.fromisoformat(ts_raw.replace("Z", "+00:00")).replace(tzinfo=None)
            except ValueError:
                ts = datetime.utcnow()
        elif isinstance(ts_raw, (int, float)):
            ts = datetime.utcfromtimestamp(ts_raw)
        else:
            ts = datetime.utcnow()

        return {
            "sensor_id": str(sensor_id).strip().upper(),
            "farm_id": str(farm_id).strip() if farm_id else None,
            "field_id": str(field_id).strip() if field_id else None,
            "moisture": round(moisture, 2),
            "temperature": round(temperature, 2),
            "humidity": round(humidity, 2),
            "ts": ts,
        }

    @classmethod
    def ingest_payload(
        cls,
        db: Session,
        payload: Dict[str, Any],
        topic: Optional[str] = None,
    ) -> Optional[SensorReading]:
        """
        Validates payload, enforces sensor/field/farm ownership, inserts reading
        into `sensor_readings` (preserving full time-series history), and updates
        the `sensors` table status.
        """
        normalized = cls.validate_payload(payload, topic=topic)
        if not normalized:
            return None

        sensor = db.query(Sensor).filter(Sensor.id == normalized["sensor_id"]).first()
        if not sensor:
            logger.warning(f"Rejected MQTT reading for unregistered sensor '{normalized['sensor_id']}'")
            return None

        field_id = normalized["field_id"] or sensor.field_id
        if not field_id:
            logger.warning(f"Rejected MQTT reading for sensor '{sensor.id}': no field_id associated")
            return None

        if sensor.field_id and normalized["field_id"] and normalized["field_id"] != sensor.field_id:
            logger.warning(
                f"Rejected MQTT reading: sensor '{sensor.id}' belongs to field '{sensor.field_id}', "
                f"not '{normalized['field_id']}'"
            )
            return None

        field = db.query(Field).filter(Field.id == field_id).first()
        if not field:
            logger.warning(f"Rejected MQTT reading: field '{field_id}' does not exist")
            return None

        if sensor.farm_id and field.farm_id and sensor.farm_id != field.farm_id:
            logger.warning(
                f"Rejected MQTT reading: sensor '{sensor.id}' farm '{sensor.farm_id}' "
                f"does not match field '{field.id}' farm '{field.farm_id}'"
            )
            return None

        if normalized.get("farm_id") and field.farm_id and normalized["farm_id"] != field.farm_id:
            logger.warning(
                f"Rejected MQTT reading: topic/payload farm '{normalized['farm_id']}' "
                f"does not match field '{field.id}' farm '{field.farm_id}'"
            )
            return None

        reading = SensorReading(
            sensor_id=normalized["sensor_id"],
            field_id=field_id,
            soil_moisture=normalized["moisture"],
            soil_temperature=normalized["temperature"],
            soil_humidity=normalized["humidity"],
            status="Online",
            timestamp=normalized["ts"],
        )
        db.add(reading)

        if sensor:
            sensor.status = "Online"
            sensor.last_updated = "Just now (MQTT)"
            if field_id and not sensor.field_id:
                sensor.field_id = field_id

        db.commit()
        db.refresh(reading)

        try:
            from app.services.alert_service import AlertService
            AlertService.evaluate_reading_alerts(
                db=db,
                field=field,
                sensor=sensor,
                soil_moisture=reading.soil_moisture,
            )
        except Exception:
            pass

        return reading

    @classmethod
    def process_message(cls, topic: str, raw_payload: bytes) -> Optional[SensorReading]:
        """Handles a raw MQTT message inside its own DB session."""
        try:
            data = json.loads(raw_payload.decode("utf-8"))
        except Exception as exc:
            logger.warning(f"Failed to decode MQTT JSON on {topic}: {exc}")
            return None

        db = SessionLocal()
        try:
            return cls.ingest_payload(db, data, topic=topic)
        except Exception as exc:
            db.rollback()
            logger.error(f"Error persisting MQTT reading: {exc}")
            return None
        finally:
            db.close()

    @classmethod
    def fetch_latest(
        cls,
        db: Session,
        field_id: Optional[str] = None,
        farmer_id: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """
        Helper invoked by `/api/sensors/refresh` to return latest readings
        and mark active sensors as refreshed, scoped to `farmer_id` if provided.
        """
        query = db.query(Sensor)
        if farmer_id:
            farm_ids = [f[0] for f in db.query(Farm.id).filter(Farm.farmer_id == farmer_id).all()]
            field_ids = [f[0] for f in db.query(Field.id).filter(Field.farm_id.in_(farm_ids)).all()] if farm_ids else []
            if not farm_ids and not field_ids:
                return []
            conditions = []
            if farm_ids:
                conditions.append(Sensor.farm_id.in_(farm_ids))
            if field_ids:
                conditions.append(Sensor.field_id.in_(field_ids))
            query = query.filter(or_(*conditions))
        if field_id:
            query = query.filter(Sensor.field_id == field_id)
        sensors = query.all()

        results = []
        for s in sensors:
            latest = (
                db.query(SensorReading)
                .filter(SensorReading.sensor_id == s.id)
                .order_by(SensorReading.timestamp.desc(), SensorReading.id.desc())
                .first()
            )
            if latest:
                s.last_updated = "Just now (Refreshed)"
                results.append(
                    {
                        "sensor_id": s.id,
                        "field_id": latest.field_id,
                        "soil_moisture": latest.soil_moisture,
                        "soil_temperature": latest.soil_temperature,
                        "status": s.status,
                        "timestamp": latest.timestamp.isoformat(),
                    }
                )
        db.commit()
        return results

    @classmethod
    def start_background(cls) -> None:
        """Starts the MQTT subscriber in a non-blocking daemon thread."""
        if cls._running or os.getenv("DISABLE_MQTT_CONSUMER", "0") == "1":
            return

        try:
            import paho.mqtt.client as mqtt
        except ImportError:
            logger.warning("paho-mqtt not installed; MQTT consumer disabled.")
            return

        def _on_connect(client, userdata, flags, reason_code, properties=None):
            if reason_code == 0:
                logger.info(f"Connected to MQTT broker at {MQTT_BROKER_HOST}:{MQTT_BROKER_PORT}")
                client.subscribe(MQTT_TOPIC)
            else:
                logger.warning(f"MQTT connection returned code {reason_code}")

        def _on_message(client, userdata, msg):
            cls.process_message(msg.topic, msg.payload)

        try:
            if hasattr(mqtt, "CallbackAPIVersion"):
                client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
            else:
                client = mqtt.Client()

            client.on_connect = _on_connect
            client.on_message = _on_message
            if MQTT_USERNAME:
                client.username_pw_set(MQTT_USERNAME, MQTT_PASSWORD or None)
            if MQTT_USE_TLS:
                tls_ctx = ssl.create_default_context()
                client.tls_set_context(tls_ctx)
            cls._client = client
            cls._running = True

            def _run():
                try:
                    client.connect(MQTT_BROKER_HOST, MQTT_BROKER_PORT, keepalive=60)
                    client.loop_forever()
                except Exception as exc:
                    logger.info(
                        f"MQTT broker not reachable at {MQTT_BROKER_HOST}:{MQTT_BROKER_PORT} ({exc}). "
                        "REST ingestion remains active."
                    )
                    cls._running = False

            cls._thread = threading.Thread(target=_run, daemon=True, name="ekisaan-mqtt-consumer")
            cls._thread.start()
        except Exception as exc:
            logger.warning(f"Could not initialize MQTT consumer: {exc}")
            cls._running = False

    @classmethod
    def stop_background(cls) -> None:
        """Stops the MQTT client loop cleanly on shutdown."""
        cls._running = False
        if cls._client is not None:
            try:
                cls._client.disconnect()
            except Exception:
                pass
            cls._client = None
