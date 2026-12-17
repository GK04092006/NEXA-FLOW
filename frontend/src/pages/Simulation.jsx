import { useEffect, useState } from "react";
import { SimpleLineChart } from "../components/Charts";
import { api } from "../services/api";

export function WhatIfSimulatorPage({ twin }) {
  const [rpm, setRpm] = useState(1850);
  const [valve, setValve] = useState(95);
  const [fault, setFault] = useState("none");
  const [result, setResult] = useState(null);
  const [batchScenario, setBatchScenario] = useState("leakage");
  const [batchDuration, setBatchDuration] = useState(60);
  const [batchRes, setBatchRes] = useState(null);

  async function runBatchStress(e) {
    e.preventDefault();
    try {
      setBatchRes(await api.runSimulation(batchScenario, batchDuration, rpm, valve));
    } catch {
      setBatchRes(null);
    }
  }

  const baseFlow = Number(twin?.state?.pipeline_flow_rate_m3h ?? 1800);

  async function evaluateFork(nextRpm = rpm, nextValve = valve, nextFault = fault) {
    try {
      const res = await api.twinWhatIf(nextRpm, nextValve, nextFault, 24);
      setResult(res);
    } catch {
      let fFlow = 1800 * (nextRpm / 1450) * Math.pow(Math.max(0.01, nextValve / 85), 0.72);
      let fPress = 6.7 * Math.pow(nextRpm / 1450, 1.35) * (0.45 + 0.55 * Math.pow(Math.max(0.01, nextValve / 85), 0.72));
      if (nextFault === "leak") {
        fFlow *= 0.76;
        fPress *= 0.78;
      } else if (nextFault === "blockage") {
        fFlow *= 0.42;
        fPress *= 1.58;
      } else if (nextFault === "surge") {
        fPress *= 1.38;
      }
      const baseP = Number(twin?.state?.pipeline_inlet_pressure_bar ?? 6.7);
      const cargo = Number(twin?.state?.ship_cargo_m3 ?? 39987);
      const risk = nextFault === "none" ? Math.min(45, 4.2 + Math.max(0, (fPress - 6.7) * 2.5)) : 74.5;
      setResult({
        projected_flow_m3h: Math.round(fFlow),
        delta_flow_m3h: Math.round(fFlow - baseFlow),
        projected_inlet_bar: Number(fPress.toFixed(1)),
        delta_inlet_bar: Number((fPress - baseP).toFixed(1)),
        projected_risk_pct: Number(risk.toFixed(1)),
        risk_level: risk > 60 ? "HIGH" : risk > 30 ? "MEDIUM" : "LOW",
        offload_eta_hours: fFlow > 20 ? Number((cargo / fFlow).toFixed(1)) : null,
        is_safe: risk <= 55 && fPress <= 18.0,
        series: Array.from({ length: 24 }, (_, i) => baseFlow + (fFlow - baseFlow) * (1 - Math.exp(-i / 5))),
      });
    }
  }

  useEffect(() => {
    evaluateFork();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function applyPreset(preset) {
    if (preset === "high") {
      setRpm(2100);
      setValve(100);
      setFault("none");
      evaluateFork(2100, 100, "none");
    } else if (preset === "storm") {
      setRpm(1100);
      setValve(65);
      setFault("surge");
      evaluateFork(1100, 65, "surge");
    } else if (preset === "throttle") {
      setRpm(800);
      setValve(40);
      setFault("none");
      evaluateFork(800, 40, "none");
    }
  }

  const baseSeries = Array.from({ length: 24 }, (_, i) => baseFlow + Math.sin(i * 0.3) * 10);
  const forkSeries = result?.series || baseSeries;
  const isSafe = result?.is_safe !== false;

  return (
    <section className="view-panel active">
      <div className="subview-scroll">
        <div className="subview-hdr">
          <div className="subview-title">
            What-If Scenario Simulator — <span>Digital Twin Forking Engine</span>
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            <button className="btn-ui" onClick={() => applyPreset("high")}>
              High-Speed Offload
            </button>
            <button className="btn-ui" onClick={() => applyPreset("storm")}>
              Beaufort 7 Storm
            </button>
            <button className="btn-ui" onClick={() => applyPreset("throttle")}>
              Emergency Throttle
            </button>
            <button className="btn-ui primary" onClick={() => evaluateFork()}>
              ▶ Evaluate Fork
            </button>
          </div>
        </div>

        <div
          className="glass-card"
          style={{
            padding: "8px 12px",
            borderColor: isSafe ? "rgba(34,197,94,0.45)" : "rgba(239,68,68,0.65)",
            background: isSafe ? "rgba(20,83,45,0.28)" : "rgba(127,29,29,0.35)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <b style={{ color: isSafe ? "#4ade80" : "#fca5a5" }}>
              {isSafe ? "✅ SANDBOX VERDICT: SAFE FOR FIELD DEPLOYMENT" : "🛑 SANDBOX VERDICT: HAZARD / UNSAFE ENVELOPE"}
            </b>
            <span className="tnum" style={{ fontSize: "11px", color: "#cbd5e1" }}>
              MAOP Limit: 20.0 bar
            </span>
          </div>
        </div>

        <div className="grid-2">
          <div className="glass-card">
            <div className="card-hdr">
              <div className="card-title">Scenario Fork Inputs</div>
            </div>
            <div className="setpoint-item">
              <div className="setpoint-label">
                <span>Fork Pump RPM</span>
                <b className="tnum">{rpm} RPM</b>
              </div>
              <input
                type="range"
                min="0"
                max="2400"
                value={rpm}
                style={{ width: "100%" }}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setRpm(v);
                  evaluateFork(v, valve, fault);
                }}
              />
            </div>
            <div className="setpoint-item">
              <div className="setpoint-label">
                <span>Fork Valve Opening</span>
                <b className="tnum">{valve} %</b>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={valve}
                style={{ width: "100%" }}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setValve(v);
                  evaluateFork(rpm, v, fault);
                }}
              />
            </div>
            <div className="setpoint-item">
              <div className="setpoint-label">
                <span>Fork Fault Injection</span>
              </div>
              <select
                className="fault-quick-select"
                value={fault}
                onChange={(e) => {
                  setFault(e.target.value);
                  evaluateFork(rpm, valve, e.target.value);
                }}
              >
                <option value="none">None (Nominal)</option>
                <option value="leak">Pipeline Leakage</option>
                <option value="blockage">Partial Blockage</option>
                <option value="surge">Pressure Surge</option>
              </select>
            </div>
          </div>

          <div className="glass-card">
            <div className="card-hdr">
              <div className="card-title">Baseline vs Forked Twin Delta</div>
            </div>
            <div className="sys-status-row">
              <span className="sys-lbl">Projected Flow Rate</span>
              <span className="sys-val tnum c-cyan">
                {result?.projected_flow_m3h ?? 2427} m³/h ({(result?.delta_flow_m3h ?? 627) >= 0 ? "+" : ""}
                {result?.delta_flow_m3h ?? 627})
              </span>
            </div>
            <div className="sys-status-row">
              <span className="sys-lbl">Projected Inlet Pressure</span>
              <span className="sys-val tnum c-amber">
                {result?.projected_inlet_bar ?? 10.9} bar ({(result?.delta_inlet_bar ?? 4.2) >= 0 ? "+" : ""}
                {result?.delta_inlet_bar ?? 4.2})
              </span>
            </div>
            <div className="sys-status-row">
              <span className="sys-lbl">Projected Plant Risk</span>
              <span className="sys-val tnum">
                {result?.projected_risk_pct ?? 11.8}% ({result?.risk_level ?? "LOW"})
              </span>
            </div>
            <div className="sys-status-row">
              <span className="sys-lbl">Est. Offload Completion</span>
              <span className="sys-val tnum c-green">
                {result?.offload_eta_hours != null ? `${result.offload_eta_hours} hrs` : "∞ (Stopped)"}
              </span>
            </div>
          </div>
        </div>

        <div className="glass-card" style={{ height: "210px", flexShrink: 0, overflow: "hidden" }}>
          <div className="card-hdr">
            <div className="card-title">Baseline vs What-If Flow Projection (m³/h)</div>
          </div>
          <div style={{ flex: 1, minHeight: 0, position: "relative", overflow: "hidden" }}>
            <SimpleLineChart
              series={[
                { data: baseSeries, color: "#64748b" },
                { data: forkSeries, color: "#38bdf8" },
              ]}
              yMax={3200}
            />
          </div>
        </div>

        <div className="glass-card">
          <div className="card-hdr">
            <div className="card-title">Batch Multi-Minute Scenario Stress Test (Backend Physics Engine)</div>
          </div>
          <form onSubmit={runBatchStress} style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
            <select
              className="fault-quick-select"
              style={{ width: "210px", marginTop: 0 }}
              value={batchScenario}
              onChange={(e) => setBatchScenario(e.target.value)}
            >
              <option value="normal">Normal Operation</option>
              <option value="leakage">Pipeline Leakage</option>
              <option value="blockage">Pipeline Blockage</option>
              <option value="pump_failure">Pump Failure / Cavitation</option>
              <option value="valve_failure">Valve Actuator Jam</option>
              <option value="surge">Hydraulic Pressure Surge</option>
            </select>
            <input
              type="number"
              className="setpoint-num tnum"
              style={{ width: "100px", padding: "6px 8px" }}
              min={1}
              max={1440}
              value={batchDuration}
              onChange={(e) => setBatchDuration(Number(e.target.value))}
            />
            <span style={{ fontSize: "11px", color: "#94a3b8" }}>minutes</span>
            <button type="submit" className="btn-ui primary">
              ⚡ Run Batch Scenario
            </button>
          </form>
          {batchRes && (
            <div className="grid-4" style={{ marginTop: "10px" }}>
              <div className="kp-box">
                <div className="kp-lbl">Post-Scenario Health</div>
                <div className="kp-val tnum c-green">{batchRes.health}%</div>
              </div>
              <div className="kp-box">
                <div className="kp-lbl">Risk Score</div>
                <div className="kp-val tnum c-amber">{batchRes.risk}% ({batchRes.risk_level})</div>
              </div>
              <div className="kp-box">
                <div className="kp-lbl">Steady Flow / Pressure</div>
                <div className="kp-val tnum c-cyan">{batchRes.flow_rate_m3h} m³/h · {batchRes.inlet_pressure_bar} bar</div>
              </div>
              <div className="kp-box">
                <div className="kp-lbl">Von Mises / Safety Factor</div>
                <div className="kp-val tnum">{batchRes.von_mises_mpa} MPa ({batchRes.safety_factor}×)</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function ScadaExplorerPage({ twin, onWriteSetpoint, onToast }) {
  const [filter, setFilter] = useState("");
  const [writeTag, setWriteTag] = useState("Pump.RPM");
  const [writeVal, setWriteVal] = useState(1450);

  const tags = (twin?.scada_tags || []).filter(
    (t) =>
      t.node_id.toLowerCase().includes(filter.toLowerCase()) ||
      t.tag.toLowerCase().includes(filter.toLowerCase())
  );

  async function handleTagWrite(e) {
    e.preventDefault();
    const curRpm = Math.round(twin?.state?.target_rpm ?? 1450);
    const curValve = Math.round(twin?.state?.target_valve_pct ?? 85);
    if (writeTag === "Pump.RPM") {
      await onWriteSetpoint?.(Math.max(0, Math.min(2400, Number(writeVal) || 0)), curValve);
    } else {
      await onWriteSetpoint?.(curRpm, Math.max(0, Math.min(100, Number(writeVal) || 0)));
    }
    onToast?.(`OPC-UA Write: ${writeTag} = ${writeVal}`);
  }

  return (
    <section className="view-panel active">
      <div className="subview-scroll">
        <div className="subview-hdr">
          <div className="subview-title">
            SCADA / OPC-UA Tag Explorer — <span>Kepware KEPServerEX Bridge</span>
          </div>
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter OPC-UA tags..."
            style={{
              padding: "5px 10px",
              borderRadius: "6px",
              background: "rgba(7,18,38,0.9)",
              border: "1px solid rgba(56,189,248,0.3)",
              color: "#fff",
              fontSize: "11.5px",
              outline: "none",
              width: "220px",
            }}
          />
        </div>

        <div className="glass-card">
          <div className="card-hdr">
            <div className="card-title">Interactive OPC-UA Tag Write Console</div>
            <span className="tnum" style={{ fontSize: "10.5px", color: "#94a3b8" }}>
              {twin?.scada_meta?.endpoint || "opc.tcp://localhost:49320"}
            </span>
          </div>
          <form onSubmit={handleTagWrite} style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
            <select
              className="fault-quick-select"
              style={{ width: "220px", marginTop: 0 }}
              value={writeTag}
              onChange={(e) => {
                setWriteTag(e.target.value);
                setWriteVal(e.target.value === "Pump.RPM" ? 1450 : 85);
              }}
            >
              <option value="Pump.RPM">ns=2;s=MT_Oceanic.Pump1.SpeedRPM</option>
              <option value="Valve.Position">ns=2;s=MT_Oceanic.Valve1.Position</option>
            </select>
            <input
              type="number"
              className="setpoint-num tnum"
              style={{ width: "110px", padding: "6px 8px" }}
              value={writeVal}
              min={0}
              max={writeTag === "Pump.RPM" ? 2400 : 100}
              onChange={(e) => setWriteVal(Number(e.target.value))}
            />
            <button type="submit" className="btn-ui primary">
              ✍ Write Tag to PLC
            </button>
          </form>
        </div>

        <div className="glass-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>Node ID (OPC-UA)</th>
                <th>Tag Name</th>
                <th>Value</th>
                <th>Unit</th>
                <th>Quality</th>
                <th>Scan Rate</th>
              </tr>
            </thead>
            <tbody>
              {tags.map((r) => (
                <tr key={r.node_id}>
                  <td style={{ fontFamily: "Consolas", color: "#38bdf8" }}>{r.node_id}</td>
                  <td>{r.tag}</td>
                  <td className="tnum" style={{ fontWeight: 700 }}>
                    {r.value}
                  </td>
                  <td>{r.unit}</td>
                  <td>
                    <span className={`kpi-sub-pill ${r.quality === "GOOD" ? "" : "red"}`}>{r.quality}</span>
                  </td>
                  <td className="tnum">{r.scan_rate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export default WhatIfSimulatorPage;
