"""
Build a cleaned real Indian mandi crop price dataset from official AGMARKNET
(data.gov.in) historical Parquet files (2024-2026).

Source dataset:
    AGMARKNET, Ministry of Agriculture & Farmers Welfare, Government of India
    Published via data.gov.in (GODL-India license)
    Mirror: https://huggingface.co/datasets/Devapriyaraja/mandi-india-daily-prices-2001-2026

Usage:
    python build_real_price_data.py --input-dir <dir_containing_mandi_YYYY.parquet>

Outputs:
    data/crop_prices.csv  - Daily state-level median wholesale prices (Rs/kg & Rs/quintal)
"""

import argparse
import glob
import json
import os
import pandas as pd

COMMODITY_MAP = {
    "Wheat": "Wheat",
    "Rice": "Rice",
    "Maize": "Corn",
    "Cotton": "Cotton",
    "Potato": "Potato",
    "Tomato": "Tomato",
    "Onion": "Onion",
}

STATE_NORMALIZATION = {
    "Uttrakhand": "Uttarakhand",
    "Chattisgarh": "Chhattisgarh",
    "NCT of Delhi": "Delhi",
    "Jammu and Kashmir": "Jammu and Kashmir",
    "Pondicherry": "Puducherry",
}


def build_dataset(input_dir: str, output_dir: str = "data"):
    os.makedirs(output_dir, exist_ok=True)

    parquet_files = sorted(glob.glob(os.path.join(input_dir, "mandi_*.parquet")))
    if not parquet_files:
        raise FileNotFoundError(
            f"No mandi_*.parquet files found in '{input_dir}'. "
            "Download yearly parquet files from "
            "https://huggingface.co/datasets/Devapriyaraja/mandi-india-daily-prices-2001-2026"
        )

    print(f"Reading {len(parquet_files)} official AGMARKNET parquet files...")
    frames = []
    raw_total = 0
    for path in parquet_files:
        df = pd.read_parquet(
            path,
            columns=["State", "Market", "Commodity", "Arrival_Date", "Min_Price", "Max_Price", "Modal_Price"],
        )
        raw_total += len(df)
        df = df[df["Commodity"].isin(COMMODITY_MAP.keys())].copy()
        frames.append(df)
        print(f"  {os.path.basename(path)}: kept {len(df):,} target-crop rows")

    raw = pd.concat(frames, ignore_index=True)
    raw["crop"] = raw["Commodity"].map(COMMODITY_MAP)
    raw["state"] = raw["State"].astype(str).str.strip().replace(STATE_NORMALIZATION)
    raw["date"] = pd.to_datetime(raw["Arrival_Date"], errors="coerce")
    raw["modal_qtl"] = pd.to_numeric(raw["Modal_Price"], errors="coerce")
    raw["min_qtl"] = pd.to_numeric(raw["Min_Price"], errors="coerce")
    raw["max_qtl"] = pd.to_numeric(raw["Max_Price"], errors="coerce")

    # Drop invalid/missing rows
    raw = raw.dropna(subset=["date", "modal_qtl", "state", "crop"])
    raw = raw[raw["modal_qtl"] > 0].copy()

    # Remove obvious AGMARKNET data-entry outliers per crop using 1st-99th percentiles
    cleaned_parts = []
    outlier_removed = 0
    for crop, grp in raw.groupby("crop"):
        q_low = grp["modal_qtl"].quantile(0.01)
        q_high = grp["modal_qtl"].quantile(0.99)
        kept = grp[(grp["modal_qtl"] >= q_low) & (grp["modal_qtl"] <= q_high)]
        removed = len(grp) - len(kept)
        outlier_removed += removed
        print(
            f"  {crop:7s}: kept {len(kept):,} rows "
            f"(removed {removed:,} outliers outside Rs.{q_low:.0f}-Rs.{q_high:.0f}/qtl)"
        )
        cleaned_parts.append(kept)

    cleaned = pd.concat(cleaned_parts, ignore_index=True)

    # Aggregate to daily state-level median wholesale price
    state_daily = (
        cleaned.groupby(["date", "state", "crop"], as_index=False)
        .agg(
            price_per_quintal=("modal_qtl", "median"),
            min_price_quintal=("min_qtl", "median"),
            max_price_quintal=("max_qtl", "median"),
            markets_reporting=("Market", "nunique"),
            records_count=("modal_qtl", "count"),
        )
    )

    # Also compute All-India daily aggregate for fallback when a state has sparse records
    india_daily = (
        cleaned.groupby(["date", "crop"], as_index=False)
        .agg(
            price_per_quintal=("modal_qtl", "median"),
            min_price_quintal=("min_qtl", "median"),
            max_price_quintal=("max_qtl", "median"),
            markets_reporting=("Market", "nunique"),
            records_count=("modal_qtl", "count"),
        )
    )
    india_daily["state"] = "All India"

    combined = pd.concat([state_daily, india_daily], ignore_index=True)
    combined["year"] = combined["date"].dt.year
    combined["month"] = combined["date"].dt.month
    combined["day_of_year"] = combined["date"].dt.dayofyear
    combined["day_of_week"] = combined["date"].dt.dayofweek

    # Convert official Rs/quintal (100 kg) to Rs/kg
    combined["price_per_kg"] = (combined["price_per_quintal"] / 100.0).round(2)
    combined["min_price_kg"] = (combined["min_price_quintal"] / 100.0).round(2)
    combined["max_price_kg"] = (combined["max_price_quintal"] / 100.0).round(2)
    combined["price_per_quintal"] = combined["price_per_quintal"].round(2)
    combined["date"] = combined["date"].dt.strftime("%Y-%m-%d")

    combined = combined[
        [
            "date", "year", "month", "day_of_year", "day_of_week",
            "state", "crop", "price_per_kg", "min_price_kg", "max_price_kg",
            "price_per_quintal", "markets_reporting", "records_count",
        ]
    ].sort_values(["crop", "state", "date"])

    csv_path = os.path.join(output_dir, "crop_prices.csv")
    combined.to_csv(csv_path, index=False)

    summary = {
        "source": "AGMARKNET (Ministry of Agriculture & Farmers Welfare, Government of India) via data.gov.in",
        "license": "GODL-India",
        "raw_total_rows_scanned": int(raw_total),
        "raw_target_crop_rows": int(len(raw)),
        "outliers_removed": int(outlier_removed),
        "cleaned_target_crop_rows": int(len(cleaned)),
        "aggregated_daily_rows": int(len(combined)),
        "date_min": str(combined["date"].min()),
        "date_max": str(combined["date"].max()),
        "crops": sorted(combined["crop"].unique().tolist()),
        "states_count": int(combined[combined["state"] != "All India"]["state"].nunique()),
        "states": sorted(combined[combined["state"] != "All India"]["state"].unique().tolist()),
    }
    summary_path = os.path.join(output_dir, "price_data_summary.json")
    with open(summary_path, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)

    print(f"\nSaved {len(combined):,} daily state-crop rows to {csv_path}")
    print(f"Date range: {summary['date_min']} to {summary['date_max']}")
    print(f"Crops ({len(summary['crops'])}): {summary['crops']}")
    print(f"States: {summary['states_count']} + All India")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--input-dir", required=True, help="Directory with mandi_*.parquet files")
    parser.add_argument("--output-dir", default="data", help="Output directory")
    args = parser.parse_args()
    build_dataset(args.input_dir, args.output_dir)
