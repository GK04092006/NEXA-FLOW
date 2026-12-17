"""backend/app/config.py
Application configuration and paths for the Oil Pipeline Digital Twin.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent

for p in (str(PROJECT_ROOT), str(BACKEND_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

DATASETS_DIR = BACKEND_DIR / "datasets"
ML_MODELS_DIR = BACKEND_DIR / "app" / "ml" / "models"
GENERATED_DATA_DIR = PROJECT_ROOT / "simulation" / "generated_data"

DB_PATH = Path(os.getenv("DB_PATH", str(BACKEND_DIR / "oil_pipeline.db")))
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{DB_PATH.as_posix()}")

VESSEL_NAME = "NEXAFLOW"
VESSEL_IMO = ""
KEPWARE_CHANNEL = "OilShipPDD_Channel"
KEPWARE_ENDPOINT = "opc.tcp://localhost:49320"
