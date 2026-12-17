"""Tests for ML anomaly detection and multi-class fault prediction."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND = ROOT / "backend"
for p in (str(ROOT), str(BACKEND)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.ml.anomaly_detection import AnomalyDetector
from app.ml.failure_prediction import FailurePredictor
from simulation.simulator import OilShipSimulator


def test_anomaly_detector_normal_vs_leak():
    sim = OilShipSimulator(stochastic=False)
    normal_final = sim.run_scenario("normal", steps=20)["trajectory"][-1]
    leak_final = sim.run_scenario("leakage", steps=20)["trajectory"][-1]

    det = AnomalyDetector()
    n_res = det.score(normal_final)
    l_res = det.score(leak_final)
    assert n_res["trained"] is True
    assert l_res["is_anomaly"] is True
    assert l_res["isolation_forest_score"] > n_res["isolation_forest_score"]


def test_failure_predictor_identifies_fault_classes():
    sim = OilShipSimulator(stochastic=False)
    pred = FailurePredictor()

    normal_final = sim.run_scenario("normal", steps=25)["trajectory"][-1]
    pump_final = sim.run_scenario("pump_failure", steps=25)["trajectory"][-1]

    n_out = pred.predict(normal_final)
    p_out = pred.predict(pump_final)

    assert n_out["predicted_fault"] == "none"
    assert p_out["predicted_fault"] == "pump"
    assert len(p_out["probabilities"]) == 6
