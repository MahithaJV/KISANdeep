# SmartAgri AI Platform

An AI-powered Smart Agriculture SaaS application built with **React + Vite** and **FastAPI**, focused on a **multilingual Groq-powered agriculture chatbot**, **live Open-Meteo weather intelligence**, **real AGMARKNET mandi price forecasting**, **regional crop exploration**, and **verified government schemes & crop insurance**.

## Key Features

- **AI Agriculture Chatbot (`/chat`)** — Uses **Groq's OpenAI-compatible API** (`openai/gpt-oss-120b`) supporting **English + 10 Indian languages** (`hi`, `te`, `ta`, `kn`, `ml`, `mr`, `bn`, `gu`, `pa`, `or`). Grounds responses with live Open-Meteo weather and AGMARKNET mandi context, supports follow-up turns, persistent local chat history, suggested prompts, markdown rendering, and honest error handling. **Does not block startup if `GROQ_API_KEY` is unset and never returns hardcoded or fake answers.**
- **Farm Overview Dashboard (`/dashboard`)** — Live KPIs (temperature, humidity, wind, latest mandi rate), 7-day weather preview, dynamic agronomic & market alerts, and quick actions.
- **Weather Intelligence (`/weather`)** — Dedicated live Open-Meteo city/state weather dashboard with 7-day temperature & rainfall chart and weather-driven advisories.
- **Regional Crop Explorer (`/crops`)** — Ranks supported crops by real historical AGMARKNET state-level trading records (2024–2026) with latest ₹/kg & ₹/quintal rates.
- **Mandi Price Forecasting (`/predict`)** — **RandomForest residual/delta regressor** trained on **2,054,214 cleaned official AGMARKNET transactions** (`2024-01-01` to `2026-04-20`), 88,372 daily state-crop rows, 27 states + All-India, 7 crops (`Wheat`, `Rice`, `Corn`, `Cotton`, `Potato`, `Tomato`, `Onion`).
  - **1-day-ahead 2026 chronological holdout:** MAE **₹2.04/kg**, RMSE **₹3.31/kg**, MAPE **11.18%**, R² **0.9654** (vs naive persistence MAE ₹2.27/kg).
- **Government Schemes & Crop Insurance (`/schemes`)** — Verified Central Government programs (`PM-KISAN`, `PMFBY` crop insurance, `Soil Health Card`, `KCC`, `e-NAM`, `PM-KUSUM`) with category filters and official `.gov.in` links.
- **Farm Profile & Settings (`/settings`)** — Local preferences (location, active crop, preferred chatbot language, context sharing) plus live backend service status.

> **Scope note:** Standalone crop image disease detection was removed in v3.0. Reusable image validation and abstract `VisionModelProvider` / `StorageBackend` interfaces are preserved in `backend/services/media_service.py` for future vision-capable multimodal chatbot uploads (no non-functional upload button is shown today).

## Architecture

```text
backend/
  main.py                     # FastAPI app, lifespan, CORS, Pydantic schemas, routes
  config.py                   # Environment-driven config + local .env loader
  .env.example                # Optional environment variables template
  Dockerfile                  # Lightweight Python 3.11 container (no PyTorch)
  services/
    chat_service.py           # Groq chat completions + farm context grounding
    weather_service.py        # Open-Meteo geocoding, 7-day forecast, alerts
    price_service.py          # AGMARKNET RandomForest model & crop explorer
    schemes_service.py        # Verified govt schemes & PMFBY crop insurance
    media_service.py          # Future-ready image validator & VisionModelProvider ABC
  models/                     # Trained price_model.pkl, encoders, metrics, history
  data/                       # Cleaned AGMARKNET crop_prices.csv & summary JSON

frontend/
  vercel.json                 # SPA rewrite for React Router routes
  src/
    api.js                    # Axios API client
    utils/preferences.js      # Local farm profile & chat history helpers
    components/
      AppLayout.jsx           # Responsive sidebar + top header shell
      MarkdownMessage.jsx     # Safe structured markdown renderer for AI replies
    pages/
      Onboarding.jsx          # Modern landing page + farm setup
      Dashboard.jsx           # Farm overview dashboard
      Chatbot.jsx             # Multilingual Groq chatbot workspace
      Weather.jsx             # Live weather & 7-day Recharts forecast
      CropExplorer.jsx        # Regional crop activity explorer
      PricePrediction.jsx     # Mandi price forecast & actuals chart
      GovtSchemes.jsx         # Schemes & PMFBY crop insurance hub
      Settings.jsx            # Farm profile, language prefs & API health panel
```

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service status, model load state, chatbot configuration flag |
| `GET` | `/api/model_info` | Price model metrics, Groq chatbot metadata, weather source |
| `GET` | `/api/weather?location=&crop=` | Live Open-Meteo current weather, 7-day forecast & advisories |
| `GET` | `/api/suggest_crops?location=` | Regional crops ranked by AGMARKNET trading records |
| `GET` | `/api/dashboard_summary?location=&crop=` | Combined weather, mandi price summary, and alerts |
| `POST` | `/api/predict_price` | Recursive multi-day mandi price forecast with uncertainty bands |
| `GET` | `/api/chat/languages` | Supported chatbot languages & Groq config status |
| `POST` | `/api/chat` | Live multilingual Groq chat completion with optional farm context |
| `GET` | `/api/schemes` | Verified Central Government agricultural schemes & insurance |

## Environment Variables (`backend/.env`)

Copy `backend/.env.example` to `backend/.env`:

```env
GROQ_API_KEY=
GROQ_API_URL=https://api.groq.com/openai/v1/chat/completions
GROQ_MODEL=openai/gpt-oss-120b
GROQ_TIMEOUT_SECONDS=30
GROQ_MAX_TOKENS=700
GROQ_TEMPERATURE=0.4
ALLOWED_ORIGINS=*
WEATHER_TIMEOUT_SECONDS=6
WEATHER_CACHE_SECONDS=900
```

Frontend optional env var (`frontend/.env`):
```env
VITE_API_URL=http://localhost:8000/api
```

## Local Setup

### Backend
```bash
cd backend
python -m venv venv
# Windows:
venv\Scripts\activate
# Mac/Linux:
source venv/bin/activate

pip install -r requirements.txt
copy .env.example .env   # optionally set GROQ_API_KEY for live chatbot replies
uvicorn main:app --reload
```
- API Docs: `http://127.0.0.1:8000/docs`

### Frontend
```bash
cd frontend
npm install
npm run dev
```
- App: `http://localhost:5173`

## Deployment

1. **Backend (Render Free / Hugging Face Spaces / Railway):**
   - Root directory: `backend` (or deploy `backend/Dockerfile`, port `7860`).
   - Start command (Render): `uvicorn main:app --host 0.0.0.0 --port $PORT`
   - Optional env vars: `GROQ_API_KEY` (for live chatbot), `ALLOWED_ORIGINS=https://<your-app>.vercel.app`.
2. **Frontend (Vercel Free):**
   - Root directory: `frontend` (`vercel.json` handles SPA routing).
   - Build command: `npm run build`, output directory: `dist`.
   - Set `VITE_API_URL=https://<your-backend-url>/api`.
