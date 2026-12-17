"""Root-cause and causal cascade propagation analysis ported from OilShipPDD."""
from __future__ import annotations

from typing import Dict, List


CASCADE_MAP: Dict[str, List[Dict[str, str]]] = {
    "none": [
        {"stage": "All Subsystems", "impact": "Nominal steady-state transfer", "severity": "None"},
    ],
    "leak": [
        {"stage": "1. Primary Event", "impact": "Subsea/Jetty Line Rupture at Zone 2 (78 m)", "severity": "Critical"},
        {"stage": "2. Hydraulic", "impact": "Negative pressure wave & downstream outlet drop", "severity": "High"},
        {"stage": "3. Inventory", "impact": "Mass-balance deficit & shore tank fill slowdown", "severity": "High"},
        {"stage": "4. Environmental", "impact": "Harbor hydrocarbon sheen hazard", "severity": "Critical"},
    ],
    "blockage": [
        {"stage": "1. Primary Event", "impact": "Wax / Strainer Obstruction in Zone 3 (118 m)", "severity": "High"},
        {"stage": "2. Hydraulic", "impact": "Upstream inlet pressure surge & flow collapse", "severity": "High"},
        {"stage": "3. Mechanical", "impact": "Elevated pump discharge backpressure & heat", "severity": "Medium"},
    ],
    "pump": [
        {"stage": "1. Primary Event", "impact": "Cargo Pump #1 Cavitation / NPSHa < NPSHr", "severity": "High"},
        {"stage": "2. Mechanical", "impact": "Impeller vibration spike (>5.0 mm/s RMS) & bearing heat", "severity": "High"},
        {"stage": "3. Hydraulic", "impact": "Transfer flow collapse to <30% rated capacity", "severity": "Medium"},
    ],
    "valve": [
        {"stage": "1. Primary Event", "impact": "Main Valve MV-01 Actuator Jam / Torque Spike", "severity": "High"},
        {"stage": "2. Hydraulic", "impact": "Upstream pressure buildup against pump discharge", "severity": "Medium"},
        {"stage": "3. Operational", "impact": "Loss of automated flow throttling", "severity": "Medium"},
    ],
    "surge": [
        {"stage": "1. Primary Event", "impact": "Water-Hammer Pressure Transient (>11 bar)", "severity": "Critical"},
        {"stage": "2. Structural", "impact": "Barlow hoop stress spike & flange gasket fatigue", "severity": "Critical"},
        {"stage": "3. Safety", "impact": "Reduced MAOP safety margin at manifold inlet", "severity": "High"},
    ],
}


def analyze_root_cause(fault: str) -> Dict[str, object]:
    """Return suspected root cause, zone, and causal cascade chain."""
    key = fault if fault in CASCADE_MAP else "none"
    locations = {
        "none": "-",
        "leak": "Zone 2 (78 m)",
        "blockage": "Zone 3 (118 m)",
        "pump": "Cargo Pump #1",
        "valve": "Main Valve MV-01",
        "surge": "Manifold-Inlet",
    }
    return {
        "fault": key,
        "suspected_location": locations[key],
        "cascade": CASCADE_MAP[key],
    }
