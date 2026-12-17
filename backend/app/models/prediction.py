from dataclasses import dataclass


@dataclass
class Prediction:
    id: int
    pipeline_id: int
    model_type: str
    risk_score: float
    prediction: str
