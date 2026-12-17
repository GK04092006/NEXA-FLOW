export function SystemStatusCard({ state }) {
  const fault = state?.fault || "none";
  const rpm = Number(state?.pump_rpm ?? 1450);
  const valve = Math.round(state?.valve_position_pct ?? 85);

  const pipeText = fault === "leak" || fault === "blockage" || fault === "surge" ? fault.toUpperCase() : "Normal";
  const pipeClass = fault === "leak" || fault === "blockage" || fault === "surge" ? "c-red" : "c-green";

  return (
    <div className="glass-card" style={{ padding: "10px 12px" }}>
      <div className="card-hdr" style={{ marginBottom: "4px" }}>
        <div className="card-title">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth="2.5">
            <circle cx="12" cy="12" r="9" />
            <path d="m9 12 2 2 4-4" />
          </svg>
          System Status
        </div>
      </div>
      <div>
        <div className="sys-status-row">
          <span className="sys-lbl">Cargo Pump</span>
          <span className={`sys-val ${fault === "pump" ? "c-red" : "c-green"}`}>
            {fault === "pump" ? "FAULT" : rpm > 50 ? "ON" : "IDLE"}
          </span>
        </div>
        <div className="sys-status-row">
          <span className="sys-lbl">Main Valve</span>
          <span className={`sys-val tnum ${fault === "valve" ? "c-red" : "c-cyan"}`}>
            {fault === "valve" ? "JAMMED" : `${valve} % Open`}
          </span>
        </div>
        <div className="sys-status-row">
          <span className="sys-lbl">Pipeline</span>
          <span className={`sys-val ${pipeClass}`}>{pipeText}</span>
        </div>
        <div className="sys-status-row">
          <span className="sys-lbl">Shore Tank TK-101</span>
          <span className="sys-val c-green">Filling</span>
        </div>
      </div>
    </div>
  );
}

export function AiFaultBannerCard({ state, ai }) {
  const fault = state?.fault || "none";
  const hasFault = fault !== "none";
  const conf = Number(state?.ai_confidence_pct ?? ai?.confidence_pct ?? 99.3).toFixed(1);

  const fTitle = {
    none: "No Fault Detected",
    leak: "Leakage Detected",
    blockage: "Blockage Detected",
    pump: "Pump Fault Detected",
    valve: "Valve Jam Detected",
    surge: "Surge Detected",
  }[fault] || "Fault Detected";

  const fLabel = {
    none: "Normal",
    leak: "Pipeline Leakage",
    blockage: "Flow Blockage",
    pump: "Pump Cavitation",
    valve: "Valve Jam",
    surge: "Pressure Surge",
  }[fault] || fault;

  const fLoc = {
    none: "–",
    leak: "Zone 2 (78 m)",
    blockage: "Zone 3 (118 m)",
    pump: "Cargo Pump #1",
    valve: "Main Valve MV-01",
    surge: "Manifold-Inlet",
  }[fault] || "–";

  return (
    <div className="glass-card" style={{ padding: "10px 12px" }}>
      <div className="card-hdr" style={{ marginBottom: "4px" }}>
        <div className="card-title">
          <span className="ai-pill-tag" style={{ marginLeft: 0, fontSize: "10px", padding: "2px 6px" }}>
            AI
          </span>
          AI Fault Detection
        </div>
      </div>
      <div className={`ai-status-banner ${hasFault ? "fault" : ""}`}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill={hasFault ? "#ef4444" : "#22c55e"}>
          <circle cx="12" cy="12" r="10" />
          <path d="m8.5 12.5 2.5 2.5 4.5-5" stroke="#062112" strokeWidth="2.4" fill="none" />
        </svg>
        <span>{fTitle}</span>
      </div>
      <div className="ai-kv-row">
        <span>Confidence:</span>
        <span className={`tnum ${hasFault ? "c-amber" : "c-green"}`}>{conf} %</span>
      </div>
      <div className="ai-kv-row">
        <span>Detected Fault:</span>
        <span className={hasFault ? "c-red" : "c-cyan"}>{fLabel}</span>
      </div>
      <div className="ai-kv-row">
        <span>Suspected Location:</span>
        <span className="tnum">{fLoc}</span>
      </div>
    </div>
  );
}

export function RecentEventsCard({ events = [], onViewAll }) {
  return (
    <div className="glass-card" style={{ padding: "10px 12px", flex: 1, minHeight: "110px" }}>
      <div className="card-hdr" style={{ marginBottom: "6px" }}>
        <div className="card-title">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="2">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <line x1="7" y1="9" x2="17" y2="9" />
            <line x1="7" y1="13" x2="14" y2="13" />
          </svg>
          Recent Events
        </div>
        <button
          onClick={onViewAll}
          style={{ background: "none", border: "none", color: "#38bdf8", fontSize: "11px", fontWeight: 600, cursor: "pointer" }}
        >
          View All
        </button>
      </div>
      <div className="events-list">
        {events.slice(0, 6).map((e, i) => (
          <div className="ev-item" key={`${e.time}-${i}`}>
            <span className="ev-dot" style={{ background: e.color || "#38bdf8" }} />
            <span className="ev-time">{e.time}</span>
            <span className="ev-txt">{e.msg}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

import { useMemo, useState } from "react";

export function OperationalAlertsPanel({ alerts = [], onAcknowledge, onAcknowledgeAll }) {
  const [filter, setFilter] = useState("Open");
  const openCount = alerts.filter((a) => a.status !== "Acknowledged").length;
  const acknowledgedCount = alerts.filter((a) => a.status === "Acknowledged").length;
  const visibleAlerts = useMemo(() => {
    if (filter === "All") return alerts;
    if (filter === "Acknowledged") return alerts.filter((a) => a.status === "Acknowledged");
    return alerts.filter((a) => a.status !== "Acknowledged");
  }, [alerts, filter]);

  return (
    <div className="glass-card">
      <div className="card-hdr">
        <div className="card-title">Operations Alerts Log</div>
        <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
          {openCount > 0 && (
            <button className="btn-ui" onClick={() => onAcknowledgeAll?.()}>
              Acknowledge All ({openCount})
            </button>
          )}
          {["Open", "Acknowledged", "All"].map((option) => (
            <button
              key={option}
              className="btn-ui"
              onClick={() => setFilter(option)}
              style={filter === option ? { borderColor: "#38bdf8", color: "#38bdf8" } : undefined}
            >
              {option}{option === "Open" ? ` (${openCount})` : option === "Acknowledged" ? ` (${acknowledgedCount})` : ""}
            </button>
          ))}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {visibleAlerts.map((a) => (
          <div
            key={a.id}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              padding: "9px 11px",
              borderRadius: "8px",
              background: "rgba(7,18,38,0.75)",
              border: "1px solid rgba(56,189,248,0.16)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <span className={`kpi-sub-pill ${a.severity === "Warning" ? "amber" : "teal"}`}>{a.severity}</span>
              <div>
                <div style={{ fontWeight: 700, fontSize: "12px" }}>{a.title}</div>
                <div style={{ fontSize: "11px", color: "#94a3b8" }}>{a.message}</div>
              </div>
            </div>
            {a.status === "Acknowledged" ? (
              <div style={{ textAlign: "right" }}>
                <span className="kpi-sub-pill">Acknowledged</span>
                <div style={{ fontSize: "9px", color: "#94a3b8", marginTop: "4px" }}>
                  {[a.acknowledged_by, a.acknowledged_at].filter(Boolean).join(" · ")}
                </div>
              </div>
            ) : (
              <button className="btn-ui primary" onClick={() => onAcknowledge(a.id)}>
                Acknowledge
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
