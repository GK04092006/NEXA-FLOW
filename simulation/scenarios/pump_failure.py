"""Cargo pump cavitation / mechanical failure scenario."""

from typing import Any, Dict


def apply_pump_failure_scenario(params: Dict[str, Any]) -> Dict[str, Any]:
    """Return hydraulic modifiers representing cargo pump cavitation & head collapse."""
    return {
        "fault": "pump",
        "flow_mult": 0.25,
        "pump_pressure_mult": 0.32,
        "inlet_pressure_mult": 0.35,
        "outlet_pressure_mult": 0.30,
        "temp_offset_c": 2.6,
        "efficiency_override": 18.4,
        "leak_fraction": 0.0,
        "leak_location_m": 0.0,
        "blockage_fraction": 0.0,
        "pump_cavitation": True,
        "valve_stuck": False,
        "risk_base": 62.5,
        "health_base": 58.0,
        "message": "Cargo Pump #1 cavitation detected: discharge head collapsed and vibration RMS elevated.",
    }
