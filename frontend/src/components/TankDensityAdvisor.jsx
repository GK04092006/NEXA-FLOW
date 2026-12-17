import { useEffect, useState } from "react";
import { api } from "../services/api";

export default function TankDensityAdvisor({ state, analysis, onAnalysisChange, onToast }) {
  const [sourceMode, setSourceMode] = useState("manual");
  const [densityInput, setDensityInput] = useState("");
  const [parcelInput, setParcelInput] = useState("");
  const [drafts, setDrafts] = useState({});
  const [localAnalysis, setLocalAnalysis] = useState(analysis || null);
  const [loading, setLoading] = useState(false);

  const fetchAnalysis = async (densVal = densityInput, reqVal = parcelInput) => {
    setLoading(true);
    try {
      const d = densVal !== "" && Number.isFinite(Number(densVal)) ? Number(densVal) : null;
      const r = reqVal !== "" && Number.isFinite(Number(reqVal)) ? Number(reqVal) : null;
      const res = await api.tankAnalysis(d, r);
      setLocalAnalysis(res);
      setSourceMode(res.mode || "manual");
      onAnalysisChange?.(res);
    } catch {
      // ignore temporary offline errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalysis();
  }, [state?.simulation_step]);

  const data = localAnalysis || analysis;
  const fullTanks = data?.full_tanks || [];
  const emptyTanks = data?.empty_tanks || [];
  const unmeasuredTanks = data?.unmeasured_tanks || [];
  const bestTank = data?.best_tank;
  const tanks = data?.tanks || [];
  const activeDensity = data?.density_kgm3;

  async function handleClearAllDefaults() {
    setLoading(true);
    try {
      const res = await api.tankSourceMode("manual", true);
      setSourceMode("manual");
      setDensityInput("");
      setParcelInput("");
      setDrafts({});
      setLocalAnalysis(res);
      onAnalysisChange?.(res);
      onToast?.("All shore tanks cleared — enter explicit Manual values only");
    } catch {
      onToast?.("Could not clear tank values");
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveManualTank(t) {
    const d = drafts[t.id] || {};
    const lvlPct = d.level_percent !== undefined && d.level_percent !== "" ? Number(d.level_percent) : null;
    const cap = d.capacity_m3 !== undefined && d.capacity_m3 !== "" ? Number(d.capacity_m3) : null;
    const dens = d.density_kgm3 !== undefined && d.density_kgm3 !== "" ? Number(d.density_kgm3) : (densityInput !== "" ? Number(densityInput) : null);

    if (lvlPct === null && cap === null && dens === null) {
      onToast?.(`Enter at least Level %, Capacity, or Oil Density for ${t.name}`);
      return;
    }

    try {
      const res = await api.updateTankReading(t.id, {
        data_source: "manual",
        level_percent: lvlPct,
        capacity_m3: cap,
        density_kgm3: dens,
      });
      setSourceMode("manual");
      setLocalAnalysis(res);
      onAnalysisChange?.(res);
      onToast?.(`Manual telemetry saved for ${t.name}`);
    } catch {
      onToast?.(`Failed to save manual reading for ${t.name}`);
    }
  }

  async function handleClearTank(t) {
    try {
      const res = await api.updateTankReading(t.id, { data_source: "manual", clear: true });
      setDrafts((prev) => ({ ...prev, [t.id]: { level_percent: "", capacity_m3: "", density_kgm3: "" } }));
      setLocalAnalysis(res);
      onAnalysisChange?.(res);
      onToast?.(`${t.name} reset to UNMEASURED (no default value)`);
    } catch {
      onToast?.("Could not clear tank value");
    }
  }

  async function handleSelectTarget(tankName) {
    try {
      const updated = await api.selectTargetTank(tankName);
      setLocalAnalysis(updated);
      onAnalysisChange?.(updated);
      onToast?.(`Port manifold routed to ${tankName}`);
    } catch (err) {
      onToast?.(err?.message || "Enter manual tank values before routing flow");
    }
  }

  return (
    <div className="glass-card" id="tank-density-advisor" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      <div className="card-hdr" style={{ marginBottom: 0, flexWrap: "wrap", gap: "10px" }}>
        <div>
          <div className="card-title">NEXAFLOW Manual Tank Entry &amp; Density Advisor (Zero Default Values)</div>
          <div style={{ fontSize: "11px", color: "#94a3b8", marginTop: "2px" }}>
            No pre-filled defaults — enter <b>Manual Level %</b>, optional <b>Cap m³</b> &amp; <b>Oil Density (kg/m³)</b> for each tank, then click <b>Apply Manual</b> &amp; <b>Route Flow</b>
          </div>
        </div>

        {/* Manual-Only Mode Controls */}
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
          <span
            id="btn-tank-src-manual"
            className="hero-chip active-mode"
            style={{ cursor: "default" }}
          >
            Manual-Only Mode
          </span>
          <button
            id="btn-clear-all-tanks"
            type="button"
            className="hero-chip"
            style={{ borderColor: "#ef4444", color: "#fca5a5" }}
            onClick={handleClearAllDefaults}
          >
            Clear All Values
          </button>
          {loading && <span style={{ fontSize: "10.5px", color: "#38bdf8" }}>Syncing...</span>}
        </div>
      </div>

      {/* Explicit Query Inputs (Strict Manual Entry — Zero Defaults) */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center", background: "rgba(6, 18, 38, 0.72)", padding: "10px 12px", borderRadius: "9px", border: "1px solid rgba(56,189,248,0.2)" }}>
        <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "11.5px", fontWeight: 700, color: "#cbd5e1" }}>
          <span>Oil Density (kg/m³):</span>
          <input
            id="input-oil-density"
            type="number"
            min={500}
            max={1200}
            step={1}
            placeholder="Enter kg/m³..."
            value={densityInput}
            onChange={(e) => {
              const v = e.target.value;
              setDensityInput(v);
              fetchAnalysis(v, parcelInput);
            }}
            className="setpoint-num tnum"
            style={{ width: "122px" }}
          />
        </label>

        <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "11.5px", fontWeight: 700, color: "#cbd5e1" }}>
          <span>Parcel Vol (m³):</span>
          <input
            id="input-parcel-volume"
            type="number"
            min={100}
            max={150000}
            step={500}
            placeholder="Enter m³..."
            value={parcelInput}
            onChange={(e) => {
              const v = e.target.value;
              setParcelInput(v);
              fetchAnalysis(densityInput, v);
            }}
            className="setpoint-num tnum"
            style={{ width: "116px" }}
          />
        </label>

        <span className="tnum" style={{ fontSize: "11px", color: "#94a3b8" }}>
          Active Density Used: <b style={{ color: "#38bdf8" }}>{activeDensity != null ? `${activeDensity} kg/m³` : "Unset (Enter Manual Density)"}</b>
        </span>
      </div>

      {/* 3-Box Summary Strip */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "10px" }}>
        <div style={{ padding: "10px 12px", borderRadius: "9px", background: "rgba(239, 68, 68, 0.12)", border: "1px solid rgba(239, 68, 68, 0.4)" }}>
          <div style={{ fontSize: "10.5px", fontWeight: 800, color: "#fca5a5" }}>
            FULL TANKS ({fullTanks.length}) · BLOCKED
          </div>
          <div style={{ fontSize: "12px", fontWeight: 700, color: "#fee2e2", marginTop: "4px" }}>
            {fullTanks.length ? fullTanks.join(" · ") : "None"}
          </div>
        </div>

        <div style={{ padding: "10px 12px", borderRadius: "9px", background: "rgba(56, 189, 248, 0.12)", border: "1px solid rgba(56, 189, 248, 0.4)" }}>
          <div style={{ fontSize: "10.5px", fontWeight: 800, color: "#7dd3fc" }}>
            EMPTY TANKS ({emptyTanks.length}) · READY
          </div>
          <div style={{ fontSize: "12px", fontWeight: 700, color: "#e0f2fe", marginTop: "4px" }}>
            {emptyTanks.length ? emptyTanks.join(" · ") : unmeasuredTanks.length ? `${unmeasuredTanks.length} Unmeasured` : "None"}
          </div>
        </div>

        <div style={{ padding: "10px 12px", borderRadius: "9px", background: "rgba(234, 179, 8, 0.14)", border: "1px solid rgba(250, 204, 21, 0.55)" }}>
          <div style={{ fontSize: "10.5px", fontWeight: 800, color: "#fde047" }}>
            ★ BEST CAPACITY {activeDensity != null ? `FOR ${activeDensity} kg/m³` : ""}
          </div>
          <div style={{ fontSize: "12px", fontWeight: 800, color: "#fef9c3", marginTop: "4px" }}>
            {bestTank
              ? `${bestTank.name} (${bestTank.overall_score}% match · ${Math.round(bestTank.safe_headroom_m3).toLocaleString()} m³ free)`
              : data?.best_reason || "Awaiting Manual / Sensor / Camera telemetry"}
          </div>
        </div>
      </div>

      {/* Per-Tank Live Matrix (with Direct Manual Fields & Camera Capture per tank) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(265px, 1fr))", gap: "10px" }}>
        {tanks.map((t) => {
          const isUnmeasured = Boolean(t.unmeasured) || t.level_percent == null;
          const isFull = !isUnmeasured && t.fill_state === "FULL";
          const isEmpty = !isUnmeasured && t.fill_state === "EMPTY";
          const isBest = !isUnmeasured && Boolean(t.is_best);
          const barColor = isUnmeasured
            ? "#64748b"
            : isFull
              ? "#ef4444"
              : isBest
                ? "#facc15"
                : isEmpty
                  ? "#38bdf8"
                  : "#22c55e";
          const draft = drafts[t.id] || {};

          return (
            <div
              key={t.id || t.name}
              className="kp-box"
              style={{
                border: isBest
                  ? "1px solid rgba(250, 204, 21, 0.75)"
                  : isFull
                    ? "1px solid rgba(239, 68, 68, 0.5)"
                    : "1px solid rgba(56, 189, 248, 0.2)",
                background: isBest ? "rgba(38, 30, 8, 0.55)" : undefined,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", marginBottom: "5px" }}>
                <b style={{ fontSize: "12px", color: "#f8fafc" }}>{t.name}</b>
                <span
                  className="tnum"
                  style={{
                    fontSize: "10px",
                    fontWeight: 800,
                    padding: "2px 7px",
                    borderRadius: "999px",
                    background: isUnmeasured
                      ? "rgba(100,116,139,0.25)"
                      : isFull
                        ? "rgba(239,68,68,0.22)"
                        : isEmpty
                          ? "rgba(56,189,248,0.22)"
                          : isBest
                            ? "rgba(250,204,21,0.25)"
                            : "rgba(34,197,94,0.18)",
                    color: isUnmeasured ? "#cbd5e1" : barColor,
                  }}
                >
                  {isUnmeasured
                    ? "UNMEASURED (--)"
                    : `${isBest ? "★ BEST · " : ""}${t.fill_state} · ${Number(t.level_percent).toFixed(1)}%`}
                </span>
              </div>

              <div className="kp-bar-track">
                <div
                  className="kp-bar-fill"
                  style={{ width: `${isUnmeasured ? 0 : Math.min(100, t.level_percent)}%`, background: barColor }}
                />
              </div>

              <div className="tnum" style={{ fontSize: "10.5px", color: "#cbd5e1", marginTop: "6px", display: "flex", justifyContent: "space-between" }}>
                <span>
                  {isUnmeasured
                    ? `-- / ${Math.round(t.capacity_m3).toLocaleString()} m³`
                    : `${Math.round(t.level_m3).toLocaleString()} / ${Math.round(t.capacity_m3).toLocaleString()} m³`}
                </span>
                <span style={{ color: "#38bdf8" }}>Src: {(t.data_source || "sensor").toUpperCase()}</span>
              </div>

              <div className="tnum" style={{ fontSize: "10px", color: "#94a3b8", marginTop: "3px", display: "flex", justifyContent: "space-between" }}>
                <span>
                  SG: {Math.round(t.min_density_kgm3)}–{Math.round(t.max_density_kgm3)} kg/m³
                </span>
                <span style={{ color: t.density_compatible === false ? "#fca5a5" : "#86efac" }}>
                  {t.measured_density_kgm3 != null
                    ? `${Math.round(t.measured_density_kgm3)} kg/m³`
                    : "Density --"}
                  {t.camera_confidence_pct != null ? ` · Cam ${t.camera_confidence_pct}%` : ""}
                </span>
              </div>

              {/* Explicit Per-Tank Manual Entry Controls (Zero Default Values) */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr auto", gap: "5px", marginTop: "8px" }}>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  placeholder="Lvl %"
                  value={draft.level_percent ?? ""}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [t.id]: { ...prev[t.id], level_percent: e.target.value } }))
                  }
                  className="setpoint-num tnum"
                  style={{ width: "100%", padding: "3px 5px", fontSize: "10.5px" }}
                />
                <input
                  type="number"
                  min={1000}
                  max={250000}
                  step={500}
                  placeholder="Cap m³"
                  value={draft.capacity_m3 ?? ""}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [t.id]: { ...prev[t.id], capacity_m3: e.target.value } }))
                  }
                  className="setpoint-num tnum"
                  style={{ width: "100%", padding: "3px 5px", fontSize: "10.5px" }}
                />
                <input
                  type="number"
                  min={500}
                  max={1200}
                  step={1}
                  placeholder="kg/m³"
                  value={draft.density_kgm3 ?? ""}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [t.id]: { ...prev[t.id], density_kgm3: e.target.value } }))
                  }
                  className="setpoint-num tnum"
                  style={{ width: "100%", padding: "3px 5px", fontSize: "10.5px" }}
                />
                <button
                  type="button"
                  onClick={() => handleSaveManualTank(t)}
                  className="hero-chip"
                  style={{ padding: "3px 7px", fontSize: "10px", justifyContent: "center" }}
                >
                  Apply Manual
                </button>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px", marginTop: "7px", flexWrap: "wrap" }}>
                <span className="tnum" style={{ fontSize: "10.5px", color: "#fde047", fontWeight: 700 }}>
                  {t.overall_score != null ? `Score: ${t.overall_score}% (${t.verdict})` : t.verdict}
                </span>
                <div style={{ display: "flex", gap: "4px" }}>
                  <button
                    type="button"
                    onClick={() => handleClearTank(t)}
                    className="hero-chip"
                    style={{ padding: "3px 7px", fontSize: "10px", color: "#fca5a5" }}
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={isFull || isUnmeasured}
                    onClick={() => handleSelectTarget(t.name)}
                    className={`hero-chip ${t.is_active_target ? "active-mode" : ""}`}
                    style={{
                      padding: "3px 7px",
                      fontSize: "10px",
                      opacity: isFull || isUnmeasured ? 0.45 : 1,
                      cursor: isFull || isUnmeasured ? "not-allowed" : "pointer",
                    }}
                  >
                    {t.is_active_target ? "Active Target" : isFull ? "Full" : isUnmeasured ? "Enter Manual" : "Route Flow"}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
