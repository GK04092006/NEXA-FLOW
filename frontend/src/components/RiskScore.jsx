import { useEffect, useRef, useState } from "react";

export function RiskArcGauge({ riskPct = 4.2, riskLevel = "LOW" }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    const W = 120;
    const H = 76;
    ctx.clearRect(0, 0, W, H);
    const cx = 60;
    const cy = 62;
    const r = 46;
    const lw = 11;

    const segs = [
      { a0: Math.PI, a1: Math.PI * 1.3, col: "#22c55e" },
      { a0: Math.PI * 1.32, a1: Math.PI * 1.6, col: "#eab308" },
      { a0: Math.PI * 1.62, a1: Math.PI * 1.8, col: "#f97316" },
      { a0: Math.PI * 1.82, a1: Math.PI * 2.0, col: "#ef4444" },
    ];
    segs.forEach((s) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, s.a0, s.a1);
      ctx.strokeStyle = s.col;
      ctx.lineWidth = lw;
      ctx.lineCap = "butt";
      ctx.stroke();
    });

    const ang = Math.PI + Math.min(1, Math.max(0, riskPct / 100)) * Math.PI;
    const mx = cx + Math.cos(ang) * r;
    const my = cy + Math.sin(ang) * r;
    ctx.beginPath();
    ctx.arc(mx, my, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "#ffffff";
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#040d1a";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }, [riskPct]);

  const lvlColor =
    riskPct <= 30 ? "#4ade80" : riskPct <= 60 ? "#fbbf24" : riskPct <= 80 ? "#fb923c" : "#f87171";

  return (
    <div className="glass-card" style={{ padding: "10px 12px" }}>
      <div className="card-hdr" style={{ marginBottom: "2px" }}>
        <div className="card-title">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth="2.2">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <path d="m9 12 2 2 4-4" />
          </svg>
          Risk Assessment
        </div>
      </div>
      <div className="risk-body">
        <div className="risk-gauge-wrap">
          <canvas ref={canvasRef} width={120} height={76} />
          <div className="risk-gauge-text">
            <div className="risk-pct tnum">{Number(riskPct).toFixed(1)} %</div>
            <div className="risk-lbl" style={{ color: lvlColor }}>
              {riskLevel} RISK
            </div>
          </div>
        </div>
        <div className="risk-legend">
          <div className="risk-leg-row">
            <span className="r-dot" style={{ background: "#22c55e" }} />
            Low (0 – 30%)
          </div>
          <div className="risk-leg-row">
            <span className="r-dot" style={{ background: "#eab308" }} />
            Medium (31 – 60%)
          </div>
          <div className="risk-leg-row">
            <span className="r-dot" style={{ background: "#f97316" }} />
            High (61 – 80%)
          </div>
          <div className="risk-leg-row">
            <span className="r-dot" style={{ background: "#ef4444" }} />
            Critical (81 – 100%)
          </div>
        </div>
      </div>
    </div>
  );
}

const PROB_LABELS = ["", "Rare (1)", "Unlikely (2)", "Possible (3)", "Likely (4)", "Almost Certain (5)"];
const CONS_LABELS = ["", "Negligible (1)", "Minor (2)", "Moderate (3)", "Major (4)", "Catastrophic (5)"];

export function IsoRiskMatrix({ likelihood = 1, consequence = 2 }) {
  const [hovered, setHovered] = useState(null);
  const cells = [];
  for (let r = 5; r >= 1; r--) {
    for (let c = 1; c <= 5; c++) {
      const score = r * c;
      const bg =
        score >= 15
          ? "rgba(239,68,68,0.45)"
          : score >= 9
          ? "rgba(249,115,22,0.42)"
          : score >= 5
          ? "rgba(234,179,8,0.35)"
          : "rgba(34,197,94,0.35)";
      const band = score >= 15 ? "Intolerable" : score >= 9 ? "ALARP High" : score >= 5 ? "Tolerable" : "Broadly Acceptable";
      const isCur = r === likelihood && c === consequence;
      cells.push(
        <div
          key={`${r}-${c}`}
          onMouseEnter={() => setHovered({ r, c, score, band })}
          onMouseLeave={() => setHovered(null)}
          style={{
            height: "38px",
            borderRadius: "5px",
            background: bg,
            border: isCur ? "2px solid #fff" : "1px solid rgba(255,255,255,0.12)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 700,
            fontSize: "11px",
            cursor: "pointer",
            boxShadow: isCur ? "0 0 12px #fff" : "none",
          }}
        >
          {isCur ? `● ${score}` : score}
        </div>
      );
    }
  }
  return (
    <div className="glass-card">
      <div className="card-hdr">
        <div className="card-title">ISO 17776 5×5 Risk Matrix</div>
        <span style={{ fontSize: "10.5px", color: "#38bdf8" }}>
          {hovered
            ? `${PROB_LABELS[hovered.r]} × ${CONS_LABELS[hovered.c]} = ${hovered.score} (${hovered.band})`
            : `Current Cell: (L${likelihood}, C${consequence})`}
        </span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: "4px", marginTop: "4px" }}>
        {cells}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", color: "#7c93b4", marginTop: "6px" }}>
        <span>Consequence: Negligible (1) → Catastrophic (5)</span>
        <span>Hover cell for ALARP band</span>
      </div>
    </div>
  );
}

export function FeaStressPanel({ fea, fault }) {
  const canvasRef = useRef(null);
  const hoop = fea?.hoop_stress_mpa ?? 14.1;
  const axial = fea?.axial_stress_mpa ?? 7.05;
  const vm = fea?.von_mises_mpa ?? 12.21;
  const sf = fea?.safety_factor ?? 36.7;
  const maopMargin = fea?.maop_margin_bar ?? 13.3;

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !c.parentElement) return;
    const rect = c.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.max(10, Math.floor(rect.width * dpr));
    c.height = Math.floor(74 * dpr);

    const ctx = c.getContext("2d");
    const W = c.width / dpr;
    const H = 74;
    ctx.save();
    ctx.scale(dpr, dpr);
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    if (fault === "none") {
      grad.addColorStop(0, "#0ea5e9");
      grad.addColorStop(0.5, "#22c55e");
      grad.addColorStop(1, "#10b981");
    } else {
      grad.addColorStop(0, "#22c55e");
      grad.addColorStop(0.55, "#ef4444");
      grad.addColorStop(1, "#f59e0b");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 14, W, H - 28);
    ctx.fillStyle = "#fff";
    ctx.font = "10px Consolas";
    ctx.textAlign = "left";
    ctx.fillText(`0 m (Inlet: ${vm.toFixed(1)} MPa)`, 8, 10);
    ctx.textAlign = "right";
    ctx.fillText(`150 m (TK-101: ${(vm * 0.91).toFixed(1)} MPa)`, W - 8, 10);
    ctx.restore();
  }, [vm, fault]);

  return (
    <div className="glass-card">
      <div className="card-hdr">
        <div className="card-title">API 5L X65 Pipeline FEA Stress (Barlow&apos;s Formula)</div>
      </div>
      <div className="sys-status-row">
        <span className="sys-lbl">Hoop Stress (σ_θ)</span>
        <span className="sys-val tnum c-cyan">{hoop.toFixed(1)} MPa</span>
      </div>
      <div className="sys-status-row">
        <span className="sys-lbl">Axial Stress (σ_z)</span>
        <span className="sys-val tnum c-cyan">{axial.toFixed(1)} MPa</span>
      </div>
      <div className="sys-status-row">
        <span className="sys-lbl">Von Mises Equivalent (σ_v)</span>
        <span className="sys-val tnum c-green">{vm.toFixed(1)} MPa</span>
      </div>
      <div className="sys-status-row">
        <span className="sys-lbl">Yield Safety Factor (SMYS 448 MPa)</span>
        <span className="sys-val tnum c-green">{sf.toFixed(1)}×</span>
      </div>
      <div className="sys-status-row">
        <span className="sys-lbl">MAOP Margin (20.0 bar limit)</span>
        <span className="sys-val tnum c-green">+{maopMargin.toFixed(1)} bar</span>
      </div>
      <canvas ref={canvasRef} style={{ width: "100%", height: "74px", marginTop: "8px", borderRadius: "6px", display: "block" }} />
    </div>
  );
}
