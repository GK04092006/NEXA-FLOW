import { useState } from "react";
import ManualPipeControl from "../components/ManualPipeControl";
import Realistic3DTwin from "../components/Realistic3DTwin";
import TankDensityAdvisor from "../components/TankDensityAdvisor";

export default function DigitalTwin({ twin, onPipeControl, onToast }) {
  const [analysis, setAnalysis] = useState(null);

  return (
    <section className="view-panel active">
      <div className="subview-scroll" style={{ padding: "12px", display: "flex", flexDirection: "column", gap: "12px", overflowY: "auto" }}>
        <div style={{ flexShrink: 0, display: "flex", minHeight: "460px" }}>
          <Realistic3DTwin
            state={twin?.state}
            tankFarm={analysis?.tanks || []}
            running={twin?.running ?? true}
            paused={twin?.paused ?? false}
          />
        </div>
        <div style={{ flexShrink: 0 }}>
          <ManualPipeControl state={twin?.state} onPipeControl={onPipeControl} />
        </div>
        <div style={{ flexShrink: 0 }}>
          <TankDensityAdvisor
            state={twin?.state}
            analysis={analysis}
            onAnalysisChange={setAnalysis}
            onToast={onToast}
          />
        </div>
      </div>
    </section>
  );
}
