"""Pipeline blockage scenario (wax deposition / strainer obstruction)."""

from typing import Any, Dict


def apply_blockage_scenario(params: Dict[str, Any]) -> Dict[str, Any]:
    """Return hydraulic modifiers representing upstream pressure rise & downstream starvation."""
    blockage_fraction = float(params.get("blockage_fraction", 0.45))
    return {
        "fault": "blockage",
        "flow_mult": 0.42,
        "pump_pressure_mult": 1.24,
        "inlet_pressure_mult": 1.58,
        "outlet_pressure_mult": 0.34,
        "temp_offset_c": 3.2,
        "efficiency_override": 41.2,
        "leak_fraction": 0.0,
        "leak_location_m": 0.0,
        "blockage_fraction": blockage_fraction,
        "pump_cavitation": False,
        "valve_stuck": False,
        "risk_base": 69.2,
        "health_base": 68.0,
        "message": "High upstream differential pressure and restricted shore flow indicate blockage in Zone 3.",
    }
