import { useEffect, useRef, useState } from "react";
import Alerts from "./pages/Alerts";
import Analytics from "./pages/Analytics";
import Dashboard from "./pages/Dashboard";
import DigitalTwin from "./pages/DigitalTwin";
import LiveCamera from "./pages/LiveCamera";
import Predictions from "./pages/Predictions";
import Reports from "./pages/Reports";
import { ScadaExplorerPage, WhatIfSimulatorPage } from "./pages/Simulation";
import LoginPage from "./components/LoginPage";
import { api } from "./services/api";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", roles: ["Operator", "Supervisor", "Admin"] },
  { id: "monitoring", label: "Live Monitoring", roles: ["Operator", "Supervisor", "Admin"] },
  { id: "faults", label: "Fault Detection (AI)", ai: true, roles: ["Supervisor", "Admin"] },
  { id: "camera", label: "AI Pipe Camera", ai: true, roles: ["Operator", "Supervisor", "Admin"] },
  { id: "risk", label: "Risk Assessment", roles: ["Supervisor", "Admin"] },
  { id: "whatif", label: "What-If Simulator", roles: ["Supervisor", "Admin"] },
  { id: "scada", label: "SCADA Explorer", roles: ["Supervisor", "Admin"] },
  { id: "twin3d", label: "3D Port & Tanks", roles: ["Operator", "Supervisor", "Admin"] },
  { id: "reports", label: "Reports", roles: ["Operator", "Supervisor", "Admin"] },
];

function buildInitialHistory() {
  const hist = [];
  for (let i = 0; i <= 60; i++) {
    const ramp = 1 - Math.exp(-i / 11);
    const flow = 1560 + 240 * ramp + Math.sin(i * 0.25) * 6;
    const inlet = 6.2 + 0.5 * ramp + Math.sin(i * 0.2) * 0.03;
    const outlet = 5.75 + 0.35 * ramp + Math.cos(i * 0.2) * 0.025;
    hist.push({ min: i, flow, raw_flow: flow + 12, kalman_flow: flow, inlet, outlet, tank: 43.2 + (i / 60) * 1.8 });
  }
  return hist;
}

const FALLBACK_TWIN = {
  running: true,
  paused: false,
  state: {
    simulation_step: 26,
    timestamp: "13:28:12",
    ship_name: "NEXAFLOW",
    ship_imo: "",
    ship_cargo_m3: 39987,
    ship_draft_m: 12.6,
    ship_sea_state: 2,
    pump_rpm: 1450,
    target_rpm: 1450,
    pump_discharge_pressure_bar: 9.4,
    pump_efficiency: 58.5,
    pump_power_kw: 562,
    valve_position_pct: 85,
    target_valve_pct: 85,
    valve_flow_coefficient: 361,
    pipeline_flow_rate_m3h: 1800,
    pipeline_inlet_pressure_bar: 6.7,
    pipeline_outlet_pressure_bar: 6.4,
    pipeline_fluid_temp_c: 25.0,
    tank_level_pct: 45.0,
    tank_current_volume_m3: 27000,
    fault: "none",
    risk_pct: 4.2,
    risk_level: "LOW",
    ai_confidence_pct: 99.3,
  },
  hydraulics: { reynolds: 148420, head_loss_m: 3.06 },
  fea: { hoop_stress_mpa: 14.1, axial_stress_mpa: 7.05, von_mises_mpa: 12.21, safety_factor: 36.7, maop_margin_bar: 13.3, asme_b31_4_compliant: true },
  risk: { risk_pct: 4.2, health_score: 95.8, risk_level: "LOW", likelihood: 1, consequence: 2, alarp_status: "Broadly Acceptable", financial_exposure_usd: 2500 },
  ai: { isolation_forest_score: 0.04, lstm_residual_score: 0.03, svm_anomaly_score: 0.02, confidence_pct: 99.3 },
  scada_tags: [],
  history: buildInitialHistory(),
  events: [
    { time: "13:28:12", msg: "System running - Nominal", color: "#22c55e" },
    { time: "13:27:40", msg: "Pump speed set to 1450 RPM", color: "#f59e0b" },
    { time: "13:26:19", msg: "Valve opening set to 85 %", color: "#eab308" },
  ],
  log_rows: [],
};

function NavIcon({ id }) {
  const props = { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2 };
  if (id === "dashboard") {
    return (
      <svg {...props}>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </svg>
    );
  }
  if (id === "monitoring") {
    return (
      <svg {...props}>
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
      </svg>
    );
  }
  if (id === "faults") {
    return (
      <svg {...props}>
        <path d="M12 2v20M4.93 4.93l14.14 14.14M2 12h20M4.93 19.07L19.07 4.93" />
      </svg>
    );
  }
  if (id === "risk") {
    return (
      <svg {...props}>
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    );
  }
  if (id === "whatif") {
    return (
      <svg {...props}>
        <line x1="4" y1="21" x2="4" y2="14" />
        <line x1="4" y1="10" x2="4" y2="3" />
        <line x1="12" y1="21" x2="12" y2="12" />
        <line x1="12" y1="8" x2="12" y2="3" />
        <line x1="20" y1="21" x2="20" y2="16" />
        <line x1="20" y1="12" x2="20" y2="3" />
      </svg>
    );
  }
  if (id === "scada") {
    return (
      <svg {...props}>
        <rect x="2" y="3" width="20" height="14" rx="2" />
        <line x1="8" y1="21" x2="16" y2="21" />
        <line x1="12" y1="17" x2="12" y2="21" />
      </svg>
    );
  }
  if (id === "camera") {
    return (
      <svg {...props}>
        <path d="M23 7l-7 5 7 5V7z" />
        <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
      </svg>
    );
  }
  if (id === "twin3d") {
    return (
      <svg {...props}>
        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
        <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
        <line x1="12" y1="22.08" x2="12" y2="12" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

export default function App() {
  const [auth, setAuth] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("oilTwinAuth") || "null");
    } catch {
      return null;
    }
  });
  const [loginBusy, setLoginBusy] = useState(false);
  const [activeView, setActiveView] = useState("dashboard");
  const [twin, setTwin] = useState(FALLBACK_TWIN);
  const [alerts, setAlerts] = useState([]);
  const [tanks, setTanks] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [rpmInput, setRpmInput] = useState(1450);
  const [valveInput, setValveInput] = useState(85);
  const [faultInput, setFaultInput] = useState("none");
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifCount, setNotifCount] = useState(2);
  const [liveNotifs, setLiveNotifs] = useState([]);
  const [toast, setToast] = useState("");
  const [backendOnline, setBackendOnline] = useState(true);
  const toastTimer = useRef(null);

  function showToast(msg) {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2600);
  }

  async function handleLogin(username, password) {
    setLoginBusy(true);
    try {
      const session = await api.login(username, password);
      localStorage.setItem("oilTwinAuth", JSON.stringify(session));
      setAuth(session);
      setActiveView("dashboard");
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // Local logout remains effective if the backend session is unavailable.
    }
    localStorage.removeItem("oilTwinAuth");
    setAuth(null);
  }

  async function loadMetadata() {
    try {
      const [alertData, tankData, predData] = await Promise.all([api.alerts(), api.tanks(), api.predictions()]);
      setAlerts(alertData);
      setNotifCount(alertData.filter((alert) => alert.status !== "Acknowledged").length);
      setTanks(tankData);
      setPredictions(predData);
    } catch {
      // handled by twin poll
    }
  }

  useEffect(() => {
    if (!auth) return;
    let cancelled = false;
    const isReadOnly = auth?.user?.role === "Operator";

    async function init() {
      try {
        const snap = await api.twinState();
        if (!cancelled) {
          setTwin(snap);
          setRpmInput(Math.round(snap.state.target_rpm ?? 1450));
          setValveInput(Math.round(snap.state.target_valve_pct ?? 85));
          setFaultInput(snap.state.fault || "none");
          setBackendOnline(true);
        }
        await loadMetadata();
      } catch {
        if (!cancelled) setBackendOnline(false);
      }
    }
    init();

    let tick = 0;
    const interval = setInterval(async () => {
      tick += 1;
      try {
        const snap = isReadOnly ? await api.twinState() : await api.twinStep();
        if (!cancelled) {
          setTwin(snap);
          setBackendOnline(true);
        }
        if (tick % 2 === 0) {
          const tankData = await api.tanks().catch(() => null);
          if (!cancelled && Array.isArray(tankData)) {
            setTanks(tankData);
          }
        }
      } catch {
        if (!cancelled) setBackendOnline(false);
      }
    }, 1200);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [auth]);

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = (e.target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "select" || tag === "textarea") return;
      if (e.key >= "1" && e.key <= "9") {
        const idx = Number(e.key) - 1;
        if (NAV_ITEMS[idx]) setActiveView(NAV_ITEMS[idx].id);
      } else if (e.code === "Space") {
        e.preventDefault();
        handleControl("pause");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  async function applySetpointValues(r, v) {
    const rpm = Math.max(0, Math.min(2400, Number(r) || 0));
    const valve = Math.max(0, Math.min(100, Number(v) || 0));
    setRpmInput(rpm);
    setValveInput(valve);
    try {
      const snap = await api.twinSetpoints(rpm, valve);
      setTwin(snap);
      showToast(`Setpoints applied: ${rpm} RPM, ${valve}% Valve`);
    } catch {
      showToast("Could not apply setpoints");
    }
  }

  async function handleControl(action) {
    try {
      const snap = await api.twinControl(action);
      setTwin(snap);
      if (action === "reset") {
        setRpmInput(1450);
        setValveInput(85);
        setFaultInput("none");
        showToast("System reset to baseline (1450 RPM / 85% Valve)");
      } else {
        showToast(`Simulation ${action}`);
      }
    } catch {
      showToast("Backend unavailable on port 8000");
    }
  }

  async function handleApplySetpoints() {
    const r = Math.max(0, Math.min(2400, Number(rpmInput) || 0));
    const v = Math.max(0, Math.min(100, Number(valveInput) || 0));
    try {
      const snap = await api.twinSetpoints(r, v);
      setTwin(snap);
      showToast(`Setpoints applied: ${r} RPM, ${v}% Valve`);
    } catch {
      showToast("Could not apply setpoints");
    }
  }

  async function handleSelectFault(f) {
    setFaultInput(f);
    try {
      const snap = await api.twinFault(f);
      setTwin(snap);
      if (f !== "none") await loadMetadata();
      showToast(f === "none" ? "Fault cleared" : `Fault injected: ${f.toUpperCase()}`);
    } catch {
      showToast("Could not inject fault");
    }
  }

  async function handleAcknowledge(id) {
    try {
      await api.acknowledgeAlert(id);
      await loadMetadata();
      showToast("Alert acknowledged");
    } catch {
      showToast("Could not acknowledge alert");
    }
  }

  async function handleAcknowledgeAll() {
    try {
      const result = await api.acknowledgeAllAlerts();
      await loadMetadata();
      showToast(`${result.count} alert${result.count === 1 ? "" : "s"} acknowledged`);
    } catch {
      showToast("Could not acknowledge alerts");
    }
  }

  async function handleTriggerEsd() {
    try {
      const snap = await api.twinEsd();
      setTwin(snap);
      setRpmInput(0);
      setValveInput(0);
      await loadMetadata();
      showToast("🛑 ESD LEVEL-1 TRIP: Pump 0 RPM & MV-01 Isolated");
    } catch {
      showToast("Could not trigger ESD");
    }
  }

  async function handleToggleInterlock() {
    const next = !(twin?.auto_esd ?? false);
    try {
      const snap = await api.twinInterlock(next);
      setTwin(snap);
      showToast(next ? "Auto-ESD Safety Interlock ARMED" : "Auto-ESD Safety Interlock DISARMED");
    } catch {
      showToast("Could not update interlock");
    }
  }

  async function handleSeaStateChange(seaVal) {
    try {
      const snap = await api.twinEnvironment(seaVal, null, null);
      setTwin(snap);
    } catch {
      // ignore offline
    }
  }

  async function handleCrudeGradeChange(grade) {
    try {
      const snap = await api.twinEnvironment(null, null, grade);
      setTwin(snap);
      showToast(`Crude grade set to ${grade.replace("_", " ").toUpperCase()}`);
    } catch {
      showToast("Could not update crude grade");
    }
  }

  async function handleLaunchPig() {
    try {
      const snap = await api.twinLaunchPig();
      setTwin(snap);
      await loadMetadata();
      showToast("Smart PIG launched at 0 m — inspecting & clearing line");
    } catch {
      showToast("Could not launch Smart PIG");
    }
  }

  async function handlePipeControl(payload) {
    try {
      const snap = await api.twinPipeControl(payload);
      setTwin(snap);
      if (snap?.state?.target_valve_pct != null) {
        setValveInput(Math.round(snap.state.target_valve_pct));
      }
      if (payload.pipe_open === false) {
        showToast("MANUAL OVERRIDE: Main pipe CLOSED");
      } else if (payload.pipe_open === true) {
        showToast("MANUAL OVERRIDE: Main pipe OPENED");
      } else if (payload.manual_mode !== undefined) {
        showToast(payload.manual_mode ? "Switched to MANUAL PIPE CONTROL" : "Switched to AUTO INTERLOCK");
      } else {
        showToast("Manual pipe valve state updated");
      }
    } catch {
      showToast("Could not update manual pipe control");
    }
  }

  function handleCameraAlert({ title, detail, severity = "critical" }) {
    const color = severity === "critical" ? "#ef4444" : "#f59e0b";
    const time = new Date().toLocaleTimeString([], { hour12: false });
    setLiveNotifs((prev) => [{ id: `${Date.now()}`, title, detail, color, time }, ...prev].slice(0, 15));
    setNotifCount((c) => c + 1);
    showToast(`🚨 ${title}`);
  }

  const role = auth?.user?.role;
  const allowedNav = NAV_ITEMS.filter((item) => !role || item.roles.includes(role));

  if (!auth) {
    return <LoginPage onLogin={handleLogin} busy={loginBusy} />;
  }

  const s = twin?.state || FALLBACK_TWIN.state;
  const riskPct = Number(s.risk_pct ?? 4.2);
  const riskLvl = s.risk_level || "LOW";
  const isRun = twin?.running ?? true;
  const isPause = twin?.paused ?? false;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-block">
          <div className="brand-logo">
            <svg width="24" height="24" viewBox="0 0 32 32" fill="none">
              <path d="M4 20l3 5h18l3-5H4z" fill="#38bdf8" opacity="0.9" />
              <path d="M6 15h20l-2 5H8l-2-5z" fill="#e2e8f0" />
              <rect x="11" y="9" width="10" height="6" rx="1" fill="#f8fafc" />
              <rect x="14" y="5" width="4" height="4" rx="0.8" fill="#60a5fa" />
              <path d="M2 27c4-1.8 7 1.8 11 0s7 1.8 11 0 4-1 6 0" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <div className="brand-title">
              NEXAFLOW <span className="imo">• {s.ship_name || "NEXAFLOW"}{s.ship_imo ? ` (${s.ship_imo})` : ""}</span>
            </div>
            <div className="brand-sub">Intelligent Oil Port, Tank Farm &amp; Pipeline Digital Twin</div>
          </div>
        </div>

        <div className="header-pills">
          <div className="hdr-pill">
            Beaufort Sea State: <b className="tnum">{s.ship_sea_state ?? 2}</b>
          </div>
          <div className="hdr-pill">
            Draught: <b className="tnum">{Number(s.ship_draft_m ?? 12.6).toFixed(1)} m</b>
          </div>
          <div className="hdr-pill">
            Remaining Cargo: <b className="tnum">{Math.round(s.ship_cargo_m3 ?? 39987).toLocaleString()} m³</b>
          </div>
        </div>

        <div className="header-right">
          <button
            className="btn-emerg"
            style={{
              background: twin?.esd_active ? "#ef4444" : "rgba(127, 29, 29, 0.75)",
              borderColor: "rgba(248,113,113,0.7)",
              padding: "6px 11px",
            }}
            onClick={handleTriggerEsd}
            title="Emergency Shutdown Level-1 Trip (0 RPM & Close Valve)"
          >
            {twin?.esd_active ? "🛑 ESD TRIPPED" : "🛑 ESD TRIP"}
          </button>
          <div className="risk-header-wrap">
            <div
              className={`risk-pill ${riskPct > 60 ? "crit" : riskPct > 30 ? "warn" : ""}`}
              onClick={() => setActiveView("risk")}
            >
              <span>↑</span>
              <span className="tnum">
                Plant Risk: {riskLvl} ({riskPct.toFixed(1)}%)
              </span>
            </div>
            <div className="step-clock tnum">
              Step #{s.simulation_step ?? 26} • {s.timestamp ?? "13:28:12"} UTC
            </div>
          </div>
          <button className="hdr-icon-btn" onClick={() => setNotifOpen((v) => !v)} title="System Notifications">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {notifCount > 0 && <span className="bell-badge">{notifCount}</span>}
          </button>
          <button
            className="hdr-icon-btn"
            onClick={() => showToast(`Signed in: ${auth?.user?.display_name || "Chief Cargo Officer"} (${auth?.user?.role || "Operator"})`)}
            title="Operator Profile"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
            </svg>
          </button>
          <button
            id="btn-logout"
            className="hero-chip"
            onClick={handleLogout}
            title="Sign out to NEXAFLOW Login Screen"
            style={{ padding: "5px 10px", fontSize: "11px" }}
          >
            Sign Out
          </button>
        </div>
      </header>

      {notifOpen && (
        <div className="notif-popover">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
            <span style={{ fontWeight: 700, color: "#f8fafc", fontSize: "12px" }}>Active Notifications</span>
            <button
              onClick={() => {
                setNotifCount(0);
                setNotifOpen(false);
              }}
              style={{ background: "none", border: "none", color: "#38bdf8", fontSize: "11px", cursor: "pointer" }}
            >
              Mark read
            </button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "11px", color: "#cbd5e1", maxHeight: "240px", overflowY: "auto" }}>
            {liveNotifs.map((n) => (
              <div
                key={n.id}
                style={{
                  padding: "6px 8px",
                  borderRadius: "6px",
                  background: "rgba(30, 15, 24, 0.85)",
                  borderLeft: `3px solid ${n.color}`,
                }}
              >
                <div style={{ fontWeight: 700, color: "#fca5a5" }}>
                  {n.title} · {n.time}
                </div>
                <div style={{ color: "#e2e8f0", marginTop: "2px" }}>{n.detail}</div>
              </div>
            ))}
            <div style={{ padding: "6px 8px", borderRadius: "6px", background: "rgba(15,36,68,0.8)", borderLeft: "3px solid #22c55e" }}>
              Pump efficiency nominal at η {Number(s.pump_efficiency ?? 58.5).toFixed(1)}% ({Math.round(s.pump_rpm ?? 1450)} RPM)
            </div>
            <div style={{ padding: "6px 8px", borderRadius: "6px", background: "rgba(15,36,68,0.8)", borderLeft: "3px solid #38bdf8" }}>
              {backendOnline ? "FastAPI + OPC-UA twin sync active (1.2 s)" : "Offline preview mode (start backend on :8000)"}
            </div>
          </div>
        </div>
      )}

      <div className="workspace">
        <aside className="left-sidebar">
          <nav className="side-nav">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                className={`side-nav-btn ${activeView === item.id ? "active" : ""}`}
                onClick={() => setActiveView(item.id)}
              >
                <NavIcon id={item.id} />
                {item.label}
                {item.ai && <span className="ai-pill-tag">AI</span>}
              </button>
            ))}
          </nav>

          <div className="side-divider" />

          <div className="controller-box">
            <div className="controller-hdr">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="1.8">
                <path d="M3 17l2 3h14l2-3H3z" />
                <path d="M5 13h14l-1.5 4h-11L5 13z" />
                <rect x="8" y="8" width="8" height="5" rx="1" />
              </svg>
              <div>
                <div className="controller-title">Plant Controller</div>
                <div className="controller-sub">OilShipPDD Real-Time Twin v2.4</div>
              </div>
            </div>
            <div className="online-row">
              <span
                className="dot-live"
                style={{
                  background: !backendOnline ? "#ef4444" : isPause ? "#f59e0b" : isRun ? "#22c55e" : "#ef4444",
                }}
              />
              <span
                style={{
                  color: !backendOnline ? "#f87171" : isPause ? "#fbbf24" : isRun ? "#4ade80" : "#f87171",
                }}
              >
                {!backendOnline ? "Offline" : isPause ? "Paused" : isRun ? "Online" : "Standby"}
              </span>
            </div>
          </div>

          <div>
            <div className="side-section-title">Simulation Control</div>
            <div className="sim-ctrl-row">
              <button
                className={`ctrl-btn ctrl-start ${isRun && !isPause ? "running" : ""}`}
                onClick={() => handleControl(isRun && !isPause ? "stop" : "start")}
              >
                ▶ {isRun && !isPause ? "Running" : isPause ? "Resume" : "Start"}
              </button>
              <button className="ctrl-btn ctrl-pause" onClick={() => handleControl("pause")}>
                ⏸ {isPause ? "Paused" : "Pause"}
              </button>
              <button className="ctrl-btn ctrl-reset" onClick={() => handleControl("reset")}>
                ↺ Reset
              </button>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "flex-end" }}>
            <div className="side-section-title">Manual Setpoints</div>
            <div className="setpoint-item">
              <div className="setpoint-label">
                <span>Cargo Pump Target RPM</span>
              </div>
              <div className="setpoint-ctrl">
                <input
                  type="range"
                  min="0"
                  max="2400"
                  step="10"
                  value={rpmInput}
                  onChange={(e) => setRpmInput(Number(e.target.value))}
                />
                <input
                  type="number"
                  className="setpoint-num tnum"
                  min="0"
                  max="2400"
                  value={rpmInput}
                  onChange={(e) => setRpmInput(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="setpoint-item">
              <div className="setpoint-label">
                <span>Main Valve Position (%)</span>
              </div>
              <div className="setpoint-ctrl">
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={valveInput}
                  onChange={(e) => setValveInput(Number(e.target.value))}
                />
                <input
                  type="number"
                  className="setpoint-num tnum"
                  min="0"
                  max="100"
                  value={valveInput}
                  onChange={(e) => setValveInput(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="setpoint-item">
              <div className="setpoint-label">
                <span>Beaufort Sea State</span>
                <b className="tnum">{s.ship_sea_state ?? 2}</b>
              </div>
              <div className="setpoint-ctrl">
                <input
                  type="range"
                  min="0"
                  max="8"
                  step="1"
                  value={s.ship_sea_state ?? 2}
                  onChange={(e) => handleSeaStateChange(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="setpoint-item">
              <div className="setpoint-label">
                <span>Auto-ESD Safety Interlock</span>
                <button
                  type="button"
                  onClick={handleToggleInterlock}
                  className={`kpi-sub-pill ${twin?.auto_esd ? "" : "amber"}`}
                  style={{ cursor: "pointer" }}
                >
                  {twin?.auto_esd ? "ARMED" : "OFF"}
                </button>
              </div>
            </div>

            <div className="setpoint-item">
              <div className="setpoint-label">
                <span>Crude Oil Grade</span>
                <b className="tnum">{Math.round(s.crude_density_kgm3 ?? 860)} kg/m³</b>
              </div>
              <select
                className="fault-quick-select"
                value={s.crude_grade ?? "medium_crude"}
                onChange={(e) => handleCrudeGradeChange(e.target.value)}
              >
                <option value="light_sweet">WTI Light Sweet (40° API)</option>
                <option value="brent">Brent Crude (38° API)</option>
                <option value="medium_crude">Arabian Medium (31° API)</option>
                <option value="heavy_sour">Heavy Sour (22° API)</option>
              </select>
            </div>

            <div className="setpoint-item">
              <div className="setpoint-label">
                <span>Smart PIG Line Cleaning</span>
                <button
                  type="button"
                  onClick={handleLaunchPig}
                  className={`kpi-sub-pill ${s.pig_active ? "amber" : "teal"}`}
                  style={{ cursor: "pointer" }}
                >
                  {s.pig_active ? `${Math.round(s.pig_position_m ?? 0)} / 150 m` : "▶ Launch PIG"}
                </button>
              </div>
            </div>

            <div className="setpoint-item">
              <div className="setpoint-label">
                <span>Fault Scenario</span>
              </div>
              <select
                className="fault-quick-select"
                value={faultInput}
                onChange={(e) => handleSelectFault(e.target.value)}
              >
                <option value="none">Nominal (No Fault)</option>
                <option value="leak">Pipeline Leakage (Zone 2)</option>
                <option value="blockage">Pipeline Blockage</option>
                <option value="pump">Cargo Pump Cavitation / Fail</option>
                <option value="valve">Main Valve Jammed</option>
                <option value="surge">Hydraulic Pressure Surge</option>
              </select>
            </div>
            <button className="btn-apply" onClick={handleApplySetpoints}>
              ✓ Apply Setpoints
            </button>
          </div>
        </aside>

        <main className="main-content">
          {activeView === "dashboard" && (
            <Dashboard
              twin={twin}
              tanks={tanks}
              onNavigate={setActiveView}
              onToggleLeak={() => handleSelectFault(s.fault === "none" ? "leak" : "none")}
              onThrottleSafe={() => applySetpointValues(800, 45)}
              onClearFault={() => handleSelectFault("none")}
              onPipeControl={handlePipeControl}
            />
          )}
          {activeView === "monitoring" && <Analytics twin={twin} />}
          {activeView === "faults" && (
            <Predictions twin={twin} onSelectFault={handleSelectFault} predictions={predictions} />
          )}
          {activeView === "camera" && (
            <LiveCamera twin={twin} tanks={tanks} onCameraAlert={handleCameraAlert} onRefresh={loadMetadata} />
          )}
          {activeView === "risk" && (
            <Alerts
              twin={twin}
              alerts={alerts}
              onAcknowledge={handleAcknowledge}
              onAcknowledgeAll={handleAcknowledgeAll}
              onRefreshMetadata={loadMetadata}
              onToast={showToast}
            />
          )}
          {activeView === "whatif" && <WhatIfSimulatorPage twin={twin} />}
          {activeView === "scada" && (
            <ScadaExplorerPage twin={twin} onWriteSetpoint={applySetpointValues} onToast={showToast} />
          )}
          {activeView === "twin3d" && (
            <DigitalTwin twin={twin} onPipeControl={handlePipeControl} onToast={showToast} />
          )}
          {activeView === "reports" && <Reports twin={twin} tanks={tanks} onToast={showToast} />}
        </main>
      </div>

      <div className={`toast-pop ${toast ? "show" : ""}`}>{toast}</div>
    </div>
  );
}
