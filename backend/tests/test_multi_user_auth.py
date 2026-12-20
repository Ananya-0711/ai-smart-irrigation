import os
import sys
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

os.environ["DISABLE_MQTT_CONSUMER"] = "1"
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import Base, get_db
from app.main import app


@pytest.fixture()
def isolated_client():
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
        yield client
    app.dependency_overrides.clear()
    connection.close()


def _register_farmer(client: TestClient, phone: str, name: str, password: str = "TestPassword123!"):
    resp = client.post(
        "/api/auth/register",
        json={
            "name": name,
            "phone": phone,
            "preferred_language": "en",
            "state": "Karnataka",
            "district": "Dharwad",
            "village": "Hebballi",
            "pin_code": "580112",
            "password": password,
        },
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    return data["token"], data["farmer"], {"Authorization": f"Bearer {data['token']}"}


def test_unauthenticated_requests_rejected(isolated_client: TestClient):
    protected_gets = [
        "/api/auth/me",
        "/api/auth/profile/9876543210",
        "/api/farms",
        "/api/fields",
        "/api/sensors",
        "/api/readings/latest",
        "/api/readings/history",
        "/api/weather/FIELD_01",
        "/api/weather/forecast",
        "/api/dashboard/summary",
        "/api/ml/dataset",
        "/api/ml/dataset/export",
    ]
    for path in protected_gets:
        resp = isolated_client.get(path)
        assert resp.status_code == 401, f"Expected 401 for GET {path}, got {resp.status_code}"

    # Login without password must be rejected (422 validation or 401)
    resp_no_pw = isolated_client.post("/api/auth/login", json={"phone": "9876543210"})
    assert resp_no_pw.status_code in (401, 422)

    # Removed OTP routes must return 404
    assert isolated_client.post("/api/auth/send-otp", json={"phone": "9876543210"}).status_code == 404
    assert isolated_client.post("/api/auth/verify-otp", json={"phone": "9876543210", "otp": "1234"}).status_code == 404


def test_two_farmers_strict_isolation_and_idor_protection(isolated_client: TestClient):
    _, farmer_a, headers_a = _register_farmer(isolated_client, "9000000001", "Farmer Alpha")
    _, farmer_b, headers_b = _register_farmer(isolated_client, "9000000002", "Farmer Beta")

    # 1. Each farmer creates their own farm, field, sensor, and reading
    farm_a = isolated_client.post(
        "/api/farms",
        headers=headers_a,
        json={"name": "Alpha Farm", "location": "Dharwad", "total_area": 5.0},
    )
    assert farm_a.status_code == 201
    farm_a_id = farm_a.json()["id"]

    field_a = isolated_client.post(
        "/api/fields",
        headers=headers_a,
        json={"farm_id": farm_a_id, "name": "Alpha Field", "area": 2.5},
    )
    assert field_a.status_code == 201
    field_a_id = field_a.json()["id"]

    sensor_a = isolated_client.post(
        "/api/sensors",
        headers=headers_a,
        json={
            "id": "SENS_ALPHA_1",
            "name": "Alpha Probe",
            "farm_id": farm_a_id,
            "field_id": field_a_id,
            "soil_moisture": 34.5,
        },
    )
    assert sensor_a.status_code == 201

    ingest_a = isolated_client.post(
        "/api/readings/ingest",
        headers=headers_a,
        json={"sensor_id": "SENS_ALPHA_1", "field_id": field_a_id, "soil_moisture": 31.2},
    )
    assert ingest_a.status_code == 201

    # 2. Farmer B's list endpoints must NOT include Farmer A's resources
    farms_b = isolated_client.get("/api/farms", headers=headers_b).json()
    assert all(f["farmer_id"] == farmer_b["id"] for f in farms_b)
    assert all(f["id"] != farm_a_id for f in farms_b)

    fields_b = isolated_client.get("/api/fields", headers=headers_b).json()
    assert all(f["id"] != field_a_id for f in fields_b)

    sensors_b = isolated_client.get("/api/sensors", headers=headers_b).json()
    assert all(s["id"] != "SENS_ALPHA_1" for s in sensors_b)

    summary_b = isolated_client.get("/api/dashboard/summary", headers=headers_b).json()
    assert all(f["id"] != field_a_id for f in summary_b["fields"])
    assert all(s["id"] != "SENS_ALPHA_1" for s in summary_b["sensors"])

    latest_b = isolated_client.get("/api/readings/latest", headers=headers_b).json()
    assert all(r["sensor_id"] != "SENS_ALPHA_1" for r in latest_b)

    history_b = isolated_client.get("/api/readings/history", headers=headers_b).json()
    assert all(r["field_id"] != field_a_id for r in history_b)

    ml_dataset_b = isolated_client.get("/api/ml/dataset", headers=headers_b).json()
    assert all(r["field_id"] != field_a_id for r in ml_dataset_b["records"])

    # 3. Direct IDOR attempts by Farmer B against Farmer A's resources must return 403
    assert isolated_client.get(f"/api/auth/profile/{farmer_a['phone']}", headers=headers_b).status_code == 403
    assert isolated_client.post(
        "/api/farms",
        headers=headers_b,
        json={"name": "Spoofed", "location": "X", "farmer_id": farmer_a["id"]},
    ).status_code == 403
    assert isolated_client.delete(f"/api/farms/{farm_a_id}", headers=headers_b).status_code == 403

    assert isolated_client.get(f"/api/fields/{field_a_id}", headers=headers_b).status_code == 403
    assert isolated_client.put(
        f"/api/fields/{field_a_id}",
        headers=headers_b,
        json={"name": "Hacked Field"},
    ).status_code == 403
    assert isolated_client.delete(f"/api/fields/{field_a_id}", headers=headers_b).status_code == 403
    assert isolated_client.post(
        "/api/fields",
        headers=headers_b,
        json={"farm_id": farm_a_id, "name": "Injected Field", "area": 1.0},
    ).status_code == 403

    assert isolated_client.get("/api/sensors/SENS_ALPHA_1", headers=headers_b).status_code == 403
    assert isolated_client.delete("/api/sensors/SENS_ALPHA_1", headers=headers_b).status_code == 403
    assert isolated_client.post(
        f"/api/sensors/refresh?field_id={field_a_id}",
        headers=headers_b,
    ).status_code == 403

    assert isolated_client.post(
        "/api/readings/ingest",
        headers=headers_b,
        json={"sensor_id": "SENS_ALPHA_1", "field_id": field_a_id, "soil_moisture": 10.0},
    ).status_code == 403
    assert isolated_client.get(
        f"/api/readings/latest?field_id={field_a_id}",
        headers=headers_b,
    ).status_code == 403
    assert isolated_client.get(
        f"/api/readings/history?field_id={field_a_id}",
        headers=headers_b,
    ).status_code == 403

    assert isolated_client.get(f"/api/weather/{field_a_id}", headers=headers_b).status_code == 403
    assert isolated_client.get(
        f"/api/weather/forecast?field_id={field_a_id}",
        headers=headers_b,
    ).status_code == 403


def test_password_auth_validation_and_existing_farmer_migration(isolated_client: TestClient):
    from app.database import get_db
    from app.main import app
    from app.models.models import Farm, Farmer
    from app.services.password_service import hash_password, verify_password

    # 1. Weak password rejected
    weak_resp = isolated_client.post(
        "/api/auth/register",
        json={"name": "Weak User", "phone": "9333333331", "password": "short"},
    )
    assert weak_resp.status_code == 400

    # 2. Valid registration + Argon2id hash never exposed
    reg_resp = isolated_client.post(
        "/api/auth/register",
        json={
            "name": "Password Farmer",
            "phone": "+91 9333333332",
            "email": "farmer@ekisaan.org",
            "password": "StrongFarmPassword!2026",
            "preferred_language": "hi",
        },
    )
    assert reg_resp.status_code == 201
    reg_data = reg_resp.json()
    assert reg_data["farmer"]["phone"] == "9333333332"
    assert reg_data["farmer"]["email"] == "farmer@ekisaan.org"
    assert "password_hash" not in reg_data["farmer"]
    assert "." in reg_data["token"]  # JWT format

    # 3. Duplicate phone rejected (409)
    dup_resp = isolated_client.post(
        "/api/auth/register",
        json={"name": "Dup User", "phone": "9333333332", "password": "AnotherPassword123"},
    )
    assert dup_resp.status_code == 409

    # 4. Login succeeds with correct password, fails with wrong password (generic 401)
    ok_login = isolated_client.post(
        "/api/auth/login",
        json={"phone": "9333333332", "password": "StrongFarmPassword!2026"},
    )
    assert ok_login.status_code == 200
    assert ok_login.json()["farmer"]["id"] == reg_data["farmer"]["id"]

    bad_login = isolated_client.post(
        "/api/auth/login",
        json={"phone": "9333333332", "password": "WrongPassword123"},
    )
    assert bad_login.status_code == 401
    assert bad_login.json()["detail"] == "Invalid mobile number or password."

    # 5. Legacy OTP farmer without password_hash cannot log in or be hijacked via register
    db_gen = app.dependency_overrides[get_db]()
    db = next(db_gen)
    try:
        legacy_farmer = Farmer(
            id="FARMER_LEGACY_99",
            name="Legacy OTP Farmer",
            phone="9444444444",
            preferred_language="kn",
            password_hash=None,
        )
        db.add(legacy_farmer)
        db.add(Farm(id="FARM_LEGACY_99", farmer_id="FARMER_LEGACY_99", name="Legacy Farm", location="Dharwad"))
        db.commit()
    finally:
        db.close()

    assert isolated_client.post(
        "/api/auth/login",
        json={"phone": "9444444444", "password": "AnyPassword123"},
    ).status_code == 401
    assert isolated_client.post(
        "/api/auth/register",
        json={"name": "Attacker", "phone": "9444444444", "password": "AttackerPassword123"},
    ).status_code == 409

    # 6. Migrate legacy farmer password -> preserves original ID & farms, enables login
    db_gen2 = app.dependency_overrides[get_db]()
    db = next(db_gen2)
    try:
        f = db.query(Farmer).filter(Farmer.id == "FARMER_LEGACY_99").first()
        f.password_hash = hash_password("LegacyMigrated!2026")
        db.commit()
        assert verify_password("LegacyMigrated!2026", f.password_hash) is True
    finally:
        db.close()

    migrated_login = isolated_client.post(
        "/api/auth/login",
        json={"phone": "9444444444", "password": "LegacyMigrated!2026"},
    )
    assert migrated_login.status_code == 200
    m_data = migrated_login.json()
    assert m_data["farmer"]["id"] == "FARMER_LEGACY_99"
    farms_resp = isolated_client.get(
        "/api/farms",
        headers={"Authorization": f"Bearer {m_data['token']}"},
    )
    assert farms_resp.status_code == 200
    assert any(fm["id"] == "FARM_LEGACY_99" for fm in farms_resp.json())
