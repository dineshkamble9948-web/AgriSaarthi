from __future__ import annotations

import argparse
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
import sklearn
from PIL import Image, ImageDraw
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import StratifiedKFold, cross_validate, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OrdinalEncoder

from model_utils import (
    CATEGORICAL_FEATURES,
    FEATURES,
    MODEL_PATH,
    NUMERIC_FEATURES,
    TARGET,
)


SERVICE_DIR = Path(__file__).resolve().parent
DATASET_PATH = Path(
    os.getenv(
        "CROP_DATASET_PATH",
        str(SERVICE_DIR / "dataset" / "karnataka_crop_dataset_V2.csv"),
    )
)
METADATA_PATH = SERVICE_DIR / "model_metadata.json"
ARTIFACTS_DIR = SERVICE_DIR / "artifacts"
RANDOM_STATE = 42
TEST_SIZE = 0.2
CV_FOLDS = 5

DEFAULT_CATEGORICAL_VALUES = {
    "soil_type": "Loamy",
    "season": "Kharif",
    "district": "Raichur",
    "region": "North Karnataka",
}

MODEL_LIMITATIONS = (
    "Dataset is semi-synthetic (modelled on agro-climatic guidelines, not field-trial validated across all Karnataka taluks); "
    "accuracy reflects an in-distribution random stratified split rather than multi-season field performance. "
    "Some classes (e.g. apple in external Kaggle Crop_recommendation.csv splits, or grapes and plantation/coastal crops like coconut, coffee, cardamom, and pepper) "
    "are not typical for most semi-arid Karnataka districts without local KVK/RSK validation."
)


def _render_confusion_matrix_png(
    cm: list[list[int]],
    labels: list[str],
    output_path: Path,
    title: str,
) -> None:
    """Render an interpretable confusion-matrix heatmap PNG using Pillow."""
    n = len(labels)
    cell = max(16, min(28, 720 // max(n, 1)))
    left_margin = 135
    top_margin = 65
    right_margin = 24
    bottom_margin = 95

    width = left_margin + n * cell + right_margin
    height = top_margin + n * cell + bottom_margin

    img = Image.new("RGB", (width, height), (255, 255, 255))
    draw = ImageDraw.Draw(img)

    draw.text((14, 12), title, fill=(15, 23, 42))
    draw.text(
        (14, 30),
        f"{n} classes | green = diagonal hits, red = off-diagonal confusions",
        fill=(71, 85, 105),
    )

    arr = np.array(cm, dtype=float)
    row_sums = arr.sum(axis=1, keepdims=True)
    norm = np.divide(arr, np.where(row_sums == 0, 1.0, row_sums))

    for i in range(n):
        row_label = labels[i][:16]
        y0 = top_margin + i * cell
        draw.text((8, y0 + max(1, cell // 4 - 2)), row_label, fill=(30, 41, 59))
        for j in range(n):
            x0 = left_margin + j * cell
            ratio = float(norm[i, j])
            if i == j:
                # White -> Forest green (#15803d)
                r = int(245 - ratio * (245 - 21))
                g = int(250 - ratio * (250 - 128))
                b = int(245 - ratio * (245 - 61))
            elif ratio > 0:
                # Soft tint -> Crimson (#dc2626)
                intensity = min(1.0, ratio * 2.5)
                r = int(254 - intensity * (254 - 220))
                g = int(242 - intensity * (242 - 38))
                b = int(242 - intensity * (242 - 38))
            else:
                r, g, b = 248, 250, 252

            draw.rectangle([x0, y0, x0 + cell - 1, y0 + cell - 1], fill=(r, g, b), outline=(226, 232, 240))
            val = int(cm[i][j])
            if val > 0 and cell >= 18:
                txt_color = (255, 255, 255) if (i == j and ratio > 0.55) else (15, 23, 42)
                draw.text((x0 + 2, y0 + 2), str(val), fill=txt_color)

    for j in range(n):
        x0 = left_margin + j * cell
        draw.text((x0 + 2, top_margin + n * cell + 6), labels[j][:6], fill=(30, 41, 59))

    output_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(output_path, format="PNG")


def load_dataset(dataset_path: Path) -> tuple[pd.DataFrame, pd.Series, dict[str, Any]]:
    if not dataset_path.is_file():
        raise FileNotFoundError(f"Dataset not found: {dataset_path}")

    raw = pd.read_csv(dataset_path)
    required_numeric = NUMERIC_FEATURES + [TARGET]
    missing_columns = [column for column in required_numeric if column not in raw.columns]
    if missing_columns:
        raise ValueError(f"Dataset is missing required columns: {', '.join(missing_columns)}")

    data = raw.copy()
    for cat_col, default_val in DEFAULT_CATEGORICAL_VALUES.items():
        if cat_col not in data.columns:
            data[cat_col] = default_val

    required_columns = FEATURES + [TARGET]
    data = data[required_columns].copy()
    original_rows = len(data)

    for column in NUMERIC_FEATURES:
        data[column] = pd.to_numeric(data[column], errors="coerce")

    for column in CATEGORICAL_FEATURES:
        data[column] = (
            data[column]
            .astype("string")
            .fillna(DEFAULT_CATEGORICAL_VALUES[column])
            .str.strip()
        )
        data.loc[data[column].eq(""), column] = DEFAULT_CATEGORICAL_VALUES[column]

    data[TARGET] = data[TARGET].astype("string").str.strip()
    missing_target = data[TARGET].isna() | data[TARGET].eq("")
    missing_target_rows = int(missing_target.sum())
    data = data.loc[~missing_target].copy()

    duplicate_rows = int(data.duplicated().sum())
    data = data.drop_duplicates().reset_index(drop=True)

    if data.empty:
        raise ValueError("Dataset contains no usable records after cleaning.")

    all_missing_features = [column for column in NUMERIC_FEATURES if data[column].isna().all()]
    if all_missing_features:
        raise ValueError(
            "Cannot impute features that contain no numeric values: "
            + ", ".join(all_missing_features)
        )

    missing_feature_values = int(data[NUMERIC_FEATURES].isna().sum().sum())
    labels = data[TARGET].astype(str)
    class_counts = labels.value_counts()
    if len(class_counts) < 3:
        raise ValueError("Dataset must contain at least three crop labels for top-three predictions.")
    too_small_classes = class_counts[class_counts < 2].index.tolist()
    if too_small_classes:
        raise ValueError(
            "Stratified splitting requires at least two rows per crop label: "
            + ", ".join(too_small_classes)
        )

    dataset_summary = {
        "source_file": dataset_path.name,
        "provenance": (
            "semi-synthetic Karnataka dataset modelled on IMD seasonal rainfall normals, "
            "NBSS&LUP 1998 soil classification, ICAR 2017 NPK guidelines, and UAS Bangalore/IISc zones"
        ),
        "original_rows": original_rows,
        "usable_rows": len(data),
        "duplicate_rows_removed": duplicate_rows,
        "rows_without_target_removed": missing_target_rows,
        "missing_feature_values_imputed": missing_feature_values,
        "crop_count": int(labels.nunique()),
        "district_count": int(data["district"].nunique()),
        "seasons": sorted(data["season"].astype(str).unique().tolist()),
        "soil_types": sorted(data["soil_type"].astype(str).unique().tolist()),
        "regions": sorted(data["region"].astype(str).unique().tolist()),
        "class_counts": {str(label): int(count) for label, count in class_counts.items()},
    }

    return data[FEATURES], labels, dataset_summary


def build_pipeline(n_estimators: int = 150) -> Pipeline:
    if n_estimators < 1:
        raise ValueError("n_estimators must be at least 1.")

    preprocessor = ColumnTransformer(
        transformers=[
            ("numeric", SimpleImputer(strategy="median"), NUMERIC_FEATURES),
            (
                "categorical",
                Pipeline(
                    steps=[
                        ("imputer", SimpleImputer(strategy="most_frequent")),
                        (
                            "encoder",
                            OrdinalEncoder(
                                handle_unknown="use_encoded_value",
                                unknown_value=-1,
                            ),
                        ),
                    ]
                ),
                CATEGORICAL_FEATURES,
            ),
        ]
    )

    return Pipeline(
        steps=[
            ("preprocessor", preprocessor),
            (
                "classifier",
                RandomForestClassifier(
                    n_estimators=n_estimators,
                    max_depth=24,
                    random_state=RANDOM_STATE,
                    class_weight="balanced_subsample",
                    n_jobs=-1,
                ),
            ),
        ]
    )


def train_and_evaluate(
    dataset_path: Path = DATASET_PATH,
    model_path: Path = MODEL_PATH,
    metadata_path: Path = METADATA_PATH,
    n_estimators: int = 150,
    artifacts_dir: Path | None = None,
) -> dict[str, Any]:
    features, labels, dataset_summary = load_dataset(dataset_path)
    x_train, x_test, y_train, y_test = train_test_split(
        features,
        labels,
        test_size=TEST_SIZE,
        random_state=RANDOM_STATE,
        stratify=labels,
    )

    pipeline = build_pipeline(n_estimators)
    pipeline.fit(x_train, y_train)
    predictions = pipeline.predict(x_test)
    classes = [str(label) for label in pipeline.named_steps["classifier"].classes_]

    min_class_count = int(labels.value_counts().min())
    effective_folds = min(CV_FOLDS, min_class_count)
    if effective_folds >= 2:
        skf = StratifiedKFold(n_splits=effective_folds, shuffle=True, random_state=RANDOM_STATE)
        cv_scores = cross_validate(
            build_pipeline(n_estimators),
            features,
            labels,
            cv=skf,
            scoring={"accuracy": "accuracy", "f1_weighted": "f1_weighted"},
            n_jobs=-1,
        )
        cv_acc_mean = float(np.mean(cv_scores["test_accuracy"]))
        cv_acc_std = float(np.std(cv_scores["test_accuracy"]))
        cv_f1_mean = float(np.mean(cv_scores["test_f1_weighted"]))
        cv_f1_std = float(np.std(cv_scores["test_f1_weighted"]))
    else:
        effective_folds = 0
        cv_acc_mean = float(accuracy_score(y_test, predictions))
        cv_acc_std = 0.0
        cv_f1_mean = float(f1_score(y_test, predictions, average="weighted", zero_division=0))
        cv_f1_std = 0.0

    report = classification_report(
        y_test,
        predictions,
        labels=classes,
        output_dict=True,
        zero_division=0,
    )
    per_class_metrics = {
        cls: {
            "precision": round(float(report[cls]["precision"]), 4),
            "recall": round(float(report[cls]["recall"]), 4),
            "f1_score": round(float(report[cls]["f1-score"]), 4),
            "support": int(report[cls]["support"]),
        }
        for cls in classes
        if cls in report
    }

    cm = confusion_matrix(y_test, predictions, labels=classes).tolist()
    target_artifacts_dir = artifacts_dir if artifacts_dir is not None else (model_path.parent / "artifacts")
    target_artifacts_dir.mkdir(parents=True, exist_ok=True)
    cm_png_path = target_artifacts_dir / "confusion_matrix.png"
    cm_json_path = target_artifacts_dir / "confusion_matrix.json"

    _render_confusion_matrix_png(
        cm=cm,
        labels=classes,
        output_path=cm_png_path,
        title=f"AgriSaarthi Crop Model Confusion Matrix ({dataset_path.name}, random split)",
    )
    cm_json_path.write_text(
        json.dumps(
            {
                "dataset": dataset_path.name,
                "evaluation_protocol": f"in-distribution accuracy on {dataset_path.name} (random stratified split)",
                "labels": classes,
                "confusion_matrix": cm,
                "per_class_metrics": per_class_metrics,
            },
            indent=2,
        ),
        encoding="utf-8",
    )

    classifier = pipeline.named_steps["classifier"]
    feature_importance = {
        name: round(float(importance), 8)
        for name, importance in sorted(
            zip(FEATURES, classifier.feature_importances_),
            key=lambda item: item[1],
            reverse=True,
        )
    }
    in_dist_acc = float(accuracy_score(y_test, predictions))
    evaluation_label = f"in-distribution accuracy on {dataset_path.name} (random stratified split)"

    metrics = {
        "evaluation_protocol": evaluation_label,
        "accuracy": in_dist_acc,
        "in_distribution_accuracy": in_dist_acc,
        "precision_weighted": float(
            precision_score(y_test, predictions, average="weighted", zero_division=0)
        ),
        "recall_weighted": float(
            recall_score(y_test, predictions, average="weighted", zero_division=0)
        ),
        "f1_weighted": float(
            f1_score(y_test, predictions, average="weighted", zero_division=0)
        ),
        "cv_folds": effective_folds,
        "cv_accuracy_mean": round(cv_acc_mean, 6),
        "cv_accuracy_std": round(cv_acc_std, 6),
        "cv_f1_weighted_mean": round(cv_f1_mean, 6),
        "cv_f1_weighted_std": round(cv_f1_std, 6),
        "cv_accuracy_summary": f"{cv_acc_mean * 100:.2f}% ± {cv_acc_std * 100:.2f}% ({effective_folds}-fold stratified CV)",
        "per_class_metrics": per_class_metrics,
        "confusion_matrix": cm,
        "confusion_matrix_labels": classes,
    }

    metadata = {
        "model_type": "RandomForestClassifier",
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
        "feature_names": FEATURES,
        "target_name": TARGET,
        "class_names": classes,
        "random_state": RANDOM_STATE,
        "test_size": TEST_SIZE,
        "n_estimators": n_estimators,
        "train_rows": len(x_train),
        "test_rows": len(x_test),
        "dataset": dataset_summary,
        "evaluation_protocol": evaluation_label,
        "metrics": metrics,
        "limitations": MODEL_LIMITATIONS,
        "artifacts": {
            "confusion_matrix_png": str(cm_png_path.relative_to(model_path.parent)).replace("\\", "/"),
            "confusion_matrix_json": str(cm_json_path.relative_to(model_path.parent)).replace("\\", "/"),
        },
        "feature_importance": feature_importance,
        "score_note": (
            f"Metrics reflect {evaluation_label} "
            f"(5-fold CV: {cv_acc_mean * 100:.2f}% ± {cv_acc_std * 100:.2f}%). "
            "Predictions are advisory indicators, not guarantees of field yield."
        ),
        "scikit_learn_version": sklearn.__version__,
    }

    bundle = {
        "pipeline": pipeline,
        "feature_names": FEATURES,
        "metadata": metadata,
    }
    model_path.parent.mkdir(parents=True, exist_ok=True)
    metadata_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, model_path, compress=3)
    metadata_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")

    print(f"Dataset rows: {dataset_summary['usable_rows']} usable / {dataset_summary['original_rows']} original")
    print(f"Crops: {dataset_summary['crop_count']}, Districts: {dataset_summary['district_count']}")
    print(f"Training rows: {len(x_train)}; test rows: {len(x_test)}")
    print(f"Protocol: {evaluation_label}")
    print("Evaluation metrics:")
    for name in ("accuracy", "precision_weighted", "recall_weighted", "f1_weighted"):
        print(f"  {name}: {metrics[name]:.4f}")
    print(f"  {effective_folds}-fold stratified CV accuracy: {metrics['cv_accuracy_summary']}")
    print(f"Confusion matrix artifacts saved to: {cm_png_path} & {cm_json_path}")
    print(f"Model saved to: {model_path}")
    print(f"Metadata saved to: {metadata_path}")

    return metadata


def main() -> None:
    parser = argparse.ArgumentParser(description="Train the AgriSaarthi Random Forest crop model.")
    parser.add_argument("--data", type=Path, default=DATASET_PATH, help="Path to crop dataset CSV")
    parser.add_argument("--model", type=Path, default=MODEL_PATH, help="Output path for crop_model.pkl")
    parser.add_argument("--metadata", type=Path, default=METADATA_PATH, help="Output path for model_metadata.json")
    parser.add_argument("--estimators", type=int, default=150, help="Number of Random Forest trees")
    args = parser.parse_args()

    train_and_evaluate(args.data, args.model, args.metadata, args.estimators)


if __name__ == "__main__":
    main()
