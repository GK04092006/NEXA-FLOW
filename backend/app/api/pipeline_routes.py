import sqlite3
from fastapi import APIRouter, Depends

from app.database import crud
from app.database.database import get_db

router = APIRouter()


@router.get("")
def list_pipelines(db: sqlite3.Connection = Depends(get_db)):
    return crud.get_pipelines(db)
