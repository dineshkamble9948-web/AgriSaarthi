import gc
import json
import logging
import os
from pathlib import Path
from typing import Any, Dict

from PIL import Image

logger = logging.getLogger(__name__)

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "disease_model" / "pytorch_model.bin"
CONFIG_PATH = BASE_DIR / "disease_model" / "config.json"

# Agricultural guidance dictionary for the 38 PlantVillage classes
DISEASE_GUIDANCE: Dict[str, Dict[str, Any]] = {
    "Late Blight": {
        "symptoms": [
            "Water-soaked dark lesions on leaf tips or margins.",
            "White fungal growth on leaf undersides during humid conditions.",
            "Rapid browning and wilting of plant tissue."
        ],
        "recommendation": "Isolate affected crops immediately. Apply copper-based or Mancozeb fungicides. Avoid overhead watering to reduce canopy humidity."
    },
    "Early Blight": {
        "symptoms": [
            "Concentric rings ('target spots') on older lower leaves.",
            "Yellow halo surrounding brown necrotic lesions.",
            "Premature defoliation starting from the bottom up."
        ],
        "recommendation": "Prune infected lower foliage. Ensure 3-year crop rotation. Apply chlorothalonil or bio-fungicide (Trichoderma viride)."
    },
    "Black Rot": {
        "symptoms": [
            "Yellow V-shaped lesions along leaf margins.",
            "Darkened leaf veins turning black.",
            "Wilting and progressive leaf drop."
        ],
        "recommendation": "Remove and destroy infected plant debris. Treat with copper hydroxide sprays. Use certified disease-free seeds in future plantings."
    },
    "Powdery Mildew": {
        "symptoms": [
            "White to greyish talcum-like powdery spots on leaf surfaces.",
            "Leaves may curl upward, turn yellow, and dry out.",
            "Reduced photosynthesis and stunted new shoots."
        ],
        "recommendation": "Apply wettable sulfur or neem oil (0.5%) spray during evening hours. Improve plant spacing to enhance airflow."
    },
    "Common Rust": {
        "symptoms": [
            "Reddish-brown to golden pustules scattered on upper and lower leaf surfaces.",
            "Pustules rupture releasing powdery spores when touched."
        ],
        "recommendation": "Plant rust-resistant hybrid varieties. Apply triazole or strobilurin-based foliar fungicides if infection exceeds threshold."
    },
    "Bacterial Spot": {
        "symptoms": [
            "Small water-soaked circular spots with dark brown centers.",
            "Greasy appearance on leaf undersides.",
            "Spots may coalesce into irregular dead patches."
        ],
        "recommendation": "Avoid working in fields when foliage is wet. Spray copper bactericides mixed with Mancozeb for enhanced bacterial control."
    },
    "Leaf Scorch": {
        "symptoms": [
            "Irregular purplish to dark-brown spots with pale centers.",
            "Leaf margins appear burnt and curled."
        ],
        "recommendation": "Maintain adequate soil moisture. Apply preventive broad-spectrum fungicides after harvest or at first sign of runner development."
    },
    "Healthy": {
        "symptoms": [
            "Vibrant uniform coloration with intact cellular margins.",
            "No visible fungal pustules, bacterial lesions, or viral mottling."
        ],
        "recommendation": "Leaf is in healthy condition! Maintain balanced NPK nutrition and continue regular scouting for early pest or disease pressure."
    }
}

_torch = None
_models = None
_transforms = None
_transform = None
_model = None
_id2label: Dict[str, str] = {}
_load_attempted = False
_load_failed = False
_load_error_logged = False


def _reset_disease_model_state() -> None:
    """Reset lazy loader state (intended for unit tests)."""
    global _torch, _models, _transforms, _transform, _model, _id2label
    global _load_attempted, _load_failed, _load_error_logged
    _torch = None
    _models = None
    _transforms = None
    _transform = None
    _model = None
    _id2label = {}
    _load_attempted = False
    _load_failed = False
    _load_error_logged = False


def _log_load_failure_once(message: str, exc: Exception | None = None) -> None:
    global _load_error_logged
    if not _load_error_logged:
        if exc is not None:
            logger.warning("%s: %s", message, exc)
        else:
            logger.warning("%s", message)
        _load_error_logged = True


def is_disease_model_files_present() -> bool:
    return bool(MODEL_PATH.exists() and CONFIG_PATH.exists())


def is_disease_model_loaded() -> bool:
    return bool(_model is not None)


def is_disease_model_available() -> bool:
    if os.getenv("DISABLE_TORCH_DISEASE_MODEL", "").strip().lower() == "true":
        return False
    if _load_failed:
        return False
    return is_disease_model_files_present()


def load_disease_model():
    """
    Lazily import PyTorch and load MobileNetV2 weights on the first prediction request.
    Safe for constrained 512 MB hosts: catches ImportError/MemoryError, logs once,
    and avoids loading weights during service startup.
    """
    global _torch, _models, _transforms, _transform, _model, _id2label
    global _load_attempted, _load_failed

    if _model is not None:
        return _model
    if _load_failed:
        return None
    if os.getenv("DISABLE_TORCH_DISEASE_MODEL", "").strip().lower() == "true":
        _load_attempted = True
        _load_failed = True
        _log_load_failure_once("PyTorch disease model disabled by DISABLE_TORCH_DISEASE_MODEL")
        return None
    if not is_disease_model_files_present():
        _load_attempted = True
        _load_failed = True
        _log_load_failure_once("MobileNetV2 disease model checkpoint files are not present")
        return None

    _load_attempted = True
    try:
        import torch
        import torchvision.models as models
        import torchvision.transforms as transforms

        if hasattr(torch, "set_num_threads"):
            torch.set_num_threads(1)

        with open(CONFIG_PATH, "r", encoding="utf-8") as f:
            config = json.load(f)
        _id2label = config.get("id2label", {})

        num_classes = len(_id2label) or 38
        model = models.mobilenet_v2(num_classes=num_classes)
        tv_state = model.state_dict()

        raw_sd = torch.load(MODEL_PATH, map_location="cpu", weights_only=True)
        remapped_sd = {tv_k: raw_sd[hf_k] for hf_k, tv_k in zip(raw_sd.keys(), tv_state.keys())}
        model.load_state_dict(remapped_sd)
        del raw_sd, remapped_sd
        model.eval()

        _torch = torch
        _models = models
        _transforms = transforms
        _transform = transforms.Compose([
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
        ])
        _model = model
        logger.info("MobileNetV2 Plant Disease model lazily loaded (%d classes).", num_classes)
        return _model
    except (ImportError, MemoryError, OSError, RuntimeError, Exception) as exc:
        _load_failed = True
        _model = None
        _transform = None
        gc.collect()
        _log_load_failure_once("PyTorch MobileNetV2 disease model unavailable; using rough colour heuristic", exc)
        return None


def get_guidance(label: str) -> Dict[str, Any]:
    for key, data in DISEASE_GUIDANCE.items():
        if key.lower() in label.lower():
            return data

    if "healthy" in label.lower():
        return DISEASE_GUIDANCE["Healthy"]

    return {
        "symptoms": ["Leaf shows discoloration or lesions consistent with crop stress."],
        "recommendation": "Isolate affected plants. Consult a local Krishi Vigyan Kendra (KVK) or extension officer for targeted field confirmation."
    }


def predict_disease_mobilenet(image: Image.Image) -> Dict[str, Any]:
    model = load_disease_model()
    if model is None or _torch is None or _transform is None:
        raise RuntimeError("MobileNetV2 disease model is not loaded.")

    rgb_image = image.convert("RGB")
    tensor = _transform(rgb_image).unsqueeze(0)

    with _torch.no_grad():
        logits = model(tensor)
        probs = _torch.softmax(logits, dim=-1)[0]
        top3_prob, top3_idx = _torch.topk(probs, 3)

    top_predictions = []
    for p, idx in zip(top3_prob, top3_idx):
        idx_str = str(idx.item())
        class_name = _id2label.get(idx_str, f"Class_{idx_str}")
        score = float(p.item())
        top_predictions.append({
            "class": class_name,
            "score": round(score, 4),
            "score_percent": round(score * 100, 2)
        })

    primary = top_predictions[0]
    primary_label = primary["class"]
    is_healthy = "healthy" in primary_label.lower()

    parts = primary_label.split(" with ")
    if len(parts) > 1:
        crop_name = parts[0].strip()
    elif "healthy" in primary_label.lower():
        crop_name = primary_label.replace("Healthy", "").replace("Plant", "").strip()
    else:
        crop_name = primary_label.split()[0]

    guidance = get_guidance(primary_label)

    return {
        "mode": "model",
        "is_diagnosis": True,
        "prediction": primary_label,
        "crop": crop_name,
        "is_healthy": is_healthy,
        "confidence": primary["score"],
        "confidence_percent": primary["score_percent"],
        "top_predictions": top_predictions,
        "symptoms": guidance["symptoms"],
        "recommendation": guidance["recommendation"],
        "model_architecture": "MobileNetV2 (PlantVillage Pretrained)",
        "classes_count": len(_id2label),
        "prediction_source": "mobilenet_v2_deep_learning",
        "source": "mobilenet_v2_deep_learning"
    }
