"""
Train a real crop mandi price forecasting model using cleaned official
AGMARKNET historical daily prices (data/crop_prices.csv, 2024-2026).

Approach:
- Chronological train/test split (train <= 2025-12-31, test >= 2026-01-01)
  to prevent data leakage.
- Engineered temporal + lag + rolling features per (state, crop) pair.
- Final serving model is trained on all available cleaned history and saved
  along with encoders, evaluation metrics, and the recent price history anchor
  for real-time recursive forecasting.

Usage:
    python train_models.py                 # Full holdout validation + save artifacts
    python train_models.py --serving-only  # Fast rebuild of serving model & encoders
"""

import argparse
import json
import logging
from pathlib import Path
import pickle

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.preprocessing import LabelEncoder

logger = logging.getLogger(__name__)

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
MODELS_DIR = BASE_DIR / "models"

FEATURE_COLS = [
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


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["date_dt"] = pd.to_datetime(df["date"])
    df = df.sort_values(["crop", "state", "date_dt"]).reset_index(drop=True)

    # Cyclical seasonality features (Dec 31 and Jan 1 stay adjacent)
    angle = 2.0 * np.pi * df["day_of_year"] / 365.25
    df["day_sin"] = np.sin(angle)
    df["day_cos"] = np.cos(angle)

    # Strict past-only lag & rolling features within each (crop, state) series
    grp = df.groupby(["crop", "state"])["price_per_kg"]
    df["lag_1"] = grp.shift(1)
    df["lag_7"] = grp.shift(7)
    df["rolling_mean_14"] = grp.transform(lambda s: s.shift(1).rolling(14, min_periods=3).mean())
    df["rolling_mean_30"] = grp.transform(lambda s: s.shift(1).rolling(30, min_periods=5).mean())
    df["rolling_std_14"] = grp.transform(lambda s: s.shift(1).rolling(14, min_periods=3).std()).fillna(0.0)

    # Target: residual (delta from lag_1) so recursive forecasts stay anchored to real levels
    df["target_delta"] = df["price_per_kg"] - df["lag_1"]

    return df.dropna(subset=["lag_1", "lag_7", "rolling_mean_14", "rolling_mean_30"]).reset_index(drop=True)


def evaluate_predictions(y_true, y_pred):
    y_true = np.asarray(y_true, dtype=float)
    y_pred = np.asarray(y_pred, dtype=float)
    mae = float(mean_absolute_error(y_true, y_pred))
    rmse = float(np.sqrt(mean_squared_error(y_true, y_pred)))
    r2 = float(r2_score(y_true, y_pred))
    nonzero = y_true != 0
    mape = float(np.mean(np.abs((y_true[nonzero] - y_pred[nonzero]) / y_true[nonzero])) * 100.0)
    return {
        "mae_rs_per_kg": round(mae, 3),
        "rmse_rs_per_kg": round(rmse, 3),
        "mape_percent": round(mape, 2),
        "r2": round(r2, 4),
    }


def _load_and_prepare_dataset():
    data_path = DATA_DIR / "crop_prices.csv"
    if not data_path.exists():
        raise FileNotFoundError(f"AGMARKNET dataset not found at {data_path}")

    raw_df = pd.read_csv(data_path)
    counts = raw_df.groupby(["crop", "state"]).size()
    valid_pairs = counts[counts >= 60].index
    raw_df = raw_df.set_index(["crop", "state"]).loc[valid_pairs].reset_index()

    crop_encoder = LabelEncoder()
    state_encoder = LabelEncoder()
    raw_df["crop_encoded"] = crop_encoder.fit_transform(raw_df["crop"])
    raw_df["state_encoded"] = state_encoder.fit_transform(raw_df["state"])

    feat_df = engineer_features(raw_df)
    return raw_df, feat_df, crop_encoder, state_encoder, len(valid_pairs)


def _build_history_index(raw_df: pd.DataFrame) -> dict:
    history_index = {}
    for (crop_name, state_name), grp in raw_df.sort_values("date").groupby(["crop", "state"]):
        tail = grp.tail(35)
        history_index[f"{crop_name}||{state_name}"] = {
            "crop": crop_name,
            "state": state_name,
            "records_total": int(len(grp)),
            "last_date": str(tail["date"].iloc[-1]),
            "last_price_kg": round(float(tail["price_per_kg"].iloc[-1]), 2),
            "last_price_quintal": round(float(tail["price_per_quintal"].iloc[-1]), 2),
            "last_markets_reporting": int(tail["markets_reporting"].iloc[-1]),
            "recent": [
                {
                    "date": str(row.date),
                    "price_per_kg": round(float(row.price_per_kg), 2),
                    "markets": int(row.markets_reporting),
                }
                for row in tail.itertuples(index=False)
            ],
        }
    return history_index


def _rf_params(n_jobs: int = -1) -> dict:
    return dict(
        n_estimators=100,
        max_depth=16,
        min_samples_leaf=5,
        random_state=42,
        n_jobs=n_jobs,
    )


def _save_artifacts(final_model, crop_encoder, state_encoder, history_index):
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    with open(MODELS_DIR / "price_model.pkl", "wb") as f:
        pickle.dump(final_model, f)
    with open(MODELS_DIR / "crop_encoder.pkl", "wb") as f:
        pickle.dump(crop_encoder, f)
    with open(MODELS_DIR / "state_encoder.pkl", "wb") as f:
        pickle.dump(state_encoder, f)
    with open(MODELS_DIR / "latest_price_history.json", "w", encoding="utf-8") as f:
        json.dump(history_index, f)


def train_serving_model(save_to_disk: bool = True, n_jobs: int = 1):
    """
    Fast single-pass training of the serving RandomForestRegressor from
    data/crop_prices.csv. Used automatically on cloud hosts when a pre-pickled
    model cannot be unpickled due to Python/NumPy/scikit-learn version mismatch.
    """
    raw_df, feat_df, crop_encoder, state_encoder, _ = _load_and_prepare_dataset()
    final_model = RandomForestRegressor(**_rf_params(n_jobs=n_jobs))
    final_model.fit(feat_df[FEATURE_COLS], feat_df["target_delta"])
    history_index = _build_history_index(raw_df)

    if save_to_disk:
        try:
            _save_artifacts(final_model, crop_encoder, state_encoder, history_index)
        except OSError as exc:
            logger.warning("Could not persist rebuilt model artifacts to disk: %s", exc)

    return final_model, crop_encoder, state_encoder, history_index


def train_price_model():
    raw_df, feat_df, crop_encoder, state_encoder, series_count = _load_and_prepare_dataset()
    print(f"Loaded {len(raw_df):,} real AGMARKNET rows across {series_count} series ({raw_df['date'].min()} to {raw_df['date'].max()})")
    print(f"Feature matrix ready: {len(feat_df):,} rows, {len(FEATURE_COLS)} features")

    cutoff = "2026-01-01"
    train_df = feat_df[feat_df["date"] < cutoff]
    test_df = feat_df[feat_df["date"] >= cutoff]

    print(f"Chronological split -> Train: {len(train_df):,} rows (< {cutoff}), Test: {len(test_df):,} rows (>= {cutoff})")

    params = _rf_params(n_jobs=-1)
    eval_model = RandomForestRegressor(**params)
    eval_model.fit(train_df[FEATURE_COLS], train_df["target_delta"])

    test_pred_delta = eval_model.predict(test_df[FEATURE_COLS])
    test_pred_price = np.maximum(0.5, test_df["lag_1"].values + test_pred_delta)
    metrics_holdout = evaluate_predictions(test_df["price_per_kg"].values, test_pred_price)
    metrics_naive = evaluate_predictions(test_df["price_per_kg"].values, test_df["lag_1"].values)

    print("\nHoldout 2026 Metrics (1-step-ahead):")
    print(f"  RandomForest Delta Model: {metrics_holdout}")
    print(f"  Naive Persistence Baseline: {metrics_naive}")

    per_crop_metrics = {}
    for crop_name in sorted(test_df["crop"].unique()):
        mask = (test_df["crop"] == crop_name).values
        if mask.sum() >= 20:
            per_crop_metrics[crop_name] = evaluate_predictions(
                test_df["price_per_kg"].values[mask], test_pred_price[mask]
            )

    final_model = RandomForestRegressor(**params)
    final_model.fit(feat_df[FEATURE_COLS], feat_df["target_delta"])
    history_index = _build_history_index(raw_df)
    _save_artifacts(final_model, crop_encoder, state_encoder, history_index)

    summary_path = DATA_DIR / "price_data_summary.json"
    dataset_summary = {}
    if summary_path.exists():
        dataset_summary = json.loads(summary_path.read_text(encoding="utf-8"))

    importances = {
        col: round(float(imp), 4)
        for col, imp in sorted(
            zip(FEATURE_COLS, final_model.feature_importances_),
            key=lambda x: x[1],
            reverse=True,
        )
    }

    metrics_payload = {
        "model_type": "RandomForestRegressor (residual/delta forecasting)",
        "features": FEATURE_COLS,
        "feature_importances": importances,
        "validation_split": f"Chronological: train < {cutoff} ({len(train_df):,} rows), test >= {cutoff} ({len(test_df):,} rows)",
        "holdout_2026": metrics_holdout,
        "naive_baseline_2026": metrics_naive,
        "per_crop_holdout_2026": per_crop_metrics,
        "supported_crops": sorted(crop_encoder.classes_.tolist()),
        "supported_states": sorted(state_encoder.classes_.tolist()),
        "dataset": {
            "source": dataset_summary.get("source", "AGMARKNET (data.gov.in)"),
            "license": dataset_summary.get("license", "GODL-India"),
            "date_min": dataset_summary.get("date_min", str(raw_df["date"].min())),
            "date_max": dataset_summary.get("date_max", str(raw_df["date"].max())),
            "raw_records_cleaned": dataset_summary.get("cleaned_target_crop_rows"),
            "aggregated_daily_rows": int(len(raw_df)),
            "series_count": int(series_count),
        },
    }
    with open(MODELS_DIR / "price_model_metrics.json", "w", encoding="utf-8") as f:
        json.dump(metrics_payload, f, indent=2)

    print("\nSaved artifacts to models/.")
    print(f"Feature importances: {importances}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--serving-only",
        action="store_true",
        help="Rebuild only the serving RandomForest model & encoders for the current runtime.",
    )
    args = parser.parse_args()
    if args.serving_only:
        train_serving_model(save_to_disk=True, n_jobs=1)
        print("Rebuilt serving price model artifacts for current Python/NumPy/scikit-learn runtime.")
    else:
        train_price_model()
