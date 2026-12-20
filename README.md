# 🌱 E-Kisaan: AI-Powered Smart Irrigation System
> **Predictive Water Management and Crop Optimization for Smallholder & Rural Farmers**

---

## 📌 Project Overview

**E-Kisaan** is a full-stack smart irrigation and agricultural decision-support platform designed for Indian farmers. It combines real-time IoT soil moisture telemetry, hyperlocal OpenWeatherMap forecasting, ML-based irrigation scheduling, Sarvam AI regional-language voice/chat guidance, and multi-channel alerting inside a mobile-first Next.js 15 Progressive Web App (PWA).

### Core Capabilities & Functionalities
* **Authentication & Farmer Isolation**: Phone + 4-digit OTP authentication (`POST /api/auth/send-otp`, `/login`, `/register`), JWT session tokens, strict ownership/IDOR checks across all farms, fields, sensors, alerts, and reports, and backend-synced preferred language (`PATCH /api/auth/language`).
* **Compact Farmer Dashboard (`/dashboard`)**: Field selector, daily farm briefing audio playback, 3 summary cards (Soil Moisture, Next Irrigation, Active Alerts), OpenWeatherMap forecast cards + Chart.js mixed rainfall/temperature chart, Today's Smart Advice, and compact Farm Alerts.
* **Farm, Field & Sensor Management (`/farms`, `/fields`, `/sensors`)**: Register multiple farms and fields (GPS coordinates, crop type, soil type, growth stage), register IoT sensor nodes, ingest telemetry via REST (`POST /api/readings/ingest`) or Eclipse Mosquitto MQTT, and validate physical sensor bounds + stale/jump detection.
* **ML Irrigation Engine & Schedule Optimizer (`/irrigation`)**: Feature engineering with historical water usage, Random Forest, XGBoost, and sequence-based LSTM models tracked with MLflow; converts predictions into time-slotted, multi-field staggered irrigation plans and logs actual pump start/end/volume executions.
* **Sarvam AI Advisor, Floating Assistant & Multilingual Translation (`/advisor`, Global Sparkles Button)**:
  * RAG-grounded agricultural chat (`sarvam-105b-conversations` + `agri_knowledge.json`) available on `/advisor` and via the compact `FloatingSarvamAssistant` on every authenticated page.
  * **Voice Output (TTS)** powered by `SARVAM_API_KEY` (`bulbul:v3`) with browser `SpeechSynthesis` fallback (`POST /api/sarvam/tts`).
  * Dynamic UI & alert translation across **English (`en`)**, **Hindi (`hi`)**, and **Kannada (`kn`)** (`POST /api/sarvam/translate`).
* **Rule-Based + ML Alert Engine & Multi-Channel Delivery (`/alerts`)**:
  * Generates deduplicated alerts for **Drought risk**, **Low moisture risk**, **Waterlogging risk**, **Crop water stress predicted (ML)**, **Rainfall risk**, **Heat stress risk**, **Sensor problem (jump/stale)**, **Low sensor battery**, and **Turn OFF Pump**.
  * Configurable per-field thresholds and independent multi-channel delivery via **Web Push (VAPID)**, **Telegram Bot API** (single-use deep-link verification + long polling in EN/HI/KN), **Twilio SMS**, and **Email (Gmail SMTP / SendGrid)**, plus field-filtered delivery logs.
* **Farm History, Charts & Crop Health Report (`/history`)**: Real backend soil moisture, temperature, and water-usage charts (Recharts), weekly irrigation history, downloadable ML CSV export, and a **Printable Complete Crop Health Report** (`GET /api/fields/{field_id}/report`).
* **Mobile-First PWA & Infrastructure**: Installable Next.js 15 PWA (`app/manifest.js`, `public/sw.js`, mobile bottom navigation bar), Docker Compose stack (`TimescaleDB`, `Mosquitto`, `FastAPI`, `Next.js`), and GitHub Actions CI/CD (`.github/workflows/ci-cd.yml`).

---

## 🏗️ Architecture & Tech Stack

- **Frontend (`E-Kisaan/`)**: Next.js 15, React 19, Tailwind CSS v4, `react-i18next`, Chart.js (`react-chartjs-2`), Recharts, Lucide React, Web Push Service Worker (`public/sw.js`).
- **Backend (`E-Kisaan/backend/`)**: FastAPI, Uvicorn, SQLAlchemy 2.0, Alembic, Scikit-learn, XGBoost, PyTorch (LSTM), MLflow, `paho-mqtt`, `pywebpush`.
- **Infrastructure (`E-Kisaan/docker-compose.yml`)**: TimescaleDB (`timescale/timescaledb:latest-pg16`), Eclipse Mosquitto (`eclipse-mosquitto:2.0`), FastAPI backend, Next.js frontend, and GitHub Actions CI/CD (`.github/workflows/ci-cd.yml`).

---

## ⚙️ Environment Configuration

### Frontend (`E-Kisaan/.env.local`)
```dotenv
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000/api
NEXT_PUBLIC_BACKEND_URL=http://127.0.0.1:8000
```

### Backend (`E-Kisaan/backend/.env`)
Copy `backend/.env.example` to `backend/.env` and fill in your own keys (never commit `.env` or real secrets):
```dotenv
DATABASE_URL=sqlite:///./ekisaan.db
OPENWEATHER_API_KEY=
SARVAM_API_KEY=
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000

# Web Push (VAPID)
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_CONTACT_EMAIL=mailto:support@ekisaan.local

# Telegram Bot API
TELEGRAM_BOT_TOKEN=
TELEGRAM_BOT_USERNAME=

# Twilio SMS
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=

# Email (SMTP / SendGrid)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM_EMAIL=
SMTP_USE_TLS=true
SENDGRID_API_KEY=
SENDGRID_FROM_EMAIL=
```

---

## 🐳 Running with Docker Compose (Recommended)

Launch **TimescaleDB**, **Mosquitto MQTT**, **FastAPI Backend**, and **Next.js Frontend** together:

```powershell
docker compose up -d --build
```

- **Frontend PWA**: `http://localhost:3000`
- **Backend API & Swagger Docs**: `http://localhost:8000/docs`
- **TimescaleDB**: `localhost:5432` (local dev credentials defined in `docker-compose.yml`)
- **Mosquitto MQTT**: `mqtt://localhost:1883`

---

## 🚀 Running Locally (Without Docker)

### 1. Backend (FastAPI)
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
Runs at `http://127.0.0.1:8000` (Swagger UI: `http://127.0.0.1:8000/docs`).

### 2. Frontend (Next.js)
```powershell
npm run dev
```
Runs at `http://127.0.0.1:3100`.

---

## 📱 Connecting Telegram Alerts

1. Create a bot with `@BotFather` (`/newbot`) and set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_BOT_USERNAME` in `backend/.env`.
2. Restart the backend (`uvicorn` or `docker compose up --build`).
3. Open **Alerts & Precautions → Thresholds & Channels** in the app, click **Connect Telegram**, press **Start** in Telegram, then click **Refresh Status**.
4. Enable **Telegram Alerts** for a field, click **Save Field Settings**, and test with **Test Multi-Channel Delivery**.

---

## 🧪 Running Tests & Production Build

### Backend Test Suite (`pytest`)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -q
```

### Frontend Lint & Production Build
```powershell
npm run lint
npm run build
```

---

## ☁️ Cloud Deployment Architecture (Planned / Target)

- **Database (Neon):** Standard PostgreSQL (`?sslmode=require`). Use `backend/scripts/migrate_sqlite_to_postgres.py` to migrate local SQLite data.
- **Backend (Render):** Containerized FastAPI via `render.yaml` and `backend/Dockerfile` (dynamic `$PORT`, health check `/api/health`).
- **Frontend (Vercel):** Next.js 15 app with `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_BACKEND_URL` pointing to the Render service URL.
- **CI/CD (`.github/workflows/ci-cd.yml`):** Automated `pytest`, `npm run lint`, `npm run build`, and Docker image build verification on push/PR.

---

## 📡 Key REST API Endpoints

| Method | Endpoint | Description |
|:---|:---|:---|
| `GET` | `/api/health` | Service health check |
| `POST` | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | Password-based JWT authentication |
| `GET` | `/api/auth/me` | Current authenticated farmer session |
| `PATCH` | `/api/auth/language` | Persist farmer preferred language (`en`/`hi`/`kn`) |
| `GET` / `POST` | `/api/farms`, `/api/fields`, `/api/sensors` | Farm, field, crop & sensor management |
| `POST` | `/api/readings/ingest` | Ingest & validate sensor telemetry |
| `GET` | `/api/weather/forecast` | OpenWeatherMap 5-day/current forecast |
| `GET` / `POST` | `/api/ml/*`, `/api/irrigation/*` | ML predictions, schedule optimizer & pump logs |
| `GET` | `/api/fields/{field_id}/report` | Complete Crop Health Report JSON |
| `GET` / `POST` / `PUT` | `/api/alerts/*`, `/api/alerts/telegram/*` | Alerts, thresholds, Web Push, Telegram, SMS & Email |
| `POST` | `/api/sarvam/advisory`, `/api/sarvam/translate`, `/api/sarvam/tts` | Sarvam AI advisory, translation & TTS |
