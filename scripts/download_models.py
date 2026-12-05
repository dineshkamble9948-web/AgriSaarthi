"""Verify or regenerate ML model artifacts for AgriSaarthi ml-service.

Usage:
    python scripts/download_models.py
"""
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
ML_DIR = ROOT / "ml-service"
MODEL_PKL = ML_DIR / "crop_model.pkl"
TRAIN_SCRIPT = ML_DIR / "train_model.py"


def main() -> int:
    if MODEL_PKL.exists() and MODEL_PKL.stat().st_size > 1000:
        print(f"OK: {MODEL_PKL} is present ({MODEL_PKL.stat().st_size:,} bytes).")
    else:
        print("crop_model.pkl not found locally. Retraining from ml-service/dataset/karnataka_crop_dataset_V2.csv...")
        if not TRAIN_SCRIPT.exists():
            print(f"ERROR: Missing training script at {TRAIN_SCRIPT}", file=sys.stderr)
            return 1
        result = subprocess.run([sys.executable, str(TRAIN_SCRIPT)], cwd=str(ML_DIR))
        if result.returncode != 0:
            return result.returncode

    print("MobileNetV2 base weights (if PlantVillage checkpoint is enabled) are fetched/cached via torchvision at build or runtime.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
