"""FastAPI integration tests for pipelines, sensors, alerts, tanks, and live twin APIs."""
import sys
from pathlib import Path

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
BACKEND = ROOT / "backend"
for p in (str(ROOT), str(BACKEND)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.main import app


def test_api_endpoints_and_live_twin_workflow():
    with TestClient(app) as client:
        login_res = client.post("/api/auth/login", json={"username": "supervisor", "password": "supervisor123"})
        assert login_res.status_code == 200
        token = login_res.json()["token"]
        client.headers.update({"Authorization": f"Bearer {token}"})

        health_res = client.get("/api/health")
        assert health_res.status_code == 200
        assert health_res.json()["service"] == "nexaflow"
        assert len(client.get("/api/pipelines").json()) >= 1
        assert len(client.get("/api/sensors").json()) >= 1
        assert len(client.get("/api/tanks").json()) >= 1
        assert len(client.get("/api/alerts").json()) >= 1
        assert len(client.get("/api/predictions").json()) >= 1

        # Live twin state & fault injection
        res = client.get("/api/twin/state")
        assert res.status_code == 200
        data = res.json()
        assert data["state"]["ship_name"] == "NEXAFLOW"
        assert "fea" in data and "risk" in data and "ai" in data

        # Setpoints & What-If fork
        sp = client.post("/api/twin/setpoints", json={"target_rpm": 1600, "target_valve_pct": 90})
        assert sp.status_code == 200

        wi = client.post("/api/twin/whatif", json={"target_rpm": 1850, "target_valve_pct": 95, "fault": "none", "steps": 20})
        assert wi.status_code == 200
        assert wi.json()["projected_flow_m3h"] > 2000

        # Batch simulation endpoint
        sim_res = client.post("/api/simulation/run", json={"scenario": "leakage", "duration_minutes": 30})
        assert sim_res.status_code == 200
        assert sim_res.json()["fault"] == "leak"
        assert sim_res.json()["risk"] >= 60.0

        # Reset twin back to clean baseline
        rst = client.post("/api/twin/control", json={"action": "reset"})
        assert rst.status_code == 200
        assert rst.json()["state"]["fault"] == "none"
        assert len(rst.json()["tank_prediction"]["horizon"]) >= 5
        assert len(rst.json()["spatial_profile"]) == 16

        # Environment sea state + crude grade, TDOA localization, ESD & Interlock, Smart PIG, and custom alert
        env_res = client.post("/api/twin/environment", json={"sea_state": 6, "ambient_temp_c": 22.0, "crude_grade": "heavy_sour"})
        assert env_res.status_code == 200
        assert env_res.json()["state"]["ship_sea_state"] == 6
        assert env_res.json()["state"]["crude_density_kgm3"] == 925.0

        # Smart PIG clears blockage fault as it passes 118 m
        client.post("/api/twin/fault", json={"fault": "blockage"})
        pig_res = client.post("/api/twin/pigging/start")
        assert pig_res.status_code == 200
        assert pig_res.json()["state"]["pig_active"] is True
        for _ in range(35):
            step_res = client.post("/api/twin/step").json()
        assert step_res["state"]["fault"] == "none"
        assert step_res["state"]["pig_run_count"] >= 1

        tdoa_res = client.post("/api/twin/tdoa", json={"delta_t_ms": 5.0, "wave_speed_ms": 1200.0})
        assert tdoa_res.status_code == 200
        assert tdoa_res.json()["estimated_location_m"] == 78.0

        interlock_res = client.post("/api/twin/interlock", json={"enabled": True})
        assert interlock_res.status_code == 200
        assert interlock_res.json()["auto_esd"] is True

        esd_res = client.post("/api/twin/esd")
        assert esd_res.status_code == 200
        assert esd_res.json()["esd_active"] is True
        assert esd_res.json()["state"]["target_rpm"] == 0.0

        alert_res = client.post(
            "/api/alerts",
            json={"pipeline_id": 1, "severity": "Info", "title": "Test inspection", "message": "Verified flange."},
        )
        assert alert_res.status_code == 200
        assert alert_res.json()["title"] == "Test inspection"

        # Manual Pipe Control: close pipe drops flow to zero, reopen restores flow
        client.post("/api/twin/control", json={"action": "reset"})
        close_res = client.post("/api/twin/pipe-control", json={"manual_mode": True, "pipe_open": False})
        assert close_res.status_code == 200
        assert close_res.json()["state"]["manual_mode"] is True
        assert close_res.json()["state"]["pipe_open"] is False
        assert close_res.json()["state"]["pipeline_flow_rate_m3h"] < 1500.0
        for _ in range(15):
            closed_step = client.post("/api/twin/step").json()
        assert closed_step["state"]["pipeline_flow_rate_m3h"] < 10.0

        open_res = client.post("/api/twin/pipe-control", json={"manual_mode": True, "pipe_open": True, "target_valve_pct": 85})
        assert open_res.status_code == 200
        assert open_res.json()["state"]["pipe_open"] is True
        for _ in range(6):
            open_step = client.post("/api/twin/step").json()
        assert open_step["state"]["pipeline_flow_rate_m3h"] > 1000.0

        # Camera AI fault perception injects fault and logs Critical alert
        cam_res = client.post(
            "/api/twin/camera-detect",
            json={"fault": "leak", "confidence_pct": 96.4, "zone": "CAM-02 Zone 2", "message": "AI Vision spotted crude mist spray"},
        )
        assert cam_res.status_code == 200
        assert cam_res.json()["state"]["fault"] == "leak"
        alerts_res = client.get("/api/alerts").json()
        assert any("CAM-02" in a["title"] for a in alerts_res)

        # Zero-default initial state: all shore tanks start UNMEASURED in manual-only mode
        init_analysis = client.get("/api/tanks/analysis").json()
        assert init_analysis["mode"] == "manual"
        assert init_analysis["density_kgm3"] is None
        assert init_analysis["best_tank"] is None
        assert all(t["fill_state"] == "UNMEASURED" for t in init_analysis["tanks"])

        # Enter explicit manual readings for tanks, then classify full/empty/best capacity
        tanks_by_code = {t["name"].split(" ")[0]: t["id"] for t in init_analysis["tanks"]}
        manual_seed = [
            ("TK-101", 45.0, 860.0),
            ("TK-102", 62.0, 835.0),
            ("TK-103", 96.5, 925.0),
            ("TK-104", 0.0, 870.0),
            ("TK-105", 1.4, 815.0),
            ("TK-106", 94.0, 895.0),
        ]
        for code, pct_val, dens_val in manual_seed:
            client.post(
                f"/api/tanks/{tanks_by_code[code]}/reading",
                json={"data_source": "manual", "level_percent": pct_val, "density_kgm3": dens_val},
            )

        # Port Tank Farm Full / Empty / Best Capacity by Oil Density analysis
        heavy_analysis = client.get("/api/tanks/analysis?density_kgm3=925&required_m3=25000").json()
        assert len(heavy_analysis["full_tanks"]) >= 2
        assert len(heavy_analysis["empty_tanks"]) >= 2
        assert heavy_analysis["best_tank"] is not None
        assert heavy_analysis["best_tank"]["fill_state"] != "FULL"

        light_analysis = client.get("/api/tanks/analysis?density_kgm3=815&required_m3=18000").json()
        assert light_analysis["best_tank"]["name"] in ("TK-105 Light Sweet Tank", "TK-102 Buffer Tank", "TK-101 Shore Tank")

        sel_res = client.post("/api/tanks/select-target", json={"tank_name": "TK-104 High-Cap Export Tank"})
        assert sel_res.status_code == 200
        assert sel_res.json()["active_target_tank"] == "TK-104 High-Cap Export Tank"

        # Zero-default Manual, Camera & Sensor tank acquisition modes
        cleared = client.post("/api/tanks/source-mode", json={"mode": "manual", "clear_values": True}).json()
        assert cleared["mode"] == "manual"
        assert cleared["density_kgm3"] is None
        assert cleared["best_tank"] is None
        assert all(t["fill_state"] == "UNMEASURED" for t in cleared["tanks"])

        first_tank_id = cleared["tanks"][0]["id"]
        man_upd = client.post(
            f"/api/tanks/{first_tank_id}/reading",
            json={"data_source": "manual", "level_percent": 22.0, "density_kgm3": 835.0},
        ).json()
        assert man_upd["best_tank"] is not None
        assert man_upd["tanks"][0]["data_source"] == "manual"
        assert man_upd["tanks"][0]["level_percent"] == 22.0

        cam_upd = client.post(
            f"/api/tanks/{first_tank_id}/reading",
            json={"data_source": "camera", "level_percent": 95.0, "density_kgm3": 865.0, "camera_confidence_pct": 96.2},
        ).json()
        assert cam_upd["tanks"][0]["data_source"] == "camera"
        assert cam_upd["tanks"][0]["fill_state"] == "FULL"

        sens_upd = client.post("/api/tanks/sync-sensors").json()
        assert sens_upd["mode"] == "sensor"
        assert sens_upd["tanks"][0]["data_source"] == "sensor"

        # Verify tank automatically fills when pipe is open and stops when pipe closes
        client.post("/api/twin/control", json={"action": "reset"})
        vol_start = client.get("/api/twin/state").json()["state"]["tank_current_volume_m3"]
        for _ in range(4):
            step_open = client.post("/api/twin/step").json()
        assert step_open["state"]["tank_current_volume_m3"] > vol_start + 50.0

        client.post("/api/twin/pipe-control", json={"manual_mode": True, "pipe_open": False})
        for _ in range(18):
            client.post("/api/twin/step")
        vol_hold_1 = client.get("/api/twin/state").json()["state"]["tank_current_volume_m3"]
        vol_hold_2 = client.post("/api/twin/step").json()["state"]["tank_current_volume_m3"]
        assert abs(vol_hold_2 - vol_hold_1) < 0.2

        # Restore baseline
        client.post("/api/twin/control", json={"action": "reset"})
