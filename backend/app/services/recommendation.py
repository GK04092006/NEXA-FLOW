"""Operator mitigation recommendations engine."""
from __future__ import annotations

from typing import Dict, List


RECOMMENDATIONS: Dict[str, str] = {
    "none": "All pipeline zones nominal. Acoustic pressure-wave monitors aligned. Maintain 1450 RPM discharge profile.",
    "leak": "CRITICAL: Acoustic negative-pressure wave detected at 78 m (Zone 2). Throttle pump to 800 RPM and close MV-01 ESD valve.",
    "blockage": "HIGH DELTA-P: Upstream pressure rising with reduced shore flow. Inspect strainers and pig launcher in Zone 3.",
    "pump": "PUMP CAVITATION: Discharge head collapsed. Switchover to standby cargo pump #2 and vent suction line.",
    "valve": "ACTUATOR JAM: Main valve feedback mismatch. Switch hydraulic power unit to manual bypass.",
    "surge": "WATER HAMMER RISK: Pressure transient exceeding normal operating envelope. Open surge relief bypass immediately.",
}


def get_recommendation(fault: str = "none", risk_pct: float = 4.2) -> Dict[str, object]:
    """Return immediate operator action and checklist for the active state."""
    key = fault if fault in RECOMMENDATIONS else "none"
    actions: List[str] = [RECOMMENDATIONS[key]]
    if risk_pct > 60.0 and key != "none":
        actions.append("Notify Harbor Master and activate Tier-1 emergency response checklist.")
    if risk_pct <= 30.0:
        actions.append("Continue Kepware OPC-UA 500 ms telemetry monitoring.")
    return {
        "primary_recommendation": RECOMMENDATIONS[key],
        "actions": actions,
    }
