import { useEffect, useRef, useState } from "react";

const ASSET_INSPECTOR = {
  ship: (s) => ({
    title: "NEXAFLOW",
    badge: "VLCC Cargo Vessel",
    rows: [
      ["Remaining Cargo", `${Math.round(s?.ship_cargo_m3 ?? 39987).toLocaleString()} m³`],
      ["Vessel Draught", `${Number(s?.ship_draft_m ?? 12.6).toFixed(2)} m`],
      ["Beaufort Sea State", `State ${s?.ship_sea_state ?? 2}`],
      ["Roll / Pitch", `${Number(s?.ship_roll_deg ?? 0.5).toFixed(2)}° / ${Number(s?.ship_pitch_deg ?? 0.2).toFixed(2)}°`],
    ],
  }),
  pump: (s) => ({
    title: "Cargo Centrifugal Pump #1",
    badge: s?.fault === "pump" ? "CAVITATION FAULT" : "6.6 kV Marine Drive",
    rows: [
      ["Rotational Speed", `${Math.round(s?.pump_rpm ?? 1450)} RPM`],
      ["Discharge Pressure", `${Number(s?.pump_discharge_pressure_bar ?? 9.4).toFixed(2)} bar`],
      ["Hydraulic Efficiency", `η ${Number(s?.pump_efficiency ?? 58.5).toFixed(1)}%`],
      ["Shaft Power / Vib.", `${Math.round(s?.pump_power_kw ?? 562)} kW · ${Number(s?.pump_vibration_rms_mms ?? 1.85).toFixed(2)} mm/s`],
    ],
  }),
  valve: (s) => ({
    title: "Main ESD Gate Valve MV-01",
    badge: s?.fault === "valve" ? "ACTUATOR JAMMED" : "Equal-Percentage Trim",
    rows: [
      ["Valve Opening", `${Math.round(s?.valve_position_pct ?? 85)}%`],
      ["Flow Coefficient (Cv)", `${Math.round(s?.valve_flow_coefficient ?? 361)}`],
      ["Actuator Torque", `${Number(s?.valve_actuator_torque_nm ?? 85).toFixed(1)} N·m`],
      ["Status", s?.fault === "valve" ? "Feedback Mismatch" : "Remote Auto"],
    ],
  }),
  pipe: (s) => ({
    title: "150 m Transfer Line (API 5L X65)",
    badge: s?.fault && s.fault !== "none" ? `FAULT: ${s.fault.toUpperCase()}` : "400 mm · MAOP 20 bar",
    rows: [
      ["Mass / Vol Flow", `${Math.round(s?.pipeline_flow_rate_m3h ?? 1800)} m³/h`],
      ["Inlet → Outlet", `${Number(s?.pipeline_inlet_pressure_bar ?? 6.7).toFixed(2)} → ${Number(s?.pipeline_outlet_pressure_bar ?? 6.4).toFixed(2)} bar`],
      ["Reynolds / Head Loss", `${Math.round(s?.pipeline_reynolds ?? 148420).toLocaleString()} · ${Number(s?.pipeline_head_loss_m ?? 3.06).toFixed(2)} m`],
      ["Von Mises / Safety", `${Number(s?.fea_von_mises_mpa ?? 12.2).toFixed(1)} MPa (${Number(s?.fea_safety_factor ?? 36.7).toFixed(1)}×)`],
    ],
  }),
  tank: (s) => ({
    title: "Shore Storage Tank TK-101",
    badge: "Fixed-Roof Cylindrical",
    rows: [
      ["Fill Level", `${Number(s?.tank_level_pct ?? 45).toFixed(2)}%`],
      ["Stored Volume", `${Math.round(s?.tank_current_volume_m3 ?? 27000).toLocaleString()} / 60,000 m³`],
      ["Crude Oil Temp", `${Number(s?.pipeline_fluid_temp_c ?? 25).toFixed(1)} °C`],
      ["Receiving State", "Active Offload"],
    ],
  }),
};

export function HeroTopologyCanvas({ state, running, paused, onOpen3D, onToggleFault, onEnableWebGL }) {
  const canvasRef = useRef(null);
  const [overlayMode, setOverlayMode] = useState("process"); // process | stress
  const [selectedAsset, setSelectedAsset] = useState(null);
  const stateRef = useRef({ state, running, paused, overlayMode, selectedAsset });
  stateRef.current = { state, running, paused, overlayMode, selectedAsset };

  useEffect(() => {
    let rafId = 0;
    let animT = 0;

    function draw() {
      const c = canvasRef.current;
      if (!c || !c.parentElement) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      const rect = c.parentElement.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const targetW = Math.max(10, Math.floor(rect.width * dpr));
      const targetH = Math.max(10, Math.floor(rect.height * dpr));
      if (c.width !== targetW || c.height !== targetH) {
        c.width = targetW;
        c.height = targetH;
      }

      const ctx = c.getContext("2d");
      const W = c.width / dpr;
      const H = c.height / dpr;
      const { state: s, running: isRun, paused: isPause, overlayMode: mode } = stateRef.current;
      const fault = s?.fault || "none";
      const flow = Number(s?.pipeline_flow_rate_m3h ?? 1800);
      const rpm = Number(s?.pump_rpm ?? 1450);
      const tankLevel = Number(s?.tank_level_pct ?? 45);
      const seaState = Number(s?.ship_sea_state ?? 2);

      animT += 0.016;
      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Twilight Sunset Sky
      const horizonY = H * 0.44;
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, "#07132a");
      sky.addColorStop(0.45, "#163564");
      sky.addColorStop(0.78, "#4c436b");
      sky.addColorStop(1, "#c97856");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, horizonY);

      // Subtle stars in upper twilight
      ctx.fillStyle = "rgba(226, 232, 240, 0.45)";
      for (let stIdx = 0; stIdx < 16; stIdx++) {
        const sx = ((stIdx * 97 + 43) % 100) * 0.01 * W;
        const sy = ((stIdx * 53 + 17) % 55) * 0.01 * horizonY;
        const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(animT * 1.4 + stIdx));
        ctx.globalAlpha = twinkle * 0.6;
        ctx.fillRect(sx, sy, 1.5, 1.5);
      }
      ctx.globalAlpha = 1;

      const sunG = ctx.createRadialGradient(W * 0.56, horizonY, 5, W * 0.56, horizonY, W * 0.48);
      sunG.addColorStop(0, "rgba(254, 215, 170, 0.78)");
      sunG.addColorStop(0.35, "rgba(251, 146, 60, 0.34)");
      sunG.addColorStop(0.7, "rgba(139, 92, 246, 0.12)");
      sunG.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = sunG;
      ctx.fillRect(0, 0, W, horizonY);

      // Soft lit dusk cloud streaks across sunset sky
      for (let c = 0; c < 6; c++) {
        const cx = W * (0.18 + c * 0.13) + Math.sin(animT * 0.08 + c) * 6;
        const cy = horizonY * (0.28 + (c % 3) * 0.16);
        const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, W * 0.14);
        cg.addColorStop(0, "rgba(253, 186, 116, 0.24)");
        cg.addColorStop(0.5, "rgba(148, 163, 184, 0.1)");
        cg.addColorStop(1, "rgba(15, 23, 42, 0)");
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.ellipse(cx, cy, W * 0.15, 16, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Distant coastline silhouette
      ctx.fillStyle = "#16243d";
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(W * 0.22, horizonY - 9);
      ctx.lineTo(W * 0.45, horizonY - 4);
      ctx.lineTo(W * 0.66, horizonY - 16);
      ctx.lineTo(W * 0.84, horizonY - 11);
      ctx.lineTo(W, horizonY - 7);
      ctx.lineTo(W, horizonY);
      ctx.closePath();
      ctx.fill();

      // Lighthouse sweeping beam on far left headland
      const lhX = W * 0.04;
      const lhY = horizonY - 12;
      ctx.fillStyle = "#cbd5e1";
      ctx.fillRect(lhX - 2, lhY, 4, 12);
      const beamAngle = Math.sin(animT * 0.6) * 0.25;
      ctx.save();
      ctx.translate(lhX, lhY);
      ctx.rotate(beamAngle);
      const beamG = ctx.createLinearGradient(0, 0, 140, 0);
      beamG.addColorStop(0, "rgba(254, 240, 138, 0.35)");
      beamG.addColorStop(1, "rgba(254, 240, 138, 0)");
      ctx.fillStyle = beamG;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(140, -14);
      ctx.lineTo(140, 14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 2. Harbor Water
      const wat = ctx.createLinearGradient(0, horizonY, 0, H);
      wat.addColorStop(0, "#2a4a73");
      wat.addColorStop(0.3, "#17365e");
      wat.addColorStop(1, "#091a32");
      ctx.fillStyle = wat;
      ctx.fillRect(0, horizonY, W, H - horizonY);

      const watGlow = ctx.createLinearGradient(0, horizonY, 0, H * 0.75);
      watGlow.addColorStop(0, "rgba(251, 146, 60, 0.28)");
      watGlow.addColorStop(1, "rgba(251, 146, 60, 0)");
      ctx.fillStyle = watGlow;
      ctx.fillRect(W * 0.35, horizonY, W * 0.45, H * 0.3);

      ctx.strokeStyle = "rgba(186, 230, 253, 0.14)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 10; i++) {
        const wy = horizonY + 8 + i * ((H * 0.34) / 10);
        const amp = (10 + seaState * 2.5) * Math.sin(animT * 1.2 + i);
        ctx.beginPath();
        ctx.moveTo(0, wy);
        ctx.bezierCurveTo(W * 0.25, wy + amp * 0.16, W * 0.65, wy - amp * 0.16, W, wy);
        ctx.stroke();
      }

      // 3. Wet Concrete Jetty Deck + Specular Sheen + Yellow/Black Hazard Edge + Safety Handrails
      const deckTopY = H * 0.56;
      const concreteG = ctx.createLinearGradient(0, deckTopY, 0, H);
      concreteG.addColorStop(0, "#64748b");
      concreteG.addColorStop(0.35, "#475569");
      concreteG.addColorStop(0.75, "#334155");
      concreteG.addColorStop(1, "#1e293b");
      ctx.fillStyle = concreteG;
      ctx.beginPath();
      ctx.moveTo(W * 0.05, H);
      ctx.lineTo(W * 0.14, H * 0.62);
      ctx.lineTo(W * 0.96, deckTopY);
      ctx.lineTo(W, H * 0.57);
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();

      // Wet concrete puddle reflection shimmer (mirrors sunset & pipe glow on foreground deck)
      const wetG = ctx.createRadialGradient(W * 0.56, H * 0.84, 15, W * 0.56, H * 0.84, W * 0.36);
      wetG.addColorStop(0, "rgba(253, 186, 116, 0.22)");
      wetG.addColorStop(0.45, "rgba(34, 197, 94, 0.11)");
      wetG.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = wetG;
      ctx.beginPath();
      ctx.ellipse(W * 0.56, H * 0.84, W * 0.32, H * 0.13, -0.05, 0, Math.PI * 2);
      ctx.fill();

      // Quay side drop wall & pilings under left-front edge
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.moveTo(W * 0.05, H);
      ctx.lineTo(W * 0.14, H * 0.62);
      ctx.lineTo(W * 0.19, H * 0.64);
      ctx.lineTo(W * 0.11, H);
      ctx.closePath();
      ctx.fill();

      // Yellow-and-black hazard stripe quay edge along pier apron
      const hazSteps = 18;
      for (let hi = 0; hi < hazSteps; hi++) {
        const u0 = hi / hazSteps;
        const u1 = (hi + 0.7) / hazSteps;
        const x0 = W * 0.05 + (W * 0.14 - W * 0.05) * u0;
        const y0 = H + (H * 0.62 - H) * u0;
        const x1 = W * 0.05 + (W * 0.14 - W * 0.05) * u1;
        const y1 = H + (H * 0.62 - H) * u1;
        ctx.strokeStyle = hi % 2 === 0 ? "#facc15" : "#0f172a";
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(x0 + 4, y0);
        ctx.lineTo(x1 + 4, y1);
        ctx.stroke();
      }

      // Crisp Yellow Industrial Safety Handrails on Pier Foreground Left Corner
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 2.2;
      const railPts = [
        [W * 0.135, H * 0.94],
        [W * 0.175, H * 0.78],
        [W * 0.215, H * 0.63],
        [W * 0.38, H * 0.59],
      ];
      [26, 14].forEach((hOff) => {
        ctx.beginPath();
        railPts.forEach(([rx, ry], idx) => (idx === 0 ? ctx.moveTo(rx, ry - hOff) : ctx.lineTo(rx, ry - hOff)));
        ctx.stroke();
      });
      railPts.forEach(([rx, ry]) => {
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx, ry - 27);
        ctx.stroke();
      });

      // Yellow safety deck striping & concrete slab seams
      ctx.strokeStyle = "rgba(250, 204, 21, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(W * 0.21, H * 0.94);
      ctx.lineTo(W * 0.84, H * 0.7);
      ctx.stroke();

      ctx.strokeStyle = "rgba(15, 23, 42, 0.35)";
      ctx.lineWidth = 1;
      for (let i = 1; i <= 7; i++) {
        const px = W * (0.16 + i * 0.11);
        ctx.beginPath();
        ctx.moveTo(px, H * 0.6);
        ctx.lineTo(px - W * 0.06, H);
        ctx.stroke();
      }

      // Distant Harbor Vessel (MT Coral Sea) & Escort Tug across outer channel
      const ship2Bob = Math.sin(animT * 1.15 + 1.2) * (1.2 + seaState * 0.45);
      ctx.save();
      ctx.translate(0, ship2Bob);
      ctx.fillStyle = "rgba(4, 10, 22, 0.4)";
      ctx.beginPath();
      ctx.ellipse(W * 0.64, H * 0.475, 62, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#9a3412";
      ctx.beginPath();
      ctx.moveTo(W * 0.57, H * 0.455);
      ctx.lineTo(W * 0.71, H * 0.455);
      ctx.lineTo(W * 0.725, H * 0.44);
      ctx.lineTo(W * 0.565, H * 0.44);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(W * 0.568, H * 0.427, W * 0.145, 7);
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(W * 0.576, H * 0.402, 22, 13);
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(W * 0.58, H * 0.406, 12, 3);
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(W * 0.586, H * 0.402);
      ctx.lineTo(W * 0.586, H * 0.382);
      ctx.stroke();
      ctx.restore();

      // Pier Light Poles
      [
        [W * 0.42, H * 0.56],
        [W * 0.49, H * 0.52],
      ].forEach(([lx, ly]) => {
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx, ly - 58);
        ctx.stroke();
        const lg = ctx.createRadialGradient(lx, ly - 58, 1, lx, ly - 58, 24);
        lg.addColorStop(0, "rgba(254, 240, 138, 0.95)");
        lg.addColorStop(0.4, "rgba(251, 191, 36, 0.35)");
        lg.addColorStop(1, "rgba(251, 191, 36, 0)");
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, ly - 58, 24, 0, Math.PI * 2);
        ctx.fill();
      });

      // 4. Oil Tanker Ship "NEXAFLOW" (Heave + Pitch/Roll + Wake + Mooring + Radar + Smoke)
      const bob = Math.sin(animT * 1.45) * (1.8 + seaState * 0.7);
      const shipTilt = Math.sin(animT * 0.95) * (0.008 + seaState * 0.0045);
      const shipCx = W * 0.21;
      const shipCy = H * 0.46;

      // Animated water wake / foam rings beneath hull
      ctx.fillStyle = "rgba(4, 10, 22, 0.52)";
      ctx.beginPath();
      ctx.ellipse(shipCx, H * 0.57, W * 0.17, 14, -0.08, 0, Math.PI * 2);
      ctx.fill();
      for (let wIdx = 0; wIdx < 3; wIdx++) {
        const wPhase = (animT * 0.55 + wIdx * 0.33) % 1;
        ctx.strokeStyle = `rgba(186, 230, 253, ${(1 - wPhase) * 0.32})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(shipCx, H * 0.545 + bob * 0.5, W * (0.145 + wPhase * 0.05), 11 + wPhase * 6, -0.07, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Compute dynamic manifold & mooring points in world space
      const localManifoldX = W * 0.19 - shipCx;
      const localManifoldY = H * 0.47 - shipCy;
      const cosT = Math.cos(shipTilt);
      const sinT = Math.sin(shipTilt);
      const maniX = shipCx + localManifoldX * cosT - localManifoldY * sinT;
      const maniY = shipCy + bob + localManifoldX * sinT + localManifoldY * cosT;

      const bowLocalX = W * 0.065 - shipCx;
      const bowLocalY = H * 0.44 - shipCy;
      const bowX = shipCx + bowLocalX * cosT - bowLocalY * sinT;
      const bowY = shipCy + bob + bowLocalX * sinT + bowLocalY * cosT;

      const sternLocalX = W * 0.34 - shipCx;
      const sternLocalY = H * 0.40 - shipCy;
      const sternX = shipCx + sternLocalX * cosT - sternLocalY * sinT;
      const sternY = shipCy + bob + sternLocalX * sinT + sternLocalY * cosT;

      // Yellow Pier Bollards & Dynamic Mooring Hawser Lines
      const bollard1 = [W * 0.14, H * 0.64];
      const bollard2 = [W * 0.32, H * 0.60];
      [bollard1, bollard2].forEach(([bxP, byP]) => {
        ctx.fillStyle = "#facc15";
        ctx.fillRect(bxP - 3, byP - 7, 6, 8);
      });
      ctx.strokeStyle = "rgba(226, 232, 240, 0.55)";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(bowX, bowY);
      ctx.quadraticCurveTo((bowX + bollard1[0]) / 2, Math.max(bowY, bollard1[1]) + 10, bollard1[0], bollard1[1] - 4);
      ctx.moveTo(sternX, sternY);
      ctx.quadraticCurveTo((sternX + bollard2[0]) / 2, Math.max(sternY, bollard2[1]) + 8, bollard2[0], bollard2[1] - 4);
      ctx.stroke();

      // Transformed Rotating/Bobbing Ship Hull & Superstructure
      ctx.save();
      ctx.translate(shipCx, shipCy + bob);
      ctx.rotate(shipTilt);
      ctx.translate(-shipCx, -shipCy);

      const redHull = ctx.createLinearGradient(0, H * 0.42, 0, H * 0.56);
      redHull.addColorStop(0, "#b91c1c");
      redHull.addColorStop(1, "#450a0a");
      ctx.fillStyle = redHull;
      ctx.beginPath();
      ctx.moveTo(W * 0.055, H * 0.49);
      ctx.lineTo(W * 0.08, H * 0.555);
      ctx.lineTo(W * 0.22, H * 0.555);
      ctx.lineTo(W * 0.37, H * 0.44);
      ctx.lineTo(W * 0.365, H * 0.4);
      ctx.lineTo(W * 0.05, H * 0.45);
      ctx.closePath();
      ctx.fill();

      // White waterline foam stripe
      ctx.strokeStyle = "rgba(226, 232, 240, 0.42)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(W * 0.075, H * 0.545);
      ctx.lineTo(W * 0.22, H * 0.548);
      ctx.lineTo(W * 0.365, H * 0.435);
      ctx.stroke();

      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.moveTo(W * 0.045, H * 0.415);
      ctx.lineTo(W * 0.055, H * 0.49);
      ctx.lineTo(W * 0.21, H * 0.5);
      ctx.lineTo(W * 0.37, H * 0.405);
      ctx.lineTo(W * 0.37, H * 0.365);
      ctx.lineTo(W * 0.19, H * 0.39);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Hull portholes & painted "NEXAFLOW" ship name
      ctx.fillStyle = "rgba(253, 224, 71, 0.85)";
      for (let ph = 0; ph < 5; ph++) {
        ctx.beginPath();
        ctx.arc(W * (0.09 + ph * 0.03), H * (0.455 - ph * 0.008), 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(W * 0.125, H * 0.478);
      ctx.rotate(-0.18);
      ctx.fillStyle = "rgba(248, 250, 252, 0.92)";
      ctx.font = "700 10.5px Segoe UI, sans-serif";
      ctx.fillText("NEXAFLOW", 0, 0);
      ctx.restore();

      // Maroon Cargo Deck + Domes + Catwalk
      ctx.fillStyle = "#7f1d1d";
      ctx.beginPath();
      ctx.moveTo(W * 0.05, H * 0.415);
      ctx.lineTo(W * 0.19, H * 0.39);
      ctx.lineTo(W * 0.35, H * 0.36);
      ctx.lineTo(W * 0.22, H * 0.46);
      ctx.closePath();
      ctx.fill();

      // Raised crude cargo manifold domes on deck
      for (let d = 0; d < 4; d++) {
        const dx = W * (0.11 + d * 0.038);
        const dy = H * (0.422 - d * 0.011);
        ctx.fillStyle = "#991b1b";
        ctx.strokeStyle = "#fca5a5";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.ellipse(dx, dy, 7, 3.5, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(W * 0.11, H * 0.425);
      ctx.lineTo(W * 0.29, H * 0.375);
      ctx.stroke();

      // Hose-handling crane boom near manifold
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(W * 0.225, H * 0.415);
      ctx.lineTo(W * 0.225, H * 0.335);
      ctx.lineTo(W * 0.185, H * 0.36);
      ctx.stroke();

      // Bridge Superstructure (aft-right on ship)
      const bx = W * 0.255;
      const by = H * 0.21;
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(bx, by + 26, W * 0.085, H * 0.13);
      ctx.fillStyle = "#cbd5e1";
      ctx.fillRect(bx + 10, by + 10, W * 0.065, 20);
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(bx + 4, by, W * 0.075, 13);
      ctx.fillStyle = "#fbbf24";
      for (let w = 0; w < 6; w++) {
        ctx.fillRect(bx + 8 + w * 9, by + 4, 5, 4);
        ctx.fillRect(bx + 12 + w * 8, by + 16, 4, 3);
      }
      // Funnel + Animated Exhaust Smoke Plume
      const fX = bx + W * 0.045;
      const fY = by - 12;
      ctx.fillStyle = "#dc2626";
      ctx.fillRect(fX, fY, 10, 14);
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(fX, fY - 4, 10, 4);
      for (let sm = 0; sm < 5; sm++) {
        const smPhase = (animT * 0.42 + sm * 0.2) % 1;
        const smX = fX + 5 - smPhase * 28;
        const smY = fY - 7 - smPhase * 22 + Math.sin(animT * 2 + sm) * 2;
        ctx.fillStyle = `rgba(203, 213, 225, ${(1 - smPhase) * 0.26})`;
        ctx.beginPath();
        ctx.arc(smX, smY, 3 + smPhase * 7, 0, Math.PI * 2);
        ctx.fill();
      }

      // Radar Mast + Rotating Radar Scanner + Blinking Nav Strobe
      const mastX = bx + W * 0.032;
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(mastX, by);
      ctx.lineTo(mastX, by - 32);
      ctx.stroke();
      const radarSpan = Math.cos(animT * 3.8) * 11;
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(mastX - radarSpan, by - 22);
      ctx.lineTo(mastX + radarSpan, by - 22);
      ctx.stroke();
      // Masthead strobe light
      const strobeOn = Math.sin(animT * 4.5) > 0.2;
      ctx.fillStyle = strobeOn ? "#fef08a" : "rgba(254, 240, 138, 0.25)";
      ctx.beginPath();
      ctx.arc(mastX, by - 34, strobeOn ? 3 : 2, 0, Math.PI * 2);
      ctx.fill();
      // Bow mast + green starboard nav light
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(W * 0.105, H * 0.41);
      ctx.lineTo(W * 0.105, H * 0.26);
      ctx.stroke();
      ctx.fillStyle = strobeOn ? "#22c55e" : "#14532d";
      ctx.beginPath();
      ctx.arc(W * 0.105, H * 0.26, 2.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // 5. Loading Arm (flexing from live manifold) -> Pump -> Valve -> Pipeline -> Tank
      const pumpX = W * 0.375;
      const pumpY = H * 0.72;
      const pipeEndX = W * 0.8;
      const pipeEndY = H * 0.595;
      const valveX = pumpX + 26 + (pipeEndX - (pumpX + 26)) * 0.34;
      const valveY = pumpY - 2 + (pipeEndY - (pumpY - 2)) * 0.34;

      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 11;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(maniX, maniY);
      ctx.lineTo(W * 0.19, H * 0.68);
      ctx.lineTo(pumpX - 38, pumpY + 8);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(maniX, maniY - 2);
      ctx.lineTo(W * 0.19, H * 0.68 - 2);
      ctx.lineTo(pumpX - 38, pumpY + 6);
      ctx.stroke();

      // 6. Pump Plinth & Centrifugal Pump
      ctx.fillStyle = "#475569";
      ctx.beginPath();
      ctx.moveTo(pumpX - 78, pumpY + 38);
      ctx.lineTo(pumpX + 42, pumpY + 18);
      ctx.lineTo(pumpX + 54, pumpY + 34);
      ctx.lineTo(pumpX - 66, pumpY + 56);
      ctx.closePath();
      ctx.fill();

      const motG = ctx.createLinearGradient(pumpX - 62, pumpY - 12, pumpX - 62, pumpY + 32);
      motG.addColorStop(0, "#3b82f6");
      motG.addColorStop(0.35, "#1d4ed8");
      motG.addColorStop(1, "#172554");
      ctx.fillStyle = fault === "pump" ? "#991b1b" : motG;
      ctx.beginPath();
      ctx.roundRect(pumpX - 64, pumpY - 6, 56, 36, 7);
      ctx.fill();
      ctx.strokeStyle = "rgba(147, 197, 253, 0.35)";
      ctx.lineWidth = 1.5;
      for (let f = 0; f < 6; f++) {
        ctx.beginPath();
        ctx.moveTo(pumpX - 56, pumpY + f * 5.2);
        ctx.lineTo(pumpX - 16, pumpY + f * 5.2);
        ctx.stroke();
      }

      const volG = ctx.createRadialGradient(pumpX + 12, pumpY + 6, 3, pumpX + 12, pumpY + 6, 22);
      volG.addColorStop(0, fault === "pump" ? "#f87171" : "#60a5fa");
      volG.addColorStop(0.6, fault === "pump" ? "#dc2626" : "#1d4ed8");
      volG.addColorStop(1, "#0f172a");
      ctx.fillStyle = volG;
      ctx.beginPath();
      ctx.arc(pumpX + 12, pumpY + 6, 21, 0, Math.PI * 2);
      ctx.fill();

      const impAng = isRun && !isPause && rpm > 10 ? animT * (rpm / 220) : 0;
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.lineWidth = 2;
      for (let a = 0; a < 4; a++) {
        const ang = impAng + (a * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(pumpX + 12, pumpY + 6);
        ctx.lineTo(pumpX + 12 + Math.cos(ang) * 12, pumpY + 6 + Math.sin(ang) * 12);
        ctx.stroke();
      }

      // 7. Heavy H-Frame Saddle Pipe Rack Supports & Parallel Auxiliary Return Line
      const pStartX = pumpX + 26;
      const pStartY = pumpY - 2;
      for (let i = 1; i <= 5; i++) {
        const t = i / 5.5;
        const sx = pumpX + 30 + (pipeEndX - (pumpX + 30)) * t;
        const sy = pumpY - 2 + (pipeEndY - (pumpY - 2)) * t;
        ctx.fillStyle = "#334155";
        ctx.fillRect(sx - 8, sy + 6, 16, 28);
        ctx.fillStyle = "#facc15";
        ctx.fillRect(sx - 11, sy + 5, 22, 3.5);
        ctx.fillStyle = "#475569";
        ctx.fillRect(sx - 14, sy + 30, 28, 6);
      }

      // Parallel 250 mm Vapor / Return Bypass Pipe along rack
      ctx.lineCap = "round";
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(pStartX + 4, pStartY + 14);
      ctx.lineTo(pipeEndX - 2, pipeEndY + 14);
      ctx.stroke();
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pStartX + 4, pStartY + 12.5);
      ctx.lineTo(pipeEndX - 2, pipeEndY + 12.5);
      ctx.stroke();

      // 8. Main Stainless Pipeline + Glowing Stream (or FEA Stress Heatmap Overlay)
      ctx.lineCap = "butt";
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.moveTo(pStartX, pStartY);
      ctx.lineTo(pipeEndX, pipeEndY);
      ctx.stroke();
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(pStartX, pStartY - 2);
      ctx.lineTo(pipeEndX, pipeEndY - 2);
      ctx.stroke();

      let flowStroke;
      let glowCol = "#22c55e";
      if (mode === "stress") {
        const stressG = ctx.createLinearGradient(pStartX, pStartY, pipeEndX, pipeEndY);
        if (fault === "none") {
          stressG.addColorStop(0, "#0ea5e9");
          stressG.addColorStop(0.5, "#22c55e");
          stressG.addColorStop(1, "#10b981");
          glowCol = "#38bdf8";
        } else {
          stressG.addColorStop(0, "#f59e0b");
          stressG.addColorStop(0.55, "#ef4444");
          stressG.addColorStop(1, "#f97316");
          glowCol = "#ef4444";
        }
        flowStroke = stressG;
      } else {
        flowStroke = "rgba(34, 197, 94, 0.88)";
        if (fault === "leak" || fault === "blockage") {
          flowStroke = "rgba(239, 68, 68, 0.88)";
          glowCol = "#ef4444";
        } else if (fault === "surge") {
          flowStroke = "rgba(245, 158, 11, 0.92)";
          glowCol = "#f59e0b";
        } else if (flow < 50) {
          flowStroke = "rgba(100, 116, 139, 0.5)";
          glowCol = "#64748b";
        }
      }

      ctx.save();
      ctx.shadowColor = glowCol;
      ctx.shadowBlur = 16;
      ctx.strokeStyle = flowStroke;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(pStartX, pStartY);
      ctx.lineTo(pipeEndX, pipeEndY);
      ctx.stroke();
      ctx.restore();

      if (isRun && !isPause && flow > 30) {
        const numArrows = 10;
        const speed = (flow / 1800) * 0.45;
        const pipeAngle = Math.atan2(pipeEndY - pStartY, pipeEndX - pStartX);
        for (let i = 0; i < numArrows; i++) {
          const u = (i / numArrows + animT * speed) % 1;
          const ax = pStartX + (pipeEndX - pStartX) * u;
          const ay = pStartY + (pipeEndY - pStartY) * u;
          ctx.save();
          ctx.translate(ax, ay);
          ctx.rotate(pipeAngle);
          ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-4, -3.5);
          ctx.lineTo(2, 0);
          ctx.lineTo(-4, 3.5);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Bolted Pipe Flanges & Inline Dial Pressure Transmitters (PT-103 / PT-104)
      for (let i = 1; i <= 4; i++) {
        const u = i * 0.2;
        const fx = pStartX + (pipeEndX - pStartX) * u;
        const fy = pStartY + (pipeEndY - pStartY) * u;
        ctx.fillStyle = "#64748b";
        ctx.fillRect(fx - 3, fy - 14, 6, 28);
        ctx.fillStyle = "#e2e8f0";
        ctx.fillRect(fx - 1.5, fy - 11, 3, 4);
        ctx.fillRect(fx - 1.5, fy + 7, 3, 4);
        if (i === 1 || i === 3) {
          ctx.strokeStyle = "#94a3b8";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(fx, fy - 14);
          ctx.lineTo(fx, fy - 25);
          ctx.stroke();
          ctx.fillStyle = "#0f172a";
          ctx.strokeStyle = "#38bdf8";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(fx, fy - 28, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Smart PIG capsule on 2D topology canvas
      if (s?.pig_active) {
        const uPig = Math.max(0, Math.min(1, Number(s?.pig_position_m ?? 0) / 150));
        const px = pStartX + (pipeEndX - pStartX) * uPig;
        const py = pStartY + (pipeEndY - pStartY) * uPig;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.atan2(pipeEndY - pStartY, pipeEndX - pStartX));
        ctx.fillStyle = "#f59e0b";
        ctx.strokeStyle = "#fef08a";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-10, -6, 20, 12, 4);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Fault visualizations on pipe
      if (fault === "leak") {
        const lx = pStartX + (pipeEndX - pStartX) * 0.62;
        const ly = pStartY + (pipeEndY - pStartY) * 0.62;
        ctx.fillStyle = "rgba(239, 68, 68, 0.35)";
        ctx.beginPath();
        ctx.ellipse(lx, ly + 28, 28, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        for (let d = 0; d < 12; d++) {
          const dt = (animT * 2.5 + d * 0.19) % 1;
          const dx = lx + Math.sin(d * 2.1) * 14 * dt;
          const dy = ly + 6 + 24 * dt * dt;
          ctx.fillStyle = `rgba(248, 113, 113, ${1 - dt})`;
          ctx.beginPath();
          ctx.arc(dx, dy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (fault === "blockage") {
        const bxPos = pStartX + (pipeEndX - pStartX) * 0.78;
        const byPos = pStartY + (pipeEndY - pStartY) * 0.78;
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(bxPos, byPos, 15 + Math.sin(animT * 4) * 3, 0, Math.PI * 2);
        ctx.stroke();
      } else if (fault === "surge") {
        for (let r = 0; r < 3; r++) {
          const u = ((animT * 0.9 + r * 0.33) % 1);
          const sx = pStartX + (pipeEndX - pStartX) * u;
          const sy = pStartY + (pipeEndY - pStartY) * u;
          ctx.strokeStyle = `rgba(251, 191, 36, ${1 - u})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(sx, sy, 14 + u * 16, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 9. Red Flanged Gate Valve (animated handwheel + open/closed indicator)
      const isPipeOpen = s?.pipe_open !== false;
      const valveLift = (Number(s?.valve_position_pct ?? 85) / 100) * 10;
      ctx.fillStyle = !isPipeOpen ? "#64748b" : fault === "valve" ? "#f59e0b" : "#b91c1c";
      ctx.beginPath();
      ctx.roundRect(valveX - 14, valveY - 14, 28, 28, 5);
      ctx.fill();
      ctx.strokeStyle = !isPipeOpen ? "#ef4444" : "#fca5a5";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(valveX, valveY - 14);
      ctx.lineTo(valveX, valveY - 24 - valveLift);
      ctx.stroke();
      ctx.strokeStyle = !isPipeOpen ? "#94a3b8" : "#dc2626";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(valveX, valveY - 25 - valveLift, 16, 5, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Inline Zone Isolation Valve Indicators (Z1, Z2, Z3)
      const zoneStates = [s?.zone_1_open !== false, s?.zone_2_open !== false, s?.zone_3_open !== false];
      [0.16, 0.56, 0.84].forEach((zu, zIdx) => {
        const zx = pStartX + (pipeEndX - pStartX) * zu;
        const zy = pStartY + (pipeEndY - pStartY) * zu;
        const zOpen = zoneStates[zIdx] && isPipeOpen;
        ctx.fillStyle = zOpen ? "#22c55e" : "#ef4444";
        ctx.beginPath();
        ctx.arc(zx, zy - 14, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#040d1a";
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      // 10. Shore Storage Tank TK-101 with animated fluid sight-glass
      const tX = W * 0.785;
      const tY = H * 0.3;
      const tW = W * 0.165;
      const tH = H * 0.34;
      ctx.fillStyle = "#475569";
      ctx.beginPath();
      ctx.ellipse(tX + tW / 2, tY + tH + 3, tW * 0.53, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      const tankG = ctx.createLinearGradient(tX, 0, tX + tW, 0);
      tankG.addColorStop(0, "#94a3b8");
      tankG.addColorStop(0.28, "#f8fafc");
      tankG.addColorStop(0.55, "#cbd5e1");
      tankG.addColorStop(1, "#64748b");
      ctx.fillStyle = tankG;
      ctx.fillRect(tX, tY, tW, tH);

      // Painted "TK-101" label stencil on tank shell
      ctx.fillStyle = "#1e293b";
      ctx.font = "800 13px Segoe UI, sans-serif";
      ctx.fillText("TK-101", tX + tW * 0.44, tY + tH * 0.34);

      // Vertical Glass Sight-Level Gauge glowing green (or red on leak)
      const fillH = Math.max(8, tH * (tankLevel / 100));
      ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      ctx.fillRect(tX + tW * 0.14, tY + 10, 11, tH - 14);
      ctx.save();
      ctx.shadowColor = fault === "leak" ? "#ef4444" : "#22c55e";
      ctx.shadowBlur = 10;
      ctx.fillStyle = fault === "leak" ? "rgba(239, 68, 68, 0.88)" : "rgba(34, 197, 94, 0.88)";
      ctx.fillRect(tX + tW * 0.145, tY + tH - fillH, 9, fillH - 4);
      ctx.restore();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.9)";
      ctx.lineWidth = 1.4;
      ctx.strokeRect(tX + tW * 0.14, tY + 10, 11, tH - 14);

      ctx.fillStyle = tankG;
      ctx.beginPath();
      ctx.ellipse(tX + tW / 2, tY + tH, tW / 2, 10, 0, 0, Math.PI);
      ctx.fill();

      ctx.fillStyle = "#e2e8f0";
      ctx.beginPath();
      ctx.ellipse(tX + tW / 2, tY, tW / 2, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(tX + tW / 2, tY - 5, tW * 0.47, 9.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Detailed External Black Spiral Staircase along right flank
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(tX + tW * 0.62, tY + 5);
      ctx.quadraticCurveTo(tX + tW * 0.96, tY + tH * 0.35, tX + tW * 0.99, tY + tH * 0.9);
      ctx.stroke();
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 1.3;
      for (let st = 0; st < 12; st++) {
        const u = st / 11;
        const sx = tX + tW * (0.64 + u * 0.35);
        const sy = tY + 8 + u * (tH * 0.82);
        ctx.beginPath();
        ctx.moveTo(sx - 5, sy);
        ctx.lineTo(sx + 4, sy);
        ctx.stroke();
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    }

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const fault = state?.fault || "none";
  const rpm = Math.round(state?.pump_rpm ?? 1450);
  const pumpP = Number(state?.pump_discharge_pressure_bar ?? 9.4).toFixed(1);
  const valve = Math.round(state?.valve_position_pct ?? 85);
  const cv = Math.round(state?.valve_flow_coefficient ?? 361);
  const flow = Math.round(state?.pipeline_flow_rate_m3h ?? 1800);
  const inlet = Number(state?.pipeline_inlet_pressure_bar ?? 6.7).toFixed(1);
  const tank = Number(state?.tank_level_pct ?? 45).toFixed(1);
  const temp = Number(state?.pipeline_fluid_temp_c ?? 25).toFixed(1);

  const inspectorData = selectedAsset ? ASSET_INSPECTOR[selectedAsset]?.(state) : null;

  return (
    <div className="hero-twin-card">
      <canvas ref={canvasRef} onClick={() => setSelectedAsset(null)} />
      <div className="hero-left-badges">
        <button
          className={`hero-chip ${overlayMode === "process" ? "active-mode" : ""}`}
          onClick={() => setOverlayMode("process")}
        >
          Process Flow
        </button>
        <button
          className={`hero-chip ${overlayMode === "stress" ? "active-mode" : ""}`}
          onClick={() => setOverlayMode("stress")}
        >
          FEA Stress Map
        </button>
        {onEnableWebGL && (
          <button className="hero-chip" onClick={onEnableWebGL}>
            Real 3D WebGL
          </button>
        )}
      </div>

      <div className="hero-title-pill">NEXAFLOW – Physical Process Topology</div>
      <div className="hero-top-actions">
        <button className="hero-chip" onClick={onOpen3D}>
          Open Full 3D Orbit ↗
        </button>
        <button className="hero-chip" onClick={onToggleFault}>
          {fault === "none" ? "Test Leak Fault" : "Clear Fault"}
        </button>
      </div>

      <div
        className={`callout-card ${selectedAsset === "ship" ? "selected" : ""}`}
        style={{ left: "29%", top: "18%" }}
        onClick={() => setSelectedAsset((cur) => (cur === "ship" ? null : "ship"))}
        title="Click to inspect vessel telemetry"
      >
        <div className="callout-title">NEXAFLOW</div>
        <div className="callout-stem" style={{ height: "34px" }}>
          <div className="callout-dot" />
        </div>
      </div>

      <div
        className={`callout-card ${fault === "pump" ? "fault" : ""} ${selectedAsset === "pump" ? "selected" : ""}`}
        style={{ left: "39%", top: "53%" }}
        onClick={() => setSelectedAsset((cur) => (cur === "pump" ? null : "pump"))}
        title="Click to inspect pump telemetry"
      >
        <div className="callout-title">Pump</div>
        <div className="callout-sub tnum">
          {rpm} RPM
          <br />
          {pumpP} bar
        </div>
        <div className="callout-stem" style={{ height: "28px" }}>
          <div className="callout-dot" />
        </div>
      </div>

      <div
        className={`callout-card ${fault === "valve" ? "fault" : ""} ${selectedAsset === "valve" ? "selected" : ""}`}
        style={{ left: "53.5%", top: "50%" }}
        onClick={() => setSelectedAsset((cur) => (cur === "valve" ? null : "valve"))}
        title="Click to inspect valve telemetry"
      >
        <div className="callout-title">Valve</div>
        <div className="callout-sub tnum">
          {valve}% Open
          <br />
          Cv: {cv}
        </div>
        <div className="callout-stem" style={{ height: "26px" }}>
          <div className="callout-dot" />
        </div>
      </div>

      <div
        className={`callout-card ${fault === "leak" || fault === "blockage" || fault === "surge" ? "fault" : ""} ${selectedAsset === "pipe" ? "selected" : ""}`}
        style={{ left: "67%", top: "50%" }}
        onClick={() => setSelectedAsset((cur) => (cur === "pipe" ? null : "pipe"))}
        title="Click to inspect pipeline telemetry"
      >
        <div className="callout-title">Pipeline</div>
        <div className="callout-sub tnum">
          {flow} m³/h
          <br />
          {inlet} bar
        </div>
        <div className="callout-stem" style={{ height: "28px" }}>
          <div className="callout-dot" />
        </div>
      </div>

      <div
        className={`callout-card ${selectedAsset === "tank" ? "selected" : ""}`}
        style={{ left: "87.5%", top: "22%" }}
        onClick={() => setSelectedAsset((cur) => (cur === "tank" ? null : "tank"))}
        title="Click to inspect shore tank TK-101"
      >
        <div className="callout-title">TK-101</div>
        <div className="callout-sub tnum">
          {tank}%
          <br />
          {temp} °C
        </div>
        <div className="callout-stem" style={{ height: "22px" }}>
          <div className="callout-dot" />
        </div>
      </div>

      {inspectorData && (
        <div className="hero-inspector-hud">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "5px" }}>
            <b style={{ fontSize: "11.5px", color: "#f8fafc" }}>{inspectorData.title}</b>
            <button
              onClick={() => setSelectedAsset(null)}
              style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: "12px" }}
            >
              ✕
            </button>
          </div>
          <div className="kpi-sub-pill teal" style={{ marginBottom: "6px" }}>
            {inspectorData.badge}
          </div>
          {inspectorData.rows.map(([k, v]) => (
            <div key={k} className="sys-status-row" style={{ padding: "3px 0", fontSize: "11px" }}>
              <span className="sys-lbl">{k}</span>
              <span className="sys-val tnum c-cyan">{v}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Orbit3DCanvas({ state, running, paused }) {
  const canvasRef = useRef(null);
  const [yawDeg, setYawDeg] = useState(32);
  const [autoOrbit, setAutoOrbit] = useState(false);
  const cameraRef = useRef({ yaw: 0.55, pitch: 0.38, zoom: 1.0, dragging: false, lx: 0, ly: 0, auto: false });
  cameraRef.current.auto = autoOrbit;
  const stateRef = useRef({ state, running, paused });
  stateRef.current = { state, running, paused };

  useEffect(() => {
    const onUp = () => {
      cameraRef.current.dragging = false;
    };
    const onMove = (e) => {
      if (!cameraRef.current.dragging) return;
      cameraRef.current.yaw += (e.clientX - cameraRef.current.lx) * 0.008;
      cameraRef.current.pitch = Math.max(0.08, Math.min(1.35, cameraRef.current.pitch + (e.clientY - cameraRef.current.ly) * 0.006));
      cameraRef.current.lx = e.clientX;
      cameraRef.current.ly = e.clientY;
      setYawDeg(Math.round((cameraRef.current.yaw * 180) / Math.PI));
    };
    window.addEventListener("mouseup", onUp);
    window.addEventListener("mousemove", onMove);
    return () => {
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("mousemove", onMove);
    };
  }, []);

  useEffect(() => {
    let rafId = 0;
    let animT = 0;

    function draw() {
      const c = canvasRef.current;
      if (!c || !c.parentElement) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      const rect = c.parentElement.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const targetW = Math.max(10, Math.floor(rect.width * dpr));
      const targetH = Math.max(10, Math.floor(rect.height * dpr));
      if (c.width !== targetW || c.height !== targetH) {
        c.width = targetW;
        c.height = targetH;
      }

      const ctx = c.getContext("2d");
      const W = c.width / dpr;
      const H = c.height / dpr;
      if (cameraRef.current.auto && !cameraRef.current.dragging) {
        cameraRef.current.yaw += 0.004;
      }
      const { yaw, pitch, zoom } = cameraRef.current;
      const { state: s, running: isRun, paused: isPause } = stateRef.current;
      const fault = s?.fault || "none";
      const rpm = Math.round(s?.pump_rpm ?? 1450);
      const valve = Math.round(s?.valve_position_pct ?? 85);
      const tankPct = Number(s?.tank_level_pct ?? 45);

      animT += 0.016;
      ctx.save();
      ctx.scale(dpr, dpr);
      const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, 20, W * 0.5, H * 0.5, W * 0.7);
      bg.addColorStop(0, "#0b1f3f");
      bg.addColorStop(1, "#040c1c");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      const proj = (x, y, z) => {
        const cy = Math.cos(yaw);
        const sy = Math.sin(yaw);
        const cp = Math.cos(pitch);
        const sp = Math.sin(pitch);
        const rx = x * cy - z * sy;
        const rz = x * sy + z * cy;
        const ry = y * cp - rz * sp;
        const depth = y * sp + rz * cp;
        const scale = (680 * zoom) / Math.max(160, 680 + depth);
        return [W / 2 + rx * scale, H * 0.58 - ry * scale, depth];
      };

      // Sea reference grid
      ctx.strokeStyle = "rgba(56,189,248,0.12)";
      ctx.lineWidth = 1;
      for (let gx = -320; gx <= 320; gx += 64) {
        const [x1, y1] = proj(gx, 0, -192);
        const [x2, y2] = proj(gx, 0, 192);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      for (let gz = -192; gz <= 192; gz += 64) {
        const [x1, y1] = proj(-320, 0, gz);
        const [x2, y2] = proj(320, 0, gz);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Solid shaded 3D box builder with depth-sorted faces
      const faces = [];
      const addSolidBox = (cx, cy, cz, sx, sy, sz, faceColors, strokeCol) => {
        const verts = [
          [-sx, 0, -sz],
          [sx, 0, -sz],
          [sx, 0, sz],
          [-sx, 0, sz],
          [-sx, sy, -sz],
          [sx, sy, -sz],
          [sx, sy, sz],
          [-sx, sy, sz],
        ].map(([dx, dy, dz]) => proj(cx + dx, cy + dy, cz + dz));
        const quads = [
          [4, 5, 6, 7, faceColors.top],
          [0, 1, 5, 4, faceColors.side],
          [1, 2, 6, 5, faceColors.front],
          [2, 3, 7, 6, faceColors.side],
          [3, 0, 4, 7, faceColors.front],
        ];
        quads.forEach(([a, b, cIdx, d, fill]) => {
          const avgD = (verts[a][2] + verts[b][2] + verts[cIdx][2] + verts[d][2]) / 4;
          faces.push({
            depth: avgD,
            pts: [verts[a], verts[b], verts[cIdx], verts[d]],
            fill,
            stroke: strokeCol,
          });
        });
      };

      // Tanker Hull + Bridge
      addSolidBox(
        -215,
        0,
        0,
        74,
        24,
        34,
        { top: "#7f1d1d", side: "#991b1b", front: "#450a0a" },
        "rgba(248,113,113,0.45)"
      );
      addSolidBox(
        -260,
        24,
        0,
        22,
        28,
        24,
        { top: "#f8fafc", side: "#cbd5e1", front: "#94a3b8" },
        "rgba(148,163,184,0.6)"
      );
      // Pump skid + volute
      addSolidBox(
        -90,
        4,
        0,
        22,
        24,
        16,
        fault === "pump"
          ? { top: "#ef4444", side: "#dc2626", front: "#991b1b" }
          : { top: "#60a5fa", side: "#2563eb", front: "#1e40af" },
        "rgba(147,197,253,0.5)"
      );
      // Valve body
      addSolidBox(
        -15,
        6,
        0,
        13,
        22,
        13,
        fault === "valve"
          ? { top: "#fbbf24", side: "#d97706", front: "#92400e" }
          : { top: "#f87171", side: "#dc2626", front: "#7f1d1d" },
        "rgba(254,202,202,0.5)"
      );
      // Shore Tank TK-101 shell + internal dynamic fluid column
      const fillH = Math.max(4, 88 * (tankPct / 100));
      addSolidBox(
        205,
        0,
        0,
        46,
        90,
        46,
        { top: "#e2e8f0", side: "rgba(203,213,225,0.42)", front: "rgba(148,163,184,0.34)" },
        "rgba(226,232,240,0.65)"
      );
      addSolidBox(
        205,
        1,
        0,
        38,
        fillH,
        38,
        { top: "#4ade80", side: "rgba(34,197,94,0.7)", front: "rgba(22,163,74,0.65)" },
        "rgba(74,222,128,0.8)"
      );

      // Painter's algorithm sort (farther first)
      faces.sort((a, b) => b.depth - a.depth);
      faces.forEach((f) => {
        ctx.fillStyle = f.fill;
        ctx.strokeStyle = f.stroke;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(f.pts[0][0], f.pts[0][1]);
        ctx.lineTo(f.pts[1][0], f.pts[1][1]);
        ctx.lineTo(f.pts[2][0], f.pts[2][1]);
        ctx.lineTo(f.pts[3][0], f.pts[3][1]);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });

      // 3D Pipeline Spine + Glowing Particles
      const pA = proj(-142, 18, 0);
      const pB = proj(158, 18, 0);
      ctx.save();
      ctx.shadowColor = fault === "none" ? "#22c55e" : "#ef4444";
      ctx.shadowBlur = 14;
      ctx.strokeStyle = fault === "none" ? "#22c55e" : "#ef4444";
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(pA[0], pA[1]);
      ctx.lineTo(pB[0], pB[1]);
      ctx.stroke();
      ctx.restore();

      if (isRun && !isPause) {
        for (let i = 0; i < 12; i++) {
          const u = (i / 12 + animT * 0.42) % 1;
          const [px, py] = proj(-142 + 300 * u, 18, 0);
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(px, py, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3D Node Labels
      const labels = [
        [-215, 60, 0, "NEXAFLOW"],
        [-90, 38, 0, `Pump (${rpm} RPM)`],
        [-15, 38, 0, `Valve (${valve}%)`],
        [205, 102, 0, `TK-101 (${tankPct.toFixed(1)}%)`],
      ];
      labels.forEach(([lx, ly, lz, txt]) => {
        const [sx, sy] = proj(lx, ly, lz);
        ctx.fillStyle = "rgba(6, 18, 38, 0.85)";
        ctx.font = "bold 11px Segoe UI";
        const w = ctx.measureText(txt).width + 14;
        ctx.beginPath();
        ctx.roundRect(sx - w / 2, sy - 14, w, 20, 5);
        ctx.fill();
        ctx.strokeStyle = "rgba(56,189,248,0.4)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = "#f8fafc";
        ctx.textAlign = "center";
        ctx.fillText(txt, sx, sy);
      });

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    }

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const setPreset = (yaw, pitch, zoom = 1.0) => {
    cameraRef.current.yaw = yaw;
    cameraRef.current.pitch = pitch;
    cameraRef.current.zoom = zoom;
    setYawDeg(Math.round((yaw * 180) / Math.PI));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: "12px", minHeight: 0 }}>
      <div className="subview-hdr">
        <div className="subview-title">
          NEXAFLOW Interactive 3D Digital Twin — <span>Solid-Shaded Isometric Vessel &amp; Pipeline Twin</span>
        </div>
        <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: "11px", color: "#94a3b8", marginRight: "4px" }}>
            Drag to orbit · Scroll to zoom · Yaw: <b className="tnum">{yawDeg}°</b>
          </span>
          <button className="btn-ui" onClick={() => setPreset(0.55, 0.38, 1.0)}>
            Isometric
          </button>
          <button className="btn-ui" onClick={() => setPreset(0.0, 1.28, 1.0)}>
            Top-Down
          </button>
          <button className="btn-ui" onClick={() => setPreset(-0.4, 0.25, 1.15)}>
            Vessel Bow
          </button>
          <button className={`btn-ui ${autoOrbit ? "active-btn" : ""}`} onClick={() => setAutoOrbit((v) => !v)}>
            {autoOrbit ? "⏸ Auto-Orbit" : "⟳ Auto-Orbit"}
          </button>
        </div>
      </div>
      <div className="glass-card" style={{ flex: 1, minHeight: "400px", padding: 0, position: "relative", overflow: "hidden" }}>
        <canvas
          ref={canvasRef}
          style={{ width: "100%", height: "100%", display: "block", cursor: "grab" }}
          onMouseDown={(e) => {
            cameraRef.current.dragging = true;
            cameraRef.current.lx = e.clientX;
            cameraRef.current.ly = e.clientY;
          }}
          onWheel={(e) => {
            cameraRef.current.zoom = Math.max(0.55, Math.min(1.85, cameraRef.current.zoom - e.deltaY * 0.001));
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: "12px",
            left: "12px",
            background: "rgba(5,16,36,0.88)",
            border: "1px solid rgba(56,189,248,0.35)",
            borderRadius: "8px",
            padding: "8px 12px",
            fontSize: "11px",
            color: "#cbd5e1",
          }}
        >
          <b>3D Mesh Nodes:</b> Tanker Hull → Cargo Manifold → Centrifugal Pump → Gate Valve → 150m Transfer Line → Shore Tank TK-101
        </div>
      </div>
    </div>
  );
}
