# NEXAFLOW — Oil Port & Pipeline Digital Twin (`MT Oceanic Pioneer` — IMO 9412345)

## Project Report & Architecture Summary

### 1. System Overview
This project implements a full-stack Ship-to-Shore Oil Transfer Digital Twin combining `oilshipPDD`'s hydraulic physics, AI fault diagnosis, ISO 17776 risk assessment, ASME B31.4 / API 5L X65 structural FEA, Kepware OPC-UA SCADA explorer, and interactive Three.js WebGL 3D harbor simulation.

### 2. Core Modules
- **Simulation Layer (`simulation/`)**:
  - `simulator.py`: `PipelineTwinSystem` and `OilShipSimulator` modeling Ship → Centrifugal Pump → Control Valve → 150 m 400 mm API 5L X65 Pipeline → Shore Tank `TK-101`.
  - `scenarios/`: `normal.py`, `leakage.py`, `blockage.py`, `pump_failure.py`, `valve_failure.py`.
- **Backend API & Analytics (`backend/app/`)**:
  - `main.py` & `api/`: FastAPI REST endpoints (`/api/twin/*`, `/api/simulation/*`, `/api/pipelines`, `/api/sensors`, `/api/tanks`, `/api/alerts`, `/api/predictions`, `/api/health`).
  - `services/`: Digital twin orchestration, mass balance, TDOA leakage localization, ISO 17776 risk scoring, causal root-cause cascades, operator recommendations, and tank offload ETA prediction.
  - `ml/`: NumPy-native Isolation Forest anomaly detector and RBF-Kernel + kNN multi-class fault classifier.
  - `database/`: SQLite persistence (`sqlite3`) matching `database/schema.sql`.
- **Frontend SPA (`frontend/src/`)**:
  - React 18 + Vite 6 + Three.js WebGL 3D scene (`Realistic3DTwin.jsx`), 2D Twilight Harbor Canvas (`PipelineTwin.jsx`), Dual-axis hoverable telemetry trend chart (`Charts.jsx`), KPI sparklines (`HealthScore.jsx`), ISO 17776 risk gauge & matrix + Barlow FEA stress heatmap (`RiskScore.jsx`), What-If scenario forking & OPC-UA SCADA write console (`Simulation.jsx`), AI Fault Studio (`Predictions.jsx`), and CSV/JSON audit export (`Reports.jsx`).
