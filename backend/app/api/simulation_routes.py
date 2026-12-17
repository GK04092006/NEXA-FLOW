"""Simulation and Live Digital Twin control routes."""
from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from app.services.digital_twin import (
    control_twin,
    get_twin_snapshot,
    inject_twin_fault,
    run_batch_scenario,
    run_whatif_fork,
    step_twin,
    update_twin_setpoints,
)
from app.services.pipeline_simulator import live_twin
from app.utils.calculations import locate_tdoa

router = APIRouter()


class ScenarioRequest(BaseModel):
    scenario: str = "normal"
    duration_minutes: int = Field(default=60, ge=1, le=1440)
    target_rpm: float = Field(default=1450.0, ge=0.0, le=2400.0)
    target_valve_pct: float = Field(default=85.0, ge=0.0, le=100.0)


class SetpointsRequest(BaseModel):
    target_rpm: float = Field(default=1450.0, ge=0.0, le=2400.0)
    target_valve_pct: float = Field(default=85.0, ge=0.0, le=100.0)


class FaultRequest(BaseModel):
    fault: str = "none"


class ControlRequest(BaseModel):
    action: str = Field(pattern="^(start|stop|pause|reset)$")


class InterlockRequest(BaseModel):
    enabled: bool = True


class EnvironmentRequest(BaseModel):
    sea_state: int | None = Field(default=None, ge=0, le=8)
    ambient_temp_c: float | None = Field(default=None, ge=0.0, le=50.0)
    crude_grade: str | None = None


class TdoaRequest(BaseModel):
    delta_t_ms: float = Field(default=5.0, ge=-250.0, le=250.0)
    wave_speed_ms: float = Field(default=1200.0, ge=500.0, le=2000.0)


class PipeControlRequest(BaseModel):
    manual_mode: bool | None = None
    pipe_open: bool | None = None
    target_valve_pct: float | None = Field(default=None, ge=0.0, le=100.0)
    zone_1_open: bool | None = None
    zone_2_open: bool | None = None
    zone_3_open: bool | None = None


class CameraDetectRequest(BaseModel):
    fault: str = "leak"
    confidence_pct: float = Field(default=96.4, ge=0.0, le=100.0)
    zone: str | int = "Zone 2 (78 m)"
    message: str = "Live CV camera detected hydrocarbon leak plume on transfer line."


class WhatIfRequest(BaseModel):
    target_rpm: float = Field(default=1850.0, ge=0.0, le=2400.0)
    target_valve_pct: float = Field(default=95.0, ge=0.0, le=100.0)
    fault: str = "none"
    steps: int = Field(default=24, ge=5, le=120)


@router.post("/run")
def run_simulation(request: ScenarioRequest):
    return run_batch_scenario(
        scenario=request.scenario,
        duration_minutes=request.duration_minutes,
        target_rpm=request.target_rpm,
        target_valve_pct=request.target_valve_pct,
    )


@router.get("/state")
def get_state():
    return get_twin_snapshot()


@router.post("/step")
def step_state():
    return step_twin()


@router.post("/control")
def control_state(request: ControlRequest):
    return control_twin(request.action)


@router.post("/setpoints")
def set_setpoints(request: SetpointsRequest):
    return update_twin_setpoints(request.target_rpm, request.target_valve_pct)


@router.post("/fault")
def set_fault(request: FaultRequest):
    return inject_twin_fault(request.fault)


@router.post("/whatif")
def whatif_fork(request: WhatIfRequest):
    return run_whatif_fork(
        target_rpm=request.target_rpm,
        target_valve_pct=request.target_valve_pct,
        fault=request.fault,
        steps=request.steps,
    )


@router.post("/esd")
def trigger_esd():
    return live_twin.trigger_esd()


@router.post("/interlock")
def toggle_interlock(request: InterlockRequest):
    return live_twin.set_auto_interlock(request.enabled)


@router.post("/environment")
def update_environment(request: EnvironmentRequest):
    return live_twin.set_environment(
        sea_state=request.sea_state,
        ambient_temp_c=request.ambient_temp_c,
        crude_grade=request.crude_grade,
    )


@router.post("/pigging/start")
def start_pigging():
    return live_twin.launch_pig()


@router.post("/pipe-control")
def manual_pipe_control(request: PipeControlRequest):
    return live_twin.set_manual_pipe(
        manual_mode=request.manual_mode,
        pipe_open=request.pipe_open,
        target_valve_pct=request.target_valve_pct,
        zone_1_open=request.zone_1_open,
        zone_2_open=request.zone_2_open,
        zone_3_open=request.zone_3_open,
    )


@router.post("/camera-detect")
def camera_detect(request: CameraDetectRequest):
    return live_twin.report_camera_perception(
        fault=request.fault,
        confidence_pct=request.confidence_pct,
        zone=request.zone,
        message=request.message,
    )


@router.post("/tdoa")
def compute_tdoa_location(request: TdoaRequest):
    dist = locate_tdoa(request.delta_t_ms / 1000.0, pipe_length_m=150.0, wave_speed_ms=request.wave_speed_ms)
    zone = "Zone 1 (0–50 m)" if dist < 50 else ("Zone 2 (50–100 m)" if dist <= 100 else "Zone 3 (100–150 m)")
    return {"estimated_location_m": dist, "zone": zone, "pipe_length_m": 150.0}


@router.get("/scada")
def scada_tags():
    return {"tags": live_twin.get_scada_tags()}


@router.get("/export/csv")
def export_csv():
    header = "UTC_Time,Step,Pump_RPM,Valve_Pct,Flow_m3h,Inlet_bar,Outlet_bar,Tank_Pct,Fault\n"
    rows = "\n".join(
        f"{r['time']},{r['step']},{r['rpm']},{r['valve']},{r['flow']},{r['inlet']},{r['outlet']},{r['tank']},{r['fault']}"
        for r in live_twin.log_rows
    )
    return PlainTextResponse(
        content=header + rows,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=mt_oceanic_pioneer_telemetry.csv"},
    )
