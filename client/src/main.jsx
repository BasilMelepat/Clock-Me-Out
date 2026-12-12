import React from "react";
import { createRoot } from "react-dom/client";
import { GoogleOAuthProvider } from "@react-oauth/google";
import App from "./App.jsx";
import Admin from "./Admin.jsx";
import DesktopLogin from "./DesktopLogin.jsx";
import "./styles.css";

// Same light/dark choice the app itself uses.
try {
  if (localStorage.getItem("cmoTheme") === "dark") document.body.classList.add("dark-mode");
  const color = localStorage.getItem("cmoThemeColor");
  if (color && /^[a-z]+$/.test(color) && color !== "ocean") document.body.classList.add("theme-" + color);
} catch { /* storage unavailable */ }

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

const root = createRoot(document.getElementById("root"));
const isAdmin = /^\/admin\/?$/.test(window.location.pathname);
const isDesktopLogin = /^\/desktop-login\/?$/.test(window.location.pathname);

if (isAdmin) {
  root.render(<React.StrictMode><Admin /></React.StrictMode>);
} else root.render(
  <React.StrictMode>
    {clientId ? (
      <GoogleOAuthProvider clientId={clientId}>
        {isDesktopLogin ? <DesktopLogin /> : <App />}
      </GoogleOAuthProvider>
    ) : (
      <main className="gate">
        <div className="card gate-card">
          <h1>Setup needed</h1>
          <p className="muted">Add <code>VITE_GOOGLE_CLIENT_ID</code> to your Vercel environment variables (or <code>client/.env</code>), then redeploy.</p>
        </div>
      </main>
    )}
  </React.StrictMode>
);

// Lets the app be installed and opened offline
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
