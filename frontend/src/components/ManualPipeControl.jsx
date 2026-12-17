import { useEffect, useState } from "react";

const ZONES = [
  { key: "zone_1_open", short: "Z1", label: "Zone 1 Suction" },
  { key: "zone_2_open", short: "Z2", label: "Zone 2 Midline" },
  { key: "zone_3_open", short: "Z3", label: "Zone 3 Shore" },
];

export default function ManualPipeControl({ state, onPipeControl }) {
  const manualMode = Boolean(state?.manual_mode);
  const pipeOpen = state?.pipe_open ?? true;
  const serverValvePct = Math.round(state?.valve_position_pct ?? 85);
  const [sliderVal, setSliderVal] = useState(serverValvePct);

  useEffect(() => {
    setSliderVal(serverValvePct);
  }, [serverValvePct]);

  const sendUpdate = (patch) => {
    if (!onPipeControl) return;
    onPipeControl(patch);
  };

  const toggleManualMode = () => {
    sendUpdate({ manual_mode: !manualMode });
  };

  const toggleMainPipe = () => {
    sendUpdate({ manual_mode: true, pipe_open: !pipeOpen });
  };

  const handleValveChange = (val) => {
    const num = Number(val);
    setSliderVal(num);
    sendUpdate({
      manual_mode: true,
      target_valve_pct: num,
      pipe_open: num > 0 ? pipeOpen : false,
    });
  };

  const toggleZone = (key, currentVal) => {
    sendUpdate({ manual_mode: true, [key]: !currentVal });
  };

  const flowVal = (state?.pipeline_flow_rate_m3h ?? 0).toFixed(0);
  const pressureVal = (state?.pump_pressure_bar ?? 0).toFixed(1);

  return (
    <div
      className="card"
      id="manual-pipe-control-card"
      style={{
        padding: "10px 14px",
        borderRadius: "12px",
        border: manualMode
          ? "1px solid rgba(245, 158, 11, 0.55)"
          : "1px solid rgba(56, 189, 248, 0.24)",
        background: manualMode
          ? "linear-gradient(90deg, rgba(24, 18, 8, 0.92), rgba(10, 26, 52, 0.94))"
          : "rgba(10, 26, 52, 0.92)",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
      }}
    >
      {/* Left: Title + Mode Toggle */}
      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
        <div
          style={{
            width: 9,
            height: 9,
            borderRadius: "50%",
            background: pipeOpen ? (manualMode ? "#f59e0b" : "#22c55e") : "#ef4444",
            boxShadow: `0 0 8px ${pipeOpen ? (manualMode ? "#f59e0b" : "#22c55e") : "#ef4444"}`,
          }}
        />
        <div>
          <div style={{ fontSize: "12px", fontWeight: 700, color: "#f8fafc", letterSpacing: "0.02em" }}>
            MANUAL PIPE CONTROL
          </div>
          <div className="tnum" style={{ fontSize: "10.5px", color: "#94a3b8" }}>
            {manualMode ? "MANUAL OVERRIDE" : "AUTO INTERLOCK"} · {flowVal} m³/h · {pressureVal} bar
          </div>
        </div>

        <button
          id="btn-pipe-mode-toggle"
          onClick={toggleManualMode}
          style={{
            padding: "5px 10px",
            borderRadius: "7px",
            fontSize: "11px",
            fontWeight: 700,
            cursor: "pointer",
            border: manualMode ? "1px solid rgba(245,158,11,0.7)" : "1px solid rgba(56,189,248,0.35)",
            background: manualMode ? "rgba(245,158,11,0.18)" : "rgba(15, 36, 70, 0.9)",
            color: manualMode ? "#fcd34d" : "#7dd3fc",
          }}
        >
          {manualMode ? "MANUAL: ON" : "MODE: AUTO"}
        </button>
      </div>

      {/* Middle: Main Open/Close Pipe + Valve % Slider */}
      <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
        <button
          id="btn-main-pipe-toggle"
          onClick={toggleMainPipe}
          style={{
            padding: "6px 14px",
            borderRadius: "8px",
            fontSize: "11.5px",
            fontWeight: 800,
            letterSpacing: "0.03em",
            cursor: "pointer",
            border: pipeOpen ? "1px solid rgba(239,68,68,0.65)" : "1px solid rgba(34,197,94,0.7)",
            background: pipeOpen ? "rgba(239,68,68,0.18)" : "rgba(34,197,94,0.22)",
            color: pipeOpen ? "#fca5a5" : "#86efac",
            boxShadow: pipeOpen ? "none" : "0 0 12px rgba(34,197,94,0.25)",
          }}
        >
          {pipeOpen ? "CLOSE MAIN PIPE" : "OPEN MAIN PIPE"}
        </button>

        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            fontSize: "11px",
            color: "#cbd5e1",
          }}
        >
          <span>Valve</span>
          <input
            id="slider-manual-valve"
            type="range"
            min={0}
            max={100}
            step={1}
            value={sliderVal}
            onChange={(e) => handleValveChange(e.target.value)}
            style={{ width: "92px", accentColor: manualMode ? "#f59e0b" : "#38bdf8", cursor: "pointer" }}
          />
          <span className="tnum" style={{ fontWeight: 700, color: "#f8fafc", minWidth: "34px" }}>
            {sliderVal}%
          </span>
        </label>
      </div>

      {/* Right: Zone Isolation Valves Z1 / Z2 / Z3 */}
      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
        {ZONES.map((z) => {
          const isOpen = state?.[z.key] ?? true;
          return (
            <button
              key={z.key}
              id={`btn-${z.key}`}
              title={`${z.label}: ${isOpen ? "OPEN" : "ISOLATED"}`}
              onClick={() => toggleZone(z.key, isOpen)}
              style={{
                padding: "5px 9px",
                borderRadius: "7px",
                fontSize: "10.5px",
                fontWeight: 700,
                cursor: "pointer",
                border: isOpen
                  ? "1px solid rgba(34, 197, 94, 0.45)"
                  : "1px solid rgba(239, 68, 68, 0.7)",
                background: isOpen ? "rgba(34, 197, 94, 0.14)" : "rgba(239, 68, 68, 0.22)",
                color: isOpen ? "#86efac" : "#fca5a5",
              }}
            >
              {z.short}: {isOpen ? "OPEN" : "SHUT"}
            </button>
          );
        })}
      </div>
    </div>
  );
}
