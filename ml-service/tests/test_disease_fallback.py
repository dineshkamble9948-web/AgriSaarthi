import io
import logging
from fastapi.testclient import TestClient
from PIL import Image

import disease_detection
from main import app

client = TestClient(app)


def _sample_png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=(34, 139, 34)).save(buf, format="PNG")
    return buf.getvalue()


def test_disease_heuristic_mode_hides_diagnosis_and_confidence(monkeypatch):
    disease_detection._reset_disease_model_state()
    monkeypatch.setenv("DISABLE_TORCH_DISEASE_MODEL", "true")

    # /model-info exposes disease_model_loaded as False before/without loading torch
    info_resp = client.get("/model-info")
    assert info_resp.status_code == 200
    assert info_resp.json()["disease_model_loaded"] is False

    resp = client.post(
        "/predict-disease",
        files={"file": ("leaf.png", _sample_png_bytes(), "image/png")},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["mode"] == "heuristic"
    assert data["is_diagnosis"] is False
    pred = data["prediction"]
    assert pred["mode"] == "heuristic"
    assert pred["is_diagnosis"] is False
    assert pred["prediction"] is None
    assert pred["confidence"] is None
    assert pred["confidence_percent"] is None
    assert "RSK/KVK" in pred["warning"]


def test_disease_model_lazy_load_handles_memory_error_gracefully_and_logs_once(monkeypatch, caplog):
    disease_detection._reset_disease_model_state()
    monkeypatch.delenv("DISABLE_TORCH_DISEASE_MODEL", raising=False)

    orig_import = __import__

    def failing_import(name, *args, **kwargs):
        if name == "torch" or name.startswith("torch"):
            raise MemoryError("Simulated 512MB OOM during torch import")
        return orig_import(name, *args, **kwargs)

    monkeypatch.setattr("builtins.__import__", failing_import)

    with caplog.at_level(logging.WARNING):
        first = disease_detection.load_disease_model()
        second = disease_detection.load_disease_model()

    assert first is None
    assert second is None
    assert disease_detection.is_disease_model_loaded() is False
    warning_records = [r for r in caplog.records if "PyTorch MobileNetV2 disease model unavailable" in r.message]
    assert len(warning_records) == 1
    disease_detection._reset_disease_model_state()


def test_disease_model_mode_with_mocked_mobilenet(monkeypatch):
    disease_detection._reset_disease_model_state()
    monkeypatch.delenv("DISABLE_TORCH_DISEASE_MODEL", raising=False)

    monkeypatch.setattr("main.is_disease_model_available", lambda: True)
    monkeypatch.setattr("main.load_disease_model", lambda: object())
    monkeypatch.setattr(
        "main.predict_disease_mobilenet",
        lambda _img: {
            "mode": "model",
            "is_diagnosis": True,
            "prediction": "Tomato with Early Blight",
            "crop": "Tomato",
            "is_healthy": False,
            "confidence": 0.91,
            "confidence_percent": 91.0,
            "top_predictions": [{"class": "Tomato with Early Blight", "score": 0.91, "score_percent": 91.0}],
            "symptoms": ["Concentric rings"],
            "recommendation": "Prune lower foliage.",
            "model_architecture": "MobileNetV2 (PlantVillage Pretrained)",
            "prediction_source": "mobilenet_v2_deep_learning",
        },
    )

    resp = client.post(
        "/predict-disease",
        files={"file": ("leaf.png", _sample_png_bytes(), "image/png")},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["mode"] == "model"
    assert data["is_diagnosis"] is True
    assert data["prediction"]["prediction"] == "Tomato with Early Blight"
    assert data["prediction"]["confidence_percent"] == 91.0


def test_non_plant_bottle_image_is_rejected_without_fake_disease_confidence():
    from PIL import ImageDraw

    disease_detection._reset_disease_model_state()
    img = Image.new("RGB", (224, 224), color=(215, 215, 220))
    draw = ImageDraw.Draw(img)
    # Water bottle silhouette with blue cap and white label
    draw.rectangle([80, 40, 144, 205], fill=(165, 200, 225))
    draw.rectangle([98, 20, 126, 40], fill=(35, 90, 185))
    draw.rectangle([82, 100, 142, 145], fill=(245, 245, 245))
    buf = io.BytesIO()
    img.save(buf, format="PNG")

    resp = client.post(
        "/predict-disease",
        files={"file": ("bottle.png", buf.getvalue(), "image/png")},
        data={"crop": "Rice"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["mode"] == "non_leaf"
    assert data["is_diagnosis"] is False
    assert data["is_plant_leaf"] is False
    assert data["prediction"]["prediction"] is None
    assert data["prediction"]["confidence"] is None
    assert data["prediction"]["confidence_percent"] is None
    assert "No crop leaf detected" in data["warning"]
