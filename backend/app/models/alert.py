from dataclasses import dataclass


@dataclass
class Alert:
    id: int
    pipeline_id: int
    severity: str
    title: str
    message: str
    status: str
