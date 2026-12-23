// Static markup of every tab and dialog. The app core (core.js) wires it up by id, so it must render exactly once.
export default function Views() {
  return (
    <>
      <div className="wrap wrap-overview" id="viewOverview">
        <div className="col">
          <div className="card welcome-card" id="welcomeCard">
            <button className="mascot mascot-lg" id="mascot" type="button" aria-label="Boop the mascot">
              <span className="mascot-squash" id="mascotSquash">
                <span className="mascot-layer" id="mascotDir" />
                <span className="mascot-layer" id="mascotReact" />
              </span>
            </button>
            <div className="welcome-bubble">
              <div className="welcome-greeting" id="welcomeGreeting">
                Hello 👋
              </div>
              <div className="welcome-line" id="welcomeLine">
                Add your shift details to begin the day.
              </div>
            </div>
          </div>
          <div className="card shift-attention" id="shiftCard">
            <div className="card-title">
              <span>
                📋 Shift Details
              </span>
              {" "}
              <span className="title-actions">
                <span className="date-banner" id="dateBanner" />
                {" "}
                <button className="clear-btn x-btn" id="closeShiftBtn" type="button" style={{"display": "none"}} aria-label="Clear shift details" title="Clear">
                  <span className="x-icon">
                    ❌
                  </span>
                </button>
              </span>
            </div>
            <button className="add-btn stop-shift-btn" id="stopShiftBtn" type="button" style={{"display": "none"}}>
              ⏹️ Stop shift
            </button>
            {" "}
            <button className="add-btn new-shift-btn" id="newShiftBtn" type="button" style={{"display": "none"}}>
              🚀 Start a new shift
            </button>
            {" "}
            <button className="add-btn" id="addShiftBtn" type="button">
              ➕ Add Shift Details
            </button>
            <div id="shiftBody" style={{"display": "none"}}>
              <div className="log-input-card two-col shift-details-inputs">
                <div className="log-input-box">
                  <label htmlFor="clockIn">
                    Clock-in Time
                  </label>
                  {" "}
                  <input type="time" id="clockIn" className="log-duration-input" />
                </div>
                <div className="log-input-box">
                  <label htmlFor="targetHours">
                    Target Hours
                  </label>
                  {" "}
                  <input type="text" inputMode="decimal" id="targetHours" defaultValue="8:00" className="log-target-input" aria-label="Target hours (H:MM)" />
                  {" "}
                  <span className="input-suffix">
                    hrs
                  </span>
                </div>
              </div>
              <div className="breaks-block">
                <label>
                  Breaks
                </label>
                <div id="breaksContainer" />
                <div className="breaks-actions">
                  <button className="btn-ghost-sm" id="addBreakBtn" type="button">
                    + Add Break
                  </button>
                  {" "}
                  <button className="btn-ghost-sm" id="clearBreaksBtn" type="button" style={{"display": "none"}} aria-label="Clear all breaks">
                    Clear All
                  </button>
                </div>
              </div>
            </div>
          </div>
          <button className="log-chip" id="logChip" type="button" hidden title="Open Daily Log" />
        </div>
        <div className="col">
          <div className="card clock-card" id="clockCard">
            <div className="card-title">
              <span>
                🕰️ Live Clock
              </span>
              {" "}
              <span className="clock-digital" id="clockDigital">
                --:--:--
              </span>
            </div>
            <div className="clock-wrap">
              <svg id="analogClock" className="clock-svg clock-idle" viewBox="0 0 200 200" role="img" aria-label="Analog clock showing shift progress and breaks">
                <circle className="clock-face" cx={100} cy={100} r={96} />
                {" "}
                <circle className="clock-track" cx={100} cy={100} r={86} />
                {" "}
                <path className="clock-plan" id="clockPlan" fill="none" />
                {" "}
                <path className="clock-progress" id="clockProgress" fill="none" />
                {" "}
                <path className="clock-overtime" id="clockOvertime" fill="none" />
                {" "}
                <path className="clock-plan clock-lap2" id="clockPlan2" fill="none" />
                {" "}
                <path className="clock-progress clock-lap2" id="clockProgress2" fill="none" />
                {" "}
                <path className="clock-overtime clock-lap2" id="clockOvertime2" fill="none" />
                <g id="clockBreaks" />
                <g id="clockTicks" />
                <g id="clockMarkers" />
                <g className="clock-hand clock-hour" id="clockHour">
                  <line x1={100} y1={106} x2={100} y2={68} />
                </g>
                <g className="clock-hand clock-minute" id="clockMinute">
                  <line x1={100} y1={108} x2={100} y2={50} />
                </g>
                <g className="clock-hand clock-second" id="clockSecond">
                  <line x1={100} y1={114} x2={100} y2={40} />
                </g>
                <circle className="clock-cap" cx={100} cy={100} r={4.5} />
                {" "}
                <circle className="clock-cap-dot" cx={100} cy={100} r={1.8} />
              </svg>
            </div>
            <div className="clock-status">
              <div className="clock-pills">
                <span className="clock-pill" id="clockPill">
                  Set clock-in time
                </span>
                {" "}
                <span className="clock-pill backlog" id="clockBacklogPill" hidden title="Backlog added to today's target" />
              </div>
              <span className="clock-info" id="clockInfo">
                Add clock-in to start
              </span>
            </div>
            <div className="clock-legend">
              <span>
                <i className="lg-progress" />
                Progress
              </span>
              {" "}
              <span>
                <i className="lg-break" />
                Break
              </span>
              {" "}
              <span>
                <i className="lg-in" />
                In
              </span>
              {" "}
              <span>
                <i className="lg-out" />
                Out
              </span>
            </div>
            <div className="worked-row">
              <span>
                {"⏱️ Elapsed Time: "}
                <b id="elapsedOut">
                  --:--:--
                </b>
              </span>
              {" "}
              <span>
                {"✅ Hours Worked: "}
                <b id="totalHoursOut">
                  --
                </b>
              </span>
            </div>
          </div>
          <div className="app-footer footer-desktop">
            © 2026 Basil Melepat · Designed for You
          </div>
        </div>
        <div className="col">
          <div className="card result" id="resultCard" style={{"display": "none"}}>
            <div className="particles" aria-hidden="true">
              <span style={{"left": "8%", "width": "5px", "height": "5px", "animationDelay": "0s", "animationDuration": "4.5s"}} />
              {" "}
              <span style={{"left": "20%", "width": "3px", "height": "3px", "animationDelay": "0.8s", "animationDuration": "5.2s"}} />
              {" "}
              <span style={{"left": "34%", "width": "4px", "height": "4px", "animationDelay": "1.6s", "animationDuration": "4s"}} />
              {" "}
              <span style={{"left": "48%", "width": "6px", "height": "6px", "animationDelay": "0.4s", "animationDuration": "5.8s"}} />
              {" "}
              <span style={{"left": "60%", "width": "3px", "height": "3px", "animationDelay": "2.2s", "animationDuration": "4.6s"}} />
              {" "}
              <span style={{"left": "72%", "width": "5px", "height": "5px", "animationDelay": "1.2s", "animationDuration": "5s"}} />
              {" "}
              <span style={{"left": "84%", "width": "4px", "height": "4px", "animationDelay": "2.8s", "animationDuration": "4.3s"}} />
              {" "}
              <span style={{"left": "92%", "width": "3px", "height": "3px", "animationDelay": "0.2s", "animationDuration": "5.5s"}} />
            </div>
            <div className="card-title">
              <span>
                🏁 Clock-Out Time
              </span>
            </div>
            <div className="result-body">
              <div className="time" id="clockOutTime">
                --:--
              </div>
              <div className="clockout-date-note" id="clockOutDateNote" style={{"display": "none"}} />
              <div className="detail" id="resultDetail" />
            </div>
            <div className="breakdown">
              <span>
                {"💼 Hours Worked: "}
                <b id="workHoursOut">
                  --
                </b>
              </span>
              {" "}
              <span>
                {"☕ Break Time: "}
                <b id="breakHoursOut">
                  --
                </b>
              </span>
            </div>
          </div>
          <div className="card" id="lateCard">
            <div className="card-title" id="lateTitleRow">
              <span>
                ⏱️ Running Late Balance
              </span>
              {" "}
              <button className="clear-btn x-btn" id="clearLateBtn" type="button" style={{"display": "none"}} aria-label="Clear running late balance" title="Clear">
                <span className="x-icon">
                  ❌
                </span>
              </button>
            </div>
            <button className="add-btn" id="addLatePlanBtn" type="button">
              ➕ Add Running Late Time
            </button>
            <div id="latePlannerBody" style={{"display": "none"}}>
              <div className="row">
                <div>
                  <label htmlFor="lateMinutes">
                    Extra Minutes Behind
                  </label>
                  {" "}
                  <input type="text" inputMode="numeric" pattern="[0-9]*" maxLength={10} id="lateMinutes" placeholder="0" />
                </div>
              </div>
              <div className="late-motivation" id="lateMotivation">
                Enter your running-late balance to see today's adjusted target.
              </div>
            </div>
          </div>
          <div className="card">
            <div className="card-title" id="earlyTitleRow">
              <span>
                📤 Departure Planner
              </span>
              {" "}
              <button className="clear-btn x-btn" id="clearEarlyBtn" type="button" style={{"display": "none"}} aria-label="Clear departure plan" title="Clear">
                <span className="x-icon">
                  ❌
                </span>
              </button>
            </div>
            <button className="add-btn" id="addEarlyPlanBtn" type="button">
              ➕ Add Departure Plan
            </button>
            <div id="earlyPlannerBody" style={{"display": "none"}}>
              <div className="row">
                <div>
                  <label htmlFor="earlyTime">
                    Planned Departure Time
                  </label>
                  {" "}
                  <input type="time" id="earlyTime" />
                </div>
              </div>
              <div id="earlyCountdownWrap" style={{"display": "none"}}>
                <div className="mini-countdown-label">
                  Time Remaining Until Departure
                </div>
                <div className="mini-countdown-time" id="earlyCountdownTime">
                  --:--:--
                </div>
                <div className="mini-countdown-sub" id="earlyCountdownSub">
                  Set a planned departure time above
                </div>
              </div>
              <div className="early-result" id="earlyResult">
                Enter a time above to see the projected impact on your hours.
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="wrap wrap-log" id="viewLog" hidden>
        <div className="col">
          <div className="card">
            <div className="card-title">
              <span>
                📝 Log a Day
              </span>
              {" "}
              <button className="log-copy-btn log-reset-btn" id="logResetBtn" type="button" title="Clear the input fields" aria-label="Reset input fields">
                🔄️ Reset
              </button>
            </div>
            <div className="log-input-card">
              <div className="log-input-box log-date-box">
                <label htmlFor="logType">
                  Day type
                </label>
                <select id="logType" className="log-duration-input">
                  <option value="worked">
                    Worked
                  </option>
                  <option value="holiday">
                    Holiday
                  </option>
                  <option value="paid">
                    Paid leave (full day)
                  </option>
                  <option value="unpaid">
                    Unpaid leave (full day)
                  </option>
                  <option value="paidHalf">
                    Half day · paid leave
                  </option>
                  <option value="unpaidHalf">
                    Half day · unpaid leave
                  </option>
                </select>
              </div>
              <div className="log-input-box">
                <label htmlFor="logDuration">
                  Hours Clocked
                </label>
                {" "}
                <input type="text" id="logDuration" className="log-duration-input" placeholder="0h 0m 0s" title="Up to 24h 0m 0s" />
              </div>
              <div className="log-input-box">
                <label htmlFor="logTarget">
                  Target Hours
                </label>
                {" "}
                <input type="text" inputMode="numeric" pattern="[0-9]*" maxLength={2} id="logTarget" className="log-target-input" defaultValue="8" />
                {" "}
                <span className="input-suffix">
                  hrs
                </span>
              </div>
              <div className="log-input-box log-date-box">
                <label htmlFor="logDateInput">
                  Date
                </label>
                {" "}
                <input type="date" id="logDateInput" className="log-duration-input" />
              </div>
              <div className="log-add-row">
                <button className="log-add-btn" id="addLogEntryBtn" type="button">
                  ➕ Add Day
                </button>
              </div>
            </div>
          </div>
          <div className="card" id="bulkImportCard">
            <div className="card-title">
              <span>
                🗃️ Bulk Import
              </span>
              {" "}
              <button className="clear-btn x-btn" id="closeBulkBtn" type="button" style={{"display": "none"}} aria-label="Close bulk import" title="Close">
                <span className="x-icon">
                  ❌
                </span>
              </button>
            </div>
            <button className="add-btn" id="openBulkBtn" type="button">
              ➕ Add Bulk Import
            </button>
            <div id="bulkImportBody" className="bulk" style={{"display": "none"}}>
              <div className="bulk-step">
                <div className="bulk-step-head">
                  <span className="bulk-num">
                    1
                  </span>
                  <div>
                    <b>
                      Upload an attendance sheet
                    </b>
                    <small>
                      Excel or CSV. Click, or drop files here. More than one file is fine.
                    </small>
                  </div>
                </div>
                <button id="logBulkUploadBtn" className="modal-upload-btn bulk-drop" type="button">
                  📎 Upload Attendance Excel(s) (.xlsx)
                </button>
                {" "}
                <input type="file" id="logBulkFileInput" accept=".xlsx,.xls,.csv" multiple style={{"display": "none"}} />
                <select id="logBulkEmployeeSelect" className="modal-employee-select" style={{"display": "none"}} />
              </div>
              <div className="bulk-or">
                <span>
                  or
                </span>
              </div>
              <div className="bulk-step">
                <div className="bulk-step-head">
                  <span className="bulk-num">
                    2
                  </span>
                  <div>
                    <b>
                      Paste your entries
                    </b>
                    <small>
                      One day per line
                    </small>
                  </div>
                </div>
                <textarea id="logBulkArea" className="modal-textarea" placeholder="0h 0m 0s, 8, dd-mm-yyyy\n0h 0m 0s, 8, dd-mm-yyyy\n0h 0m 0s, 8, dd-mm-yyyy" />
                <div className="bulk-format">
                  <span>
                    Format
                  </span>
                  <code>
                    8h 30m 0s, 8, 15-10-2026
                  </code>
                </div>
                <div className="modal-hint">
                  {"Comma or tab separated: "}
                  <b>
                    Xh Ym Zs, Target, dd-mm-yyyy
                  </b>
                  . The date is required (lines without one are skipped). The target is optional, and any part (h/m/s) can be left out.
                </div>
              </div>
              <div className="bulk-count" id="bulkCount" aria-live="polite" />
              <div className="log-paste-feedback" id="logBulkFeedback" />
              <button id="logBulkImportBtn" className="modal-import-btn" type="button" disabled>
                Import
              </button>
            </div>
          </div>
        </div>
        <div className="col">
          <div className="card">
            <div className="card-title">
              <span>
                📅 Calendar View
              </span>
              <div className="card-title-actions">
                <div className="cal-view-toggle" role="group" aria-label="Calendar layout">
                  <button id="calViewGrid" type="button" aria-pressed="true" title="Calendar grid" aria-label="Calendar grid">
                    <svg viewBox="0 0 24 24" width={15} height={15} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x={3} y={4} width={18} height={17} rx={3} />
                      <path d="M3 9h18M8 2v4M16 2v4" />
                    </svg>
                  </button>
                  {" "}
                  <button id="calViewList" type="button" aria-pressed="false" title="Day list" aria-label="Day list">
                    <svg viewBox="0 0 24 24" width={15} height={15} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M8 6h13M8 12h13M8 18h13" />
                      <circle cx={3.5} cy={6} r={1} />
                      <circle cx={3.5} cy={12} r={1} />
                      <circle cx={3.5} cy={18} r={1} />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
            <div id="calendarViewPanel">
              <div className="calendar-nav">
                <button className="calendar-nav-btn" id="calendarPrevBtn" type="button" aria-label="Previous month">
                  <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M15 6l-6 6 6 6" />
                  </svg>
                </button>
                {" "}
                <span className="calendar-month-label" id="calendarMonthLabel">
                  Month Year
                </span>
                {" "}
                <button className="calendar-nav-btn" id="calendarNextBtn" type="button" aria-label="Next month">
                  <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </button>
              </div>
              <div className="cal-list" id="calendarList" />
              <div className="calendar-weekdays">
                <span>
                  Sun
                </span>
                <span>
                  Mon
                </span>
                <span>
                  Tue
                </span>
                <span>
                  Wed
                </span>
                <span>
                  Thu
                </span>
                <span>
                  Fri
                </span>
                <span>
                  Sat
                </span>
              </div>
              <div className="calendar-grid" id="calendarGrid" />
              <div className="calendar-legend">
                <span>
                  <i className="calendar-dot ahead" />
                  {" Ahead / On target"}
                </span>
                {" "}
                <span>
                  <i className="calendar-dot short" />
                  {" Short"}
                </span>
                {" "}
                <span>
                  <i className="calendar-dot none" />
                  {" No entry"}
                </span>
                {" "}
                <span>
                  <i className="calendar-dot holiday" />
                  {" Holiday"}
                </span>
                {" "}
                <span>
                  <i className="calendar-dot absent" />
                  {" Unpaid leave"}
                </span>
                {" "}
                <span>
                  <i className="calendar-dot leave" />
                  {" Paid leave"}
                </span>
                {" "}
                <span>
                  <i className="calendar-dot half-paid" />
                  {" Half day paid"}
                </span>
                {" "}
                <span>
                  <i className="calendar-dot half-unpaid" />
                  {" Half day unpaid"}
                </span>
              </div>
            </div>
            <div className="log-summary clear" style={{"marginTop": "14px"}} id="logSummary">
              Log your daily hours to track your running-late balance automatically.
            </div>
            <button className="sync-btn" id="syncLogBtn" type="button" style={{"display": "none"}}>
              🔄️ Sync to Running Late Balance
            </button>
            {" "}
            <button className="sync-btn early-sync-btn" id="syncEarlyLogBtn" type="button" style={{"display": "none"}}>
              🌇 Plan an early Departure
            </button>
          </div>
          <div className="app-footer footer-desktop">
            © 2026 Basil Melepat · Designed for You
          </div>
        </div>
        <div className="col">
          <div className="card">
            <div className="card-title card-title-wrap">
              <span id="logTableTitle">
                📋 Table View
              </span>
              <div className="card-title-actions">
                <button className="log-copy-btn" id="logCopyBtn" type="button">
                  📄 Copy Log
                </button>
                {" "}
                <button className="log-copy-btn log-clear-btn" id="logClearBtn" type="button" style={{"display": "none"}}>
                  🗑️ Clear Log
                </button>
              </div>
            </div>
            <div className="log-empty" id="logTableEmpty">
              No days logged yet.
            </div>
            <div id="logListWrap" style={{"display": "none"}}>
              <div className="log-list-header" id="logSortHeader">
                <button className="log-sort" type="button" data-sort="date" title="Sort by day">
                  Day
                  <i className="log-sort-ind" />
                </button>
                {" "}
                <button className="log-sort" type="button" data-sort="clocked" title="Sort by clocked time">
                  Clocked
                  <i className="log-sort-ind" />
                </button>
                {" "}
                <button className="log-sort" type="button" data-sort="target" title="Sort by target">
                  Target
                  <i className="log-sort-ind" />
                </button>
                {" "}
                <button className="log-sort" type="button" data-sort="diff" title="Sort by ahead / short">
                  Log
                  <i className="log-sort-ind" />
                </button>
                {" "}
                <span />
              </div>
              <div id="logEntriesContainer" />
            </div>
          </div>
        </div>
      </div>
      <div className="wrap wrap-me" id="viewMe" hidden>
        <div className="card me-summary">
          <div className="me-summary-head">
            <div className="card-title">
              <span id="meMonthTitle">
                📈 This Month
              </span>
            </div>
            <div className="me-month-picker" id="meMonthPicker" hidden>
              <button type="button" className="me-month-btn" id="meMonthBtn" aria-haspopup="listbox" aria-expanded="false">
                <span className="me-month-btn-main">
                  {"📅 "}
                  <span id="meMonthBtnLabel">
                    Month
                  </span>
                </span>
                {" "}
                <span className="me-month-badge" id="meMonthBadge" hidden>
                  Current
                </span>
                {" "}
                <span className="me-chev" aria-hidden="true">
                  ▾
                </span>
              </button>
              <div className="me-month-menu" id="meMonthMenu" role="listbox" hidden />
            </div>
          </div>
          <div className="me-tiles">
            <div className="me-tile">
              <span className="me-tile-label">
                Days logged
              </span>
              <b className="me-tile-value" id="meDays">
                —
              </b>
              <span className="me-tile-sub" id="meDaysSub">

              </span>
            </div>
            <div className="me-tile">
              <span className="me-tile-label">
                Average / day
              </span>
              <b className="me-tile-value" id="meAvg">
                —
              </b>
              <span className="me-tile-sub" id="meAvgSub">

              </span>
            </div>
            <div className="me-tile">
              <span className="me-tile-label">
                Balance
              </span>
              <b className="me-tile-value" id="meBalance">
                —
              </b>
              <span className="me-tile-sub" id="meBalanceSub">

              </span>
            </div>
            <div className="me-tile">
              <span className="me-tile-label">
                Best day
              </span>
              <b className="me-tile-value" id="meBest">
                —
              </b>
              <span className="me-tile-sub" id="meBestSub">

              </span>
            </div>
            <div className="me-tile">
              <span className="me-tile-label">
                Met target
              </span>
              <b className="me-tile-value" id="meMet">
                —
              </b>
              <span className="me-tile-sub" id="meMetSub">

              </span>
            </div>
            <div className="me-tile">
              <span className="me-tile-label">
                Target streak
              </span>
              <b className="me-tile-value" id="meStreak">
                —
              </b>
              <span className="me-tile-sub" id="meStreakSub">

              </span>
            </div>
          </div>
        </div>
        <div className="col">
          <div className="card">
            <div className="card-title">
              <span>
                🎯 Month Goal
              </span>
            </div>
            <div className="me-goal">
              <div className="me-goal-main" id="meGoalMain">
                —
              </div>
              <div className="me-goal-sub" id="meGoalSub" />
            </div>
            <div className="me-off-row me-holiday-row">
              <span id="meHolidayLine">
                Holidays: None
              </span>
              {" "}
              <button type="button" className="me-link-btn" id="meHolidayEdit">
                ✏️ Edit
              </button>
            </div>
            <div className="me-pills" id="meHolidayPills" />
            <div className="me-off-row me-leave-row">
              <span id="meLeaveLine">
                Leave: None
              </span>
              {" "}
              <button type="button" className="me-link-btn" id="meLeaveEdit">
                ✏️ Edit
              </button>
            </div>
            <div className="me-pills" id="meLeavePills" />
          </div>
        </div>
        <div className="col" id="mePayCol">
          <div className="card" id="mePayCard">
            <div className="card-title">
              <span>
                💰 Salary Deduction
              </span>
              <button type="button" className="me-link-btn" id="mePayEdit">
                ➕ Add salary
              </button>
            </div>
            <div className="me-tiles">
              <div className="me-tile">
                <span className="me-tile-label">
                  Days in month
                </span>
                <b className="me-tile-value" id="mePayWork">
                  —
                </b>
                <span className="me-tile-sub" id="mePayWorkSub">

                </span>
              </div>
              <div className="me-tile">
                <span className="me-tile-label">
                  Unpaid leave
                </span>
                <b className="me-tile-value" id="mePayUnpaid">
                  —
                </b>
                <span className="me-tile-sub" id="mePayUnpaidSub">

                </span>
              </div>
              <div className="me-tile">
                <span className="me-tile-label">
                  Paid leave
                </span>
                <b className="me-tile-value" id="mePayPaid">
                  —
                </b>
                <span className="me-tile-sub" id="mePayPaidSub">

                </span>
              </div>
              <div className="me-tile">
                <span className="me-tile-label">
                  Deduction %
                </span>
                <b className="me-tile-value" id="mePayPct">
                  —
                </b>
                <span className="me-tile-sub" id="mePayPctSub">

                </span>
              </div>
              <div className="me-tile">
                <span className="me-tile-label">
                  Deduction
                </span>
                <b className="me-tile-value" id="mePayCut">
                  —
                </b>
                <span className="me-tile-sub" id="mePayCutSub">

                </span>
              </div>
              <div className="me-tile">
                <span className="me-tile-label">
                  Take-home
                </span>
                <b className="me-tile-value" id="mePayNet">
                  —
                </b>
                <span className="me-tile-sub" id="mePayNetSub">

                </span>
              </div>
            </div>
            <div className="me-insight" id="mePayFormula" />
          </div>
        </div>
        <div className="col" id="mePastCol" hidden>
          <div className="card">
            <div className="card-title">
              <span>
                🕰️ Past Months
              </span>
            </div>
            <div id="mePastMonths" />
            <div className="me-insight" id="mePastInsight" />
          </div>
        </div>
        <div className="app-footer footer-desktop">
          © 2026 Basil Melepat · Designed for You
        </div>
      </div>
      <div className="wrap wrap-settings" id="viewSettings" aria-label="Settings" hidden>
        <div className="col set-col-profile">
          <section className="card set-sec">
            <div className="card-title">
              <span>
                👤 Profile
              </span>
            </div>
            <div className="acct">
              <span className="acct-ava">
                <span className="acct-avatar" aria-hidden="true">
                  <img id="acctPic" alt="" referrerPolicy="no-referrer" hidden />
                  <b id="acctInitial">
                    ?
                  </b>
                </span>
                <i className="acct-dot" aria-hidden="true" />
              </span>
              <div className="acct-info">
                <strong id="acctName">
                  Your account
                </strong>
                {" "}
                <span id="acctEmail" />
                {" "}
                <span className="acct-via" id="acctVia" hidden>
                  <svg viewBox="0 0 24 24" width={12} height={12} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m5 12 5 5 9-10" />
                  </svg>
                  Signed in with Google
                </span>
              </div>
              <button className="acct-out" id="signOutBtn" type="button">
                <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <path d="m16 17 5-5-5-5" />
                  <path d="M21 12H9" />
                </svg>
                Sign out
              </button>
            </div>
            <div className="settings-block" id="themeBlock">
              <label>
                {"🎨 Theme "}
                <small>
                  saved on this device
                </small>
              </label>
              <div className="mode-seg" role="group" aria-label="Light or dark">
                <button type="button" data-mode="light" aria-pressed="true">
                  <span aria-hidden="true">
                    ☀️
                  </span>
                  {" Light"}
                </button>
                {" "}
                <button type="button" data-mode="dark" aria-pressed="false">
                  <span aria-hidden="true">
                    🌙
                  </span>
                  {" Dark"}
                </button>
              </div>
              <div className="theme-grid" id="themeGrid" role="group" aria-label="Colour theme">
                <button type="button" className="theme-swatch sw-ocean" data-theme="ocean" aria-pressed="false">
                  <span className="theme-dot" aria-hidden="true" />
                  <b>
                    Ocean
                  </b>
                </button>
                {" "}
                <button type="button" className="theme-swatch sw-forest" data-theme="forest" aria-pressed="false">
                  <span className="theme-dot" aria-hidden="true" />
                  <b>
                    Forest
                  </b>
                </button>
                {" "}
                <button type="button" className="theme-swatch sw-sunset" data-theme="sunset" aria-pressed="false">
                  <span className="theme-dot" aria-hidden="true" />
                  <b>
                    Sunset
                  </b>
                </button>
                {" "}
                <button type="button" className="theme-swatch sw-grape" data-theme="grape" aria-pressed="false">
                  <span className="theme-dot" aria-hidden="true" />
                  <b>
                    Grape
                  </b>
                </button>
                {" "}
                <button type="button" className="theme-swatch sw-rose" data-theme="rose" aria-pressed="false">
                  <span className="theme-dot" aria-hidden="true" />
                  <b>
                    Rose
                  </b>
                </button>
                {" "}
                <button type="button" className="theme-swatch sw-slate" data-theme="slate" aria-pressed="false">
                  <span className="theme-dot" aria-hidden="true" />
                  <b>
                    Slate
                  </b>
                </button>
              </div>
              <p className="me-hint">
                Pick a colour. Every colour has a light and a dark look.
              </p>
            </div>
            <div className="settings-block">
              <label htmlFor="meNameInput">
                {"Your name "}
                <small>
                  used in your greetings
                </small>
              </label>
              <div className="name-group">
                <input type="text" id="meNameInput" className="me-name-input" maxLength={40} placeholder="What should we call you?" autoComplete="off" />
                {" "}
                <button className="me-save-btn" id="meNameSave" type="button">
                  Save
                </button>
              </div>
              <p className="me-hint" id="meNameHint">
                Tip: upload your attendance sheet in Bulk Import and your name is picked up automatically.
              </p>
            </div>
            <div className="settings-block" id="installBlock" hidden>
              <label>
                {"📲 Install app "}
                <small>
                  works like a normal app
                </small>
              </label>
              <div className="settings-row">
                <button className="me-link-btn" id="installBtn" type="button" hidden>
                  📲 Install Clock me Out
                </button>
              </div>
              <p className="me-hint" id="installHint" />
            </div>
          </section>
        </div>
        <div className="col set-col-prefs">
          <section className="card set-sec">
            <div className="card-title">
              <span>
                🎛️ Preferences
              </span>
            </div>
            <div className="settings-block">
              <div className="tile-head">
                <label>
                  🔊 Sound
                </label>
                <button className="fx-switch" id="soundSwitch" type="button" role="switch" aria-checked="true" aria-label="Sound effects">
                  <i />
                </button>
              </div>
              <div className="fold" id="soundFold">
                <div className="fold-inner">
                  <div className="sound-picker" id="soundPicker" role="radiogroup" aria-label="Notification sound">
                    <button className="sound-opt" type="button" role="radio" data-style="chime" aria-checked="true">
                      <span>
                        🔔
                      </span>
                      Chime
                    </button>
                    {" "}
                    <button className="sound-opt" type="button" role="radio" data-style="marimba" aria-checked="false">
                      <span>
                        🪘
                      </span>
                      Marimba
                    </button>
                    {" "}
                    <button className="sound-opt" type="button" role="radio" data-style="bell" aria-checked="false">
                      <span>
                        🚨
                      </span>
                      Loud bell
                    </button>
                  </div>
                  <p className="me-hint">
                    Plays when you reach your target, cover your backlog, or hit a planned departure time. Tap a style to hear it. The loud bell is loud and rings for a few seconds. Works while this page stays open.
                  </p>
                </div>
              </div>
            </div>
            <div className="settings-block">
              <div className="tile-head">
                <label>
                  🔔 Notifications
                </label>
                <button className="fx-switch" id="notifySwitch" type="button" role="switch" aria-checked="false" aria-label="Browser notifications">
                  <i />
                </button>
              </div>
              <div className="fold" id="notifyFold">
                <div className="fold-inner">
                  <p className="me-hint" id="notifyHint">
                    Shows a notification at the same three moments, even when this tab is in the background. The page has to stay open.
                  </p>
                  <button className="me-link-btn" id="notifyTestBtn" type="button">
                    🔔 Send a test notification
                  </button>
                </div>
              </div>
            </div>
            <div className="settings-block" id="fxSettings">
              <div className="tile-head">
                <label>
                  🖱️ Pointer effects
                </label>
                <button className="fx-switch" id="fxSw_on" data-fx="on" type="button" role="switch" aria-checked="true" aria-label="All pointer effects">
                  <i />
                </button>
              </div>
              <div className="fold" id="fxSubs">
                <div className="fold-inner">
                  <div className="fx-cards">
                    <button className="fx-card" id="fxSw_cursor" data-fx="cursor" type="button" role="switch" aria-checked="true" aria-label="Custom cursor" title="A dot with a trailing ring that grows over buttons.">
                      <span aria-hidden="true">
                        🎯
                      </span>
                      Custom cursor
                    </button>
                    {" "}
                    <button className="fx-card" id="fxSw_trail" data-fx="trail" type="button" role="switch" aria-checked="true" aria-label="Cursor trail" title="A fading string of dots follows the pointer.">
                      <span aria-hidden="true">
                        ✨
                      </span>
                      Cursor trail
                    </button>
                    {" "}
                    <button className="fx-card" id="fxSw_glow" data-fx="glow" type="button" role="switch" aria-checked="true" aria-label="Spotlight glow" title="A soft light follows the pointer across cards.">
                      <span aria-hidden="true">
                        🔦
                      </span>
                      Spotlight glow
                    </button>
                    {" "}
                    <button className="fx-card" id="fxSw_ripple" data-fx="ripple" type="button" role="switch" aria-checked="true" aria-label="Click ripple" title="A ripple spreads out from every click.">
                      <span aria-hidden="true">
                        💧
                      </span>
                      Click ripple
                    </button>
                    {" "}
                    <button className="fx-card" id="fxSw_magnet" data-fx="magnet" type="button" role="switch" aria-checked="false" aria-label="Magnetic buttons" title="Buttons drift toward the pointer as it gets close.">
                      <span aria-hidden="true">
                        🧲
                      </span>
                      Magnetic buttons
                    </button>
                    {" "}
                    <button className="fx-card" id="fxSw_tilt" data-fx="tilt" type="button" role="switch" aria-checked="false" aria-label="3D card tilt" title="Cards tilt toward the pointer with a moving shine.">
                      <span aria-hidden="true">
                        🃏
                      </span>
                      3D card tilt
                    </button>
                  </div>
                  <p className="me-hint">
                    Mouse and trackpad only. Tap a card to switch that effect on or off. Hover a card for what it does.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>
        <div className="col set-col-data">
          <section className="card set-sec">
            <div className="card-title">
              <span>
                🗄️ Your data
              </span>
            </div>
            <div className="settings-block" id="cloudSync">
              <label>
                {"☁️ Cloud "}
                <small>
                  saved to your account
                </small>
              </label>
              <div className="settings-row wrap-row">
                <button className="me-link-btn" id="cloudSyncBtn" type="button">
                  🔄 Sync now
                </button>
                {" "}
                <button className="me-link-btn" id="cloudUpBtn" type="button">
                  ⬆️ Upload
                </button>
                {" "}
                <button className="me-link-btn" id="cloudDownBtn" type="button">
                  ⬇️ Restore
                </button>
              </div>
              <p className="me-hint" id="cloudHint" />
            </div>
            <div className="settings-block settings-backup">
              <label>
                {"💾 Offline "}
                <small>
                  a file on this device
                </small>
              </label>
              <div className="settings-row">
                <button className="me-link-btn" id="backupDownloadBtn" type="button">
                  ⬇️ Download backup
                </button>
                {" "}
                <button className="me-link-btn" id="backupRestoreBtn" type="button">
                  ⬆️ Restore backup
                </button>
                {" "}
                <input type="file" id="backupFileInput" accept=".json,application/json" style={{"display": "none"}} />
              </div>
              <p className="me-hint" id="backupHint">
                Saves your logs, shift, holidays, leave and name to a file. Restoring replaces everything currently saved.
              </p>
            </div>
            <div className="settings-block" id="recoverBlock">
              <label>
                {"🛟 Recover "}
                <small>
                  if something went missing
                </small>
              </label>
              <div id="stashRow" hidden>
                <p className="me-hint" id="stashText" />
                <div className="settings-row">
                  <button className="me-link-btn" id="stashAddBtn" type="button">
                    ➕ Add them back
                  </button>
                  {" "}
                  <button className="me-link-btn" id="stashDismissBtn" type="button">
                    Dismiss
                  </button>
                </div>
              </div>
              <div className="settings-row">
                <button className="me-link-btn" id="historyBtn" type="button">
                  🕘 Version history
                </button>
              </div>
              <ul className="hist-list" id="historyList" hidden />
              <p className="me-hint">
                The cloud keeps your recent saved versions, so a mistake can be undone.
              </p>
            </div>
            <div className="settings-block settings-reset">
              <label>
                🧹 Reset
              </label>
              <div className="settings-row">
                <button className="me-danger-btn" id="meResetBtn" type="button">
                  🚽 Flush Everything
                </button>
              </div>
              <p className="me-hint">
                Because cloud sync follows this device, flushing also clears the copy saved to your account.
              </p>
            </div>
          </section>
        </div>
      </div>
      <div className="cmo-toast" id="cmoToast" role="status" aria-live="polite" />
      <div className="app-footer footer-stacked">
        © 2026 Basil Melepat · Designed for You
      </div>
      <div className="modal-overlay" id="resetOverlay" style={{"display": "none"}}>
        <div className="modal-box">
          <div className="modal-header">
            <span>
              🚽 Flush everything?
            </span>
            {" "}
            <button className="modal-close" id="resetCloseBtn" type="button" aria-label="Close">
              ❌
            </button>
          </div>
          <div className="reset-body">
            <p>
              This permanently deletes everything Clock me Out has saved in this browser:
            </p>
            <ul>
              <li>
                Your Daily Log, every month
              </li>
              <li>
                Clock-in time, target hours, breaks, and your running-late and departure plans
              </li>
              <li>
                Holidays and leave
              </li>
              <li>
                Your name
              </li>
            </ul>
            <p>
              {"Your light/dark and pointer-effects choices are kept. This can't be undone, so use "}
              <b>
                Copy Log
              </b>
              {" in the Daily Log first if you want a backup."}
            </p>
          </div>
          <div className="holiday-actions">
            <button className="log-io-btn" id="resetCancelBtn" type="button">
              Cancel
            </button>
            {" "}
            <button className="modal-import-btn reset-confirm-btn" id="resetConfirmBtn" type="button">
              🚽 Flush it
            </button>
          </div>
        </div>
      </div>
      <div className="modal-overlay" id="clearLogOverlay" style={{"display": "none"}} role="dialog" aria-modal="true" aria-labelledby="clearLogTitle">
        <div className="modal-box">
          <div className="modal-header">
            <span id="clearLogTitle">
              ⚠️ Clear the log?
            </span>
            {" "}
            <button className="modal-close" id="clearLogCloseBtn" type="button" aria-label="Close">
              ❌
            </button>
          </div>
          <div className="reset-body">
            <p id="clearLogLead" />
            <ul>
              <li>
                Their hours, targets and dates
              </li>
              <li>
                They disappear from the Table View, the calendar and your Overview totals
              </li>
            </ul>
            <p>
              {"Holidays, leave and your name are not touched. This can't be undone, so use "}
              <b>
                Copy Log
              </b>
              {" first, or download a backup in Settings, if you want to keep a copy."}
            </p>
          </div>
          <div className="holiday-actions">
            <button className="log-io-btn" id="clearLogCancelBtn" type="button">
              Cancel
            </button>
            {" "}
            <button className="modal-import-btn reset-confirm-btn" id="clearLogConfirmBtn" type="button">
              🗑️ Clear log
            </button>
          </div>
        </div>
      </div>
      <div className="modal-overlay" id="holidayOverlay" style={{"display": "none"}}>
        <div className="modal-box">
          <div className="modal-header">
            <span id="holidayModalTitle">
              {"🗓️ Holidays & leave"}
            </span>
            {" "}
            <button className="modal-close" id="holidayCloseBtn" type="button" aria-label="Close">
              ❌
            </button>
          </div>
          <div className="holiday-list" id="holidayList" />
          <div className="holiday-add-row">
            <input type="date" id="holidayDateInput" aria-label="Date" />
            <select id="holidayTypeSelect" aria-label="Type">
              <option value="holiday">
                Holiday
              </option>
              <option value="paid">
                Paid leave
              </option>
              <option value="unpaidHalf">
                Half day (unpaid)
              </option>
              <option value="paidHalf">
                Half day (paid)
              </option>
            </select>
            <button className="me-save-btn" id="holidayAddBtn" type="button">
              Add
            </button>
          </div>
          <div className="log-paste-feedback" id="holidayFeedback" />
          <div className="modal-hint">
            Holidays and full-day paid leave aren't counted as working days left in the Month Goal. Past working days with nothing logged count as unpaid leave in the Salary Deduction, so only mark days that are paid. Holidays are also picked up from your attendance sheet when you import it.
          </div>
          <div className="holiday-actions">
            <button className="log-io-btn" id="holidayClearBtn" type="button">
              🗑️ Clear month
            </button>
            {" "}
            <button className="modal-import-btn" id="holidayDoneBtn" type="button">
              Done
            </button>
          </div>
        </div>
      </div>
      <div className="modal-overlay" id="salaryOverlay" style={{"display": "none"}}>
        <div className="modal-box">
          <div className="modal-header">
            <span>
              💰 Monthly salary
            </span>
            {" "}
            <button className="modal-close" id="salaryCloseBtn" type="button" aria-label="Close">
              ❌
            </button>
          </div>
          <div className="me-pay-salary">
            <label htmlFor="salaryInput">
              Salary
            </label>
            {" "}
            <input type="number" id="salaryInput" inputMode="decimal" min="0" max="999999999" step="any" placeholder="e.g. 30000" autoComplete="off" />
          </div>
          <div className="log-paste-feedback" id="salaryFeedback" />
          <div className="modal-hint">
            One amount for every month. It is only used to work out the deduction and is saved with your synced data.
          </div>
          <div className="holiday-actions">
            <button className="log-io-btn" id="salaryRemoveBtn" type="button">
              🗑️ Remove
            </button>
            {" "}
            <button className="modal-import-btn" id="salarySaveBtn" type="button">
              Save
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
