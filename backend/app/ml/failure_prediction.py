"""backend/app/ml/failure_prediction.py
Multi-class fault classifier (RBF-Kernel + kNN Ensemble) implemented in pure Python
(zero compiled C-extension dependencies).
"""
from __future__ import annotations

import math
import random
from typing import Any, Dict, List


class FailurePredictor:
    """Multi-class fault diagnosis and probability estimator across 6 operating regimes."""

    CLASSES = ["none", "leak", "blockage", "pump", "valve", "surge"]
    LABELS = {
        "none": "Normal",
        "leak": "Leakage",
        "blockage": "Blockage",
        "pump": "Pump Fail",
        "valve": "Valve Jam",
        "surge": "Surge",
    }
    FEATURE_KEYS = [
        "pipeline_flow_rate_m3h",
        "pipeline_inlet_pressure_bar",
        "pipeline_outlet_pressure_bar",
        "pump_discharge_pressure_bar",
        "pump_efficiency",
        "valve_position_pct",
    ]

    def __init__(self) -> None:
        self.mean_: List[float] = [0.0] * len(self.FEATURE_KEYS)
        self.std_: List[float] = [1.0] * len(self.FEATURE_KEYS)
        self.x_train_: List[List[float]] = []
        self.y_train_: List[str] = []
        self.centroids_: Dict[str, List[float]] = {}
        self._is_trained = False
        self._train_synthetic_ensemble()

    def _train_synthetic_ensemble(self) -> None:
        rng = random.Random(7)
        x_rows: List[List[float]] = []
        y_rows: List[str] = []

        for _ in range(70):
            rpm_r = rng.uniform(0.8, 1.15)
            v_pct = rng.uniform(70.0, 98.0)
            vf = (v_pct / 85.0) ** 0.72
            flow = 1800.0 * rpm_r * vf
            pump_p = 9.4 * (rpm_r ** 1.55)
            inlet = 6.7 * (rpm_r ** 1.35) * (0.45 + 0.55 * vf)
            outlet = inlet - 0.3 * (flow / 1800.0) ** 1.6
            eff = 58.5

            samples = {
                "none": [flow, inlet, outlet, pump_p, eff, v_pct],
                "leak": [flow * 0.76, inlet * 0.78, outlet * 0.52, pump_p * 0.94, eff, v_pct],
                "blockage": [flow * 0.42, inlet * 1.58, outlet * 0.34, pump_p * 1.24, 41.2, v_pct],
                "pump": [flow * 0.25, inlet * 0.35, outlet * 0.30, pump_p * 0.32, 18.4, v_pct],
                "valve": [flow * 0.35, inlet * 1.32, outlet * 0.40, pump_p * 1.18, 34.0, rng.uniform(15.0, 45.0)],
                "surge": [flow, inlet * 1.38, outlet * 1.30, pump_p * 1.28, eff, v_pct],
            }
            for cls, feat in samples.items():
                noisy = [v + rng.gauss(0.0, max(0.05, abs(v) * 0.02)) for v in feat]
                x_rows.append(noisy)
                y_rows.append(cls)

        n = len(x_rows)
        d = len(self.FEATURE_KEYS)
        means = [sum(r[j] for r in x_rows) / n for j in range(d)]
        stds = [max(1e-4, math.sqrt(sum((r[j] - means[j]) ** 2 for r in x_rows) / n)) for j in range(d)]
        self.mean_ = means
        self.std_ = stds
        self.x_train_ = [[(r[j] - means[j]) / stds[j] for j in range(d)] for r in x_rows]
        self.y_train_ = y_rows

        for cls in self.CLASSES:
            cls_rows = [self.x_train_[i] for i in range(n) if y_rows[i] == cls]
            self.centroids_[cls] = [sum(r[j] for r in cls_rows) / len(cls_rows) for j in range(d)]
        self._is_trained = True

    def predict(self, state_dict: Dict[str, Any]) -> Dict[str, Any]:
        feat = [float(state_dict.get(k, 0.0)) for k in self.FEATURE_KEYS]
        d = len(feat)
        x_norm = [(feat[j] - self.mean_[j]) / self.std_[j] for j in range(d)]

        gamma_rbf = 0.65
        rbf_scores = [
            math.exp(-gamma_rbf * sum((x_norm[j] - self.centroids_[c][j]) ** 2 for j in range(d)))
            for c in self.CLASSES
        ]
        rbf_sum = max(1e-9, sum(rbf_scores))
        rbf_probs = [s / rbf_sum for s in rbf_scores]

        dists = [
            (sum((self.x_train_[i][j] - x_norm[j]) ** 2 for j in range(d)), self.y_train_[i])
            for i in range(len(self.x_train_))
        ]
        dists.sort(key=lambda pair: pair[0])
        top15 = [lbl for _, lbl in dists[:15]]
        knn_raw = [top15.count(c) + 0.05 for c in self.CLASSES]
        knn_sum = sum(knn_raw)
        knn_probs = [v / knn_sum for v in knn_raw]

        avg_probs = [0.5 * rbf_probs[i] + 0.5 * knn_probs[i] for i in range(len(self.CLASSES))]
        prob_map = {c: round(p * 100.0, 1) for c, p in zip(self.CLASSES, avg_probs)}
        best_idx = max(range(len(avg_probs)), key=lambda i: avg_probs[i])
        predicted_fault = self.CLASSES[best_idx]
        svm_score = round(1.0 - rbf_probs[0], 2)

        return {
            "predicted_fault": predicted_fault,
            "predicted_label": self.LABELS.get(predicted_fault, predicted_fault),
            "confidence_pct": round(avg_probs[best_idx] * 100.0, 1),
            "svm_anomaly_score": max(0.02, svm_score),
            "probabilities": [
                {"fault": c, "label": self.LABELS[c], "probability_pct": prob_map.get(c, 0.0)}
                for c in self.CLASSES
            ],
        }
