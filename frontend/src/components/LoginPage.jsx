import { useEffect, useRef, useState } from "react";
import { api } from "../services/api";

const DEMO_ACCOUNTS = [
  { role: "Operator", username: "operator", password: "operator123", detail: "Live monitoring & 3D port", icon: "◎" },
  { role: "Supervisor", username: "supervisor", password: "supervisor123", detail: "Operate pipes, tanks & alerts", icon: "◈" },
  { role: "Admin", username: "admin", password: "admin123", detail: "Full terminal control", icon: "◆" },
];

const FEATURES = [
  { icon: "⛨", title: "3D Port & 8 Tanks" },
  { icon: "◉", title: "AI Pipe Camera" },
  { icon: "⇄", title: "Manual Pipe Control" },
  { icon: "⚖", title: "Density Tank Finder" },
];

export default function LoginPage({ onLogin, busy = false }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);
  const [error, setError] = useState("");
  const [coreOnline, setCoreOnline] = useState(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    api
      .health()
      .then(() => {
        if (!cancelled) setCoreOnline(true);
      })
      .catch(() => {
        if (!cancelled) setCoreOnline(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Animated maritime harbor twilight canvas backdrop for the left showcase panel
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let rafId = 0;
    const start = performance.now();

    const draw = (now) => {
      const w = (canvas.width = canvas.clientWidth || 780);
      const h = (canvas.height = canvas.clientHeight || 820);
      const t = (now - start) * 0.001;
      const horizonY = h * 0.56;

      // Twilight Sky
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, "#040d1d");
      sky.addColorStop(0.55, "#0d2649");
      sky.addColorStop(0.85, "#3b2c4e");
      sky.addColorStop(1, "#a2543d");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, horizonY);

      // Horizon Sunset Glow
      const glow = ctx.createRadialGradient(w * 0.65, horizonY, 10, w * 0.65, horizonY, w * 0.48);
      glow.addColorStop(0, "rgba(253, 186, 116, 0.52)");
      glow.addColorStop(0.5, "rgba(249, 115, 22, 0.16)");
      glow.addColorStop(1, "rgba(4, 13, 29, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, horizonY);

      // Ocean
      const sea = ctx.createLinearGradient(0, horizonY, 0, h);
      sea.addColorStop(0, "#193a62");
      sea.addColorStop(0.45, "#0b2241");
      sea.addColorStop(1, "#040e1f");
      ctx.fillStyle = sea;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      // Gentle Ripples
      ctx.strokeStyle = "rgba(125, 211, 252, 0.16)";
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 8; i++) {
        const y = horizonY + 14 + i * ((h - horizonY) / 9);
        const amp = Math.sin(t * 1.1 + i) * 6;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.3, y + amp, w * 0.65, y - amp, w, y);
        ctx.stroke();
      }

      // Silhouette Oil Tanker Ship
      const bob = Math.sin(t * 1.3) * 2.5;
      ctx.save();
      ctx.translate(0, bob);
      ctx.fillStyle = "#091527";
      ctx.beginPath();
      ctx.moveTo(w * 0.12, horizonY + 16);
      ctx.lineTo(w * 0.45, horizonY + 16);
      ctx.lineTo(w * 0.49, horizonY - 2);
      ctx.lineTo(w * 0.11, horizonY + 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#162945";
      ctx.fillRect(w * 0.14, horizonY - 26, 42, 28);
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(w * 0.148, horizonY - 20, 26, 4);
      ctx.restore();

      // Silhouette Shore Tanks on right horizon
      [0.64, 0.72, 0.81].forEach((rx, idx) => {
        const tx = w * rx;
        const tw = 44 + idx * 6;
        const th = 34 + (idx % 2) * 8;
        ctx.fillStyle = "#132946";
        ctx.fillRect(tx, horizonY - th + 10, tw, th);
        ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
        ctx.strokeRect(tx, horizonY - th + 10, tw, th);
      });

      // Glowing Green Underwater/Jetty Transfer Pipeline along Foreground
      const py = h * 0.72;
      ctx.strokeStyle = "rgba(34, 197, 94, 0.42)";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(w * 0.1, py);
      ctx.lineTo(w * 0.9, py);
      ctx.stroke();
      ctx.fillStyle = "#86efac";
      for (let p = 0; p < 8; p++) {
        const u = ((t * 0.18 + p / 8) % 1);
        ctx.beginPath();
        ctx.arc(w * (0.1 + u * 0.8), py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (!username.trim() || !password) {
      setError("Enter your username and password.");
      return;
    }
    try {
      await onLogin(username.trim().toLowerCase(), password);
    } catch (err) {
      setError(err?.message || "Login failed.");
    }
  }

  function useAccount(account, autoSubmit = false) {
    setUsername(account.username);
    setPassword(account.password);
    setError("");
    if (autoSubmit) {
      onLogin(account.username, account.password).catch((err) => {
        setError(err?.message || "Login failed.");
      });
    }
  }

  return (
    <main className="login-shell">
      <section className="login-visual" aria-label="NEXAFLOW oil terminal overview">
        <canvas
          ref={canvasRef}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: 0 }}
        />
        <div className="login-visual-wash" />
        <div className="login-ambient-grid" />
        <div className="login-scan-line" />
        <div className="login-transfer-track">
          <span />
          <span />
          <span />
        </div>

        <div className="login-product-brand">
          <div className="login-brand-mark">
            <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M6 22c4-5 8-5 12 0s8 5 12 0" stroke="#38bdf8" strokeLinecap="round" />
              <path d="M6 15c4-5 8-5 12 0s8 5 12 0" stroke="#86efac" strokeLinecap="round" />
              <circle cx="18" cy="9" r="3" fill="#38bdf8" stroke="none" />
            </svg>
          </div>
          <div>
            <strong>
              NEXA<span>FLOW</span>
            </strong>
            <small>Marine Oil Port &amp; Pipeline Digital Twin</small>
          </div>
          <div
            className="login-status-strip"
            style={{
              marginLeft: "auto",
              padding: "6px 11px",
              borderRadius: "999px",
              background: "rgba(6, 22, 46, 0.78)",
              border: "1px solid rgba(56, 189, 248, 0.3)",
            }}
          >
            <span>
              <i style={{ background: coreOnline === false ? "#f59e0b" : "#22c55e" }} />
              {coreOnline === false ? "Core Offline" : "Terminal 01 Online"}
            </span>
          </div>
        </div>

        <div className="login-visual-copy">
          <p>DIGITAL OPERATIONS CENTRE</p>
          <h1>NEXAFLOW</h1>
          <span>
            Real-time Ship-to-Shore Oil Transfer, Multi-Tank Capacity Analytics, 3D WebGL Port &amp; AI Camera Fault Perception.
          </span>
        </div>

        <div className="login-feature-grid">
          {FEATURES.map((f) => (
            <div key={f.title}>
              <span>{f.icon}</span>
              <strong>{f.title}</strong>
            </div>
          ))}
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <div className="login-heading">
            <span className="login-kicker">Authorized Port Access</span>
            <h2>Sign in to NEXAFLOW</h2>
            <p>Access live telemetry, 3D terminal controls, and AI safety diagnostics.</p>
          </div>

          <form onSubmit={submit} className="login-form">
            <label>
              <span>Username</span>
              <div className="login-field-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
                </svg>
                <input
                  autoComplete="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="Enter operator username"
                  disabled={busy}
                />
              </div>
            </label>

            <label>
              <span>Password</span>
              <div className="login-password-wrap login-field-wrap">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="11" width="18" height="11" rx="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <input
                  autoComplete="current-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter password"
                  disabled={busy}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  title={showPassword ? "Hide password" : "Show password"}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                </button>
              </div>
            </label>

            <div className="login-options">
              <label className="remember-me">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Keep shift session active</span>
              </label>
              <button type="button" className="forgot-link" onClick={() => setHelpOpen((v) => !v)}>
                {helpOpen ? "Hide credentials" : "Role credentials?"}
              </button>
            </div>

            {helpOpen && (
              <div
                style={{
                  fontSize: "11px",
                  color: "#cbd5e1",
                  padding: "8px 10px",
                  borderRadius: "8px",
                  background: "rgba(6, 18, 38, 0.85)",
                  border: "1px solid rgba(56, 189, 248, 0.25)",
                }}
              >
                Click any role card below to auto-fill credentials (or double-click a role card to sign in directly).
              </div>
            )}

            {error && (
              <div className="login-error" role="alert">
                {error}
              </div>
            )}

            <button className="login-submit" type="submit" disabled={busy}>
              <span>{busy ? "Authenticating..." : "Sign in"}</span>
            </button>
          </form>

          <div className="login-role-divider">
            <span>Select terminal role</span>
          </div>

          <div className="login-account-grid">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.role}
                type="button"
                onClick={() => useAccount(account, false)}
                onDoubleClick={() => useAccount(account, true)}
                title={`Click to fill ${account.role} (${account.username}) or double-click to sign in`}
              >
                <span className="role-icon">{account.icon}</span>
                <strong>{account.role}</strong>
                <small>{account.detail}</small>
              </button>
            ))}
          </div>

          <div className="login-security">
            <span>⛨</span> PBKDF2-SHA256 Token Auth · ASME B31.4 &amp; ISO 17776 Compliant
          </div>
        </div>
      </section>
    </main>
  );
}
