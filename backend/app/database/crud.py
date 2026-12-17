"""CRUD helpers backed by stdlib sqlite3."""
from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional


def _rows_to_dicts(rows: List[sqlite3.Row]) -> List[Dict[str, Any]]:
    return [dict(r) for r in rows]


def get_pipelines(db: sqlite3.Connection) -> List[Dict[str, Any]]:
    return _rows_to_dicts(db.execute("SELECT * FROM pipelines ORDER BY id").fetchall())


def get_sensors(db: sqlite3.Connection) -> List[Dict[str, Any]]:
    return _rows_to_dicts(db.execute("SELECT * FROM sensors ORDER BY id").fetchall())


def get_tanks(db: sqlite3.Connection) -> List[Dict[str, Any]]:
    return _rows_to_dicts(db.execute("SELECT * FROM tanks ORDER BY id").fetchall())


def get_alerts(db: sqlite3.Connection) -> List[Dict[str, Any]]:
    return _rows_to_dicts(db.execute("SELECT * FROM alerts ORDER BY id").fetchall())


def get_predictions(db: sqlite3.Connection) -> List[Dict[str, Any]]:
    return _rows_to_dicts(db.execute("SELECT * FROM predictions ORDER BY id").fetchall())


def acknowledge_alert(db: sqlite3.Connection, alert_id: int, acknowledged_by: str) -> Optional[Dict[str, Any]]:
    row = db.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
    if not row:
        return None
    acknowledged_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    db.execute(
        "UPDATE alerts SET status = 'Acknowledged', acknowledged_at = ?, acknowledged_by = ? WHERE id = ?",
        (acknowledged_at, acknowledged_by, alert_id),
    )
    db.commit()
    updated = db.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
    return dict(updated) if updated else None


def acknowledge_open_alerts(db: sqlite3.Connection, acknowledged_by: str) -> int:
    acknowledged_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    cur = db.execute(
        "UPDATE alerts SET status = 'Acknowledged', acknowledged_at = ?, acknowledged_by = ? WHERE status = 'Open'",
        (acknowledged_at, acknowledged_by),
    )
    db.commit()
    return cur.rowcount


def create_alert(db: sqlite3.Connection, pipeline_id: int, severity: str, title: str, message: str) -> Dict[str, Any]:
    cur = db.execute(
        "INSERT INTO alerts (pipeline_id, severity, title, message, status) VALUES (?, ?, ?, ?, 'Open')",
        (pipeline_id, severity, title, message),
    )
    db.commit()
    row = db.execute("SELECT * FROM alerts WHERE id = ?", (cur.lastrowid,)).fetchone()
    return dict(row)
