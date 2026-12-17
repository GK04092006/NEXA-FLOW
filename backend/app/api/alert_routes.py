import sqlite3
from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.database import crud
from app.database.database import get_db

router = APIRouter()


class CreateAlertRequest(BaseModel):
    pipeline_id: int = 1
    severity: str = "Info"
    title: str
    message: str


class AcknowledgeAlertRequest(BaseModel):
    acknowledged_by: str = "Chief Cargo Officer"


@router.get("")
def list_alerts(db: sqlite3.Connection = Depends(get_db)):
    return crud.get_alerts(db)


@router.post("")
def create_alert(request: CreateAlertRequest, db: sqlite3.Connection = Depends(get_db)):
    return crud.create_alert(
        db,
        pipeline_id=request.pipeline_id,
        severity=request.severity,
        title=request.title,
        message=request.message,
    )


@router.post("/acknowledge-all")
def acknowledge_all_alerts(request: AcknowledgeAlertRequest = AcknowledgeAlertRequest(), db: sqlite3.Connection = Depends(get_db)):
    count = crud.acknowledge_open_alerts(db, request.acknowledged_by)
    return {"ok": True, "count": count}


@router.post("/{alert_id}/acknowledge")
def acknowledge_alert(alert_id: int, request: AcknowledgeAlertRequest = AcknowledgeAlertRequest(), db: sqlite3.Connection = Depends(get_db)):
    alert = crud.acknowledge_alert(db, alert_id, request.acknowledged_by)
    if not alert:
        return {"ok": False}
    return {"ok": True, "alert": alert}
