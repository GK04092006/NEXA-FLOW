"""Port Terminal Tank Farm Telemetry (Manual / Sensor / Camera) & Density Advisor routes."""
from __future__ import annotations

import math
import sqlite3
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.database import crud
from app.database.database import get_db
from app.services.pipeline_simulator import live_twin

router = APIRouter()

TANK_INPUT_STATE = {"mode": "manual"}  # Default strictly to manual-only (zero default values)


class SelectTankRequest(BaseModel):
    tank_name: str


class SourceModeRequest(BaseModel):
    mode: str = Field(pattern="^(sensor|manual|camera)$")
    clear_values: bool = False


class TankReadingRequest(BaseModel):
    data_source: str = Field(default="manual", pattern="^(sensor|manual|camera)$")
    level_percent: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    level_m3: Optional[float] = Field(default=None, ge=0.0)
    capacity_m3: Optional[float] = Field(default=None, gt=0.0)
    density_kgm3: Optional[float] = Field(default=None, ge=500.0, le=1200.0)
    sensor_temp_c: Optional[float] = Field(default=None, ge=-10.0, le=90.0)
    camera_confidence_pct: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    clear: bool = False


def _now_utc() -> str:
    return datetime.now(timezone.utc).strftime("%H:%M:%S UTC")


def _enrich_tank_rows(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    live_s = live_twin.twin.state
    global_mode = TANK_INPUT_STATE["mode"]
    out: List[Dict[str, Any]] = []

    for raw in rows:
        t = dict(raw)
        src = t.get("data_source") or global_mode
        t["data_source"] = src
        is_unmeasured = bool(t.get("unmeasured", 0))

        # Never synthesize default shore tank values when unmeasured; only cargo hold tracks live ship cargo
        if not is_unmeasured and t["name"] == "NEXAFLOW Cargo Hold":
            t["level_m3"] = round(float(live_s.ship_cargo_m3), 1)
            t["sensor_temp_c"] = round(float(live_s.pipeline_fluid_temp_c), 1)
            t["measured_density_kgm3"] = round(float(live_s.crude_density_kgm3), 1)

        cap = float(t.get("capacity_m3") or 0.0)
        if is_unmeasured or cap <= 0.0:
            t["level_m3"] = None
            t["level_percent"] = None
            t["headroom_m3"] = None
            t["safe_headroom_m3"] = None
            t["fill_state"] = "UNMEASURED"
            t["unmeasured"] = True
        else:
            lvl = float(t.get("level_m3") or 0.0)
            pct = round((lvl / cap) * 100.0, 1)
            t["level_m3"] = round(lvl, 1)
            t["level_percent"] = pct
            t["headroom_m3"] = round(max(0.0, cap - lvl), 1)
            t["safe_headroom_m3"] = round(max(0.0, cap * 0.95 - lvl), 1)
            t["unmeasured"] = False
            if pct >= 92.0:
                t["fill_state"] = "FULL"
            elif pct <= 3.0:
                t["fill_state"] = "EMPTY"
            else:
                t["fill_state"] = "AVAILABLE"

        t["is_active_target"] = t["name"] == live_twin.target_tank_name
        out.append(t)
    return out


def analyze_tanks(
    rows: List[Dict[str, Any]],
    density_kgm3: Optional[float],
    required_m3: Optional[float],
) -> Dict[str, Any]:
    """Classify full/empty port tanks and score best tank capacity from live Manual/Sensor/Camera values."""
    enriched = _enrich_tank_rows(rows)
    shore_tanks = [t for t in enriched if "Cargo Hold" not in t["name"]]

    full_tanks: List[str] = []
    empty_tanks: List[str] = []
    available_tanks: List[str] = []
    unmeasured_tanks: List[str] = []

    best_tank: Optional[Dict[str, Any]] = None
    best_score = -1.0

    for t in shore_tanks:
        state = t["fill_state"]
        if state == "UNMEASURED":
            unmeasured_tanks.append(t["name"])
            t["density_compatible"] = None
            t["hydrostatic_bar"] = None
            t["mass_tonnes"] = None
            t["max_safe_tonnes"] = None
            t["density_score"] = None
            t["capacity_score"] = None
            t["overall_score"] = None
            t["verdict"] = "AWAITING INPUT"
            t["is_best"] = False
            continue

        if state == "FULL":
            full_tanks.append(t["name"])
        elif state == "EMPTY":
            empty_tanks.append(t["name"])
        else:
            available_tanks.append(t["name"])

        tank_density = (
            float(density_kgm3)
            if density_kgm3 is not None
            else (float(t["measured_density_kgm3"]) if t.get("measured_density_kgm3") is not None else None)
        )
        d_min = float(t.get("min_density_kgm3", 780.0))
        d_max = float(t.get("max_density_kgm3", 940.0))
        d_opt = float(t.get("optimal_density_kgm3", 860.0))
        safe_headroom = float(t["safe_headroom_m3"])
        cap = float(t["capacity_m3"])
        lvl = float(t["level_m3"])
        pct = float(t["level_percent"])

        if tank_density is None:
            t["density_compatible"] = None
            t["hydrostatic_bar"] = None
            t["mass_tonnes"] = None
            t["max_safe_tonnes"] = None
            t["density_score"] = None
            t["capacity_score"] = None
            t["overall_score"] = None
            t["verdict"] = "NEED OIL DENSITY"
            t["is_best"] = False
            continue

        compatible = d_min <= tank_density <= d_max
        t["density_compatible"] = compatible

        shell_h_m = min(21.0, max(12.0, cap / 3200.0))
        fill_h_m = shell_h_m * (pct / 100.0)
        t["hydrostatic_bar"] = round((tank_density * 9.81 * fill_h_m) / 100000.0, 3)
        t["mass_tonnes"] = round((lvl * tank_density) / 1000.0, 1)
        t["max_safe_tonnes"] = round((cap * 0.95 * tank_density) / 1000.0, 1)

        if state == "FULL" or safe_headroom < 250.0:
            density_score = 0.0
            cap_score = 0.0
            overall = 0.0
            verdict = "FULL / BLOCKED"
        else:
            delta = abs(tank_density - d_opt)
            density_score = max(0.0, 100.0 - delta * 0.85) if compatible else max(5.0, 35.0 - delta * 0.35)

            req_vol = float(required_m3) if required_m3 is not None else min(cap * 0.5, safe_headroom)
            if safe_headroom >= req_vol:
                projected_fill_pct = ((lvl + req_vol) / cap) * 100.0
                cap_score = max(55.0, 100.0 - abs(78.0 - projected_fill_pct) * 0.7)
            else:
                cap_score = max(10.0, (safe_headroom / max(1.0, req_vol)) * 55.0)

            empty_bonus = 6.0 if state == "EMPTY" else 0.0
            overall = round(min(99.9, 0.55 * density_score + 0.45 * cap_score + empty_bonus), 1)
            verdict = (
                "IDEAL MATCH"
                if overall >= 82.0
                else ("SUITABLE" if compatible and (required_m3 is None or safe_headroom >= required_m3) else "LIMITED FIT")
            )

        t["density_score"] = round(density_score, 1)
        t["capacity_score"] = round(cap_score, 1)
        t["overall_score"] = overall
        t["verdict"] = verdict
        t["is_best"] = False

        if overall > best_score and state != "FULL":
            best_score = overall
            best_tank = t

    if best_tank is not None:
        best_tank["is_best"] = True

    if density_kgm3 is None and best_tank is None:
        reason = "Awaiting Manual / Sensor / Camera tank & oil density readings (no defaults applied)."
    elif best_tank is not None:
        d_used = density_kgm3 if density_kgm3 is not None else best_tank.get("measured_density_kgm3")
        reason = (
            f"{best_tank['name']} ({best_tank['capacity_m3']:,.0f} m³, {best_tank['fill_state']}) "
            f"offers {best_tank['safe_headroom_m3']:,.0f} m³ safe headroom for {float(d_used):.0f} kg/m³ oil density "
            f"[{best_tank['data_source'].upper()} source]."
        )
    else:
        reason = "All measured terminal shore tanks are at capacity."

    return {
        "mode": TANK_INPUT_STATE["mode"],
        "density_kgm3": round(density_kgm3, 1) if density_kgm3 is not None else None,
        "required_m3": round(required_m3, 1) if required_m3 is not None else None,
        "active_target_tank": live_twin.target_tank_name,
        "full_tanks": full_tanks,
        "empty_tanks": empty_tanks,
        "available_tanks": available_tanks,
        "unmeasured_tanks": unmeasured_tanks,
        "best_tank": best_tank,
        "best_reason": reason,
        "tanks": shore_tanks,
        "all_tanks": enriched,
    }


@router.get("")
def list_tanks(db: sqlite3.Connection = Depends(get_db)):
    rows = crud.get_tanks(db)
    return _enrich_tank_rows(rows)


def _build_analysis(
    db: sqlite3.Connection,
    density_kgm3: Optional[float] = None,
    required_m3: Optional[float] = None,
) -> Dict[str, Any]:
    rows = crud.get_tanks(db)
    live_s = live_twin.twin.state
    mode = TANK_INPUT_STATE["mode"]

    if mode == "manual":
        eff_density = density_kgm3
        eff_required = required_m3
    elif mode == "camera":
        enriched = _enrich_tank_rows(rows)
        cam_dens = next(
            (t.get("measured_density_kgm3") for t in enriched if t["data_source"] == "camera" and t.get("measured_density_kgm3") is not None),
            None,
        )
        eff_density = density_kgm3 if density_kgm3 is not None else cam_dens
        eff_required = required_m3
    else:
        eff_density = float(density_kgm3 if density_kgm3 is not None else live_s.crude_density_kgm3)
        eff_required = float(required_m3 if required_m3 is not None else min(50000.0, max(1000.0, live_s.ship_cargo_m3)))

    return analyze_tanks(rows, density_kgm3=eff_density, required_m3=eff_required)


@router.get("/analysis")
def get_tank_analysis(
    density_kgm3: Optional[float] = Query(default=None, ge=500.0, le=1200.0),
    required_m3: Optional[float] = Query(default=None, ge=100.0, le=150000.0),
    db: sqlite3.Connection = Depends(get_db),
):
    return _build_analysis(db=db, density_kgm3=density_kgm3, required_m3=required_m3)


@router.post("/source-mode")
def set_tank_source_mode(payload: SourceModeRequest, db: sqlite3.Connection = Depends(get_db)):
    TANK_INPUT_STATE["mode"] = payload.mode
    now = _now_utc()
    if payload.clear_values:
        db.execute(
            """
            UPDATE tanks
            SET data_source = ?, unmeasured = 1, measured_density_kgm3 = NULL,
                sensor_temp_c = NULL, camera_confidence_pct = NULL, last_updated = ?
            WHERE name NOT LIKE '%Cargo Hold%'
            """,
            (payload.mode, now),
        )
    else:
        live_s = live_twin.twin.state
        if payload.mode == "sensor":
            rows = crud.get_tanks(db)
            for row in rows:
                t = dict(row)
                if "Cargo Hold" in t["name"]:
                    continue
                cap = float(t["capacity_m3"] or 60000.0)
                if bool(t.get("unmeasured", 0)):
                    # Re-read baseline level from simulated gauge if previously cleared
                    db.execute("UPDATE tanks SET unmeasured = 0 WHERE id = ?", (t["id"],))
                temp_c = round(float(live_s.pipeline_fluid_temp_c), 1)
                dens = round(float(t.get("optimal_density_kgm3") or live_s.crude_density_kgm3) * (1.0 - 0.00072 * (temp_c - 15.0)), 1)
                db.execute(
                    """
                    UPDATE tanks
                    SET data_source = 'sensor', unmeasured = 0, measured_density_kgm3 = ?,
                        sensor_temp_c = ?, last_updated = ?
                    WHERE id = ?
                    """,
                    (dens, temp_c, now, t["id"]),
                )
        else:
            db.execute(
                "UPDATE tanks SET data_source = ?, last_updated = ? WHERE name NOT LIKE '%Cargo Hold%'",
                (payload.mode, now),
            )
    db.commit()
    live_twin._add_event(
        f"Tank Telemetry source set to {payload.mode.upper()}" + (" (values cleared)" if payload.clear_values else ""),
        "#38bdf8",
    )
    return _build_analysis(db=db)


@router.post("/sync-sensors")
def sync_tanks_from_sensors(db: sqlite3.Connection = Depends(get_db)):
    """Pull fresh SCADA level radar (LT-10x) and fluid densitometer readings into all shore tanks."""
    TANK_INPUT_STATE["mode"] = "sensor"
    live_s = live_twin.twin.state
    now = _now_utc()
    rows = crud.get_tanks(db)
    for row in rows:
        t = dict(row)
        if "Cargo Hold" in t["name"]:
            continue
        temp_c = round(float(live_s.pipeline_fluid_temp_c) + 0.3 * math.sin(float(t["id"])), 1)
        dens = round(float(live_s.crude_density_kgm3) * (1.0 - 0.00072 * (temp_c - 25.0)), 1)
        if t["name"] == live_twin.target_tank_name and t["name"] == "TK-101 Shore Tank":
            lvl = round(float(live_s.tank_current_volume_m3), 1)
        else:
            lvl = float(t["level_m3"] or 0.0)
        db.execute(
            """
            UPDATE tanks
            SET data_source = 'sensor', unmeasured = 0, level_m3 = ?, measured_density_kgm3 = ?,
                sensor_temp_c = ?, last_updated = ?
            WHERE id = ?
            """,
            (lvl, dens, temp_c, now, t["id"]),
        )
    db.commit()
    live_twin._add_event("SCADA Radar & Coriolis Tank Sensors synchronized", "#22c55e")
    return _build_analysis(db=db)


@router.post("/{tank_id}/reading")
def update_tank_reading(tank_id: int, payload: TankReadingRequest, db: sqlite3.Connection = Depends(get_db)):
    """Set a live Manual, Sensor, or Camera-measured value for a specific tank (no defaults injected)."""
    row = db.execute("SELECT * FROM tanks WHERE id = ?", (tank_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Tank not found")
    t = dict(row)
    now = _now_utc()

    if payload.clear:
        db.execute(
            """
            UPDATE tanks
            SET data_source = ?, unmeasured = 1, measured_density_kgm3 = NULL,
                sensor_temp_c = NULL, camera_confidence_pct = NULL, last_updated = ?
            WHERE id = ?
            """,
            (payload.data_source, now, tank_id),
        )
        db.commit()
        return _build_analysis(db=db)

    cap = float(payload.capacity_m3) if payload.capacity_m3 is not None else float(t["capacity_m3"])
    if payload.level_m3 is not None:
        lvl = min(cap, float(payload.level_m3))
    elif payload.level_percent is not None:
        lvl = round((float(payload.level_percent) / 100.0) * cap, 1)
    else:
        lvl = float(t["level_m3"] or 0.0)

    dens = payload.density_kgm3 if payload.density_kgm3 is not None else t.get("measured_density_kgm3")
    temp_c = payload.sensor_temp_c if payload.sensor_temp_c is not None else t.get("sensor_temp_c")
    cam_conf = payload.camera_confidence_pct if payload.camera_confidence_pct is not None else t.get("camera_confidence_pct")

    pct = (lvl / cap) * 100.0 if cap > 0 else 0.0
    status = "Full" if pct >= 92.0 else ("Empty" if pct <= 3.0 else "Normal")

    db.execute(
        """
        UPDATE tanks
        SET capacity_m3 = ?, level_m3 = ?, status = ?, data_source = ?, unmeasured = 0,
            measured_density_kgm3 = ?, sensor_temp_c = ?, camera_confidence_pct = ?, last_updated = ?
        WHERE id = ?
        """,
        (cap, lvl, status, payload.data_source, dens, temp_c, cam_conf, now, tank_id),
    )
    db.commit()
    TANK_INPUT_STATE["mode"] = payload.data_source
    live_twin._add_event(
        f"{t['name']} updated via {payload.data_source.upper()}: {pct:.1f}% ({lvl:,.0f} m³)",
        "#a78bfa" if payload.data_source == "camera" else "#38bdf8",
    )
    return _build_analysis(db=db, density_kgm3=dens)


@router.post("/select-target")
def select_target_tank(payload: SelectTankRequest, db: sqlite3.Connection = Depends(get_db)):
    row = db.execute("SELECT * FROM tanks WHERE name = ?", (payload.tank_name,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Tank not found")
    t = dict(row)
    if bool(t.get("unmeasured", 1)):
        raise HTTPException(status_code=400, detail="Enter manual level/density for this tank before routing flow")
    live_twin.target_tank_name = payload.tank_name
    cap = float(t["capacity_m3"] or 60000.0)
    lvl = float(t["level_m3"] or 0.0)
    live_twin.twin.state.tank_capacity_m3 = cap
    live_twin.twin.state.tank_current_volume_m3 = round(lvl, 1)
    live_twin.twin.state.tank_level_pct = round((lvl / cap) * 100.0, 3) if cap > 0 else 0.0
    live_twin._add_event(f"Manifold routed to shore tank {payload.tank_name}", "#38bdf8")
    return _build_analysis(db=db)
