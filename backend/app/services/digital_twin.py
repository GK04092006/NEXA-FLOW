"""backend/app/services/digital_twin.py
Digital twin facade bridging the live ship-to-shore simulation service and REST API routes.
"""
from __future__ import annotations

from typing import Any, Dict

from app.services.pipeline_simulator import batch_simulator, live_twin


def get_twin_snapshot() -> Dict[str, Any]:
    return live_twin.snapshot()


def step_twin() -> Dict[str, Any]:
    return live_twin.step()


def control_twin(action: str) -> Dict[str, Any]:
    return live_twin.control(action)


def update_twin_setpoints(target_rpm: float, target_valve_pct: float) -> Dict[str, Any]:
    return live_twin.set_setpoints(target_rpm=target_rpm, target_valve_pct=target_valve_pct)


def inject_twin_fault(fault: str) -> Dict[str, Any]:
    return live_twin.inject_fault(fault)


def run_whatif_fork(target_rpm: float, target_valve_pct: float, fault: str = "none", steps: int = 24) -> Dict[str, Any]:
    return live_twin.run_whatif(target_rpm=target_rpm, target_valve_pct=target_valve_pct, fault=fault, steps=steps)


def run_batch_scenario(scenario: str = "normal", duration_minutes: int = 60, target_rpm: float = 1450.0, target_valve_pct: float = 85.0) -> Dict[str, Any]:
    return batch_simulator.run_scenario(
        scenario=scenario,
        duration_minutes=duration_minutes,
        target_rpm=target_rpm,
        target_valve_pct=target_valve_pct,
    )
