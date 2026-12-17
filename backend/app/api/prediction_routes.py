import sqlite3
from fastapi import APIRouter, Depends

from app.database import crud
from app.database.database import get_db
from app.services.pipeline_simulator import live_twin

router = APIRouter()


@router.get("")
def list_predictions(db: sqlite3.Connection = Depends(get_db)):
    return crud.get_predictions(db)


@router.get("/live")
def live_ml_diagnosis():
    snap = live_twin.snapshot()
    return {
        "ai": snap["ai"],
        "risk": snap["risk"],
        "root_cause": snap["root_cause"],
        "recommendation": snap["recommendation"],
        "tank_prediction": snap["tank_prediction"],
    }
