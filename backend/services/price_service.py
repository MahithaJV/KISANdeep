"""
AGMARKNET RandomForest mandi price forecasting and state-level crop explorer.

Mathematical logic and trained model artifacts are preserved verbatim from the
existing SmartAgri implementation (chronological holdout R² = 0.9654, MAE = ₹2.04/kg).
"""

from datetime import datetime, timedelta
import json
import logging
import math
import pickle
from typing import Optional

from fastapi import HTTPException
import numpy as np
import pandas as pd

from config import MODELS_DIR
from services.weather_service import (
    geocode_location,
    get_live_weather_for_location,
    match_state_from_text,
)

logger = logging.getLogger(__name__)

PRICE_FEATURE_COLS = [
    "crop_encoded",
    "state_encoded",
    "month",
    "day_sin",
    "day_cos",
    "day_of_week",
    "lag_1",
    "lag_7",
    "rolling_mean_14",
    "rolling_mean_30",
    "rolling_std_14",
]


class PriceService:
    def __init__(self):
        self.price_model = None
        self.crop_encoder = None
        self.state_encoder = None
        self.history_index = {}
        self.metrics = {}
        self.load_source = None
        self.load_error = None

    @property
    def is_loaded(self) -> bool:
        return (
            self.price_model is not None
            and self.crop_encoder is not None
            and self.state_encoder is not None
        )

    @property
    def supported_crops(self) -> list:
        if self.crop_encoder is None:
            return []
        return sorted(self.crop_encoder.classes_.tolist())

    @property
    def supported_states(self) -> list:
        if self.state_encoder is None:
            return []
        return sorted(self.state_encoder.classes_.tolist())

    def _load_metadata(self) -> None:
        metrics_path = MODELS_DIR / "price_model_metrics.json"
        if metrics_path.exists():
            try:
                with open(metrics_path, "r", encoding="utf-8") as f:
                    self.metrics = json.load(f)
            except Exception as exc:
                logger.warning("Could not load price_model_metrics.json: %s", exc)

    def load(self) -> None:
        self.load_error = None
        self._load_metadata()

        # Fast path: load pre-trained pickle artifacts
        try:
            with open(MODELS_DIR / "price_model.pkl", "rb") as f:
                self.price_model = pickle.load(f)
            with open(MODELS_DIR / "crop_encoder.pkl", "rb") as f:
                self.crop_encoder = pickle.load(f)
            with open(MODELS_DIR / "state_encoder.pkl", "rb") as f:
                self.state_encoder = pickle.load(f)
            with open(MODELS_DIR / "latest_price_history.json", "r", encoding="utf-8") as f:
                self.history_index = json.load(f)
            self.load_source = "pickle"
            logger.info(
                "Loaded AGMARKNET price model from pickle: %d crops, %d states, %d series.",
                len(self.crop_encoder.classes_),
                len(self.state_encoder.classes_),
                len(self.history_index),
            )
            return
        except Exception as pickle_exc:
            pickle_err = f"{type(pickle_exc).__name__}: {pickle_exc}"
            logger.warning(
                "Could not load pickled price model (%s). Rebuilding automatically from AGMARKNET CSV...",
                pickle_err,
            )

        # Self-healing fallback: rebuild using the exact runtime Python/NumPy/scikit-learn versions
        try:
            from train_models import train_serving_model

            model, crop_enc, state_enc, history_idx = train_serving_model(
                save_to_disk=True, n_jobs=1
            )
            self.price_model = model
            self.crop_encoder = crop_enc
            self.state_encoder = state_enc
            self.history_index = history_idx
            self.load_source = "retrained_from_csv"
            logger.info(
                "Rebuilt AGMARKNET price model successfully for current runtime: %d crops, %d states, %d series.",
                len(self.crop_encoder.classes_),
                len(self.state_encoder.classes_),
                len(self.history_index),
            )
        except Exception as train_exc:
            self.price_model = None
            self.crop_encoder = None
            self.state_encoder = None
            self.load_source = None
            self.load_error = f"{type(train_exc).__name__}: {train_exc}"
            logger.exception("Failed to load AND failed to rebuild AGMARKNET price model.")

    def resolve_series(self, crop_name: str, state_candidate: Optional[str]):
        if state_candidate:
            key = f"{crop_name}||{state_candidate}"
            if key in self.history_index:
                return self.history_index[key], state_candidate, False
        fallback_key = f"{crop_name}||All India"
        if fallback_key in self.history_index:
            return self.history_index[fallback_key], "All India", True
        return None, None, True

    def _run_recursive_forecast(
        self, crop_name: str, state_name: str, series: dict, number_of_days: int
    ):
        crop_enc = int(self.crop_encoder.transform([crop_name])[0])
        state_enc = int(self.state_encoder.transform([state_name])[0])

        buffer = [float(item["price_per_kg"]) for item in series["recent"]]
        last_date_dt = datetime.strptime(series["last_date"], "%Y-%m-%d")

        estimators = self.price_model.estimators_
        graph_data = []
        tree_cv_list = []

        for step in range(1, number_of_days + 1):
            target_dt = last_date_dt + timedelta(days=step)
            day_of_year = target_dt.timetuple().tm_yday
            angle = 2.0 * math.pi * day_of_year / 365.25

            lag_1 = buffer[-1]
            lag_7 = buffer[-7] if len(buffer) >= 7 else buffer[0]
            recent_14 = buffer[-14:]
            recent_30 = buffer[-30:]
            rolling_mean_14 = float(np.mean(recent_14))
            rolling_mean_30 = float(np.mean(recent_30))
            rolling_std_14 = (
                float(np.std(recent_14, ddof=1)) if len(recent_14) >= 3 else 0.0
            )

            row = pd.DataFrame([{
                "crop_encoded": crop_enc,
                "state_encoded": state_enc,
                "month": target_dt.month,
                "day_sin": math.sin(angle),
                "day_cos": math.cos(angle),
                "day_of_week": target_dt.weekday(),
                "lag_1": lag_1,
                "lag_7": lag_7,
                "rolling_mean_14": rolling_mean_14,
                "rolling_mean_30": rolling_mean_30,
                "rolling_std_14": rolling_std_14,
            }], columns=PRICE_FEATURE_COLS)

            x_np = row.values
            tree_deltas = np.array([tree.predict(x_np)[0] for tree in estimators], dtype=float)
            pred_delta = float(np.mean(tree_deltas))
            std_delta = float(np.std(tree_deltas))

            pred_price = max(0.5, lag_1 + pred_delta)
            horizon_std = std_delta * math.sqrt(step)
            low_price = max(0.5, pred_price - 1.28 * horizon_std)
            high_price = pred_price + 1.28 * horizon_std

            if pred_price > 0:
                tree_cv_list.append(horizon_std / pred_price)

            buffer.append(pred_price)
            graph_data.append({
                "day": f"Day {step}",
                "date": target_dt.strftime("%Y-%m-%d"),
                "price": round(pred_price, 2),
                "price_quintal": round(pred_price * 100, 0),
                "low": round(low_price, 2),
                "high": round(high_price, 2),
            })

        avg_cv = float(np.mean(tree_cv_list)) if tree_cv_list else 0.0
        confidence_pct = round(max(40.0, min(97.0, (1.0 - min(avg_cv, 0.55)) * 100.0)), 1)
        return graph_data, confidence_pct

    def suggest_crops(self, location: str = "Delhi") -> dict:
        known = self.state_encoder.classes_ if self.state_encoder is not None else None
        geo = geocode_location(location, known_states=known)
        matched_state = geo.get("state") or match_state_from_text(location, known_states=known)

        crops_available = []
        used_fallback = False

        if self.is_loaded:
            for crop_name in self.supported_crops:
                series, resolved_state, is_fb = self.resolve_series(crop_name, matched_state)
                if series and not is_fb:
                    crops_available.append({
                        "crop": crop_name,
                        "state": resolved_state,
                        "latest_price_kg": series["last_price_kg"],
                        "latest_price_quintal": series["last_price_quintal"],
                        "last_date": series["last_date"],
                        "records_total": series["records_total"],
                        "last_markets_reporting": series["last_markets_reporting"],
                    })

            if not crops_available:
                used_fallback = True
                for crop_name in self.supported_crops:
                    series, resolved_state, _ = self.resolve_series(crop_name, None)
                    if series:
                        crops_available.append({
                            "crop": crop_name,
                            "state": resolved_state,
                            "latest_price_kg": series["last_price_kg"],
                            "latest_price_quintal": series["last_price_quintal"],
                            "last_date": series["last_date"],
                            "records_total": series["records_total"],
                            "last_markets_reporting": series["last_markets_reporting"],
                        })

            crops_available.sort(key=lambda x: x["records_total"], reverse=True)

        return {
            "query": location,
            "resolved_location": geo["display_name"],
            "state": matched_state or "All India",
            "used_all_india_fallback": used_fallback,
            "methodology": "Ranked by historical AGMARKNET wholesale trading records (2024–2026).",
            "suggested_crops": crops_available,
        }

    def predict_price(
        self, crop_name: str, mandi_location: str, quantity_kg: float, number_of_days: int
    ) -> dict:
        if not self.is_loaded:
            detail = "Price prediction model is not loaded."
            if self.load_error:
                detail = f"{detail} Cause: {self.load_error}"
            raise HTTPException(status_code=503, detail=detail)

        if crop_name not in self.crop_encoder.classes_:
            supported = ", ".join(self.supported_crops)
            raise HTTPException(
                status_code=400,
                detail=f"Crop '{crop_name}' not supported. Choose from: {supported}",
            )

        geo, weather = get_live_weather_for_location(
            mandi_location, known_states=self.state_encoder.classes_
        )
        candidate_state = geo.get("state") or match_state_from_text(
            mandi_location, known_states=self.state_encoder.classes_
        )
        series, matched_state, is_fallback = self.resolve_series(crop_name, candidate_state)

        if series is None:
            raise HTTPException(
                status_code=404,
                detail=f"No historical market data available for '{crop_name}'.",
            )

        graph_data, confidence_pct = self._run_recursive_forecast(
            crop_name, matched_state, series, number_of_days
        )

        last_price = float(series["last_price_kg"])
        day_1_price = graph_data[0]["price"]
        target_day_price = graph_data[-1]["price"]

        profit_loss_per_kg = round(target_day_price - last_price, 2)
        change_percent = (
            round(((target_day_price - last_price) / last_price) * 100.0, 2)
            if last_price
            else 0.0
        )

        best_point = max(graph_data, key=lambda x: x["price"])
        worst_point = min(graph_data, key=lambda x: x["price"])

        if change_percent > 2.0:
            trend = "Rising"
            action = "WAIT"
            recommendation = "WAIT / HOLD"
            reason = (
                f"Based on recent {matched_state} AGMARKNET momentum and seasonal patterns, "
                f"{crop_name} is projected to rise +{change_percent:.1f}% over the next "
                f"{number_of_days} days."
            )
        elif change_percent < -2.0:
            trend = "Falling"
            action = "SELL SOON"
            recommendation = "SELL NOW"
            reason = (
                f"Model projects a {change_percent:.1f}% decline over the next "
                f"{number_of_days} days in {matched_state} mandi prices relative to the "
                "latest observed rate."
            )
        else:
            trend = "Stable"
            action = "SELL PARTIALLY"
            recommendation = "HOLD / SELL PARTIALLY"
            reason = (
                f"Projected {number_of_days}-day movement ({change_percent:+.1f}%) is within ±2%. "
                "Selling in tranches reduces price-timing risk."
            )

        history_tail = series["recent"][-30:]
        per_crop_metrics = (self.metrics.get("per_crop_holdout_2026") or {}).get(crop_name)

        return {
            "crop_name": crop_name,
            "mandi_location": mandi_location,
            "resolved_location": geo["display_name"],
            "matched_state": matched_state,
            "is_state_fallback": is_fallback,
            "last_observed_date": series["last_date"],
            "last_observed_price_kg": series["last_price_kg"],
            "last_observed_price_quintal": series["last_price_quintal"],
            "last_markets_reporting": series["last_markets_reporting"],
            "day_1_price": day_1_price,
            "day_1_price_quintal": round(day_1_price * 100, 0),
            "target_day_price": target_day_price,
            "target_day_price_quintal": round(target_day_price * 100, 0),
            "target_day": number_of_days,
            "quantity_kg": quantity_kg,
            "estimated_value_today": round(last_price * quantity_kg, 2),
            "estimated_value_target": round(target_day_price * quantity_kg, 2),
            "total_profit_loss": round(profit_loss_per_kg * quantity_kg, 2),
            "profit_loss_per_kg": profit_loss_per_kg,
            "change_percent": change_percent,
            "best_day": f"{best_point['day']} ({best_point['date']})",
            "best_day_price": best_point["price"],
            "worst_day": f"{worst_point['day']} ({worst_point['date']})",
            "worst_day_price": worst_point["price"],
            "trend": trend,
            "action": action,
            "confidence": f"{confidence_pct}%",
            "confidence_score": confidence_pct,
            "recommendation": recommendation,
            "reason": reason,
            "weather_context": {
                "is_live": weather["is_live"],
                "temperature": weather["temperature"],
                "humidity": weather["humidity"],
                "condition": weather["condition"],
            },
            "history_data": history_tail,
            "graph_data": graph_data,
            "model_metrics": {
                "overall_holdout_2026": self.metrics.get("holdout_2026"),
                "crop_holdout_2026": per_crop_metrics,
                "naive_baseline_2026": self.metrics.get("naive_baseline_2026"),
                "data_source": (self.metrics.get("dataset") or {}).get(
                    "source", "AGMARKNET (data.gov.in)"
                ),
                "date_min": (self.metrics.get("dataset") or {}).get("date_min"),
                "date_max": (self.metrics.get("dataset") or {}).get("date_max"),
            },
        }


price_service = PriceService()
