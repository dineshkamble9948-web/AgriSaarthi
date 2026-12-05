import io
import unittest
from fastapi.testclient import TestClient
from PIL import Image

from main import app

client = TestClient(app)


class ApiValidationTests(unittest.TestCase):
    def test_model_info_exposes_metrics_and_advisory_disclaimer(self):
        response = client.get("/model-info")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertIn("model_type", payload)
        self.assertIn("training_date", payload)
        self.assertIn("accuracy", payload)
        self.assertIn("f1", payload)
        self.assertIn("class_list", payload)
        self.assertIn("dataset_name", payload)
        self.assertIn("disease_model", payload)
        self.assertIn("advisory", payload.get("advisory_disclaimer", "").lower())

    def test_predict_disease_rejects_missing_file(self):
        response = client.post("/predict-disease", data={"crop": "Rice"})
        self.assertEqual(response.status_code, 422)

    def test_predict_disease_rejects_spoofed_non_image_bytes(self):
        response = client.post(
            "/predict-disease",
            files={"file": ("payload.jpg", b"not-a-valid-image-stream", "image/jpeg")},
        )
        self.assertEqual(response.status_code, 400)

    def test_predict_disease_accepts_valid_png_upload(self):
        buf = io.BytesIO()
        img = Image.new("RGB", (64, 64), color=(34, 139, 34))
        img.save(buf, format="PNG")
        buf.seek(0)
        response = client.post(
            "/predict-disease",
            files={"file": ("leaf.png", buf.read(), "image/png")},
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["success"])


if __name__ == "__main__":
    unittest.main()
