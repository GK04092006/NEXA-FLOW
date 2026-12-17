from dataclasses import dataclass


@dataclass
class Tank:
    id: int
    name: str
    capacity_m3: float
    level_m3: float
    status: str
