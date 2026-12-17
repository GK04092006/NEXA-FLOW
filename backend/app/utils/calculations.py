"""Engineering calculations: Darcy-Weisbach, Barlow's FEA stress, Kalman fusion, and TDOA."""
from __future__ import annotations

import math
from typing import Dict, Iterable, Tuple

from app.utils.constants import (
    ACOUSTIC_WAVE_SPEED_MS,
    CRUDE_DENSITY_KGM3,
    CRUDE_VISCOSITY_PAS,
    GRAVITY_MS2,
    MOODY_FRICTION_FACTOR,
    PIPE_DIAMETER_M,
    PIPE_LENGTH_M,
    PIPE_MAOP_BAR,
    PIPE_SMYS_MPA,
    PIPE_WALL_THICKNESS_M,
)


def compute_hydraulics(
    flow_rate_m3h: float,
    length_m: float = PIPE_LENGTH_M,
    diameter_m: float = PIPE_DIAMETER_M,
    density_kgm3: float = CRUDE_DENSITY_KGM3,
    viscosity_pas: float = CRUDE_VISCOSITY_PAS,
    friction_factor: float = MOODY_FRICTION_FACTOR,
) -> Dict[str, float]:
    """Compute velocity, Reynolds number, and Darcy-Weisbach head loss."""
    flow_m3s = max(0.0, float(flow_rate_m3h)) / 3600.0
    area = math.pi * (diameter_m / 2.0) ** 2
    velocity = flow_m3s / area
    reynolds = (velocity * diameter_m * density_kgm3) / viscosity_pas
    head_loss_m = friction_factor * (length_m / diameter_m) * (velocity ** 2) / (2.0 * 9.81)
    return {
        "velocity_ms": round(velocity, 3),
        "reynolds": round(reynolds, 1),
        "head_loss_m": round(head_loss_m, 2),
        "friction_factor": friction_factor,
    }


def compute_barlow_fea(pressure_bar: float, diameter_m: float = PIPE_DIAMETER_M, thickness_m: float = PIPE_WALL_THICKNESS_M) -> Dict[str, float]:
    """Compute Barlow's hoop, axial, and Von Mises equivalent stress plus yield safety factor."""
    p_mpa = max(0.0, float(pressure_bar)) * 0.1
    hoop = p_mpa * (diameter_m / (2.0 * thickness_m))
    axial = hoop * 0.5
    von_mises = math.sqrt(max(0.0, hoop * hoop - hoop * axial + axial * axial))
    safety_factor = PIPE_SMYS_MPA / max(0.5, von_mises)
    maop_margin = max(0.0, PIPE_MAOP_BAR - pressure_bar)
    return {
        "hoop_stress_mpa": round(hoop, 2),
        "axial_stress_mpa": round(axial, 2),
        "von_mises_mpa": round(von_mises, 2),
        "safety_factor": round(safety_factor, 1),
        "maop_margin_bar": round(maop_margin, 2),
        "asme_b31_4_compliant": safety_factor >= 2.0 and pressure_bar <= PIPE_MAOP_BAR,
    }


def locate_tdoa(delta_t_seconds: float, pipe_length_m: float = PIPE_LENGTH_M, wave_speed_ms: float = ACOUSTIC_WAVE_SPEED_MS) -> float:
    """Acoustic Time-Difference of Arrival (TDOA) leak localization along pipeline."""
    x = 0.5 * (pipe_length_m + wave_speed_ms * delta_t_seconds)
    return round(max(0.0, min(pipe_length_m, x)), 1)


class ScalarKalmanFilter:
    """Scalar Kalman filter for redundant virtual sensor fusion."""

    def __init__(self, process_variance: float = 1e-3, measurement_variance: float = 0.1, initial_estimate: float = 0.0) -> None:
        self.q = float(process_variance)
        self.r = float(measurement_variance)
        self.estimate = float(initial_estimate)
        self.error_covariance = 1.0
        self._initialized = initial_estimate != 0.0

    def fuse(self, measurements: Iterable[float]) -> Tuple[float, float]:
        vals = [float(v) for v in measurements]
        if not vals:
            return self.estimate, self.error_covariance
        if not self._initialized:
            self.estimate = sum(vals) / len(vals)
            self._initialized = True
        for z in vals:
            p_pred = self.error_covariance + self.q
            k_gain = p_pred / (p_pred + self.r)
            self.estimate = self.estimate + k_gain * (z - self.estimate)
            self.error_covariance = (1.0 - k_gain) * p_pred
        return round(self.estimate, 4), round(self.error_covariance, 6)
