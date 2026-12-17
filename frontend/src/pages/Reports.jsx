import TankDensityAdvisor from "../components/TankDensityAdvisor";
import { TankInventoryPanel } from "../components/TankCard";

export default function Reports({ twin, tanks = [], onToast }) {
  const s = twin?.state;
  const fea = twin?.fea;
  const risk = twin?.risk;
  const logRows = twin?.log_rows || [];

  function exportCSV() {
    const hdr = "UTC_Time,Step,Pump_RPM,Valve_Pct,Flow_m3h,Inlet_bar,Outlet_bar,Tank_Pct,Fault\n";
    const rows = logRows
      .map((r) => `${r.time},${r.step},${r.rpm},${r.valve},${r.flow},${r.inlet},${r.outlet},${r.tank},${r.fault}`)
      .join("\n");
    const blob = new Blob([hdr + rows], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "nexaflow_telemetry.csv";
    a.click();
    onToast?.("Exported NEXAFLOW telemetry CSV");
  }

  function exportJSON() {
    const blob = new Blob(
      [JSON.stringify({ project: "NEXAFLOW", vessel: "NEXAFLOW", logs: logRows }, null, 2)],
      { type: "application/json" }
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "nexaflow_report.json";
    a.click();
    onToast?.("Exported NEXAFLOW telemetry JSON");
  }

  function exportShiftReport() {
    const md = [
      `# NEXAFLOW Shift Handover Audit Report — ${s?.ship_name || "NEXAFLOW"}`,
      `- **UTC Timestamp:** ${s?.timestamp || "UTC"} (Step #${s?.simulation_step ?? 0})`,
      `- **Crude Grade:** ${s?.crude_grade || "medium_crude"} (${Math.round(s?.crude_density_kgm3 ?? 860)} kg/m³)`,
      `- **Discharge Rate:** ${Math.round(s?.pipeline_flow_rate_m3h ?? 1800)} m³/h (${Number(s?.mass_flow_th ?? 1548).toFixed(1)} t/h)`,
      `- **Remaining Vessel Cargo:** ${Math.round(s?.ship_cargo_m3 ?? 39987).toLocaleString()} m³`,
      `- **Shore Tank TK-101:** ${Number(s?.tank_level_pct ?? 45).toFixed(2)}% (${Math.round(s?.tank_current_volume_m3 ?? 27000).toLocaleString()} m³)`,
      `- **Structural Integrity (API 5L X65):** Von Mises ${Number(fea?.von_mises_mpa ?? 12.2).toFixed(1)} MPa · Safety Factor ${Number(fea?.safety_factor ?? 36.7).toFixed(1)}×`,
      `- **ISO 17776 Risk:** ${Number(risk?.risk_pct ?? 4.2).toFixed(1)}% (${risk?.risk_level || "LOW"} — ${risk?.alarp_status || "Broadly Acceptable"})`,
      `- **Smart PIG Runs Completed:** ${s?.pig_run_count ?? 0}`,
      `- **Active Fault:** ${s?.fault || "none"}`,
    ].join("\n");
    const blob = new Blob([md], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "shift_handover_report.md";
    a.click();
    onToast?.("Exported Shift Handover Report (.md)");
  }

  return (
    <section className="view-panel active">
      <div className="subview-scroll" style={{ display: "flex", flexDirection: "column", gap: "12px", overflowY: "auto" }}>
        <div className="subview-hdr">
          <div className="subview-title">
            Operations Reports &amp; Telemetry Logs — <span>Audit Trail</span>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button className="btn-ui primary" onClick={exportShiftReport}>
              📋 Shift Handover (.md)
            </button>
            <button className="btn-ui" onClick={exportCSV}>
              ⬇ Export CSV
            </button>
            <button className="btn-ui" onClick={exportJSON}>
              ⬇ Export JSON
            </button>
          </div>
        </div>

        <div className="grid-4">
          <div className="glass-card">
            <div className="kp-lbl">Mass Flow Rate</div>
            <div className="kp-val tnum c-cyan" style={{ fontSize: "19px" }}>
              {Number(s?.mass_flow_th ?? 1548).toFixed(1)} t/h
            </div>
            <div style={{ fontSize: "10px", color: "#94a3b8" }}>{Math.round(s?.crude_density_kgm3 ?? 860)} kg/m³</div>
          </div>
          <div className="glass-card">
            <div className="kp-lbl">Smart PIG Runs</div>
            <div className="kp-val tnum c-green" style={{ fontSize: "19px" }}>
              {s?.pig_run_count ?? 0} Completed
            </div>
            <div style={{ fontSize: "10px", color: "#94a3b8" }}>
              {s?.pig_active ? `Running: ${Math.round(s.pig_position_m ?? 0)} / 150 m` : "Launcher Ready"}
            </div>
          </div>
          <div className="glass-card">
            <div className="kp-lbl">Safety Factor</div>
            <div className="kp-val tnum c-green" style={{ fontSize: "19px" }}>
              {Number(fea?.safety_factor ?? 36.7).toFixed(1)}×
            </div>
            <div style={{ fontSize: "10px", color: "#94a3b8" }}>ASME B31.4 Compliant</div>
          </div>
          <div className="glass-card">
            <div className="kp-lbl">Remaining Cargo</div>
            <div className="kp-val tnum" style={{ fontSize: "19px", color: "#fbbf24" }}>
              {Math.round(s?.ship_cargo_m3 ?? 39987).toLocaleString()} m³
            </div>
            <div style={{ fontSize: "10px", color: "#94a3b8" }}>Draught {Number(s?.ship_draft_m ?? 12.6).toFixed(1)} m</div>
          </div>
        </div>

        <div style={{ flexShrink: 0 }}>
          <TankDensityAdvisor state={twin?.state} onToast={onToast} />
        </div>
        <div style={{ flexShrink: 0 }}>
          <TankInventoryPanel tanks={tanks} liveState={twin?.state} />
        </div>

        <div className="glass-card">
          <div className="card-hdr">
            <div className="card-title">Telemetry Snapshot Log (Latest 25 Steps)</div>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>UTC Time</th>
                <th>Step</th>
                <th>Pump RPM</th>
                <th>Valve %</th>
                <th>Flow (m³/h)</th>
                <th>Inlet (bar)</th>
                <th>Outlet (bar)</th>
                <th>Tank (%)</th>
                <th>Fault</th>
              </tr>
            </thead>
            <tbody>
              {logRows.slice(0, 25).map((r, idx) => (
                <tr key={`${r.step}-${idx}`}>
                  <td className="tnum">{r.time}</td>
                  <td className="tnum">#{r.step}</td>
                  <td className="tnum">{r.rpm}</td>
                  <td className="tnum">{r.valve}%</td>
                  <td className="tnum c-cyan">{r.flow}</td>
                  <td className="tnum">{r.inlet}</td>
                  <td className="tnum">{r.outlet}</td>
                  <td className="tnum c-green">{r.tank}%</td>
                  <td>
                    <span className={`kpi-sub-pill ${r.fault === "Nominal" ? "" : "red"}`}>{r.fault}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
