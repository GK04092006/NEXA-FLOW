"""backend/app/services/pipeline_simulator.py
Live stateful Digital Twin simulator service wrapping `simulation.simulator.PipelineTwinSystem`
with telemetry history, event log, OPC-UA/SCADA tag mapping, and What-If scenario forking.
"""
from __future__ import annotations

import math
import random
from collections import deque
from datetime import datetime, timezone
from typing import Any, Deque, Dict, List, Optional

from app.config import KEPWARE_CHANNEL, KEPWARE_ENDPOINT
from app.database import crud
from app.database.database import get_connection, init_db
from app.ml.anomaly_detection import AnomalyDetector
from app.ml.failure_prediction import FailurePredictor
from app.services.health_score import compute_iso17776_risk
from app.services.leakage_detector import detect_leakage
from app.services.mass_balance import evaluate_mass_balance
from app.services.recommendation import get_recommendation
from app.services.root_cause import analyze_root_cause
from app.services.tank_prediction import predict_tank_offload
from app.utils.calculations import ScalarKalmanFilter, compute_barlow_fea, compute_hydraulics
from simulation.simulator import OilShipSimulator, PipelineTwinSystem, SystemState


class LiveDigitalTwinService:
    """Singleton stateful digital twin orchestrator for NEXAFLOW."""

    def __init__(self) -> None:
        self.twin = PipelineTwinSystem(stochastic=True)
        self.running: bool = True
        self.paused: bool = False
        self.esd_active: bool = False
        self.auto_esd: bool = False
        self.target_tank_name: str = ""
        self.history: Deque[Dict[str, Any]] = deque(maxlen=61)
        self.log_rows: Deque[Dict[str, Any]] = deque(maxlen=40)
        self.events: Deque[Dict[str, str]] = deque(maxlen=25)
        self.kalman = ScalarKalmanFilter(process_variance=1e-3, measurement_variance=0.08, initial_estimate=1800.0)
        self.anomaly_detector = AnomalyDetector()
        self.failure_predictor = FailurePredictor()
        self._seed_initial_history()

    def _seed_initial_history(self) -> None:
        self.history.clear()
        self.log_rows.clear()
        self.events.clear()
        for i in range(61):
            ramp = 1.0 - math.exp(-i / 11.0)
            flow = 1560.0 + 240.0 * ramp + math.sin(i * 0.25) * 6.0
            inlet = 6.2 + 0.5 * ramp + math.sin(i * 0.2) * 0.03
            outlet = 5.75 + 0.35 * ramp + math.cos(i * 0.2) * 0.025
            self.history.append({
                "min": i,
                "flow": round(flow, 1),
                "raw_flow": round(flow + math.sin(i) * 18.0, 1),
                "inlet": round(inlet, 2),
                "outlet": round(outlet, 2),
                "tank": round(43.2 + (i / 60.0) * 1.8, 2),
            })
        s = self.twin.state
        self.log_rows.appendleft({
            "time": s.timestamp,
            "step": s.simulation_step,
            "rpm": round(s.pump_rpm),
            "valve": round(s.valve_position_pct),
            "flow": round(s.pipeline_flow_rate_m3h),
            "inlet": round(s.pipeline_inlet_pressure_bar, 1),
            "outlet": round(s.pipeline_outlet_pressure_bar, 1),
            "tank": round(s.tank_level_pct, 1),
            "fault": "Nominal",
        })
        self.events.extend([
            {"time": s.timestamp, "msg": "System running - Nominal", "color": "#22c55e"},
            {"time": s.timestamp, "msg": "Pump speed set to 1450 RPM", "color": "#f59e0b"},
            {"time": s.timestamp, "msg": "Valve opening set to 85 %", "color": "#eab308"},
            {"time": s.timestamp, "msg": "Simulation started", "color": "#ef4444"},
        ])

    def _advance_active_tank(self, d_vol: float, _prev_vol: float) -> None:
        if d_vol <= 0.0 or not self.target_tank_name:
            return
        try:
            init_db()
            conn = get_connection()
            try:
                row = conn.execute("SELECT * FROM tanks WHERE name = ?", (self.target_tank_name,)).fetchone()
                if row:
                    t = dict(row)
                    if bool(t.get("unmeasured", 1)):
                        return
                    cap = float(t["capacity_m3"] or 60000.0)
                    cur_lvl = float(t["level_m3"] or 0.0)
                    lvl = min(cap * 0.992, cur_lvl + d_vol)
                    pct = (lvl / cap) * 100.0 if cap > 0 else 0.0
                    status = "Full" if pct >= 92.0 else ("Empty" if pct <= 3.0 else "Receiving")
                    now_str = datetime.now(timezone.utc).strftime("%H:%M:%S UTC")
                    conn.execute(
                        "UPDATE tanks SET level_m3 = ?, status = ?, unmeasured = 0, last_updated = ? WHERE id = ?",
                        (round(lvl, 1), status, now_str, t["id"]),
                    )
                    conn.commit()
                    # Reflect active receiving tank capacity & % on live state
                    self.twin.state.tank_capacity_m3 = cap
                    self.twin.state.tank_current_volume_m3 = round(lvl, 1)
                    self.twin.state.tank_level_pct = round(pct, 3)
            finally:
                conn.close()
        except Exception:
            pass

    def _add_event(self, msg: str, color: str = "#38bdf8") -> None:
        t = datetime.now(timezone.utc).strftime("%H:%M:%S")
        self.events.appendleft({"time": t, "msg": msg, "color": color})

    def _persist_alert(self, severity: str, title: str, message: str) -> None:
        try:
            init_db()
            conn = get_connection()
            try:
                crud.create_alert(conn, pipeline_id=1, severity=severity, title=title, message=message)
            finally:
                conn.close()
        except Exception:
            pass

    def step(self) -> Dict[str, Any]:
        if self.running and not self.paused:
            was_pig = self.twin.state.pig_active
            was_fault = self.twin.state.fault
            prev_vol = float(self.twin.state.tank_current_volume_m3)
            s = self.twin.step(dt=1.2)
            # Sync automatic tank fill into the active target tank row in SQLite when pipe is open
            pipe_flowing = s.pipe_open and s.zone_1_open and s.zone_2_open and s.zone_3_open and s.pipeline_flow_rate_m3h > 20.0
            if pipe_flowing:
                d_vol = max(0.0, (s.pipeline_flow_rate_m3h / 3600.0) * 1.2 * 48.0)
                self._advance_active_tank(d_vol, prev_vol)
            if was_fault == "blockage" and s.fault == "none":
                self._add_event("Smart PIG cleared Zone 3 wax blockage!", "#22c55e")
            if was_pig and not s.pig_active:
                self._add_event(f"Smart PIG Run #{s.pig_run_count} completed at 150 m", "#22c55e")
            # Optional Auto-Mitigation Safety Interlock
            if self.auto_esd and not self.esd_active and (
                s.pipeline_inlet_pressure_bar > 15.0 or s.fault in ("leak", "surge")
            ):
                self.esd_active = True
                self.twin.trigger_esd()
                self._add_event(
                    f"AUTO-ESD INTERLOCK TRIPPED ({s.fault.upper()} / {s.pipeline_inlet_pressure_bar:.1f} bar)",
                    "#ef4444",
                )
            last_min = self.history[-1]["min"] if self.history else 0
            raw_flow = s.pipeline_flow_rate_m3h + (random.random() - 0.5) * 45.0
            fused_flow, _ = self.kalman.fuse([s.pipeline_flow_rate_m3h, raw_flow])
            self.history.append({
                "min": last_min + 1,
                "flow": round(s.pipeline_flow_rate_m3h, 1),
                "raw_flow": round(raw_flow, 1),
                "kalman_flow": round(fused_flow, 1),
                "inlet": round(s.pipeline_inlet_pressure_bar, 2),
                "outlet": round(s.pipeline_outlet_pressure_bar, 2),
                "tank": round(s.tank_level_pct, 2),
            })
            fault_labels = {
                "none": "Nominal",
                "leak": "Leakage",
                "blockage": "Blockage",
                "pump": "Pump Fail",
                "valve": "Valve Jam",
                "surge": "Surge",
            }
            self.log_rows.appendleft({
                "time": s.timestamp,
                "step": s.simulation_step,
                "rpm": round(s.pump_rpm),
                "valve": round(s.valve_position_pct),
                "flow": round(s.pipeline_flow_rate_m3h),
                "inlet": round(s.pipeline_inlet_pressure_bar, 1),
                "outlet": round(s.pipeline_outlet_pressure_bar, 1),
                "tank": round(s.tank_level_pct, 1),
                "fault": fault_labels.get(s.fault, s.fault),
            })
        return self.snapshot()

    def control(self, action: str) -> Dict[str, Any]:
        if action == "start":
            self.running = True
            self.paused = False
            self._add_event("Simulation running", "#22c55e")
        elif action == "stop":
            self.running = False
            self._add_event("Simulation stopped", "#94a3b8")
        elif action == "pause":
            self.paused = not self.paused
            self._add_event("Simulation paused" if self.paused else "Simulation resumed", "#f59e0b")
        elif action == "reset":
            self.twin = PipelineTwinSystem(stochastic=True)
            self.running = True
            self.paused = False
            self.esd_active = False
            self.target_tank_name = ""
            try:
                init_db()
                conn = get_connection()
                try:
                    now_str = datetime.now(timezone.utc).strftime("%H:%M:%S UTC")
                    conn.execute(
                        """
                        UPDATE tanks
                        SET level_m3 = 0.0, status = 'Unmeasured', data_source = 'manual', unmeasured = 1,
                            measured_density_kgm3 = NULL, sensor_temp_c = NULL, camera_confidence_pct = NULL, last_updated = ?
                        WHERE name NOT LIKE '%Cargo Hold%'
                        """,
                        (now_str,),
                    )
                    conn.commit()
                finally:
                    conn.close()
            except Exception:
                pass
            self._seed_initial_history()
            self._add_event("Digital twin reset (shore tanks cleared to manual-only)", "#38bdf8")
        return self.snapshot()

    def trigger_esd(self) -> Dict[str, Any]:
        self.esd_active = True
        self.twin.trigger_esd()
        self._add_event("ESD LEVEL-1 TRIP: Pump 0 RPM, MV-01 Closed", "#ef4444")
        self._persist_alert("Critical", "ESD Level-1 Trip Activated", "Emergency shutdown engaged: Cargo Pump 0 RPM, MV-01 isolated.")
        return self.snapshot()

    def set_auto_interlock(self, enabled: bool) -> Dict[str, Any]:
        self.auto_esd = bool(enabled)
        self._add_event(
            "Auto-Safety ESD Interlock ARMED" if self.auto_esd else "Auto-Safety ESD Interlock DISARMED",
            "#38bdf8",
        )
        return self.snapshot()

    def set_environment(
        self,
        sea_state: Optional[int] = None,
        ambient_temp_c: Optional[float] = None,
        crude_grade: Optional[str] = None,
    ) -> Dict[str, Any]:
        self.twin.set_environment(sea_state=sea_state, ambient_temp_c=ambient_temp_c, crude_grade=crude_grade)
        if sea_state is not None:
            self._add_event(f"Beaufort Sea State updated to {self.twin.state.ship_sea_state}", "#38bdf8")
        if ambient_temp_c is not None:
            self._add_event(f"Ambient temp updated to {self.twin.state.ship_ambient_temp_c:.1f} °C", "#38bdf8")
        if crude_grade is not None:
            self._add_event(f"Crude grade switched to {self.twin.state.crude_grade}", "#a78bfa")
        return self.snapshot()

    def launch_pig(self) -> Dict[str, Any]:
        self.twin.launch_pig()
        self._add_event("Smart PIG launched at 0 m (Inspection & Wax Cleaning)", "#f59e0b")
        self._persist_alert("Info", "Smart PIG Run Launched", "Inspection gauge travelling from 0 m launcher to 150 m receiver.")
        return self.snapshot()

    def set_manual_pipe(
        self,
        manual_mode: Optional[bool] = None,
        pipe_open: Optional[bool] = None,
        target_valve_pct: Optional[float] = None,
        zone_1_open: Optional[bool] = None,
        zone_2_open: Optional[bool] = None,
        zone_3_open: Optional[bool] = None,
    ) -> Dict[str, Any]:
        self.twin.set_manual_pipe(
            manual_mode=manual_mode,
            pipe_open=pipe_open,
            target_valve_pct=target_valve_pct,
            zone_1_open=zone_1_open,
            zone_2_open=zone_2_open,
            zone_3_open=zone_3_open,
        )
        self.twin.step()
        s = self.twin.state
        state_lbl = "OPEN" if s.pipe_open else "CLOSED"
        mode_lbl = "MANUAL" if s.manual_mode else "AUTO"
        self._add_event(
            f"Pipe Control [{mode_lbl}]: Line {state_lbl} ({round(s.target_valve_pct)}% · Z1:{int(s.zone_1_open)} Z2:{int(s.zone_2_open)} Z3:{int(s.zone_3_open)})",
            "#38bdf8" if s.pipe_open else "#f59e0b",
        )
        return self.snapshot()

    def report_camera_perception(self, fault: str, confidence_pct: float, zone: str, message: str) -> Dict[str, Any]:
        norm = PipelineTwinSystem.normalize_fault_name(fault)
        if norm != "none":
            self.twin.set_fault(norm)
            self._add_event(f"AI CAMERA: {message} ({confidence_pct:.1f}%)", "#ef4444")
            self._persist_alert("Critical", f"AI Camera Detected {norm.upper()} ({zone})", f"{message} (Confidence: {confidence_pct:.1f}%)")
        else:
            self._add_event(f"AI Camera Watch: {zone} verified nominal", "#22c55e")
        return self.snapshot()

    def set_setpoints(self, target_rpm: float, target_valve_pct: float) -> Dict[str, Any]:
        if target_rpm > 0 or target_valve_pct > 0:
            self.esd_active = False
            self.twin.state.pump_is_running = True
        if round(target_rpm) != round(self.twin.state.target_rpm):
            self._add_event(f"Pump speed set to {round(target_rpm)} RPM", "#f59e0b")
        if round(target_valve_pct) != round(self.twin.state.target_valve_pct):
            self._add_event(f"Valve opening set to {round(target_valve_pct)} %", "#eab308")
        self.twin.set_setpoints(target_rpm=target_rpm, target_valve_pct=target_valve_pct)
        return self.snapshot()

    def inject_fault(self, fault: str) -> Dict[str, Any]:
        norm = PipelineTwinSystem.normalize_fault_name(fault)
        self.twin.set_fault(norm)
        msgs = {
            "none": "Fault cleared — System nominal",
            "leak": "FAULT: Pipeline Leakage detected in Zone 2",
            "blockage": "FAULT: Partial Blockage detected upstream TK-101",
            "pump": "FAULT: Cargo Pump Cavitation / Speed Drop",
            "valve": "FAULT: Main Control Valve Actuation Jam",
            "surge": "FAULT: Hydraulic Pressure Surge (>11 bar)",
        }
        self._add_event(msgs.get(norm, "Fault changed"), "#22c55e" if norm == "none" else "#ef4444")
        if norm != "none":
            self._persist_alert(
                "Critical" if norm in ("leak", "surge") else "Warning",
                f"{norm.upper()} Fault Injected",
                msgs.get(norm, "Fault active on NEXAFLOW transfer line."),
            )
        return self.snapshot()

    def get_spatial_profile(self) -> List[Dict[str, float]]:
        """Compute 16-node pressure (bar) and Barlow Von Mises stress (MPa) profile along 0-150 m."""
        s = self.twin.state
        p_in = float(s.pipeline_inlet_pressure_bar)
        p_out = float(s.pipeline_outlet_pressure_bar)
        pts: List[Dict[str, float]] = []
        for idx in range(16):
            x_m = idx * 10.0
            u = x_m / 150.0
            if s.fault == "leak":
                # Steeper pressure decay downstream of Zone 2 leak at 78 m
                if x_m <= 78.0:
                    p = p_in - (p_in - (p_in + p_out) * 0.52) * (x_m / 78.0)
                else:
                    p_mid = (p_in + p_out) * 0.52
                    p = p_mid - (p_mid - p_out) * ((x_m - 78.0) / 72.0)
            elif s.fault == "blockage":
                # Sharp differential pressure drop across Zone 3 blockage at 118 m
                p = p_in - 0.12 * (p_in - p_out) * u if x_m < 118.0 else p_out + 0.08 * (p_in - p_out) * (1.0 - u)
            else:
                p = p_in - (p_in - p_out) * u
            vm = compute_barlow_fea(p)["von_mises_mpa"]
            pts.append({"distance_m": x_m, "pressure_bar": round(p, 2), "von_mises_mpa": vm})
        return pts

    def run_whatif(self, target_rpm: float, target_valve_pct: float, fault: str = "none", steps: int = 24) -> Dict[str, Any]:
        """Fork current twin state into a sandbox and simulate hypothetical changes."""
        forked = PipelineTwinSystem(initial_state=self.twin.state.clone(), stochastic=False)
        norm = PipelineTwinSystem.normalize_fault_name(fault)
        forked.set_setpoints(target_rpm=target_rpm, target_valve_pct=target_valve_pct)
        forked.set_fault(norm)

        proj_series: List[float] = []
        last_snap = forked.state.clone()
        for _ in range(steps):
            last_snap = forked.step(dt=1.2)
            proj_series.append(round(last_snap.pipeline_flow_rate_m3h, 1))

        base = self.twin.state
        delta_flow = round(last_snap.pipeline_flow_rate_m3h - base.pipeline_flow_rate_m3h)
        delta_press = round(last_snap.pipeline_inlet_pressure_bar - base.pipeline_inlet_pressure_bar, 1)
        eta_hours = round(base.ship_cargo_m3 / last_snap.pipeline_flow_rate_m3h, 1) if last_snap.pipeline_flow_rate_m3h > 20 else None
        is_safe = last_snap.risk_pct <= 55.0 and last_snap.pipeline_inlet_pressure_bar <= 18.0
        return {
            "projected_flow_m3h": round(last_snap.pipeline_flow_rate_m3h),
            "delta_flow_m3h": delta_flow,
            "projected_inlet_bar": round(last_snap.pipeline_inlet_pressure_bar, 1),
            "delta_inlet_bar": delta_press,
            "projected_risk_pct": round(last_snap.risk_pct, 1),
            "risk_level": last_snap.risk_level,
            "offload_eta_hours": eta_hours,
            "is_safe": is_safe,
            "series": proj_series,
        }

    def get_scada_tags(self) -> List[Dict[str, Any]]:
        s = self.twin.state
        return [
            {"node_id": "ns=2;s=MT_Oceanic.Cargo.FlowRate", "tag": "FT-101 Discharge Flow", "value": round(s.pipeline_flow_rate_m3h, 1), "unit": "m³/h", "quality": "GOOD", "scan_rate": "500 ms", "subsystem": "Pipeline"},
            {"node_id": "ns=2;s=MT_Oceanic.Pump1.SpeedRPM", "tag": "CP-01 Pump Speed", "value": round(s.pump_rpm), "unit": "RPM", "quality": "BAD" if s.fault == "pump" else "GOOD", "scan_rate": "250 ms", "subsystem": "Pump"},
            {"node_id": "ns=2;s=MT_Oceanic.Pump1.DischargeP", "tag": "PT-102 Pump Out", "value": round(s.pump_discharge_pressure_bar, 2), "unit": "bar", "quality": "GOOD", "scan_rate": "250 ms", "subsystem": "Pump"},
            {"node_id": "ns=2;s=MT_Oceanic.Valve1.Position", "tag": "MV-01 Main Valve", "value": round(s.valve_position_pct), "unit": "%", "quality": "UNCERTAIN" if s.fault == "valve" else "GOOD", "scan_rate": "500 ms", "subsystem": "Valve"},
            {"node_id": "ns=2;s=MT_Oceanic.Pipe.InletPress", "tag": "PT-103 Line Inlet", "value": round(s.pipeline_inlet_pressure_bar, 2), "unit": "bar", "quality": "GOOD", "scan_rate": "250 ms", "subsystem": "Pipeline"},
            {"node_id": "ns=2;s=MT_Oceanic.Pipe.OutletPress", "tag": "PT-104 Line Outlet", "value": round(s.pipeline_outlet_pressure_bar, 2), "unit": "bar", "quality": "GOOD", "scan_rate": "250 ms", "subsystem": "Pipeline"},
            {"node_id": "ns=2;s=MT_Oceanic.Tank101.LevelPct", "tag": "LT-201 TK-101 Level", "value": round(s.tank_level_pct, 2), "unit": "%", "quality": "GOOD", "scan_rate": "1000 ms", "subsystem": "Tank"},
            {"node_id": "ns=2;s=MT_Oceanic.Crude.TempC", "tag": "TT-301 Oil Temp", "value": round(s.pipeline_fluid_temp_c, 1), "unit": "°C", "quality": "GOOD", "scan_rate": "1000 ms", "subsystem": "Pipeline"},
            {"node_id": "ns=2;s=MT_Oceanic.AI.RiskScore", "tag": "AI_RISK_INDEX", "value": round(s.risk_pct, 1), "unit": "%", "quality": "GOOD", "scan_rate": "1000 ms", "subsystem": "AI"},
        ]

    def snapshot(self) -> Dict[str, Any]:
        s = self.twin.state
        s_dict = s.to_dict()
        hydraulics = compute_hydraulics(
            s.pipeline_flow_rate_m3h,
            density_kgm3=s.crude_density_kgm3,
            viscosity_pas=s.crude_viscosity_pas,
            friction_factor=s.pipeline_friction_factor,
        )
        fea = compute_barlow_fea(s.pipeline_inlet_pressure_bar)
        risk = compute_iso17776_risk(s.risk_pct, s.fault, s.pipeline_inlet_pressure_bar)
        leak = detect_leakage(
            s.pipeline_inlet_pressure_bar,
            s.pipeline_outlet_pressure_bar,
            s.pipeline_flow_rate_m3h,
            fault=s.fault,
        )
        root_cause = analyze_root_cause(s.fault)
        rec = get_recommendation(s.fault, s.risk_pct)
        tank_pred = predict_tank_offload(s.pipeline_flow_rate_m3h, s.tank_level_pct, s.tank_capacity_m3, s.ship_cargo_m3)
        mass_bal = evaluate_mass_balance(
            s.pipeline_flow_rate_m3h,
            s.pipeline_flow_rate_m3h * (1.0 - s.pipeline_leak_fraction),
            s.tank_current_volume_m3,
            s.tank_capacity_m3,
            s.ship_cargo_m3,
        )
        anomaly = self.anomaly_detector.score(s_dict)
        ml_pred = self.failure_predictor.predict(s_dict)

        return {
            "running": self.running,
            "paused": self.paused,
            "esd_active": self.esd_active,
            "auto_esd": self.auto_esd,
            "target_tank_name": self.target_tank_name,
            "state": s_dict,
            "hydraulics": hydraulics,
            "fea": fea,
            "risk": risk,
            "leakage": leak,
            "root_cause": root_cause,
            "recommendation": rec,
            "tank_prediction": tank_pred,
            "mass_balance": mass_bal,
            "ai": {
                **anomaly,
                **ml_pred,
                "suspected_location": root_cause["suspected_location"],
            },
            "scada_meta": {"channel": KEPWARE_CHANNEL, "endpoint": KEPWARE_ENDPOINT},
            "scada_tags": self.get_scada_tags(),
            "spatial_profile": self.get_spatial_profile(),
            "history": list(self.history),
            "events": list(self.events),
            "log_rows": list(self.log_rows),
        }


live_twin = LiveDigitalTwinService()
batch_simulator = OilShipSimulator(stochastic=False)
