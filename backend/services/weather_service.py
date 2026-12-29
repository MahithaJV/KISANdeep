"""
Live Open-Meteo geocoding, current weather, 7-day forecast, and agronomic alerts.
"""

from functools import lru_cache
import logging
import time
from typing import Optional

import requests

from config import WEATHER_CACHE_SECONDS, WEATHER_TIMEOUT_SECONDS

logger = logging.getLogger(__name__)

STATE_ALIASES = {
    "national capital territory of delhi": "Delhi",
    "nct of delhi": "Delhi",
    "new delhi": "Delhi",
    "delhi": "Delhi",
    "orissa": "Odisha",
    "uttaranchal": "Uttarakhand",
    "uttrakhand": "Uttarakhand",
    "chattisgarh": "Chhattisgarh",
    "pondicherry": "Puducherry",
    "jammu & kashmir": "Jammu and Kashmir",
    "andaman & nicobar islands": "Andaman and Nicobar",
    "andaman and nicobar islands": "Andaman and Nicobar",
    "telangana": "Telangana",
}

WEATHER_CODE_MAP = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    56: "Freezing drizzle",
    57: "Dense freezing drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    66: "Freezing rain",
    67: "Heavy freezing rain",
    71: "Slight snow",
    73: "Moderate snow",
    75: "Heavy snow",
    77: "Snow grains",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    85: "Slight snow showers",
    86: "Heavy snow showers",
    95: "Thunderstorm",
    96: "Thunderstorm with hail",
    99: "Severe thunderstorm with hail",
}


def normalize_state_name(raw_state: Optional[str], known_states=None) -> Optional[str]:
    if not raw_state:
        return None
    s = raw_state.strip()
    s_lower = s.lower()
    if s_lower in STATE_ALIASES:
        return STATE_ALIASES[s_lower]
    if known_states is not None:
        for known in known_states:
            if known.lower() == s_lower:
                return known
        for known in known_states:
            if known != "All India" and (known.lower() in s_lower or s_lower in known.lower()):
                return known
    return s


def match_state_from_text(location_text: str, known_states=None) -> Optional[str]:
    if not location_text:
        return None
    text_lower = location_text.strip().lower()
    for alias, normalized in STATE_ALIASES.items():
        if alias in text_lower:
            return normalized
    if known_states is not None:
        for known in known_states:
            if known != "All India" and known.lower() in text_lower:
                return known
    return None


@lru_cache(maxsize=200)
def _geocode_raw(query: str) -> Optional[dict]:
    try:
        resp = requests.get(
            "https://geocoding-api.open-meteo.com/v1/search",
            params={"name": query, "count": 5, "language": "en", "format": "json"},
            timeout=WEATHER_TIMEOUT_SECONDS,
        )
        if resp.status_code == 200:
            results = resp.json().get("results") or []
            if results:
                return next((r for r in results if r.get("country_code") == "IN"), results[0])
    except requests.RequestException as exc:
        logger.warning("Open-Meteo geocoding error for '%s': %s", query, exc)
    return None


def geocode_location(location: str, known_states=None) -> dict:
    query = (location or "").strip()
    if not query or query.lower() in {"unknown", "unknown location"}:
        query = "Delhi"

    chosen = _geocode_raw(query)
    if chosen:
        admin1 = chosen.get("admin1") or ""
        name = chosen.get("name") or query
        state = (
            normalize_state_name(admin1, known_states)
            or match_state_from_text(query, known_states)
            or match_state_from_text(name, known_states)
        )
        return {
            "found": True,
            "query": query,
            "name": name,
            "state": state,
            "country": chosen.get("country", ""),
            "country_code": chosen.get("country_code", ""),
            "latitude": float(chosen["latitude"]),
            "longitude": float(chosen["longitude"]),
            "display_name": ", ".join(p for p in [name, admin1, chosen.get("country", "")] if p),
        }

    return {
        "found": False,
        "query": query,
        "name": query,
        "state": match_state_from_text(query, known_states),
        "country": "",
        "country_code": "",
        "latitude": None,
        "longitude": None,
        "display_name": query,
    }


@lru_cache(maxsize=200)
def _fetch_weather_cached(lat_rounded: float, lon_rounded: float, time_bucket: int) -> dict:
    try:
        resp = requests.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": lat_rounded,
                "longitude": lon_rounded,
                "current": (
                    "temperature_2m,relative_humidity_2m,apparent_temperature,"
                    "precipitation,weather_code,wind_speed_10m"
                ),
                "daily": (
                    "weather_code,temperature_2m_max,temperature_2m_min,"
                    "precipitation_sum,relative_humidity_2m_mean,"
                    "wind_speed_10m_max,precipitation_probability_max"
                ),
                "timezone": "Asia/Kolkata",
                "forecast_days": 7,
            },
            timeout=WEATHER_TIMEOUT_SECONDS,
        )
        resp.raise_for_status()
        data = resp.json()
        current = data.get("current", {})
        daily = data.get("daily", {})

        w_code = int(current.get("weather_code", 0))
        dates = daily.get("time", [])
        forecast_days = []
        for i, d_str in enumerate(dates):
            code_i = int((daily.get("weather_code") or [0])[i])
            precip_prob = (daily.get("precipitation_probability_max") or [None] * len(dates))[i]
            forecast_days.append({
                "date": d_str,
                "temp_max": round(float((daily.get("temperature_2m_max") or [0])[i]), 1),
                "temp_min": round(float((daily.get("temperature_2m_min") or [0])[i]), 1),
                "rainfall_mm": round(float((daily.get("precipitation_sum") or [0])[i]), 1),
                "rain_probability": int(precip_prob) if precip_prob is not None else None,
                "humidity": round(float((daily.get("relative_humidity_2m_mean") or [0])[i])),
                "wind_kmh": round(float((daily.get("wind_speed_10m_max") or [0])[i]), 1),
                "condition": WEATHER_CODE_MAP.get(code_i, "Clear"),
            })

        return {
            "is_live": True,
            "source": "Open-Meteo Live API",
            "fetched_at": current.get("time"),
            "temperature": round(float(current.get("temperature_2m", 0)), 1),
            "feels_like": (
                round(float(current.get("apparent_temperature")), 1)
                if current.get("apparent_temperature") is not None
                else None
            ),
            "humidity": round(float(current.get("relative_humidity_2m", 0))),
            "rainfall_mm": round(float(current.get("precipitation", 0)), 2),
            "wind_kmh": round(float(current.get("wind_speed_10m", 0)), 1),
            "condition": WEATHER_CODE_MAP.get(w_code, "Unknown"),
            "forecast_7d": forecast_days,
        }
    except requests.RequestException as exc:
        logger.warning("Open-Meteo weather error at (%s, %s): %s", lat_rounded, lon_rounded, exc)
        return {
            "is_live": False,
            "source": "Open-Meteo Live API (unavailable)",
            "error": "Could not reach Open-Meteo weather service. Please try again shortly.",
            "temperature": None,
            "feels_like": None,
            "humidity": None,
            "rainfall_mm": None,
            "wind_kmh": None,
            "condition": "Unavailable",
            "forecast_7d": [],
        }


def get_live_weather_for_location(location: str, known_states=None):
    geo = geocode_location(location, known_states=known_states)
    if geo["latitude"] is not None and geo["longitude"] is not None:
        bucket = int(time.time() // max(60, WEATHER_CACHE_SECONDS))
        weather = _fetch_weather_cached(round(geo["latitude"], 3), round(geo["longitude"], 3), bucket)
    else:
        weather = {
            "is_live": False,
            "source": "Open-Meteo Geocoding (location not resolved)",
            "error": f"Could not resolve coordinates for '{location}'.",
            "temperature": None,
            "feels_like": None,
            "humidity": None,
            "rainfall_mm": None,
            "wind_kmh": None,
            "condition": "Unavailable",
            "forecast_7d": [],
        }
    return geo, weather


def build_agronomic_alerts(
    crop_name: str,
    weather: dict,
    forecast_summary: Optional[dict] = None,
) -> list:
    alerts = []
    if weather.get("is_live"):
        temp = weather.get("temperature")
        hum = weather.get("humidity")
        wind = weather.get("wind_kmh")
        forecast_7d = weather.get("forecast_7d") or []
        rain_7d = sum(d.get("rainfall_mm", 0) for d in forecast_7d)
        max_temp_7d = max((d.get("temp_max", -99) for d in forecast_7d), default=temp or 0)

        if hum is not None and hum >= 75:
            alerts.append({
                "level": "warning",
                "title": "High Fungal Disease Risk",
                "message": (
                    f"Humidity is {hum}%. Scout {crop_name} closely for blight, mildew, "
                    "or rust and avoid overhead irrigation."
                ),
            })
        if rain_7d >= 20:
            alerts.append({
                "level": "warning",
                "title": "Rain Expected This Week",
                "message": (
                    f"Forecast predicts {rain_7d:.1f} mm total rainfall over the next 7 days. "
                    "Ensure field drainage and delay spraying before rain."
                ),
            })
        elif rain_7d < 2 and max_temp_7d >= 34:
            alerts.append({
                "level": "info",
                "title": "Dry & Warm Irrigation Window",
                "message": (
                    f"Minimal rain ({rain_7d:.1f} mm) and highs up to {max_temp_7d:.1f}°C expected. "
                    "Schedule soil-level irrigation."
                ),
            })
        if max_temp_7d >= 38:
            alerts.append({
                "level": "warning",
                "title": "Heat Stress Advisory",
                "message": (
                    f"Temperatures may reach {max_temp_7d:.1f}°C this week. "
                    "Irrigate early morning or evening to minimize crop heat stress."
                ),
            })
        if wind is not None and wind >= 25:
            alerts.append({
                "level": "info",
                "title": "High Wind Spray Caution",
                "message": (
                    f"Current wind speed is {wind} km/h. Avoid spraying until winds "
                    "subside to prevent chemical drift."
                ),
            })
    else:
        alerts.append({
            "level": "info",
            "title": "Live Weather Offline",
            "message": (
                "Could not reach Open-Meteo API right now. Weather-based field alerts "
                "will resume once connectivity is restored."
            ),
        })

    if forecast_summary:
        pct = forecast_summary.get("change_percent", 0)
        if pct > 2:
            alerts.append({
                "level": "success",
                "title": f"{crop_name} Market Rising",
                "message": (
                    f"Model forecasts +{pct:.1f}% change over the next "
                    f"{forecast_summary['target_day']} days (up to ₹{forecast_summary['target_day_price']}/kg). "
                    "Consider holding if storage permits."
                ),
            })
        elif pct < -2:
            alerts.append({
                "level": "warning",
                "title": f"{crop_name} Market Softening",
                "message": (
                    f"Model forecasts {pct:.1f}% change over the next "
                    f"{forecast_summary['target_day']} days (down to ₹{forecast_summary['target_day_price']}/kg). "
                    "Consider selling sooner."
                ),
            })
        else:
            alerts.append({
                "level": "info",
                "title": f"{crop_name} Market Stable",
                "message": (
                    f"Projected range stays steady around ₹{forecast_summary['day_1_price']}/kg "
                    f"(₹{round(forecast_summary['day_1_price_quintal'])}/qtl)."
                ),
            })

    if not alerts:
        alerts.append({
            "level": "success",
            "title": "Favorable Conditions",
            "message": f"Current weather parameters appear normal for {crop_name}. Continue routine monitoring.",
        })
    return alerts
