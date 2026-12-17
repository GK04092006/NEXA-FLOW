"""Simulation scenario definitions for OilShipPDD digital twin."""

from simulation.scenarios.normal import apply_normal_scenario
from simulation.scenarios.leakage import apply_leakage_scenario
from simulation.scenarios.blockage import apply_blockage_scenario
from simulation.scenarios.pump_failure import apply_pump_failure_scenario
from simulation.scenarios.valve_failure import apply_valve_failure_scenario

SCENARIO_HANDLERS = {
    "normal": apply_normal_scenario,
    "none": apply_normal_scenario,
    "leakage": apply_leakage_scenario,
    "leak": apply_leakage_scenario,
    "blockage": apply_blockage_scenario,
    "pump_failure": apply_pump_failure_scenario,
    "pump": apply_pump_failure_scenario,
    "valve_failure": apply_valve_failure_scenario,
    "valve": apply_valve_failure_scenario,
}

__all__ = [
    "SCENARIO_HANDLERS",
    "apply_normal_scenario",
    "apply_leakage_scenario",
    "apply_blockage_scenario",
    "apply_pump_failure_scenario",
    "apply_valve_failure_scenario",
]
