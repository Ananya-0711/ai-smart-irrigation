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
from app.services.sarvam_service import SarvamService


@pytest.fixture()
def alerts_client():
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


def _register_farmer(client: TestClient, phone: str, name: str):
    resp = client.post(
        "/api/auth/register",
        json={"name": name, "phone": phone, "password": "TestPassword123!"},
    )
    assert resp.status_code == 201
    return {"Authorization": f"Bearer {resp.json()['token']}"}


def test_real_alerts_deduplication_isolation_and_push_subscription(alerts_client: TestClient):
    assert alerts_client.get("/api/alerts").status_code == 401
    headers_a = _register_farmer(alerts_client, "9811111111", "Alert Farmer A")
    headers_b = _register_farmer(alerts_client, "9822222222", "Alert Farmer B")

    farm_a = alerts_client.get("/api/farms", headers=headers_a).json()[0]["id"]
    field_a = alerts_client.get("/api/fields", headers=headers_a).json()[0]["id"]

    # Register sensor and ingest critical reading (< 22%) -> generates CRITICAL_DRY alert
    assert alerts_client.post(
        "/api/sensors",
        headers=headers_a,
        json={"id": "SALERT1", "name": "Alert Probe", "farm_id": farm_a, "field_id": field_a},
    ).status_code == 201

    assert alerts_client.post(
        "/api/readings/ingest",
        headers=headers_a,
        json={"sensor_id": "SALERT1", "field_id": field_a, "soil_moisture": 15.0},
    ).status_code == 201

    # Second critical reading immediately after must NOT flood duplicate alerts
    assert alerts_client.post(
        "/api/readings/ingest",
        headers=headers_a,
        json={"sensor_id": "SALERT1", "field_id": field_a, "soil_moisture": 14.0},
    ).status_code == 201

    alerts_a = alerts_client.get("/api/alerts", headers=headers_a).json()
    crit_alerts = [a for a in alerts_a["alerts"] if a["alert_type"] == "CRITICAL_DRY"]
    assert len(crit_alerts) == 1
    alert_id = crit_alerts[0]["id"]
    assert crit_alerts[0]["title_kn"] and crit_alerts[0]["title_hi"]

    # Farmer B must NOT see or mark Farmer A's alert
    assert alerts_client.get("/api/alerts", headers=headers_b).json()["count"] == 0
    assert alerts_client.patch(f"/api/alerts/{alert_id}/read", headers=headers_b).status_code == 403

    # Farmer A marks read
    assert alerts_client.patch(f"/api/alerts/{alert_id}/read", headers=headers_a).status_code == 200
    assert alerts_client.post("/api/alerts/read-all", headers=headers_a).status_code == 200

    # Push subscription
    sub_resp = alerts_client.post(
        "/api/alerts/push/subscribe",
        headers=headers_a,
        json={"endpoint": "https://push.example.com/sub/1", "p256dh": "k1", "auth": "a1"},
    )
    assert sub_resp.status_code == 201


def test_sarvam_tts_and_advisory_auth(alerts_client: TestClient, monkeypatch):
    headers_a = _register_farmer(alerts_client, "9833333333", "Sarvam A")
    headers_b = _register_farmer(alerts_client, "9844444444", "Sarvam B")
    field_a = alerts_client.get("/api/fields", headers=headers_a).json()[0]["id"]

    # Unauthenticated TTS & Advisory rejected
    assert alerts_client.post("/api/sarvam/tts", json={"text": "Hello", "language": "en"}).status_code == 401
    assert alerts_client.post("/api/sarvam/advisory", json={"field_id": field_a, "language": "en"}).status_code == 401

    # Cross-farmer advisory rejected (403)
    assert alerts_client.post(
        "/api/sarvam/advisory",
        headers=headers_b,
        json={"field_id": field_a, "language": "en"},
    ).status_code == 403

    # Mocked Sarvam TTS works for authenticated farmer
    monkeypatch.setattr(
        SarvamService,
        "synthesize_speech",
        staticmethod(lambda text, language="kn": {"audio_base64": "UklGRg==", "format": "wav", "engine": "Sarvam-Bulbul-v2"}),
    )
    tts_resp = alerts_client.post(
        "/api/sarvam/tts",
        headers=headers_a,
        json={"text": "Irrigate your cotton field.", "language": "en"},
    )
    assert tts_resp.status_code == 200
    assert tts_resp.json()["audio_base64"] == "UklGRg=="

    # Batch translation auth & mocked Sarvam Mayura response
    assert alerts_client.post(
        "/api/sarvam/translate-batch",
        json={"texts": ["Soil Moisture"], "target_language": "kn"},
    ).status_code == 401

    from app.services.translation_service import TranslationService
    monkeypatch.setattr(
        TranslationService,
        "translate_batch",
        staticmethod(lambda texts, target_lang="kn", source_lang="en": {t: f"[{target_lang}]{t}" for t in texts}),
    )
    batch_resp = alerts_client.post(
        "/api/sarvam/translate-batch",
        headers=headers_a,
        json={"texts": ["Soil Moisture", "Active Alerts"], "target_language": "kn"},
    )
    assert batch_resp.status_code == 200
    assert batch_resp.json()["translations"]["Soil Moisture"] == "[kn]Soil Moisture"

    # Voice Ask (STT auto-detect + Advisory + Bulbul v3 TTS)
    monkeypatch.setattr(
        SarvamService,
        "transcribe_and_detect",
        staticmethod(lambda audio_bytes, filename="voice.webm", content_type="audio/webm": {
            "transcript": "ನನ್ನ ಬೆಳೆಗೆ ನೀರು ಬೇಕೇ?",
            "language": "kn",
            "language_code": "kn-IN",
        }),
    )
    voice_resp = alerts_client.post(
        "/api/sarvam/voice-ask",
        headers=headers_a,
        files={"audio": ("voice.webm", b"RIFFDATA", "audio/webm")},
        data={"field_id": field_a, "fallback_language": "en"},
    )
    assert voice_resp.status_code == 200
    vj = voice_resp.json()
    assert vj["detected_language"] == "kn"
    assert vj["transcript"] == "ನನ್ನ ಬೆಳೆಗೆ ನೀರು ಬೇಕೇ?"
    assert vj["audio_base64"] == "UklGRg=="


def test_per_field_thresholds_ml_trigger_and_multichannel_delivery(alerts_client: TestClient, monkeypatch):
    headers_a = _register_farmer(alerts_client, "9855555555", "MultiChannel Farmer")
    headers_b = _register_farmer(alerts_client, "9866666666", "Other Farmer")
    farm_a = alerts_client.get("/api/farms", headers=headers_a).json()[0]["id"]
    field_a = alerts_client.get("/api/fields", headers=headers_a).json()[0]["id"]

    # Cross-farmer config access rejected
    assert alerts_client.get(f"/api/alerts/config/{field_a}", headers=headers_b).status_code == 403

    # Register sensor & push subscription
    assert alerts_client.post(
        "/api/sensors",
        headers=headers_a,
        json={"id": "SMULTI1", "name": "Multi Probe", "farm_id": farm_a, "field_id": field_a},
    ).status_code == 201
    assert alerts_client.post(
        "/api/alerts/push/subscribe",
        headers=headers_a,
        json={"endpoint": "https://push.example.com/sub/multi", "p256dh": "k1", "auth": "a1"},
    ).status_code == 201

    # Configure custom per-field thresholds and enable Web Push + SMS + Email
    cfg_resp = alerts_client.put(
        f"/api/alerts/config/{field_a}",
        headers=headers_a,
        json={
            "critical_low": 24.0,
            "warning_low": 31.0,
            "optimal_min": 35.0,
            "optimal_max": 45.0,
            "critical_high": 58.0,
            "rain_probability_threshold": 65.0,
            "ml_urgency_threshold": 2,
            "enable_web_push": True,
            "enable_sms": True,
            "enable_email": True,
            "sms_phone": "9855555555",
            "supervisor_email": "supervisor@ekisaan.org",
        },
    )
    assert cfg_resp.status_code == 200
    assert cfg_resp.json()["critical_low"] == 24.0
    assert cfg_resp.json()["enable_sms"] is True
    assert cfg_resp.json()["enable_email"] is True

    # Mock Twilio, SendGrid, and pywebpush env/HTTP calls
    monkeypatch.setenv("VAPID_PUBLIC_KEY", "test_pub")
    monkeypatch.setenv("VAPID_PRIVATE_KEY", "test_priv")
    monkeypatch.setenv("TWILIO_ACCOUNT_SID", "AC_TEST")
    monkeypatch.setenv("TWILIO_AUTH_TOKEN", "auth_test")
    monkeypatch.setenv("TWILIO_FROM_NUMBER", "+15005550006")
    monkeypatch.delenv("SMTP_HOST", raising=False)
    monkeypatch.delenv("SMTP_USER", raising=False)
    monkeypatch.delenv("SMTP_PASSWORD", raising=False)
    monkeypatch.setenv("SENDGRID_API_KEY", "SG_TEST")

    class DummyResp:
        def __init__(self, code, data):
            self.status_code = code
            self._data = data
            self.text = "ok"

        def json(self):
            return self._data

    called_urls = []

    def fake_post(url, **kwargs):
        called_urls.append(url)
        if "twilio.com" in url:
            return DummyResp(201, {"sid": "SM_TEST_123"})
        if "sendgrid.com" in url:
            return DummyResp(202, {})
        return DummyResp(200, {})

    import pywebpush
    monkeypatch.setattr(pywebpush, "webpush", lambda **kwargs: None)
    monkeypatch.setattr("app.services.alert_service.requests.post", fake_post)

    # Ingest moisture 20.0% -> triggers CRITICAL_DRY (< 24%) and ML_IRRIGATION_ALERT
    ingest_resp = alerts_client.post(
        "/api/readings/ingest",
        headers=headers_a,
        json={"sensor_id": "SMULTI1", "field_id": field_a, "soil_moisture": 20.0},
    )
    assert ingest_resp.status_code == 201

    alerts_list = alerts_client.get("/api/alerts", headers=headers_a).json()["alerts"]
    types = {a["alert_type"] for a in alerts_list}
    assert "CRITICAL_DRY" in types
    assert "ML_IRRIGATION_ALERT" in types

    deliveries = alerts_client.get("/api/alerts/deliveries", headers=headers_a).json()["deliveries"]
    channels_sent = {d["channel"] for d in deliveries if d["status"] == "SENT"}
    assert {"WEB_PUSH", "SMS", "EMAIL"}.issubset(channels_sent)
    assert any("twilio.com" in u for u in called_urls)
    assert any("sendgrid.com" in u for u in called_urls)


def test_smtp_email_real_wire_and_channel_failure_isolation(alerts_client: TestClient, monkeypatch):
    import socket
    import threading

    headers_a = _register_farmer(alerts_client, "9877777777", "SMTP Farmer")
    field_a = alerts_client.get("/api/fields", headers=headers_a).json()[0]["id"]

    # Real local SMTP socket server (no smtplib mock)
    received_data = []
    srv_sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv_sock.bind(("127.0.0.1", 0))
    srv_sock.listen(1)
    smtp_port = srv_sock.getsockname()[1]

    def _smtp_server():
        conn, _ = srv_sock.accept()
        with conn:
            conn.sendall(b"220 localhost ESMTP\r\n")
            in_data = False
            buf = b""
            while True:
                chunk = conn.recv(4096)
                if not chunk:
                    break
                buf += chunk
                if not in_data:
                    while b"\r\n" in buf:
                        line, buf = buf.split(b"\r\n", 1)
                        upper = line.upper()
                        if upper.startswith(b"EHLO") or upper.startswith(b"HELO"):
                            conn.sendall(b"250-localhost\r\n250 OK\r\n")
                        elif upper.startswith(b"MAIL FROM") or upper.startswith(b"RCPT TO"):
                            conn.sendall(b"250 OK\r\n")
                        elif upper == b"DATA":
                            in_data = True
                            conn.sendall(b"354 End data with <CR><LF>.<CR><LF>\r\n")
                            break
                        elif upper == b"QUIT":
                            conn.sendall(b"221 Bye\r\n")
                            return
                if in_data and b"\r\n.\r\n" in buf:
                    msg_bytes, buf = buf.split(b"\r\n.\r\n", 1)
                    received_data.append(msg_bytes.decode("utf-8", errors="replace"))
                    in_data = False
                    conn.sendall(b"250 Queued\r\n")

    t = threading.Thread(target=_smtp_server, daemon=True)
    t.start()

    try:
        monkeypatch.setenv("SMTP_HOST", "127.0.0.1")
        monkeypatch.setenv("SMTP_PORT", str(smtp_port))
        monkeypatch.setenv("SMTP_USE_TLS", "false")
        monkeypatch.setenv("SMTP_USE_SSL", "false")
        monkeypatch.setenv("SMTP_USER", "")
        monkeypatch.setenv("SMTP_PASSWORD", "")
        monkeypatch.setenv("SMTP_FROM_EMAIL", "alerts@ekisaan.local")

        # Configure SMS (will fail due to invalid test SID) + Web Push (unsubscribed) + Email (real local SMTP)
        monkeypatch.setenv("TWILIO_ACCOUNT_SID", "AC_FAIL")
        monkeypatch.setenv("TWILIO_AUTH_TOKEN", "bad_tok")
        monkeypatch.setenv("TWILIO_FROM_NUMBER", "+15005550006")
        monkeypatch.setattr("app.services.alert_service.requests.post", lambda *a, **kw: (_ for _ in ()).throw(RuntimeError("Twilio unreachable")))

        cfg_resp = alerts_client.put(
            f"/api/alerts/config/{field_a}",
            headers=headers_a,
            json={
                "critical_low": 22.0,
                "warning_low": 28.0,
                "optimal_min": 32.0,
                "optimal_max": 48.0,
                "critical_high": 60.0,
                "rain_probability_threshold": 70.0,
                "ml_urgency_threshold": 2,
                "enable_web_push": True,
                "enable_sms": True,
                "enable_email": True,
                "sms_phone": "9877777777",
                "supervisor_email": "supervisor@ekisaan.org",
            },
        )
        assert cfg_resp.status_code == 200

        test_resp = alerts_client.post(f"/api/alerts/test-delivery/{field_a}", headers=headers_a)
        assert test_resp.status_code == 200
        delivs = {d["channel"]: d for d in test_resp.json()["deliveries"]}
        assert delivs["WEB_PUSH"]["status"] == "SKIPPED_UNCONFIGURED"
        assert delivs["SMS"]["status"] == "FAILED"
        assert delivs["EMAIL"]["status"] == "SENT"
        assert len(received_data) == 1
        import email as py_email
        parsed_msg = py_email.message_from_string(received_data[0])
        decoded_body = parsed_msg.get_payload(decode=True).decode("utf-8")
        assert "E-Kisaan Farm Alert" in decoded_body
        assert "Moisture:" in decoded_body
        assert "Action:" in decoded_body
    finally:
        srv_sock.close()
        t.join(timeout=2)


def test_telegram_linking_tokens_and_multichannel_delivery(alerts_client: TestClient, monkeypatch):
    from datetime import datetime, timedelta
    from app.database import SessionLocal
    from app.models.models import TelegramLinkToken
    from app.services.telegram_service import TelegramService

    headers_a = _register_farmer(alerts_client, "9888888888", "Telegram Farmer A")
    headers_b = _register_farmer(alerts_client, "9888888889", "Telegram Farmer B")
    field_a = alerts_client.get("/api/fields", headers=headers_a).json()[0]["id"]
    field_b = alerts_client.get("/api/fields", headers=headers_b).json()[0]["id"]

    # 1. Missing bot token
    monkeypatch.delenv("TELEGRAM_BOT_TOKEN", raising=False)
    monkeypatch.delenv("TELEGRAM_BOT_USERNAME", raising=False)
    TelegramService._cached_bot_username = ""
    TelegramService._last_update_id = 0

    st_missing = alerts_client.get("/api/alerts/channels/status", headers=headers_a).json()
    assert st_missing["telegram_configured"] is False
    assert "twilio_whatsapp_configured" not in st_missing
    assert "whatsapp_configured" not in st_missing
    assert alerts_client.post("/api/alerts/telegram/link-token", headers=headers_a).status_code == 400

    # 2. Configure valid bot token + mock Telegram API + SendGrid
    secret_token = "123456:ABC_SECRET_BOT_TOKEN"
    monkeypatch.setenv("TELEGRAM_BOT_TOKEN", secret_token)
    monkeypatch.setenv("TELEGRAM_BOT_USERNAME", "ekisaan_test_bot")
    monkeypatch.setenv("SENDGRID_API_KEY", "SG.test_key")

    tg_sent = []
    sg_sent = []
    pending_updates = []

    class DummyResp:
        def __init__(self, code, json_data=None, text="ok"):
            self.status_code = code
            self._json = json_data or {}
            self.text = text
            self.headers = {"content-type": "application/json"}

        def json(self):
            return self._json

    def fake_tg_get(url, **kwargs):
        if "/getMe" in url:
            return DummyResp(200, {"ok": True, "result": {"username": "ekisaan_test_bot", "first_name": "E-Kisaan Bot"}})
        if "/getUpdates" in url:
            return DummyResp(200, {"ok": True, "result": list(pending_updates)})
        return DummyResp(404, {"ok": False})

    def fake_post(url, **kwargs):
        if "api.telegram.org" in url:
            payload = kwargs.get("json", {})
            tg_sent.append((url, payload))
            return DummyResp(200, {"ok": True, "result": {"message_id": 700 + len(tg_sent)}})
        sg_sent.append((url, kwargs.get("json", {})))
        return DummyResp(202, {"success": True})

    monkeypatch.setattr("app.services.telegram_service.requests.get", fake_tg_get)
    monkeypatch.setattr("app.services.telegram_service.requests.post", fake_post)

    # 3. Unlinked Telegram account -> SKIPPED_UNCONFIGURED, Email still SENT
    res_unlinked = alerts_client.post(
        f"/api/alerts/test-delivery/{field_a}",
        headers=headers_a,
        json={
            "enable_web_push": False,
            "enable_sms": False,
            "enable_telegram": True,
            "enable_email": True,
            "supervisor_email": "lead@ekisaan.org",
        },
    )
    assert res_unlinked.status_code == 200
    delivs_u = {d["channel"]: d for d in res_unlinked.json()["deliveries"]}
    assert delivs_u["TELEGRAM"]["status"] == "SKIPPED_UNCONFIGURED"
    assert delivs_u["EMAIL"]["status"] == "SENT"

    # 4. Generate single-use linking token for Farmer A and link via /start <token>
    link_resp = alerts_client.post("/api/alerts/telegram/link-token", headers=headers_a)
    assert link_resp.status_code == 200
    link_data = link_resp.json()
    assert link_data["deep_link"].startswith("https://t.me/ekisaan_test_bot?start=")
    tok = link_data["token"]

    pending_updates.append({
        "update_id": 101,
        "message": {
            "text": f"/start {tok}",
            "chat": {"id": 555111222, "username": "farmer_a_tg", "first_name": "Ramesh"},
        },
    })
    st_linked = alerts_client.get("/api/alerts/telegram/status", headers=headers_a).json()
    assert st_linked["connected"] is True
    assert st_linked["telegram_username"] == "farmer_a_tg"

    # Farmer B remains unlinked (farmer-specific isolation)
    st_b = alerts_client.get("/api/alerts/telegram/status", headers=headers_b).json()
    assert st_b["connected"] is False

    # 5. Reused and expired linking tokens are rejected
    db = SessionLocal()
    try:
        reused_res = TelegramService.process_start_command(db, tok, "999888777")
        assert reused_res["linked"] is False

        exp_tok_val = f"expired_tok_{int(datetime.utcnow().timestamp() * 1000000)}"
        expired_tok = TelegramLinkToken(
            farmer_id="expired_test_farmer",
            token=exp_tok_val,
            expires_at=datetime.utcnow() - timedelta(minutes=1),
        )
        db.add(expired_tok)
        db.commit()
        exp_res = TelegramService.process_start_command(db, exp_tok_val, "999888777")
        assert exp_res["linked"] is False
    finally:
        db.close()

    # 6. Enable Telegram for field_a, register sensor, and trigger ML & moisture alert via sensor ingest
    farm_a = alerts_client.get("/api/farms", headers=headers_a).json()[0]["id"]
    assert alerts_client.put(
        f"/api/alerts/config/{field_a}",
        headers=headers_a,
        json={
            "critical_low": 22.0,
            "warning_low": 28.0,
            "optimal_min": 32.0,
            "optimal_max": 48.0,
            "critical_high": 60.0,
            "rain_probability_threshold": 70.0,
            "ml_urgency_threshold": 2,
            "enable_web_push": False,
            "enable_sms": False,
            "enable_telegram": True,
            "enable_email": True,
            "supervisor_email": "lead@ekisaan.org",
        },
    ).status_code == 200

    assert alerts_client.post(
        "/api/sensors",
        headers=headers_a,
        json={"id": "STG1", "name": "TG Sensor", "farm_id": farm_a, "field_id": field_a},
    ).status_code == 201
    ingest_1 = alerts_client.post(
        "/api/readings/ingest",
        headers=headers_a,
        json={"sensor_id": "STG1", "field_id": field_a, "soil_moisture": 15.0},
    )
    assert ingest_1.status_code == 201
    tg_count_after_first = len(tg_sent)
    assert tg_count_after_first >= 2  # confirmation + alert(s)
    assert any(
        p["chat_id"] == "555111222"
        and ("ಮಣ್ಣಿನ ತೇವಾಂಶ:" in p["text"] or "Soil Moisture:" in p["text"])
        for _, p in tg_sent
    )

    # Duplicate reading within 4h window does not flood Telegram
    ingest_2 = alerts_client.post(
        "/api/readings/ingest",
        headers=headers_a,
        json={"sensor_id": "STG1", "field_id": field_a, "soil_moisture": 14.5},
    )
    assert ingest_2.status_code == 201
    assert len(tg_sent) == tg_count_after_first

    # 7. Rate limit (429) & invalid token sanitization never leak bot token, Email still works
    def fake_tg_rate_limit(url, **kwargs):
        if "api.telegram.org" in url:
            return DummyResp(429, {"ok": False, "parameters": {"retry_after": 12}}, text=f"error for {secret_token}")
        return DummyResp(202, {"success": True})

    monkeypatch.setattr("app.services.telegram_service.requests.post", fake_tg_rate_limit)
    res_rl = alerts_client.post(
        f"/api/alerts/test-delivery/{field_a}",
        headers=headers_a,
        json={"enable_web_push": False, "enable_sms": False, "enable_telegram": True, "enable_email": True, "supervisor_email": "lead@ekisaan.org"},
    )
    assert res_rl.status_code == 200
    delivs_rl = {d["channel"]: d for d in res_rl.json()["deliveries"]}
    assert delivs_rl["TELEGRAM"]["status"] == "FAILED"
    assert "429" in delivs_rl["TELEGRAM"]["detail"]
    assert secret_token not in delivs_rl["TELEGRAM"]["detail"]
    assert delivs_rl["EMAIL"]["status"] == "SENT"

    # Field-filtered delivery logs
    logs_a = alerts_client.get(f"/api/alerts/deliveries?field_id={field_a}", headers=headers_a).json()["deliveries"]
    assert all(d["field_id"] == field_a for d in logs_a)
    logs_b = alerts_client.get(f"/api/alerts/deliveries?field_id={field_a}", headers=headers_b).json()["deliveries"]
    assert len(logs_b) == 0

    # Disconnect Telegram
    disc = alerts_client.post("/api/alerts/telegram/disconnect", headers=headers_a).json()
    assert disc["disconnected"] is True
    assert alerts_client.get("/api/alerts/telegram/status", headers=headers_a).json()["connected"] is False

    # Crop Health Report endpoint remains functional
    rep = alerts_client.get(f"/api/fields/{field_a}/report", headers=headers_a)
    assert rep.status_code == 200
    rj = rep.json()
    assert rj["field"]["id"] == field_a
    assert "health_score" in rj
    assert "telemetry_summary" in rj
    assert "ml_schedule" in rj


def test_sarvam_translation_cache_placeholders_and_alerts(alerts_client: TestClient, monkeypatch, tmp_path):
    from app.services import translation_service as ts_mod
    from app.services.translation_service import TranslationService

    # Use isolated temp cache file for test
    temp_cache = tmp_path / "translation_cache.json"
    monkeypatch.setattr(ts_mod, "_CACHE_FILE", temp_cache)
    monkeypatch.setattr(ts_mod, "_disk_loaded", True)
    ts_mod._translation_cache.clear()

    monkeypatch.setenv("SARVAM_API_KEY", "sarvam_test_key")

    api_calls = []

    class DummyResp:
        def __init__(self, code, data):
            self.status_code = code
            self._data = data
            self.text = "ok"
            self.headers = {}

        def json(self):
            return self._data

    def fake_translate_post(url, **kwargs):
        payload = kwargs.get("json", {})
        api_calls.append(payload)
        target = payload.get("target_language_code")
        inp = payload.get("input", "")
        if "rate_limit_trigger" in inp and len([c for c in api_calls if "rate_limit_trigger" in c.get("input", "")]) == 1:
            return DummyResp(429, {"error": {"code": "rate_limit_exceeded_error"}})
        if target == "hi-IN":
            # Simulate Sarvam stripping one bracket from [[0]] -> [0]
            return DummyResp(200, {"translated_text": inp.replace("[[0]]", "[0]") + " हिंदी"})
        if target == "kn-IN":
            return DummyResp(200, {"translated_text": inp + " ಕನ್ನಡ"})
        return DummyResp(200, {"translated_text": inp})

    monkeypatch.setattr("app.services.translation_service.requests.post", fake_translate_post)

    # 1. Protected brand & placeholder preservation + caching
    res1 = TranslationService.translate_text("Grow Smarter with E-Kisaan for {field}", "hi", "en")
    assert "E-Kisaan" in res1
    assert "{field}" in res1
    assert "हिंदी" in res1
    calls_after_first = len(api_calls)
    assert calls_after_first == 1

    # Second call hits cache -> 0 new API calls
    res2 = TranslationService.translate_text("Grow Smarter with E-Kisaan for {field}", "hi", "en")
    assert res2 == res1
    assert len(api_calls) == calls_after_first
    assert temp_cache.exists()

    # 2. Batch deduplication + 429 retry recovery
    batch = TranslationService.translate_batch(
        ["rate_limit_trigger test", "rate_limit_trigger test", "Unique field alert"],
        target_lang="kn",
        source_lang="en",
    )
    assert "ಕನ್ನಡ" in batch["rate_limit_trigger test"]
    assert "ಕನ್ನಡ" in batch["Unique field alert"]

    # 3. API failure graceful fallback
    monkeypatch.setattr(
        "app.services.translation_service.requests.post",
        lambda *a, **kw: DummyResp(500, {}),
    )
    fb = TranslationService.translate_text("Irrigate soon", "kn", "en", fallback_text="ನೀರಾವರಿ ಮಾಡಿ")
    assert fb == "ನೀರಾವರಿ ಮಾಡಿ"
