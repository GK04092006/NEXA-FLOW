"""SQLite connection and schema initialization (stdlib sqlite3, zero C-extension dependencies)."""
from __future__ import annotations

import sqlite3
from typing import Iterator

from app.config import DB_PATH


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def get_db() -> Iterator[sqlite3.Connection]:
    conn = get_connection()
    try:
        yield conn
    finally:
        conn.close()


def init_db() -> None:
    conn = get_connection()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS pipelines (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                status TEXT NOT NULL DEFAULT 'Healthy',
                length_km REAL NOT NULL,
                diameter_mm REAL NOT NULL,
                pressure_bar REAL NOT NULL,
                flow_rate REAL NOT NULL,
                temperature_c REAL NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sensors (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                pipeline_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                sensor_type TEXT NOT NULL,
                value REAL NOT NULL,
                unit TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'Normal'
            );
            CREATE TABLE IF NOT EXISTS tanks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                capacity_m3 REAL NOT NULL,
                level_m3 REAL NOT NULL,
                status TEXT NOT NULL DEFAULT 'Normal'
            );
            CREATE TABLE IF NOT EXISTS alerts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                pipeline_id INTEGER NOT NULL,
                severity TEXT NOT NULL,
                title TEXT NOT NULL,
                message TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'Open'
            );
            CREATE TABLE IF NOT EXISTS predictions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                pipeline_id INTEGER NOT NULL,
                model_type TEXT NOT NULL,
                risk_score REAL NOT NULL,
                prediction TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                display_name TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('Operator', 'Supervisor', 'Admin')),
                active INTEGER NOT NULL DEFAULT 1
            );
            CREATE TABLE IF NOT EXISTS auth_sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id)
            );
            """
        )

        columns = {row[1] for row in conn.execute("PRAGMA table_info(alerts)").fetchall()}
        if "acknowledged_at" not in columns:
            conn.execute("ALTER TABLE alerts ADD COLUMN acknowledged_at TEXT")
        if "acknowledged_by" not in columns:
            conn.execute("ALTER TABLE alerts ADD COLUMN acknowledged_by TEXT")

        tank_cols = {row[1] for row in conn.execute("PRAGMA table_info(tanks)").fetchall()}
        tank_migrations = {
            "zone": "TEXT NOT NULL DEFAULT 'Oil Terminal'",
            "min_density_kgm3": "REAL NOT NULL DEFAULT 780.0",
            "max_density_kgm3": "REAL NOT NULL DEFAULT 940.0",
            "optimal_density_kgm3": "REAL NOT NULL DEFAULT 860.0",
            "grade_type": "TEXT NOT NULL DEFAULT 'Medium Crude'",
            "roof_type": "TEXT NOT NULL DEFAULT 'Floating Roof'",
            "data_source": "TEXT NOT NULL DEFAULT 'manual'",
            "unmeasured": "INTEGER NOT NULL DEFAULT 1",
            "measured_density_kgm3": "REAL",
            "sensor_temp_c": "REAL",
            "camera_confidence_pct": "REAL",
            "last_updated": "TEXT",
        }
        for col, ddl in tank_migrations.items():
            if col not in tank_cols:
                conn.execute(f"ALTER TABLE tanks ADD COLUMN {col} {ddl}")
        conn.commit()
    finally:
        conn.close()
