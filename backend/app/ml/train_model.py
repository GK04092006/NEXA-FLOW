"""backend/app/ml/train_model.py
Train and persist anomaly detection and fault prediction artifacts from generated datasets.
"""
from __future__ import annotations

import csv
import json
import pickle
from typing import Any, Dict

from app.config import DATASETS_DIR, ML_MODELS_DIR
from app.ml.anomaly_detection import AnomalyDetector
from app.ml.failure_prediction import FailurePredictor


def train_all_models(save_artifacts: bool = True) -> Dict[str, Any]:
    """Train Isolation Forest and RBF-kNN ensemble using datasets if present, else synthetic baseline."""
    detector = AnomalyDetector()
    predictor = FailurePredictor()

    normal_csv = DATASETS_DIR / "normal_data.csv"
    if normal_csv.exists() and normal_csv.stat().st_size > 0:
        with open(normal_csv, "r", encoding="utf-8", newline="") as f:
            records = list(csv.DictReader(f))
        detector.fit_from_records(records)

    if save_artifacts:
        ML_MODELS_DIR.mkdir(parents=True, exist_ok=True)
        with open(ML_MODELS_DIR / "anomaly_detector.pkl", "wb") as f:
            pickle.dump({"mean": detector._mean, "std": detector._std, "n_trees": detector.n_trees}, f)
        with open(ML_MODELS_DIR / "failure_predictor.pkl", "wb") as f:
            pickle.dump({"centroids": predictor.centroids_, "mean": predictor.mean_, "std": predictor.std_}, f)
        summary = {"status": "trained", "models": ["NumPy-IsolationForest", "RBF-Kernel", "kNN-Ensemble"]}
        (ML_MODELS_DIR / "metadata.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
        return summary

    return {"status": "trained_in_memory", "models": ["NumPy-IsolationForest", "RBF-Kernel", "kNN-Ensemble"]}


if __name__ == "__main__":
    print(train_all_models(save_artifacts=True))
