"""Pipeline leakage scenario (Zone 2 negative pressure wave & downstream drop)."""

from typing import Any, Dict


def apply_leakage_scenario(params: Dict[str, Any]) -> Dict[str, Any]:
    """Return hydraulic modifiers representing a pipeline leak in Zone 2."""
    severity = float(params.get("severity", 0.75))
    leak_loc = float(params.get("leak_location_m", 78.0))
    return {
        "fault": "leak",
        "flow_mult": max(0.45, 1.0 - 0.24 * (severity / 0.75)),
        "pump_pressure_mult": 0.94,
        "inlet_pressure_mult": 0.78,
        "outlet_pressure_mult": 0.52,
        "temp_offset_c": 1.4,
        "efficiency_override": None,
        "leak_fraction": min(0.5, 0.24 * (severity / 0.75)),
        "leak_location_m": leak_loc,
        "blockage_fraction": 0.0,
        "pump_cavitation": False,
        "valve_stuck": False,
        "risk_base": 78.4,
        "health_base": 62.0,
        "message": f"Negative-pressure wave & mass-balance deficit indicate leakage near {leak_loc:.0f} m (Zone 2).",
    }
