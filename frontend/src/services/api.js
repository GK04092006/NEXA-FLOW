const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

async function request(path, options = {}) {
  const stored = localStorage.getItem("oilTwinAuth");
  let token = null;
  try {
    token = stored ? JSON.parse(stored)?.token : null;
  } catch {
    token = null;
  }

  const headers = new Headers(options.headers || {});
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (!response.ok) {
    throw new Error(`API request failed (${response.status}): ${path}`);
  }
  return response.json();
}

export const api = {
  login: (username, password) =>
    request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    }),
  logout: () => request("/api/auth/logout", { method: "POST" }),
  me: () => request("/api/auth/me"),
  health: () => request("/api/health"),
  pipelines: () => request("/api/pipelines"),
  sensors: () => request("/api/sensors"),
  alerts: () => request("/api/alerts"),
  tanks: () => request("/api/tanks"),
  tankAnalysis: (densityKgm3, requiredM3) => {
    const qs = new URLSearchParams();
    if (densityKgm3 != null) qs.set("density_kgm3", String(densityKgm3));
    if (requiredM3 != null) qs.set("required_m3", String(requiredM3));
    return request(`/api/tanks/analysis?${qs.toString()}`);
  },
  selectTargetTank: (tankName) =>
    request("/api/tanks/select-target", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tank_name: tankName }),
    }),
  tankSourceMode: (mode, clearValues = false) =>
    request("/api/tanks/source-mode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode, clear_values: clearValues }),
    }),
  syncTankSensors: () => request("/api/tanks/sync-sensors", { method: "POST" }),
  updateTankReading: (tankId, payload) =>
    request(`/api/tanks/${tankId}/reading`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  predictions: () => request("/api/predictions"),
  acknowledgeAlert: (id, acknowledgedBy = "Chief Cargo Officer") =>
    request(`/api/alerts/${id}/acknowledge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acknowledged_by: acknowledgedBy }),
    }),
  acknowledgeAllAlerts: (acknowledgedBy = "Chief Cargo Officer") =>
    request("/api/alerts/acknowledge-all", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acknowledged_by: acknowledgedBy }),
    }),
  createAlert: (payload) =>
    request("/api/alerts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  // Live OilShipPDD Digital Twin API
  twinState: () => request("/api/twin/state"),
  twinStep: () => request("/api/twin/step", { method: "POST" }),
  twinControl: (action) =>
    request("/api/twin/control", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    }),
  twinEsd: () => request("/api/twin/esd", { method: "POST" }),
  twinInterlock: (enabled) =>
    request("/api/twin/interlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    }),
  twinEnvironment: (seaState, ambientTempC, crudeGrade = null) =>
    request("/api/twin/environment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sea_state: seaState, ambient_temp_c: ambientTempC, crude_grade: crudeGrade }),
    }),
  twinLaunchPig: () => request("/api/twin/pigging/start", { method: "POST" }),
  twinPipeControl: (payload) =>
    request("/api/twin/pipe-control", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  twinCameraDetect: (fault, confidencePct, zone, message) =>
    request("/api/twin/camera-detect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fault, confidence_pct: confidencePct, zone, message }),
    }),
  twinTdoa: (deltaTMs, waveSpeedMs = 1200) =>
    request("/api/twin/tdoa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ delta_t_ms: deltaTMs, wave_speed_ms: waveSpeedMs }),
    }),
  twinSetpoints: (targetRpm, targetValvePct) =>
    request("/api/twin/setpoints", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        target_rpm: Number(targetRpm),
        target_valve_pct: Number(targetValvePct),
      }),
    }),
  twinFault: (fault) =>
    request("/api/twin/fault", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fault }),
    }),
  twinWhatIf: (targetRpm, targetValvePct, fault = "none", steps = 24) =>
    request("/api/twin/whatif", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        target_rpm: Number(targetRpm),
        target_valve_pct: Number(targetValvePct),
        fault,
        steps,
      }),
    }),
  runSimulation: (scenario, durationMinutes, targetRpm = 1450, targetValvePct = 85) =>
    request("/api/simulation/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scenario,
        duration_minutes: Number(durationMinutes),
        target_rpm: Number(targetRpm),
        target_valve_pct: Number(targetValvePct),
      }),
    }),
  exportCsvUrl: `${API_URL}/api/twin/export/csv`,
};
