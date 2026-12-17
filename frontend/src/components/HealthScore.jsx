function Sparkline({ data = [], color = "#38bdf8" }) {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = Math.max(1e-3, max - min);
  const w = 58;
  const h = 22;
  const pts = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * w;
      const y = h - 2 - ((v - min) / span) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg className="kpi-spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      <polyline fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" points={pts} />
    </svg>
  );
}

export function TopKpiRow({ state, history = [], targetTankName = "" }) {
  const flowR = Math.round(state?.pipeline_flow_rate_m3h ?? 1800);
  const flowDelta = flowR - 1200;
  const inletP = Number(state?.pipeline_inlet_pressure_bar ?? 6.7);
  const maopMargin = Math.max(0, 20.0 - inletP).toFixed(1);
  const rpmR = Math.round(state?.pump_rpm ?? 1450);
  const eff = Number(state?.pump_efficiency ?? 58.5).toFixed(1);
  const hasTarget = Boolean(targetTankName);
  const tankPct = hasTarget && state?.tank_level_pct != null ? Number(state.tank_level_pct).toFixed(2) : null;
  const storedM3 = hasTarget && state?.tank_current_volume_m3 != null ? Math.round(state.tank_current_volume_m3) : null;
  const activeTankCode = hasTarget ? String(targetTankName).split(" ")[0] : "Unselected";
  const pipeFlowing =
    state?.pipe_open !== false &&
    state?.zone_1_open !== false &&
    state?.zone_2_open !== false &&
    state?.zone_3_open !== false &&
    flowR > 20;
  const hasFault = (state?.fault || "none") !== "none";

  const recent = history.slice(-18);
  const flowSpark = recent.map((h) => h.flow);
  const pressSpark = recent.map((h) => h.inlet);
  const tankSpark = recent.map((h) => h.tank);

  return (
    <div className="kpi-cards-row">
      <div className="kpi-top-card">
        <div className="kpi-top-hdr">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="#38bdf8">
            <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
          </svg>
          Discharge Flow Rate
        </div>
        <div className="kpi-val-row">
          <div className="kpi-top-val tnum">
            {flowR}
            <span className="u">m³/h</span>
          </div>
          <Sparkline data={flowSpark} color="#38bdf8" />
        </div>
        <div className={`kpi-sub-pill tnum ${flowR < 900 ? "red" : ""}`}>
          {flowDelta >= 0 ? `↑ +${flowDelta}` : `↓ ${flowDelta}`} vs rated
        </div>
      </div>

      <div className="kpi-top-card">
        <div className="kpi-top-hdr">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="2.2">
            <path d="M12 14l4-4" />
            <path d="M3.34 19a10 10 0 1 1 17.32 0" />
          </svg>
          Pipeline Pressure
        </div>
        <div className="kpi-val-row">
          <div className="kpi-top-val tnum">
            {inletP.toFixed(1)}
            <span className="u">bar</span>
          </div>
          <Sparkline data={pressSpark} color={inletP > 11 ? "#f87171" : "#fbbf24"} />
        </div>
        <div className={`kpi-sub-pill tnum ${inletP > 12 ? "red" : ""}`}>
          ↑ +{maopMargin} bar to MAOP
        </div>
      </div>

      <div className="kpi-top-card">
        <div className="kpi-top-hdr">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="2.1">
            <circle cx="12" cy="12" r="7" />
            <path d="M12 5v14M5 12h14" />
          </svg>
          Pump Speed &amp; Efficiency
        </div>
        <div className="kpi-val-row">
          <div className="kpi-top-val tnum">
            {rpmR}
            <span className="u">RPM</span>
          </div>
          <span className="tnum" style={{ fontSize: "11px", color: "#38bdf8", fontWeight: 700 }}>
            {Math.round(state?.pump_power_kw ?? 562)} kW
          </span>
        </div>
        <div className="kpi-sub-pill teal tnum">η {eff}%</div>
      </div>

      <div className="kpi-top-card">
        <div className="kpi-top-hdr">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth="2.1">
            <ellipse cx="12" cy="6" rx="7" ry="3" />
            <path d="M5 6v12c0 1.66 3.13 3 7 3s7-1.34 7-3V6" />
          </svg>
          Shore Tank {activeTankCode}
        </div>
        <div className="kpi-val-row">
          <div className="kpi-top-val tnum">
            {tankPct != null ? (
              <>
                {tankPct}
                <span className="u">%</span>
              </>
            ) : (
              "--"
            )}
          </div>
          <Sparkline data={tankSpark} color="#4ade80" />
        </div>
        <div className={`kpi-sub-pill tnum ${hasTarget && pipeFlowing ? "" : "amber"}`}>
          {!hasTarget
            ? "Enter manual tank & Route Flow"
            : pipeFlowing
              ? `↑ ${storedM3.toLocaleString()} m³ · FILLING`
              : `⏸ ${storedM3.toLocaleString()} m³ · HOLD`}
        </div>
      </div>

      <div className="kpi-top-card">
        <div className="kpi-top-hdr">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="#fbbf24">
            <path d="M12 2 1 21h22L12 2zm1 15h-2v-2h2v2zm0-4h-2V9h2v4z" />
          </svg>
          Active Faults
        </div>
        <div className="kpi-val-row">
          <div className="kpi-top-val tnum">
            {hasFault ? 1 : 0} <span className="u">Events</span>
          </div>
          <span className="tnum" style={{ fontSize: "10.5px", color: hasFault ? "#fca5a5" : "#4ade80", fontWeight: 700 }}>
            {Number(state?.risk_pct ?? 4.2).toFixed(1)}% Risk
          </span>
        </div>
        <div className={`kpi-sub-pill ${hasFault ? "red" : ""}`}>
          {hasFault ? "⚠ Alert Active" : "● Nominal"}
        </div>
      </div>
    </div>
  );
}

export function KeyParametersCard({ state }) {
  const tank = Number(state?.tank_level_pct ?? 45);
  const temp = Number(state?.pipeline_fluid_temp_c ?? 25);
  const inlet = Number(state?.pipeline_inlet_pressure_bar ?? 6.7);
  const outlet = Number(state?.pipeline_outlet_pressure_bar ?? 6.4);

  return (
    <div className="glass-card">
      <div className="card-hdr">
        <div className="card-title">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="2">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          Key Parameters
        </div>
        <span className="tnum" style={{ fontSize: "10.5px", color: "#94a3b8" }}>
          Von Mises: {Number(state?.fea_von_mises_mpa ?? 12.2).toFixed(1)} MPa
        </span>
      </div>
      <div className="kp-grid">
        <div className="kp-box">
          <div className="kp-top">
            <div className="kp-icon" style={{ background: "rgba(34,197,94,0.14)", border: "1px solid rgba(34,197,94,0.35)" }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth="2">
                <ellipse cx="12" cy="6" rx="7" ry="3" />
                <path d="M5 6v12c0 1.66 3.13 3 7 3s7-1.34 7-3V6" />
              </svg>
            </div>
            <div>
              <div className="kp-lbl">Tank Level</div>
              <div className="kp-val tnum">{tank.toFixed(1)} %</div>
            </div>
          </div>
          <div className="kp-bar-track">
            <div className="kp-bar-fill" style={{ width: `${Math.min(100, tank)}%`, background: "linear-gradient(90deg,#16a34a,#4ade80)" }} />
          </div>
        </div>

        <div className="kp-box">
          <div className="kp-top">
            <div className="kp-icon" style={{ background: "rgba(239,68,68,0.14)", border: "1px solid rgba(239,68,68,0.35)" }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#f87171" strokeWidth="2">
                <path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z" />
              </svg>
            </div>
            <div>
              <div className="kp-lbl">Oil Temperature</div>
              <div className="kp-val tnum">{temp.toFixed(1)} °C</div>
            </div>
          </div>
          <div className="kp-bar-track">
            <div className="kp-bar-fill" style={{ width: `${Math.min(100, (temp / 60) * 100)}%`, background: "linear-gradient(90deg,#0ea5e9,#f87171)" }} />
          </div>
        </div>

        <div className="kp-box">
          <div className="kp-top">
            <div className="kp-icon" style={{ background: "rgba(56,189,248,0.14)", border: "1px solid rgba(56,189,248,0.35)" }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="2">
                <path d="M12 14l4-4" />
                <path d="M3.34 19a10 10 0 1 1 17.32 0" />
              </svg>
            </div>
            <div>
              <div className="kp-lbl">Inlet Pressure</div>
              <div className="kp-val tnum">{inlet.toFixed(1)} bar</div>
            </div>
          </div>
          <div className="kp-bar-track">
            <div
              className="kp-bar-fill"
              style={{
                width: `${Math.min(100, (inlet / 14) * 100)}%`,
                background: inlet > 11 ? "linear-gradient(90deg,#f59e0b,#ef4444)" : "linear-gradient(90deg,#0284c7,#38bdf8)",
              }}
            />
          </div>
        </div>

        <div className="kp-box">
          <div className="kp-top">
            <div className="kp-icon" style={{ background: "rgba(56,189,248,0.14)", border: "1px solid rgba(56,189,248,0.35)" }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="2">
                <path d="M12 14l4-4" />
                <path d="M3.34 19a10 10 0 1 1 17.32 0" />
              </svg>
            </div>
            <div>
              <div className="kp-lbl">Outlet Pressure</div>
              <div className="kp-val tnum">{outlet.toFixed(1)} bar</div>
            </div>
          </div>
          <div className="kp-bar-track">
            <div className="kp-bar-fill" style={{ width: `${Math.min(100, (outlet / 14) * 100)}%`, background: "linear-gradient(90deg,#0284c7,#38bdf8)" }} />
          </div>
        </div>
      </div>
    </div>
  );
}
