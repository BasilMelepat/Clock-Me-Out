// Static markup of the app shell. The app core (core.js) wires it up by id, so it must render exactly once.
export default function Header() {
  return (
    <header className="app-header">
      <div className="brand">
        <span className="brand-text">
          <span className="app-header-title" id="brandTitle" role="link" tabIndex="0" title="Go to Shift Details">
            Clock me Out
          </span>
          {" "}
          <span className="brand-meta">
            <span className="version-badge" id="versionBadge" role="button" tabIndex="0" title="Reload page" aria-label="Reload page">
              v{__APP_VERSION__}
            </span>
          </span>
        </span>
      </div>
      <div className="view-bar" id="viewBar" data-view="overview">
        <div className="view-tabs" role="tablist" aria-label="Views">
          <button className="view-tab active" id="tabOverview" type="button" role="tab" aria-selected="true">
            <span className="tab-ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <rect x={2} y={7} width={20} height={14} rx={2} />
                <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
              </svg>
            </span>
            <span className="tab-emoji">
              {"💼 "}
            </span>
            Shift Details
          </button>
          {" "}
          <button className="view-tab" id="tabLog" type="button" role="tab" aria-selected="false">
            <span className="tab-ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <rect x={3} y={4} width={18} height={17} rx={3} />
                <path d="M3 9h18M8 2v4M16 2v4" />
              </svg>
            </span>
            <span className="tab-emoji">
              {"📅 "}
            </span>
            Daily Log
          </button>
          {" "}
          <button className="view-tab" id="tabMe" type="button" role="tab" aria-selected="false">
            <span className="tab-ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 3v18h18" />
                <path d="M8 17v-5M13 17V8M18 17v-9" />
              </svg>
            </span>
            <span className="tab-emoji">
              {"📊 "}
            </span>
            Overview
          </button>
        </div>
      </div>
      <div className="header-actions">
        <button id="cloudBtn" className="theme-toggle-btn header-icon-btn cloud-btn off" type="button" aria-label="Cloud sync" title="Cloud sync: set it up in Settings">
          <svg className="icon-cloud" viewBox="0 0 24 24" width={19} height={19} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
            <path className="cloud-check" d="M9.6 13.4l2.1 2.1 3.7-4" />
          </svg>
        </button>
        {" "}
        <button id="settingsBtn" className="theme-toggle-btn header-icon-btn" type="button" aria-label="Settings" title="Settings" aria-pressed="false">
          <svg className="icon-gear" viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx={12} cy={12} r={3} />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
        {" "}
        <button id="themeToggleBtn" className="theme-toggle-btn header-icon-btn" type="button" aria-label="Light is on. Switch to dark theme" title="Light is on. Click to switch it off" aria-pressed="true">
          <svg className="icon-bulb" viewBox="0 0 24 24" width={19} height={19} fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path className="rays" d="M2 8h1.5M20.5 8H22M4.6 2.6l1 1M19.4 2.6l-1 1" />
            <path className="glass" d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
            <path className="base" d="M9 18h6M10 22h4" />
          </svg>
        </button>
      </div>
    </header>
  );
}
