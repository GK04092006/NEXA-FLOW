# Oil Pipeline Digital Twin — API Documentation

Base URL: `http://localhost:8000` (interactive Swagger UI at `/docs`).

## Health & Core Fleet Endpoints
- `GET /api/health` — Service health & vessel metadata (`MT Oceanic Pioneer`).
- `GET /api/pipelines` — List monitored pipeline lines.
- `GET /api/sensors` — List sensor definitions and current readings.
- `GET /api/tanks` — List shore/vessel tanks with fill percentages.
- `GET /api/alerts` — List operational alerts.
- `POST /api/alerts/{alert_id}/acknowledge` — Acknowledge an active alert.
- `GET /api/predictions` — List pipeline ML failure risk summaries.
- `GET /api/predictions/live` — Live Isolation Forest + RF/SVM diagnosis, risk, root cause, and recommendations.

## Live Digital Twin & Simulation Endpoints (`/api/twin/*` and `/api/simulation/*`)
- `GET /api/twin/state` — Full live digital twin snapshot (`state`, `hydraulics`, `fea`, `risk`, `leakage`, `root_cause`, `recommendation`, `tank_prediction`, `mass_balance`, `ai`, `scada_tags`, `history`, `events`, `log_rows`).
- `POST /api/twin/step` — Advance physics simulation by `1.2 s` and update Kalman & ML diagnostics.
- `POST /api/twin/control` — Control simulation loop (`{"action": "start" | "stop" | "pause" | "reset"}`).
- `POST /api/twin/setpoints` — Update pump target RPM (`0-2400`) and main valve position (`0-100%`).
- `POST /api/twin/fault` — Inject or clear fault (`"none" | "leak" | "blockage" | "pump" | "valve" | "surge"`).
- `POST /api/twin/whatif` — Fork digital twin state into a sandbox for What-If projection.
- `GET /api/twin/scada` — Current Kepware OPC-UA SCADA tag table.
- `GET /api/twin/export/csv` — Download telemetry snapshot log as CSV.
- `POST /api/simulation/run` — Run a multi-step batch scenario (`normal`, `leakage`, `blockage`, `pump_failure`, `valve_failure`, `surge`).
