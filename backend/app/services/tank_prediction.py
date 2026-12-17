"""Shore tank TK-101 fill rate, cargo offload completion, and multi-horizon forecasting."""
from __future__ import annotations

from typing import Any, Dict, List


def predict_tank_offload(
    flow_rate_m3h: float,
    tank_level_pct: float,
    tank_capacity_m3: float = 60_000.0,
    ship_cargo_m3: float = 39_987.0,
) -> Dict[str, Any]:
    """Estimate hours remaining to complete vessel cargo discharge and reach tank high-level alarm."""
    stored_m3 = (float(tank_level_pct) / 100.0) * float(tank_capacity_m3)
    headroom_m3 = max(0.0, tank_capacity_m3 * 0.90 - stored_m3)
    if flow_rate_m3h > 20.0:
        cargo_eta_hours = round(ship_cargo_m3 / flow_rate_m3h, 1)
        high_level_eta_hours = round(headroom_m3 / flow_rate_m3h, 1)
    else:
        cargo_eta_hours = None
        high_level_eta_hours = None

    horizon: List[Dict[str, Any]] = []
    for mins in (0, 15, 30, 45, 60, 90, 120):
        hrs = mins / 60.0
        added_m3 = min(ship_cargo_m3, max(0.0, flow_rate_m3h) * hrs)
        proj_tank_pct = min(99.5, ((stored_m3 + added_m3) / max(1.0, tank_capacity_m3)) * 100.0)
        band = 0.4 + 0.015 * mins
        horizon.append({
            "minutes_ahead": mins,
            "tank_level_pct": round(proj_tank_pct, 2),
            "upper_pct": round(min(100.0, proj_tank_pct + band), 2),
            "lower_pct": round(max(0.0, proj_tank_pct - band), 2),
            "cargo_remaining_m3": round(max(0.0, ship_cargo_m3 - added_m3), 0),
        })

    return {
        "stored_m3": round(stored_m3, 1),
        "headroom_to_90pct_m3": round(headroom_m3, 1),
        "offload_eta_hours": cargo_eta_hours,
        "high_level_alarm_eta_hours": high_level_eta_hours,
        "high_level_alarm": tank_level_pct >= 90.0,
        "horizon": horizon,
    }
