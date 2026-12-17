export function MachineryHealthCards({ hydraulics, state }) {
  const re = hydraulics?.reynolds ?? 148420;
  const hl = hydraulics?.head_loss_m ?? 3.06;
  const cv = Math.round(state?.valve_flow_coefficient ?? 361);
  const pwr = Math.round(state?.pump_power_kw ?? 562);

  return (
    <div className="grid-4">
      <div className="glass-card">
        <div className="kp-lbl">Reynolds Number (Re)</div>
        <div className="kp-val tnum" style={{ fontSize: "20px", color: "#38bdf8" }}>
          {Math.round(re).toLocaleString()}
        </div>
        <div style={{ fontSize: "10px", color: "#4ade80" }}>Turbulent Regime</div>
      </div>
      <div className="glass-card">
        <div className="kp-lbl">Darcy Head Loss</div>
        <div className="kp-val tnum" style={{ fontSize: "20px", color: "#fbbf24" }}>
          {Number(hl).toFixed(2)} m
        </div>
        <div style={{ fontSize: "10px", color: "#94a3b8" }}>f = 0.0172 (Moody)</div>
      </div>
      <div className="glass-card">
        <div className="kp-lbl">Valve Cv Coefficient</div>
        <div className="kp-val tnum" style={{ fontSize: "20px", color: "#a78bfa" }}>
          {cv}
        </div>
        <div style={{ fontSize: "10px", color: "#94a3b8" }}>Equal-percentage trim</div>
      </div>
      <div className="glass-card">
        <div className="kp-lbl">Motor Shaft Power</div>
        <div className="kp-val tnum" style={{ fontSize: "20px", color: "#4ade80" }}>
          {pwr} kW
        </div>
        <div style={{ fontSize: "10px", color: "#94a3b8" }}>6.6 kV Marine Drive</div>
      </div>
    </div>
  );
}

export function SensorMatrixTable({ state }) {
  const flow = Number(state?.pipeline_flow_rate_m3h ?? 1800);
  const pumpP = Number(state?.pump_discharge_pressure_bar ?? 9.4);
  const inletP = Number(state?.pipeline_inlet_pressure_bar ?? 6.7);
  const outletP = Number(state?.pipeline_outlet_pressure_bar ?? 6.4);
  const tank = Number(state?.tank_level_pct ?? 45);
  const temp = Number(state?.pipeline_fluid_temp_c ?? 25);
  const fault = state?.fault || "none";

  const rows = [
    ["FT-101", "Jetty Manifold", `${(flow + 14).toFixed(1)} m³/h`, `${flow.toFixed(1)} m³/h`, "0.42%", "OK"],
    ["PT-102", "Pump Discharge", `${(pumpP + 0.04).toFixed(2)} bar`, `${pumpP.toFixed(2)} bar`, "0.18%", fault === "pump" ? "LOW" : "OK"],
    ["PT-103", "Pipeline Inlet", `${(inletP - 0.03).toFixed(2)} bar`, `${inletP.toFixed(2)} bar`, "0.21%", fault === "surge" ? "HIGH" : "OK"],
    ["PT-104", "Tank Inlet", `${(outletP + 0.02).toFixed(2)} bar`, `${outletP.toFixed(2)} bar`, "0.19%", fault === "leak" ? "DROP" : "OK"],
    ["LT-201", "Shore Tank TK-101", `${(tank + 0.05).toFixed(2)} %`, `${tank.toFixed(2)} %`, "0.05%", "OK"],
    ["TT-301", "Crude Line Temp", `${(temp + 0.1).toFixed(1)} °C`, `${temp.toFixed(1)} °C`, "0.09%", "OK"],
  ];

  return (
    <div className="glass-card">
      <div className="card-hdr">
        <div className="card-title">Virtual Sensor Fusion Telemetry Matrix</div>
      </div>
      <table className="data-table">
        <thead>
          <tr>
            <th>Sensor ID</th>
            <th>Location</th>
            <th>Raw Reading</th>
            <th>Kalman Estimate</th>
            <th>Innovation σ</th>
            <th>Health</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]}>
              <td className="tnum c-cyan">{r[0]}</td>
              <td>{r[1]}</td>
              <td className="tnum">{r[2]}</td>
              <td className="tnum" style={{ fontWeight: 700 }}>{r[3]}</td>
              <td className="tnum">{r[4]}</td>
              <td>
                <span className={`kpi-sub-pill ${r[5] === "OK" ? "" : "red"}`}>{r[5]}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
