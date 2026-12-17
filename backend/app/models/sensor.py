from dataclasses import dataclass


@dataclass
class Sensor:
    id: int
    pipeline_id: int
    name: str
    sensor_type: str
    value: float
    unit: str
    status: str
