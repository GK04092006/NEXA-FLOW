import { useEffect, useRef, useState } from "react";
import { api } from "../services/api";

const PROBS_COLOR = {
  none: "#22c55e",
  leak: "#ef4444",
  blockage: "#f59e0b",
  pump: "#ef4444",
  valve: "#f97316",
  surge: "#eab308",
};

export default function Predictions({ twin, onSelectFault, predictions = [] }) {
  const canvasRef = useRef(null);
  const [tdoaDeltaMs, setTdoaDeltaMs] = useState(5);
  const [waveSpeed, setWaveSpeed] = useState(1200);
  const [tdoaResult, setTdoaResult] = useState({ estimated_location_m: 78.0, zone: "Zone 2 (50–100 m)" });
  const state = twin?.state;
  const ai = twin?.ai;
  const rootCause = twin?.root_cause;
  const rec = twin?.recommendation;
  const fault = state?.fault || "none";
  const faultRef = useRef(fault);
  faultRef.current = fault;

  async function updateTdoa(dtMs, speed) {
    setTdoaDeltaMs(dtMs);
    setWaveSpeed(speed);
    try {
      const res = await api.twinTdoa(dtMs, speed);
      setTdoaResult(res);
    } catch {
      const dist = Math.max(0, Math.min(150, 0.5 * (150 + speed * (dtMs / 1000))));
      const zone = dist < 50 ? "Zone 1 (0–50 m)" : dist <= 100 ? "Zone 2 (50–100 m)" : "Zone 3 (100–150 m)";
      setTdoaResult({ estimated_location_m: Number(dist.toFixed(1)), zone });
    }
  }

  useEffect(() => {
    let rafId = 0;
    let animT = 0;

    function drawZone() {
      const c = canvasRef.current;
      if (!c || !c.parentElement) {
        rafId = requestAnimationFrame(drawZone);
        return;
      }
      const rect = c.parentElement.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const targetW = Math.max(10, Math.floor(rect.width * dpr));
      const targetH = Math.max(10, Math.floor(rect.height * dpr));
      if (c.width !== targetW || c.height !== targetH) {
        c.width = targetW;
        c.height = targetH;
      }

      const ctx = c.getContext("2d");
      const W = c.width / dpr;
      const H = c.height / dpr;
      const activeFault = faultRef.current;

      animT += 0.016;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "#061224";
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = "rgba(56,189,248,0.06)";
      ctx.lineWidth = 1;
      for (let x = 0; x < W; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      for (let y = 0; y < H; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }

      const py = H * 0.56;
      const zStarts = [W * 0.14, W * 0.4, W * 0.66, W * 0.92];
      const faultZone =
        activeFault === "leak"
          ? 1
          : activeFault === "blockage"
          ? 2
          : activeFault === "pump" || activeFault === "valve" || activeFault === "surge"
          ? 0
          : -1;

      for (let z = 0; z < 3; z++) {
        const isF = faultZone === z;
        ctx.fillStyle = isF ? "rgba(239,68,68,0.16)" : "rgba(34,197,94,0.09)";
        ctx.strokeStyle = isF ? "#ef4444" : "#22c55e";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(zStarts[z] + 4, py - 50, zStarts[z + 1] - zStarts[z] - 8, 100, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isF ? "#fca5a5" : "#4ade80";
        ctx.font = "bold 12px Segoe UI";
        ctx.textAlign = "center";
        ctx.fillText(`Zone ${z + 1} (${z * 50}–${(z + 1) * 50} m)`, (zStarts[z] + zStarts[z + 1]) / 2, py - 28);
        ctx.font = "11px Segoe UI";
        ctx.fillText(isF ? `⚠ FAULT: ${activeFault.toUpperCase()}` : "NOMINAL", (zStarts[z] + zStarts[z + 1]) / 2, py + 38);
      }

      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(W * 0.08, py);
      ctx.lineTo(W * 0.94, py);
      ctx.stroke();

      ctx.strokeStyle = activeFault === "none" ? "#22c55e" : "#ef4444";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(W * 0.08, py);
      ctx.lineTo(W * 0.94, py);
      ctx.stroke();

      const scanX = W * 0.14 + ((animT * 95) % (W * 0.78));
      const sg = ctx.createLinearGradient(scanX - 24, 0, scanX + 24, 0);
      sg.addColorStop(0, "rgba(56,189,248,0)");
      sg.addColorStop(0.5, "rgba(56,189,248,0.45)");
      sg.addColorStop(1, "rgba(56,189,248,0)");
      ctx.fillStyle = sg;
      ctx.fillRect(scanX - 24, py - 58, 48, 116);

      ctx.restore();
      rafId = requestAnimationFrame(drawZone);
    }

    rafId = requestAnimationFrame(drawZone);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const hasF = fault !== "none";
  const probs = ai?.probabilities || [
    { fault: "none", label: "Normal", probability_pct: hasF ? 3 : 96 },
    { fault: "leak", label: "Leakage", probability_pct: fault === "leak" ? 92 : 1 },
    { fault: "blockage", label: "Blockage", probability_pct: fault === "blockage" ? 89 : 1 },
    { fault: "pump", label: "Pump Fail", probability_pct: fault === "pump" ? 91 : 1 },
    { fault: "valve", label: "Valve Jam", probability_pct: fault === "valve" ? 88 : 1 },
    { fault: "surge", label: "Surge", probability_pct: fault === "surge" ? 94 : 1 },
  ];

  return (
    <section className="view-panel active">
      <div className="subview-scroll">
        <div className="subview-hdr">
          <div className="subview-title">
            AI Fault Detection Studio — <span>Isolation Forest · LSTM · Random Forest · RBF-SVM</span>
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            <button className={`btn-ui ${fault === "none" ? "active-btn" : ""}`} onClick={() => onSelectFault("none")}>
              Normal
            </button>
            <button className={`btn-ui ${fault === "leak" ? "active-btn" : ""}`} onClick={() => onSelectFault("leak")}>
              Inject Leakage
            </button>
            <button className={`btn-ui ${fault === "blockage" ? "active-btn" : ""}`} onClick={() => onSelectFault("blockage")}>
              Inject Blockage
            </button>
            <button className={`btn-ui ${fault === "pump" ? "active-btn" : ""}`} onClick={() => onSelectFault("pump")}>
              Inject Pump Fail
            </button>
            <button className={`btn-ui ${fault === "valve" ? "active-btn" : ""}`} onClick={() => onSelectFault("valve")}>
              Inject Valve Jam
            </button>
            <button className={`btn-ui ${fault === "surge" ? "active-btn" : ""}`} onClick={() => onSelectFault("surge")}>
              Inject Surge
            </button>
          </div>
        </div>

        <div className="glass-card" style={{ height: "240px", position: "relative", padding: 0, overflow: "hidden" }}>
          <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block" }} />
          <div
            style={{
              position: "absolute",
              top: "10px",
              left: "12px",
              padding: "4px 10px",
              borderRadius: "6px",
              background: "rgba(5,16,36,0.85)",
              border: "1px solid rgba(56,189,248,0.35)",
              fontSize: "11.5px",
              fontWeight: 700,
            }}
          >
            Zone Localization Scanner — {hasF ? `Fault Localized: ${rootCause?.suspected_location || "Zone 2"}` : "Active"}
          </div>
        </div>

        <div className="grid-3">
          <div className="glass-card">
            <div className="card-hdr">
              <div className="card-title">Model Ensemble Scores</div>
            </div>
            <div className="sys-status-row">
              <span className="sys-lbl">Isolation Forest</span>
              <span className="sys-val tnum c-cyan">{Number(ai?.isolation_forest_score ?? 0.04).toFixed(2)}</span>
            </div>
            <div className="sys-status-row">
              <span className="sys-lbl">LSTM Sequence Residual</span>
              <span className="sys-val tnum c-cyan">{Number(ai?.lstm_residual_score ?? 0.03).toFixed(2)}</span>
            </div>
            <div className="sys-status-row">
              <span className="sys-lbl">RBF-SVM Classifier</span>
              <span className="sys-val tnum c-cyan">{Number(ai?.svm_anomaly_score ?? 0.02).toFixed(2)}</span>
            </div>
            <div className="sys-status-row">
              <span className="sys-lbl">TDOA Acoustic Loc.</span>
              <span className="sys-val tnum">{rootCause?.suspected_location || "–"}</span>
            </div>
          </div>

          <div className="glass-card">
            <div className="card-hdr">
              <div className="card-title">Multi-Class Probability</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "4px" }}>
              {probs.map((p) => (
                <div key={p.fault} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "11px" }}>
                  <span style={{ width: "70px", color: "#94a3b8" }}>{p.label}</span>
                  <div style={{ flex: 1, height: "7px", background: "#071326", borderRadius: "4px", overflow: "hidden" }}>
                    <div
                      style={{
                        width: `${p.probability_pct}%`,
                        height: "100%",
                        background: PROBS_COLOR[p.fault] || "#38bdf8",
                      }}
                    />
                  </div>
                  <span className="tnum" style={{ width: "38px", textAlign: "right" }}>
                    {p.probability_pct}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card">
            <div className="card-hdr">
              <div className="card-title">Recommended Operator Action</div>
            </div>
            <div style={{ fontSize: "11.5px", lineHeight: 1.55, color: "#cbd5e1", padding: "6px 0" }}>
              {rec?.primary_recommendation ||
                "All pipeline zones nominal. Acoustic pressure-wave monitors aligned. Maintain 1450 RPM discharge profile."}
            </div>
            {rootCause?.cascade && (
              <div style={{ marginTop: "8px", display: "flex", flexDirection: "column", gap: "4px" }}>
                {rootCause.cascade.slice(0, 3).map((c) => (
                  <div key={c.stage} style={{ fontSize: "10.5px", color: "#94a3b8" }}>
                    <b style={{ color: "#38bdf8" }}>{c.stage}:</b> {c.impact}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="glass-card">
          <div className="card-hdr">
            <div className="card-title">Acoustic Wave TDOA Leak Localization Triangulation (150 m Pipeline)</div>
            <span className="kpi-sub-pill teal tnum">
              Pinpointed: {tdoaResult.estimated_location_m} m · {tdoaResult.zone}
            </span>
          </div>
          <div className="grid-2" style={{ alignItems: "center" }}>
            <div>
              <div className="setpoint-item">
                <div className="setpoint-label">
                  <span>Hydrophone Arrival Delta (Δt ms)</span>
                  <b className="tnum">{tdoaDeltaMs} ms</b>
                </div>
                <input
                  type="range"
                  min="-125"
                  max="125"
                  step="1"
                  value={tdoaDeltaMs}
                  style={{ width: "100%" }}
                  onChange={(e) => updateTdoa(Number(e.target.value), waveSpeed)}
                />
              </div>
              <div className="setpoint-item" style={{ marginBottom: 0 }}>
                <div className="setpoint-label">
                  <span>Acoustic Wave Speed in Crude (m/s)</span>
                  <b className="tnum">{waveSpeed} m/s</b>
                </div>
                <input
                  type="range"
                  min="900"
                  max="1500"
                  step="25"
                  value={waveSpeed}
                  style={{ width: "100%" }}
                  onChange={(e) => updateTdoa(tdoaDeltaMs, Number(e.target.value))}
                />
              </div>
            </div>
            <div style={{ padding: "12px 14px", background: "rgba(7,18,38,0.8)", borderRadius: "8px", border: "1px solid rgba(56,189,248,0.2)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10.5px", color: "#94a3b8", marginBottom: "8px" }}>
                <span>Hydrophone A (0 m)</span>
                <span>x = ½(L + c·Δt)</span>
                <span>Hydrophone B (150 m)</span>
              </div>
              <div style={{ position: "relative", height: "14px", background: "#1e293b", borderRadius: "99px" }}>
                <div
                  style={{
                    position: "absolute",
                    left: `${(tdoaResult.estimated_location_m / 150) * 100}%`,
                    top: "-4px",
                    width: "22px",
                    height: "22px",
                    borderRadius: "50%",
                    background: "#ef4444",
                    border: "2px solid #fff",
                    boxShadow: "0 0 12px #ef4444",
                    transform: "translateX(-50%)",
                  }}
                />
              </div>
              <div style={{ textAlign: "center", marginTop: "10px", fontSize: "11.5px", fontWeight: 700, color: "#fca5a5" }}>
                Triangulated Leak Coordinate: {tdoaResult.estimated_location_m} m ({tdoaResult.zone})
              </div>
            </div>
          </div>
        </div>

        {predictions.length > 0 && (
          <div className="glass-card">
            <div className="card-hdr">
              <div className="card-title">Fleet Pipeline ML Risk Summary</div>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Pipeline ID</th>
                  <th>Model Ensemble</th>
                  <th>Risk Score</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {predictions.map((p) => (
                  <tr key={p.id}>
                    <td className="tnum">Line #{p.pipeline_id}</td>
                    <td>{p.model_type}</td>
                    <td className="tnum c-cyan">{p.risk_score}%</td>
                    <td>{p.prediction}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
