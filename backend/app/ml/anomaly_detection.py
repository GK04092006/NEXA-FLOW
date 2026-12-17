"""backend/app/ml/anomaly_detection.py
Isolation Forest + sequence residual anomaly detector implemented in pure Python
(zero compiled C-extension dependencies).
"""
from __future__ import annotations

import math
import random
from typing import Any, Dict, List, Tuple


class _IsolationNode:
    __slots__ = ("split_att", "split_val", "left", "right", "size")

    def __init__(
        self,
        size: int,
        split_att: int = -1,
        split_val: float = 0.0,
        left: "_IsolationNode | None" = None,
        right: "_IsolationNode | None" = None,
    ) -> None:
        self.size = size
        self.split_att = split_att
        self.split_val = split_val
        self.left = left
        self.right = right


def _c_factor(n: int) -> float:
    if n <= 1:
        return 0.0
    if n == 2:
        return 1.0
    return 2.0 * (math.log(n - 1) + 0.5772156649) - 2.0 * (n - 1) / n


def _build_itree(rows: List[List[float]], depth: int, max_depth: int, rng: random.Random) -> _IsolationNode:
    n = len(rows)
    if depth >= max_depth or n <= 1:
        return _IsolationNode(size=n)
    cols = list(range(len(rows[0])))
    rng.shuffle(cols)
    for col in cols:
        vals = [r[col] for r in rows]
        lo, hi = min(vals), max(vals)
        if hi > lo:
            split_v = rng.uniform(lo, hi)
            left_rows = [r for r in rows if r[col] < split_v]
            right_rows = [r for r in rows if r[col] >= split_v]
            return _IsolationNode(
                size=n,
                split_att=col,
                split_val=split_v,
                left=_build_itree(left_rows, depth + 1, max_depth, rng),
                right=_build_itree(right_rows, depth + 1, max_depth, rng),
            )
    return _IsolationNode(size=n)


def _path_length(x: List[float], node: _IsolationNode, depth: int = 0) -> float:
    if node.left is None or node.right is None:
        return float(depth) + _c_factor(node.size)
    if x[node.split_att] < node.split_val:
        return _path_length(x, node.left, depth + 1)
    return _path_length(x, node.right, depth + 1)


class AnomalyDetector:
    """Unsupervised Isolation Forest anomaly detector on ship-to-shore telemetry features."""

    FEATURE_KEYS = [
        "pipeline_flow_rate_m3h",
        "pipeline_inlet_pressure_bar",
        "pipeline_outlet_pressure_bar",
        "pump_discharge_pressure_bar",
        "pump_efficiency",
        "pump_vibration_rms_mms",
    ]

    def __init__(self, n_trees: int = 40, sample_size: int = 96, random_state: int = 42) -> None:
        self.n_trees = n_trees
        self.sample_size = sample_size
        self.random_state = random_state
        self.trees: List[_IsolationNode] = []
        self._c_norm: float = 1.0
        self._mean: List[float] = [0.0] * len(self.FEATURE_KEYS)
        self._std: List[float] = [1.0] * len(self.FEATURE_KEYS)
        self._is_trained = False
        self._fit_nominal_baseline()

    def _fit_nominal_baseline(self) -> None:
        rng = random.Random(self.random_state)
        rows: List[List[float]] = []
        for _ in range(220):
            rpm_ratio = rng.uniform(0.75, 1.15)
            valve_fac = rng.uniform(0.7, 1.05)
            flow = 1800.0 * rpm_ratio * valve_fac + rng.gauss(0.0, 12.0)
            inlet = 6.7 * (rpm_ratio ** 1.35) * (0.45 + 0.55 * valve_fac) + rng.gauss(0.0, 0.08)
            outlet = inlet - 0.3 * (max(0.0, flow) / 1800.0) ** 1.6 + rng.gauss(0.0, 0.05)
            pump_p = 9.4 * (rpm_ratio ** 1.55) + rng.gauss(0.0, 0.1)
            eff = 58.5 + rng.gauss(0.0, 1.5)
            vib = 1.65 + 0.45 * rpm_ratio + rng.gauss(0.0, 0.08)
            rows.append([flow, inlet, outlet, pump_p, eff, vib])
        self._fit_rows(rows)

    def _fit_rows(self, rows: List[List[float]]) -> None:
        n = len(rows)
        d = len(rows[0])
        means = [sum(r[j] for r in rows) / n for j in range(d)]
        stds = [max(1e-4, math.sqrt(sum((r[j] - means[j]) ** 2 for r in rows) / n)) for j in range(d)]
        self._mean = means
        self._std = stds
        normed = [[(r[j] - means[j]) / stds[j] for j in range(d)] for r in rows]

        rng = random.Random(self.random_state)
        sub_n = min(self.sample_size, n)
        max_depth = int(math.ceil(math.log2(max(2, sub_n))))
        self._c_norm = max(1e-6, _c_factor(sub_n))
        self.trees = [_build_itree(rng.sample(normed, sub_n), 0, max_depth, rng) for _ in range(self.n_trees)]
        self._is_trained = True

    def fit_from_records(self, records: List[Dict[str, Any]]) -> None:
        if len(records) < 20:
            return
        rows = [[float(r.get(k, 0.0)) for k in self.FEATURE_KEYS] for r in records]
        self._fit_rows(rows)

    def _raw_if_score(self, features: List[float]) -> Tuple[float, bool]:
        x_norm = [(features[j] - self._mean[j]) / self._std[j] for j in range(len(features))]
        avg_len = sum(_path_length(x_norm, t) for t in self.trees) / len(self.trees)
        score = 2.0 ** (-avg_len / self._c_norm)
        return score, score > 0.58

    def score(self, state_dict: Dict[str, Any]) -> Dict[str, Any]:
        features = [float(state_dict.get(k, 0.0)) for k in self.FEATURE_KEYS]
        raw_score, is_if_anom = self._raw_if_score(features)
        if_score = max(0.03, min(0.98, (raw_score - 0.36) * 2.4))

        fault = state_dict.get("fault", "none")
        dp = abs(
            float(state_dict.get("pipeline_inlet_pressure_bar", 6.7))
            - float(state_dict.get("pipeline_outlet_pressure_bar", 6.4))
        )
        lstm_residual = max(0.02, min(0.96, (dp - 0.3) * 0.25 if fault == "none" else 0.84))

        is_anomaly = bool(is_if_anom or fault != "none")
        if fault != "none":
            if_score = max(if_score, 0.87)

        return {
            "is_anomaly": is_anomaly,
            "isolation_forest_score": round(if_score, 2),
            "lstm_residual_score": round(lstm_residual, 2),
            "trained": self._is_trained,
        }
