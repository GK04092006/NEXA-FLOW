"""ISO 17776 risk matrix, ALARP compliance, and plant health score calculation."""
from __future__ import annotations

from typing import Any, Dict


def compute_iso17776_risk(risk_pct: float, fault: str = "none", inlet_pressure_bar: float = 6.7) -> Dict[str, Any]:
    """Map continuous risk % and fault state to ISO 17776 5x5 matrix coordinates and ALARP status."""
    likelihood = 1 if fault == "none" else (4 if fault in ("leak", "surge") else 3)
    consequence = 2 if fault == "none" else 4
    matrix_score = likelihood * consequence

    risk_level = (
        "LOW" if risk_pct <= 30.0
        else "MEDIUM" if risk_pct <= 60.0
        else "HIGH" if risk_pct <= 80.0
        else "CRITICAL"
    )
    alarp_status = (
        "Broadly Acceptable" if matrix_score <= 4
        else "Tolerable (ALARP)" if matrix_score <= 9
        else "Intolerable — Immediate Mitigation"
    )
    health_score = round(max(0.0, min(100.0, 100.0 - risk_pct)), 1)
    financial_exposure_usd = round(
        (2_500.0 if fault == "none" else 145_000.0 if fault == "leak" else 92_000.0)
        * (1.0 + max(0.0, inlet_pressure_bar - 6.7) * 0.05),
        0,
    )
    return {
        "risk_pct": round(risk_pct, 1),
        "health_score": health_score,
        "risk_level": risk_level,
        "likelihood": likelihood,
        "consequence": consequence,
        "matrix_score": matrix_score,
        "alarp_status": alarp_status,
        "financial_exposure_usd": financial_exposure_usd,
    }
