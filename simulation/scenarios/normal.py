"""Normal nominal operation scenario for NEXAFLOW ship-to-shore transfer."""

from typing import Any, Dict


def apply_normal_scenario(params: Dict[str, Any]) -> Dict[str, Any]:
    """Return nominal hydraulic modifiers with zero active faults."""
    return {
        "fault": "none",
        "flow_mult": 1.0,
        "pump_pressure_mult": 1.0,
        "inlet_pressure_mult": 1.0,
        "outlet_pressure_mult": 1.0,
        "temp_offset_c": 0.0,
        "efficiency_override": None,
        "leak_fraction": 0.0,
        "leak_location_m": 0.0,
        "blockage_fraction": 0.0,
        "pump_cavitation": False,
        "valve_stuck": False,
        "risk_base": 4.2,
        "health_base": 96.0,
        "message": "System operating within normal parameters (NEXAFLOW nominal offload).",
    }
