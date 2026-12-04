# 🌱 E-Kisaan: AI-Powered Smart Irrigation System
> **Predictive Water Management and Crop Optimization for Smallholder & Rural Farmers**

---

## 📌 Project Overview

**E-Kisaan** is an end-to-end intelligent agricultural decision-support and smart irrigation platform tailored specifically for Indian farmers. It bridges low-literacy usability with high-tech precision agriculture:
* **Farmer-First UX**: High-contrast, visual-first status icons (⚡ PUMP ON / 🚫 PUMP OFF), low-cognitive-load cards, and **trilingual voice guidance** (English, Hindi हिंदी, and Kannada ಕನ್ನಡ).
* **Automated Agro-Hydrological Ingestion**: Ingests multi-node soil sensor readings (moisture %, soil temperature, humidity), performs rigorous physics-based range checks, and normalizes telemetry.
* **Hyperlocal Weather Intelligence**: Real-time integration with OpenWeatherMap API featuring intelligent 30-minute caching to eliminate redundant API calls.
* **ML-Ready Preprocessing Pipeline**: Internal server-side ETL pipeline combining sensor telemetry, crop growth phases, and forecast rain probability to yield supervised training features and target irrigation decisions.

---

## 🏗️ Architecture & Technology Stack

```
                          ┌──────────────────────────────────────┐
                          │     Next.js 15 Frontend (Port 3000)  │
                          │   React 19 • TailwindCSS • Recharts  │
                          │   Trilingual Audio (EN / HI / KN)    │
                          └──────────────────┬───────────────────┘
                                             │ HTTP REST / JSON
                                             ▼
                          ┌──────────────────────────────────────┐
                          │     FastAPI Backend (Port 8000)      │
                          │   Uvicorn • Pydantic • SQLAlchemy    │
                          └──────┬───────────┬────────────┬──────┘
                                 │           │            │
            ┌────────────────────┘           │            └───────────────────┐
            ▼                                ▼                                ▼
┌───────────────────────┐        ┌──────────────────────┐        ┌─────────────────────────┐
│ Database (SQLAlchemy) │        │ Weather Integration  │        │ ML Preprocessing Engine │
│ SQLite / PostgreSQL   │        │ OpenWeatherMap API   │        │ Feature Engineering &   │
│ Farms, Fields, Sensors│        │ 30-Min In-Memory TTL │        │ Target Labeling Pipeline│
└───────────────────────┘        └──────────────────────┘        └─────────────────────────┘
```

### Frontend (`/E-Kisaan`)
- **Framework**: Next.js 15.2 (App Router) & React 19
- **Styling**: Tailwind CSS v4 & Lucide React icons
- **Data Visualization**: Recharts (Moisture trends, water conservation curves)
- **Voice Guidance**: Web Speech API SpeechSynthesis (`services/voiceService.js`)
- **State Management**: React Context (`context/AppContext.jsx`) with localStorage hydration and graceful offline fallbacks

### Backend (`/E-Kisaan/backend`)
- **Framework**: FastAPI (Python 3.10+) with Uvicorn ASGI server
- **Database ORM**: SQLAlchemy 2.0 with SQLite / PostgreSQL compatibility
- **Validation**: Pydantic schemas and strict agro-climatic boundaries
- **Weather Engine**: OpenWeatherMap REST integration with latitude/longitude geotargeting and TTL caching
- **Machine Learning**: `MLDatasetService` generating structured features (`moisture_deficit`, `rain_probability`, `growth_stage`, `soil_type`) and target labels (`irrigation_required`, `urgency_level`)

---

## 📂 Directory Structure

```
E-Kisaan/
├── app/                             # Next.js App Router Pages
│   ├── page.js                      # Root Entry / Login Portal
│   ├── login/                       # Dedicated Phone + OTP Login
│   ├── dashboard/                   # Primary Farmer Dashboard
│   ├── farms/                       # Farm Registration & Management
│   ├── fields/                      # Field Registration & Crop Stage Mapping
│   ├── sensors/                     # Sensor Node Registration & Data Input Form
│   └── history/                     # Historical Telemetry & Water Conservation Trends
├── components/                      # Modular UI Components
│   ├── AuthPortal.jsx               # Trilingual OTP Authentication Portal
│   ├── IrrigationCard.jsx           # High-visibility Pump Status Card
│   ├── WeatherCard.jsx              # Hyperlocal Weather Forecast Card
│   ├── SensorCard.jsx               # 3-Zone Soil Moisture Dial & Gauge
│   ├── FieldCard.jsx                # Field Profile & Crop Growth Indicator
│   └── Header.jsx & Sidebar.jsx     # Navigation, Language Selector, Voice Helper
├── context/
│   └── AppContext.jsx               # Global state, backend synchronization & offline cache
├── services/
│   ├── api.js                       # Frontend HTTP client connecting to FastAPI backend
│   └── voiceService.js              # Native multi-language speech synthesizer
├── backend/
│   ├── app/
│   │   ├── api/                     # FastAPI Route Controllers
│   │   │   ├── auth.py              # Phone/OTP endpoints
│   │   │   ├── farms.py             # Farm CRUD endpoints
│   │   │   ├── fields.py            # Field registration & growth stage endpoints
│   │   │   ├── sensors.py           # Sensor hardware registration
│   │   │   ├── readings.py          # Real-time sensor data ingestion
│   │   │   ├── weather.py           # Weather API proxy & caching
│   │   │   ├── dashboard.py         # Aggregated field summary endpoint
│   │   │   └── ml.py                # ML feature schema & dataset export endpoints
│   │   ├── models/
│   │   │   └── models.py            # SQLAlchemy database entities
│   │   ├── schemas/
│   │   │   └── schemas.py           # Pydantic request/response schemas
│   │   ├── services/
│   │   │   ├── validation_service.py # Physical sensor range & sanity validator
│   │   │   ├── weather_service.py    # OpenWeatherMap client with memory cache
│   │   │   └── ml_dataset_service.py # Feature extraction & labeling pipeline
│   │   ├── database.py              # Engine and SessionLocal configuration
│   │   └── main.py                  # App entry point, CORS middleware, auto-seeder
│   ├── .env                         # Backend environment variables
│   ├── run.py                       # One-click Python backend starter script
│   └── ekisaan.db                   # SQLite database instance
├── .env.local                       # Frontend backend API URL configuration
└── package.json                     # Node.js dependencies & scripts
```

---

## ⚙️ Environment Configuration

### Frontend Configuration (`E-Kisaan/.env.local`)
```dotenv
NEXT_PUBLIC_API_URL=http://localhost:8000/api
NEXT_PUBLIC_BACKEND_URL=http://localhost:8000
```

### Backend Configuration (`E-Kisaan/backend/.env`)
```dotenv
DATABASE_URL=sqlite:///./ekisaan.db
OPENWEATHER_API_KEY=your_openweather_api_key
HOST=0.0.0.0
PORT=8000
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

---

## 🚀 Getting Started

### 1. Start the Backend (FastAPI)
Open a terminal in the backend directory:
```powershell
cd C:\Users\anany\OneDrive\Desktop\Infosys\E-Kisaan\backend

# Activate virtual environment
.\venv\Scripts\Activate.ps1

# Run the server
python run.py
```
> Server runs at `http://127.0.0.1:8000` (Interactive API docs at `http://127.0.0.1:8000/docs`).

### 2. Start the Frontend (Next.js)
Open a second terminal in the project root:
```powershell
cd C:\Users\anany\OneDrive\Desktop\Infosys\E-Kisaan

# Start dev server
npm run dev
```
> Application opens at `http://localhost:3000`.

---

## 🧪 Functional Capabilities & Completed Tasks

### Task 1: Authentication & Multilingual Farmer Dashboard
* **Authentication**: Mobile phone verification with 4-digit OTP.
* **Three Languages**: Toggle instantly between **English**, **Kannada (ಕನ್ನಡ)**, and **Hindi (हिंदी)**.
* **Text-to-Speech Voice Guidance**: Tap 🔊 Voice Help to hear recommendations spoken aloud in the selected language.
* **Low-Literacy Visual Dashboard**: Clear icons, color-coded soil moisture status (🔴 Wilting / 🟢 Optimal / 🔵 Waterlogged), and unambiguous pump recommendations (⚡ PUMP ON / 🚫 PUMP OFF).

### Task 2: Farm & Field Registration + Sensor Data Ingestion
* **Field Registration**: Registers GPS coordinates, acreage, soil classification (e.g. *Black Cotton Soil*, *Red Sandy Loam*), crop type, sowing date, and physiological growth stage (*Flowering*, *Pod Formation*, *Vegetative*).
* **Sensor Telemetry Ingestion**: Manual & REST API ingestion (`POST /api/readings/ingest`) capturing soil moisture %, soil temperature, battery level, and transmission signal.
* **Data Validation & Normalization**: Out-of-bounds telemetry (e.g., moisture > 100% or < 0%, extreme temperatures) is immediately trapped with descriptive validation errors.

### Task 3: Hyperlocal Weather & Historical Telemetry Storage
* **OpenWeatherMap Integration**: Live ambient temperature, humidity, wind speed, and rain probability for Dharwad, Karnataka (`15.4589° N, 75.0078° E`) with a 30-minute in-memory cache.
* **Historical Database Storage**: Relational tables in SQLite/PostgreSQL storing all historical sensor readings, daily averages, and irrigation actions.
* **Analytics Page (`/history`)**: Visual Recharts display for 7-day moisture trends, water volume conserved, and temperature curves.

### Task 4: Machine Learning Irrigation Prediction Dataset
* **Internal Server-Side Pipeline**: Automatically aggregates raw sensor logs, field metadata, and weather forecasts into a structured feature matrix:
  - **Features**: `soil_moisture`, `crop_type`, `growth_stage`, `soil_type`, `temperature`, `humidity`, `rain_probability`, `moisture_deficit`, `hour_of_day`.
  - **Labels**: `irrigation_required` (`0` or `1`) and `urgency_level` (`0 = None`, `1 = Low`, `2 = Moderate`, `3 = Critical`).
* **API Endpoints**:
  - `GET /api/ml/schema` $\rightarrow$ JSON dataset schema and feature descriptions.
  - `GET /api/ml/dataset` $\rightarrow$ Preprocessed training dataset records.
  - `GET /api/ml/dataset/export` $\rightarrow$ Server-side CSV generation for model training.

---

## 📡 REST API Reference

| Method | Endpoint | Description |
|:---|:---|:---|
| `GET` | `/api/health` | Service health status check |
| `POST` | `/api/auth/login` | Farmer phone verification |
| `POST` | `/api/auth/register` | Farmer profile registration |
| `GET` | `/api/dashboard/summary` | Aggregated dashboard telemetry, fields, sensors & weather |
| `GET` / `POST` | `/api/farms` | Farm listing and registration |
| `GET` / `POST` | `/api/fields` | Field registration and crop growth stage mapping |
| `GET` / `POST` | `/api/sensors` | Sensor hardware node registration |
| `POST` | `/api/readings/ingest` | Ingest and validate real-time sensor telemetry |
| `GET` | `/api/weather/current` | Real-time OpenWeatherMap data with caching |
| `GET` | `/api/ml/schema` | Machine Learning feature schema |
| `GET` | `/api/ml/dataset` | Preprocessed ML dataset records |
| `GET` | `/api/ml/dataset/export` | Export preprocessed ML records as CSV |
| `GET` | `/api/weather/{field_id}` | Field-specific OpenWeatherMap forecast |
| `POST` | `/api/sensor/refresh` | Refresh latest readings via MQTT consumer helper |
| `POST` | `/api/sarvam/advisory` | Concise RAG-grounded Sarvam-105B agricultural advisory |
| `POST` | `/api/sarvam/translate` | Dynamic English → Hindi / Kannada translation (Mayura v1) |

---

## 🐳 Running the Full Stack (Docker Compose + Mosquitto MQTT)

To launch the Eclipse Mosquitto MQTT broker (port `1883`), FastAPI backend (`8000`), and Next.js PWA (`3000`) together:

```powershell
docker-compose up --build
```

- **MQTT Broker**: `mqtt://localhost:1883` (topic pattern: `ekisaan/<farm_id>/<field_id>/sensor/<sensor_id>`)
- **Database Migrations**:
  ```powershell
  cd backend
  .\venv\Scripts\alembic.exe upgrade head
  ```

---

## 💬 Generating an Advisory

Request a concise, farmer-friendly advisory grounded in sensor readings, weather, XGBoost predictions, and `agri_knowledge.json`:

```bash
curl -X POST "http://localhost:8000/api/sarvam/advisory" \
  -H "Content-Type: application/json" \
  -d '{
    "field_id": "FIELD_01",
    "language": "en",
    "query": "Why are my tomato leaves turning yellow?"
  }'
```

---

## 📚 Adding New Agronomic Facts (RAG Knowledge Base)

1. Open `backend/app/data/agri_knowledge.json`.
2. Append a new JSON card with `id`, `category`, `crop`, `keywords`, `fact_en`, `fact_kn`, and `fact_hi`.
3. Restart the backend (or clear the `KnowledgeService._cached_lookup` LRU cache) so `KnowledgeService.find_relevant_facts` picks up the new guidance automatically.
