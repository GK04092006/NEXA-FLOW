import { useState } from "react";
import { AiFaultBannerCard, RecentEventsCard, SystemStatusCard } from "../components/AlertPanel";
import { TelemetryTrendChart } from "../components/Charts";
import { KeyParametersCard, TopKpiRow } from "../components/HealthScore";
import { HeroTopologyCanvas } from "../components/PipelineTwin";
import ManualPipeControl from "../components/ManualPipeControl";
import Realistic3DTwin from "../components/Realistic3DTwin";
import { RiskArcGauge } from "../components/RiskScore";

export default function Dashboard({ twin, tanks = [], onNavigate, onToggleLeak, onThrottleSafe, onClearFault, onPipeControl }) {
  const [useWebGL, setUseWebGL] = useState(false);
  const state = twin?.state;
  const history = twin?.history || [];
  const events = twin?.events || [];
  const ai = twin?.ai;
  const rec = twin?.recommendation;
  const running = twin?.running ?? true;
  const paused = twin?.paused ?? false;
  const fault = state?.fault || "none";

  return (
    <section className="view-panel active" id="view-dashboard">
      <div className="dash-center">
        {fault !== "none" && (
          <div className="emergency-hud">
            <div className="emergency-hud-left">
              <span className="emergency-hud-badge">⚠ {fault.toUpperCase()} ACTIVE</span>
              <span className="emergency-hud-msg">
                {rec?.primary_recommendation || "Abnormal hydraulic signature detected. Review AI Fault Studio."}
              </span>
            </div>
            <div className="emergency-hud-actions">
              <button className="btn-emerg" onClick={onThrottleSafe}>
                Throttle 800 RPM
              </button>
              <button className="btn-emerg" onClick={() => onNavigate("faults")}>
                Inspect AI
              </button>
              <button className="btn-emerg" onClick={onClearFault}>
                Clear Fault
              </button>
            </div>
          </div>
        )}

        <TopKpiRow state={state} history={history} targetTankName={twin?.target_tank_name} />

        {useWebGL ? (
          <div className="hero-twin-card" style={{ display: "flex", flexDirection: "column" }}>
            <Realistic3DTwin state={state} tankFarm={tanks} running={running} paused={paused} compact />
            <div className="hero-left-badges" style={{ zIndex: 15 }}>
              <button className="hero-chip" onClick={() => setUseWebGL(false)}>
                2D Harbor View
              </button>
              <button className="hero-chip active-mode">Real 3D WebGL</button>
            </div>
            <div className="hero-top-actions" style={{ zIndex: 15 }}>
              <button className="hero-chip" onClick={() => onNavigate("twin3d")}>
                Full 3D Controls ↗
              </button>
              <button className="hero-chip" onClick={onToggleLeak}>
                {fault === "none" ? "Test Leak Fault" : "Clear Fault"}
              </button>
            </div>
          </div>
        ) : (
          <HeroTopologyCanvas
            state={state}
            running={running}
            paused={paused}
            onOpen3D={() => onNavigate("twin3d")}
            onToggleFault={onToggleLeak}
            onEnableWebGL={() => setUseWebGL(true)}
          />
        )}

        <ManualPipeControl state={state} onPipeControl={onPipeControl} />

        <div className="dash-bottom-row">
          <TelemetryTrendChart history={history} />
          <KeyParametersCard state={state} />
        </div>
      </div>

      <aside className="dash-right">
        <SystemStatusCard state={state} />
        <AiFaultBannerCard state={state} ai={ai} />
        <RiskArcGauge riskPct={state?.risk_pct ?? 4.2} riskLevel={state?.risk_level ?? "LOW"} />
        <RecentEventsCard events={events} onViewAll={() => onNavigate("reports")} />
      </aside>
    </section>
  );
}
