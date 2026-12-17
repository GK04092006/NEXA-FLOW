"""simulation/simulator.py
Physics simulation engine ported and unified from OilShipPDD.

Models the Ship -> Centrifugal Pump -> Control Valve -> 150 m Transfer Pipeline -> Shore Tank TK-101
physical chain with Darcy-Weisbach hydraulics, Barlow's FEA pipeline wall stresses,
mass balance, fault injection, and deterministic scenario execution.
"""
from __future__ import annotations

import copy
import math
import random
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from simulation.scenarios import SCENARIO_HANDLERS


CRUDE_GRADES: Dict[str, Dict[str, Any]] = {
    "light_sweet": {"label": "WTI Light Sweet (40° API)", "density_kgm3": 825.0, "viscosity_pas": 0.0052, "friction": 0.0158},
    "brent": {"label": "Brent Crude (38° API)", "density_kgm3": 835.0, "viscosity_pas": 0.0068, "friction": 0.0165},
    "medium_crude": {"label": "Arabian Medium (31° API)", "density_kgm3": 860.0, "viscosity_pas": 0.0085, "friction": 0.0172},
    "heavy_sour": {"label": "Heavy Sour (22° API)", "density_kgm3": 925.0, "viscosity_pas": 0.0280, "friction": 0.0225},
}


@dataclass
class SystemState:
    """Unified physical and cyber state snapshot for NEXAFLOW Digital Twin."""

    simulation_step: int = 26
    timestamp: str = field(default_factory=lambda: datetime.now(timezone.utc).strftime("%H:%M:%S"))
    dt_seconds: float = 1.2

    # Vessel context
    ship_name: str = "NEXAFLOW"
    ship_imo: str = ""
    ship_capacity_m3: float = 50_000.0
    ship_cargo_m3: float = 39_987.0
    ship_draft_m: float = 12.6
    ship_sea_state: int = 2
    ship_roll_deg: float = 0.5
    ship_pitch_deg: float = 0.2
    ship_ambient_temp_c: float = 25.0

    # Pump subsystem
    pump_is_running: bool = True
    target_rpm: float = 1450.0
    pump_rpm: float = 1450.0
    pump_discharge_pressure_bar: float = 9.4
    pump_efficiency: float = 58.5
    pump_power_kw: float = 562.0
    pump_vibration_rms_mms: float = 1.85
    pump_bearing_temp_c: float = 54.0
    pump_cavitation_detected: bool = False

    # Control valve subsystem & manual pipe isolation
    manual_mode: bool = False
    pipe_open: bool = True
    zone_1_open: bool = True
    zone_2_open: bool = True
    zone_3_open: bool = True
    target_valve_pct: float = 85.0
    valve_position_pct: float = 85.0
    valve_flow_coefficient: float = 361.0
    valve_is_stuck: bool = False
    valve_actuator_torque_nm: float = 85.0

    # Pipeline subsystem (150 m, 400 mm API 5L X65)
    pipeline_flow_rate_m3h: float = 1800.0
    pipeline_inlet_pressure_bar: float = 6.7
    pipeline_outlet_pressure_bar: float = 6.4
    pipeline_pressure_drop_bar: float = 0.3
    pipeline_fluid_temp_c: float = 25.0
    pipeline_reynolds: float = 148_420.0
    pipeline_head_loss_m: float = 3.06
    pipeline_friction_factor: float = 0.0172
    pipeline_leak_detected: bool = False
    pipeline_leak_fraction: float = 0.0
    pipeline_leak_location_m: float = 0.0
    pipeline_blockage_fraction: float = 0.0

    # Crude oil fluid grade & Smart PIG cleaning state
    crude_grade: str = "medium_crude"
    crude_density_kgm3: float = 860.0
    crude_viscosity_pas: float = 0.0085
    mass_flow_th: float = 1548.0
    pig_active: bool = False
    pig_position_m: float = 0.0
    pig_run_count: int = 0

    # Structural FEA (Barlow's Formula on API 5L X65, D=400mm, t=9.5mm, SMYS=448 MPa)
    fea_hoop_stress_mpa: float = 14.1
    fea_axial_stress_mpa: float = 7.05
    fea_von_mises_mpa: float = 12.21
    fea_safety_factor: float = 36.7
    maop_limit_bar: float = 20.0
    maop_margin_bar: float = 13.3

    # Shore storage tank TK-101
    tank_name: str = "TK-101"
    tank_capacity_m3: float = 60_000.0
    tank_level_pct: float = 45.0
    tank_current_volume_m3: float = 27_000.0
    tank_temperature_c: float = 25.0

    # Fault & risk summary
    fault: str = "none"  # none | leak | blockage | pump | valve | surge
    fault_active: bool = False
    risk_pct: float = 4.2
    health_pct: float = 95.8
    risk_level: str = "LOW"
    ai_confidence_pct: float = 99.3

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

    def clone(self) -> "SystemState":
        return copy.deepcopy(self)


class PipelineTwinSystem:
    """Continuous hydraulic + structural digital twin physics engine."""

    PIPE_LENGTH_M = 150.0
    PIPE_DIAMETER_M = 0.400
    WALL_THICKNESS_M = 0.0095
    SMYS_MPA = 448.0
    MAOP_BAR = 20.0
    CRUDE_DENSITY_KGM3 = 860.0
    CRUDE_VISCOSITY_PAS = 0.0085
    MOODY_FRICTION = 0.0172

    def __init__(self, initial_state: Optional[SystemState] = None, stochastic: bool = True) -> None:
        self.state: SystemState = initial_state.clone() if initial_state else SystemState()
        self.stochastic = stochastic

    def set_setpoints(self, target_rpm: Optional[float] = None, target_valve_pct: Optional[float] = None) -> None:
        if target_rpm is not None:
            self.state.target_rpm = max(0.0, min(2400.0, float(target_rpm)))
        if target_valve_pct is not None:
            self.state.target_valve_pct = max(0.0, min(100.0, float(target_valve_pct)))

    def set_manual_pipe(
        self,
        manual_mode: Optional[bool] = None,
        pipe_open: Optional[bool] = None,
        target_valve_pct: Optional[float] = None,
        zone_1_open: Optional[bool] = None,
        zone_2_open: Optional[bool] = None,
        zone_3_open: Optional[bool] = None,
    ) -> None:
        if manual_mode is not None:
            self.state.manual_mode = bool(manual_mode)
        if pipe_open is not None:
            self.state.pipe_open = bool(pipe_open)
            if not self.state.pipe_open:
                self.state.target_valve_pct = 0.0
            else:
                if self.state.target_valve_pct < 5.0:
                    self.state.target_valve_pct = 85.0
                if not self.state.pump_is_running or self.state.target_rpm < 100.0:
                    self.state.pump_is_running = True
                    self.state.target_rpm = max(1450.0, self.state.target_rpm)
        if target_valve_pct is not None:
            self.state.target_valve_pct = max(0.0, min(100.0, float(target_valve_pct)))
            self.state.pipe_open = self.state.target_valve_pct > 0.0
        if zone_1_open is not None:
            self.state.zone_1_open = bool(zone_1_open)
        if zone_2_open is not None:
            self.state.zone_2_open = bool(zone_2_open)
        if zone_3_open is not None:
            self.state.zone_3_open = bool(zone_3_open)

    def set_environment(self, sea_state: Optional[int] = None, ambient_temp_c: Optional[float] = None, crude_grade: Optional[str] = None) -> None:
        if sea_state is not None:
            self.state.ship_sea_state = max(0, min(8, int(sea_state)))
        if ambient_temp_c is not None:
            self.state.ship_ambient_temp_c = max(0.0, min(50.0, float(ambient_temp_c)))
        if crude_grade is not None and crude_grade in CRUDE_GRADES:
            g = CRUDE_GRADES[crude_grade]
            self.state.crude_grade = crude_grade
            self.state.crude_density_kgm3 = g["density_kgm3"]
            self.state.crude_viscosity_pas = g["viscosity_pas"]
            self.state.pipeline_friction_factor = g["friction"]

    def launch_pig(self) -> None:
        """Launch Smart PIG (Pipeline Inspection Gauge) from 0 m launcher."""
        self.state.pig_active = True
        self.state.pig_position_m = 0.0

    def trigger_esd(self) -> None:
        """Emergency Shutdown Level-1 trip: zero pump RPM and isolate main ESD valve."""
        self.state.target_rpm = 0.0
        self.state.target_valve_pct = 0.0
        self.state.pump_is_running = False

    def set_fault(self, fault: str, leak_location_m: float = 78.0) -> None:
        normalized = self.normalize_fault_name(fault)
        self.state.fault = normalized
        self.state.fault_active = normalized != "none"
        self.state.pipeline_leak_detected = normalized == "leak"
        self.state.pipeline_leak_location_m = leak_location_m if normalized == "leak" else 0.0
        self.state.pipeline_leak_fraction = 0.24 if normalized == "leak" else 0.0
        self.state.pipeline_blockage_fraction = 0.45 if normalized == "blockage" else 0.0
        self.state.pump_cavitation_detected = normalized == "pump"
        self.state.valve_is_stuck = normalized == "valve"

    @staticmethod
    def normalize_fault_name(fault: str) -> str:
        mapping = {
            "none": "none",
            "normal": "none",
            "leak": "leak",
            "leakage": "leak",
            "blockage": "blockage",
            "pump": "pump",
            "pump_failure": "pump",
            "valve": "valve",
            "valve_failure": "valve",
            "surge": "surge",
        }
        return mapping.get((fault or "none").lower(), "none")

    def _jitter(self) -> float:
        if not self.stochastic:
            return 0.0
        return (random.random() - 0.5) * 0.008

    def step(self, dt: float = 1.2) -> SystemState:
        """Advance the ship-to-shore hydraulic & mass-balance physics by dt seconds."""
        s = self.state
        s.dt_seconds = dt

        # Actuator response (frozen valve position when valve jam fault is active)
        s.pump_rpm += (s.target_rpm - s.pump_rpm) * 0.25
        if not s.valve_is_stuck:
            desired_valve = s.target_valve_pct if s.pipe_open else 0.0
            s.valve_position_pct += (desired_valve - s.valve_position_pct) * 0.35

        all_zones_open = s.pipe_open and s.zone_1_open and s.zone_2_open and s.zone_3_open
        eff_valve = s.valve_position_pct if all_zones_open else 0.0
        rpm_ratio = s.pump_rpm / 1450.0
        valve_factor = math.pow(max(0.01, eff_valve / 85.0), 0.72) if eff_valve > 0.5 else 0.0
        s.valve_flow_coefficient = round(425.0 * (eff_valve / 100.0), 1)

        target_flow = 1800.0 * rpm_ratio * valve_factor
        target_pump_p = 9.4 * math.pow(max(0.0, rpm_ratio), 1.55)
        target_inlet = 6.7 * math.pow(max(0.0, rpm_ratio), 1.35) * (0.45 + 0.55 * valve_factor)
        if not all_zones_open and s.pump_rpm > 50:
            # Dead-head upstream pressure when a downstream zone valve is manually shut
            target_inlet = 9.8 * math.pow(max(0.0, rpm_ratio), 1.3)
        target_outlet = max(0.2, target_inlet - 0.3 * math.pow(max(0.0, target_flow / 1800.0), 1.6)) if all_zones_open else 0.3
        target_temp = s.ship_ambient_temp_c + (s.pump_rpm / 1450.0 - 1.0) * 2.5

        eff_arg = min(1.0, max(0.15, rpm_ratio * 0.85))
        target_eff = 58.5 * math.sin(eff_arg * math.pi * 0.58) / math.sin(0.85 * math.pi * 0.58)
        target_eff = max(12.0, min(82.0, target_eff))

        # Apply fault scenario modifiers
        if s.fault == "surge":
            wave = 1.35 + 0.22 * math.sin(s.simulation_step * 0.8)
            target_inlet *= wave
            target_outlet *= wave * 0.94
            target_pump_p *= 1.28
            target_temp += 4.5
        elif s.fault in SCENARIO_HANDLERS and s.fault != "none":
            mod = SCENARIO_HANDLERS[s.fault]({"leak_location_m": s.pipeline_leak_location_m or 78.0})
            target_flow *= mod["flow_mult"]
            target_pump_p *= mod["pump_pressure_mult"]
            target_inlet *= mod["inlet_pressure_mult"]
            target_outlet *= mod["outlet_pressure_mult"]
            target_temp += mod["temp_offset_c"]
            if mod["efficiency_override"] is not None:
                target_eff = float(mod["efficiency_override"])

        # Smooth physical filter + micro-jitter
        s.pipeline_flow_rate_m3h += (target_flow * (1.0 + self._jitter()) - s.pipeline_flow_rate_m3h) * 0.35
        s.pump_discharge_pressure_bar += (target_pump_p - s.pump_discharge_pressure_bar) * 0.35
        s.pipeline_inlet_pressure_bar += (target_inlet * (1.0 + self._jitter()) - s.pipeline_inlet_pressure_bar) * 0.35
        s.pipeline_outlet_pressure_bar += (
            max(0.2, target_outlet * (1.0 + self._jitter())) - s.pipeline_outlet_pressure_bar
        ) * 0.35
        s.pipeline_pressure_drop_bar = max(0.0, s.pipeline_inlet_pressure_bar - s.pipeline_outlet_pressure_bar)
        s.pipeline_fluid_temp_c += (target_temp - s.pipeline_fluid_temp_c) * 0.15
        s.tank_temperature_c = s.pipeline_fluid_temp_c
        s.pump_efficiency += (target_eff - s.pump_efficiency) * 0.25

        # Darcy-Weisbach hydraulic diagnostics (400 mm pipe) using active crude grade
        flow_m3s = max(0.0, s.pipeline_flow_rate_m3h / 3600.0)
        area_m2 = math.pi * (self.PIPE_DIAMETER_M / 2.0) ** 2
        velocity_ms = flow_m3s / area_m2
        density = s.crude_density_kgm3 or self.CRUDE_DENSITY_KGM3
        viscosity = s.crude_viscosity_pas or self.CRUDE_VISCOSITY_PAS
        friction = s.pipeline_friction_factor or self.MOODY_FRICTION
        s.pipeline_reynolds = round((velocity_ms * self.PIPE_DIAMETER_M * density) / viscosity, 1)
        s.pipeline_head_loss_m = round(
            friction * (self.PIPE_LENGTH_M / self.PIPE_DIAMETER_M) * (velocity_ms ** 2) / (2.0 * 9.81),
            2,
        )
        s.mass_flow_th = round(s.pipeline_flow_rate_m3h * (density / 1000.0), 1)
        s.pump_power_kw = round(
            (flow_m3s * (s.pump_discharge_pressure_bar * 1e5) * (density / 860.0)) / (max(0.1, s.pump_efficiency / 100.0) * 1000.0),
            1,
        )

        # Smart PIG progression along 0 -> 150 m pipeline (clears wax blockage at 118 m)
        if s.pig_active:
            advance_m = max(3.0, velocity_ms * dt * 2.2)
            s.pig_position_m = round(min(self.PIPE_LENGTH_M, s.pig_position_m + advance_m), 1)
            if s.fault == "blockage" and s.pig_position_m >= 118.0:
                self.set_fault("none")
            if s.pig_position_m >= self.PIPE_LENGTH_M:
                s.pig_active = False
                s.pig_run_count += 1

        # Rotating machinery & sea state motion
        s.ship_roll_deg = round(0.35 * s.ship_sea_state * math.sin(s.simulation_step * 0.3), 2)
        s.ship_pitch_deg = round(0.15 * s.ship_sea_state * math.cos(s.simulation_step * 0.25), 2)
        s.pump_vibration_rms_mms = round(
            (5.4 if s.fault == "pump" else 1.65 + 0.45 * rpm_ratio) + (0.2 if s.fault != "none" else 0.0),
            2,
        )
        s.pump_bearing_temp_c = round(48.0 + 6.0 * rpm_ratio + (14.0 if s.fault == "pump" else 0.0), 1)
        s.valve_actuator_torque_nm = round(210.0 if s.fault == "valve" else 75.0 + 0.2 * s.valve_position_pct, 1)

        # Barlow's FEA structural stress on API 5L X65
        p_mpa = s.pipeline_inlet_pressure_bar * 0.1
        hoop = p_mpa * (self.PIPE_DIAMETER_M / (2.0 * self.WALL_THICKNESS_M))
        axial = hoop * 0.5
        vm = math.sqrt(max(0.0, hoop * hoop - hoop * axial + axial * axial))
        s.fea_hoop_stress_mpa = round(hoop, 2)
        s.fea_axial_stress_mpa = round(axial, 2)
        s.fea_von_mises_mpa = round(vm, 2)
        s.fea_safety_factor = round(self.SMYS_MPA / max(0.5, vm), 1)
        s.maop_margin_bar = round(max(0.0, self.MAOP_BAR - s.pipeline_inlet_pressure_bar), 2)

        # Mass balance: shore tank fills smoothly & automatically while pipe and all zones are open
        pipe_flowing = s.pipe_open and s.zone_1_open and s.zone_2_open and s.zone_3_open and flow_m3s > 0.005
        d_vol_m3 = (flow_m3s * dt * 48.0) if pipe_flowing else 0.0
        if pipe_flowing and s.tank_level_pct < 99.2:
            s.tank_level_pct = round(min(99.2, s.tank_level_pct + (d_vol_m3 / s.tank_capacity_m3) * 100.0), 3)
            s.tank_current_volume_m3 = round((s.tank_level_pct / 100.0) * s.tank_capacity_m3, 1)
            s.ship_cargo_m3 = max(0.0, round(s.ship_cargo_m3 - d_vol_m3, 1))
            s.ship_draft_m = round(12.6 - (39_987.0 - s.ship_cargo_m3) / 14_000.0, 2)

        # Risk & health scoring
        s.fault_active = s.fault != "none"
        if s.fault == "none":
            press_stress = max(0.0, (s.pipeline_inlet_pressure_bar - 6.7) * 2.1)
            s.risk_pct = round(min(28.0, max(3.5, 4.2 + press_stress)), 1)
            s.ai_confidence_pct = 99.3
        else:
            risk_map = {"leak": 78.4, "blockage": 69.2, "pump": 62.5, "valve": 54.0, "surge": 86.7}
            jitter_r = (random.random() - 0.5) * 1.4 if self.stochastic else 0.0
            s.risk_pct = round(risk_map.get(s.fault, 60.0) + jitter_r, 1)
            s.ai_confidence_pct = round(96.4 + (random.random() * 2.0 if self.stochastic else 0.0), 1)

        s.health_pct = round(max(5.0, min(100.0, 100.0 - s.risk_pct)), 1)
        s.risk_level = (
            "LOW" if s.risk_pct <= 30.0
            else "MEDIUM" if s.risk_pct <= 60.0
            else "HIGH" if s.risk_pct <= 80.0
            else "CRITICAL"
        )

        s.simulation_step += 1
        s.timestamp = datetime.now(timezone.utc).strftime("%H:%M:%S")
        return s.clone()


class OilShipSimulator:
    """Batch scenario simulator used by `/api/simulation/run`, dataset generation, and tests."""

    def __init__(self, stochastic: bool = False) -> None:
        self.stochastic = stochastic

    def run_scenario(
        self,
        scenario: str = "normal",
        duration_minutes: int = 60,
        target_rpm: float = 1450.0,
        target_valve_pct: float = 85.0,
        steps: Optional[int] = None,
    ) -> Dict[str, Any]:
        """Run a multi-step scenario simulation and return telemetry series + summary KPIs."""
        norm_fault = PipelineTwinSystem.normalize_fault_name(scenario)
        n_steps = steps if steps is not None else max(10, min(120, int(duration_minutes)))

        twin = PipelineTwinSystem(stochastic=self.stochastic)
        twin.set_setpoints(target_rpm=target_rpm, target_valve_pct=target_valve_pct)
        twin.set_fault(norm_fault)

        # Let actuators settle over the requested trajectory
        trajectory: List[Dict[str, Any]] = []
        dt = max(1.0, (duration_minutes * 60.0) / n_steps)
        for _ in range(n_steps):
            snap = twin.step(dt=1.2)
            trajectory.append(snap.to_dict())

        final = trajectory[-1]
        handler = SCENARIO_HANDLERS.get(scenario.lower(), SCENARIO_HANDLERS["normal"])
        if norm_fault == "surge":
            message = "Hydraulic pressure transient (>11 bar) exceeding MAOP safety envelope."
        else:
            message = handler({})["message"]

        return {
            "scenario": scenario,
            "fault": norm_fault,
            "duration_minutes": duration_minutes,
            "steps": n_steps,
            "health": round(final["health_pct"], 1),
            "risk": round(final["risk_pct"], 1),
            "risk_level": final["risk_level"],
            "flow_rate_m3h": round(final["pipeline_flow_rate_m3h"], 1),
            "inlet_pressure_bar": round(final["pipeline_inlet_pressure_bar"], 2),
            "outlet_pressure_bar": round(final["pipeline_outlet_pressure_bar"], 2),
            "tank_level_pct": round(final["tank_level_pct"], 2),
            "von_mises_mpa": final["fea_von_mises_mpa"],
            "safety_factor": final["fea_safety_factor"],
            "message": message,
            "dt_seconds": dt,
            "trajectory": trajectory,
        }
