from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

import app.config  # noqa: F401 - ensures project root is on sys.path
from app.api.auth_routes import router as auth_router
from app.api.auth_routes import seed_auth_users
from app.api.alert_routes import router as alert_router
from app.api.pipeline_routes import router as pipeline_router
from app.api.prediction_routes import router as prediction_router
from app.api.sensor_routes import router as sensor_router
from app.api.simulation_routes import router as simulation_router
from app.api.tank_routes import router as tank_router
from app.database.database import get_connection, init_db


def seed_database() -> None:
    conn = get_connection()
    try:
        if conn.execute("SELECT COUNT(*) FROM pipelines").fetchone()[0] == 0:
            conn.executemany(
                "INSERT INTO pipelines (name, status, length_km, diameter_mm, pressure_bar, flow_rate, temperature_c) VALUES (?, ?, ?, ?, ?, ?, ?)",
                [
                    ("NEXAFLOW — Main Transfer Line", "Healthy", 0.15, 400.0, 6.7, 1800.0, 25.0),
                    ("North Jetty Auxiliary Line", "Monitoring", 0.24, 350.0, 6.4, 920.0, 26.2),
                    ("South Manifold Bypass Line", "Healthy", 0.18, 400.0, 7.1, 1310.0, 24.8),
                ],
            )
        if conn.execute("SELECT COUNT(*) FROM sensors").fetchone()[0] == 0:
            conn.executemany(
                "INSERT INTO sensors (pipeline_id, name, sensor_type, value, unit, status) VALUES (?, ?, ?, ?, ?, ?)",
                [
                    (1, "FT-101 Jetty Flow", "Flow", 1800.0, "m3/h", "Normal"),
                    (1, "PT-102 Pump Discharge", "Pressure", 9.4, "bar", "Normal"),
                    (1, "PT-103 Line Inlet", "Pressure", 6.7, "bar", "Normal"),
                    (1, "PT-104 Line Outlet", "Pressure", 6.4, "bar", "Normal"),
                    (1, "LT-201 TK-101 Level", "Level", 45.0, "%", "Normal"),
                    (1, "TT-301 Crude Temp", "Temperature", 25.0, "C", "Normal"),
                ],
            )
        conn.execute("UPDATE tanks SET name = 'NEXAFLOW Cargo Hold' WHERE name = 'MT Oceanic Cargo Hold'")
        existing_tanks = {r[0] for r in conn.execute("SELECT name FROM tanks").fetchall()}
        port_tanks = [
            ("TK-101 Shore Tank", 60000.0, 0.0, "Unmeasured", "Oil Terminal", 810.0, 900.0, 860.0, "Arabian Medium Crude", "Floating Roof"),
            ("TK-102 Buffer Tank", 40000.0, 0.0, "Unmeasured", "Oil Terminal", 790.0, 865.0, 835.0, "Brent / Light-Med", "Floating Roof"),
            ("TK-103 Heavy Residue Tank", 50000.0, 0.0, "Unmeasured", "Tank Farm South", 885.0, 965.0, 925.0, "Heavy Sour Crude", "Fixed Cone Roof"),
            ("TK-104 High-Cap Export Tank", 80000.0, 0.0, "Unmeasured", "Tank Farm South", 820.0, 935.0, 870.0, "Multi-Grade Crude", "Double-Deck Floating"),
            ("TK-105 Light Sweet Tank", 30000.0, 0.0, "Unmeasured", "Inland Farm", 760.0, 845.0, 815.0, "WTI Light Sweet", "Internal Floating"),
            ("TK-106 Deepwater Reserve Tank", 55000.0, 0.0, "Unmeasured", "Inland Farm", 845.0, 945.0, 895.0, "Heavy / Medium Blend", "Floating Roof"),
            ("TK-107 Inland Crude Tank", 45000.0, 0.0, "Unmeasured", "Inland Farm", 810.0, 910.0, 860.0, "Medium Blend Crude", "Floating Roof"),
            ("TK-108 Clean Reserve Tank", 35000.0, 0.0, "Unmeasured", "Inland Farm", 770.0, 860.0, 820.0, "WTI / Brent Standby", "Double-Deck Floating"),
            ("NEXAFLOW Cargo Hold", 50000.0, 39987.0, "Discharging", "Jetty Berth 1", 780.0, 950.0, 860.0, "Marine Vessel Cargo", "Inert Gas Hold"),
        ]
        for name, cap, lvl, status, zone, dmin, dmax, dopt, grade, roof in port_tanks:
            if name not in existing_tanks:
                is_cargo = "Cargo Hold" in name
                conn.execute(
                    """
                    INSERT INTO tanks (name, capacity_m3, level_m3, status, zone, min_density_kgm3, max_density_kgm3, optimal_density_kgm3, grade_type, roof_type, data_source, unmeasured)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (name, cap, lvl, status, zone, dmin, dmax, dopt, grade, roof, "sensor" if is_cargo else "manual", 0 if is_cargo else 1),
                )
            else:
                conn.execute(
                    """
                    UPDATE tanks
                    SET zone = ?, min_density_kgm3 = ?, max_density_kgm3 = ?, optimal_density_kgm3 = ?, grade_type = ?, roof_type = ?
                    WHERE name = ?
                    """,
                    (zone, dmin, dmax, dopt, grade, roof, name),
                )
        # Ensure shore tanks never retain pre-seeded sensor/default values (manual-only unless explicitly entered)
        conn.execute(
            """
            UPDATE tanks
            SET data_source = 'manual', unmeasured = 1, level_m3 = 0.0, status = 'Unmeasured',
                measured_density_kgm3 = NULL, sensor_temp_c = NULL, camera_confidence_pct = NULL
            WHERE data_source != 'manual' AND name NOT LIKE '%Cargo Hold%'
            """
        )
        if conn.execute("SELECT COUNT(*) FROM alerts").fetchone()[0] == 0:
            conn.executemany(
                "INSERT INTO alerts (pipeline_id, severity, title, message, status) VALUES (?, ?, ?, ?, 'Open')",
                [
                    (1, "Info", "Kepware OPC-UA Sync Active", "500 ms telemetry scan synchronized with NEXAFLOW manifold."),
                    (2, "Warning", "North Jetty Differential Check", "Routine acoustic hydrophone calibration scheduled for Zone 2."),
                ],
            )
        if conn.execute("SELECT COUNT(*) FROM predictions").fetchone()[0] == 0:
            conn.executemany(
                "INSERT INTO predictions (pipeline_id, model_type, risk_score, prediction) VALUES (?, ?, ?, ?)",
                [
                    (1, "IsolationForest + RF/SVM", 4.2, "Low risk — Nominal"),
                    (2, "IsolationForest + RF/SVM", 24.5, "Monitoring"),
                    (3, "IsolationForest + RF/SVM", 6.8, "Low risk — Nominal"),
                ],
            )
        seed_auth_users(conn)
        conn.commit()
    finally:
        conn.close()


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    seed_database()
    yield


app = FastAPI(title="NEXAFLOW — Oil Port & Pipeline Digital Twin", version="2.4.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix="/api/auth", tags=["authentication"])
app.include_router(pipeline_router, prefix="/api/pipelines", tags=["pipelines"])
app.include_router(sensor_router, prefix="/api/sensors", tags=["sensors"])
app.include_router(alert_router, prefix="/api/alerts", tags=["alerts"])
app.include_router(tank_router, prefix="/api/tanks", tags=["tanks"])
app.include_router(prediction_router, prefix="/api/predictions", tags=["predictions"])
app.include_router(simulation_router, prefix="/api/simulation", tags=["simulation"])
app.include_router(simulation_router, prefix="/api/twin", tags=["digital-twin"])


@app.middleware("http")
async def role_access_middleware(request: Request, call_next):
    mutation_method = request.method in {"POST", "PUT", "PATCH", "DELETE"}
    public_mutation = request.url.path.startswith("/api/auth/")
    if mutation_method and not public_mutation:
        authorization = request.headers.get("authorization", "")
        token = authorization.removeprefix("Bearer ").strip() if authorization.startswith("Bearer ") else ""
        if not token:
            return JSONResponse(status_code=401, content={"detail": "Authentication required"})

        conn = get_connection()
        try:
            row = conn.execute(
                """
                SELECT u.role
                FROM auth_sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.token = ? AND s.expires_at > ? AND u.active = 1
                """,
                (token, datetime.now(timezone.utc).isoformat(timespec="seconds")),
            ).fetchone()
        finally:
            conn.close()

        if not row:
            return JSONResponse(status_code=401, content={"detail": "Session expired or invalid"})
        if row["role"] == "Operator":
            return JSONResponse(status_code=403, content={"detail": "Operator role has read-only access"})

    return await call_next(request)


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "nexaflow", "vessel": "NEXAFLOW", "version": "2.4.0"}
