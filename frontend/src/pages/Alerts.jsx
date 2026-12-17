import { useState } from "react";
import { OperationalAlertsPanel } from "../components/AlertPanel";
import { FeaStressPanel, IsoRiskMatrix } from "../components/RiskScore";
import { api } from "../services/api";

export default function Alerts({ twin, alerts = [], onAcknowledge, onAcknowledgeAll, onRefreshMetadata, onToast }) {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [severity, setSeverity] = useState("Warning");
  const state = twin?.state;
  const risk = twin?.risk;
  const fea = twin?.fea;
  const fault = state?.fault || "none";
  const sf = fea?.safety_factor ?? 36.7;

  async function handleLogAlert(e) {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    try {
      await api.createAlert({ pipeline_id: 1, severity, title: title.trim(), message: message.trim() });
      setTitle("");
      setMessage("");
      await onRefreshMetadata?.();
      onToast?.("Operational alert logged to database");
    } catch {
      onToast?.("Could not log alert");
    }
  }

  return (
    <section className="view-panel active">
      <div className="subview-scroll">
        <div className="subview-hdr">
          <div className="subview-title">
            Risk Assessment &amp; Structural FEA — <span>ISO 17776 · ASME B31.4</span>
          </div>
          <span className={`kpi-sub-pill ${sf < 2 ? "red" : ""}`}>
            {fea?.asme_b31_4_compliant !== false ? "ASME B31.4 COMPLIANT (SF > 2.0)" : "ASME B31.4 VIOLATION"}
          </span>
        </div>

        <div className="grid-4">
          <div className="glass-card">
            <div className="kp-lbl">Plant Risk Index</div>
            <div className="kp-val tnum" style={{ fontSize: "20px", color: (risk?.risk_pct ?? 4.2) > 50 ? "#f87171" : "#4ade80" }}>
              {Number(risk?.risk_pct ?? 4.2).toFixed(1)}%
            </div>
            <div style={{ fontSize: "10px", color: "#94a3b8" }}>{risk?.risk_level || "LOW"}</div>
          </div>
          <div className="glass-card">
            <div className="kp-lbl">ALARP Status</div>
            <div className="kp-val" style={{ fontSize: "14px", color: "#38bdf8", marginTop: "4px" }}>
              {risk?.alarp_status || "Broadly Acceptable"}
            </div>
            <div style={{ fontSize: "10px", color: "#94a3b8" }}>ISO 17776</div>
          </div>
          <div className="glass-card">
            <div className="kp-lbl">Financial Exposure</div>
            <div className="kp-val tnum" style={{ fontSize: "20px", color: "#fbbf24" }}>
              ${Number(risk?.financial_exposure_usd ?? 2500).toLocaleString()}
            </div>
            <div style={{ fontSize: "10px", color: "#94a3b8" }}>Estimated USD</div>
          </div>
          <div className="glass-card">
            <div className="kp-lbl">Plant Health Score</div>
            <div className="kp-val tnum" style={{ fontSize: "20px", color: "#4ade80" }}>
              {Number(risk?.health_score ?? 95.8).toFixed(1)}%
            </div>
            <div style={{ fontSize: "10px", color: "#94a3b8" }}>Structural + Hydraulic</div>
          </div>
        </div>

        <div className="grid-2">
          <IsoRiskMatrix likelihood={risk?.likelihood ?? 1} consequence={risk?.consequence ?? 2} />
          <FeaStressPanel fea={fea} fault={fault} />
        </div>

        <div className="glass-card">
          <div className="card-hdr">
            <div className="card-title">Log Custom Operator Inspection Alert</div>
          </div>
          <form onSubmit={handleLogAlert} style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
            <select
              className="fault-quick-select"
              style={{ width: "120px", marginTop: 0 }}
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
            >
              <option value="Info">Info</option>
              <option value="Warning">Warning</option>
              <option value="Critical">Critical</option>
            </select>
            <input
              type="text"
              placeholder="Alert title (e.g., Flange Check)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              style={{
                flex: "1 1 180px",
                padding: "6px 10px",
                borderRadius: "6px",
                background: "rgba(7,18,38,0.9)",
                border: "1px solid rgba(56,189,248,0.3)",
                color: "#fff",
              }}
            />
            <input
              type="text"
              placeholder="Observation / operator message..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              style={{
                flex: "2 1 260px",
                padding: "6px 10px",
                borderRadius: "6px",
                background: "rgba(7,18,38,0.9)",
                border: "1px solid rgba(56,189,248,0.3)",
                color: "#fff",
              }}
            />
            <button type="submit" className="btn-ui primary">
              + Log Alert
            </button>
          </form>
        </div>

        <OperationalAlertsPanel
          alerts={alerts}
          onAcknowledge={onAcknowledge}
          onAcknowledgeAll={onAcknowledgeAll}
        />
      </div>
    </section>
  );
}
