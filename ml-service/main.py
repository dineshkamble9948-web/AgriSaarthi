from __future__ import annotations

import hmac
import io
import json
import logging
import os
from pathlib import Path
from typing import Any

import numpy as np
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field
from PIL import Image, ImageOps

from model_utils import (
    FEATURES,
    MODEL_PATH as CROP_MODEL_PATH,
    load_model_bundle,
    predict_top_three,
)
from disease_detection import (
    assess_plant_leaf_likelihood,
    is_disease_model_available,
    is_disease_model_files_present,
    is_disease_model_loaded,
    load_disease_model,
    predict_disease_mobilenet,
)
from karnataka_engine import (
    list_karnataka_districts,
    list_karnataka_taluks,
    get_regional_soil_profile,
    get_regional_rainfall,
    enhance_crop_recommendation,
)

logger = logging.getLogger(__name__)

app = FastAPI(
    title="AgriSaarthi ML Service",
    description="AI and ML services for smart agriculture",
    version="1.1.0",
)

def get_allowed_origins() -> list[str]:
    raw = os.getenv("ML_ALLOWED_ORIGINS", "")
    parsed = [origin.strip() for origin in raw.split(",") if origin.strip()]
    if parsed:
        return parsed
    if os.getenv("ENV", "").strip().lower() == "production":
        return []
    return [
        "http://localhost:5000",
        "http://127.0.0.1:5000",
        "http://localhost:5173",
    ]


def verify_internal_token(
    x_internal_token: str | None = Header(default=None, alias="X-Internal-Token")
) -> None:
    is_prod = os.getenv("ENV", "").strip().lower() == "production"
    expected_token = os.getenv("ML_INTERNAL_TOKEN", "").strip()

    if not is_prod and not expected_token:
        return

    if not expected_token or not x_internal_token:
        raise HTTPException(
            status_code=401,
            detail="Unauthorized: missing or invalid X-Internal-Token.",
        )

    if not hmac.compare_digest(x_internal_token, expected_token):
        raise HTTPException(
            status_code=401,
            detail="Unauthorized: missing or invalid X-Internal-Token.",
        )


app.add_middleware(
    CORSMiddleware,
    allow_origins=get_allowed_origins(),
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "X-Internal-Token"],
)

MODEL_PATH = os.getenv("MODEL_PATH")
MODEL_AVAILABLE = bool(MODEL_PATH and os.path.exists(MODEL_PATH))
MODEL_NAME = os.path.basename(MODEL_PATH) if MODEL_PATH else "No trained model checkpoint configured"
_crop_model_bundle: dict[str, Any] | None = None

INPUT_RANGES = {
    "N": {"minimum": 0, "maximum": 400},
    "P": {"minimum": 0, "maximum": 200},
    "K": {"minimum": 0, "maximum": 300},
    "temperature": {"minimum": -10, "maximum": 60},
    "humidity": {"minimum": 0, "maximum": 100},
    "ph": {"minimum": 0, "maximum": 14},
    "rainfall": {"minimum": 0, "maximum": 5000},
}


class CropRecommendationRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    n: float = Field(alias="N", ge=0, le=400)
    p: float = Field(alias="P", ge=0, le=200)
    k: float = Field(alias="K", ge=0, le=300)
    temperature: float = Field(ge=-10, le=60)
    humidity: float = Field(ge=0, le=100)
    ph: float = Field(ge=0, le=14)
    rainfall: float = Field(ge=0, le=5000)
    soil_type: str | None = None
    season: str | None = None
    district: str | None = None
    region: str | None = None
    taluk: str | None = None
    is_actual_soil_test: bool = False


def _get_crop_model() -> dict[str, Any]:
    global _crop_model_bundle

    if _crop_model_bundle is None:
        try:
            _crop_model_bundle = load_model_bundle(CROP_MODEL_PATH)
        except FileNotFoundError as error:
            raise HTTPException(status_code=503, detail="Crop model is not trained yet.") from error
        except (OSError, ValueError, KeyError) as error:
            logger.exception("Could not load crop recommendation model")
            raise HTTPException(status_code=500, detail="Crop model could not be loaded.") from error

    return _crop_model_bundle


def _image_to_rgb(image_bytes: bytes) -> Image.Image:
    image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    return ImageOps.exif_transpose(image)


def _heuristic_prediction(image: Image.Image) -> dict[str, Any]:
    rgb = np.array(image)
    r = float(np.mean(rgb[:, :, 0]))
    g = float(np.mean(rgb[:, :, 1]))
    b = float(np.mean(rgb[:, :, 2]))
    brightness = float(np.mean(np.mean(rgb, axis=2)))
    green_ratio = float(np.mean(rgb[:, :, 1] > 100))

    if green_ratio > 0.55 and brightness > 115:
        observation = "Predominantly green surface pixels observed"
        symptoms = ["Leaf colour appears mostly green; visual colour alone cannot rule out disease."]
    elif b > 140 and g < 130:
        observation = "Pale or cool-tinted surface pixels observed"
        symptoms = ["Colour balance appears pale; visual colour alone cannot diagnose nutrient or pathogen stress."]
    elif r > 135 and g < 110:
        observation = "Reddish-brown surface pixels observed"
        symptoms = ["Darker warm/brown patches present; laboratory or field officer inspection is required."]
    else:
        observation = "Mixed surface colour profile observed"
        symptoms = ["Inconclusive surface colour check."]

    warning_msg = (
        "Model unavailable: this is a rough colour check, not a diagnosis. "
        "Consult the nearest RSK/KVK officer."
    )

    return {
        "mode": "heuristic",
        "is_diagnosis": False,
        "prediction": None,
        "disease_name": None,
        "confidence": None,
        "confidence_percent": None,
        "color_observation": observation,
        "crop": "General crop",
        "symptoms": symptoms,
        "recommendation": "Use the Symptom Diagnostic Matrix or consult your nearest RSK/KVK agricultural officer before applying any treatment.",
        "warning": warning_msg,
        "prediction_source": "heuristic_fallback",
        "model_loaded": False,
        "model_name": "Heuristic Colour Check (PyTorch model unavailable)",
        "status": warning_msg,
        "channels": {"mean_r": round(r, 2), "mean_g": round(g, 2), "mean_b": round(b, 2), "brightness": round(brightness, 2)},
    }


@app.get("/", dependencies=[Depends(verify_internal_token)])
def home() -> dict[str, Any]:
    return {
        "message": "Welcome to AgriSaarthi ML Service",
        "status": "Running",
        "crop_model_loaded": CROP_MODEL_PATH.is_file(),
        "disease_model_loaded": is_disease_model_loaded(),
        "disease_model_files_present": is_disease_model_files_present(),
        "disease_model_architecture": "MobileNetV2 (PlantVillage 38 Classes)" if is_disease_model_available() else "Heuristic Fallback",
    }


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "success": True,
        "service": "ML Service",
        "message": "Python ML service is working",
        "crop_model_loaded": CROP_MODEL_PATH.is_file(),
        "disease_model_loaded": is_disease_model_loaded(),
        "disease_model_files_present": is_disease_model_files_present(),
        "disease_model_name": "MobileNetV2 PlantVillage Pretrained" if is_disease_model_loaded() else "Lazy / Heuristic Fallback",
    }


@app.get("/model-info", dependencies=[Depends(verify_internal_token)])
def model_info() -> dict[str, Any]:
    metadata_path = Path(__file__).resolve().parent / "model_metadata.json"
    if metadata_path.is_file():
        metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    else:
        bundle = _get_crop_model()
        metadata = bundle["metadata"]

    disease_cfg_path = Path(__file__).resolve().parent / "disease_model" / "config.json"
    disease_classes: list[str] = []
    if disease_cfg_path.is_file():
        d_cfg = json.loads(disease_cfg_path.read_text(encoding="utf-8"))
        id2label = d_cfg.get("id2label", {})
        disease_classes = [id2label[k] for k in sorted(id2label.keys(), key=lambda x: int(x))]

    metrics = metadata.get("metrics", {})
    return {
        "success": True,
        "model_type": metadata.get("model_type"),
        "training_date": metadata.get("trained_at_utc"),
        "evaluation_protocol": metadata.get("evaluation_protocol")
        or metrics.get("evaluation_protocol")
        or f"in-distribution accuracy on {metadata.get('dataset', {}).get('source_file', 'dataset')} (random stratified split)",
        "accuracy": metrics.get("accuracy"),
        "in_distribution_accuracy": metrics.get("in_distribution_accuracy", metrics.get("accuracy")),
        "f1": metrics.get("f1_weighted"),
        "cv_folds": metrics.get("cv_folds"),
        "cv_accuracy_mean": metrics.get("cv_accuracy_mean"),
        "cv_accuracy_std": metrics.get("cv_accuracy_std"),
        "cv_f1_weighted_mean": metrics.get("cv_f1_weighted_mean"),
        "cv_f1_weighted_std": metrics.get("cv_f1_weighted_std"),
        "cv_accuracy_summary": metrics.get("cv_accuracy_summary"),
        "class_list": metadata.get("class_names", []),
        "dataset_name": metadata.get("dataset", {}).get("source_file"),
        "limitations": metadata.get("limitations"),
        "artifacts": metadata.get("artifacts"),
        "features": FEATURES,
        "input_parameters": INPUT_RANGES,
        "supported_crops": metadata.get("class_names", []),
        "training": {
            "trained_at_utc": metadata.get("trained_at_utc"),
            "train_rows": metadata.get("train_rows"),
            "test_rows": metadata.get("test_rows"),
            "dataset": metadata.get("dataset"),
        },
        "evaluation": {
            name: metrics.get(name)
            for name in (
                "evaluation_protocol",
                "accuracy",
                "in_distribution_accuracy",
                "precision_weighted",
                "recall_weighted",
                "f1_weighted",
                "cv_folds",
                "cv_accuracy_mean",
                "cv_accuracy_std",
                "cv_f1_weighted_mean",
                "cv_f1_weighted_std",
                "cv_accuracy_summary",
                "per_class_metrics",
                "confusion_matrix",
                "confusion_matrix_labels",
            )
        },
        "disease_model_loaded": is_disease_model_loaded(),
        "disease_model": {
            "model_type": "MobileNetV2ForImageClassification" if is_disease_model_available() else "HeuristicColorFallback",
            "available": is_disease_model_available(),
            "loaded": is_disease_model_loaded(),
            "files_present": is_disease_model_files_present(),
            "dataset_name": "PlantVillage (38 classes)",
            "class_count": len(disease_classes),
            "class_list": disease_classes,
            "note": "Pretrained HuggingFace MobileNetV2 weights loaded lazily on first disease inference request when runtime memory permits."
        },
        "feature_importance": metadata.get("feature_importance"),
        "score_note": metadata.get("score_note"),
        "advisory_disclaimer": "ML predictions are advisory decision support tools. Confirm soil parameters via laboratory testing and plant diseases via local RSK/KVK agricultural officer inspection."
    }


@app.get("/karnataka/districts", dependencies=[Depends(verify_internal_token)])
def get_karnataka_districts() -> dict[str, Any]:
    districts = list_karnataka_districts()
    return {"success": True, "state": "Karnataka", "districts": districts, "count": len(districts)}


@app.get("/karnataka/taluks", dependencies=[Depends(verify_internal_token)])
def get_karnataka_taluks(district: str) -> dict[str, Any]:
    taluks = list_karnataka_taluks(district)
    return {"success": True, "district": district, "taluks": taluks, "count": len(taluks)}


@app.get("/karnataka/soil", dependencies=[Depends(verify_internal_token)])
def get_karnataka_soil(district: str, taluk: str | None = None) -> dict[str, Any]:
    soil_profile = get_regional_soil_profile(district, taluk)
    return {"success": True, "soil_profile": soil_profile}


@app.get("/karnataka/rainfall", dependencies=[Depends(verify_internal_token)])
def get_karnataka_rainfall(district: str, taluk: str | None = None) -> dict[str, Any]:
    rainfall_profile = get_regional_rainfall(district, taluk)
    return {"success": True, "rainfall_profile": rainfall_profile}


@app.post("/recommend", dependencies=[Depends(verify_internal_token)])
def recommend(request: CropRecommendationRequest) -> dict[str, Any]:
    bundle = _get_crop_model()
    features = request.model_dump(by_alias=True)
    raw_recommendations = predict_top_three(bundle, features)

    if request.district:
        enhanced = enhance_crop_recommendation(
            ml_recommendations=raw_recommendations,
            district=request.district,
            taluk=request.taluk,
            season=request.season,
            user_inputs=features,
            is_actual_soil_test=request.is_actual_soil_test,
        )
        return {
            "success": True,
            "recommendations": raw_recommendations,
            "enhanced_recommendations": enhanced["top_three_recommendations"],
            "location": enhanced["location"],
            "selected_season": enhanced["selected_season"],
            "regional_soil_profile": enhanced["regional_soil_profile"],
            "regional_rainfall_profile": enhanced["regional_rainfall_profile"],
            "soil_health_deficiencies": enhanced["soil_health_deficiencies"],
            "soil_management_suggestions": enhanced["soil_management_suggestions"],
            "score_note": bundle["metadata"]["score_note"],
        }

    return {
        "success": True,
        "recommendations": raw_recommendations,
        "score_note": bundle["metadata"]["score_note"],
    }


@app.post("/predict-disease", dependencies=[Depends(verify_internal_token)])
async def predict_disease(
    file: UploadFile = File(...),
    crop: str | None = Form(default=None),
) -> dict[str, Any]:
    if not file.filename:
        raise HTTPException(status_code=400, detail="A valid image file is required.")

    content_type = file.content_type or ""
    if not content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image files are supported.")

    try:
        image_bytes = await file.read()
        if len(image_bytes) == 0:
            raise ValueError("Uploaded file is empty.")

        image = _image_to_rgb(image_bytes)

        leaf_check = assess_plant_leaf_likelihood(image)
        if not leaf_check["is_plant_leaf"]:
            warning_msg = (
                "No crop leaf detected in this image (non-plant object or unclear background). "
                "Please upload a close-up photograph of a crop leaf."
            )
            return {
                "success": True,
                "mode": "non_leaf",
                "is_diagnosis": False,
                "is_plant_leaf": False,
                "warning": warning_msg,
                "image_name": file.filename,
                "prediction": {
                    "mode": "non_leaf",
                    "is_diagnosis": False,
                    "is_plant_leaf": False,
                    "prediction": None,
                    "disease_name": None,
                    "crop": crop or "Unknown",
                    "confidence": None,
                    "confidence_percent": None,
                    "top_predictions": [],
                    "symptoms": [leaf_check["reason"] or "Non-leaf object detected."],
                    "recommendation": "Upload a clear close-up crop leaf photo or use the Symptom Diagnostic Matrix.",
                    "warning": warning_msg,
                    "leaf_validation": leaf_check,
                    "prediction_source": "non_leaf_rejected",
                },
                "model_status": {
                    "available": is_disease_model_available(),
                    "loaded": is_disease_model_loaded(),
                    "name": "Leaf Visual Pre-Screen",
                    "note": warning_msg,
                },
            }

        if is_disease_model_available() and load_disease_model() is not None:
            try:
                try:
                    prediction = predict_disease_mobilenet(image, selected_crop=crop)
                except TypeError:
                    prediction = predict_disease_mobilenet(image)
                mode = prediction.get("mode", "model")
                is_diag = bool(prediction.get("is_diagnosis", mode == "model"))
                return {
                    "success": True,
                    "mode": mode,
                    "is_diagnosis": is_diag,
                    "is_plant_leaf": prediction.get("is_plant_leaf", True),
                    **({"warning": prediction["warning"]} if prediction.get("warning") else {}),
                    "image_name": file.filename,
                    "prediction": prediction,
                    "model_status": {
                        "available": True,
                        "loaded": True,
                        "name": "MobileNetV2 (PlantVillage Pretrained)",
                        "note": prediction.get("warning") or "Classified using MobileNetV2 across 38 crop disease & healthy conditions.",
                    },
                }
            except (MemoryError, RuntimeError):
                logger.warning("MobileNetV2 inference failed at runtime; falling back to rough colour heuristic.")

        prediction = _heuristic_prediction(image)
        return {
            "success": True,
            "mode": "heuristic",
            "is_diagnosis": False,
            "is_plant_leaf": True,
            "warning": prediction["warning"],
            "image_name": file.filename,
            "prediction": prediction,
            "model_status": {
                "available": False,
                "loaded": False,
                "name": "Heuristic Colour Check",
                "note": prediction["warning"],
            },
        }
    except Exception as exc:  # pragma: no cover - defensive path
        raise HTTPException(status_code=400, detail=f"Image processing failed: {exc}") from exc
