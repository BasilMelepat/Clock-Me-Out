import { useState } from "react";
import { GoogleLogin } from "@react-oauth/google";
import { api } from "./api.js";
import Mascot from "./Mascot.jsx";

const STATE_PATTERN = /^[a-f0-9]{32}$/;

// Opened in the system browser by the desktop app. Signs in with Google, then hands the session back through clockmeout://.
export default function DesktopLogin() {
  const state = new URLSearchParams(window.location.search).get("state") || "";
  const [phase, setPhase] = useState("ready"); // ready | busy | done
  const [error, setError] = useState("");
  const [returnUrl, setReturnUrl] = useState("");
  const dark = document.body.classList.contains("dark-mode");

  const onGoogle = async (res) => {
    setPhase("busy");
    setError("");
    try {
      const { token } = await api.post("/auth/google", { credential: res.credential });
      const url = `clockmeout://auth?${new URLSearchParams({ token, state })}`;
      setReturnUrl(url);
      setPhase("done");
      window.location.href = url;
    } catch (e) {
      setError(e.message);
      setPhase("ready");
    }
  };

  return (
    <main className="gate">
      <div className="card gate-card">
        <div className="gate-mascot"><Mascot mood={error ? "surprised" : null} /></div>
        <div className="gate-brand"><span className="gate-title">Clock me Out</span></div>

        {!STATE_PATTERN.test(state) && <p className="gate-error">Start Google sign-in from the Clock me Out desktop app.</p>}

        {STATE_PATTERN.test(state) && phase !== "done" && (
          <>
            <p className="muted small gate-note">Sign in with Google to finish signing in to the desktop app.</p>
            <div className="gate-btn">
              {phase === "busy" ? <span className="muted">Signing in…</span> : (
                <GoogleLogin
                  onSuccess={onGoogle}
                  onError={() => setError("Google sign-in failed. Try again.")}
                  theme={dark ? "filled_black" : "outline"}
                  shape="pill"
                  size="large"
                />
              )}
            </div>
          </>
        )}

        {phase === "done" && (
          <>
            <p className="muted small gate-note">Signed in. Switch back to the Clock me Out desktop app. You can close this tab.</p>
            <button className="gate-submit" type="button" onClick={() => { window.location.href = returnUrl; }}>Open Clock me Out</button>
          </>
        )}

        {error && <p className="gate-error">{error}</p>}
      </div>
    </main>
  );
}
