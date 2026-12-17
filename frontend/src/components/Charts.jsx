import { useEffect, useRef, useState } from "react";

export function TelemetryTrendChart({ history }) {
  const canvasRef = useRef(null);
  const [windowMins, setWindowMins] = useState(60);
  const [hoverIdx, setHoverIdx] = useState(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

  const pts = (history || []).slice(-Math.min((history || []).length, windowMins + 1));

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !c.parentElement || pts.length < 2) return;
    const rect = c.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.max(10, Math.floor(rect.width * dpr));
    c.height = Math.max(10, Math.floor(rect.height * dpr));

    const ctx = c.getContext("2d");
    const W = c.width / dpr;
    const H = c.height / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    const P = { l: 42, r: 34, t: 8, b: 22 };
    const IW = W - P.l - P.r;
    const IH = H - P.t - P.b;

    const fMin = Math.min(1200, Math.floor(Math.min(...pts.map((p) => p.flow)) / 200) * 200);
    const fMax = Math.max(2000, Math.ceil(Math.max(...pts.map((p) => p.flow)) / 200) * 200);
    const pMin = Math.min(5.0, Math.floor(Math.min(...pts.map((p) => p.outlet))));
    const pMax = Math.max(8.0, Math.ceil(Math.max(...pts.map((p) => p.inlet))));

    ctx.font = "10px Consolas, monospace";
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      const y = P.t + IH - (i / steps) * IH;
      ctx.strokeStyle = "rgba(56, 189, 248, 0.12)";
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(P.l, y);
      ctx.lineTo(P.l + IW, y);
      ctx.stroke();
      ctx.setLineDash([]);

      const fv = Math.round(fMin + (i / steps) * (fMax - fMin));
      ctx.fillStyle = "#7c93b4";
      ctx.textAlign = "right";
      ctx.fillText(fv.toLocaleString(), P.l - 5, y + 3);

      const pv = (pMin + (i / steps) * (pMax - pMin)).toFixed(1);
      ctx.textAlign = "left";
      ctx.fillText(pv, P.l + IW + 5, y + 3);
    }

    ctx.save();
    ctx.translate(10, P.t + IH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.fillStyle = "#7c93b4";
    ctx.font = "9.5px Segoe UI, sans-serif";
    ctx.fillText("Flow Rate (m³/h)", 0, 0);
    ctx.restore();

    ctx.save();
    ctx.translate(W - 8, P.t + IH / 2);
    ctx.rotate(Math.PI / 2);
    ctx.textAlign = "center";
    ctx.fillStyle = "#7c93b4";
    ctx.font = "9.5px Segoe UI, sans-serif";
    ctx.fillText("Pressure (bar)", 0, 0);
    ctx.restore();

    ctx.fillStyle = "#7c93b4";
    ctx.font = "9.5px Consolas, monospace";
    ctx.textAlign = "center";
    [0, 10, 20, 30, 40, 50, 60].forEach((m) => {
      const x = P.l + (m / 60) * IW;
      ctx.fillText(m, x, H - 7);
    });
    ctx.fillText("Time (min)", P.l + IW / 2, H - 0.5);

    const mapX = (idx) => P.l + (idx / (pts.length - 1)) * IW;
    const mapYFlow = (v) => P.t + IH - Math.max(0, Math.min(1, (v - fMin) / Math.max(1, fMax - fMin))) * IH;
    const mapYPres = (v) => P.t + IH - Math.max(0, Math.min(1, (v - pMin) / Math.max(0.1, pMax - pMin))) * IH;

    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = mapX(i);
      const y = mapYFlow(p.flow);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    const grad = ctx.createLinearGradient(0, P.t, 0, P.t + IH);
    grad.addColorStop(0, "rgba(56, 189, 248, 0.25)");
    grad.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.save();
    ctx.lineTo(P.l + IW, P.t + IH);
    ctx.lineTo(P.l, P.t + IH);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.2;
    ctx.shadowColor = "#38bdf8";
    ctx.shadowBlur = 6;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = mapX(i);
      const y = mapYFlow(p.flow);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = mapX(i);
      const y = mapYPres(p.inlet);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.strokeStyle = "#22c55e";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = mapX(i);
      const y = mapYPres(p.outlet);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    // Hover crosshair + highlight dots
    if (hoverIdx !== null && pts[hoverIdx]) {
      const pt = pts[hoverIdx];
      const hx = mapX(hoverIdx);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, P.t);
      ctx.lineTo(hx, P.t + IH);
      ctx.stroke();
      ctx.setLineDash([]);

      [
        [mapYFlow(pt.flow), "#38bdf8"],
        [mapYPres(pt.inlet), "#fbbf24"],
        [mapYPres(pt.outlet), "#22c55e"],
      ].forEach(([hy, col]) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(hx, hy, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#040d1a";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });
    }

    ctx.restore();
  }, [pts, hoverIdx]);

  const handleMouseMove = (e) => {
    const c = canvasRef.current;
    if (!c || pts.length < 2) return;
    const rect = c.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const P = { l: 42, r: 34 };
    const IW = rect.width - P.l - P.r;
    const frac = Math.max(0, Math.min(1, (x - P.l) / Math.max(1, IW)));
    const idx = Math.round(frac * (pts.length - 1));
    setHoverIdx(idx);
    setTooltipPos({ x: Math.min(rect.width - 140, Math.max(8, x + 12)), y: Math.max(8, y - 56) });
  };

  const hovered = hoverIdx !== null ? pts[hoverIdx] : null;

  return (
    <div className="glass-card">
      <div className="card-hdr">
        <div className="card-title">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="2">
            <polyline points="3 17 9 11 13 15 21 7" />
          </svg>
          Real-Time Telemetry Trend <span className="muted">(Last {windowMins} min)</span>
        </div>
        <select className="chart-select" value={windowMins} onChange={(e) => setWindowMins(Number(e.target.value))}>
          <option value={60}>Last 60 min</option>
          <option value={30}>Last 30 min</option>
          <option value={15}>Last 15 min</option>
        </select>
      </div>
      <div className="trend-legend">
        <div className="leg-item">
          <span className="leg-line" style={{ background: "#38bdf8" }} />
          Flow Rate (m³/h)
        </div>
        <div className="leg-item">
          <span className="leg-line" style={{ background: "#fbbf24" }} />
          Inlet Pressure (bar)
        </div>
        <div className="leg-item">
          <span className="leg-dash" />
          Outlet Pressure (bar)
        </div>
      </div>
      <div className="trend-canvas-wrap">
        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
          style={{ cursor: "crosshair" }}
        />
        {hovered && (
          <div className="chart-tooltip tnum" style={{ left: tooltipPos.x, top: tooltipPos.y }}>
            <div style={{ fontWeight: 700, color: "#38bdf8", marginBottom: "2px" }}>T+{hovered.min} min</div>
            <div>Flow: <b>{Math.round(hovered.flow)} m³/h</b></div>
            <div>Inlet: <b style={{ color: "#fbbf24" }}>{Number(hovered.inlet).toFixed(2)} bar</b></div>
            <div>Outlet: <b style={{ color: "#4ade80" }}>{Number(hovered.outlet).toFixed(2)} bar</b></div>
          </div>
        )}
      </div>
    </div>
  );
}

export function SimpleLineChart({ series, yMax = 2400 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !c.parentElement) return;
    const rect = c.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.max(10, Math.floor(rect.width * dpr));
    c.height = Math.max(10, Math.floor(rect.height * dpr));

    const ctx = c.getContext("2d");
    const W = c.width / dpr;
    const H = c.height / dpr;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);
    const P = { l: 38, r: 10, t: 10, b: 18 };
    const IW = W - P.l - P.r;
    const IH = H - P.t - P.b;

    ctx.strokeStyle = "rgba(56,189,248,0.12)";
    ctx.font = "9.5px Consolas";
    ctx.fillStyle = "#7c93b4";
    ctx.textAlign = "right";
    for (let i = 0; i <= 4; i++) {
      const y = P.t + IH - (i / 4) * IH;
      ctx.beginPath();
      ctx.moveTo(P.l, y);
      ctx.lineTo(P.l + IW, y);
      ctx.stroke();
      ctx.fillText(Math.round((yMax * i) / 4), P.l - 4, y + 3);
    }

    series.forEach((s) => {
      if (!s.data || s.data.length < 2) return;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      s.data.forEach((v, i) => {
        const x = P.l + (i / (s.data.length - 1)) * IW;
        const y = P.t + IH - Math.max(0, Math.min(1, v / yMax)) * IH;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      });
      ctx.stroke();
    });

    ctx.restore();
  }, [series, yMax]);

  return <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block" }} />;
}
