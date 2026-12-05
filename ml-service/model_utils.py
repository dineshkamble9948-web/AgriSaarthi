from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import joblib
import pandas as pd


NUMERIC_FEATURES = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
CATEGORICAL_FEATURES = ["soil_type", "season", "district", "region"]
FEATURES = NUMERIC_FEATURES + CATEGORICAL_FEATURES
TARGET = "label"
MODEL_PATH = Path(
    os.getenv("CROP_MODEL_PATH", str(Path(__file__).resolve().parent / "crop_model.pkl"))
)

DISTRICT_META: dict[str, dict[str, str]] = {
    "Bagalkote": {"region": "North Karnataka", "soil_type": "Black"},
    "Ballari": {"region": "North Karnataka", "soil_type": "Red"},
    "Belagavi": {"region": "North Karnataka", "soil_type": "Loamy"},
    "Bengaluru Rural": {"region": "South Karnataka", "soil_type": "Red"},
    "Bengaluru Urban": {"region": "South Karnataka", "soil_type": "Red"},
    "Bidar": {"region": "North Karnataka", "soil_type": "Loamy"},
    "Chamarajanagara": {"region": "South Karnataka", "soil_type": "Loamy"},
    "Chikkaballapura": {"region": "South Karnataka", "soil_type": "Sandy"},
    "Chikkamagaluru": {"region": "Malnad", "soil_type": "Laterite"},
    "Chitradurga": {"region": "South Karnataka", "soil_type": "Black"},
    "Dakshina Kannada": {"region": "Coastal Karnataka", "soil_type": "Laterite"},
    "Davanagere": {"region": "North Karnataka", "soil_type": "Loamy"},
    "Dharwad": {"region": "North Karnataka", "soil_type": "Red"},
    "Gadag": {"region": "North Karnataka", "soil_type": "Red"},
    "Hassan": {"region": "Malnad", "soil_type": "Laterite"},
    "Haveri": {"region": "North Karnataka", "soil_type": "Red"},
    "Kalaburagi": {"region": "North Karnataka", "soil_type": "Black"},
    "Kodagu": {"region": "Malnad", "soil_type": "Laterite"},
    "Kolar": {"region": "South Karnataka", "soil_type": "Loamy"},
    "Koppala": {"region": "North Karnataka", "soil_type": "Black"},
    "Mandya": {"region": "South Karnataka", "soil_type": "Alluvial"},
    "Mysuru": {"region": "South Karnataka", "soil_type": "Loamy"},
    "Raichur": {"region": "North Karnataka", "soil_type": "Sandy"},
    "Ramanagara": {"region": "South Karnataka", "soil_type": "Loamy"},
    "Shivamogga": {"region": "Malnad", "soil_type": "Loamy"},
    "Tumakuru": {"region": "South Karnataka", "soil_type": "Sandy"},
    "Udupi": {"region": "Coastal Karnataka", "soil_type": "Laterite"},
    "Uttara Kannada": {"region": "Coastal Karnataka", "soil_type": "Alluvial"},
    "Vijayanagara": {"region": "North Karnataka", "soil_type": "Black"},
    "Vijayapura": {"region": "North Karnataka", "soil_type": "Black"},
    "Yadgir": {"region": "North Karnataka", "soil_type": "Black"},
}

DISTRICT_ALIASES = {
    "bagalkot": "Bagalkote",
    "koppal": "Koppala",
    "chamarajanagar": "Chamarajanagara",
    "bangalore urban": "Bengaluru Urban",
    "bangalore rural": "Bengaluru Rural",
    "mysore": "Mysuru",
    "belgaum": "Belagavi",
    "gulbarga": "Kalaburagi",
    "bellary": "Ballari",
    "bijapur": "Vijayapura",
    "tumkur": "Tumakuru",
    "shimoga": "Shivamogga",
    "mangalore": "Dakshina Kannada",
    "chikmagalur": "Chikkamagaluru",
}

SEASON_ALIASES = {
    "summer": "Zaid",
    "zaid": "Zaid",
    "kharif": "Kharif",
    "rabi": "Rabi",
}

SOIL_CLASSES = ("Alluvial", "Black", "Laterite", "Loamy", "Red", "Sandy")


def normalize_district(raw_district: str | None) -> str:
    cleaned = str(raw_district or "").strip()
    if not cleaned:
        return "Raichur"
    lowered = cleaned.lower()
    if lowered in DISTRICT_ALIASES:
        return DISTRICT_ALIASES[lowered]
    for candidate in DISTRICT_META:
        if candidate.lower() == lowered:
            return candidate
    return "Raichur"


def normalize_season(raw_season: str | None) -> str:
    lowered = str(raw_season or "").strip().lower()
    return SEASON_ALIASES.get(lowered, "Kharif")


def normalize_soil_type(raw_soil: str | None, district: str) -> str:
    cleaned = str(raw_soil or "").strip()
    if cleaned:
        lowered = cleaned.lower()
        for option in SOIL_CLASSES:
            if option.lower() in lowered:
                return option
    return DISTRICT_META.get(district, {}).get("soil_type", "Loamy")


def normalize_prediction_inputs(values: dict[str, Any]) -> dict[str, Any]:
    district = normalize_district(values.get("district"))
    season = normalize_season(values.get("season"))
    soil_type = normalize_soil_type(values.get("soil_type"), district)
    region = str(values.get("region") or "").strip() or DISTRICT_META.get(district, {}).get("region", "North Karnataka")

    normalized: dict[str, Any] = {name: float(values[name]) for name in NUMERIC_FEATURES}
    normalized["soil_type"] = soil_type
    normalized["season"] = season
    normalized["district"] = district
    normalized["region"] = region
    return normalized


def load_model_bundle(model_path: Path = MODEL_PATH) -> dict[str, Any]:
    if not model_path.is_file():
        raise FileNotFoundError(
            f"Trained crop model was not found at {model_path}. Run train_model.py first."
        )

    bundle = joblib.load(model_path)
    if not isinstance(bundle, dict) or not {"pipeline", "feature_names", "metadata"} <= bundle.keys():
        raise ValueError("Crop model file has an invalid format. Retrain the model.")
    if bundle["feature_names"] not in (FEATURES, NUMERIC_FEATURES):
        raise ValueError("Crop model feature order does not match the API. Retrain the model.")

    return bundle


def predict_top_three(bundle: dict[str, Any], values: dict[str, Any]) -> list[dict[str, Any]]:
    feature_names = bundle["feature_names"]
    normalized = normalize_prediction_inputs(values)
    features = pd.DataFrame(
        [[normalized[name] for name in feature_names]],
        columns=feature_names,
    )
    pipeline = bundle["pipeline"]
    scores = pipeline.predict_proba(features)[0]
    classifier = pipeline.named_steps["classifier"]
    top_indexes = scores.argsort()[::-1][:3]

    return [
        {
            "crop": str(classifier.classes_[index]),
            "score": round(float(scores[index]), 6),
            "score_percent": round(float(scores[index]) * 100, 2),
        }
        for index in top_indexes
    ]
