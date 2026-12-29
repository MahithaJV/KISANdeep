"""
Groq API multilingual agriculture chatbot service.

Calls Groq's OpenAI-compatible Chat Completions endpoint using environment-driven
credentials (GROQ_API_KEY). Never blocks startup if unconfigured and never returns
hardcoded/fake chatbot responses.
"""

from datetime import datetime, timezone
import logging
from typing import Optional

import requests

from config import (
    GROQ_API_KEY,
    GROQ_API_URL,
    GROQ_MAX_TOKENS,
    GROQ_MODEL,
    GROQ_TEMPERATURE,
    GROQ_TIMEOUT_SECONDS,
)

logger = logging.getLogger(__name__)

SUPPORTED_LANGUAGES = [
    {"code": "en", "name": "English", "native_name": "English"},
    {"code": "hi", "name": "Hindi", "native_name": "हिन्दी"},
    {"code": "te", "name": "Telugu", "native_name": "తెలుగు"},
    {"code": "ta", "name": "Tamil", "native_name": "தமிழ்"},
    {"code": "kn", "name": "Kannada", "native_name": "ಕನ್ನಡ"},
    {"code": "ml", "name": "Malayalam", "native_name": "മലയാളം"},
    {"code": "mr", "name": "Marathi", "native_name": "मराठी"},
    {"code": "bn", "name": "Bengali", "native_name": "বাংলা"},
    {"code": "gu", "name": "Gujarati", "native_name": "ગુજરાતી"},
    {"code": "pa", "name": "Punjabi", "native_name": "ਪੰਜਾਬੀ"},
    {"code": "or", "name": "Odia", "native_name": "ଓଡ଼ିଆ"},
]

LANGUAGE_MAP = {item["code"]: item["name"] for item in SUPPORTED_LANGUAGES}


class ChatServiceError(Exception):
    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def is_groq_configured() -> bool:
    return bool(GROQ_API_KEY)


def build_system_prompt(language_code: str, farm_context: Optional[dict] = None) -> str:
    language_name = LANGUAGE_MAP.get(language_code, "English")

    prompt_parts = [
        "You are SmartAgri AI, a practical, trustworthy agricultural advisor tailored for Indian farmers.",
        "Your expertise covers: crop cultivation practices, irrigation scheduling, balanced fertilizer usage "
        "(NPK and micronutrients), soil health management, integrated pest and disease prevention (without "
        "guessing diagnoses from unseen photos), seasonal crop planning, post-harvest storage, and government "
        "schemes such as PM-KISAN, PMFBY, KCC, Soil Health Card, e-NAM, and PM-KUSUM.",
        "Formatting rules:",
        "- Keep answers clear, structured, actionable, and easy to scan using short headings and bullet points.",
        "- Ask concise clarifying questions when critical details (crop stage, soil type, irrigation source) are missing.",
        "- Never invent live mandi prices, weather measurements, or chemical dosages you are unsure of; "
        "recommend verifying chemical labels or consulting a local Krishi Vigyan Kendra (KVK) for severe outbreaks.",
        "- If asked about uploading a photo, politely explain that image analysis is planned for a future version "
        "and invite the user to describe visible symptoms (leaf color, spots, wilting, insects, crop stage).",
        f"- Respond strictly in {language_name} unless the user explicitly switches language.",
    ]

    if farm_context:
        ctx_lines = []
        if farm_context.get("resolved_location"):
            ctx_lines.append(f"- Farm location: {farm_context['resolved_location']}")
        if farm_context.get("crop"):
            ctx_lines.append(f"- Active crop: {farm_context['crop']}")
        weather = farm_context.get("weather")
        if weather and weather.get("is_live"):
            ctx_lines.append(
                f"- Live weather (Open-Meteo): {weather.get('temperature')}°C, "
                f"{weather.get('condition')}, Humidity {weather.get('humidity')}%, "
                f"Wind {weather.get('wind_kmh')} km/h, Current rain {weather.get('rainfall_mm')} mm"
            )
            forecast_7d = weather.get("forecast_7d") or []
            if forecast_7d:
                total_rain = sum(d.get("rainfall_mm", 0) for d in forecast_7d)
                max_t = max(d.get("temp_max", 0) for d in forecast_7d)
                min_t = min(d.get("temp_min", 0) for d in forecast_7d)
                ctx_lines.append(
                    f"- 7-day forecast summary: {min_t}°C to {max_t}°C, ~{total_rain:.1f} mm expected rain"
                )
        market = farm_context.get("market")
        if market:
            ctx_lines.append(
                f"- Latest AGMARKNET historical price ({market.get('last_observed_date')}, "
                f"{market.get('matched_state')}): ₹{market.get('last_price_kg')}/kg "
                f"(₹{round(market.get('last_price_quintal', 0))}/quintal), "
                f"model 7-day trend: {market.get('trend')} ({market.get('change_percent'):+.1f}%). "
                "Always mention the observed date when referencing this price."
            )

        if ctx_lines:
            prompt_parts.append("\nGrounded farm context (use only when relevant to the user's question):")
            prompt_parts.extend(ctx_lines)

    return "\n".join(prompt_parts)


def generate_chat_reply(
    messages: list,
    language: str = "en",
    farm_context: Optional[dict] = None,
) -> dict:
    """
    Send conversation history to Groq's Chat Completions API and return the live response.
    """
    if not is_groq_configured():
        raise ChatServiceError(
            "Groq chatbot is not configured yet. Set GROQ_API_KEY in backend/.env "
            "(or your deployment environment) and restart the backend server to enable live AI replies.",
            status_code=503,
        )

    lang_code = language if language in LANGUAGE_MAP else "en"
    system_prompt = build_system_prompt(lang_code, farm_context=farm_context)

    trimmed_history = []
    for m in messages[-12:]:
        role = m.get("role")
        content = (m.get("content") or "").strip()
        if role in {"user", "assistant"} and content:
            trimmed_history.append({"role": role, "content": content})

    if not trimmed_history or trimmed_history[-1]["role"] != "user":
        raise ChatServiceError("The latest message must be a non-empty user message.", status_code=400)

    payload = {
        "model": GROQ_MODEL,
        "messages": [{"role": "system", "content": system_prompt}, *trimmed_history],
        "temperature": GROQ_TEMPERATURE,
        "max_tokens": GROQ_MAX_TOKENS,
    }
    headers = {
        "Authorization": f"Bearer {GROQ_API_KEY}",
        "Content-Type": "application/json",
    }

    try:
        response = requests.post(
            GROQ_API_URL,
            headers=headers,
            json=payload,
            timeout=GROQ_TIMEOUT_SECONDS,
        )
    except requests.Timeout as exc:
        logger.error("Groq API request timed out after %ss: %s", GROQ_TIMEOUT_SECONDS, exc)
        raise ChatServiceError(
            "The AI assistant took too long to respond. Please try again in a moment.",
            status_code=504,
        )
    except requests.RequestException as exc:
        logger.error("Groq API network error: %s", exc)
        raise ChatServiceError(
            "Could not reach the Groq API service. Check network connectivity and try again.",
            status_code=502,
        )

    if response.status_code in {401, 403}:
        logger.error("Groq API authentication failed (HTTP %d).", response.status_code)
        raise ChatServiceError(
            "Groq API authentication failed. Please verify GROQ_API_KEY in backend/.env.",
            status_code=502,
        )
    if response.status_code == 429:
        logger.warning("Groq API rate limit reached (HTTP 429).")
        raise ChatServiceError(
            "Groq API rate limit reached. Please wait a few seconds and try again.",
            status_code=429,
        )
    if response.status_code >= 400:
        logger.error("Groq API error HTTP %d: %s", response.status_code, response.text[:300])
        raise ChatServiceError(
            f"Groq API returned an error (HTTP {response.status_code}). Please try again.",
            status_code=502,
        )

    try:
        data = response.json()
        reply_text = data["choices"][0]["message"]["content"].strip()
    except (ValueError, KeyError, IndexError, TypeError) as exc:
        logger.error("Unexpected Groq API response shape: %s", exc)
        raise ChatServiceError(
            "Received an unexpected response format from Groq API.",
            status_code=502,
        )

    if not reply_text:
        raise ChatServiceError(
            "Groq API returned an empty response. Please rephrase and try again.",
            status_code=502,
        )

    return {
        "reply": reply_text,
        "language": lang_code,
        "language_name": LANGUAGE_MAP[lang_code],
        "model": data.get("model", GROQ_MODEL),
        "provider": "Groq",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "usage": data.get("usage"),
    }
