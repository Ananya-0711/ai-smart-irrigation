import os
import sys
from datetime import datetime
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

os.environ["DISABLE_MQTT_CONSUMER"] = "1"
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import Base, get_db
from app.main import app
from app.models.models import Sensor, SensorReading


@pytest.fixture()
def schedule_client():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    connection = engine.connect()
    Base.metadata.create_all(bind=connection)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=connection)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as client:
        yield client, TestingSessionLocal
    app.dependency_overrides.clear()
    connection.close()


def _register_farmer(client: TestClient, phone: str, name: str):
    resp = client.post(
        "/api/auth/register",
        json={"name": name, "phone": phone, "password": "TestPassword123!"},
    )
    assert resp.status_code == 201
    data = resp.json()
    return data["farmer"], {"Authorization": f"Bearer {data['token']}"}


def test_schedule_endpoints_require_auth_and_enforce_ownership(schedule_client):
    client, _ = schedule_client
    assert client.get("/api/irrigation/schedules").status_code == 401
    assert client.get("/api/irrigation/schedule/FIELD_1").status_code == 401
    assert client.post("/api/irrigation/optimize/FIELD_1", json={}).status_code == 401

    _, headers_a = _register_farmer(client, "9111111111", "Farmer A")
    _, headers_b = _register_farmer(client, "9222222222", "Farmer B")

    field_a_id = client.get("/api/fields", headers=headers_a).json()[0]["id"]
    assert client.get(f"/api/irrigation/schedule/{field_a_id}", headers=headers_b).status_code == 403
    assert client.post(f"/api/irrigation/optimize/{field_a_id}", headers=headers_b, json={}).status_code == 403


def test_schedule_optimizer_splits_long_cycles_and_handles_hold(schedule_client):
    client, _ = schedule_client
    _, headers_a = _register_farmer(client, "9333333333", "Farmer Split")
    field_id = client.get("/api/fields", headers=headers_a).json()[0]["id"]

    # Long irrigation cycle (6000 L at 3000 L/hr = 120 min -> split into 2 pulse slots)
    resp_split = client.post(
        f"/api/irrigation/optimize/{field_id}",
        headers=headers_a,
        json={
            "flow_rate_lph": 3000.0,
            "ml_output": {
                "irrigation_required": 1,
                "urgency_level": 2,
                "urgency_label": "Advisable (Routine cycle)",
                "recommended_water_liters": 6000.0,
                "confidence": 0.96,
                "model_used": "XGBoost",
                "action": "Irrigation Advisable.",
                "features_used": {"air_temperature": 31.0, "rain_probability": 10.0},
            },
        },
    )
    assert resp_split.status_code == 200
    plan = resp_split.json()
    assert plan["total_duration_minutes"] == 120
    assert plan["total_water_liters"] == 6000.0
    assert len(plan["slots"]) == 2
    assert sum(s["duration_minutes"] for s in plan["slots"]) == 120
    assert abs(sum(s["water_liters"] for s in plan["slots"]) - 6000.0) < 0.2
    assert all(s["pump_action"] == "ON" for s in plan["slots"])

    # Rain standby hold
    resp_hold = client.post(
        f"/api/irrigation/optimize/{field_id}",
        headers=headers_a,
        json={
            "ml_output": {
                "irrigation_required": 0,
                "urgency_level": 1,
                "urgency_label": "Standby (Rain expected, wait)",
                "recommended_water_liters": 0.0,
                "confidence": 0.99,
                "model_used": "LSTM (PyTorch)",
                "action": "Irrigation Suspended.",
                "features_used": {"air_temperature": 25.0, "rain_probability": 80.0},
            },
        },
    )
    assert resp_hold.status_code == 200
    hold_plan = resp_hold.json()
    assert hold_plan["total_water_liters"] == 0.0
    assert len(hold_plan["slots"]) == 1
    assert hold_plan["slots"][0]["pump_action"] == "HOLD"


def test_multi_field_staggered_schedules(schedule_client):
    client, SessionLocal = schedule_client
    _, headers = _register_farmer(client, "9444444444", "Farmer Multi")
    farm_id = client.get("/api/farms", headers=headers).json()[0]["id"]
    field_1_id = client.get("/api/fields", headers=headers).json()[0]["id"]
    field_2_id = client.post(
        "/api/fields",
        headers=headers,
        json={"farm_id": farm_id, "name": "Block B - Groundnut", "area": 2.0},
    ).json()["id"]

    # Seed dry readings on both fields so both require irrigation
    db = SessionLocal()
    try:
        db.add(Sensor(id="SM1", name="P1", farm_id=farm_id, field_id=field_1_id))
        db.add(Sensor(id="SM2", name="P2", farm_id=farm_id, field_id=field_2_id))
        db.add(SensorReading(sensor_id="SM1", field_id=field_1_id, soil_moisture=18.0))
        db.add(SensorReading(sensor_id="SM2", field_id=field_2_id, soil_moisture=19.0))
        db.commit()
    finally:
        db.close()

    resp = client.get("/api/irrigation/schedules?model=lstm", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["count"] == 2
    on_windows = []
    for sched in data["schedules"]:
        for slot in sched["slots"]:
            if slot["pump_action"] == "ON":
                start = datetime.strptime(f"{slot['date']} {slot['start_time']}", "%Y-%m-%d %H:%M")
                end = datetime.strptime(f"{slot['date']} {slot['end_time']}", "%Y-%m-%d %H:%M")
                on_windows.append((start, end))

    assert len(on_windows) >= 2
    on_windows.sort()
    for i in range(len(on_windows) - 1):
        assert on_windows[i][1] <= on_windows[i + 1][0], "Overlapping pump slots detected"


def test_crop_specific_advice_and_manual_pump_safety(schedule_client):
    client, SessionLocal = schedule_client
    _, headers_a = _register_farmer(client, "9555555555", "Farmer Advice")
    _, headers_b = _register_farmer(client, "9666666666", "Farmer Other")

    farm_id = client.get("/api/farms", headers=headers_a).json()[0]["id"]
    field_id = client.get("/api/fields", headers=headers_a).json()[0]["id"]

    # 1. Advice endpoint requires auth and enforces ownership
    assert client.get(f"/api/irrigation/advice/{field_id}").status_code == 401
    assert client.get(f"/api/irrigation/advice/{field_id}", headers=headers_b).status_code == 403

    adv_resp = client.get(f"/api/irrigation/advice/{field_id}?language=kn", headers=headers_a)
    assert adv_resp.status_code == 200
    adv = adv_resp.json()
    assert adv["language"] == "kn"
    assert adv["sensor_offline"] is True
    assert adv["sensor_warning"] is not None
    assert len(adv["recommendations"]) >= 1
    for card in adv["recommendations"]:
        for key in ("crop_and_stage", "current_condition", "recommended_action", "water_quantity", "when_to_act", "reason"):
            assert card.get(key)

    # 2. Manual pump control: ownership, safety limit, and honest hardware state
    assert client.post(f"/api/irrigation/pump/{field_id}", json={"action": "ON"}).status_code == 401
    assert client.post(f"/api/irrigation/pump/{field_id}", headers=headers_b, json={"action": "ON"}).status_code == 403

    # Manual ON without physical actuator must NOT pretend pump is ON
    on_resp = client.post(
        f"/api/irrigation/pump/{field_id}",
        headers=headers_a,
        json={"action": "ON", "max_duration_minutes": 30, "inspected_field": True},
    )
    assert on_resp.status_code == 200
    on_data = on_resp.json()
    assert on_data["acknowledged"] is False
    assert on_data["command_status"] == "FAILED"
    assert on_data["actual_pump_state"] == "UNAVAILABLE"

    # Immediate OFF is acknowledged
    off_resp = client.post(
        f"/api/irrigation/pump/{field_id}",
        headers=headers_a,
        json={"action": "OFF"},
    )
    assert off_resp.status_code == 200
    assert off_resp.json()["acknowledged"] is True

    # Seed saturated online sensor (65%) -> backend safety limit must block manual ON (400)
    db = SessionLocal()
    try:
        db.add(Sensor(id="SAT1", name="Sat Probe", farm_id=farm_id, field_id=field_id, status="Online"))
        db.add(SensorReading(sensor_id="SAT1", field_id=field_id, soil_moisture=65.0))
        db.commit()
    finally:
        db.close()

    blocked_resp = client.post(
        f"/api/irrigation/pump/{field_id}",
        headers=headers_a,
        json={"action": "ON", "max_duration_minutes": 20},
    )
    assert blocked_resp.status_code == 400


def test_schedule_prediction_and_execution_persistence_isolation(schedule_client):
    client, _ = schedule_client
    _, headers_a = _register_farmer(client, "9777777771", "Farmer Persist A")
    _, headers_b = _register_farmer(client, "9777777772", "Farmer Persist B")

    field_a_id = client.get("/api/fields", headers=headers_a).json()[0]["id"]

    # Calling schedule twice with identical conditions should deduplicate schedule_id
    s1 = client.get(f"/api/irrigation/schedule/{field_a_id}", headers=headers_a)
    s2 = client.get(f"/api/irrigation/schedule/{field_a_id}", headers=headers_a)
    assert s1.status_code == 200 and s2.status_code == 200
    assert s1.json()["schedule_id"] == s2.json()["schedule_id"]

    # Persisted predictions & schedules do not imply an execution yet
    execs_before = client.get("/api/irrigation/executions", headers=headers_a).json()
    assert execs_before["count"] == 0

    preds_a = client.get("/api/irrigation/predictions", headers=headers_a).json()
    assert preds_a["count"] == 1

    # Record actual executed irrigation event
    rec_resp = client.post(
        f"/api/irrigation/executions/{field_a_id}",
        headers=headers_a,
        json={
            "duration_minutes": 45,
            "estimated_water_liters": 2500.0,
            "actual_water_liters": 2380.5,
            "schedule_id": s1.json()["schedule_id"],
            "notes": "Completed evening drip pulse",
        },
    )
    assert rec_resp.status_code == 201
    assert rec_resp.json()["actual_water_liters"] == 2380.5

    # Farmer B must NOT see Farmer A's predictions or executions (and gets 403 on direct field query)
    assert client.get("/api/irrigation/executions", headers=headers_b).json()["count"] == 0
    assert client.get("/api/irrigation/predictions", headers=headers_b).json()["count"] == 0
    assert client.get(f"/api/irrigation/executions?field_id={field_a_id}", headers=headers_b).status_code == 403
    assert client.post(
        f"/api/irrigation/executions/{field_a_id}",
        headers=headers_b,
        json={"duration_minutes": 10, "actual_water_liters": 500.0},
    ).status_code == 403
