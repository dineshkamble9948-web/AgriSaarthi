import gc
import json
import logging
import math
import os
from pathlib import Path
from typing import Any, Dict

import numpy as np
from PIL import Image, ImageOps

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


def assess_plant_leaf_likelihood(image: Image.Image) -> Dict[str, Any]:
    """
    Lightweight, offline visual pre-screen to reject obvious non-plant objects
    (e.g., water bottles, classroom desks, walls, screens, faces) before a
    closed-set PlantVillage classifier forces them into a 38-class disease label.
    """
    resized = image.convert("RGB").resize((224, 224))
    rgb = np.asarray(resized, dtype=np.int16)
    hsv = np.asarray(resized.convert("HSV"), dtype=np.uint8)

    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    h, s, v = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]

    # PIL HSV hue is 0..255 (mapping 0..360 deg).
    # Natural chlorophyll greens: ~45..170 deg -> H in [32, 120]
    green_mask = (h >= 32) & (h <= 120) & (s >= 28) & (v >= 25) & (g > r + 6) & (g > b + 6)
    # Chlorotic yellow / necrotic brown leaf regions: ~11..60 deg -> H in [8, 42]
    warm_leaf_mask = (h >= 8) & (h <= 42) & (s >= 42) & (v >= 30) & (r > b + 12)
    leaf_mask = green_mask | warm_leaf_mask

    # Artificial cool/blue/violet objects (bottle caps, labels, plastics, screens, denim)
    cool_non_plant_mask = (h >= 125) & (h <= 225) & (s >= 40) & (b > g + 8)
    # Neutral white/grey/black/specular glare
    neutral_mask = (s < 28) | ((v > 235) & (s < 42))

    # Center 60% crop (subject region)
    y0, y1 = 45, 179
    x0, x1 = 45, 179
    center_green_ratio = float(np.mean(green_mask[y0:y1, x0:x1]))
    center_leaf_ratio = float(np.mean(leaf_mask[y0:y1, x0:x1]))

    green_ratio = float(np.mean(green_mask))
    leaf_tone_ratio = float(np.mean(leaf_mask))
    cool_ratio = float(np.mean(cool_non_plant_mask))
    neutral_ratio = float(np.mean(neutral_mask))

    reason = None
    is_plant_leaf = True

    if green_ratio < 0.08 and center_green_ratio < 0.08 and leaf_tone_ratio < 0.22:
        is_plant_leaf = False
        reason = "Insufficient green or chlorotic plant foliage detected in the frame."
    elif cool_ratio > 0.20 and cool_ratio > green_ratio * 1.1:
        is_plant_leaf = False
        reason = "Image is dominated by non-plant cool/blue colours."
    elif neutral_ratio > 0.78 and center_green_ratio < 0.14:
        is_plant_leaf = False
        reason = "Image appears mostly neutral/plain background or glare with little centered leaf area."

    return {
        "is_plant_leaf": is_plant_leaf,
        "reason": reason,
        "green_percent": round(green_ratio * 100, 1),
        "center_green_percent": round(center_green_ratio * 100, 1),
        "leaf_tone_percent": round(leaf_tone_ratio * 100, 1),
        "non_plant_cool_percent": round(cool_ratio * 100, 1),
        "neutral_background_percent": round(neutral_ratio * 100, 1),
    }


def _extract_predicted_crop(label: str) -> str:
    parts = label.split(" with ")
    if len(parts) > 1:
        return parts[0].strip()
    if "healthy" in label.lower():
        return label.replace("Healthy", "").replace("Plant", "").strip()
    return label.split()[0]


def _check_crop_mismatch(selected_crop: str | None, predicted_crop: str) -> str | None:
    if not selected_crop:
        return None
    sel = selected_crop.strip().lower()
    if not sel or sel == "other":
        return None
    pred = predicted_crop.strip().lower()
    aliases = {
        "maize": {"corn", "corn (maize)", "maize"},
        "corn (maize)": {"corn", "corn (maize)", "maize"},
        "chilli": {"bell pepper", "pepper", "pepper, bell"},
        "pepper, bell": {"bell pepper", "pepper"},
    }
    if pred == sel or pred in aliases.get(sel, set()) or sel in pred or pred in sel:
        return None
    plantvillage_supported = {
        "apple", "blueberry", "cherry", "corn", "maize", "corn (maize)",
        "grape", "orange", "peach", "bell pepper", "pepper, bell",
        "potato", "raspberry", "soybean", "squash", "strawberry", "tomato",
    }
    if sel not in plantvillage_supported:
        return (
            f"Note: Pretrained PlantVillage MobileNetV2 does not include {selected_crop} classes "
            f"(image visually resembled {predicted_crop}). Confirm using the ICAR Symptom Matrix or RSK/KVK officer."
        )
    return (
        f"Selected crop is {selected_crop}, but image features resembled {predicted_crop}. "
        "Ensure the photo clearly shows the selected crop leaf."
    )


def predict_disease_mobilenet(image: Image.Image, selected_crop: str | None = None) -> Dict[str, Any]:
    leaf_check = assess_plant_leaf_likelihood(image)
    if not leaf_check["is_plant_leaf"]:
        warning_msg = (
            "No crop leaf detected in this image (non-plant object or unclear background). "
            "Please upload a close-up photograph of a crop leaf."
        )
        return {
            "mode": "non_leaf",
            "is_diagnosis": False,
            "is_plant_leaf": False,
            "prediction": None,
            "disease_name": None,
            "crop": selected_crop or "Unknown",
            "confidence": None,
            "confidence_percent": None,
            "top_predictions": [],
            "symptoms": [leaf_check["reason"] or "Non-leaf object detected."],
            "recommendation": "Capture a close-up photo of the affected leaf filling most of the frame, or use the Symptom Diagnostic Matrix.",
            "warning": warning_msg,
            "leaf_validation": leaf_check,
            "model_architecture": "MobileNetV2 (PlantVillage Pretrained) + Leaf Pre-Screen",
            "prediction_source": "non_leaf_rejected",
            "source": "non_leaf_rejected",
        }

    model = load_disease_model()
    if model is None or _torch is None or _transform is None:
        raise RuntimeError("MobileNetV2 disease model is not loaded.")

    rgb_image = image.convert("RGB")
    tensor = _transform(rgb_image).unsqueeze(0)
    mirrored_tensor = _transform(ImageOps.mirror(rgb_image)).unsqueeze(0)

    with _torch.no_grad():
        logits = model(tensor)
        probs = _torch.softmax(logits, dim=-1)[0]
        top3_prob, top3_idx = _torch.topk(probs, 3)

        flip_probs = _torch.softmax(model(mirrored_tensor), dim=-1)[0]
        flip_top_idx = int(_torch.argmax(flip_probs).item())

    norm_entropy = float(
        -(probs * _torch.log(probs.clamp_min(1e-9))).sum().item() / math.log(max(len(probs), 2))
    )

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
    primary_idx = int(top3_idx[0].item())
    flip_agrees = flip_top_idx == primary_idx
    margin = primary["score"] - (top_predictions[1]["score"] if len(top_predictions) > 1 else 0.0)

    # Reject high-entropy or unstable OOD inputs rather than reporting overconfident fake guesses
    if norm_entropy > 0.58 or (primary["score"] < 0.50 and not flip_agrees):
        warning_msg = (
            "Uncertain / out-of-distribution image: could not reliably identify a crop leaf disease. "
            "Please upload a clearer close-up leaf photo or consult an RSK/KVK officer."
        )
        return {
            "mode": "uncertain",
            "is_diagnosis": False,
            "is_plant_leaf": True,
            "prediction": None,
            "disease_name": None,
            "crop": selected_crop or "Unknown",
            "confidence": None,
            "confidence_percent": None,
            "top_predictions": [],
            "symptoms": ["Visual features were ambiguous across multiple unrelated classes."],
            "recommendation": "Use the Symptom Diagnostic Matrix or upload a clear, well-lit leaf photograph.",
            "warning": warning_msg,
            "leaf_validation": leaf_check,
            "uncertainty": {
                "normalized_entropy": round(norm_entropy, 3),
                "top_margin": round(margin, 3),
                "flip_consistent": flip_agrees,
            },
            "model_architecture": "MobileNetV2 (PlantVillage Pretrained)",
            "prediction_source": "uncertain_rejected",
            "source": "uncertain_rejected",
        }

    primary_label = primary["class"]
    is_healthy = "healthy" in primary_label.lower()
    crop_name = _extract_predicted_crop(primary_label)
    crop_mismatch_warning = _check_crop_mismatch(selected_crop, crop_name)
    guidance = get_guidance(primary_label)

    return {
        "mode": "model",
        "is_diagnosis": True,
        "is_plant_leaf": True,
        "prediction": primary_label,
        "crop": crop_name,
        "is_healthy": is_healthy,
        "confidence": primary["score"],
        "confidence_percent": primary["score_percent"],
        "top_predictions": top_predictions,
        "symptoms": guidance["symptoms"],
        "recommendation": guidance["recommendation"],
        "crop_mismatch_warning": crop_mismatch_warning,
        "leaf_validation": leaf_check,
        "model_architecture": "MobileNetV2 (PlantVillage Pretrained)",
        "classes_count": len(_id2label),
        "prediction_source": "mobilenet_v2_deep_learning",
        "source": "mobilenet_v2_deep_learning"
    }
