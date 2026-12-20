import os
import sys
import pytest
import httpx

os.environ["DISABLE_MQTT_CONSUMER"] = "1"
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.main import app
from app.services.knowledge_service import KnowledgeService
from app.services.sarvam_service import SarvamService
from app.services.weather_service import WeatherService


@pytest.mark.anyio
async def test_advisory_flow_end_to_end(monkeypatch):
    monkeypatch.setattr(WeatherService, "get_api_key", staticmethod(lambda: ""))
    monkeypatch.setattr(
        KnowledgeService,
        "find_relevant_facts",
        classmethod(
            lambda cls, query, crop=None, language="kn", top_k=2: [
                "Maintain soil moisture between 50-65% during tomato flowering.",
                "Avoid waterlogging to prevent yellowing leaves.",
            ]
        ),
    )
    monkeypatch.setattr(SarvamService, "get_api_key", staticmethod(lambda: "test_sarvam_key"))
    monkeypatch.setattr(
        SarvamService,
        "_call_sarvam_chat_completions",
        staticmethod(
            lambda *args, **kwargs: (
                "Your tomato leaves may be yellowing due to excess moisture or nitrogen shortage. "
                "Check field drainage first, then apply a light foliar spray."
            )
        ),
    )

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
        reg_resp = await ac.post(
            "/api/auth/register",
            json={"name": "Advisory Farmer", "phone": "9876500001", "password": "TestPassword123!"},
        )
        if reg_resp.status_code == 409:
            reg_resp = await ac.post(
                "/api/auth/login",
                json={"phone": "9876500001", "password": "TestPassword123!"},
            )
        assert reg_resp.status_code in (200, 201)
        headers = {"Authorization": f"Bearer {reg_resp.json()['token']}"}

        fields_resp = await ac.get("/api/fields", headers=headers)
        assert fields_resp.status_code == 200
        fields = fields_resp.json()
        field_id = fields[0]["id"] if fields else (
            await ac.post("/api/fields", headers=headers, json={"name": "Test Field", "area": 2.0})
        ).json()["id"]

        resp = await ac.post(
            "/api/sarvam/advisory",
            headers=headers,
            json={
                "field_id": field_id,
                "language": "en",
                "query": "Why are my tomato leaves turning yellow?",
            },
        )

    assert resp.status_code == 200
    data = resp.json()
    assert data["field_id"] == field_id
    assert data["language"] == "en"
    assert "advisory_text" in data
    word_count = len(data["advisory_text"].split())
    assert word_count <= 80
    assert "Sarvam-105B" in data["engine"]
