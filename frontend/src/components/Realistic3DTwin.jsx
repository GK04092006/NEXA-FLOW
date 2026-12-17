import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

function formatLive(value, digits = 1, suffix = "") {
  return value === null || value === undefined || Number.isNaN(Number(value))
    ? "Awaiting live data"
    : `${Number(value).toFixed(digits)}${suffix}`;
}

const CAMERA_PRESETS = {
  overview: { pos: [7, 17, 32], target: [6.5, 2.2, -0.5] },
  tankfarm: { pos: [27, 15, 22], target: [26.5, 2.4, 0] },
  ship: { pos: [-18, 9.5, 13], target: [-12.5, 2.5, -4.5] },
  skid: { pos: [-3, 5.2, 10], target: [-2.8, 1.8, 0] },
  tank: { pos: [19, 8.5, 13], target: [14.2, 3.2, 0] },
  top: { pos: [9, 44, 0.1], target: [9, 1.5, -0.5] },
};

export default function Realistic3DTwin({ state, tankFarm = [], running = true, paused = false, compact = false }) {
  const mountRef = useRef(null);
  const labelRefs = useRef({});
  const stateRef = useRef({ state, tankFarm, running, paused });
  stateRef.current = { state, tankFarm, running, paused };

  const [cutaway, setCutaway] = useState(true);
  const [autoOrbit, setAutoOrbit] = useState(false);
  const [activePreset, setActivePreset] = useState("overview");
  const controlsRef = useRef(null);
  const cameraObjRef = useRef(null);
  const cutawayRef = useRef(cutaway);
  cutawayRef.current = cutaway;
  const autoOrbitRef = useRef(autoOrbit);
  autoOrbitRef.current = autoOrbit;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(240, container.clientHeight);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x9bc4e2, 0.0034);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.2, 300);
    camera.position.set(...CAMERA_PRESETS.overview.pos);
    cameraObjRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minDistance = 6;
    controls.maxDistance = 88;
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.update();
    controlsRef.current = controls;

    // 1. Crisp Daylight Coastal Sky Dome & Drifting Horizon Clouds
    const skyGeo = new THREE.SphereGeometry(145, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x3a82c4) },
        midColor: { value: new THREE.Color(0x8ec8ee) },
        horizonColor: { value: new THREE.Color(0xe3eff8) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = mix(horizonColor, midColor, smoothstep(-0.02, 0.18, h));
          col = mix(col, topColor, smoothstep(0.18, 0.65, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    scene.add(new THREE.Mesh(skyGeo, skyMat));

    const cloudClusters = [];
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, transparent: true, opacity: 0.86 });
    [
      [-35, 30, -52, 1.3],
      [8, 34, -58, 1.6],
      [48, 28, -48, 1.2],
      [-55, 26, 22, 1.1],
    ].forEach(([cx, cy, cz, cs]) => {
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);
      cg.scale.setScalar(cs);
      [-3.2, 0, 3.4, 1.4].forEach((ox, idx) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(3.2 - idx * 0.3, 10, 10), cloudMat);
        puff.scale.set(1.8, 0.65, 1.1);
        puff.position.set(ox, (idx % 2) * 0.9, idx * 0.4);
        cg.add(puff);
      });
      scene.add(cg);
      cloudClusters.push(cg);
    });

    // 2. Crisp Daylight Coastal Lighting
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x3b4d3f, 1.32);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff5dc, 2.8);
    sun.position.set(24, 34, -26);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 110;
    sun.shadow.camera.left = -35;
    sun.shadow.camera.right = 35;
    sun.shadow.camera.top = 28;
    sun.shadow.camera.bottom = -28;
    scene.add(sun);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.72);
    fillLight.position.set(-20, 14, 24);
    scene.add(fillLight);

    // 3. Multi-Swell Animated Emerald-Teal Coastal Ocean Surface with Scrolling Ripple Texture
    const wCanvas = document.createElement("canvas");
    wCanvas.width = 256;
    wCanvas.height = 256;
    const wCtx = wCanvas.getContext("2d");
    wCtx.fillStyle = "#0e6478";
    wCtx.fillRect(0, 0, 256, 256);
    for (let wi = 0; wi < 42; wi++) {
      const wx = (wi * 67) % 256;
      const wy = (wi * 43) % 256;
      const g = wCtx.createRadialGradient(wx, wy, 1, wx, wy, 22);
      g.addColorStop(0, "rgba(186, 230, 253, 0.34)");
      g.addColorStop(0.5, "rgba(20, 140, 165, 0.16)");
      g.addColorStop(1, "rgba(14, 100, 120, 0)");
      wCtx.fillStyle = g;
      wCtx.beginPath();
      wCtx.ellipse(wx, wy, 24, 9, 0.25, 0, Math.PI * 2);
      wCtx.fill();
    }
    const waterTex = new THREE.CanvasTexture(wCanvas);
    waterTex.wrapS = THREE.RepeatWrapping;
    waterTex.wrapT = THREE.RepeatWrapping;
    waterTex.repeat.set(16, 14);

    const waterGeo = new THREE.PlaneGeometry(210, 170, 96, 72);
    waterGeo.rotateX(-Math.PI / 2);
    const waterBaseY = Float32Array.from(waterGeo.attributes.position.array);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x136f82,
      map: waterTex,
      bumpMap: waterTex,
      bumpScale: 0.42,
      roughness: 0.11,
      metalness: 0.64,
      flatShading: false,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.receiveShadow = true;
    scene.add(water);

    // 4. Wet Reflective Concrete Jetty / Pier + Yellow-Black Hazard Edge + Yellow Handrails
    const makeTextDecal = (text, bg, fg, w = 512, h = 128, fontSize = 56) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const g = c.getContext("2d");
      if (bg) {
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);
      }
      g.fillStyle = fg;
      g.font = `800 ${fontSize}px Segoe UI, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, w / 2, h / 2);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    };

    const hazCanvas = document.createElement("canvas");
    hazCanvas.width = 512;
    hazCanvas.height = 64;
    const hCtx = hazCanvas.getContext("2d");
    for (let i = 0; i < 32; i++) {
      hCtx.fillStyle = i % 2 === 0 ? "#facc15" : "#0f172a";
      hCtx.beginPath();
      hCtx.moveTo(i * 32, 0);
      hCtx.lineTo(i * 32 + 22, 0);
      hCtx.lineTo(i * 32 + 6, 64);
      hCtx.lineTo(i * 32 - 16, 64);
      hCtx.closePath();
      hCtx.fill();
    }
    const hazTex = new THREE.CanvasTexture(hazCanvas);
    hazTex.wrapS = THREE.RepeatWrapping;
    hazTex.repeat.set(4, 1);

    const pierGroup = new THREE.Group();
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x526074, roughness: 0.24, metalness: 0.28 });
    const darkConcreteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.15 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(31, 0.9, 9.2), concreteMat);
    deck.position.set(4.0, 0.65, 0.2);
    deck.receiveShadow = true;
    deck.castShadow = true;
    pierGroup.add(deck);

    // Yellow-black hazard striped quay fascia & deck apron trim
    const hazMat = new THREE.MeshStandardMaterial({ map: hazTex, roughness: 0.4 });
    const hazardFront = new THREE.Mesh(new THREE.BoxGeometry(31, 0.36, 0.24), hazMat);
    hazardFront.position.set(4.0, 1.0, 4.78);
    pierGroup.add(hazardFront);
    const hazardLeft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 9.2), hazMat);
    hazardLeft.position.set(-11.48, 1.0, 0.2);
    pierGroup.add(hazardLeft);

    // Yellow industrial steel safety handrails around pier left & front apron
    const safetyYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.45 });
    [-11.2, -9.4, -7.6, -5.8].forEach((rx) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.15, 8), safetyYellowMat);
      post.position.set(rx, 1.65, 4.55);
      pierGroup.add(post);
    });
    [1.65, 2.18].forEach((ry) => {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 5.8, 8), safetyYellowMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(-8.5, ry, 4.55);
      pierGroup.add(bar);
      const sideBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 8.2, 8), safetyYellowMat);
      sideBar.rotation.x = Math.PI / 2;
      sideBar.position.set(-11.2, ry, 0.45);
      pierGroup.add(sideBar);
    });
    [-3.4, -0.8, 1.8, 4.5].forEach((rz) => {
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.15, 8), safetyYellowMat);
      sp.position.set(-11.2, 1.65, rz);
      pierGroup.add(sp);
    });

    // Yellow safety curb along berth edge
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(31, 0.18, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5 })
    );
    curb.position.set(4.0, 1.15, -4.3);
    pierGroup.add(curb);

    // Concrete pilings into water
    const pilingGeo = new THREE.CylinderGeometry(0.28, 0.28, 3.2, 12);
    for (let px = -9; px <= 17; px += 4.3) {
      [-3.8, 4.0].forEach((pz) => {
        const piling = new THREE.Mesh(pilingGeo, darkConcreteMat);
        piling.position.set(px, -0.9, pz);
        pierGroup.add(piling);
      });
    }

    // Mooring bollards
    const bollardGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.45, 12);
    const bollardMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.4 });
    [-8.5, -2.0, 4.5, 10.5].forEach((bx) => {
      const b = new THREE.Mesh(bollardGeo, bollardMat);
      b.position.set(bx, 1.32, -4.0);
      b.castShadow = true;
      pierGroup.add(b);
    });

    // Pier Floodlight Poles
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.35 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    [-4.5, 6.5].forEach((lx) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.5, 10), poleMat);
      pole.position.set(lx, 3.8, 3.6);
      pole.castShadow = true;
      pierGroup.add(pole);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), lampMat);
      lamp.position.set(lx, 6.55, 3.4);
      pierGroup.add(lamp);
      const pl = new THREE.PointLight(0xfde68a, 4.5, 18, 1.8);
      pl.position.set(lx, 6.3, 3.2);
      pierGroup.add(pl);
    });

    // Concrete Pipe Saddle Supports
    const saddleGeo = new THREE.BoxGeometry(0.55, 0.85, 1.25);
    for (let sx = -3.0; sx <= 10.0; sx += 2.6) {
      const saddle = new THREE.Mesh(saddleGeo, darkConcreteMat);
      saddle.position.set(sx, 1.45, 0);
      saddle.castShadow = true;
      saddle.receiveShadow = true;
      pierGroup.add(saddle);
    }
    scene.add(pierGroup);

    // 5. Animated Harbor Traffic: tugboats, cranes, mooring lights, and wakes
    const createTugboat = (color, accent) => {
      const tug = new THREE.Group();
      const hull = new THREE.Mesh(
        new THREE.CapsuleGeometry(1.15, 2.8, 6, 16),
        new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.25 })
      );
      hull.rotation.z = Math.PI / 2;
      hull.scale.set(1, 0.55, 0.75);
      hull.castShadow = true;
      tug.add(hull);

      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.18, 1.55),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 })
      );
      deck.position.y = 0.7;
      tug.add(deck);

      const wheelhouse = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.75, 1.25),
        new THREE.MeshStandardMaterial({ color: accent, roughness: 0.35, metalness: 0.2 })
      );
      wheelhouse.position.set(-0.2, 1.32, 0);
      tug.add(wheelhouse);

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 1.1, 8), poleMat);
      mast.position.set(-0.2, 2.05, 0);
      tug.add(mast);

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
      );
      beacon.position.set(-0.2, 2.62, 0);
      tug.add(beacon);
      tug.userData.beacon = beacon;
      return tug;
    };

    const tugOne = createTugboat(0x1d4ed8, 0xf8fafc);
    tugOne.position.set(22, 0.25, -18);
    scene.add(tugOne);

    const tugTwo = createTugboat(0xea580c, 0xfef3c7);
    tugTwo.scale.setScalar(0.78);
    tugTwo.position.set(-27, 0.25, 13);
    scene.add(tugTwo);

    // Distant Harbor Gantry Cranes positioned along outer Tank Farm wharf (unobstructed pipeline view)
    const craneGroups = [];
    [
      { x: 18, z: -15.5, ry: 0.15 },
      { x: 34, z: -15.5, ry: -0.2 },
    ].forEach((pos, index) => {
      const crane = new THREE.Group();
      crane.position.set(pos.x, 0.9, pos.z);
      crane.rotation.y = pos.ry;
      crane.scale.setScalar(0.68);
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 9.5, 0.9),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5, metalness: 0.5 })
      );
      tower.position.y = 5;
      tower.castShadow = true;
      crane.add(tower);
      const boom = new THREE.Mesh(
        new THREE.BoxGeometry(11.5, 0.22, 0.22),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.45, metalness: 0.6 })
      );
      boom.position.set(-4.6, 9.7, 0);
      crane.add(boom);
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 1.1, 1.3),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 })
      );
      cabin.position.set(-1.2, 8.7, 0);
      crane.add(cabin);
      scene.add(crane);
      craneGroups.push({ crane, boom, phase: index * 1.7 });
    });

    const wakeRings = [];
    for (let i = 0; i < 7; i++) {
      const wake = new THREE.Mesh(
        new THREE.TorusGeometry(0.75 + i * 0.18, 0.025, 6, 30),
        new THREE.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.28 })
      );
      wake.rotation.x = Math.PI / 2;
      wake.visible = false;
      scene.add(wake);
      wakeRings.push(wake);
    }

    // 6. Oil Tanker Ship "NEXAFLOW" (Sculpted Bow + Bridge + Funnel + Radar)
    const shipGroup = new THREE.Group();
    shipGroup.position.set(-14.5, 0.2, -7.2);

    const hullShape = new THREE.Shape();
    hullShape.moveTo(-9.5, -2.4);
    hullShape.lineTo(5.8, -2.4);
    hullShape.quadraticCurveTo(9.4, -1.6, 10.8, 0);
    hullShape.quadraticCurveTo(9.4, 1.6, 5.8, 2.4);
    hullShape.lineTo(-9.5, 2.4);
    hullShape.quadraticCurveTo(-10.4, 0, -9.5, -2.4);

    const lowerHullGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 1.4, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.15, bevelSegments: 2 });
    lowerHullGeo.rotateX(Math.PI / 2);
    const lowerHull = new THREE.Mesh(
      lowerHullGeo,
      new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.55, metalness: 0.25 })
    );
    lowerHull.position.y = 0.6;
    lowerHull.castShadow = true;
    lowerHull.receiveShadow = true;
    shipGroup.add(lowerHull);

    const upperHullGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 1.2, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 2 });
    upperHullGeo.rotateX(Math.PI / 2);
    const upperHull = new THREE.Mesh(
      upperHullGeo,
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.5 })
    );
    upperHull.position.y = 1.85;
    upperHull.castShadow = true;
    shipGroup.add(upperHull);

    // Deck plate
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.7 });
    const shipDeck = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.14, 4.2), deckMat);
    shipDeck.position.set(-1.0, 1.9, 0);
    shipGroup.add(shipDeck);

    // Deck cargo piping & hatches
    const pipeChrome = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.25 });
    const deckPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 13.5, 12), pipeChrome);
    deckPipe.rotation.z = Math.PI / 2;
    deckPipe.position.set(-0.5, 2.15, 0.5);
    shipGroup.add(deckPipe);

    for (let hx = -4.5; hx <= 5.5; hx += 2.5) {
      const hatch = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 0.35, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.5 })
      );
      hatch.position.set(hx, 2.05, -0.5);
      shipGroup.add(hatch);
    }

    // Bridge Superstructure (aft)
    const whitePaint = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 });
    const bridge1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.8, 3.6), whitePaint);
    bridge1.position.set(-7.3, 2.8, 0);
    bridge1.castShadow = true;
    shipGroup.add(bridge1);

    const bridge2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.3, 4.2), whitePaint);
    bridge2.position.set(-7.1, 4.3, 0);
    bridge2.castShadow = true;
    shipGroup.add(bridge2);

    // Glowing Amber Bridge Windows
    const winBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.42, 3.6),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
    );
    winBar.position.set(-5.78, 4.45, 0);
    shipGroup.add(winBar);

    // Funnel + Radar Mast
    const funnel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.6, 1.5, 14),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 })
    );
    funnel.position.set(-8.4, 4.35, 0);
    shipGroup.add(funnel);
    const funnelCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 0.3, 14),
      new THREE.MeshStandardMaterial({ color: 0x0f172a })
    );
    funnelCap.position.set(-8.4, 5.15, 0);
    shipGroup.add(funnelCap);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 2.0, 8), poleMat);
    mast.position.set(-6.9, 5.9, 0);
    shipGroup.add(mast);

    const radarSpinner = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.1, 1.25),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    radarSpinner.position.set(-6.9, 6.85, 0);
    shipGroup.add(radarSpinner);

    // Starboard Hull Nameplate "NEXAFLOW"
    const shipNameTex = makeTextDecal("NEXAFLOW", null, "#f8fafc", 512, 96, 44);
    const shipNamePlate = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 0.95),
      new THREE.MeshBasicMaterial({ map: shipNameTex, transparent: true })
    );
    shipNamePlate.position.set(0.2, 1.32, 2.48);
    shipGroup.add(shipNamePlate);

    scene.add(shipGroup);

    // 6. Articulated Marine Loading Arm (Ship manifold -> Jetty Suction)
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-11.2, 2.2, -4.9),
      new THREE.Vector3(-9.5, 4.1, -3.5),
      new THREE.Vector3(-7.8, 3.4, -1.6),
      new THREE.Vector3(-7.2, 1.9, 0),
      new THREE.Vector3(-5.8, 1.9, 0),
    ]);
    const loadingArm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 32, 0.22, 12, false), pipeChrome);
    loadingArm.castShadow = true;
    scene.add(loadingArm);

    const transferPulses = [];
    const transferPulseGeo = new THREE.SphereGeometry(0.09, 8, 8);
    const transferPulseMat = new THREE.MeshBasicMaterial({ color: 0x86efac });
    for (let i = 0; i < 14; i++) {
      const pulse = new THREE.Mesh(transferPulseGeo, transferPulseMat.clone());
      pulse.visible = false;
      scene.add(pulse);
      transferPulses.push({ mesh: pulse, offset: i / 14 });
    }

    const berthBeaconGroup = new THREE.Group();
    berthBeaconGroup.position.set(11.2, 1.18, -4.0);
    const beaconBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.32, 0.25, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.35 })
    );
    beaconBase.position.y = 0.2;
    berthBeaconGroup.add(beaconBase);
    const beaconLens = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0x22c55e })
    );
    beaconLens.position.y = 0.48;
    berthBeaconGroup.add(beaconLens);
    const beaconBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 7.5, 8),
      new THREE.MeshBasicMaterial({ color: 0x86efac, transparent: true, opacity: 0.16, depthWrite: false })
    );
    beaconBeam.rotation.z = Math.PI / 2;
    beaconBeam.position.y = 0.48;
    berthBeaconGroup.add(beaconBeam);
    scene.add(berthBeaconGroup);

    // 7. Centrifugal Pump + Ribbed Electric Motor Skid
    const pumpGroup = new THREE.Group();
    pumpGroup.position.set(-5.2, 1.15, 0);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.35, 2.0), darkConcreteMat);
    plinth.position.y = 0.15;
    plinth.receiveShadow = true;
    pumpGroup.add(plinth);

    const motorMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.65, roughness: 0.3 });
    const motorBody = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.7, 20), motorMat);
    motorBody.rotation.z = Math.PI / 2;
    motorBody.position.set(-0.65, 0.92, 0);
    motorBody.castShadow = true;
    pumpGroup.add(motorBody);

    for (let f = -0.6; f <= 0.6; f += 0.24) {
      const fin = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.03, 8, 24), motorMat);
      fin.rotation.y = Math.PI / 2;
      fin.position.set(-0.65 + f, 0.92, 0);
      pumpGroup.add(fin);
    }

    const voluteMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, metalness: 0.7, roughness: 0.25 });
    const volute = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.55, 24), voluteMat);
    volute.rotation.x = Math.PI / 2;
    volute.position.set(0.75, 0.92, 0);
    volute.castShadow = true;
    pumpGroup.add(volute);

    // Spinning 3D Impeller Hub on Pump Front
    const impellerGroup = new THREE.Group();
    impellerGroup.position.set(0.75, 0.92, 0.32);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.2 });
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.08), bladeMat);
      blade.rotation.z = (b * Math.PI) / 4;
      impellerGroup.add(blade);
    }
    pumpGroup.add(impellerGroup);
    scene.add(pumpGroup);

    // 8. Main Flanged Gate Valve MV-01
    const valveGroup = new THREE.Group();
    valveGroup.position.set(-0.8, 1.9, 0);
    const valveMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.55, roughness: 0.35 });
    const valveBody = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), valveMat);
    valveBody.castShadow = true;
    valveGroup.add(valveBody);

    const valveStem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 10), poleMat);
    valveStem.position.y = 0.75;
    valveGroup.add(valveStem);

    const handwheelGroup = new THREE.Group();
    handwheelGroup.position.y = 1.22;
    const wheelRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.45, 0.06, 10, 24),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 })
    );
    wheelRim.rotation.x = Math.PI / 2;
    handwheelGroup.add(wheelRim);
    const spoke1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.88, 8), poleMat);
    spoke1.rotation.z = Math.PI / 2;
    handwheelGroup.add(spoke1);
    const spoke2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.88, 8), poleMat);
    spoke2.rotation.x = Math.PI / 2;
    handwheelGroup.add(spoke2);
    valveGroup.add(handwheelGroup);
    scene.add(valveGroup);

    // 9. 150 m Transfer Pipeline + Internal Crude Flow Core + Particles + Flanges
    const pipeLen = 16.0;
    const pipeCenterX = 3.6;
    const outerPipeMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      metalness: 0.65,
      roughness: 0.2,
      transparent: true,
      opacity: 0.38,
    });
    const outerPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, pipeLen, 24, 1, true), outerPipeMat);
    outerPipe.rotation.z = Math.PI / 2;
    outerPipe.position.set(pipeCenterX, 1.9, 0);
    outerPipe.castShadow = true;
    scene.add(outerPipe);

    const innerStreamMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });
    const innerStream = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, pipeLen, 16), innerStreamMat);
    innerStream.rotation.z = Math.PI / 2;
    innerStream.position.set(pipeCenterX, 1.9, 0);
    scene.add(innerStream);

    // H-Frame Structural Steel Pipe Rack Portals + Dual Parallel 250mm Vapor/Bypass Line + Pressure Gauges
    for (let sx = -3.0; sx <= 10.0; sx += 2.6) {
      [-0.75, 2.05].forEach((pz) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.45, 0.16), darkConcreteMat);
        leg.position.set(sx, 1.65, pz);
        scene.add(leg);
      });
      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 3.1), safetyYellowMat);
      crossBeam.position.set(sx, 1.48, 0.65);
      scene.add(crossBeam);
    }

    const auxPipeMat = new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      metalness: 0.72,
      roughness: 0.25,
      transparent: true,
      opacity: 0.45,
    });
    const auxPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, pipeLen, 18, 1, true), auxPipeMat);
    auxPipe.rotation.z = Math.PI / 2;
    auxPipe.position.set(pipeCenterX, 1.85, 1.65);
    scene.add(auxPipe);

    const auxStreamMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    });
    const auxStream = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, pipeLen, 14), auxStreamMat);
    auxStream.rotation.z = Math.PI / 2;
    auxStream.position.set(pipeCenterX, 1.85, 1.65);
    scene.add(auxStream);

    // Motor Discharge & Shore Manifold Cross-Connect Headers (connecting Auxiliary & Main Pipes to Pump Motor + Shore Manifold)
    [-4.4, 11.6].forEach((hx) => {
      const tee = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.75, 14), poleMat);
      tee.rotation.x = Math.PI / 2;
      tee.position.set(hx, 1.87, 0.825);
      scene.add(tee);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.14, 16), bollardMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(hx, 1.87, 0.45);
      scene.add(collar);
    });

    // Pipe Flanges + Vertical Pressure Transmitter Dials (PT-103..105)
    const flangeGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.16, 20);
    for (let fx = -3.6; fx <= 10.6; fx += 2.8) {
      const flange = new THREE.Mesh(flangeGeo, poleMat);
      flange.rotation.z = Math.PI / 2;
      flange.position.set(fx, 1.9, 0);
      scene.add(flange);

      const auxFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 16), poleMat);
      auxFlange.rotation.z = Math.PI / 2;
      auxFlange.position.set(fx, 1.85, 1.65);
      scene.add(auxFlange);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.55, 8), poleMat);
      stem.position.set(fx, 2.35, 0);
      scene.add(stem);
      const gauge = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 0.07, 14),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      gauge.rotation.x = Math.PI / 2;
      gauge.position.set(fx, 2.66, 0);
      scene.add(gauge);
    }

    // 48 Flowing Crude Particles Inside Pipeline
    const flowParticles = [];
    const pGeo = new THREE.SphereGeometry(0.11, 8, 8);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = 0; i < 48; i++) {
      const pm = new THREE.Mesh(pGeo, pMat);
      pm.position.set(-4.4 + (i / 48) * pipeLen, 1.9, 0);
      scene.add(pm);
      flowParticles.push({ mesh: pm, offset: i / 48 });
    }

    // Leak Spray Particles + Slick + Blockage Ring + Surge Shockwaves
    const leakDrops = [];
    const leakMat = new THREE.MeshBasicMaterial({ color: 0xf87171 });
    for (let i = 0; i < 55; i++) {
      const dm = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 6), leakMat);
      dm.visible = false;
      scene.add(dm);
      leakDrops.push({ mesh: dm, phase: i / 55, angle: (i * 2.39996) % (Math.PI * 2) });
    }
    const leakSlick = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.5, 0.04, 24),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.45 })
    );
    leakSlick.position.set(4.8, 1.13, 0);
    leakSlick.visible = false;
    scene.add(leakSlick);

    const blockageRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.54, 0.09, 10, 24),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    blockageRing.rotation.y = Math.PI / 2;
    blockageRing.position.set(7.6, 1.9, 0);
    blockageRing.visible = false;
    scene.add(blockageRing);

    const surgeRings = [];
    for (let i = 0; i < 3; i++) {
      const sr = new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.06, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 })
      );
      sr.rotation.y = Math.PI / 2;
      sr.visible = false;
      scene.add(sr);
      surgeRings.push({ mesh: sr, offset: i / 3 });
    }

    // Smart PIG Inspection & Cleaning Capsule
    const pigGroup = new THREE.Group();
    const pigBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.9, 16),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.55, metalness: 0.4, roughness: 0.3 })
    );
    pigBody.rotation.z = Math.PI / 2;
    pigGroup.add(pigBody);
    [-0.36, 0.36].forEach((cx) => {
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.31, 0.31, 0.1, 16),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 })
      );
      cup.rotation.z = Math.PI / 2;
      cup.position.x = cx;
      pigGroup.add(cup);
    });
    pigGroup.position.set(-4.4, 1.9, 0);
    pigGroup.visible = false;
    scene.add(pigGroup);

    // 10. Shore Storage Tank TK-101 with Cutaway Glass + Rising Crude Volume + Spiral Stair
    const tankGroup = new THREE.Group();
    tankGroup.position.set(14.8, 1.1, 0);

    const tankPad = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.0, 0.25, 32), darkConcreteMat);
    tankPad.position.y = 0.1;
    tankPad.receiveShadow = true;
    tankGroup.add(tankPad);

    const tankShell = new THREE.Mesh(
      new THREE.CylinderGeometry(3.35, 3.35, 5.8, 36, 1, true, 0.55, Math.PI * 1.72),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.45, roughness: 0.35, side: THREE.DoubleSide })
    );
    tankShell.position.y = 3.1;
    tankShell.castShadow = true;
    tankGroup.add(tankShell);

    const tankGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(3.33, 3.33, 5.8, 16, 1, true, -0.35, 0.9),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.18, roughness: 0.1, side: THREE.DoubleSide })
    );
    tankGlass.position.y = 3.1;
    tankGroup.add(tankGlass);

    // Dynamic internal crude oil column
    const oilCol = new THREE.Mesh(
      new THREE.CylinderGeometry(3.18, 3.18, 1.0, 32),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x14532d, emissiveIntensity: 0.35, roughness: 0.25 })
    );
    oilCol.position.y = 1.0;
    tankGroup.add(oilCol);

    const tankRoof = new THREE.Mesh(new THREE.ConeGeometry(3.45, 0.85, 36), whitePaint);
    tankRoof.position.y = 6.4;
    tankRoof.castShadow = true;
    tankGroup.add(tankRoof);

    const roofRail = new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.045, 8, 36), bollardMat);
    roofRail.rotation.x = Math.PI / 2;
    roofRail.position.y = 6.22;
    tankGroup.add(roofRail);

    // Painted "TK-101" Tank Shell Stencil
    const tkNameTex = makeTextDecal("TK-101", null, "#0f172a", 256, 96, 54);
    const tkNamePlate = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.88),
      new THREE.MeshBasicMaterial({ map: tkNameTex, transparent: true })
    );
    tkNamePlate.position.set(0.85, 4.15, 3.32);
    tankGroup.add(tkNamePlate);

    // External Spiral Staircase steps
    const stairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.5 });
    for (let stepIdx = 0; stepIdx < 18; stepIdx++) {
      const ang = (stepIdx / 18) * Math.PI * 1.15 - 0.6;
      const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.32), stairMat);
      stepMesh.position.set(Math.cos(ang) * 3.55, 0.4 + stepIdx * 0.31, Math.sin(ang) * 3.55);
      stepMesh.rotation.y = -ang;
      tankGroup.add(stepMesh);
    }
    const tk101Ring = new THREE.Mesh(
      new THREE.TorusGeometry(4.05, 0.14, 10, 42),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.85 })
    );
    tk101Ring.rotation.x = Math.PI / 2;
    tk101Ring.position.y = 0.25;
    tankGroup.add(tk101Ring);
    scene.add(tankGroup);

    // 11. Realistic Reclaimed Port Peninsula, Sandy Rip-Rap Shore, Coastal Hills, Ops Buildings & Dense Tank Farm
    const portDeck = new THREE.Mesh(new THREE.BoxGeometry(58, 0.9, 44), concreteMat);
    portDeck.position.set(40.5, 0.62, 0.5);
    portDeck.receiveShadow = true;
    scene.add(portDeck);

    // Sandy/Rocky Coastal Rip-Rap Embankment & Asphalt Terminal Access Roadway
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xbba482, roughness: 0.92 });
    const shorePad = new THREE.Mesh(new THREE.BoxGeometry(62, 0.65, 48), sandMat);
    shorePad.position.set(41.5, 0.22, 0.5);
    shorePad.receiveShadow = true;
    scene.add(shorePad);

    const roadMat = new THREE.MeshStandardMaterial({ color: 0x263244, roughness: 0.78 });
    const accessRoad = new THREE.Mesh(new THREE.BoxGeometry(46, 0.08, 3.2), roadMat);
    accessRoad.position.set(36, 1.11, 17.5);
    scene.add(accessRoad);
    const sideRoad = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 34), roadMat);
    sideRoad.position.set(16.5, 1.11, 2.0);
    scene.add(sideRoad);

    // Port Control Building & Orange-Roof Marine Operations Center (matching harbor aerial photos)
    const opsBuilding = new THREE.Group();
    opsBuilding.position.set(22.0, 1.1, 14.5);
    const bldgBody = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.8, 3.6), whitePaint);
    bldgBody.position.y = 1.4;
    bldgBody.castShadow = true;
    opsBuilding.add(bldgBody);
    const bldgTrim = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.45, 3.8), new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5 }));
    bldgTrim.position.y = 2.8;
    opsBuilding.add(bldgTrim);
    const bldgWin = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.75, 3.68), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.7 }));
    bldgWin.position.y = 1.65;
    opsBuilding.add(bldgWin);
    scene.add(opsBuilding);

    // Refinery Distillation Stack + Flare Tower + Steel Lattice Mast behind Tank Farm
    const flareStack = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 16, 14), poleMat);
    flareStack.position.set(54, 9.0, -16);
    scene.add(flareStack);
    const flareTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xfb923c })
    );
    flareTip.position.set(54, 17.2, -16);
    scene.add(flareTip);

    // Layered Green/Rocky Coastal Mountain Backdrop behind Terminal
    const hillMat1 = new THREE.MeshStandardMaterial({ color: 0x35513a, roughness: 0.95 });
    const hillMat2 = new THREE.MeshStandardMaterial({ color: 0x4b6346, roughness: 0.92 });
    [
      [74, -26, 20, 26],
      [78, 0, 24, 30],
      [72, 24, 18, 24],
      [68, -42, 16, 20],
    ].forEach(([hx, hz, hh, hr], hi) => {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(hr, hh, 9), hi % 2 === 0 ? hillMat1 : hillMat2);
      hill.position.set(hx, hh * 0.42 - 1.0, hz);
      scene.add(hill);
    });

    // Dense Architectural White Background Storage Tank Farm (20 realistic port tanks behind TK-101..TK-108)
    const bgTankWallMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.25 });
    const bgTankRoofMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 });
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 5; col++) {
        const tx = 48.5 + row * 5.2;
        const tz = -15.5 + col * 7.6;
        const rad = 1.9 + ((row + col) % 2) * 0.35;
        const hgt = 3.2 + ((row * 2 + col) % 3) * 0.55;
        const body = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, hgt, 20), bgTankWallMat);
        body.position.set(tx, 1.08 + hgt / 2, tz);
        body.castShadow = true;
        scene.add(body);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(rad + 0.08, 0.45, 20), bgTankRoofMat);
        cap.position.set(tx, 1.08 + hgt + 0.22, tz);
        scene.add(cap);
      }
    }

    // Tank Farm containment bund rim walls
    const bundMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 });
    [
      { w: 54, d: 0.45, x: 40.5, z: -19.8 },
      { w: 54, d: 0.45, x: 40.5, z: 15.6 },
      { w: 0.45, d: 35, x: 67.2, z: -2.0 },
    ].forEach((b) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.85, b.d), bundMat);
      wall.position.set(b.x, 1.45, b.z);
      scene.add(wall);
    });

    // Distant Breakwater + 3 Spinning Offshore Wind Turbines
    const breakwater = new THREE.Mesh(new THREE.BoxGeometry(110, 1.2, 3.2), darkConcreteMat);
    breakwater.position.set(12, 0.4, -36);
    scene.add(breakwater);
    const turbineRotors = [];
    [-16, 8, 32].forEach((wx) => {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 11, 10), whitePaint);
      tower.position.set(wx, 6.2, -36);
      scene.add(tower);
      const rotor = new THREE.Group();
      rotor.position.set(wx, 11.5, -35.6);
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.8, 0.06), whitePaint);
        blade.geometry.translate(0, 1.9, 0);
        blade.rotation.z = (b * Math.PI * 2) / 3;
        rotor.add(blade);
      }
      scene.add(rotor);
      turbineRotors.push(rotor);
    });

    // Offshore Mooring Dolphins & Steel Hawser Mooring Lines (Ship -> Dolphins)
    const hawserMat = new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.72 });
    [
      { dx: -26.5, dz: -11.5, sx: -22.5, sz: -8.2 },
      { dx: -10.5, dz: -11.2, sx: -7.5, sz: -8.0 },
      { dx: -19.5, dz: -3.8, sx: -16.5, sz: -5.2 },
    ].forEach((m) => {
      const dolphin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.2, 1.6), darkConcreteMat);
      dolphin.position.set(m.dx, 0.7, m.dz);
      scene.add(dolphin);
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(m.dx, 1.75, m.dz),
        new THREE.Vector3(m.sx, 1.95, m.sz),
      ]);
      scene.add(new THREE.Line(lineGeo, hawserMat));
    });

    // North Finger Pier + Sculpted Extra Tankers ("MT Coral Sea" at North Berth + "MT Nexa Horizon" in Outer Channel)
    const northJetty = new THREE.Mesh(new THREE.BoxGeometry(24, 0.85, 4.6), concreteMat);
    northJetty.position.set(-7.5, 0.62, 10.2);
    northJetty.receiveShadow = true;
    scene.add(northJetty);

    const northHaz = new THREE.Mesh(new THREE.BoxGeometry(24, 0.32, 0.22), hazMat);
    northHaz.position.set(-7.5, 0.96, 12.48);
    scene.add(northHaz);

    const buildExtraTanker = ({ name, upperHex, lowerHex, x, z, rotY = 0, scale = 0.86 }) => {
      const tg = new THREE.Group();
      tg.position.set(x, 0.2, z);
      tg.rotation.y = rotY;
      tg.scale.setScalar(scale);

      const lo = new THREE.Mesh(lowerHullGeo, new THREE.MeshStandardMaterial({ color: lowerHex, roughness: 0.55, metalness: 0.25 }));
      lo.position.y = 0.6;
      lo.castShadow = true;
      tg.add(lo);

      const up = new THREE.Mesh(upperHullGeo, new THREE.MeshStandardMaterial({ color: upperHex, roughness: 0.42, metalness: 0.5 }));
      up.position.y = 1.85;
      up.castShadow = true;
      tg.add(up);

      const tDeck = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.14, 4.2), new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.7 }));
      tDeck.position.set(-1.0, 1.9, 0);
      tg.add(tDeck);

      const tPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 13.5, 12), pipeChrome);
      tPipe.rotation.z = Math.PI / 2;
      tPipe.position.set(-0.5, 2.15, 0.5);
      tg.add(tPipe);

      for (let hx = -4.5; hx <= 5.5; hx += 2.5) {
        const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.35, 2.2), new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.5 }));
        hatch.position.set(hx, 2.05, -0.5);
        tg.add(hatch);
      }

      const b1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.8, 3.6), whitePaint);
      b1.position.set(-7.3, 2.8, 0);
      tg.add(b1);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.3, 4.2), whitePaint);
      b2.position.set(-7.1, 4.3, 0);
      tg.add(b2);
      const wBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 3.6), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
      wBar.position.set(-5.78, 4.45, 0);
      tg.add(wBar);
      const fun = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 1.5, 14), new THREE.MeshStandardMaterial({ color: lowerHex }));
      fun.position.set(-8.4, 4.35, 0);
      tg.add(fun);
      const mst = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 2.0, 8), poleMat);
      mst.position.set(-6.9, 5.9, 0);
      tg.add(mst);

      const tRadar = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.1, 1.2),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      tRadar.position.set(-6.9, 6.85, 0);
      tg.add(tRadar);
      tg.userData.radar = tRadar;

      const labelTex = makeTextDecal(name, null, "#f8fafc", 512, 96, 44);
      const labelMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.9), new THREE.MeshBasicMaterial({ map: labelTex, transparent: true }));
      labelMesh.position.set(0.2, 1.32, -2.48);
      labelMesh.rotation.y = Math.PI;
      tg.add(labelMesh);
      const labelMeshFwd = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.9), new THREE.MeshBasicMaterial({ map: labelTex, transparent: true }));
      labelMeshFwd.position.set(0.2, 1.32, 2.48);
      tg.add(labelMeshFwd);

      scene.add(tg);
      return tg;
    };

    const ship2Group = buildExtraTanker({ name: "MT Coral Sea", upperHex: 0x1e3a8a, lowerHex: 0xc2410c, x: -12.5, z: 15.6, rotY: 0, scale: 0.85 });
    const ship3Group = buildExtraTanker({ name: "MT Nexa Horizon", upperHex: 0x064e3b, lowerHex: 0x991b1b, x: -30.0, z: -21.0, rotY: 0.28, scale: 0.78 });

    // North Berth Booster Pipe routed solidly from MT Coral Sea directly into the Centrifugal Motor/Pump Suction Manifold
    const northArmCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-10.5, 2.1, 13.6),
      new THREE.Vector3(-9.0, 3.6, 12.0),
      new THREE.Vector3(-7.6, 2.4, 10.2),
      new THREE.Vector3(-6.4, 1.85, 6.2),
      new THREE.Vector3(-6.0, 1.88, 1.65),
      new THREE.Vector3(-5.8, 1.9, 0.0),
    ]);
    const northTransferPipe = new THREE.Mesh(new THREE.TubeGeometry(northArmCurve, 44, 0.18, 10, false), auxPipeMat);
    scene.add(northTransferPipe);
    const northInnerStream = new THREE.Mesh(new THREE.TubeGeometry(northArmCurve, 44, 0.09, 8, false), auxStreamMat);
    scene.add(northInnerStream);

    // Flow Particles along Auxiliary Parallel Pipe & North Berth Transfer Pipe
    const auxParticles = [];
    const auxPMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    for (let i = 0; i < 24; i++) {
      const am = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 6), auxPMat);
      am.position.set(-4.4 + (i / 24) * pipeLen, 1.85, 1.65);
      scene.add(am);
      auxParticles.push({ mesh: am, offset: i / 24 });
    }
    const northParticles = [];
    for (let i = 0; i < 20; i++) {
      const nm = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), auxPMat);
      scene.add(nm);
      northParticles.push({ mesh: nm, offset: i / 20 });
    }

    // 3D Funnel Exhaust Smoke Puffs for all 3 Tankers + Expanding Ship Hull Wake Ripples
    const smokePuffs = [];
    const smokeGeo = new THREE.SphereGeometry(0.32, 8, 8);
    [
      { sx: -22.9, sy: 5.5, sz: -7.2 },
      { sx: -19.6, sy: 4.8, sz: 15.6 },
      { sx: -36.5, sy: 4.5, sz: -19.2 },
    ].forEach((fOrigin, sIdx) => {
      for (let p = 0; p < 5; p++) {
        const sMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.28, depthWrite: false });
        const sm = new THREE.Mesh(smokeGeo, sMat);
        scene.add(sm);
        smokePuffs.push({ mesh: sm, mat: sMat, origin: fOrigin, phase: p / 5 + sIdx * 0.17 });
      }
    });

    const shipWakeRings = [];
    [
      { x: -14.5, z: -7.2, sx: 11.5, sz: 3.1 },
      { x: -12.5, z: 15.6, sx: 9.8, sz: 2.6 },
      { x: -30.0, z: -21.0, sx: 9.0, sz: 2.4 },
    ].forEach((wOrigin, wIdx) => {
      for (let k = 0; k < 2; k++) {
        const wMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.25, depthWrite: false });
        const wm = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.03, 36), wMat);
        wm.rotation.x = -Math.PI / 2;
        scene.add(wm);
        shipWakeRings.push({ mesh: wm, mat: wMat, origin: wOrigin, phase: k * 0.5 + wIdx * 0.2 });
      }
    });

    const tugGroup = new THREE.Group();
    tugGroup.position.set(-3, 0.1, -17.5);
    const tugHull = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.1, 1.8), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    tugHull.position.y = 0.45;
    tugGroup.add(tugHull);
    const tugCabin = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 1.2), whitePaint);
    tugCabin.position.set(-0.4, 1.35, 0);
    tugGroup.add(tugCabin);
    scene.add(tugGroup);

    [
      [-31, 6, 0x22c55e],
      [-31, -18, 0xef4444],
    ].forEach(([bx, bz, col]) => {
      const buoy = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 1.3, 10), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.4 }));
      buoy.position.set(bx, 0.45, bz);
      scene.add(buoy);
    });

    // Continuous Shore Distribution Manifold Trunk Header connected from Motor Pipeline -> All Shore Tanks (TK-101..TK-108)
    const manifoldFeeder = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 8.2, 14), poleMat);
    manifoldFeeder.rotation.z = Math.PI / 2;
    manifoldFeeder.position.set(15.2, 1.65, 0);
    scene.add(manifoldFeeder);

    const shoreManifoldTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 20.4, 14), poleMat);
    shoreManifoldTrunk.rotation.x = Math.PI / 2;
    shoreManifoldTrunk.position.set(19.2, 1.65, 0);
    scene.add(shoreManifoldTrunk);

    // 12. Multi-Tank Port Tank Farm (TK-102 .. TK-108) with Live Oil Level Cutaways, Status Rings & Connected Manifold Branches
    const farmConfigs = [
      { key: "tk102", name: "TK-102 Buffer Tank", x: 23.5, z: -7.5, r: 2.65, h: 4.8 },
      { key: "tk103", name: "TK-103 Heavy Residue Tank", x: 32.5, z: -7.5, r: 2.85, h: 5.2 },
      { key: "tk104", name: "TK-104 High-Cap Export Tank", x: 24.5, z: 7.8, r: 3.65, h: 6.0 },
      { key: "tk105", name: "TK-105 Light Sweet Tank", x: 34.5, z: 7.8, r: 2.4, h: 4.4 },
      { key: "tk106", name: "TK-106 Deepwater Reserve Tank", x: 41.0, z: 0.2, r: 2.95, h: 5.4 },
      { key: "tk107", name: "TK-107 Inland Crude Tank", x: 41.5, z: -9.2, r: 2.55, h: 4.9 },
      { key: "tk108", name: "TK-108 Clean Reserve Tank", x: 42.5, z: 9.2, r: 2.35, h: 4.5 },
    ];
    const farmMeshes = {};
    farmConfigs.forEach((cfg) => {
      const g = new THREE.Group();
      g.position.set(cfg.x, 1.08, cfg.z);

      const pad = new THREE.Mesh(new THREE.CylinderGeometry(cfg.r + 0.45, cfg.r + 0.6, 0.22, 28), darkConcreteMat);
      pad.position.y = 0.08;
      g.add(pad);

      const shell = new THREE.Mesh(
        new THREE.CylinderGeometry(cfg.r, cfg.r, cfg.h, 30, 1, true, 0.5, Math.PI * 1.72),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.4, roughness: 0.35, side: THREE.DoubleSide })
      );
      shell.position.y = cfg.h / 2 + 0.18;
      shell.castShadow = true;
      g.add(shell);

      const glass = new THREE.Mesh(
        new THREE.CylinderGeometry(cfg.r - 0.02, cfg.r - 0.02, cfg.h, 14, 1, true, -0.35, 0.9),
        new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.16, side: THREE.DoubleSide })
      );
      glass.position.y = cfg.h / 2 + 0.18;
      g.add(glass);

      const liqMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x14532d, emissiveIntensity: 0.35, roughness: 0.3 });
      const liq = new THREE.Mesh(new THREE.CylinderGeometry(cfg.r - 0.16, cfg.r - 0.16, 1.0, 26), liqMat);
      liq.position.y = 0.7;
      g.add(liq);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(cfg.r + 0.12, 0.65, 30), whitePaint);
      roof.position.y = cfg.h + 0.48;
      g.add(roof);

      const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(cfg.r + 0.55, 0.13, 10, 36), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.22;
      g.add(ring);

      // Branch feed pipe solidly connecting this tank directly to the Shore Distribution Manifold Header at x = 19.2
      const branchLen = Math.abs(cfg.x - 19.2);
      const branchMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.3 });
      const pipeBranch = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, branchLen, 12), branchMat);
      pipeBranch.rotation.z = Math.PI / 2;
      pipeBranch.position.set((19.2 - cfg.x) / 2, 0.55, 0);
      g.add(pipeBranch);

      const branchValve = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), bollardMat);
      branchValve.position.set(19.2 - cfg.x + 1.2, 0.55, 0);
      g.add(branchValve);

      scene.add(g);
      farmMeshes[cfg.key] = { ...cfg, liq, liqMat, ringMat, branchMat };
    });

    // Animated oil pulses traveling along Shore Manifold directly into the operator-selected target tank
    const targetRoutePulses = [];
    const targetPulseMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    for (let i = 0; i < 14; i++) {
      const tp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), targetPulseMat);
      scene.add(tp);
      targetRoutePulses.push({ mesh: tp, offset: i / 14 });
    }

    // ResizeObserver for crisp resizing
    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(10, container.clientWidth);
      const h = Math.max(10, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // World anchors for floating telemetry badges (clean vertical separation so badges never overlap)
    const anchors = {
      ship: new THREE.Vector3(-15.5, 6.8, -7.2),
      pump: new THREE.Vector3(-6.2, 3.8, 0),
      valve: new THREE.Vector3(-0.8, 5.1, 0),
      pipe: new THREE.Vector3(5.6, 3.4, 0),
      tank: new THREE.Vector3(14.8, 7.8, 0),
      tk102: new THREE.Vector3(23.5, 6.8, -7.5),
      tk103: new THREE.Vector3(32.5, 7.2, -7.5),
      tk104: new THREE.Vector3(24.5, 8.0, 7.8),
      tk105: new THREE.Vector3(34.5, 6.4, 7.8),
      tk106: new THREE.Vector3(41.0, 7.4, 0.2),
      tk107: new THREE.Vector3(41.5, 6.8, -9.2),
      tk108: new THREE.Vector3(42.5, 6.5, 9.2),
    };
    const tmpV = new THREE.Vector3();

    let rafId = 0;
    let t = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      t += 0.016;

      const { state: s, tankFarm: tf, running: isRun, paused: isPause } = stateRef.current;
      const fault = s?.fault || "none";
      const rpm = s?.pump_rpm == null ? 0 : Number(s.pump_rpm);
      const flow = s?.pipeline_flow_rate_m3h == null ? 0 : Number(s.pipeline_flow_rate_m3h);
      const valvePct = s?.valve_position_pct == null ? 0 : Number(s.valve_position_pct);
      const tankPct = s?.tank_level_pct == null ? 0 : Number(s.tank_level_pct);
      const seaState = s?.ship_sea_state == null ? 0 : Number(s.ship_sea_state);

      // Multi-Harmonic Animated Ocean Waves + Scrolling Water Ripple Texture
      waterTex.offset.x = (t * 0.045) % 1;
      waterTex.offset.y = (t * 0.028) % 1;
      const posAttr = waterGeo.attributes.position;
      const waveAmp = 0.11 + seaState * 0.055;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = waterBaseY[i * 3];
        const vz = waterBaseY[i * 3 + 2];
        const h =
          Math.sin(vx * 0.24 + t * 1.75) * waveAmp +
          Math.cos(vz * 0.29 - t * 1.35) * waveAmp * 0.75 +
          Math.sin((vx + vz) * 0.16 + t * 2.15) * waveAmp * 0.45 +
          Math.cos((vx - vz * 1.2) * 0.36 - t * 2.5) * waveAmp * 0.25;
        posAttr.setY(i, h);
      }
      posAttr.needsUpdate = true;
      waterGeo.computeVertexNormals();

      // Animate Ship Roll/Pitch/Heave & Radar
      shipGroup.position.y = 0.18 + Math.sin(t * 1.3) * (0.07 + seaState * 0.03);
      shipGroup.position.x = -14.5 + Math.sin(t * 0.08) * 0.12;
      shipGroup.rotation.z = Math.sin(t * 0.9) * (0.01 + seaState * 0.005);

      // Loading Arm Transfer Pulses & Berth Beacon
      transferPulses.forEach((pulse) => {
        const activeFlow = isRun && !isPause && flow > 30 && (s?.pipe_open ?? true);
        pulse.mesh.visible = activeFlow;
        if (activeFlow) {
          const transferPosition = (t * 0.035 * Math.max(0.35, flow / 1800) + pulse.offset) % 1;
          pulse.mesh.position.copy(armCurve.getPoint(transferPosition));
          pulse.mesh.scale.setScalar(0.75 + Math.sin(t * 5 + pulse.offset * 10) * 0.25);
          pulse.mesh.material.color.setHex(fault === "leak" ? 0xf87171 : 0x86efac);
        }
      });
      berthBeaconGroup.rotation.y = t * 0.85;
      beaconLens.material.color.setHex(Math.sin(t * 2.2) > 0.15 ? 0x22c55e : 0xfbbf24);
      shipGroup.rotation.x = Math.cos(t * 1.1) * (0.008 + seaState * 0.004);
      radarSpinner.rotation.y += 0.06;

      // Harbor Traffic & Crane Motion
      tugOne.position.x = 22 + Math.cos(t * 0.12) * 12;
      tugOne.position.z = -18 + Math.sin(t * 0.12) * 4;
      tugOne.rotation.y = -t * 0.12 + Math.PI;
      tugTwo.position.x = -27 + Math.cos(t * 0.09 + Math.PI) * 9;
      tugTwo.position.z = 13 + Math.sin(t * 0.09 + Math.PI) * 5;
      tugTwo.rotation.y = -t * 0.09;
      tugOne.userData.beacon.material.color.setHex(Math.sin(t * 4) > 0 ? 0xfbbf24 : 0xf97316);
      tugTwo.userData.beacon.material.color.setHex(Math.sin(t * 3.2) > 0 ? 0x38bdf8 : 0xf97316);

      craneGroups.forEach(({ boom, phase }) => {
        boom.rotation.z = -0.12 + Math.sin(t * 0.16 + phase) * 0.06;
      });

      wakeRings.forEach((wake, index) => {
        const cycle = (t * 0.22 + index / wakeRings.length) % 1;
        wake.visible = isRun && !isPause;
        wake.position.set(tugOne.position.x - 3.2 - cycle * 4.5, 0.12, tugOne.position.z);
        wake.scale.setScalar(0.55 + cycle * 1.15);
      });

      // Pump Impeller & Fault Shake
      if (isRun && !isPause && rpm > 10) {
        impellerGroup.rotation.z -= (rpm / 1450) * 0.16;
      }
      if (fault === "pump") {
        motorMat.color.setHex(0x991b1b);
        voluteMat.color.setHex(0xef4444);
        pumpGroup.position.x = -5.2 + Math.sin(t * 45) * 0.04;
      } else {
        motorMat.color.setHex(0x1d4ed8);
        voluteMat.color.setHex(0x3b82f6);
        pumpGroup.position.x = -5.2;
      }

      // Valve Handwheel Position & Manual Pipe Open/Close State
      const pipeOpen = s?.pipe_open ?? true;
      const zonesOpen = (s?.zone_1_open ?? true) && (s?.zone_2_open ?? true) && (s?.zone_3_open ?? true);
      const lineOpen = pipeOpen && zonesOpen;
      valveMat.color.setHex(!lineOpen ? 0xf59e0b : fault === "valve" ? 0xd97706 : 0xb91c1c);
      handwheelGroup.position.y = 0.92 + ((pipeOpen ? valvePct : 0) / 100) * 0.45;
      handwheelGroup.rotation.y = ((pipeOpen ? valvePct : 0) / 100) * Math.PI * 2;

      // Pipe Cutaway & Stream Color
      outerPipeMat.opacity = cutawayRef.current ? 0.34 : 0.92;
      outerPipeMat.transparent = cutawayRef.current;
      if (!lineOpen || fault === "leak" || fault === "blockage") {
        innerStreamMat.color.setHex(0xef4444);
        innerStreamMat.emissive.setHex(0x991b1b);
      } else if (fault === "surge") {
        innerStreamMat.color.setHex(0xf59e0b);
        innerStreamMat.emissive.setHex(0xb45309);
      } else {
        innerStreamMat.color.setHex(0x22c55e);
        innerStreamMat.emissive.setHex(0x15803d);
      }

      // Flowing Oil Particles (Main 400mm Line, Parallel Aux Line, & North Berth Line)
      const speed = isRun && !isPause && lineOpen ? Math.max(0, (flow / 1800) * 0.0065) : 0;
      flowParticles.forEach((p) => {
        p.offset = (p.offset + speed) % 1;
        p.mesh.position.x = -4.4 + p.offset * pipeLen;
        p.mesh.visible = lineOpen && flow > 30;
      });
      auxParticles.forEach((p) => {
        p.offset = (p.offset + speed * 0.85) % 1;
        p.mesh.position.x = -4.4 + p.offset * pipeLen;
        p.mesh.visible = lineOpen && flow > 30;
      });
      northParticles.forEach((p) => {
        p.offset = (p.offset + (isRun && !isPause ? 0.0032 : 0)) % 1;
        p.mesh.position.copy(northArmCurve.getPoint(p.offset));
        p.mesh.visible = isRun && !isPause;
      });

      // Leak Spray Physics
      const showLeak = fault === "leak";
      leakSlick.visible = showLeak;
      if (showLeak) {
        const sScale = 1 + 0.15 * Math.sin(t * 2.5);
        leakSlick.scale.set(sScale, 1, sScale);
      }
      leakDrops.forEach((d) => {
        d.mesh.visible = showLeak;
        if (showLeak) {
          const dt = (t * 1.4 + d.phase) % 1;
          d.mesh.position.x = 4.8 + Math.cos(d.angle) * 0.85 * dt;
          d.mesh.position.z = Math.sin(d.angle) * 0.85 * dt;
          d.mesh.position.y = 1.9 + 0.45 * dt - 1.25 * dt * dt;
        }
      });

      // Blockage Pulse
      blockageRing.visible = fault === "blockage";
      if (fault === "blockage") {
        const sc = 1 + 0.18 * Math.sin(t * 6);
        blockageRing.scale.set(sc, sc, 1);
      }

      // Surge Shockwave Rings
      surgeRings.forEach((sr) => {
        sr.mesh.visible = fault === "surge";
        if (fault === "surge") {
          const u = (t * 0.65 + sr.offset) % 1;
          sr.mesh.position.set(-4.4 + u * pipeLen, 1.9, 0);
          const sc = 1 + 0.45 * Math.sin(u * Math.PI);
          sr.mesh.scale.set(sc, sc, 1);
        }
      });

      // Tank TK-101 Internal Oil Height + All Port Tank Farm Levels & Status Rings (Zero Default Fallbacks)
      const tk101Info = (tf || []).find((x) => x.name === "TK-101 Shore Tank");
      const tk101Unmeasured = !tk101Info || tk101Info.unmeasured || tk101Info.level_percent == null;
      const tk101Pct = tk101Unmeasured ? 0 : Number(tk101Info.level_percent);
      const oilH = Math.max(0.05, (tk101Pct / 100) * 5.4);
      oilCol.scale.set(1, oilH, 1);
      oilCol.position.y = 0.24 + oilH / 2;
      oilCol.visible = !tk101Unmeasured && tk101Pct > 0.2;

      tk101Ring.material.color.setHex(
        tk101Info?.is_active_target
          ? 0x22c55e
          : tk101Unmeasured
            ? 0x64748b
            : tk101Info?.is_best
              ? 0xfacc15
              : tk101Info?.fill_state === "FULL"
                ? 0xef4444
                : 0x22c55e
      );

      let activeTargetCfg = null;
      Object.values(farmMeshes).forEach((fm) => {
        const info = (tf || []).find((x) => x.name === fm.name);
        const unmeasured = !info || info.unmeasured || info.level_percent == null;
        const pct = unmeasured ? 0 : Number(info.level_percent);
        const hFill = Math.max(0.05, (pct / 100) * (fm.h - 0.35));
        fm.liq.scale.set(1, hFill, 1);
        fm.liq.position.y = 0.2 + hFill / 2;
        fm.liq.visible = !unmeasured && pct > 0.2;

        const isFull = !unmeasured && info.fill_state === "FULL";
        const isEmpty = !unmeasured && info.fill_state === "EMPTY";
        const isBest = !unmeasured && Boolean(info.is_best);
        const isTarget = Boolean(info?.is_active_target);
        if (isTarget) activeTargetCfg = fm;
        const statusHex = isTarget ? 0x22c55e : unmeasured ? 0x64748b : isBest ? 0xfacc15 : isFull ? 0xef4444 : isEmpty ? 0x38bdf8 : 0x22c55e;
        fm.ringMat.color.setHex(statusHex);
        fm.liqMat.color.setHex(isFull ? 0xef4444 : isEmpty ? 0x0284c7 : 0x16a34a);
        fm.branchMat.color.setHex(isTarget && lineOpen ? 0x22c55e : 0x94a3b8);
        fm.branchMat.emissive.setHex(isTarget && lineOpen ? 0x15803d : 0x000000);
        fm.branchMat.emissiveIntensity = isTarget && lineOpen ? 0.6 : 0;
      });

      // Animate green oil particles flowing along Shore Distribution Manifold into the Operator-Selected Tank
      targetRoutePulses.forEach((tp) => {
        const showTargetFlow = Boolean(activeTargetCfg) && isRun && !isPause && lineOpen && flow > 30;
        tp.mesh.visible = showTargetFlow;
        if (showTargetFlow && activeTargetCfg) {
          tp.offset = (tp.offset + speed * 0.9) % 1;
          const u = tp.offset;
          if (u < 0.22) {
            const k = u / 0.22;
            tp.mesh.position.set(11.6 + k * (19.2 - 11.6), 1.68, 0);
          } else if (u < 0.56) {
            const k = (u - 0.22) / 0.34;
            tp.mesh.position.set(19.2, 1.68, k * activeTargetCfg.z);
          } else {
            const k = (u - 0.56) / 0.44;
            tp.mesh.position.set(19.2 + k * (activeTargetCfg.x - 19.2), 1.68, activeTargetCfg.z);
          }
        }
      });

      // Wind turbines, Cloud Drift, Flare Pulse, Extra Tankers, Radar Scanners, Funnel Smoke, Ship Wakes & Tugboats
      cloudClusters.forEach((cg, idx) => {
        cg.position.x = -65 + ((cg.position.x + 65 + 0.012 * (idx + 1)) % 140);
      });
      flareTip.scale.setScalar(0.9 + 0.25 * Math.sin(t * 7.5));
      turbineRotors.forEach((r, idx) => {
        r.rotation.z -= 0.025 + idx * 0.004;
      });
      ship2Group.position.y = 0.2 + Math.sin(t * 1.1 + 1.4) * (0.06 + seaState * 0.02);
      ship2Group.rotation.z = Math.sin(t * 0.8 + 1.0) * 0.008;
      if (ship2Group.userData.radar) ship2Group.userData.radar.rotation.y += 0.05;

      ship3Group.position.x = -30.0 + Math.sin(t * 0.14) * 2.2;
      ship3Group.position.y = 0.2 + Math.cos(t * 1.0 + 0.6) * (0.08 + seaState * 0.025);
      ship3Group.rotation.z = Math.cos(t * 0.75) * 0.014;
      if (ship3Group.userData.radar) ship3Group.userData.radar.rotation.y += 0.055;
      tugGroup.position.y = 0.1 + Math.sin(t * 1.8) * 0.06;

      smokePuffs.forEach((sp) => {
        const u = (t * 0.35 + sp.phase) % 1;
        sp.mesh.position.set(
          sp.origin.sx - u * 2.8 + Math.sin(t + sp.phase * 6) * 0.2,
          sp.origin.sy + u * 3.8,
          sp.origin.sz + u * 0.8
        );
        sp.mesh.scale.setScalar(0.55 + u * 1.65);
        sp.mat.opacity = 0.28 * (1 - u);
      });

      shipWakeRings.forEach((wr, idx) => {
        const u = (t * 0.28 + wr.phase) % 1;
        const dx = idx >= 4 ? Math.sin(t * 0.14) * 2.2 : 0;
        wr.mesh.position.set(wr.origin.x + dx, 0.11, wr.origin.z);
        wr.mesh.scale.set(wr.origin.sx * (1 + u * 0.26), wr.origin.sz * (1 + u * 0.35), 1);
        wr.mat.opacity = 0.28 * (1 - u);
      });

      // Smart PIG capsule position along 0 -> 150 m
      const pigActive = Boolean(s?.pig_active);
      const pigPosM = Number(s?.pig_position_m ?? 0);
      pigGroup.visible = pigActive;
      if (pigActive) {
        pigGroup.position.x = -4.4 + (pigPosM / 150) * pipeLen;
      }

      controls.autoRotate = autoOrbitRef.current;
      controls.autoRotateSpeed = 1.1;
      controls.update();
      renderer.render(scene, camera);

      // Update projected HTML labels
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      Object.entries(anchors).forEach(([key, vec]) => {
        const el = labelRefs.current[key];
        if (!el) return;
        tmpV.copy(vec).project(camera);
        if (tmpV.z > 1) {
          el.style.display = "none";
        } else {
          el.style.display = "block";
          el.style.left = `${(tmpV.x * 0.5 + 0.5) * cw}px`;
          el.style.top = `${(-tmpV.y * 0.5 + 0.5) * ch}px`;
        }
      });
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const jumpPreset = (key) => {
    setActivePreset(key);
    const p = CAMERA_PRESETS[key];
    if (cameraObjRef.current && controlsRef.current && p) {
      cameraObjRef.current.position.set(...p.pos);
      controlsRef.current.target.set(...p.target);
      controlsRef.current.update();
    }
  };

  const rpm = state?.pump_rpm == null ? null : Math.round(state.pump_rpm);
  const valve = state?.valve_position_pct == null ? null : Math.round(state.valve_position_pct);
  const flow = state?.pipeline_flow_rate_m3h == null ? null : Math.round(state.pipeline_flow_rate_m3h);
  const inlet = state?.pipeline_inlet_pressure_bar == null ? null : Number(state.pipeline_inlet_pressure_bar);
  const tank = state?.tank_level_pct == null ? null : Number(state.tank_level_pct);
  const fault = state?.fault || "none";

  const findTankInfo = (name) => {
    const t = (tankFarm || []).find((x) => x.name === name);
    const unmeasured = !t || t.unmeasured || t.level_percent == null;
    return {
      pct: unmeasured ? "--" : `${Number(t.level_percent).toFixed(1)}%`,
      fillState: unmeasured ? "UNMEASURED" : t.fill_state,
      isBest: !unmeasured && Boolean(t.is_best),
    };
  };
  const farmBadges = [
    { key: "tk102", label: "TK-102", ...findTankInfo("TK-102 Buffer Tank") },
    { key: "tk103", label: "TK-103", ...findTankInfo("TK-103 Heavy Residue Tank") },
    { key: "tk104", label: "TK-104", ...findTankInfo("TK-104 High-Cap Export Tank") },
    { key: "tk105", label: "TK-105", ...findTankInfo("TK-105 Light Sweet Tank") },
    { key: "tk106", label: "TK-106", ...findTankInfo("TK-106 Deepwater Reserve Tank") },
    { key: "tk107", label: "TK-107", ...findTankInfo("TK-107 Inland Crude Tank") },
    { key: "tk108", label: "TK-108", ...findTankInfo("TK-108 Clean Reserve Tank") },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: "10px", minHeight: 0 }}>
      {!compact && (
        <div className="subview-hdr">
          <div className="subview-title">
            NEXAFLOW 3D Oil Port Twin — <span>Terminal 01 &amp; Multi-Tank Farm</span>
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            <button className={`btn-ui ${activePreset === "overview" ? "active-btn" : ""}`} onClick={() => jumpPreset("overview")}>
              3D Port Overview
            </button>
            <button className={`btn-ui ${activePreset === "tankfarm" ? "active-btn" : ""}`} onClick={() => jumpPreset("tankfarm")}>
              Tank Farm
            </button>
            <button className={`btn-ui ${activePreset === "ship" ? "active-btn" : ""}`} onClick={() => jumpPreset("ship")}>
              Vessel &amp; Dolphins
            </button>
            <button className={`btn-ui ${activePreset === "skid" ? "active-btn" : ""}`} onClick={() => jumpPreset("skid")}>
              Pump &amp; Valve
            </button>
            <button className={`btn-ui ${activePreset === "tank" ? "active-btn" : ""}`} onClick={() => jumpPreset("tank")}>
              Tank TK-101
            </button>
            <button className={`btn-ui ${activePreset === "top" ? "active-btn" : ""}`} onClick={() => jumpPreset("top")}>
              Top-Down
            </button>
            <button className={`btn-ui ${cutaway ? "active-btn" : ""}`} onClick={() => setCutaway((v) => !v)}>
              {cutaway ? "◉ Pipe X-Ray" : "○ Solid Pipe"}
            </button>
            <button className={`btn-ui ${autoOrbit ? "active-btn" : ""}`} onClick={() => setAutoOrbit((v) => !v)}>
              {autoOrbit ? "⏸ Auto-Orbit" : "⟳ Auto-Orbit"}
            </button>
          </div>
        </div>
      )}

      <div className="glass-card" style={{ flex: 1, minHeight: compact ? "210px" : "420px", padding: 0, position: "relative", overflow: "hidden" }}>
        <div ref={mountRef} style={{ width: "100%", height: "100%", cursor: "grab" }} />

        {/* Projected 3D Telemetry Callout Labels */}
        <div ref={(el) => (labelRefs.current.ship = el)} className="callout-card" style={{ pointerEvents: "none" }}>
          <div className="callout-title">NEXAFLOW</div>
          <div className="callout-sub tnum">Sea State {formatLive(state?.ship_sea_state, 0)}</div>
        </div>
        <div ref={(el) => (labelRefs.current.pump = el)} className={`callout-card ${fault === "pump" ? "fault" : ""}`} style={{ pointerEvents: "none" }}>
          <div className="callout-title">Pump</div>
          <div className="callout-sub tnum">{rpm == null ? "Awaiting live data" : `${rpm} RPM`}</div>
        </div>
        <div ref={(el) => (labelRefs.current.valve = el)} className={`callout-card ${fault === "valve" ? "fault" : ""}`} style={{ pointerEvents: "none" }}>
          <div className="callout-title">Valve</div>
          <div className="callout-sub tnum">{valve == null ? "Awaiting live data" : `${valve}% Open`}</div>
        </div>
        <div ref={(el) => (labelRefs.current.pipe = el)} className={`callout-card ${fault === "leak" || fault === "blockage" || fault === "surge" ? "fault" : ""}`} style={{ pointerEvents: "none" }}>
          <div className="callout-title">Pipeline</div>
          <div className="callout-sub tnum">{flow == null || inlet == null ? "Awaiting live data" : `${flow} m³/h · ${inlet.toFixed(1)} bar`}</div>
        </div>
        <div ref={(el) => (labelRefs.current.tank = el)} className="callout-card" style={{ pointerEvents: "none" }}>
          <div className="callout-title">TK-101</div>
          <div className="callout-sub tnum">{findTankInfo("TK-101 Shore Tank").pct} · {findTankInfo("TK-101 Shore Tank").fillState}</div>
        </div>
        {!compact &&
          farmBadges.map((b) => (
            <div
              key={b.key}
              ref={(el) => (labelRefs.current[b.key] = el)}
              className={`callout-card ${b.fillState === "FULL" ? "fault" : ""}`}
              style={{
                pointerEvents: "none",
                borderColor: b.isBest ? "#facc15" : b.fillState === "EMPTY" ? "#38bdf8" : undefined,
              }}
            >
              <div className="callout-title">
                {b.label} {b.isBest ? "★ BEST" : ""}
              </div>
              <div className="callout-sub tnum">
                {b.pct} · {b.fillState}
              </div>
            </div>
          ))}

        <div
          style={{
            position: "absolute",
            bottom: "10px",
            left: "10px",
            background: "rgba(5,16,36,0.84)",
            border: "1px solid rgba(56,189,248,0.35)",
            borderRadius: "7px",
            padding: "6px 10px",
            fontSize: "10.5px",
            color: "#cbd5e1",
            backdropFilter: "blur(6px)",
            pointerEvents: "none",
          }}
        >
          <b>WebGL 3D Controls:</b> Left-drag orbit · Right-drag pan · Scroll zoom · Live wave, impeller &amp; fluid physics
        </div>
      </div>
    </div>
  );
}
