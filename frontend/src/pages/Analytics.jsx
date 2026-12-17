import { SimpleLineChart } from "../components/Charts";
import { MachineryHealthCards, SensorMatrixTable } from "../components/SensorCard";

export default function Analytics({ twin }) {
  const state = twin?.state;
  const hydraulics = twin?.hydraulics;
  const history = twin?.history || [];
  const tankPred = twin?.tank_prediction;
  const horizon = tankPred?.horizon || [];
  const spatial = twin?.spatial_profile || [];

  const rawFlows = history.map((h) => h.raw_flow ?? h.flow + 18);
  const kfFlows = history.map((h) => h.kalman_flow ?? h.flow);
  const inletSeries = history.map((h) => h.inlet);
  const outletSeries = history.map((h) => h.outlet);

  const forecastTank = horizon.map((h) => h.tank_level_pct);
  const forecastUpper = horizon.map((h) => h.upper_pct);
  const forecastLower = horizon.map((h) => h.lower_pct);
  const spatialPress = spatial.map((p) => p.pressure_bar);
  const spatialStress = spatial.map((p) => p.von_mises_mpa);

  return (
    <section className="view-panel active">
      <div className="subview-scroll">
        <div className="subview-hdr">
          <div className="subview-title">
            Live Monitoring — <span>Kalman Filter Sensor Fusion &amp; Offload Forecasting</span>
          </div>
          <span className="kpi-sub-pill">Darcy-Weisbach Hydraulic Solver Active</span>
        </div>

        <MachineryHealthCards hydraulics={hydraulics} state={state} />

        <div className="grid-2" style={{ height: "225px", flexShrink: 0 }}>
          <div className="glass-card" style={{ overflow: "hidden" }}>
            <div className="card-hdr">
              <div className="card-title">Discharge Flow Rate — Raw vs Kalman Filtered (m³/h)</div>
            </div>
            <div style={{ flex: 1, minHeight: 0, position: "relative", overflow: "hidden" }}>
              <SimpleLineChart
                series={[
                  { data: rawFlows, color: "rgba(148,163,184,0.45)" },
                  { data: kfFlows, color: "#38bdf8" },
                ]}
                yMax={2400}
              />
            </div>
          </div>

          <div className="glass-card" style={{ overflow: "hidden" }}>
            <div className="card-hdr">
              <div className="card-title">Pipeline Differential Pressure (bar)</div>
            </div>
            <div style={{ flex: 1, minHeight: 0, position: "relative", overflow: "hidden" }}>
              <SimpleLineChart
                series={[
                  { data: inletSeries, color: "#fbbf24" },
                  { data: outletSeries, color: "#22c55e" },
                ]}
                yMax={14}
              />
            </div>
          </div>
        </div>

        {/* Multi-Horizon Tank & Offload Forecasting */}
        <div className="grid-2" style={{ minHeight: "200px", flexShrink: 0 }}>
          <div className="glass-card" style={{ overflow: "hidden" }}>
            <div className="card-hdr">
              <div className="card-title">TK-101 Multi-Horizon Fill Forecast (0 → 120 min)</div>
              <span className="kpi-sub-pill teal tnum">
                Offload ETA: {tankPred?.offload_eta_hours != null ? `${tankPred.offload_eta_hours} hrs` : "Paused / Stopped"}
              </span>
            </div>
            <div style={{ flex: 1, minHeight: "130px", position: "relative", overflow: "hidden" }}>
              <SimpleLineChart
                series={[
                  { data: forecastUpper, color: "rgba(56,189,248,0.35)" },
                  { data: forecastTank, color: "#4ade80" },
                  { data: forecastLower, color: "rgba(56,189,248,0.35)" },
                ]}
                yMax={100}
              />
            </div>
          </div>

          <div className="glass-card">
            <div className="card-hdr">
              <div className="card-title">Time-Series Projection Summary</div>
              <span className="tnum" style={{ fontSize: "10.5px", color: "#94a3b8" }}>
                90% Alarm ETA: {tankPred?.high_level_alarm_eta_hours != null ? `${tankPred.high_level_alarm_eta_hours} hrs` : "–"}
              </span>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Horizon</th>
                  <th>TK-101 (%)</th>
                  <th>Confidence Band</th>
                  <th>Cargo Left (m³)</th>
                </tr>
              </thead>
              <tbody>
                {horizon.slice(1, 6).map((h) => (
                  <tr key={h.minutes_ahead}>
                    <td className="tnum">+{h.minutes_ahead} min</td>
                    <td className="tnum c-green">{h.tank_level_pct}%</td>
                    <td className="tnum" style={{ color: "#94a3b8" }}>
                      {h.lower_pct}% – {h.upper_pct}%
                    </td>
                    <td className="tnum c-cyan">{Number(h.cargo_remaining_m3).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="glass-card" style={{ height: "195px", flexShrink: 0, overflow: "hidden" }}>
          <div className="card-hdr">
            <div className="card-title">Spatial Pipeline Hydraulic &amp; Wall Stress Profile (0 → 150 m)</div>
            <span className="tnum" style={{ fontSize: "10.5px", color: "#94a3b8" }}>
              Cyan: Pressure (bar) · Amber: Von Mises (MPa)
            </span>
          </div>
          <div style={{ flex: 1, minHeight: 0, position: "relative", overflow: "hidden" }}>
            <SimpleLineChart
              series={[
                { data: spatialPress, color: "#38bdf8" },
                { data: spatialStress, color: "#fbbf24" },
              ]}
              yMax={25}
            />
          </div>
        </div>

        <SensorMatrixTable state={state} />
      </div>
    </section>
  );
}
