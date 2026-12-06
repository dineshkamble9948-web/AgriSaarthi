import contextlib
import io
import tempfile
import unittest
from pathlib import Path

import pandas as pd

from main import CropRecommendationRequest, model_info, recommend
from model_utils import FEATURES, load_model_bundle, predict_top_three
from train_model import DATASET_PATH, load_dataset, train_and_evaluate


class CropModelTests(unittest.TestCase):
    def test_dataset_has_expected_features_and_labels(self):
        features, labels, summary = load_dataset(DATASET_PATH)

        self.assertEqual(list(features.columns), FEATURES)
        self.assertEqual(summary["usable_rows"], 21960)
        self.assertEqual(summary["crop_count"], 39)
        self.assertEqual(summary["district_count"], 31)
        self.assertEqual(summary["duplicate_rows_removed"], 0)
        self.assertEqual(summary["missing_feature_values_imputed"], 0)
        self.assertEqual(labels.nunique(), 39)

    def test_trained_model_returns_three_ranked_predictions_and_api_metadata(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            model_path = Path(temp_dir) / "crop_model.pkl"
            metadata_path = Path(temp_dir) / "model_metadata.json"
            with contextlib.redirect_stdout(io.StringIO()):
                metadata = train_and_evaluate(
                    dataset_path=DATASET_PATH,
                    model_path=model_path,
                    metadata_path=metadata_path,
                    n_estimators=20,
                )

            bundle = load_model_bundle(model_path)
            sample = {
                "N": 210,
                "P": 42,
                "K": 100,
                "temperature": 27.5,
                "humidity": 65.0,
                "ph": 6.6,
                "rainfall": 450.0,
                "district": "Raichur",
                "season": "Kharif",
            }
            predictions = predict_top_three(bundle, sample)

            self.assertEqual(len(predictions), 3)
            self.assertEqual(len({item["crop"] for item in predictions}), 3)
            self.assertTrue(all(0 <= item["score"] <= 1 for item in predictions))
            self.assertGreaterEqual(predictions[0]["score"], predictions[1]["score"])
            self.assertIn("accuracy", metadata["metrics"])
            self.assertIn("cv_accuracy_mean", metadata["metrics"])
            self.assertIn("cv_accuracy_std", metadata["metrics"])
            self.assertEqual(metadata["metrics"]["cv_folds"], 5)
            self.assertIn("per_class_metrics", metadata["metrics"])
            self.assertEqual(len(metadata["metrics"]["per_class_metrics"]), 39)
            self.assertIn("limitations", metadata)
            self.assertTrue((Path(temp_dir) / "artifacts" / "confusion_matrix.png").is_file())
            self.assertTrue((Path(temp_dir) / "artifacts" / "confusion_matrix.json").is_file())
            self.assertEqual(len(metadata["metrics"]["confusion_matrix"]), 39)

            import main

            previous_bundle = main._crop_model_bundle
            try:
                main._crop_model_bundle = bundle
                api_result = recommend(CropRecommendationRequest(**sample))
                info_result = model_info()
            finally:
                main._crop_model_bundle = previous_bundle

            self.assertTrue(api_result["success"])
            self.assertEqual(len(api_result["recommendations"]), 3)
            self.assertEqual(len(info_result["class_list"]), 39)
            self.assertIn("in-distribution", info_result["evaluation_protocol"].lower())
            self.assertIn("limitations", info_result)
            self.assertIn("cv_accuracy_mean", info_result)

    def test_karnataka_engine_filters_non_typical_temperate_crops(self):
        from karnataka_engine import enhance_crop_recommendation

        result = enhance_crop_recommendation(
            ml_recommendations=[
                {"crop": "apple", "score_percent": 95.0},
                {"crop": "cotton", "score_percent": 82.0},
                {"crop": "ragi", "score_percent": 75.0},
                {"crop": "pigeonpeas", "score_percent": 70.0},
            ],
            district="Raichur",
            season="Kharif",
        )
        returned = {r["crop"].lower() for r in result["top_three_recommendations"]}
        self.assertNotIn("apple", returned)
        self.assertTrue(result["whitelist_applied"])

    def test_invalid_api_values_are_rejected(self):
        with self.assertRaises(ValueError):
            CropRecommendationRequest(
                N=-1,
                P=42,
                K=43,
                temperature=20,
                humidity=80,
                ph=6.5,
                rainfall=200,
            )

    def test_dataset_cleaning_removes_duplicates_drops_missing_labels_and_keeps_imputable_features(self):
        rows = [
            {"N": 90, "P": 42, "K": 43, "temperature": 21, "humidity": 82, "ph": 6.5, "rainfall": 203, "label": "rice"},
            {"N": 90, "P": 42, "K": 43, "temperature": 21, "humidity": 82, "ph": 6.5, "rainfall": 203, "label": "rice"},
            {"N": None, "P": 40, "K": 40, "temperature": 20, "humidity": 70, "ph": 6, "rainfall": 180, "label": "rice"},
            {"N": 20, "P": 50, "K": 10, "temperature": 18, "humidity": 60, "ph": 7, "rainfall": 80, "label": "maize"},
            {"N": 30, "P": 55, "K": 15, "temperature": 19, "humidity": 65, "ph": 6.8, "rainfall": 90, "label": "maize"},
            {"N": 45, "P": 35, "K": 20, "temperature": 16, "humidity": 55, "ph": 6.7, "rainfall": 70, "label": "ragi"},
            {"N": 50, "P": 38, "K": 22, "temperature": 17, "humidity": 58, "ph": 6.9, "rainfall": 75, "label": "ragi"},
            {"N": 25, "P": 52, "K": 12, "temperature": 18, "humidity": 62, "ph": 6.9, "rainfall": 85, "label": None},
        ]

        with tempfile.TemporaryDirectory() as temp_dir:
            dataset_path = Path(temp_dir) / "small.csv"
            pd.DataFrame(rows).to_csv(dataset_path, index=False)
            features, labels, summary = load_dataset(dataset_path)

        self.assertEqual(len(features), 6)
        self.assertEqual(len(labels), 6)
        self.assertEqual(summary["duplicate_rows_removed"], 1)
        self.assertEqual(summary["rows_without_target_removed"], 1)
        self.assertEqual(summary["missing_feature_values_imputed"], 1)

    def test_model_bundle_rejects_wrong_feature_order(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            model_path = Path(temp_dir) / "invalid.pkl"
            import joblib

            joblib.dump(
                {"pipeline": None, "feature_names": list(reversed(FEATURES)), "metadata": {}},
                model_path,
            )
            with self.assertRaises(ValueError):
                load_model_bundle(model_path)


if __name__ == "__main__":
    unittest.main()
