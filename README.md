# NEXAFLOW — Oil Port & Pipeline Digital Twin (`MT Oceanic Pioneer`)

Full-stack NEXAFLOW Ship-to-Shore Oil Transfer Digital Twin integrating the physics simulation, AI/ML fault detection, ISO 17776 risk matrix, ASME B31.4 / API 5L X65 Barlow FEA stress analysis, SCADA OPC-UA tag explorer, Multi-Tank Density Capacity Advisor, AI Pipe Camera Surveillance, and interactive 3D Oil Port simulation into a FastAPI + React architecture.

## Key Features
- **3D Digital Twin & Twilight Harbor Topology**: Real-time animated tanker (`MT Oceanic Pioneer`, IMO 9412345), spinning centrifugal pump, gate valve, glowing pipeline flow chevrons, leak particle physics, shore tank `TK-101`, and interactive 3D orbit projection.
- **Physics Simulation Engine (`simulation/simulator.py`)**: Hydraulic affinity + valve Cv model, Darcy-Weisbach Reynolds/head loss, Barlow's FEA stress, mass balance, and 5+ fault scenarios (`normal`, `leakage`, `blockage`, `pump_failure`, `valve_failure`, `surge`).
- **AI/ML Fault Studio (`backend/app/ml/`)**: Isolation Forest anomaly scoring + Random Forest & RBF-SVM multi-class fault diagnosis + TDOA acoustic leak localization.
- **What-If Scenario Forking & SCADA Explorer**: Fork the twin state in sandbox mode to project flow, pressure, risk, and offload ETA, and inspect live Kepware OPC-UA tags.

## Run Locally

### Backend (FastAPI)
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```

- Frontend: http://localhost:5173
- Backend API & Swagger Docs: http://localhost:8000/docs

## Run Tests
```bash
pytest
```

## Run with Docker
```bash
docker compose up --build
```
