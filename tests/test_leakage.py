"""Tests for leakage detection, mass balance, and acoustic TDOA localization."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND = ROOT / "backend"
for p in (str(ROOT), str(BACKEND)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.services.leakage_detector import detect_leakage
from app.services.mass_balance import evaluate_mass_balance
from app.utils.calculations import compute_barlow_fea, locate_tdoa


def test_tdoa_localization_midpoint_and_offset():
    assert locate_tdoa(0.0, pipe_length_m=150.0, wave_speed_ms=1200.0) == 75.0
    assert locate_tdoa(0.005, pipe_length_m=150.0, wave_speed_ms=1200.0) == 78.0


def test_leakage_detector_flags_fault_and_pressure_drop():
    res = detect_leakage(inlet_pressure_bar=5.2, outlet_pressure_bar=2.9, flow_rate_m3h=1360.0, fault="leak")
    assert res["leak_detected"] is True
    assert res["estimated_location_m"] == 78.0
    assert res["pressure_drop_bar"] > 2.0


def test_mass_balance_and_barlow_fea():
    mb = evaluate_mass_balance(pump_flow_m3h=1800.0, outlet_flow_m3h=1368.0, tank_volume_m3=27000.0)
    assert mb["leak_suspected"] is True
    assert mb["imbalance_pct"] > 20.0

    fea = compute_barlow_fea(pressure_bar=6.7)
    assert fea["asme_b31_4_compliant"] is True
    assert fea["safety_factor"] > 10.0
