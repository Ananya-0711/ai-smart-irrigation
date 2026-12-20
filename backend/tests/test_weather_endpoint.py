import os
import sys
import responses
from fastapi.testclient import TestClient

os.environ["DISABLE_MQTT_CONSUMER"] = "1"
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.main import app
from app.services.weather_service import WeatherService, _weather_cache

client = TestClient(app)


@responses.activate
def test_get_weather_by_field_mocked(monkeypatch):
    _weather_cache.clear()
    monkeypatch.setattr(WeatherService, "get_api_key", staticmethod(lambda: "test_owm_key"))

    responses.add(
        responses.GET,
        "https://api.openweathermap.org/data/2.5/weather",
        json={
            "name": "Dharwad",
            "main": {"temp": 30.2, "humidity": 58},
            "weather": [{"main": "Clear", "description": "clear sky"}],
            "wind": {"speed": 3.4},
        },
        status=200,
    )
    responses.add(
        responses.GET,
        "https://api.openweathermap.org/data/2.5/forecast",
        json={
            "list": [
                {"pop": 0.25, "rain": {"3h": 0.0}},
                {"pop": 0.4, "rain": {"3h": 1.5}},
            ]
        },
        status=200,
    )

    reg_resp = client.post(
        "/api/auth/register",
        json={"name": "Weather Farmer", "phone": "9876500002", "password": "TestPassword123!"},
    )
    if reg_resp.status_code == 409:
        reg_resp = client.post(
            "/api/auth/login",
            json={"phone": "9876500002", "password": "TestPassword123!"},
        )
    assert reg_resp.status_code in (200, 201)
    token = reg_resp.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    fields_resp = client.get("/api/fields", headers=headers)
    assert fields_resp.status_code == 200
    fields = fields_resp.json()
    field_id = fields[0]["id"] if fields else client.post(
        "/api/fields", headers=headers, json={"name": "Test Field", "area": 2.0}
    ).json()["id"]

    resp = client.get(f"/api/weather/{field_id}", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["temperature"] == 30.2
    assert data["air_humidity"] == 58.0
    assert data["rain_probability"] == 40.0
    assert "Dharwad" in data["location"]
