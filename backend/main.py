"""
SmartAgri AI Platform — FastAPI Backend.

Services:
- Live Open-Meteo Weather & Agronomic Alerts (services/weather_service.py)
- Real AGMARKNET RandomForest Price Forecasting & Crop Explorer (services/price_service.py)
- Groq Multilingual Agriculture Chatbot (services/chat_service.py)
- Verified Government Schemes & Crop Insurance Portals (services/schemes_service.py)
- Future-ready Image Validation & Vision Provider Interfaces (services/media_service.py)
"""

from contextlib import asynccontextmanager
import logging
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from config import ALLOWED_ORIGINS, GROQ_MODEL, VISION_PROVIDER
from services.chat_service import (
    SUPPORTED_LANGUAGES,
    ChatServiceError,
    generate_chat_reply,
    is_groq_configured,
)
from services.price_service import price_service
from services.schemes_service import get_all_schemes
from services.weather_service import (
    build_agronomic_alerts,
    get_live_weather_for_location,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("smartagri")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting SmartAgri AI API...")
    price_service.load()
    if is_groq_configured():
        logger.info("Groq chatbot configured (model=%s).", GROQ_MODEL)
    else:
        logger.info(
            "GROQ_API_KEY is not set. Startup proceeds normally; /api/chat will return HTTP 503 until configured."
        )
    yield
    logger.info("Shutting down SmartAgri AI API.")


app = FastAPI(
    title="SmartAgri AI API",
    version="3.0.0",
    description=(
        "AI-powered Smart Agriculture API featuring a multilingual Groq-powered agriculture chatbot, "
        "live Open-Meteo weather intelligence, real AGMARKNET RandomForest mandi price "
        "forecasting, regional crop activity explorer, and verified government schemes."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials="*" not in ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Request Schemas
# ---------------------------------------------------------------------------

class PredictionRequest(BaseModel):
    crop_name: str = Field(..., min_length=1, max_length=60)
    mandi_location: str = Field(default="Delhi", min_length=1, max_length=100)
    quantity_kg: float = Field(default=500.0, gt=0, le=10_000_000)
    number_of_days: int = Field(default=7, ge=1, le=60)


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=4000)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(..., min_length=1, max_length=30)
    language: str = Field(default="en", min_length=2, max_length=10)
    include_farm_context: bool = Field(default=True)
    location: Optional[str] = Field(default=None, max_length=100)
    crop: Optional[str] = Field(default=None, max_length=60)


# ---------------------------------------------------------------------------
# Health & Platform Metadata
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "version": "3.0.0",
        "price_model_loaded": price_service.is_loaded,
        "price_model_source": price_service.load_source,
        "price_model_error": price_service.load_error,
        "chatbot_configured": is_groq_configured(),
        "chatbot_provider": "Groq",
        "chatbot_model": GROQ_MODEL,
        "vision_uploads_enabled": False,
        "vision_provider_configured": bool(VISION_PROVIDER),
        "supported_crops": price_service.supported_crops,
        "supported_states_count": len(price_service.supported_states),
    }


@app.get("/api/model_info")
def get_model_info():
    return {
        "price_model": {
            **price_service.metrics,
            "loaded": price_service.is_loaded,
            "load_source": price_service.load_source,
            "load_error": price_service.load_error,
        },
        "chatbot": {
            "provider": "Groq",
            "model": GROQ_MODEL,
            "configured": is_groq_configured(),
            "languages": SUPPORTED_LANGUAGES,
            "multimodal_vision_enabled": False,
            "note": (
                "Future chatbot image uploads are architected in backend/services/media_service.py "
                "using a pluggable VisionModelProvider interface."
            ),
        },
        "weather_source": "Open-Meteo Geocoding & Forecast API (live)",
    }


# ---------------------------------------------------------------------------
# Weather Intelligence
# ---------------------------------------------------------------------------

@app.get("/api/weather")
def get_weather(
    location: str = Query(default="Delhi", min_length=1, max_length=100),
    crop: Optional[str] = Query(default=None, max_length=60),
):
    known = price_service.state_encoder.classes_ if price_service.state_encoder is not None else None
    geo, weather = get_live_weather_for_location(location, known_states=known)
    active_crop = crop or (price_service.supported_crops[0] if price_service.supported_crops else "Crop")
    alerts = build_agronomic_alerts(active_crop, weather, forecast_summary=None)

    return {
        "location": {
            "query": location,
            "resolved": geo["display_name"],
            "state": geo.get("state") or "All India",
            "latitude": geo.get("latitude"),
            "longitude": geo.get("longitude"),
        },
        "crop": active_crop,
        "weather": weather,
        "alerts": alerts,
    }


# ---------------------------------------------------------------------------
# Regional Crop Explorer & Mandi Price Forecasting
# ---------------------------------------------------------------------------

@app.get("/api/suggest_crops")
def suggest_crops(location: str = Query(default="Delhi", min_length=1, max_length=100)):
    return price_service.suggest_crops(location)


@app.post("/api/predict_price")
def predict_price(request: PredictionRequest):
    return price_service.predict_price(
        crop_name=request.crop_name.strip(),
        mandi_location=request.mandi_location.strip(),
        quantity_kg=request.quantity_kg,
        number_of_days=request.number_of_days,
    )


# ---------------------------------------------------------------------------
# Dashboard Summary
# ---------------------------------------------------------------------------

@app.get("/api/dashboard_summary")
def get_dashboard_summary(
    location: str = Query(default="Delhi", min_length=1, max_length=100),
    crop: str = Query(default="Wheat", min_length=1, max_length=60),
):
    known = price_service.state_encoder.classes_ if price_service.state_encoder is not None else None
    geo, weather = get_live_weather_for_location(location, known_states=known)

    supported = price_service.supported_crops
    crop_name = crop if crop in supported else (supported[0] if supported else crop)

    forecast_summary = None
    if price_service.is_loaded and crop_name in supported:
        try:
            pred = price_service.predict_price(crop_name, location, 500.0, 7)
            forecast_summary = {
                "crop": crop_name,
                "matched_state": pred["matched_state"],
                "is_state_fallback": pred["is_state_fallback"],
                "last_observed_date": pred["last_observed_date"],
                "day_1_price": pred["day_1_price"],
                "day_1_price_quintal": pred["day_1_price_quintal"],
                "target_day": pred["target_day"],
                "target_day_price": pred["target_day_price"],
                "change_percent": pred["change_percent"],
                "trend": pred["trend"],
                "action": pred["action"],
                "last_price_kg": pred["last_observed_price_kg"],
                "last_price_quintal": pred["last_observed_price_quintal"],
            }
        except HTTPException:
            raise
        except Exception:
            logger.exception("Dashboard price summary failed for %s / %s", crop_name, location)

    alerts = build_agronomic_alerts(crop_name, weather, forecast_summary)
    market_text = (
        f"₹{forecast_summary['last_price_kg']}/kg ({forecast_summary['trend']}, "
        f"{forecast_summary['change_percent']:+.1f}% 7d)"
        if forecast_summary
        else f"Market data unavailable for {crop_name}"
    )

    return {
        "location": {
            "query": location,
            "resolved": geo["display_name"],
            "state": geo.get("state") or "All India",
        },
        "crop": crop_name,
        "weather": weather,
        "market_summary": forecast_summary,
        "market": market_text,
        "alerts": alerts,
    }


# ---------------------------------------------------------------------------
# AI Agriculture Chatbot (Groq)
# ---------------------------------------------------------------------------

@app.get("/api/chat/languages")
def get_chat_languages():
    return {
        "configured": is_groq_configured(),
        "provider": "Groq",
        "model": GROQ_MODEL,
        "languages": SUPPORTED_LANGUAGES,
    }


@app.post("/api/chat")
def chat_with_assistant(request: ChatRequest):
    farm_context = None
    if request.include_farm_context and (request.location or request.crop):
        loc = (request.location or "Delhi").strip()
        known = price_service.state_encoder.classes_ if price_service.state_encoder is not None else None
        geo, weather = get_live_weather_for_location(loc, known_states=known)
        farm_context = {
            "resolved_location": geo["display_name"],
            "crop": request.crop.strip() if request.crop else None,
            "weather": weather,
        }
        if request.crop and price_service.is_loaded and request.crop.strip() in price_service.supported_crops:
            try:
                pred = price_service.predict_price(request.crop.strip(), loc, 500.0, 7)
                farm_context["market"] = {
                    "matched_state": pred["matched_state"],
                    "last_observed_date": pred["last_observed_date"],
                    "last_price_kg": pred["last_observed_price_kg"],
                    "last_price_quintal": pred["last_observed_price_quintal"],
                    "trend": pred["trend"],
                    "change_percent": pred["change_percent"],
                }
            except Exception:
                logger.warning("Could not attach market context to chat request.", exc_info=True)

    try:
        return generate_chat_reply(
            messages=[m.model_dump() for m in request.messages],
            language=request.language,
            farm_context=farm_context,
        )
    except ChatServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


# ---------------------------------------------------------------------------
# Government Schemes & Crop Insurance
# ---------------------------------------------------------------------------

@app.get("/api/schemes")
def get_schemes():
    return get_all_schemes()
