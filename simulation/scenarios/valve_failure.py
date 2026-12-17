"""Main control valve actuator jam scenario."""

from typing import Any, Dict


def apply_valve_failure_scenario(params: Dict[str, Any]) -> Dict[str, Any]:
    """Return hydraulic modifiers representing a jammed main discharge valve."""
    return {
        "fault": "valve",
        "flow_mult": 0.35,
        "pump_pressure_mult": 1.18,
        "inlet_pressure_mult": 1.32,
        "outlet_pressure_mult": 0.40,
        "temp_offset_c": 1.8,
        "efficiency_override": 34.0,
        "leak_fraction": 0.0,
        "leak_location_m": 0.0,
        "blockage_fraction": 0.15,
        "pump_cavitation": False,
        "valve_stuck": True,
        "risk_base": 54.0,
        "health_base": 66.0,
        "message": "Main Valve MV-01 actuator jam: feedback mismatch and upstream pressure buildup.",
    }
