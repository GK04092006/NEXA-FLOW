"""Tests for OilShipPDD simulation engine and fault scenarios."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from simulation.simulator import OilShipSimulator, PipelineTwinSystem


def test_nominal_steady_state():
    sim = OilShipSimulator(stochastic=False)
    res = sim.run_scenario(scenario="normal", duration_minutes=60, steps=30)
    assert res["fault"] == "none"
    assert res["health"] >= 90.0
    assert res["risk"] <= 15.0
    assert 1700.0 <= res["flow_rate_m3h"] <= 1900.0
    assert 6.0 <= res["inlet_pressure_bar"] <= 7.5


def test_blockage_increases_inlet_pressure_and_cuts_flow():
    sim = OilShipSimulator(stochastic=False)
    res = sim.run_scenario(scenario="blockage", duration_minutes=30, steps=30)
    assert res["fault"] == "blockage"
    assert res["flow_rate_m3h"] < 900.0
    assert res["inlet_pressure_bar"] > 9.0
    assert res["risk"] >= 60.0


def test_setpoints_and_surge_scenario():
    twin = PipelineTwinSystem(stochastic=False)
    twin.set_setpoints(target_rpm=1850.0, target_valve_pct=95.0)
    for _ in range(25):
        snap = twin.step(dt=1.2)
    assert snap.pipeline_flow_rate_m3h > 2200.0

    twin.set_fault("surge")
    for _ in range(10):
        snap = twin.step(dt=1.2)
    assert snap.fault_active is True
    assert snap.risk_level in ("HIGH", "CRITICAL")
