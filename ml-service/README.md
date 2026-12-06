# AgriSaarthi crop recommendation model

The crop recommender is a Random Forest classifier trained on `karnataka_crop_dataset_V2.csv` (21,960 rows across 39 crops and 31 Karnataka districts; expanded from the initial Kaggle `Crop_recommendation.csv` schema). It uses 11 features in this exact order:

`N`, `P`, `K`, `temperature`, `humidity`, `ph`, `rainfall`, `soil_type`, `season`, `district`, `region`

The model returns the three crop labels with the highest Random Forest class scores. In-distribution accuracy (random stratified split) is **91.26%** (**91.53% ± 0.33% 5-fold stratified CV**). These metrics reflect an in-distribution random split on a semi-synthetic dataset, not field-trial yield guarantees. `karnataka_engine.py` also filters recommendations against a Karnataka-relevant crop whitelist (excluding temperate outliers such as apple) and annotates coastal/Malnad-specific plantation crops.

## Dataset

Place the dataset at:

`ml-service/dataset/karnataka_crop_dataset_V2.csv`

You may also evaluate against Kaggle's `Crop_recommendation.csv` using `--data`. The CSV must include the numeric feature columns and a `label` column (categorical columns default cleanly when omitted).

## Install and train (Windows)

```powershell
cd ml-service
py -m pip install -r requirements.txt
py train_model.py
```

`py train_model.py` performs an 80/20 stratified split plus 5-fold stratified cross-validation, computes per-class precision/recall/F1, and writes:

- `crop_model.pkl` — fitted preprocessor, Random Forest, feature order, and metadata
- `model_metadata.json` — in-distribution accuracy, 5-fold CV mean ± std, per-class metrics, limitations, feature importance, and dataset summary
- `artifacts/confusion_matrix.png` & `artifacts/confusion_matrix.json` — visual confusion matrix heatmap and structured per-class report

Optional arguments:

```powershell
py train_model.py --data "C:\path\to\Crop_recommendation.csv" --estimators 300
```

The dataset and model paths can also be set with `CROP_DATASET_PATH` and `CROP_MODEL_PATH`.

## Run the services

Keep each service running in its own terminal:

```powershell
cd ml-service
py -m uvicorn main:app --host 0.0.0.0 --port 8000
```

```powershell
cd backend
npm run dev
```

```powershell
cd frontend
npm run dev
```

The Express proxy defaults to `http://localhost:8000`. Configure `ML_API_URL` in the backend environment to use a different FastAPI address.

## API

- `GET /` — health and model availability
- `GET /model-info` — supported features/crops, evaluation metrics, and feature importance
- `POST /recommend` — top three crop predictions
- `POST /predict-disease` — legacy heuristic image service. The React disease page now uses the authenticated Express route and Pl@ntNet; this ML endpoint is not used for disease detection in the frontend.

The frontend sends crop inputs to the authenticated Express route `POST /api/crops/recommend`; Express validates and forwards them to FastAPI. The model endpoint accepts numeric JSON fields `N`, `P`, `K`, `temperature`, `humidity`, `ph`, and `rainfall`.

Example request body:

```json
{
  "N": 90,
  "P": 42,
  "K": 43,
  "temperature": 20.88,
  "humidity": 82.0,
  "ph": 6.5,
  "rainfall": 202.94
}
```

The example values illustrate the request format only. Use values measured for the farmer's field. Input units and collection methods should match the dataset's conventions.
