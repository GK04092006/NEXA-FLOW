from dataclasses import dataclass


@dataclass
class Pipeline:
    id: int
    name: str
    status: str
    length_km: float
    diameter_mm: float
    pressure_bar: float
    flow_rate: float
    temperature_c: float
