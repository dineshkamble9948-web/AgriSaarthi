import io
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient
from PIL import Image

import main
from main import app, get_allowed_origins

client = TestClient(app)


def test_cors_does_not_allow_wildcard_or_credentials(monkeypatch):
    monkeypatch.delenv("ML_ALLOWED_ORIGINS", raising=False)
    monkeypatch.setenv("ENV", "production")
    assert get_allowed_origins() == []

    monkeypatch.setenv("ML_ALLOWED_ORIGINS", "https://api.agrisaarthi.in, https://admin.agrisaarthi.in")
    assert get_allowed_origins() == [
        "https://api.agrisaarthi.in",
        "https://admin.agrisaarthi.in",
    ]

    cors_middlewares = [m for m in app.user_middleware if m.cls is CORSMiddleware]
    assert len(cors_middlewares) == 1
    opts = cors_middlewares[0].kwargs
    assert "*" not in opts.get("allow_origins", [])
    assert opts.get("allow_credentials") is False


def test_internal_token_required_in_production_except_health_and_docs(monkeypatch):
    monkeypatch.setenv("ENV", "production")
    monkeypatch.setenv("ML_INTERNAL_TOKEN", "super-secret-ml-token-123")

    # Public routes stay accessible without token
    assert client.get("/health").status_code == 200
    assert client.get("/docs").status_code == 200

    # Protected routes return 401 when header missing or wrong
    assert client.get("/").status_code == 401
    assert client.get("/model-info").status_code == 401
    assert client.get("/model-info", headers={"X-Internal-Token": "wrong"}).status_code == 401
    assert client.get("/karnataka/districts").status_code == 401

    crop_payload = {
        "N": 80,
        "P": 40,
        "K": 40,
        "temperature": 26,
        "humidity": 75,
        "ph": 6.5,
        "rainfall": 700,
    }
    assert client.post("/recommend", json=crop_payload).status_code == 401

    buf = io.BytesIO()
    Image.new("RGB", (32, 32), color=(40, 140, 40)).save(buf, format="PNG")
    img_bytes = buf.getvalue()
    assert (
        client.post(
            "/predict-disease",
            files={"file": ("leaf.png", img_bytes, "image/png")},
        ).status_code
        == 401
    )

    # Valid X-Internal-Token yields 200
    headers = {"X-Internal-Token": "super-secret-ml-token-123"}
    assert client.get("/model-info", headers=headers).status_code == 200
    assert client.get("/karnataka/districts", headers=headers).status_code == 200
    assert client.post("/recommend", json=crop_payload, headers=headers).status_code == 200
    assert (
        client.post(
            "/predict-disease",
            files={"file": ("leaf.png", img_bytes, "image/png")},
            headers=headers,
        ).status_code
        == 200
    )


def test_production_fails_closed_if_ml_internal_token_unset(monkeypatch):
    monkeypatch.setenv("ENV", "production")
    monkeypatch.delenv("ML_INTERNAL_TOKEN", raising=False)
    assert client.get("/model-info").status_code == 401
    assert client.get("/health").status_code == 200
