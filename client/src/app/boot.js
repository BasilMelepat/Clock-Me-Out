import { initCloudSync } from "./cloudSync.js";
import { startApp } from "./core.js";

const SPLASH_FADE_MS = 320;
const onDomReady = (fn) =>
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn, { once: true }) : fn();

// Same light/dark + colour theme the page restores before the app starts; also syncs the bulb button.
function applySavedTheme() {
  try {
    const color = localStorage.getItem("cmoThemeColor");
    if (color && /^[a-z]+$/.test(color) && color !== "ocean") document.body.classList.add("theme-" + color);
    if (localStorage.getItem("cmoTheme") === "dark") {
      document.body.classList.add("dark-mode");
      const btn = document.getElementById("themeToggleBtn");
      btn.setAttribute("aria-pressed", "false");
      btn.setAttribute("aria-label", "Light is off. Switch to light theme");
      btn.title = "Light is off. Click to switch it on";
    }
  } catch { /* storage unavailable */ }
}

function showLoadFailure(message) {
  const splash = document.getElementById("clkSplash");
  if (!splash) return;
  splash.classList.add("failed");
  const msg = splash.querySelector(".clk-msg");
  msg.textContent = message;
  const retry = document.createElement("button");
  retry.type = "button";
  retry.className = "clk-retry";
  retry.textContent = "Try again";
  retry.onclick = () => location.reload();
  msg.parentNode.appendChild(retry);
}

// Contract with cloudSync.js: it calls clkStartApp once the cloud data is in place, or clkLoadFail if it can't be loaded.
// The app never opens on an old copy from this device.
function installHooks() {
  window.clkStartApp = function clkStartApp() {
    if (clkStartApp.called) return;
    clkStartApp.called = true;
    onDomReady(() => {
      try {
        startApp();
      } catch (e) {
        console.error(e);
        return showLoadFailure("Something went wrong while opening the app.");
      }
      const splash = document.getElementById("clkSplash");
      if (splash) {
        splash.classList.add("done");
        setTimeout(() => splash.remove(), SPLASH_FADE_MS);
      }
    });
  };
  window.clkLoadFail = (message) => onDomReady(() => showLoadFailure(message));

  // Keep the browser's install prompt for the Settings "Install app" button.
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    window.clkInstallEvent = e;
    window.dispatchEvent(new Event("clk-install-ready"));
  });
  window.addEventListener("appinstalled", () => {
    window.clkInstallEvent = null;
    window.dispatchEvent(new Event("clk-installed"));
  });
}

let booted = false;
export function bootApp() {
  if (booted) return; // React may run the mount effect twice in development
  booted = true;
  applySavedTheme();
  installHooks();
  try {
    initCloudSync();
  } catch (e) {
    console.error(e);
    showLoadFailure("Could not load your data. " + (e.message || "Something went wrong"));
  }
}
