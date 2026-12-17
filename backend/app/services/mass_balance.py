"""Mass balance service tracking cargo offload vs pipeline flow vs shore tank accumulation."""
from __future__ import annotations

from typing import Any, Dict


def evaluate_mass_balance(
    pump_flow_m3h: float,
    outlet_flow_m3h: float,
    tank_volume_m3: float,
    tank_capacity_m3: float = 60_000.0,
    ship_cargo_m3: float = 39_987.0,
) -> Dict[str, Any]:
    """Compute instantaneous mass balance discrepancy across the transfer line."""
    imbalance_m3h = max(0.0, float(pump_flow_m3h) - float(outlet_flow_m3h))
    imbalance_pct = (imbalance_m3h / max(1.0, float(pump_flow_m3h))) * 100.0
    fill_pct = (float(tank_volume_m3) / max(1.0, float(tank_capacity_m3))) * 100.0
    return {
        "inlet_flow_m3h": round(pump_flow_m3h, 2),
        "outlet_flow_m3h": round(outlet_flow_m3h, 2),
        "imbalance_m3h": round(imbalance_m3h, 2),
        "imbalance_pct": round(imbalance_pct, 2),
        "tank_fill_pct": round(fill_pct, 2),
        "ship_cargo_remaining_m3": round(ship_cargo_m3, 1),
        "leak_suspected": imbalance_pct > 5.0,
    }
