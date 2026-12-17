export function TankInventoryPanel({ tanks = [] }) {
  return (
    <div className="glass-card">
      <div className="card-hdr">
        <div className="card-title">Shore &amp; Vessel Tank Inventory (Live Telemetry)</div>
      </div>
      {tanks.length === 0 ? (
        <div style={{ fontSize: "12px", color: "#94a3b8", padding: "8px 0" }}>
          Awaiting tank telemetry from Backend Sensor / Camera / Manual input...
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {tanks.map((t) => {
            const unmeasured = Boolean(t.unmeasured) || t.level_percent == null;
            const pct = unmeasured ? 0 : Number(t.level_percent);
            return (
              <div key={t.id || t.name} className="kp-box">
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", marginBottom: "5px" }}>
                  <b>
                    {t.name}{" "}
                    <span style={{ fontSize: "10px", color: "#38bdf8", fontWeight: 600 }}>
                      [{(t.data_source || "sensor").toUpperCase()}]
                    </span>
                  </b>
                  <span className="tnum c-cyan">{unmeasured ? "UNMEASURED" : `${pct.toFixed(1)}%`}</span>
                </div>
                <div className="kp-bar-track">
                  <div
                    className="kp-bar-fill"
                    style={{
                      width: `${Math.min(100, pct)}%`,
                      background: unmeasured ? "#475569" : "linear-gradient(90deg, #0284c7, #38bdf8)",
                    }}
                  />
                </div>
                <small style={{ color: "#94a3b8", marginTop: "4px", display: "block" }}>
                  {unmeasured
                    ? "No reading — enter Manual value, sync Sensor, or scan Camera"
                    : `${Math.round(t.level_m3).toLocaleString()} / ${Math.round(t.capacity_m3).toLocaleString()} m³ · ${
                        t.measured_density_kgm3 != null ? `${Math.round(t.measured_density_kgm3)} kg/m³ · ` : ""
                      }${t.fill_state || t.status}`}
                </small>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
