// Clock me Out application core (shift details, live clock, running late, daily log, calendar, bulk import, overview,
// settings, navigation, pointer effects, mascot). Moved unchanged from the old app.html; the sections share one scope.
export function startApp() {
  // Clock me Out: application script
  //
  // Layout (top to bottom): each section has its state / DOM references first, then its
  // functions, then its event wiring. STARTUP runs last, then the mascot.
  //
  //   1. CORE HELPERS
  //   2. SHIFT DETAILS
  //   3. LIVE CLOCK & LAYOUT
  //   4. RUNNING LATE & DEPARTURE PLANNER
  //   5. DAILY LOG
  //   6. CALENDAR VIEW
  //   7. BULK IMPORT & COPY LOG
  //   8. OVERVIEW TAB
  //   9. SETTINGS
  //   10. NAVIGATION & THEME
  //   11. POINTER EFFECTS
  //   12. STARTUP
  //   13. MASCOT

  // ========================================================================
  // 1. CORE HELPERS
  // Time / number formatting, date parsing, input helpers, small DOM utilities.
  // ========================================================================

  let resettingData = false; // true while 'Reset all data' runs, so nothing re-saves what was just wiped

  function toMinutes(hhmm) {
    if (!hhmm) return null;
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  }

  function minutesToTimeStr(mins) {
    mins = ((mins % 1440) + 1440) % 1440;
    let h = Math.floor(mins / 60);
    const m = Math.round(mins % 60);
    const ampm = h >= 12 ? 'PM' : 'AM';
    let h12 = h % 12;
    if (h12 === 0) h12 = 12;
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
  }

  // 24-hour "HH:MM" string suitable for an <input type="time"> value.
  function minutesToInputTime(mins) {
    mins = ((mins % 1440) + 1440) % 1440;
    const h = Math.floor(mins / 60);
    const m = Math.round(mins % 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function formatDuration(mins) {
    const h = Math.floor(mins / 60);
    const m = Math.round(mins % 60);
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
  }

  function pad(n) { return String(n).padStart(2, '0'); }

  function renderFlipTime(el, text, opts) {
    if (el._flipText === text) return; // nothing changed since last render
    el._flipText = text;
    opts = opts || {};
    const charClass = opts.charClass || 'flip-char';
    const animClass = opts.animClass || 'flip-anim';
    // A plain space as the sole content of a display:inline-block span
    // collapses to zero width (same reason `<div> </div>` renders empty),
    // which is why e.g. "Not taken" was rendering as "Nottaken". A
    // non-breaking space isn't subject to that collapsing.
    const chars = text.split('').map(c => (c === ' ' ? '\u00A0' : c));

    if (!el._flipSpans || el._flipSpans.length !== chars.length) {
      el.innerHTML = '';
      el._flipSpans = chars.map((c, i) => {
        const span = document.createElement('span');
        span.className = charClass;
        if (opts.secsFrom !== undefined && i >= opts.secsFrom) span.classList.add('secs');
        span.textContent = c;
        el.appendChild(span);
        return span;
      });
      return;
    }

    // Restart the flip animation on every changed character with a single
    // forced reflow for the whole batch, instead of one per character.
    const changed = [];
    chars.forEach((c, i) => {
      const span = el._flipSpans[i];
      if (span.textContent !== c) {
        span.textContent = c;
        span.classList.remove(animClass);
        changed.push(span);
      }
    });
    if (changed.length) {
      void el.offsetWidth;
      changed.forEach(span => span.classList.add(animClass));
    }
  }

  function secondsToHMS(totalSeconds) {
    totalSeconds = Math.max(0, Math.round(totalSeconds));
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return { h, m, s, str: `${pad(h)}:${pad(m)}:${pad(s)}` };
  }

  // Only touch the DOM when a value actually changed.
  function setAttrIfChanged(node, name, value) {
    if (node._c === undefined) node._c = {};
    if (node._c[name] === value) return;
    node._c[name] = value;
    node.setAttribute(name, value);
  }

  function setTextIfChanged(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function formatMinSec(totalMinutes) {
    const totalSeconds = Math.round(totalMinutes * 60);
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    if (m === 0) return `${s}s`;
    if (s === 0) return `${m}m`;
    return `${m}m ${s}s`;
  }

  // Saved shift state should reset at midnight (a new calendar day), not on a
  // rolling 24h timer from when it was saved — otherwise state saved at, say,
  // 6 PM would still be "valid" at 5 PM the next day.
  function localDateKey(date) {
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  }

  // Wait for typing to settle before saving instead of writing on every keystroke.
  function debounce(fn, delay) {
    let timer = null;
    return function debounced(...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  function clampField(el, max) {
    el.value = el.value.replace(/[^0-9]/g, '');
    let v = parseInt(el.value, 10);
    if (isNaN(v)) return;
    if (v > max) v = max;
    el.value = String(v);
  }

  function enableArrowKeyStep(el, min, max, step) {
    step = step || 1;
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      let v = parseFloat(el.value);
      if (isNaN(v)) v = 0;
      v += (e.key === 'ArrowUp') ? step : -step;
      if (v < min) v = min;
      if (v > max) v = max;
      v = Math.round(v * 100) / 100; // avoid float artifacts like 8.300000000000001
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  function flashInvalid(el) {
    el.style.borderColor = '#E0453C';
    setTimeout(() => { el.style.borderColor = ''; }, 700);
  }

  function flashSuccess(el) {
    el.style.borderColor = 'var(--good)';
    setTimeout(() => { el.style.borderColor = ''; }, 700);
  }

  function formatDiffMinSec(diffSeconds) {
    const sign = diffSeconds < 0 ? '-' : '';
    const abs = Math.abs(diffSeconds);
    const totalMinutes = Math.floor(abs / 60);
    const secs = Math.round(abs % 60);
    return `${sign}${totalMinutes}:${pad(secs)}`;
  }

  // Backlog / early-departure maths only looks at the ongoing calendar month:
  // earlier months are ignored. (Days saved before the date became mandatory
  // have no date, so they are counted as part of the current month.)
  function monthPrefix(year, monthIndex) { return `${year}-${pad(monthIndex + 1)}-`; }

  // Compact duration for the chip: "2h 5m" from an hour up, "10m 50s" below it.
  function formatChipDuration(totalMinutes) {
    const t = Math.round(totalMinutes * 60);
    const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
    if (h) return `${h}h ${m}m`;
    if (m) return `${m}m ${s}s`;
    return `${s}s`;
  }

  function fmtHM(sec) {
    const t = Math.round(Math.abs(sec) / 60);
    const h = Math.floor(t / 60), m = t % 60;
    return h ? `${h}h ${m}m` : `${m}m`;
  }

  function dateParts(dateStr) { const [y, m, d] = dateStr.split('-').map(Number); return { y, m, d }; }

  function fmtDay(dateStr, withWeekday) {
    const { y, m, d } = dateParts(dateStr);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, withWeekday ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' });
  }

  function parseDateSegment(seg) {
    let m = seg.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
    if (m) {
      const dd = m[1].padStart(2, '0');
      const mo = m[2].padStart(2, '0');
      return `${m[3]}-${mo}-${dd}`;
    }
    m = seg.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) {
      return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    }
    return null;
  }

  function formatCellHours(entry) {
    const parts = [];
    if (entry.hh > 0) parts.push(`${entry.hh}h`);
    parts.push(`${entry.mm}m`);
    return parts.join('');
  }

  function filterDigitsOnly(el) {
    el.value = el.value.replace(/[^0-9]/g, '').slice(0, 10);
  }

  // ========================================================================
  // 2. SHIFT DETAILS
  // Clock-in, breaks, target hours, the Clock-Out Time calculation, saved shift, welcome card.
  // ========================================================================

  const breaksContainer = document.getElementById('breaksContainer');
  const addBreakBtn = document.getElementById('addBreakBtn');
  let breakCount = 0;
  const breakEmojis = ['🍽️', '☕', '🚻'];
  let state = {
    clockInDate: null,
    clockOutDate: null,
    totalBreakMin: 0,
    targetWorkMin: 0,
    earlyDepartureDate: null
  };
  const el = {
    clockIn: document.getElementById('clockIn'),
    targetHours: document.getElementById('targetHours'),
    lateMinutes: document.getElementById('lateMinutes'),
    resultDetail: document.getElementById('resultDetail'),
    clockOutTime: document.getElementById('clockOutTime'),
    workHoursOut: document.getElementById('workHoursOut'),
    breakHoursOut: document.getElementById('breakHoursOut'),
    clockOutDateNote: document.getElementById('clockOutDateNote'),
    elapsedOut: document.getElementById('elapsedOut'),
    totalHoursOut: document.getElementById('totalHoursOut'),
    resultCard: document.getElementById('resultCard'),
    earlyResult: document.getElementById('earlyResult'),
    earlyTime: document.getElementById('earlyTime'),
    earlyCountdownWrap: document.getElementById('earlyCountdownWrap'),
    earlyCountdownTime: document.getElementById('earlyCountdownTime'),
    earlyCountdownSub: document.getElementById('earlyCountdownSub')
  };
  const saveShiftState = debounce(saveShiftStateNow, 400);
  // Shift Details: "Add" button until opened (like the Departure Planner); the Clock-Out Time card shows once a clock-in exists.
  let shiftOpen = false;
  // Target hours can't exceed a full day, and are shown as H:MM (8:15, 8:30, 8:45).
  const MAX_TARGET_HOURS = 24;
  const targetHoursInput = document.getElementById('targetHours');
  const dateBanner = document.getElementById('dateBanner');

  function updateClearBreaksVisibility() {
    const clearBreaksBtn = document.getElementById('clearBreaksBtn');
    const hasBreaks = breaksContainer.querySelectorAll('.break-row').length > 0;
    clearBreaksBtn.style.display = hasBreaks ? 'inline-block' : 'none';
  }

  function addBreak(start, end) {
    breakCount++;
    const id = breakCount;
    const emoji = breakEmojis[(id - 1) % breakEmojis.length];
    const div = document.createElement('div');
    div.className = 'break-row';
    div.dataset.id = id;

    // Default a new break to "now - 15 minutes" through "now" (i.e. a break
    // that just finished) instead of a fixed 1:00 PM placeholder. Explicit start/end (e.g. restoring saved breaks) still win.
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const defaultStart = minutesToInputTime(nowMin - 15);
    const defaultEnd = minutesToInputTime(nowMin);

    div.innerHTML = `
      <span class="break-emoji">${emoji}</span>
      <input type="time" class="break-start" value="${start || defaultStart}">
      <span class="break-to">to</span>
      <input type="time" class="break-end" value="${end || defaultEnd}">
      <span class="break-duration" data-duration="${id}">--</span>
      <button class="break-remove" data-remove="${id}" aria-label="Remove this break">✕</button>
    `;
    breaksContainer.appendChild(div);
    div.classList.add('reveal');
    div.querySelector('[data-remove]').addEventListener('click', () => {
      const position = [...breaksContainer.children].indexOf(div);
      const was = { start: div.querySelector('.break-start').value, end: div.querySelector('.break-end').value };
      div.remove();
      renumber();
      updateClearBreaksVisibility();
      calculate();
      saveShiftState();
      toast('Break removed', () => {
        addBreak(was.start, was.end);
        const rows = [...breaksContainer.children], added = rows[rows.length - 1], before = rows[position];
        if (before && before !== added) breaksContainer.insertBefore(added, before); // back in its old place
        renumber();
        updateClearBreaksVisibility();
        calculate();
        saveShiftState();
        toast('↩️ Break restored');
      });
    });
    div.querySelectorAll('input').forEach(inp => inp.addEventListener('input', () => {
      updateBreakDuration(div);
      calculate();
      saveShiftState();
    }));
    updateClearBreaksVisibility();
    updateBreakDuration(div);
  }

  function updateBreakDuration(item) {
    const durationEl = item.querySelector('.break-duration');
    const s = item.querySelector('.break-start').value;
    const e = item.querySelector('.break-end').value;
    if (!s || !e) {
      durationEl.textContent = '--';
      return;
    }
    const sMin = toMinutes(s);
    let eMin = toMinutes(e);
    if (eMin < sMin) eMin += 1440;
    durationEl.textContent = formatDuration(eMin - sMin);
  }

  // Flags break-items whose time ranges are identical or overlap, so the
  // person notices and fixes them, and returns the actual (non-double-
  // counted) total break minutes by merging overlapping ranges.
  function getBreakRanges() {
    const ranges = [];
    breaksContainer.querySelectorAll('.break-row').forEach(item => {
      const s = item.querySelector('.break-start').value;
      const e = item.querySelector('.break-end').value;
      if (s && e) {
        const sMin = toMinutes(s);
        let eMin = toMinutes(e);
        if (eMin < sMin) eMin += 1440;
        ranges.push({ item, sMin, eMin });
      }
    });
    return ranges;
  }

  function updateBreakOverlaps(ranges) {
    ranges.forEach(r => {
      r.item.classList.remove('overlap');
      const msg = r.item.querySelector('.break-overlap-msg');
      if (msg) msg.remove();
    });

    const overlapping = new Set();
    for (let i = 0; i < ranges.length; i++) {
      for (let j = i + 1; j < ranges.length; j++) {
        const a = ranges[i], b = ranges[j];
        if (a.sMin < b.eMin && a.eMin > b.sMin) {
          overlapping.add(a);
          overlapping.add(b);
        }
      }
    }

    overlapping.forEach(r => {
      r.item.classList.add('overlap');
      const msg = document.createElement('div');
      msg.className = 'break-overlap-msg';
      msg.textContent = '⚠️ Overlaps with another break — adjust the times above';
      r.item.appendChild(msg);
    });

    if (ranges.length === 0) return 0;
    const sorted = ranges.map(r => [r.sMin, r.eMin]).sort((a, b) => a[0] - b[0]);
    let total = 0;
    let [curS, curE] = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      const [s, e] = sorted[i];
      if (s <= curE) {
        curE = Math.max(curE, e);
      } else {
        total += curE - curS;
        [curS, curE] = [s, e];
      }
    }
    total += curE - curS;
    return total;
  }

  function renumber() {
    const items = breaksContainer.querySelectorAll('.break-row');
    items.forEach((item, idx) => {
      item.querySelector('.break-emoji').textContent = breakEmojis[idx % breakEmojis.length];
    });
  }

  // The calendar day the current shift started on. Normally today, but an overnight shift that is still running
  // after midnight keeps its original day so the clock-out time and countdown stay correct.
  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  let shiftAnchor = startOfDay(new Date());

  // Shift lifecycle: logging hours for the shift's day in the Daily Log ends the running shift
  // (live counters freeze, the welcome message sends you home, a "Start a new shift" button appears).
  let shiftEnded = false, shiftEndedAt = 0, endedPick = 0, pendingEnded = null;
  const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const shiftDayISO = () => isoOf(shiftAnchor);
  // Marked holidays: remind that it's a day off and discourage starting a shift when there's no backlog to cover
  const isTodayHoliday = () => holidays.has(isoOf(new Date()));
  const isTomorrowOff = () => { const t = new Date(); t.setDate(t.getDate() + 1); return holidays.has(isoOf(t)) || isWeeklyOffDay(t.getDay()); };
  const hasBacklogNow = () => Math.max(0, -getLogDiffSeconds() / 60) > 0.5 || (parseFloat(el.lateMinutes.value) || 0) >= 1;
  const logForShiftDay = () => logEntries.find(e => e.date === shiftDayISO());
  // Stop shift is offered only while a shift is actually running
  function updateStopBtn() {
    document.getElementById('stopShiftBtn').style.display = (shiftOpen && document.getElementById('clockIn').value && !shiftEnded) ? '' : 'none';
  }
  function setShiftEnded(on, at) {
    shiftEnded = !!on;
    shiftEndedAt = on ? (at || Date.now()) : 0;
    if (on) endedPick = Math.floor(Math.random() * 3);
    document.getElementById('newShiftBtn').style.display = on ? '' : 'none';
    updateStopBtn();
  }
  function endShiftFromLog() {
    if (shiftEnded || !document.getElementById('clockIn').value) return;
    setShiftEnded(true);
    calculate();
    saveShiftStateNow();
  }

  function calculate() {
    updateStopBtn();
    const clockIn = el.clockIn.value;
    const targetHours = getTargetHours();
    const lateMinutes = parseFloat(el.lateMinutes.value) || 0;
    // Only the minutes typed in the Running Late card count. The Daily Log backlog gets in there
    // when you tap the "Log: behind" chip or the sync button (just like planning an early departure).
    const backlogMin = Math.max(0, lateMinutes);
    const errorEl = el.resultDetail;
    const timeEl = el.clockOutTime;
    const workOut = el.workHoursOut;
    const breakOut = el.breakHoursOut;

    if (!clockIn) {
      shiftAnchor = startOfDay(new Date()); // no shift yet: the next one starts today
      showResultCard(false);
      renderWelcomeLine(new Date());
      rescheduleSounds();
      renderFlipTime(timeEl, '--:--', { charClass: 'roll-char', animClass: 'roll-anim' });
      errorEl.textContent = '👇 Please enter your clock-in time';
      renderFlipTime(workOut, '--');
      renderFlipTime(breakOut, '--');
      el.clockOutDateNote.style.display = 'none';
      state.clockInDate = null;
      state.clockOutDate = null;
      const earlyRanges = getBreakRanges();
      updateBreakOverlaps(earlyRanges);
      updateCountdown();
      calculateEarlyPlan();
      updateClock();
      updateLateMotivation(backlogMin, targetHours, null, 0);
      return;
    }

    if (!shiftOpen) setShiftOpen(true); // a clock-in always keeps the form open
    showResultCard(true);
    const clockInMin = toMinutes(clockIn);
    const totalBreakMin = updateBreakOverlaps(getBreakRanges());

    const baseTargetMin = targetHours * 60;
    const targetWorkMin = baseTargetMin + backlogMin;
    const clockOutMin = clockInMin + targetWorkMin + totalBreakMin;

    // Build real Date objects anchored to today for the live countdown
    const now = new Date();
    const clockInDate = new Date(shiftAnchor.getFullYear(), shiftAnchor.getMonth(), shiftAnchor.getDate(), 0, 0, 0);
    clockInDate.setMinutes(clockInMin);
    const clockOutDate = new Date(clockInDate.getTime());
    clockOutDate.setMinutes(clockOutDate.getMinutes() + targetWorkMin + totalBreakMin);

    renderFlipTime(timeEl, minutesToTimeStr(clockOutMin), { charClass: 'roll-char', animClass: 'roll-anim' });
    const endedD = new Date(shiftEndedAt);
    errorEl.textContent = shiftEnded ? `✅ Shift ended at ${minutesToTimeStr(endedD.getHours() * 60 + endedD.getMinutes())}` : `🕘 Clocked in at ${minutesToTimeStr(clockInMin)}`;
    renderFlipTime(workOut, formatDuration(targetWorkMin));
    renderFlipTime(breakOut, totalBreakMin > 0 ? formatDuration(totalBreakMin) : 'Not taken');

    const dateNoteEl = el.clockOutDateNote;
    const daysAhead = Math.floor(clockOutMin / 1440);
    if (daysAhead >= 1) {
      if (clockOutDate.getFullYear() > 2999) {
        dateNoteEl.textContent = '😵😵😵';
      } else {
        const dateLabel = daysAhead === 1
          ? 'Tomorrow'
          : clockOutDate.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
        dateNoteEl.textContent = `📅 ${dateLabel}`;
      }
      dateNoteEl.style.display = 'inline-block';
    } else {
      dateNoteEl.style.display = 'none';
    }

    state.clockInDate = clockInDate;
    state.clockOutDate = clockOutDate;
    renderWelcomeLine(new Date()); // keep the welcome sub-line live without waiting for the next tick
    rescheduleSounds();
    state.totalBreakMin = totalBreakMin;
    state.targetWorkMin = targetWorkMin;

    updateCountdown();
    calculateEarlyPlan();
    updateClock();
    updateLateMotivation(backlogMin, targetHours, clockOutDate, daysAhead);
  }

  function saveShiftStateNow() {
    if (resettingData) return;
    try {
      const breaks = [];
      breaksContainer.querySelectorAll('.break-row').forEach(item => {
        breaks.push({
          start: item.querySelector('.break-start').value,
          end: item.querySelector('.break-end').value
        });
      });
      const snapshot = {
        clockIn: document.getElementById('clockIn').value,
        targetHours: document.getElementById('targetHours').value,
        breaks: breaks,
        savedAt: Date.now(),
        anchor: shiftAnchor.getTime(),
        endsAt: (document.getElementById('clockIn').value && state.clockOutDate && !shiftEnded) ? state.clockOutDate.getTime() : null,
        ended: shiftEnded ? shiftEndedAt : null
      };
      localStorage.setItem('cmoShiftState', JSON.stringify(snapshot));
    } catch (e) { /* storage unavailable, fail silently */ }
  }

  function setShiftOpen(open) {
    shiftOpen = open;
    const body = document.getElementById('shiftBody');
    body.style.display = open ? 'block' : 'none';
    if (open) body.classList.add('reveal');
    document.getElementById('addShiftBtn').style.display = open ? 'none' : '';
    document.getElementById('shiftCard').classList.toggle('shift-attention', !open);
    document.getElementById('closeShiftBtn').style.display = open ? 'inline-block' : 'none';
    updateStopBtn();
  }

  function showResultCard(show) {
    const card = document.getElementById('resultCard');
    const wasHidden = card.style.display === 'none';
    card.style.display = show ? '' : 'none';
    if (show && wasHidden) { card.classList.remove('reveal'); void card.offsetWidth; card.classList.add('reveal'); }
  }

  // Welcome card: a punchy greeting that follows the time of day (and the day of the week), plus the name when we have one.
  // One line is picked at random per time slot and kept until the slot changes, so it never flickers.
  // Every line carries {name} so the name sits inside the sentence. An optional third item is the wording used when no name is saved
  // (lines with ", {name}" or "{name}, " just drop it).
  const GREETINGS = {
    dawn:    [['Rise and shine, {name}', '🌅'], ['Early bird mode, {name}', '🐦'], ['{name}, fresh start ahead', '🌱', 'Fresh start ahead'], ['Up before the sun, {name}', '☀️']],
    morning: [['Let\'s get it, {name}', '🚀'], ['Look who\'s back, my {name}', '😎', 'Look who\'s back'], ['Cape on, {name}', '🦸']],
    lunch:   [['Lunch break unlocked, {name}', '🔓'], ['Feed the engine, {name}', '🍔'], ['Halftime, {name}', '🏆'], ['Fork in hand, {name}', '🍴'], ['{name}, your stomach says hi', '👋']],
    midday:  [['Power hour, {name}', '⚡'], ['{name} is in the zone', '🎯', 'In the zone'], ['Keep the momentum, {name}', '🔥'], ['Cruising along, {name}', '😎']],
    evening: [['Final stretch, {name}', '🏁'], ['Golden hour, {name}', '🌇'], ['Finish strong, {name}', '💪'], ['Almost there, {name}', '🎉']],
    night:   [['Night owl mode, {name}', '🦉'], ['Burning the midnight oil, {name}', '🌙'], ['Still going strong, {name}', '🌠'], ['Moonlight shift, {name}', '🌃']],
    friday:  [['Friday energy, {name}', '🎉'], ['{name}, almost the weekend', '🥳', 'Almost the weekend'], ['Weekend loading, {name}', '🕺']],
    // Friday has two sets: weekend wording only when the next day (Saturday) is a marked holiday
    fridayWork: [['Friday energy, {name}', '🎉'], ['Fri-yay, {name}', '🙌'], ['Friday mode on, {name}', '😎'], ['Strong Friday, {name}', '💪']],
    weekend: [['Weekend warrior, {name}', '🛡️'], ['Bonus round, {name}', '🎮'], ['Dedicated, aren\'t you, {name}', '🫡']],
    // Shift-progress lines: these take over from the time-of-day lines as the clock-out time gets close (or passes)
    near60:  [['Home stretch, {name}', '🏁'], ['Last hour, {name}, let\'s go', '⏱️', 'Last hour, let\'s go'], ['One hour to freedom, {name}', '🕊️']],
    near30:  [['Almost there, {name}', '🎉'], ['Smell that freedom, {name}', '👃'], ['Bags half packed, {name}', '🎒']],
    near10:  [['Final countdown, {name}', '⏳'], ['Wrap it up, {name}', '🎬'], ['Shutting down soon, {name}', '💻']],
    done:    [['Target smashed, {name}', '🏆'], ['Mission complete, {name}', '🎯'], ['{name} clocked out in spirit', '🫡', 'Clocked out in spirit']],
    over30:  [['Overtime hero, {name}', '🦸'], ['Bonus minutes, {name}', '🎁'], ['Go home, {name}, you legend', '🏠', 'Go home, you legend']],
    over120: [['Seriously, {name}, go home', '🫠', 'Seriously, go home'], ['Absolute workhorse, {name}', '🐴'], ['Touch grass, {name}', '🌱']],
    holiday: [['Holiday vibes, {name}', '🌴'], ['Day off, {name}', '🏖️'], ['Rest up, {name}', '😴'], ['Enjoy the break, {name}', '🎈']],
    ended:   [['Go home, {name}', '🏡', 'Go home'], ['Family time, {name}', '👨‍👩‍👧', 'Family time'], ['Day done, {name}', '✅', 'Day done'], ['Off you go, {name}', '🚪', 'Off you go']],
    payback: [['Backlog buster, {name}', '💪'], ['{name} is paying it back', '🏦', 'Paying it back'], ['Clearing the slate, {name}', '🧹']]
  };

  // Backlog from this month's Daily Log that today's target does NOT already include (the Running Late card is already
  // part of the clock-out time), minus whatever has been worked past the target so far. Only meaningful once the target is reached.
  function backlogLeftPastTarget(minsPast) {
    const owed = Math.max(0, -getLogDiffSeconds() / 60) - Math.max(0, parseFloat(el.lateMinutes.value) || 0);
    return { owed, left: owed - Math.max(0, minsPast) };
  }

  // ===== Sound effects (Web Audio, synthesized: no audio files) =====
  // Special moments get a short chime: target reached, backlog covered, planned departure time.
  const SOUND_KEY = 'cmoSound';
  let soundOn = true;
  try { soundOn = localStorage.getItem(SOUND_KEY) !== 'off'; } catch (e) { /* storage unavailable: sound stays on */ }
  let audioCtx = null;
  function audioReady() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { audioCtx = new AC(); } catch (e) { return null; }
    }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }
  // Browsers only allow audio after a tap / key press, so unlock it on the first interaction
  ['pointerdown', 'keydown', 'touchend'].forEach(ev => document.addEventListener(ev, () => { if (soundOn) audioReady(); }, { passive: true }));

  function tone(ctx, freq, at, dur, type, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    const t0 = ctx.currentTime + at;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  // Three sound styles; each has the same four sounds (target / backlog / depart / preview)
  function mallet(ctx, f, at, vol) { tone(ctx, f, at, 0.5, 'sine', vol); tone(ctx, f * 4, at, 0.12, 'sine', vol * 0.25); }
  // A loud ringing bell: a few bell-like partials whose volume is chopped ~26 times a second (the rapid hammer: "criiiii")
  function bellRing(ctx, dur, vol) {
    const t0 = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.exponentialRampToValueAtTime(vol, t0 + 0.03);
    out.gain.setValueAtTime(vol, t0 + Math.max(0.05, dur - 0.4));
    out.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const comp = ctx.createDynamicsCompressor(); // keeps the loud ring from crackling
    out.connect(comp); comp.connect(ctx.destination);
    const hammer = ctx.createGain(); hammer.gain.value = 0.5;
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.type = 'square'; lfo.frequency.value = 26; depth.gain.value = 0.5;
    lfo.connect(depth); depth.connect(hammer.gain);
    hammer.connect(out);
    const nodes = [lfo];
    [[1230, 'triangle', 0.35], [1830, 'square', 0.4], [2410, 'sine', 0.35], [3650, 'sine', 0.25]].forEach(([f, type, v]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = f; g.gain.value = v;
      o.connect(g); g.connect(hammer); nodes.push(o);
    });
    nodes.forEach(n => { n.start(t0); n.stop(t0 + dur + 0.05); });
  }
  const SOUND_PACKS = {
    chime: {
      // rising C major arpeggio that lands on a sparkling held chord
      target: ctx => { [523.25, 659.25, 783.99].forEach((f, i) => tone(ctx, f, i * 0.11, 0.35, 'triangle', 0.16)); [1046.5, 1318.5, 1568].forEach(f => tone(ctx, f, 0.36, 0.95, 'sine', 0.1)); tone(ctx, 2093, 0.4, 0.6, 'sine', 0.04); },
      // quick two-note "ta-da"
      backlog: ctx => { tone(ctx, 783.99, 0, 0.3, 'triangle', 0.15); tone(ctx, 1174.66, 0.14, 0.7, 'triangle', 0.15); tone(ctx, 1567.98, 0.14, 0.7, 'sine', 0.06); },
      // gentle double chime
      depart: ctx => { tone(ctx, 1318.5, 0, 0.45, 'sine', 0.12); tone(ctx, 1318.5, 0.22, 0.6, 'sine', 0.12); },
      preview: ctx => { tone(ctx, 880, 0, 0.25, 'sine', 0.1); tone(ctx, 1318.5, 0.1, 0.35, 'sine', 0.1); }
    },
    marimba: {
      target: ctx => { [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => mallet(ctx, f, i * 0.12, 0.2)); },
      backlog: ctx => { mallet(ctx, 783.99, 0, 0.2); mallet(ctx, 1046.5, 0.16, 0.2); },
      depart: ctx => { mallet(ctx, 880, 0, 0.2); mallet(ctx, 880, 0.26, 0.2); },
      preview: ctx => { mallet(ctx, 659.25, 0, 0.18); mallet(ctx, 880, 0.14, 0.18); }
    },
    bell: {
      target: ctx => bellRing(ctx, 3.2, 0.45),
      backlog: ctx => bellRing(ctx, 1.8, 0.45),
      depart: ctx => bellRing(ctx, 2.4, 0.45),
      preview: ctx => bellRing(ctx, 1.6, 0.45)
    }
  };
  const SOUND_STYLE_KEY = 'cmoSoundStyle';
  let soundStyle = 'chime';
  try { const v = localStorage.getItem(SOUND_STYLE_KEY); if (SOUND_PACKS[v]) soundStyle = v; } catch (e) { /* storage unavailable: default style */ }
  function playSound(name, force) {
    if (!soundOn && !force) return;
    const ctx = audioReady();
    if (!ctx || ctx.state !== 'running') return; // not unlocked yet: stay silent rather than queue
    try { SOUND_PACKS[soundStyle][name](ctx); } catch (e) { /* audio failed: ignore */ }
  }

  // ===== Browser notifications: the same three moments, shown even when this tab is in the background =====
  const NOTIFY_KEY = 'cmoNotify';
  const notifySupported = 'Notification' in window;
  let notifyOn = false;
  try { notifyOn = localStorage.getItem(NOTIFY_KEY) === 'on'; } catch (e) { /* storage unavailable: off */ }
  const notifyActive = () => notifySupported && notifyOn && Notification.permission === 'granted';
  function sendNotification(body, tag) {
    if (!notifyActive()) return false;
    try { new Notification('Clock me Out', { body, tag: tag || 'cmo', renotify: true }); return true; } catch (e) { return false; } // some mobile browsers refuse the constructor
  }
  function momentCopy(name) {
    const who = userName ? userName + ', ' : '';
    const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
    return {
      target: cap(who + "you've hit your target. Time to clock out! 🎉"),
      backlog: cap(who + "your backlog is covered. You're all caught up 💪"),
      depart: cap(who + "it's your planned departure time. You're free to go 🕊️")
    }[name];
  }

  // Each special moment is a timer set for its exact time (so it also rings while the tab is in the background).
  // The timers are rebuilt whenever the shift, breaks, target, backlog or planned departure change.
  let soundTimers = {};
  function rescheduleSounds() {
    Object.values(soundTimers).forEach(clearTimeout);
    soundTimers = {};
    if (shiftEnded || !document.getElementById('clockIn').value || !state.clockOutDate) return;
    const nowMs = Date.now();
    const sched = (key, atMs, name) => {
      const wait = atMs - nowMs;
      if (wait <= 0 || wait > 2147000000) return;
      // skip it if the device was asleep and the moment passed long ago
      soundTimers[key] = setTimeout(() => {
        const late = Date.now() - atMs;
        if (late < 15000) playSound(name);
        if (late < 120000) sendNotification(momentCopy(name), 'cmo-' + name); // background tabs can wake a timer up to a minute late
      }, wait);
    };
    const outMs = state.clockOutDate.getTime();
    sched('target', outMs, 'target');
    const owed = Math.max(0, -getLogDiffSeconds() / 60) - Math.max(0, parseFloat(el.lateMinutes.value) || 0);
    if (owed > 1) sched('cover', outMs + owed * 60000, 'backlog');
    if (state.earlyDepartureDate) sched('depart', state.earlyDepartureDate.getTime(), 'depart');
  }

  // Minutes until the clock-out time (negative once past it), or null when there is no running shift
  function minutesToClockOut(now) {
    if (!document.getElementById('clockIn').value || !state.clockOutDate) return null;
    return (state.clockOutDate.getTime() - now.getTime()) / 60000;
  }
  function targetPhase(now) {
    if (shiftEnded) return 'ended';
    const m = minutesToClockOut(now);
    if (m === null || m > 60) return null;
    if (m > 30) return 'near60';
    if (m > 10) return 'near30';
    if (m > 0) return 'near10';
    if (m > -30) return 'done';
    if (backlogLeftPastTarget(-m).left > 1) return 'payback'; // backlog still to cover: don't tell them to go home yet
    if (m > -120) return 'over30';
    return 'over120';
  }
  const fmtSpan = mins => { const t = Math.max(1, Math.round(mins)), h = Math.floor(t / 60), r = t % 60; return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${t} min`; };
  // Under an hour to go, or past the target: the sub-line becomes a live countdown instead of the static clock-in / clock-out text
  // The welcome sub-line is the app's guide: it explains where the day stands and what to do next
  // (backlog added / add backlog / early departure possible), and counts down in the last hour.
  function renderWelcomeLine(now) {
    const timeStr = d => minutesToTimeStr(d.getHours() * 60 + d.getMinutes());
    const diffMin = getLogDiffSeconds() / 60;                       // this month's Daily Log balance (+ ahead, - behind)
    const behind = Math.max(0, -diffMin), ahead = Math.max(0, diffMin);
    const late = Math.round(Math.max(0, parseFloat(el.lateMinutes.value) || 0)); // Running Late minutes already in today's target
    const pending = behind - late;                                   // behind-balance not added to today yet

    // No shift yet
    if (!document.getElementById('clockIn').value || !state.clockInDate || !state.clockOutDate) {
      if (isTodayHoliday()) {
        setWelcomeLine(behind > 0.5 || late >= 1
          ? `Today is marked as a holiday. You're ${fmtSpan(Math.max(behind, late))} behind this month, so start a shift only if you want to catch up.`
          : 'Today is marked as a holiday and you have no backlog. Enjoy your day off, there is no need to start a shift 🌴');
        return;
      }
      const base = 'Add your shift details to begin the day.';
      setWelcomeLine(behind > 0.5 ? `${base} You're ${fmtSpan(behind)} behind this month, add it as backlog to catch up.`
        : ahead > 0.5 ? `${base} You're ${fmtSpan(ahead)} ahead this month, an early departure is on the table.` : base);
      return;
    }

    // Shift ended by logging the day: send them home
    if (shiftEnded) {
      const e = logForShiftDay();
      const logged = e ? fmtSpan(entrySeconds(e) / 60) : null;
      const lines = [
        `Shift ended${logged ? `, ${logged} logged` : ''}. If you're still in the office, head home to your family now 🏡`,
        `${logged ? `${logged} logged, great work today.` : 'Great work today.'} Close the laptop and go home to your family.`,
        `Day complete${logged ? ` with ${logged} in the books` : ''}. Your family is waiting, time to head home!`
      ];
      setWelcomeLine(lines[endedPick % lines.length]);
      return;
    }

    const m = minutesToClockOut(now), co = state.clockOutDate, outStr = timeStr(co);

    // Target reached
    if (m <= 0) {
      const head = m > -1 ? 'Target reached.' : `${fmtSpan(-m)} past target.`;
      const { owed, left } = backlogLeftPastTarget(-m);
      if (owed > 1) {
        setWelcomeLine(left > 1
          ? `${head} ${fmtSpan(left)} of backlog still to cover, ${m > -1 ? 'stay a little longer?' : 'keep going!'}`
          : `${head} Backlog covered! Clock out whenever you like.`);
      } else if (late >= 1) {
        setWelcomeLine(`${head} Your ${fmtSpan(late)} backlog is cleared, clock out whenever you like.`);
      } else if (ahead > 0.5) {
        setWelcomeLine(`${head} You're ${fmtSpan(ahead)} ahead this month, no need to stay longer.`);
      } else {
        setWelcomeLine(`${head} Clock-out was ${outStr}.`);
      }
      return;
    }

    // Shift running
    const inStr = timeStr(state.clockInDate);
    const holidayNote = isTodayHoliday() ? (behind > 0.5 || late >= 1 ? 'Holiday today, but you have backlog to cover. ' : 'Holiday today and no backlog, you could head home. ') : '';
    let line = holidayNote + (m <= 60 ? `${fmtSpan(m)} to go.` : `Clocked in at ${inStr}.`);
    line += late >= 1 ? ` Clock-out at ${outStr}, with ${fmtSpan(late)} backlog added.` : ` Clock-out at ${outStr}.`;
    if (late >= 1) {
      if (pending > 0.5) line += ` ${fmtSpan(pending)} more is not added yet, use the Log chip to add it.`;
    } else if (behind > 0.5) {
      line += ` You're ${fmtSpan(behind)} behind this month, add it as backlog to catch up.`;
    } else if (ahead > 0.5) {
      if (state.earlyDepartureDate) {
        line += ` Early departure planned for ${timeStr(state.earlyDepartureDate)}.`;
      } else {
        const early = new Date(co.getTime() - ahead * 60000);
        line += early <= now ? ` You're ${fmtSpan(ahead)} ahead, you can leave any time.`
          : ` You're ${fmtSpan(ahead)} ahead, you could leave as early as ${timeStr(early)}.`;
      }
    }
    setWelcomeLine(line);
  }
  let greetingPick = { slot: '', line: null };
  function greetingFor(now) {
    const h = now.getHours(), day = now.getDay();
    const phase = targetPhase(now);
    if (phase) {
      if (greetingPick.slot !== phase) { const l = GREETINGS[phase]; greetingPick = { slot: phase, line: l[Math.floor(Math.random() * l.length)] }; }
      return greetingPick.line;
    }
    let slot = isTodayHoliday() && !document.getElementById('clockIn').value ? 'holiday' : h >= 4 && h < 8 ? 'dawn' : h >= 8 && h < 12 ? 'morning' : h >= 12 && h < 14 ? 'lunch' : h >= 14 && h < 17 ? 'midday' : h >= 17 && h < 21 ? 'evening' : 'night';
    // Lunch (12-14) wins on every day; weekend / Friday lines only override the other slots
    if (slot !== 'lunch' && slot !== 'holiday') {
      // Weekend lines only when the day is really off: Sundays, or a Saturday marked as a holiday (a working Saturday gets the normal lines)
      if ((day === 0 || (day === 6 && isTodayHoliday())) && slot !== 'night') slot = 'weekend';
      else if (day === 5 && (slot === 'midday' || slot === 'evening')) slot = isTomorrowOff() ? 'friday' : 'fridayWork';
    }
    if (greetingPick.slot !== slot) {
      const list = GREETINGS[slot];
      greetingPick = { slot, line: list[Math.floor(Math.random() * list.length)] };
    }
    return greetingPick.line;
  }

  // Phrase on the first line and "Name 🚀" on the second (desktop; phones let it flow inline)
  function renderWelcomeGreeting() {
    const nowD = new Date();
    renderWelcomeLine(nowD);
    const [word, emoji, bare] = greetingFor(nowD);
    const key = word + '|' + userName;
    const elG = document.getElementById('welcomeGreeting');
    if (elG.dataset.key === key) return;
    elG.dataset.key = key;
    elG.textContent = '';
    if (word.includes('{name}')) {
      // the name is part of the sentence ("BasBro, your stomach says hi"); without a name the sentence starts at the next word
      const text = userName ? word.replace('{name}', userName) : (bare || word.replace(', {name}', '').replace('{name}, ', '')).replace(/^./, c => c.toUpperCase());
      elG.textContent = text + ' ' + emoji;
    } else if (userName) {
      const first = document.createElement('span');
      first.textContent = word + ', ';
      const name = document.createElement('span');
      name.className = 'greeting-name';
      name.textContent = userName + ' ' + emoji;
      elG.append(first, name);
    } else {
      elG.textContent = word + ' ' + emoji;
    }
  }

  function setWelcomeLine(text) {
    const elL = document.getElementById('welcomeLine');
    if (elL.textContent !== text) elL.textContent = text;
  }

  function loadShiftStateFromStorage() {
    try {
      const saved = localStorage.getItem('cmoShiftState');
      if (!saved) return;
      const state = JSON.parse(saved);
      if (!state || typeof state.savedAt !== 'number') return;
      const savedToday = localDateKey(new Date(state.savedAt)) === localDateKey(new Date());
      // A shift saved on an earlier day is dropped, unless it is an overnight shift that has not reached its clock-out yet
      const stillRunning = typeof state.endsAt === 'number' && state.endsAt > Date.now() && typeof state.ended !== 'number';
      if (!savedToday && !stillRunning) {
        localStorage.removeItem('cmoShiftState');
        return;
      }
      shiftAnchor = startOfDay(new Date(typeof state.anchor === 'number' ? state.anchor : state.savedAt));
      if (state.clockIn) { document.getElementById('clockIn').value = state.clockIn; setShiftOpen(true); }
      if (typeof state.ended === 'number' && state.clockIn) pendingEnded = state.ended; // applied once the Daily Log has loaded
      if (state.targetHours) { document.getElementById('targetHours').value = state.targetHours; capTargetHours(); normalizeTargetHours(); }
      if (Array.isArray(state.breaks)) {
        breaksContainer.innerHTML = '';
        breakCount = 0;
        state.breaks.forEach(b => addBreak(b.start, b.end));
        updateClearBreaksVisibility();
      }
    } catch (e) { /* corrupt or unavailable storage, start fresh */ }
  }

  // Reads "8:15", "8.25" or "8" (comma decimals too) as decimal hours.
  function parseTargetHours(str) {
    const t = String(str || '').trim().replace(',', '.');
    if (t.includes(':')) {
      const [h, m] = t.split(':');
      const hh = parseInt(h, 10), mm = parseInt(m, 10);
      return (isNaN(hh) ? 0 : hh) + Math.min(59, isNaN(mm) ? 0 : mm) / 60;
    }
    const v = parseFloat(t);
    return isNaN(v) ? 0 : v;
  }

  function getTargetHours() { return Math.min(MAX_TARGET_HOURS, Math.max(0, parseTargetHours(targetHoursInput.value))); }

  function formatTargetHM(hours) {
    const t = Math.round(Math.min(MAX_TARGET_HOURS, Math.max(0, hours)) * 60);
    return `${Math.floor(t / 60)}:${pad(t % 60)}`;
  }

  function capTargetHours() {
    if (parseTargetHours(targetHoursInput.value) > MAX_TARGET_HOURS) targetHoursInput.value = formatTargetHM(MAX_TARGET_HOURS);
  }

  // Tidy whatever was typed (or saved by an older version) into H:MM
  function normalizeTargetHours() { targetHoursInput.value = formatTargetHM(parseTargetHours(targetHoursInput.value)); }

  // Puts today's clock-in and breaks into Shift Details (replacing what was there)
  function applyTodayShift(t) {
    shiftAnchor = startOfDay(new Date());
    setShiftOpen(true);
    document.getElementById('clockIn').value = t.clockIn;
    breaksContainer.innerHTML = '';
    breakCount = 0;
    t.breaks.forEach(b => addBreak(b.start, b.end));
    updateClearBreaksVisibility();
    calculate();
    saveShiftStateNow();
  }

  addBreakBtn.addEventListener('click', () => { addBreak(); calculate(); saveShiftState(); toast('☕ Break added'); });

  document.getElementById('clearBreaksBtn').addEventListener('click', () => {
    const count = breaksContainer.querySelectorAll('.break-row').length;
    if (count > 1 && !confirm(`Remove all ${count} breaks? You can undo this right after.`)) {
      return;
    }
    const savedBreaks = [...breaksContainer.querySelectorAll('.break-row')].map(r => ({ start: r.querySelector('.break-start').value, end: r.querySelector('.break-end').value }));
    toast(`🧹 Cleared ${count} break${count === 1 ? '' : 's'}`, () => {
      savedBreaks.forEach(b => addBreak(b.start, b.end));
      updateClearBreaksVisibility();
      calculate();
      saveShiftState();
      toast(`↩️ ${savedBreaks.length} break${savedBreaks.length === 1 ? '' : 's'} restored`);
    });
    breaksContainer.innerHTML = '';
    breakCount = 0;
    updateClearBreaksVisibility();
    calculate();
    saveShiftState();
  });

  targetHoursInput.addEventListener('input', capTargetHours);

  targetHoursInput.addEventListener('change', normalizeTargetHours);

  targetHoursInput.addEventListener('blur', normalizeTargetHours);

  // Arrow keys move in 15-minute steps: 8:00, 8:15, 8:30, 8:45, 9:00 ...
  targetHoursInput.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const t = Math.round(parseTargetHours(targetHoursInput.value) * 60);
    const next = e.key === 'ArrowUp' ? (Math.floor(t / 15) + 1) * 15 : (Math.ceil(t / 15) - 1) * 15;
    targetHoursInput.value = formatTargetHM(Math.min(MAX_TARGET_HOURS * 60, Math.max(0, next)) / 60);
    targetHoursInput.dispatchEvent(new Event('input', { bubbles: true }));
  });

  document.getElementById('clockIn').addEventListener('input', () => {
    // Typing a new clock-in after the previous (overnight) shift is over starts a fresh shift today
    if (state.clockOutDate && state.clockOutDate <= new Date() && localDateKey(shiftAnchor) !== localDateKey(new Date())) shiftAnchor = startOfDay(new Date());
    calculate();
    saveShiftState();
  });

  document.getElementById('targetHours').addEventListener('input', () => { calculate(); saveShiftState(); });

  document.getElementById('addShiftBtn').addEventListener('click', () => {
    if (isTodayHoliday() && !document.getElementById('clockIn').value && !hasBacklogNow() &&
        !confirm('Today is marked as a holiday and you have no backlog to cover. Start a shift anyway?')) return;
    setShiftOpen(true);
    const clockInInput = document.getElementById('clockIn');
    const startedNow = !clockInInput.value;
    if (!clockInInput.value) { shiftAnchor = startOfDay(new Date()); const n = new Date(); clockInInput.value = minutesToInputTime(n.getHours() * 60 + n.getMinutes()); } // default clock-in = right now
    calculate();
    saveShiftStateNow();
    clockInInput.focus();
    if (startedNow) toast('🕘 Shift started at ' + clockInInput.value);
  });

  // ❌ clears today's clock-in and breaks, folds the card back and hides the Clock-Out Time card (target hours stay)
  function clearShiftToday() {
    setShiftEnded(false);
    document.getElementById('clockIn').value = '';
    breaksContainer.innerHTML = '';
    breakCount = 0;
    updateClearBreaksVisibility();
    setShiftOpen(false);
    calculate();
    saveShiftStateNow();
  }
  // Undo for clearing shift details: remember the clock-in, breaks and ended state, and put them back on request
  function snapshotShiftDetails() {
    return {
      clockIn: document.getElementById('clockIn').value,
      breaks: [...breaksContainer.querySelectorAll('.break-row')].map(r => ({ start: r.querySelector('.break-start').value, end: r.querySelector('.break-end').value })),
      anchor: shiftAnchor.getTime(),
      ended: shiftEnded ? shiftEndedAt : null
    };
  }
  function restoreShiftDetails(snap) {
    shiftAnchor = new Date(snap.anchor);
    setShiftOpen(true);
    document.getElementById('clockIn').value = snap.clockIn;
    breaksContainer.innerHTML = '';
    breakCount = 0;
    snap.breaks.forEach(b => addBreak(b.start, b.end));
    updateClearBreaksVisibility();
    if (snap.ended) setShiftEnded(true, snap.ended);
    calculate();
    saveShiftStateNow();
  }

  document.getElementById('closeShiftBtn').addEventListener('click', () => {
    const snap = snapshotShiftDetails();
    clearShiftToday();
    if (snap.clockIn) toast('Today\'s shift cleared', () => { restoreShiftDetails(snap); toast('↩️ Shift details restored'); });
    else toast('Today\'s shift cleared');
  });

  // Stop shift: log the hours worked so far (elapsed minus breaks) into today's Daily Log entry and end the shift.
  // A second shift on the same day adds to that day's entry, like adding hours by hand.
  document.getElementById('stopShiftBtn').addEventListener('click', () => {
    if (shiftEnded || !document.getElementById('clockIn').value || !state.clockInDate) return;
    const elapsedMin = Math.max(0, (Date.now() - state.clockInDate.getTime()) / 60000);
    const workedSec = Math.floor(Math.max(0, elapsedMin - Math.min(state.totalBreakMin, elapsedMin)) * 60);
    if (workedSec < 60) {
      if (confirm('Less than a minute has been worked, so there is nothing to log. Discard this shift?')) {
      const snap = snapshotShiftDetails();
      clearShiftToday();
      toast('Shift discarded', () => { restoreShiftDetails(snap); toast('↩️ Shift restored'); });
    }
      return;
    }
    const date = shiftDayISO();
    const target = Math.max(0, Math.min(MAX_TARGET_HOURS, Math.round(getTargetHours())));
    const existing = logEntries.find(e => e.date === date);
    if (existing) {
      const total = Math.min(MAX_CLOCKED_SECONDS, entrySeconds(existing) + workedSec);
      existing.hh = Math.floor(total / 3600); existing.mm = Math.floor((total % 3600) / 60); existing.ss = total % 60;
      existing.target = target;
    } else {
      const secs = Math.min(MAX_CLOCKED_SECONDS, workedSec);
      logEntryCount++;
      logEntries.push({ id: logEntryCount, hh: Math.floor(secs / 3600), mm: Math.floor((secs % 3600) / 60), ss: secs % 60, target, date });
    }
    const [dy, dm] = date.split('-').map(Number);
    calendarYear = dy;
    calendarMonth = dm - 1;
    followMonthInMyMonth(dy, dm - 1);
    endShiftFromLog(); // freezes the counters at this moment and sends you home
    renderLogList();
    calculateLog();
    saveLogEntries();
    toast(`⏹️ Shift stopped. Logged ${Math.floor(workedSec / 3600)}h ${Math.floor((workedSec % 3600) / 60)}m to ${dmy(date)}`);
  });

  // Start a new shift: wipe the ended one and clock in right now
  document.getElementById('newShiftBtn').addEventListener('click', () => {
    clearShiftToday();
    document.getElementById('addShiftBtn').click();
  });

  // ========================================================================
  // 3. LIVE CLOCK & LAYOUT
  // Analog clock, countdown, the one-second tick, plan-card placement.
  // ========================================================================

  const clockEls = {
    svg: document.getElementById('analogClock'),
    plan: document.getElementById('clockPlan'),
    progress: document.getElementById('clockProgress'),
    overtime: document.getElementById('clockOvertime'),
    plan2: document.getElementById('clockPlan2'),
    progress2: document.getElementById('clockProgress2'),
    overtime2: document.getElementById('clockOvertime2'),
    breaks: document.getElementById('clockBreaks'),
    markers: document.getElementById('clockMarkers'),
    hour: document.getElementById('clockHour'),
    minute: document.getElementById('clockMinute'),
    second: document.getElementById('clockSecond'),
    pill: document.getElementById('clockPill'),
    backlogPill: document.getElementById('clockBacklogPill'),
    info: document.getElementById('clockInfo'),
    digital: document.getElementById('clockDigital')
  };
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const CLOCK_RING_R = 86; // progress / plan ring
  const CLOCK_BREAK_R = 75; // break segments ring
  const CLOCK_RING2_R = 80; // thin 2nd-lap ring for shifts longer than the 12-hour dial
  const dateToMinOfDay = d => d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
  let clockSecTurns = 0, clockLastSec = -1, clockSnap = true, clockMarkerSig = '', clockBreakSig = '';
  // Celebration bubbles on the Clock-Out Time card: the 8 starter bubbles are in
  // the markup; once the goal is passed, 2 more float up for every minute of
  // overtime (up to a cap, so it stays light on the GPU).
  const BUBBLES_BASE = 8, BUBBLES_PER_MIN = 2, BUBBLES_MAX = 80;
  const bubbleBox = document.querySelector('#resultCard .particles');
  // Tick once a second, but only while the tab is visible — a hidden tab
  // doesn't need flip animations and DOM writes every second. On return,
  // update immediately so nothing looks stale.
  let logMonthSeen = new Date().getMonth();
  const planDesktopMQ = window.matchMedia('(min-width: 1101px)');

  // Angle (deg, clockwise from 12) for a minute-of-day on a 12-hour dial.
  function clockAngle(minOfDay) { return ((minOfDay % 720) + 720) % 720 * 0.5; }

  function clockPolar(r, deg) {
    const a = (deg - 90) * Math.PI / 180;
    return [100 + r * Math.cos(a), 100 + r * Math.sin(a)];
  }

  function clockArc(r, startDeg, sweepDeg) {
    if (sweepDeg <= 0) return '';
    const [x0, y0] = clockPolar(r, startDeg);
    // A full turn can't be one arc: its endpoints (almost) coincide, so after
    // rounding the browser picks a wrong, off-centre circle. Draw it as two
    // exact half-circles instead.
    if (sweepDeg >= 359.9) {
      const [xm, ym] = clockPolar(r, startDeg + 180);
      return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 0 1 ${xm.toFixed(2)} ${ym.toFixed(2)} A${r} ${r} 0 0 1 ${x0.toFixed(2)} ${y0.toFixed(2)}`;
    }
    const sw = sweepDeg;
    const [x1, y1] = clockPolar(r, startDeg + sw);
    return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${sw > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }

  function updateClock() {
    const now = new Date();
    const h = now.getHours(), m = now.getMinutes(), sec = now.getSeconds();
    const rot = (node, deg) => {
      const t = `rotate(${deg}deg)`;
      if (node._rot !== t) { node._rot = t; node.style.transform = t; }
    };

    // Hands
    rot(clockEls.hour, ((h % 12) + m / 60 + sec / 3600) * 30);
    rot(clockEls.minute, (m + sec / 60) * 6);
    if (clockSnap || clockLastSec < 0) {
      clockSecTurns = 0;
      clockEls.second.style.transition = 'none';
      rot(clockEls.second, sec * 6);
      void clockEls.second.offsetWidth;
      clockEls.second.style.transition = '';
    } else {
      if (sec < clockLastSec) clockSecTurns++;
      rot(clockEls.second, clockSecTurns * 360 + sec * 6);
    }
    clockLastSec = sec;
    clockSnap = false;

    setTextIfChanged(clockEls.digital, `${pad(h % 12 || 12)}:${pad(m)}:${pad(sec)} ${h >= 12 ? 'PM' : 'AM'}`);

    // Break segments (rebuilt only when the set of breaks changes)
    const ranges = getBreakRanges();
    const breakSig = ranges.map(r => r.sMin + '-' + r.eMin).join('|');
    if (breakSig !== clockBreakSig) {
      clockBreakSig = breakSig;
      clockEls.breaks.innerHTML = '';
      ranges.forEach(r => {
        const d = clockArc(CLOCK_BREAK_R, clockAngle(r.sMin), (r.eMin - r.sMin) * 0.5);
        if (!d) return;
        const p = document.createElementNS(SVG_NS, 'path');
        p.setAttribute('class', 'clock-break');
        p.setAttribute('d', d);
        const t = document.createElementNS(SVG_NS, 'title');
        t.textContent = `Break ${minutesToTimeStr(r.sMin)} – ${minutesToTimeStr(r.eMin)}`;
        p.appendChild(t);
        clockEls.breaks.appendChild(p);
      });
    }

    const inD = state.clockInDate, outD = state.clockOutDate;
    const svg = clockEls.svg;
    let stateClass = 'clock-idle', pillClass = 'clock-pill', pillText, infoText = '', rollInfo = false;
    calLiveProgress = null;

    // Markers (clock-in / clock-out / planned early departure)
    const earlyD = state.earlyDepartureDate;
    const markerSig = [inD && inD.getTime(), outD && outD.getTime(), earlyD && earlyD.getTime()].join('|');
    if (markerSig !== clockMarkerSig) {
      clockMarkerSig = markerSig;
      clockEls.markers.innerHTML = '';
      const addMarker = (date, cls, label) => {
        if (!date) return;
        const lap2 = cls !== 'in' && inD && (date - inD) / 60000 >= 720;
        const [x, y] = clockPolar(lap2 ? CLOCK_RING2_R : CLOCK_RING_R, clockAngle(dateToMinOfDay(date)));
        const c = document.createElementNS(SVG_NS, 'circle');
        c.setAttribute('class', 'clock-marker ' + cls);
        c.setAttribute('cx', x.toFixed(2));
        c.setAttribute('cy', y.toFixed(2));
        c.setAttribute('r', (cls === 'early' ? 4 : 5) - (lap2 ? 1.4 : 0));
        const t = document.createElementNS(SVG_NS, 'title');
        t.textContent = `${label} ${minutesToTimeStr(dateToMinOfDay(date))}`;
        c.appendChild(t);
        clockEls.markers.appendChild(c);
      };
      addMarker(inD, 'in', 'Clock-in');
      addMarker(outD, 'out', 'Clock-out');
      addMarker(earlyD, 'early', 'Planned departure');
    }

    if (!inD || !outD) {
      setAttrIfChanged(clockEls.plan, 'd', '');
      setAttrIfChanged(clockEls.progress, 'd', '');
      setAttrIfChanged(clockEls.overtime, 'd', '');
      setAttrIfChanged(clockEls.plan2, 'd', '');
      setAttrIfChanged(clockEls.progress2, 'd', '');
      setAttrIfChanged(clockEls.overtime2, 'd', '');
      pillText = 'Set clock-in time';
      infoText = 'Add clock-in to start';
    } else {
      const totalMin = (outD - inD) / 60000;
      const elapsedMin = (now - inD) / 60000;
      const startDeg = clockAngle(dateToMinOfDay(inD));
      // The dial is 12 hours, so lap 1 (first 12h) uses the main ring and any
      // time beyond that continues on a thin inner ring.
      const lap1Deg = Math.min(totalMin, 720) * 0.5;
      const lap2Deg = Math.max(0, totalMin - 720) * 0.5;
      setAttrIfChanged(clockEls.plan, 'd', clockArc(CLOCK_RING_R, startDeg, lap1Deg));
      setAttrIfChanged(clockEls.plan2, 'd', clockArc(CLOCK_RING2_R, startDeg, lap2Deg));
      const setProgress = el => {
        setAttrIfChanged(clockEls.progress, 'd', clockArc(CLOCK_RING_R, startDeg, Math.min(el, 720) * 0.5));
        setAttrIfChanged(clockEls.progress2, 'd', clockArc(CLOCK_RING2_R, startDeg, Math.min(Math.max(0, el - 720), Math.max(0, totalMin - 720)) * 0.5));
      };

      if (shiftEnded) {
        // Hours were logged for this day: the dial freezes where the shift ended and the countdown stops
        setProgress(Math.max(0, Math.min(totalMin, (shiftEndedAt - inD.getTime()) / 60000)));
        setAttrIfChanged(clockEls.overtime, 'd', '');
        setAttrIfChanged(clockEls.overtime2, 'd', '');
        stateClass = 'clock-done';
        pillClass += ' done';
        pillText = 'Shift ended ✅';
        infoText = 'Time to go home 🏡';
      } else if (elapsedMin < 0) {
        setProgress(0);
        setAttrIfChanged(clockEls.overtime, 'd', '');
        setAttrIfChanged(clockEls.overtime2, 'd', '');
        pillText = 'Not started';
        infoText = `Starts at ${minutesToTimeStr(dateToMinOfDay(inD))}`;
      } else if (now >= outD) {
        setProgress(totalMin);
        const overMin = (now - outD) / 60000;
        const outDeg = clockAngle(dateToMinOfDay(outD));
        // A full-dial (12h+) shift has no free outer ring, so overtime runs on the inner one.
        const overOnInner = totalMin >= 720;
        setAttrIfChanged(clockEls.overtime, 'd', overOnInner ? '' : clockArc(CLOCK_RING_R, outDeg, overMin * 0.5));
        setAttrIfChanged(clockEls.overtime2, 'd', overOnInner ? clockArc(CLOCK_RING2_R, outDeg, overMin * 0.5) : '');
        stateClass = 'clock-done';
        pillClass += ' done';
        pillText = 'Goal reached 🎉';
        const otSec = Math.max(0, Math.floor((now - outD) / 1000));
        const otH = Math.floor(otSec / 3600), otM = Math.floor(otSec % 3600 / 60), otS = otSec % 60;
        infoText = `+${otH ? otH + 'h ' : ''}${otH || otM ? otM + 'm ' : ''}${otS}s overtime`;
        rollInfo = true;
        calLiveProgress = 100;
      } else {
        setProgress(elapsedMin);
        setAttrIfChanged(clockEls.overtime, 'd', '');
        setAttrIfChanged(clockEls.overtime2, 'd', '');
        const pct = Math.min(100, Math.floor(elapsedMin / totalMin * 100));
        stateClass = pct < 50 ? 'clock-low' : (pct < 85 ? 'clock-mid' : 'clock-high');
        const nowMin = dateToMinOfDay(now);
        const onBreak = ranges.some(r =>
          (nowMin >= r.sMin && nowMin < r.eMin) || (nowMin + 1440 >= r.sMin && nowMin + 1440 < r.eMin));
        pillClass += onBreak ? ' onbreak' : ' working';
        pillText = onBreak ? '☕ On break' : 'Working';
        infoText = `${secondsToHMS((outD - now) / 1000).str} left`;
        rollInfo = true;
        calLiveProgress = Math.min(100, Math.max(0, elapsedMin / totalMin * 100));
      }
    }

    const cls = 'clock-svg ' + stateClass;
    if (svg.getAttribute('class') !== cls) svg.setAttribute('class', cls);
    if (clockEls.pill.className !== pillClass) clockEls.pill.className = pillClass;
    setTextIfChanged(clockEls.pill, pillText);
    // Second pill beside the status pill while a Running Late balance is part of today's target
    const lateMin = inD && outD ? Math.round(parseFloat(el.lateMinutes.value) || 0) : 0;
    const showBacklog = lateMin >= 1;
    if (clockEls.backlogPill.hidden === showBacklog) clockEls.backlogPill.hidden = !showBacklog;
    if (showBacklog) setTextIfChanged(clockEls.backlogPill, `⏱️ +${formatDuration(lateMin)} backlog added`);
    if (rollInfo) {
      // Live countdown: each changed digit rolls in (same roll as the Clock-Out Time card)
      renderFlipTime(clockEls.info, infoText, { charClass: 'roll-char', animClass: 'roll-anim' });
    } else {
      // Plain status messages: drop any per-character spans so wording wraps normally
      if (clockEls.info._flipSpans) { clockEls.info._flipSpans = null; clockEls.info._flipText = null; }
      setTextIfChanged(clockEls.info, infoText);
    }
    clockEls.info.classList.toggle('rolling', rollInfo);
    clockEls.info.hidden = !infoText;
    applyCalendarLive();
  }

  function setBubbleCount(n) {
    while (bubbleBox.children.length < n) {
      const b = document.createElement('span');
      const size = 3 + Math.floor(Math.random() * 5); // 3-7px
      b.style.cssText = `left:${(2 + Math.random() * 94).toFixed(1)}%;width:${size}px;height:${size}px;` +
        `animation-delay:${(Math.random() * 5).toFixed(1)}s;animation-duration:${(4 + Math.random() * 2.2).toFixed(1)}s;`;
      bubbleBox.appendChild(b);
    }
    while (bubbleBox.children.length > n) bubbleBox.lastElementChild.remove();
  }

  function updateCountdown() {
    const elapsedOut = el.elapsedOut;
    const totalHoursOut = el.totalHoursOut;
    const resultCard = el.resultCard;

    if (!state.clockInDate || !state.clockOutDate) {
      renderFlipTime(elapsedOut, '--:--:--');
      renderFlipTime(totalHoursOut, '--');
      resultCard.classList.toggle('exceeded', false);
      setBubbleCount(BUBBLES_BASE);
      return;
    }

    const now = shiftEnded ? new Date(shiftEndedAt) : new Date(); // an ended shift stays frozen at the moment it ended
    const remainingSec = (state.clockOutDate - now) / 1000;
    const elapsedSec = Math.max(0, (now - state.clockInDate) / 1000);

    if (remainingSec <= 0 && !shiftEnded) {
      if (!resultCard.classList.contains('exceeded')) {
        resultCard.classList.add('exceeded', 'flip-pulse');
        setTimeout(() => resultCard.classList.remove('flip-pulse'), 500);
      }
      const overMin = -remainingSec / 60;
      setBubbleCount(Math.min(BUBBLES_MAX, BUBBLES_BASE + Math.floor(overMin * BUBBLES_PER_MIN)));
    } else {
      resultCard.classList.toggle('exceeded', false);
      setBubbleCount(BUBBLES_BASE);
    }

    const e = secondsToHMS(elapsedSec);
    renderFlipTime(elapsedOut, e.str);

    // Total worked hours = elapsed time minus break time already elapsed (capped at total break)
    const elapsedMin = elapsedSec / 60;
    const breakElapsed = Math.min(state.totalBreakMin, Math.max(0, elapsedMin));
    const workedMin = Math.max(0, elapsedMin - breakElapsed);
    const workedH = Math.floor(workedMin / 60);
    const workedM = Math.floor(workedMin % 60);
    const workedS = Math.floor((workedMin * 60) % 60);
    renderFlipTime(totalHoursOut, `${pad(workedH)}:${pad(workedM)}:${pad(workedS)}`);
  }

  // Midnight rollover: the shift is cleared when a new day begins, unless an overnight shift is still running
  // (its clock-out time hasn't passed yet). It is then cleared at the first midnight after it ends.
  let lastDayKey = localDateKey(new Date());
  function midnightRollover() {
    if (!document.getElementById('clockIn').value) { shiftAnchor = startOfDay(new Date()); return; }
    if (state.clockOutDate && state.clockOutDate > new Date() && !shiftEnded) return;
    clearShiftToday();
  }

  function tick() {
    const dayNow = localDateKey(new Date());
    if (dayNow !== lastDayKey) { lastDayKey = dayNow; midnightRollover(); }
    const monthNow = new Date().getMonth();
    if (monthNow !== logMonthSeen) { // a new month began while the app was open
      logMonthSeen = monthNow;
      calculateLog();
      refreshCalendar('current');
    }
    renderWelcomeGreeting();
    updateCountdown();
    updateEarlyCountdown();
    updateClock();
  }

  function placePlanCards() {
    const cols = document.querySelectorAll('#viewOverview > .col');
    const target = planDesktopMQ.matches ? cols[2] : cols[0];
    planCards.forEach(card => { if (card.parentElement !== target) target.appendChild(card); });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearInterval(tickTimer);
      tickTimer = null;
    } else if (!tickTimer) {
      clockSnap = true; // jump the second hand instead of spinning it
      tick();
      tickTimer = setInterval(tick, 1000);
    }
  });

  planDesktopMQ.addEventListener('change', placePlanCards);

  // ========================================================================
  // 4. RUNNING LATE & DEPARTURE PLANNER
  // The two optional planner cards under Clock-Out Time.
  // ========================================================================

  // The Excel reader (SheetJS) is fetched the first time it's needed, so opening the page never waits for it
  let xlsxPromise = null;
  const addEarlyPlanBtn = document.getElementById('addEarlyPlanBtn');
  const earlyPlannerBody = document.getElementById('earlyPlannerBody');
  const clearEarlyBtn = document.getElementById('clearEarlyBtn');
  // Running Late Balance + Departure Planner sit under Clock-Out Time on desktop,
  // and under Shift Details on tablet/phone. Same elements are moved, so their
  // state and listeners are untouched.
  const planCards = [
    document.getElementById('lateCard'),
    document.getElementById('addEarlyPlanBtn').closest('.card')
  ];

  // Same pattern as the Departure Planner: "Add" button until opened, then the field + message + Clear.
  function setLateOpen(open) {
    const body = document.getElementById('latePlannerBody');
    body.style.display = open ? 'block' : 'none';
    if (open) body.classList.add('reveal');
    document.getElementById('addLatePlanBtn').style.display = open ? 'none' : '';
    document.getElementById('clearLateBtn').style.display = open ? 'inline-block' : 'none';
  }

  function updateLateMotivation(backlogMin, targetHours, clockOutDate, daysAhead) {
    const box = document.getElementById('lateMotivation');
    box.classList.remove('clear');

    if (backlogMin <= 0) {
      box.classList.add('clear');
      box.innerHTML = `✅ No outstanding backlog. You are on track to meet your ${formatDuration(targetHours * 60)} target today.`;
      return;
    }

    const backlogStr = formatMinSec(backlogMin);

    const newTargetStr = formatDuration(targetHours * 60 + backlogMin);

    let clockOutLine = '';
    let satiricalLine = '';

    if (clockOutDate) {
      const clockOutStr = clockOutDate.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).toUpperCase();
      const ahead = daysAhead || 0;

      if (clockOutDate.getFullYear() > 2999) {
        clockOutLine = ` Projected clock-out: <b>😵😵😵</b>.`;
        satiricalLine = ` At this point your backlog has outlived several civilizations. Historians will study this shift.`;
      } else if (ahead >= 10) {
        const dayLabel = clockOutDate.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
        clockOutLine = ` Projected clock-out: <b>${clockOutStr}</b> on <b>${dayLabel}</b> (<b>${ahead} days</b> from now).`;
        satiricalLine = ` That's not a backlog anymore, that's a lifestyle. Might want to check in with HR, or possibly a time-travel specialist.`;
      } else if (ahead >= 2) {
        const dayLabel = clockOutDate.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
        clockOutLine = ` Projected clock-out: <b>${clockOutStr}</b> on <b>${dayLabel}</b>.`;
      } else if (ahead === 1) {
        clockOutLine = ` Projected clock-out: <b>${clockOutStr}</b> tomorrow.`;
      } else {
        clockOutLine = ` Projected clock-out: <b>${clockOutStr}</b>.`;
      }
    }

    const closingLine = satiricalLine || ' Completing today\'s shift as planned will fully offset the shortfall.';
    box.innerHTML = `⏱️ Backlog of <b>${backlogStr}</b> has been added to today's target, bringing it to <b>${newTargetStr}</b>.${clockOutLine}${closingLine}`;
  }

  function calculateEarlyPlan() {
    const earlyResult = el.earlyResult;
    const earlyTime = el.earlyTime.value;

    earlyResult.classList.remove('short', 'ontrack');

    if (!earlyTime) {
      earlyResult.textContent = "Enter a time above to see the projected impact on your hours.";
      state.earlyDepartureDate = null;
      rescheduleSounds();
      el.earlyCountdownWrap.style.display = 'none';
      updateEarlyCountdown();
      return;
    }
    if (!state.clockInDate) {
      earlyResult.textContent = "Please enter your clock-in time first.";
      state.earlyDepartureDate = null;
      rescheduleSounds();
      el.earlyCountdownWrap.style.display = 'none';
      updateEarlyCountdown();
      return;
    }

    const earlyMin = toMinutes(earlyTime);
    const clockInMin = toMinutes(el.clockIn.value);
    let earlyTotalMin = earlyMin - clockInMin;
    if (earlyTotalMin < 0) earlyTotalMin += 1440;

    const actualWorkMin = Math.max(0, earlyTotalMin - state.totalBreakMin);
    const logDiffSeconds = getLogDiffSeconds();
    const dailyLogBacklogMin = Math.max(0, -logDiffSeconds / 60);
    const dailyLogAheadMin = Math.max(0, logDiffSeconds / 60);
    const targetMin = state.targetWorkMin + dailyLogBacklogMin;
    const diffMin = actualWorkMin - targetMin;
    const netDiffMin = diffMin + dailyLogAheadMin;
    const targetDisplay = formatDuration(targetMin);
    const hasBacklog = dailyLogBacklogMin > 0.5;
    const hasAhead = dailyLogAheadMin > 0.5;
    const backlogNote = hasBacklog ? ' (includes your Daily Log backlog)' : '';

    if (hasAhead) {
      if (diffMin < -0.5 && netDiffMin > 0.5) {
        earlyResult.classList.add('ontrack');
        earlyResult.innerHTML = `Heads up, if you leave at <b>${minutesToTimeStr(earlyMin)}</b> you'll be <b>${formatDuration(-diffMin)}</b> short of your <b>${targetDisplay}</b> goal. You've logged <b>${formatDuration(actualWorkMin)}</b> total so far. No backlog carried over, and you're still <b>${formatDuration(netDiffMin)}</b> ahead.`;
      } else if (diffMin < -0.5 && netDiffMin <= 0.5) {
        earlyResult.classList.add('short');
        earlyResult.innerHTML = `Departing at <b>${minutesToTimeStr(earlyMin)}</b> will leave you short by <b>${formatDuration(-netDiffMin)}</b>, even after applying your <b>${formatDuration(dailyLogAheadMin)}</b> banked surplus, against your <b>${targetDisplay}</b> goal.`;
      } else {
        earlyResult.classList.add('ontrack');
        earlyResult.innerHTML = `✅ Departing at <b>${minutesToTimeStr(earlyMin)}</b> covers your <b>${targetDisplay}</b> daily target, and you're carrying an extra <b>${formatDuration(netDiffMin)}</b> ahead including your banked surplus. You're fully covered.`;
      }
    } else if (diffMin < -0.5) {
      earlyResult.classList.add('short');
      const noBacklogNote = hasBacklog ? '' : ` No backlog carried over, this is purely against your <b>${targetDisplay}</b> daily target.`;
      earlyResult.innerHTML = `Departing at <b>${minutesToTimeStr(earlyMin)}</b> will leave you short by <b>${formatDuration(-diffMin)}</b> against your <b>${targetDisplay}</b> target${backlogNote}. Total hours logged: <b>${formatDuration(actualWorkMin)}</b>.${noBacklogNote}`;
    } else if (diffMin > 0.5) {
      earlyResult.classList.add('ontrack');
      earlyResult.innerHTML = hasBacklog
        ? `Departing at <b>${minutesToTimeStr(earlyMin)}</b> exceeds your <b>${targetDisplay}</b> target by <b>${formatDuration(diffMin)}</b>${backlogNote}. You're fully covered.`
        : `✅ No backlog today. Departing at <b>${minutesToTimeStr(earlyMin)}</b> still exceeds your <b>${targetDisplay}</b> daily target by <b>${formatDuration(diffMin)}</b>. You're fully covered.`;
    } else {
      earlyResult.classList.add('ontrack');
      earlyResult.innerHTML = hasBacklog
        ? `Departing at <b>${minutesToTimeStr(earlyMin)}</b> meets your <b>${targetDisplay}</b> target exactly${backlogNote}.`
        : `✅ No backlog today. Departing at <b>${minutesToTimeStr(earlyMin)}</b> meets your <b>${targetDisplay}</b> daily target exactly.`;
    }

    if (earlyMin === 0) {
      earlyResult.innerHTML += ` <br><br>⏰ Technically you're leaving 'today' and arriving 'tomorrow' at the exact same moment. Physics is confused. So are we.`;
    }

    // Anchor the planned departure time to the same calendar day as clock-in,
    // rolling to the next day if the departure time is earlier than clock-in.
    const departureDate = new Date(state.clockInDate.getTime());
    departureDate.setHours(0, 0, 0, 0);
    departureDate.setMinutes(earlyMin);
    if (departureDate < state.clockInDate) {
      departureDate.setDate(departureDate.getDate() + 1);
    }
    state.earlyDepartureDate = departureDate;
    rescheduleSounds();
    el.earlyCountdownWrap.style.display = 'block';
    updateEarlyCountdown();
  }

  function updateEarlyCountdown() {
    const timeEl = el.earlyCountdownTime;
    const subEl = el.earlyCountdownSub;

    if (!state.earlyDepartureDate) {
      renderFlipTime(timeEl, '--:--:--', { charClass: 'roll-char', animClass: 'roll-anim' });
      timeEl.classList.toggle('passed', false);
      setTextIfChanged(subEl, 'Set a planned departure time above');
      return;
    }

    const now = new Date();
    const remainingSec = (state.earlyDepartureDate - now) / 1000;

    if (remainingSec <= 0) {
      const over = secondsToHMS(-remainingSec);
      renderFlipTime(timeEl, '00:00:00', { charClass: 'roll-char', animClass: 'roll-anim' });
      timeEl.classList.toggle('passed', true);
      setTextIfChanged(subEl, `Planned departure time reached ${over.str} ago`);
    } else {
      const r = secondsToHMS(remainingSec);
      renderFlipTime(timeEl, r.str, { charClass: 'roll-char', animClass: 'roll-anim' });
      timeEl.classList.toggle('passed', false);
      setTextIfChanged(subEl, 'until planned departure');
    }
  }

  document.getElementById('lateMinutes').addEventListener('input', (e) => { filterDigitsOnly(e.target); calculate(); });

  enableArrowKeyStep(document.getElementById('lateMinutes'), 0, 9999999999);

  document.getElementById('addLatePlanBtn').addEventListener('click', () => {
    setLateOpen(true);
    calculate();
    document.getElementById('lateMinutes').focus();
  });

  document.getElementById('clearLateBtn').addEventListener('click', () => {
    const was = document.getElementById('lateMinutes').value;
    document.getElementById('lateMinutes').value = '';
    setLateOpen(false);
    calculate();
    if (was) toast('Running late time cleared', () => {
      document.getElementById('lateMinutes').value = was;
      setLateOpen(true);
      calculate();
      toast('↩️ Running late time restored');
    });
  });

  document.getElementById('earlyTime').addEventListener('input', () => { calculateEarlyPlan(); updateClock(); });

  addEarlyPlanBtn.addEventListener('click', () => {
    addEarlyPlanBtn.style.display = 'none';
    clearEarlyBtn.style.display = 'inline-block';
    earlyPlannerBody.style.display = 'block';
    earlyPlannerBody.classList.add('reveal');
    if (!el.earlyTime.value) el.earlyTime.value = '18:00'; // default departure time
    calculateEarlyPlan();
    document.getElementById('earlyTime').focus();
  });

  clearEarlyBtn.addEventListener('click', () => {
    const was = document.getElementById('earlyTime').value;
    document.getElementById('earlyTime').value = '';
    calculateEarlyPlan();
    clearEarlyBtn.style.display = 'none';
    earlyPlannerBody.style.display = 'none';
    addEarlyPlanBtn.style.display = 'block';
    if (was) toast('Departure plan cleared', () => {
      addEarlyPlanBtn.style.display = 'none';
      clearEarlyBtn.style.display = 'inline-block';
      earlyPlannerBody.style.display = 'block';
      el.earlyTime.value = was;
      calculateEarlyPlan();
      toast('↩️ Departure plan restored');
    });
  });

  // ========================================================================
  // 5. DAILY LOG
  // Logged days, the entry form, table, balance chip and month summary.
  // ========================================================================

  const logEntriesContainer = document.getElementById('logEntriesContainer');
  const logListWrap = document.getElementById('logListWrap');
  const addLogEntryBtn = document.getElementById('addLogEntryBtn');
  const syncLogBtn = document.getElementById('syncLogBtn');
  const syncEarlyLogBtn = document.getElementById('syncEarlyLogBtn');
  const logDuration = document.getElementById('logDuration');
  const logTarget = document.getElementById('logTarget');
  const logDateInput = document.getElementById('logDateInput');
  const logType = document.getElementById('logType');
  let logEntryCount = 0;
  let logEditingId = null;
  let logEntries = [];
  // Hours Clocked can never go past 24h 0m 0s (no extra minutes or seconds)
  const MAX_CLOCKED_SECONDS = 24 * 3600;
  let logSyncMode = null;
  const entrySeconds = e => e.hh * 3600 + e.mm * 60 + e.ss;

  function saveLogEntries() {
    if (resettingData) return;
    try {
      localStorage.setItem('cmoLogEntries', JSON.stringify(logEntries));
      localStorage.setItem('cmoLogEntryCount', String(logEntryCount));
    } catch (e) { /* storage unavailable, fail silently */ }
    if (shiftEnded && !logForShiftDay()) { setShiftEnded(false); calculate(); saveShiftStateNow(); } // the day's log was removed: the shift runs again
  }

  function loadLogEntriesFromStorage() {
    try {
      const saved = localStorage.getItem('cmoLogEntries');
      const savedCount = localStorage.getItem('cmoLogEntryCount');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) logEntries = parsed;
      }
      if (savedCount) logEntryCount = parseInt(savedCount, 10) || 0;
    } catch (e) { /* corrupt or unavailable storage, start fresh */ }
  }

  function parseDurationText(text) {
    const clean = (text || '').trim();
    if (!clean) return null;
    const hMatch = clean.match(/(\d+)\s*h/i);
    const mMatch = clean.match(/(\d+)\s*m(?!s)/i);
    const sMatch = clean.match(/(\d+)\s*s/i);
    if (!hMatch && !mMatch && !sMatch) return null;
    const hh = hMatch ? parseInt(hMatch[1], 10) : 0;
    const mm = mMatch ? parseInt(mMatch[1], 10) : 0;
    const ss = sMatch ? parseInt(sMatch[1], 10) : 0;
    return withinDayCap(hh, mm, ss) ? { hh, mm, ss } : null;
  }

  function withinDayCap(hh, mm, ss) { return hh * 3600 + mm * 60 + ss <= MAX_CLOCKED_SECONDS; }

  // The table shows the month the calendar is on (the current month by default).
  function tableMonth() {
    const now = new Date();
    const y = calendarYear !== null ? calendarYear : now.getFullYear();
    const m = calendarYear !== null ? calendarMonth : now.getMonth();
    return { y, m, isCurrent: y === now.getFullYear() && m === now.getMonth() };
  }

  // Undated legacy entries belong to the current month only.
  function entriesInTableMonth() {
    const { y, m, isCurrent } = tableMonth();
    return logEntries.filter(e => (e.date ? e.date.startsWith(monthPrefix(y, m)) : isCurrent));
  }

  // Table rows: click a row to edit that day, the ❌ deletes it. One delegated handler instead of listeners on every row.
  logEntriesContainer.addEventListener('click', e => {
    const del = e.target.closest('[data-remove]');
    if (del) {
      const id = parseInt(del.dataset.remove, 10);
      const removed = logEntries.find(en => en.id === id);
      logEntries = logEntries.filter(en => en.id !== id);
      if (logEditingId === id) cancelEditLogEntry();
      saveLogEntries();
      renderLogList();
      calculateLog();
      toast('🗑️ Entry removed', () => { restoreLogEntries([removed]); toast('↩️ Entry restored'); });
      return;
    }
    const row = e.target.closest('.log-row[data-id]');
    if (row) startEditLogEntry(parseInt(row.dataset.id, 10));
  });
  logEntriesContainer.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.log-row[data-id]')) {
      e.preventDefault();
      startEditLogEntry(parseInt(e.target.dataset.id, 10));
    }
  });
  function markEditingRow() {
    document.querySelectorAll('#logEntriesContainer .log-row').forEach(r => r.classList.toggle('is-editing', logEditingId !== null && Number(r.dataset.id) === logEditingId));
  }

  // The Clear Log button only shows when the table has days to clear
  function updateClearLogBtn() {
    const b = document.getElementById('logClearBtn');
    if (b) b.style.display = entriesInTableMonth().length ? '' : 'none';
  }

  // Table sorting (remembered on this device)
  var logSort;
  function currentSort() {
    if (!logSort) {
      try { const v = JSON.parse(localStorage.getItem('cmoLogSort') || 'null'); if (v && ['date', 'clocked', 'target', 'diff'].includes(v.key)) logSort = { key: v.key, dir: v.dir < 0 ? -1 : 1 }; } catch (e) { /* ignore */ }
      if (!logSort) logSort = { key: 'date', dir: 1 };
    }
    return logSort;
  }
  function logSeconds(e) { return e.hh * 3600 + e.mm * 60 + e.ss; }
  function logDateCompare(a, b) {
    if (a.date && b.date) return a.date.localeCompare(b.date);
    if (a.date && !b.date) return -1;
    if (!a.date && b.date) return 1;
    return 0;
  }

  function renderLogList() {
    document.querySelectorAll('.link-hl').forEach(el => el.classList.remove('link-hl'));
    logEntriesContainer.innerHTML = '';
    const { y: viewYear, m: viewMonth } = tableMonth();
    const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const shown = entriesInTableMonth();

    document.getElementById('logTableTitle').textContent = `📋 Table View · ${monthLabel}`;
    document.getElementById('logTableEmpty').textContent = `No days logged in ${monthLabel} yet.`;
    logListWrap.style.display = shown.length ? 'block' : 'none';
    document.getElementById('logTableEmpty').style.display = shown.length ? 'none' : 'block';

    // A row keeps its day number (its place in date order) whatever the sort is
    const dayNumber = new Map(shown.slice().sort(logDateCompare).map((e, i) => [e.id, i + 1]));
    const sort = currentSort();
    const sortValue = {
      date: null,
      clocked: e => logSeconds(e),
      target: e => e.target,
      diff: e => logSeconds(e) - e.target * 3600
    };
    const sortedEntries = shown.slice().sort((a, b) => {
      const by = sortValue[sort.key] ? sort.dir * (sortValue[sort.key](a) - sortValue[sort.key](b)) : sort.dir * logDateCompare(a, b);
      return by || logDateCompare(a, b);
    });
    updateClearLogBtn();
    document.querySelectorAll('#logSortHeader [data-sort]').forEach(btn => {
      const on = btn.dataset.sort === sort.key;
      btn.classList.toggle('on', on);
      btn.querySelector('.log-sort-ind').textContent = on ? (sort.dir > 0 ? '▲' : '▼') : '';
    });

    sortedEntries.forEach((entry, idx) => {
      const clockedSeconds = entry.hh * 3600 + entry.mm * 60 + entry.ss;
      const targetSeconds = entry.target * 3600;
      const diffSeconds = clockedSeconds - targetSeconds;

      let diffClass = 'exact';
      if (diffSeconds < 0) diffClass = 'short';
      else if (diffSeconds > 0) diffClass = 'ahead';

      const row = document.createElement('div');
      row.className = 'log-row';
      if (entry.date) row.dataset.iso = entry.date;
      row.dataset.id = entry.id;
      row.tabIndex = 0;
      row.setAttribute('role', 'button');
      row.title = 'Click to edit this day';
      if (entry.id === logEditingId) row.classList.add('is-editing');
      row.innerHTML = `
        <span class="log-day" title="${entry.date ? new Date(entry.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) : 'No date'}">${pad(dayNumber.get(entry.id))}</span>
        <span class="log-clocked">${pad(entry.hh)}:${pad(entry.mm)}:${pad(entry.ss)}</span>
        <span class="log-target">${pad(entry.target)}</span>
        <span class="log-diff ${diffClass}">${formatDiffMinSec(diffSeconds)}</span>
        <span class="log-row-icons">
          <button class="log-icon-btn" data-remove="${entry.id}" aria-label="Delete this entry">❌</button>
        </span>
      `;
      logEntriesContainer.appendChild(row);
    });

    if (calendarYear !== null) renderCalendar();
    renderLogSummary();
  }

  // Full-day leave needs only a date, so choosing it clears Hours Clocked. Paid leave also hides the hours fields;
  // Unpaid leave keeps them visible, and entering hours there turns the day into a worked day.
  function setLogType(type) {
    logType.value = type;
    const fullLeave = type === 'paid' || type === 'unpaid';
    if (fullLeave) logDuration.value = '';
    const hideHours = type === 'paid';
    logDuration.closest('.log-input-box').hidden = hideHours;
    logTarget.closest('.log-input-box').hidden = hideHours;
  }
  logType.addEventListener('change', () => setLogType(logType.value));
  logDuration.addEventListener('input', () => {
    if (logType.value === 'unpaid' && logDuration.value.trim()) setLogType('worked');
  });

  function startEditLogEntry(id) {
    const entry = logEntries.find(e => e.id === id);
    if (!entry) return;
    logEditingId = id;
    logDuration.value = `${entry.hh}h ${entry.mm}m ${entry.ss}s`;
    logTarget.value = pad(entry.target);
    logDateInput.value = entry.date || '';
    const mark = entry.date ? markOf(entry.date) : null;
    setLogType(mark && mark !== 'paid' ? mark : 'worked'); // an entry with hours is a working day, even under a paid-leave mark
    addLogEntryBtn.textContent = 'Update';
    addLogEntryBtn.classList.add('editing');
    markEditingRow();
    logDuration.focus();
  }

  function cancelEditLogEntry() {
    logEditingId = null;
    addLogEntryBtn.textContent = '➕ Add Day';
    addLogEntryBtn.classList.remove('editing');
    markEditingRow();
    logDuration.value = '';
    logDateInput.value = '';
    setLogType('worked');
  }

  function isInMonth(entry, year, monthIndex) {
    return !entry.date || entry.date.startsWith(monthPrefix(year, monthIndex));
  }

  function currentMonthEntries() {
    const now = new Date();
    return logEntries.filter(e => isInMonth(e, now.getFullYear(), now.getMonth()));
  }

  function getLogDiffSeconds() {
    let totalDiffSeconds = 0;
    for (const entry of currentMonthEntries()) {
      totalDiffSeconds += (entry.hh * 3600 + entry.mm * 60 + entry.ss) - (entry.target * 3600);
    }
    return totalDiffSeconds;
  }

  // Small balance chip shown on Overview: running total of the Daily Log.
  function updateLogChip() {
    const chip = document.getElementById('logChip');
    if (!chip) return;
    if (currentMonthEntries().length === 0 || currentView === 'log') { chip.hidden = true; return; }
    const diffMin = getLogDiffSeconds() / 60;
    chip.classList.toggle('behind', diffMin < -0.5);
    chip.title = diffMin < -0.5 ? 'Add this backlog to Running Late Balance' : diffMin > 0.5 ? 'Plan an early departure' : 'Open Daily Log';
    if (diffMin > 0.5) chip.textContent = `Log: +${formatChipDuration(diffMin)} ahead`;
    else if (diffMin < -0.5) chip.textContent = `Log: −${formatChipDuration(-diffMin)} behind`;
    else chip.textContent = 'Log: on target';
    chip.hidden = false;
  }

  function calculateLog() {
    rescheduleSounds(); // the backlog-covered moment depends on the log balance
    updateLogChip();
    renderMyMonth();
    renderLogSummary();
  }

  // The message under Calendar View is about the month the calendar is showing. The sync /
  // early-departure buttons only appear for the ongoing month; earlier months are read-only.
  function renderLogSummary() {
    const summary = document.getElementById('logSummary');
    summary.classList.remove('short', 'clear');

    const { y, m } = tableMonth();
    const now = new Date();
    const isCurrent = y === now.getFullYear() && m === now.getMonth();
    const monthEntries = isCurrent ? currentMonthEntries() : logEntries.filter(e => e.date && e.date.startsWith(monthPrefix(y, m)));
    const monthName = new Date(y, m, 1).toLocaleDateString(undefined, y === now.getFullYear() ? { month: 'long' } : { month: 'long', year: 'numeric' });

    syncLogBtn.style.display = 'none';
    syncEarlyLogBtn.style.display = 'none';
    // The header chip and the sync actions always work on the ongoing month, whichever month the calendar shows
    const ongoingDiff = getLogDiffSeconds();
    logSyncMode = !currentMonthEntries().length ? null : ongoingDiff < -30 ? 'backlog' : ongoingDiff > 30 ? 'ahead' : null;

    if (monthEntries.length === 0) {
      summary.classList.add('clear');
      summary.textContent = isCurrent
        ? `No days logged in ${monthName} yet. Log your daily hours to track this month's running-late balance.`
        : `No days logged in ${monthName}.`;
      return;
    }

    const totalDiffSeconds = monthEntries.reduce((sum, e) => sum + (e.hh * 3600 + e.mm * 60 + e.ss) - e.target * 3600, 0);
    const backlogMin = Math.max(0, -totalDiffSeconds / 60);
    const aheadMin = Math.max(0, totalDiffSeconds / 60);
    const count = monthEntries.length;
    const scope = `logged day${count > 1 ? 's' : ''} in ${monthName}`;

    if (backlogMin > 0.5) {
      summary.classList.add('short');
      summary.innerHTML = `Across <b>${count}</b> ${scope}, you${isCurrent ? "'re running" : ' ran'} a total backlog of <b>${formatMinSec(backlogMin)}</b>.`;
      if (isCurrent) {
        syncLogBtn.style.display = 'block';
        syncLogBtn.textContent = '🔄️ Sync to Running Late Balance';
      }
    } else if (aheadMin > 0.5) {
      summary.classList.add('clear');
      const aheadStr = formatMinSec(aheadMin);
      const lead = `Across <b>${count}</b> ${scope}, you${isCurrent ? "'re" : ' finished'} ahead by <b>${aheadStr}</b>.`;
      if (aheadMin >= 480) {
        summary.innerHTML = `${lead} That's not "ahead of schedule", that's an entire extra shift you apparently didn't need. Go outside. Touch grass. You've earned it.`;
      } else if (aheadMin >= 240) {
        summary.innerHTML = `${lead} Either you're incredibly efficient or you've secretly been cloning yourself.`;
      } else {
        summary.innerHTML = `${lead} No backlog, nice work!${isCurrent ? " You've earned an early departure today." : ''}`;
      }
      if (isCurrent) {
        syncEarlyLogBtn.style.display = 'block';
        syncEarlyLogBtn.textContent = `🌇 Plan an early Departure (${formatMinSec(aheadMin)})`;
      }
    } else {
      summary.classList.add('clear');
      summary.innerHTML = `Across <b>${count}</b> ${scope}, you${isCurrent ? "'re" : ' were'} exactly on target. No backlog.`;
    }
  }

  logTarget.addEventListener('input', () => clampField(logTarget, MAX_TARGET_HOURS));

  enableArrowKeyStep(logTarget, 0, MAX_TARGET_HOURS);

  // Reset clears the Log a Day input fields and leaves edit mode
  document.getElementById('logResetBtn').addEventListener('click', () => {
    cancelEditLogEntry();
    logTarget.value = '8';
  });

  // Leave only changes the day's mark; no hours are logged
  function markLeaveFromLog(date, type) {
    const before = markOf(date);
    setMark(date, type);
    saveMarks();
    setLogType('worked');
    logDateInput.value = '';
    const [dy, dm] = date.split('-').map(Number);
    calendarYear = dy;
    calendarMonth = dm - 1;
    followMonthInMyMonth(dy, dm - 1);
    renderLogList();
    renderMyMonth();
    toast(`🌴 ${dmy(date)}: ${LEAVE_LABEL[type] || (type === 'holiday' ? 'Holiday' : 'Unpaid leave')} added`, () => {
      setMark(date, before);
      saveMarks();
      renderLogList();
      renderMyMonth();
      toast('↩️ Leave removed');
    });
  }

  addLogEntryBtn.addEventListener('click', () => {
    if (logType.value === 'unpaid' && logDuration.value.trim()) setLogType('worked'); // hours filled in by code, not typed
    const parsed = parseDurationText(logDuration.value);
    const target = parseInt(logTarget.value, 10) || 0;
    const date = logDateInput.value || null;
    const leaveType = logType.value;
    const wasEditing = logEditingId !== null;
    let toastMsg = '';

    const fullDayLeave = leaveType === 'paid' || leaveType === 'unpaid';
    // Editing a logged day into full-day leave replaces its hours with that leave
    if (wasEditing && fullDayLeave) {
      const entry = logEntries.find(e => e.id === logEditingId);
      if (!date) { flashInvalid(logDateInput); logDateInput.focus(); return; }
      if (logEntries.some(e => e.date === date && e.id !== logEditingId)) {
        flashInvalid(logDateInput);
        toast(`${dmy(date)} already has logged hours. Delete that entry first, or pick Half day.`);
        return;
      }
      const prevMark = markOf(date);
      logEntries = logEntries.filter(e => e.id !== logEditingId);
      cancelEditLogEntry();
      setMark(date, leaveType === 'paid' ? 'paid' : null);
      saveMarks();
      saveLogEntries();
      const [dy, dm] = date.split('-').map(Number);
      calendarYear = dy;
      calendarMonth = dm - 1;
      followMonthInMyMonth(dy, dm - 1);
      renderLogList();
      calculateLog();
      renderMyMonth();
      toast(`🌴 ${dmy(date)}: ${leaveType === 'paid' ? 'Paid leave' : 'Unpaid leave'} replaces the logged hours`, () => {
        setMark(date, prevMark);
        saveMarks();
        if (entry) restoreLogEntries([entry]);
        toast('↩️ Entry restored');
      });
      return;
    }
    const markOnly = !wasEditing && (fullDayLeave || (leaveType !== 'worked' && !logDuration.value.trim()));
    if (markOnly) {
      if (!date) { flashInvalid(logDateInput); logDateInput.focus(); return; }
      if (fullDayLeave && logEntries.some(e => e.date === date)) {
        flashInvalid(logDateInput);
        toast(`${dmy(date)} already has logged hours. Delete that entry first, or pick Half day.`);
        return;
      }
      markLeaveFromLog(date, leaveType);
      return;
    }

    if (!parsed) {
      flashInvalid(logDuration);
      return;
    }
    if (!date) {
      flashInvalid(logDateInput);
      logDateInput.focus();
      return;
    }

    if (logEditingId !== null) {
      const entry = logEntries.find(e => e.id === logEditingId);
      if (entry) {
        entry.hh = parsed.hh; entry.mm = parsed.mm; entry.ss = parsed.ss; entry.target = target; entry.date = date;
      }
      cancelEditLogEntry();
      toastMsg = `✏️ Entry for ${dmy(date)} updated`;
    } else {
      const existing = logEntries.find(e => e.date === date);

      if (existing) {
        const totalSeconds = Math.min(MAX_CLOCKED_SECONDS, (existing.hh * 3600 + existing.mm * 60 + existing.ss) + (parsed.hh * 3600 + parsed.mm * 60 + parsed.ss));
        existing.hh = Math.floor(totalSeconds / 3600);
        existing.mm = Math.floor((totalSeconds % 3600) / 60);
        existing.ss = totalSeconds % 60;
        existing.target = target;
        flashSuccess(logDuration);
        toastMsg = `➕ Added to ${dmy(date)}`;
      } else {
        logEntryCount++;
        logEntries.push({ id: logEntryCount, hh: parsed.hh, mm: parsed.mm, ss: parsed.ss, target, date });
        toastMsg = `✅ Day ${dmy(date)} added`;
      }

      logDuration.value = '';
      logDateInput.value = '';
      logDuration.focus();
    }

    if (leaveType === 'holiday' || LEAVE_LABEL[leaveType]) { setMark(date, leaveType); saveMarks(); toastMsg += ` · ${LEAVE_LABEL[leaveType] || 'Holiday'}`; renderMyMonth(); }
    else if (markOf(date) && (wasEditing || LEAVE_LABEL[markOf(date)])) { setMark(date, null); saveMarks(); renderMyMonth(); } // now a working day: drop its leave mark
    setLogType('worked');
    if (date === shiftDayISO()) endShiftFromLog(); // logging the shift's day ends the running shift
    const [dy, dm] = date.split('-').map(Number);
    calendarYear = dy;
    calendarMonth = dm - 1;
    followMonthInMyMonth(dy, dm - 1);
    renderLogList();
    calculateLog();
    saveLogEntries();
    toast(toastMsg);
  });

  syncLogBtn.addEventListener('click', () => {
    if (logSyncMode !== 'backlog') return;
    const backlogMin = Math.max(0, -getLogDiffSeconds() / 60);
    switchView('overview');
    setLateOpen(true);
    el.lateMinutes.value = Math.max(1, Math.round(backlogMin));
    calculate();
    toast('⏰ Running late balance added to Shift Details');
  });

  syncEarlyLogBtn.addEventListener('click', () => {
    if (logSyncMode !== 'ahead') return;

    const aheadMin = Math.max(0, getLogDiffSeconds() / 60);

    if (!state.clockOutDate) {
      calculate();
    }
    if (!state.clockOutDate) return;
    switchView('overview');

    const suggestedDate = new Date(state.clockOutDate.getTime());
    suggestedDate.setMinutes(suggestedDate.getMinutes() - aheadMin);
    const suggestedTime = `${pad(suggestedDate.getHours())}:${pad(suggestedDate.getMinutes())}`;

    if (earlyPlannerBody.style.display !== 'block') {
      addEarlyPlanBtn.click();
    }
    el.earlyTime.value = suggestedTime;
    calculateEarlyPlan();
  });

  // Chip: behind -> fill Running Late Balance, ahead -> plan an early departure
  // (the same actions as the Daily Log sync buttons); on target -> open the log.
  document.getElementById('logChip').addEventListener('click', () => {
    if (logSyncMode === 'backlog') {
      syncLogBtn.click();
    } else if (logSyncMode === 'ahead') {
      if (!state.clockOutDate) calculate();
      if (state.clockOutDate) document.getElementById('syncEarlyLogBtn').click();
      else el.clockIn.focus(); // needs a clock-in time to plan from
    } else {
      switchView('log');
    }
  });

  // ========================================================================
  // 6. CALENDAR VIEW
  // Month grid with per-day status and live progress for today.
  // ========================================================================

  let calLiveProgress = null; // 0-100 while today's shift is active, else null
  let calTodayCell = null; // cached today's cell (re-queried when the calendar re-renders)
  const calendarPrevBtn = document.getElementById('calendarPrevBtn');
  const calendarNextBtn = document.getElementById('calendarNextBtn');
  const calendarMonthLabel = document.getElementById('calendarMonthLabel');
  const calendarGrid = document.getElementById('calendarGrid');
  let calendarYear = null;
  let calendarMonth = null;

  // My Month shows the same month the Daily Log just landed on (null = current month).
  function followMonthInMyMonth(y, m) {
    const now = new Date();
    meMonthKey = y === now.getFullYear() && m === now.getMonth() ? null : `${y}-${pad(m + 1)}`;
  }

  // Re-draws table + calendar after the log changes. 'current' goes to this month (first load, month
  // rollover); 'latest' goes to the newest dated entry's month (bulk import).
  function refreshCalendar(mode) {
    if (mode === 'latest') { setCalendarToLatestEntryMonth(); followMonthInMyMonth(calendarYear, calendarMonth); }
    else if (mode === 'current' || calendarYear === null) {
      calendarYear = new Date().getFullYear();
      calendarMonth = new Date().getMonth();
      followMonthInMyMonth(calendarYear, calendarMonth);
    }
    renderLogList();
  }

  function getEntryStatus(entry) {
    const clockedSeconds = entry.hh * 3600 + entry.mm * 60 + entry.ss;
    const targetSeconds = entry.target * 3600;
    return clockedSeconds >= targetSeconds ? 'ahead' : 'short';
  }

  function setCalendarToLatestEntryMonth() {
    const dated = logEntries.filter(e => e.date).sort((a, b) => a.date.localeCompare(b.date));
    let refDate = new Date();
    if (dated.length > 0) {
      const latest = dated[dated.length - 1].date.split('-').map(Number);
      refDate = new Date(latest[0], latest[1] - 1, latest[2]);
    }
    calendarYear = refDate.getFullYear();
    calendarMonth = refDate.getMonth();
  }

  // Today's row in the List view: same live fill as today's cell in the grid, plus the progress in its status text
  function applyCalendarListLive() {
    const row = document.querySelector('#calendarList .cal-row.today');
    if (!row) return;
    const st = row.querySelector('.cal-st');
    if (calLiveProgress === null) {
      if (row.classList.contains('live')) {
        row.classList.remove('live', 'live-done');
        row.style.removeProperty('--live-pct');
        if (row._baseTitle !== undefined) row.title = row._baseTitle;
        if (st && row._baseLabel !== undefined) { st.textContent = row._baseLabel; st.className = row._baseStCls; }
      }
      return;
    }
    if (row._baseTitle === undefined) { row._baseTitle = row.title; row._baseLabel = st ? st.textContent : ''; row._baseStCls = st ? st.className : ''; }
    row.classList.add('live');
    row.classList.toggle('live-done', calLiveProgress >= 100);
    row.style.setProperty('--live-pct', calLiveProgress.toFixed(2) + '%');
    const t = `Today: ${Math.floor(calLiveProgress)}% of shift done.`;
    if (row.title !== t) row.title = t;
    // Only a day with nothing logged yet gets the progress wording; a logged day keeps "Present"
    if (st && row._baseStCls.includes('pending')) {
      const label = calLiveProgress >= 100 ? 'Shift complete · 100%' : `In progress · ${Math.floor(calLiveProgress)}%`;
      if (st.textContent !== label) st.textContent = label;
    }
  }

  function applyCalendarLive() {
    applyCalendarListLive();
    if (!calTodayCell || !calTodayCell.isConnected) calTodayCell = document.querySelector('#calendarGrid .calendar-cell.today');
    const cell = calTodayCell;
    if (!cell) return;
    if (calLiveProgress === null) {
      if (cell.classList.contains('live')) {
        cell.classList.remove('live', 'live-done');
        cell.style.removeProperty('--live-pct');
        if (cell._baseTitle !== undefined) cell.title = cell._baseTitle;
      }
      return;
    }
    if (cell._baseTitle === undefined) cell._baseTitle = cell.title;
    cell.classList.add('live');
    cell.classList.toggle('live-done', calLiveProgress >= 100);
    cell.style.setProperty('--live-pct', calLiveProgress.toFixed(2) + '%');
    const t = `Today: ${Math.floor(calLiveProgress)}% of shift done. ${cell._baseTitle}`;
    if (cell.title !== t) cell.title = t;
  }

  let calendarSig = '';
  // What a calendar day is, shared by the grid and the list so they always agree
  function calendarDayKind(iso, dow, entry, todayISO, firstLoggedISO) {
    if (entry) return 'entry';
    if (holidays.has(iso)) return 'holiday';
    if (leaveDays.has(iso)) return 'leave';
    // Past working days with nothing logged are unpaid leave, but only from the first logged day on
    if (firstLoggedISO && iso >= firstLoggedISO && iso < todayISO && !isWeeklyOffDay(dow)) return 'absent';
    return 'none';
  }
  let calView = 'grid';
  try { if (localStorage.getItem('cmoCalView') === 'list') calView = 'list'; } catch (e) { /* storage unavailable: grid */ }
  const calendarViewPanel = document.getElementById('calendarViewPanel'), calendarList = document.getElementById('calendarList');
  const calViewGridBtn = document.getElementById('calViewGrid'), calViewListBtn = document.getElementById('calViewList');
  function syncCalViewToggle() {
    calendarViewPanel.classList.toggle('mode-list', calView === 'list');
    calViewGridBtn.setAttribute('aria-pressed', String(calView === 'grid'));
    calViewListBtn.setAttribute('aria-pressed', String(calView === 'list'));
  }
  function setCalView(mode) {
    if (mode === calView) return;
    calView = mode;
    try { localStorage.setItem('cmoCalView', calView); } catch (e) { /* storage unavailable */ }
    syncCalViewToggle();
    calendarSig = ''; // force a redraw so the list is built (or dropped)
    renderCalendar();
  }
  calViewGridBtn.addEventListener('click', () => setCalView('grid'));
  calViewListBtn.addEventListener('click', () => setCalView('list'));
  syncCalViewToggle();
  // One click handler for the whole grid: edit the day's entry, or start a new one for that day
  function onCalendarDayClick(iso) {
    let entry = null;
    for (let i = logEntries.length - 1; i >= 0; i--) if (logEntries[i].date === iso) { entry = logEntries[i]; break; }
    if (entry) {
      startEditLogEntry(entry.id);
    } else {
      cancelEditLogEntry();
      logDateInput.value = iso;
      logDuration.value = '';
      const mark = markOf(iso);
      const now = new Date();
      const todayISO = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      const firstLoggedISO = logEntries.filter(e => e.date).map(e => e.date).sort()[0] || null;
      const [cy, cm, cd] = iso.split('-').map(Number);
      const unpaid = calendarDayKind(iso, new Date(cy, cm - 1, cd).getDay(), null, todayISO, firstLoggedISO) === 'absent';
      setLogType(mark || (unpaid ? 'unpaid' : 'worked'));
      logDuration.focus();
    }
  }
  calendarGrid.addEventListener('click', e => {
    const cell = e.target.closest('.calendar-cell[data-iso]');
    if (cell) onCalendarDayClick(cell.dataset.iso);
  });
  calendarList.addEventListener('click', e => {
    const row = e.target.closest('.cal-row[data-iso]');
    if (row) onCalendarDayClick(row.dataset.iso);
  });

  function renderCalendar() {
    const entriesByDate = {};
    logEntries.forEach(e => {
      if (e.date) entriesByDate[e.date] = e;
    });

    const firstOfMonth = new Date(calendarYear, calendarMonth, 1);
    const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const startWeekday = firstOfMonth.getDay();

    calendarMonthLabel.textContent = firstOfMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

    const today = new Date();
    const todayISO = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    // Past working days with nothing logged are unpaid leave, but only from the first logged day on
    // (earlier days are from before the log was kept)
    const firstLoggedISO = Object.keys(entriesByDate).sort()[0] || null;

    // Rebuild only when something drawn here changed (several callers re-render after every edit)
    const monthPrefix = `${calendarYear}-${pad(calendarMonth + 1)}-`;
    const sig = [
      calendarYear, calendarMonth, todayISO, firstLoggedISO, calView,
      logEntries.filter(e => e.date && e.date.startsWith(monthPrefix)).map(e => `${e.id}:${e.date}:${e.hh}:${e.mm}:${e.ss}:${e.target}`).join(','),
      [...holidays].filter(d => d.startsWith(monthPrefix)).sort().join(','),
      [...leaveDays].filter(([d]) => d.startsWith(monthPrefix)).sort().join(',')
    ].join('|');
    if (sig === calendarSig && calendarGrid.firstChild) { applyCalendarLive(); return; }
    calendarSig = sig;

    calendarGrid.innerHTML = '';

    for (let i = 0; i < startWeekday; i++) {
      const empty = document.createElement('div');
      empty.className = 'calendar-cell empty';
      calendarGrid.appendChild(empty);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${calendarYear}-${pad(calendarMonth + 1)}-${pad(day)}`;
      const cell = document.createElement('div');
      cell.className = 'calendar-cell';
      if (iso === todayISO) cell.classList.add('today');

      const entry = entriesByDate[iso];
      const kind = calendarDayKind(iso, new Date(calendarYear, calendarMonth, day).getDay(), entry, todayISO, firstLoggedISO);
      let hoursHtml = '';
      if (entry) {
        cell.classList.add('has-entry', getEntryStatus(entry));
        cell.title = `${pad(entry.hh)}:${pad(entry.mm)}:${pad(entry.ss)} logged (target ${entry.target}h). Click to edit.`;
        hoursHtml = `<span class="cal-day-hours">${formatCellHours(entry)}</span>`;
        const half = leaveDays.get(iso);
        if (half === 'paidHalf' || half === 'unpaidHalf') hoursHtml += `<span class="cal-half-badge ${half === 'paidHalf' ? 'paid' : 'unpaid'}" title="${LEAVE_LABEL[half]}">½</span>`;
      } else if (kind === 'holiday') {
        cell.classList.add('is-holiday');
        cell.title = 'Holiday. Click to add an entry for this day';
        hoursHtml = '<span class="cal-day-hours cal-day-tag">Holiday</span>';
      } else if (kind === 'leave') {
        cell.classList.add(leaveDays.get(iso) === 'paidHalf' ? 'is-half-paid' : leaveDays.get(iso) === 'unpaidHalf' ? 'is-half-unpaid' : 'is-leave');
        cell.title = `${LEAVE_LABEL[leaveDays.get(iso)]}. Click to edit this day`;
        hoursHtml = `<span class="cal-day-hours cal-day-tag">${{ paid: 'Paid leave', paidHalf: '½ paid', unpaidHalf: '½ unpaid' }[leaveDays.get(iso)]}</span>`;
      } else if (kind === 'absent') {
        cell.classList.add('is-absent');
        cell.title = 'Unpaid leave (nothing logged). Click to add an entry for this day';
        hoursHtml = '<span class="cal-day-hours cal-day-tag">Unpaid</span>';
      } else {
        cell.title = 'Click to add an entry for this day';
      }

      cell.dataset.iso = iso;
      cell.innerHTML = `<span class="cal-day-num">${day}</span>${hoursHtml}`;
      calendarGrid.appendChild(cell);
    }
    if (calView === 'list') renderCalendarList(entriesByDate, todayISO, firstLoggedISO, daysInMonth, monthPrefix);
    else calendarList.textContent = '';
    applyCalendarLive();
  }

  // Day list (newest first), laid out like the Table View with a Status column
  function renderCalendarList(entriesByDate, todayISO, firstLoggedISO, daysInMonth, monthPrefix) {
    let last = 0; // nothing to list for a month that hasn't started
    if (`${monthPrefix}01` <= todayISO) last = todayISO.startsWith(monthPrefix) ? parseInt(todayISO.slice(8), 10) : daysInMonth;
    if (!last) { calendarList.innerHTML = '<div class="cal-list-empty">Nothing to show for this month yet.</div>'; return; }
    const rows = ['<div class="log-list-header"><span>Day</span><span>Status</span><span>Clocked</span><span>Log</span></div>'];
    for (let day = last; day >= 1; day--) {
      const iso = `${monthPrefix}${pad(day)}`;
      const d = new Date(calendarYear, calendarMonth, day);
      const entry = entriesByDate[iso];
      const kind = calendarDayKind(iso, d.getDay(), entry, todayISO, firstLoggedISO);
      let status, label, clocked = '–', diff = '–', clockedCls = ' none', diffCls = ' none';
      if (kind === 'entry') {
        const diffSec = entry.hh * 3600 + entry.mm * 60 + entry.ss - entry.target * 3600;
        status = 'present'; label = holidays.has(iso) ? 'Present · Holiday' : leaveDays.get(iso) === 'paidHalf' || leaveDays.get(iso) === 'unpaidHalf' ? `Present · ${LEAVE_LABEL[leaveDays.get(iso)]}` : 'Present';
        clocked = `${pad(entry.hh)}:${pad(entry.mm)}:${pad(entry.ss)}`; clockedCls = '';
        diff = formatDiffMinSec(diffSec); diffCls = ' ' + (diffSec < 0 ? 'short' : diffSec > 0 ? 'ahead' : 'exact');
      } else if (kind === 'holiday') { status = 'holiday'; label = 'Holiday'; }
      else if (kind === 'leave') { const t = leaveDays.get(iso); status = t === 'paidHalf' ? 'half-paid' : t === 'unpaidHalf' ? 'half-unpaid' : 'leave'; label = LEAVE_LABEL[t]; }
      else if (kind === 'absent') { status = 'absent'; label = 'Unpaid leave'; }
      else if (isWeeklyOffDay(d.getDay())) { status = 'off'; label = 'Weekly off'; }
      else if (iso === todayISO) { status = 'pending'; label = 'Not logged yet'; }
      else { status = 'none'; label = 'No entry'; }
      const weekday = d.toLocaleDateString(undefined, { weekday: 'short' });
      rows.push(`<button class="log-row cal-row${iso === todayISO ? ' today' : ''}" type="button" data-iso="${iso}">` +
        `<span class="log-day">${pad(day)}</span><span class="cal-state"><span class="cal-wd">${weekday}</span><span class="cal-st ${status}">${label}</span></span>` +
        `<span class="log-clocked${clockedCls}">${clocked}</span><span class="log-diff${diffCls}">${diff}</span></button>`);
    }
    calendarList.innerHTML = rows.join('');
  }

  calendarPrevBtn.addEventListener('click', () => {
    calendarMonth--;
    if (calendarMonth < 0) { calendarMonth = 11; calendarYear--; }
    renderLogList();
  });

  calendarNextBtn.addEventListener('click', () => {
    calendarMonth++;
    if (calendarMonth > 11) { calendarMonth = 0; calendarYear++; }
    renderLogList();
  });

  // ========================================================================
  // 7. BULK IMPORT & COPY LOG
  // Pasted lines, attendance Excel files (lazy-loaded reader), copy log.
  // ========================================================================

  const logCopyBtn = document.getElementById('logCopyBtn');
  const logBulkArea = document.getElementById('logBulkArea');
  const logBulkImportBtn = document.getElementById('logBulkImportBtn');
  const logBulkFeedback = document.getElementById('logBulkFeedback');
  const logBulkUploadBtn = document.getElementById('logBulkUploadBtn');
  const logBulkFileInput = document.getElementById('logBulkFileInput');
  const logBulkEmployeeSelect = document.getElementById('logBulkEmployeeSelect');
  const UPLOAD_LABEL = '📎 Upload Attendance Excel(s) (.xlsx)';
  let uploadedSheets = []; // one { header, rows: [[name, ...cells], ...] } per attendance sheet, across all uploaded files
  let uploadedEmployeeName = ''; // the name on the selected sheet row, saved when you import
  let uploadedHolidays = []; // holidays spotted in the sheet, saved when you import
  let uploadedToday = null; // today's clock-in + breaks from a punch-style sheet, applied to Shift Details when you import
  // Open / close the card (same pattern as the Departure Planner); closing also empties it
  const openBulkBtn = document.getElementById('openBulkBtn');
  const closeBulkBtn = document.getElementById('closeBulkBtn');
  const bulkImportBody = document.getElementById('bulkImportBody');
  const readFileBuffer = file => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => resolve(e.target.result);
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
  const nameKeyOf = v => String(v || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const secToInputTime = sec => `${pad(Math.floor(sec / 3600) % 24)}:${pad(Math.floor((sec % 3600) / 60))}`;
  const secToClockText = sec => { const h = Math.floor(sec / 3600) % 24; return `${h % 12 || 12}:${pad(Math.floor((sec % 3600) / 60))} ${h < 12 ? 'AM' : 'PM'}`; };

  // Spots holidays in an uploaded attendance sheet: a "holiday" marker in your own
  // row, or a day of a normally-worked weekday (before the sheet's last filled-in
  // day) on which nobody among 3+ people has hours. Weekdays nobody ever works in
  // the sheet (e.g. Sundays) are weekly offs, not holidays.
  function detectSheetHolidays(header, rows, ownRow) {
    const hasTime = c => /^\d{1,2}:\d{2}/.test(String(c === undefined || c === null ? '' : c).trim());
    const columns = [];
    for (let col = 1; col < header.length; col++) {
      const date = parseDateSegment(String(header[col] || '').trim());
      if (!date) continue;
      const { y, m, d } = dateParts(date);
      columns.push({ col, date, wd: new Date(y, m - 1, d).getDay(), worked: rows.some(r => hasTime(r[col])) });
    }
    let lastData = '';
    const weekdayWorked = [false, false, false, false, false, false, false];
    columns.forEach(c => { if (c.worked) { weekdayWorked[c.wd] = true; if (c.date > lastData) lastData = c.date; } });
    const found = [];
    columns.forEach(({ col, date, wd, worked }) => {
      const ownCell = String(ownRow[col] === undefined || ownRow[col] === null ? '' : ownRow[col]).trim();
      const marked = !hasTime(ownCell) && /^(h|hol|ph|fh|nh|gh)$|holiday|festival/i.test(ownCell);
      const everyoneOff = rows.length >= 3 && !worked && date <= lastData && weekdayWorked[wd] && !isWeeklyOffDay(wd);
      if (marked || everyoneOff) found.push(date);
    });
    return found;
  }

  function setBulkOpen(open) {
    bulkImportBody.style.display = open ? 'block' : 'none';
    if (open) bulkImportBody.classList.add('reveal');
    openBulkBtn.style.display = open ? 'none' : '';
    closeBulkBtn.style.display = open ? 'inline-block' : 'none';
  }

  // Empties the Bulk Import card
  function resetBulkImport() {
    logBulkArea.value = '';
    logBulkFeedback.textContent = '';
    logBulkUploadBtn.textContent = UPLOAD_LABEL;
    logBulkUploadBtn.classList.remove('loaded');
    logBulkEmployeeSelect.style.display = 'none';
    logBulkEmployeeSelect.innerHTML = '';
    logBulkFileInput.value = '';
    uploadedSheets = [];
    uploadedEmployeeName = '';
    uploadedHolidays = [];
    uploadedToday = null;
  }

  function ensureXlsx() {
    if (typeof XLSX !== 'undefined') return Promise.resolve(true);
    if (!xlsxPromise) {
      xlsxPromise = new Promise(resolve => {
        const tag = document.createElement('script');
        tag.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
        tag.onload = () => resolve(true);
        tag.onerror = () => { xlsxPromise = null; resolve(false); };
        document.head.appendChild(tag);
      });
    }
    return xlsxPromise;
  }

  // ("Attendance Sheet of <name>" | Clock In | Clock Out | Status | ...). A day can have
  // several rows (the gaps between them are the breaks).
  function punchCellToIsoDate(v) {
    if (typeof v === 'number' && v > 20000) {
      const d = XLSX.SSF.parse_date_code(v);
      return d ? `${d.y}-${pad(d.m)}-${pad(d.d)}` : null;
    }
    const t = String(v === undefined || v === null ? '' : v).trim().replace(/\//g, '-');
    return t ? parseDateSegment(t) : null;
  }

  function punchCellToSeconds(v) {
    if (typeof v === 'number') return Math.round((v % 1) * 86400);
    const m = String(v === undefined || v === null ? '' : v).trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]m)?$/i);
    if (!m) return null;
    let h = parseInt(m[1], 10);
    const ap = (m[4] || '').toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    return h * 3600 + parseInt(m[2], 10) * 60 + (m[3] ? parseInt(m[3], 10) : 0);
  }

  function parsePunchSheet(ws, grid, fileName) {
    const header = grid[0];
    if (!/clock\s*-?\s*in/i.test(String(header[1] || '')) || !/clock\s*-?\s*out/i.test(String(header[2] || ''))) return null;
    const raw = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
    const days = new Map();
    raw.slice(1).forEach(row => {
      const iso = punchCellToIsoDate(row[0]);
      if (!iso) return;
      const day = days.get(iso) || { sessions: [], status: '' };
      days.set(iso, day);
      const status = String(row[3] || '').trim();
      if (!day.status && status) day.status = status;
      const inSec = punchCellToSeconds(row[1]);
      if (inSec === null) return;
      let outSec = punchCellToSeconds(row[2]);
      if (outSec !== null && outSec < inSec) outSec += 86400; // clocked out after midnight
      day.sessions.push({ inSec, outSec });
    });
    if (!days.size) return null;
    const m = String(header[0] || '').match(/attendance sheet of\s+(.+?)\s*(?:_|\bfrom\b|$)/i);
    const name = (m ? m[1] : String(fileName || '').replace(/\.[^.]+$/, '')).trim() || 'Me';
    return { header: [], rows: [], punchDays: days, name };
  }

  // Total hours per day (closed clock-in/out pairs added up). Today's sheet rows also give
  // the clock-in time and the breaks (the gaps between one clock-out and the next clock-in).
  function collectPunchDays(sheet, targetHoursVal) {
    const out = { lines: new Map(), holidays: [], today: null, skipped: 0 };
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    sheet.punchDays.forEach((day, iso) => {
      const sessions = day.sessions.slice().sort((a, b) => a.inSec - b.inSec);
      if (!sessions.length) {
        const { y, m, d } = dateParts(iso);
        if (/holiday|festival/i.test(day.status) && !isWeeklyOffDay(new Date(y, m - 1, d).getDay())) out.holidays.push(iso);
        else out.skipped++;
        return;
      }
      const open = sessions.some(x => x.outSec === null);
      const totalSec = Math.min(MAX_CLOCKED_SECONDS, sessions.reduce((sum, x) => sum + (x.outSec === null ? 0 : x.outSec - x.inSec), 0));
      if (iso === todayIso) {
        const breaks = [];
        for (let i = 1; i < sessions.length; i++) {
          const prev = sessions[i - 1];
          if (prev.outSec !== null && sessions[i].inSec > prev.outSec) breaks.push({ start: secToInputTime(prev.outSec), end: secToInputTime(sessions[i].inSec), sec: sessions[i].inSec - prev.outSec });
        }
        out.today = { clockIn: secToInputTime(sessions[0].inSec), clockInText: secToClockText(sessions[0].inSec), breaks, open, totalSec };
        if (open) return; // still clocked in, so the day isn't finished and isn't logged yet
      }
      if (totalSec <= 0) { out.skipped++; return; }
      const [y, mo, d] = iso.split('-');
      out.lines.set(iso, `${Math.floor(totalSec / 3600)}h ${Math.floor((totalSec % 3600) / 60)}m ${totalSec % 60}s, ${targetHoursVal}, ${d}-${mo}-${y}`);
    });
    return out;
  }

  function loadEmployeeRowIntoTextarea(nameKey, unreadable) {
    if (!uploadedSheets.length) return;
    const targetHoursVal = Math.floor(getTargetHours()) || 8;

    const byDate = new Map(); // a date that appears in more than one sheet is only imported once
    const holidaysFound = new Set();
    let skippedDays = 0, sheetsWithYou = 0, fullName = '';

    uploadedToday = null;
    uploadedSheets.forEach(sheet => {
      const { header, rows } = sheet;
      if (sheet.punchDays) {
        if (nameKeyOf(sheet.name) !== nameKey) return;
        sheetsWithYou++;
        fullName = fullName || sheet.name;
        const found = collectPunchDays(sheet, targetHoursVal);
        found.lines.forEach((line, iso) => byDate.set(iso, line));
        found.holidays.forEach(d => holidaysFound.add(d));
        skippedDays += found.skipped;
        if (found.today) uploadedToday = found.today;
        return;
      }
      const row = rows.find(r => nameKeyOf(r[0]) === nameKey);
      if (!row) return;
      sheetsWithYou++;
      fullName = fullName || String(row[0]).trim();

      for (let col = 1; col < header.length; col++) {
        const headerLabel = String(header[col] || '').trim();
        if (/^total$/i.test(headerLabel)) continue;

        const cellRaw = row[col];
        const cell = (cellRaw === undefined || cellRaw === null) ? '' : String(cellRaw).trim();
        if (!cell || /^nan$/i.test(cell)) continue;

        const timeMatch = cell.match(/^(\d{1,2}):(\d{2})/);
        if (!timeMatch) {
          skippedDays++;
          continue;
        }

        const hh = parseInt(timeMatch[1], 10);
        const mm = parseInt(timeMatch[2], 10);
        byDate.set(parseDateSegment(headerLabel) || headerLabel, `${hh}h ${mm}m 0s, ${targetHoursVal}, ${headerLabel}`);
      }
      detectSheetHolidays(header, rows, row).forEach(d => holidaysFound.add(d));
    });

    const lines = [...byDate.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, line]) => line);
    logBulkArea.value = lines.join('\n');
    logBulkFeedback.className = 'log-paste-feedback success';

    uploadedEmployeeName = fullName;
    uploadedHolidays = [...holidaysFound].sort();
    const firstName = fullName.split(/\s+/)[0] || '';
    const greeting = firstName ? `Hey ${firstName}! ` : '';
    const sheetNote = uploadedSheets.length > 1 ? ` across ${uploadedSheets.length} sheets` : '';
    const skippedNote = skippedDays ? ` (skipped ${skippedDays} holiday/absent/blank day${skippedDays === 1 ? '' : 's'}, no worries, those don't count)` : '';

    const holidayNote = uploadedHolidays.length
      ? ` Also spotted ${uploadedHolidays.length} holiday${uploadedHolidays.length === 1 ? '' : 's'} (${uploadedHolidays.map(d => fmtDay(d)).join(', ')}), which will be added to Overview.`
      : '';

    let todayNote = '';
    if (uploadedToday) {
      const t = uploadedToday;
      const brk = t.breaks.length ? ` and ${t.breaks.length} break${t.breaks.length === 1 ? '' : 's'} (${t.breaks.map(b => `${b.start}–${b.end}`).join(', ')})` : '';
      todayNote = ` Today's data: clock-in ${t.clockInText}${brk} will be set in Shift Details` +
        (t.open ? ` (${Math.floor(t.totalSec / 3600)}h ${Math.floor((t.totalSec % 3600) / 60)}m so far; today isn't added to the log until you've clocked out).` : '.');
    }

    const missingNote = sheetsWithYou < uploadedSheets.length ? ` You're not in ${uploadedSheets.length - sheetsWithYou} of the sheets.` : '';
    const unreadableNote = unreadable && unreadable.length ? ` Couldn't read: ${unreadable.join(', ')}.` : '';

    logBulkFeedback.textContent = `${greeting}found ${lines.length} working day${lines.length === 1 ? '' : 's'} for you${sheetNote}${skippedNote}.${holidayNote}${todayNote}${missingNote}${unreadableNote} Take a quick look above, then hit Import when you're ready.`;
  }

  function parseBulkLine(line) {
    const clean = line.trim();
    if (!clean) return null;
    if (/day/i.test(clean) && /clocked/i.test(clean)) return null;

    // Split off the target: the last comma/tab-separated token
    const segments = clean.split(/\t|,/).map(s => s.trim()).filter(s => s !== '');
    if (segments.length < 1) return null;

    const durationPart = segments[0];
    const hMatch = durationPart.match(/(\d+)\s*h/i);
    const mMatch = durationPart.match(/(\d+)\s*m(?!s)/i);
    const sMatch = durationPart.match(/(\d+)\s*s/i);

    if (!hMatch && !mMatch && !sMatch) return null;

    const hh = hMatch ? parseInt(hMatch[1], 10) : 0;
    const mm = mMatch ? parseInt(mMatch[1], 10) : 0;
    const ss = sMatch ? parseInt(sMatch[1], 10) : 0;
    if (!withinDayCap(hh, mm, ss)) return null;

    let target = 8;
    let date = null;
    for (let i = 1; i < segments.length; i++) {
      const seg = segments[i];
      const parsedDate = parseDateSegment(seg);
      if (parsedDate) {
        date = parsedDate;
        continue;
      }
      const n = parseInt(seg, 10);
      if (!isNaN(n) && /^-?\d{1,2}$/.test(seg)) target = Math.min(n, MAX_TARGET_HOURS);
    }

    return { hh, mm, ss, target, date };
  }

  logCopyBtn.addEventListener('click', () => {
    if (logEntries.length === 0) {
      logCopyBtn.textContent = 'Nothing to copy';
      setTimeout(() => { logCopyBtn.textContent = '📄 Copy Log'; }, 1500);
      return;
    }
    const lines = logEntries.map(entry => {
      const parts = [];
      if (entry.hh > 0) parts.push(`${entry.hh}h`);
      parts.push(`${entry.mm}m`);
      parts.push(`${entry.ss}s`);
      let line = `${parts.join(' ')}, ${entry.target}`;
      if (entry.date) {
        // Stored as YYYY-MM-DD; output as dd-mm-yyyy to match the bulk
        // import format so a copied log can be pasted straight back in.
        const [y, m, d] = entry.date.split('-');
        line += `, ${d}-${m}-${y}`;
      }
      return line;
    });
    const text = lines.join('\n');

    const showCopied = () => {
      logCopyBtn.textContent = '✅ Copied';
      toast('📄 Log copied to the clipboard');
      logCopyBtn.classList.add('copied');
      setTimeout(() => {
        logCopyBtn.textContent = '📄 Copy Log';
        logCopyBtn.classList.remove('copied');
      }, 1500);
    };

    // No clipboard access: put the log in the Bulk Import box so it can be copied by hand
    const showInBulkBox = () => {
      setBulkOpen(true);
      logBulkArea.value = text;
      logBulkFeedback.className = 'log-paste-feedback success';
      logBulkFeedback.textContent = 'Couldn\'t reach the clipboard, so your log is in the Bulk Import box. Select it and copy.';
      logBulkArea.scrollIntoView({ block: 'center' });
      logBulkArea.focus();
      logBulkArea.select();
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(showCopied).catch(showInBulkBox);
    } else {
      showInBulkBox();
    }
  });

  openBulkBtn.addEventListener('click', () => { setBulkOpen(true); logBulkArea.focus(); });

  closeBulkBtn.addEventListener('click', () => { resetBulkImport(); setBulkOpen(false); });

  logBulkUploadBtn.addEventListener('click', () => { ensureXlsx(); logBulkFileInput.click(); });

  // Any number of files at once (and any number of sheets inside each). Only sheets
  // that have date columns and at least one person count as attendance sheets.
  logBulkFileInput.addEventListener('change', async () => {
    const files = [...logBulkFileInput.files];
    if (!files.length) return;

    if (!(await ensureXlsx())) {
      logBulkFeedback.className = 'log-paste-feedback error';
      logBulkFeedback.textContent = '⚠️ Excel reader failed to load. Check your internet connection and try again.';
      return;
    }

    const sheets = [];
    const unreadable = [];
    for (const file of files) {
      try {
        const workbook = XLSX.read(new Uint8Array(await readFileBuffer(file)), { type: 'array' });
        let usable = false;
        workbook.SheetNames.forEach(sheetName => {
          const grid = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, raw: false, defval: '' });
          if (grid.length < 2) return;
          const punchSheet = parsePunchSheet(workbook.Sheets[sheetName], grid, file.name);
          if (punchSheet) { sheets.push(punchSheet); usable = true; return; }
          const header = grid[0];
          const rows = grid.slice(1).filter(row => row[0] && String(row[0]).trim() !== '');
          const hasDates = header.slice(1).some(h => parseDateSegment(String(h || '').trim()));
          if (!rows.length || !hasDates) return;
          sheets.push({ header, rows });
          usable = true;
        });
        if (!usable) unreadable.push(file.name);
      } catch (err) {
        unreadable.push(file.name);
      }
    }

    if (!sheets.length) {
      uploadedSheets = [];
      logBulkFeedback.className = 'log-paste-feedback error';
      logBulkFeedback.textContent = '⚠️ Could not read ' + (files.length > 1 ? 'those files' : 'that file') + '. Make sure it\'s an attendance sheet with dates as columns.';
      logBulkUploadBtn.textContent = UPLOAD_LABEL;
      logBulkUploadBtn.classList.remove('loaded');
      logBulkEmployeeSelect.style.display = 'none';
      return;
    }

    uploadedSheets = sheets;
    const okFiles = files.length - unreadable.length;
    logBulkUploadBtn.textContent = files.length === 1 ? `✅ ${files[0].name}` : `✅ ${okFiles} file${okFiles === 1 ? '' : 's'} loaded`;
    logBulkUploadBtn.classList.add('loaded');

    // One list of people across every sheet; your saved name is picked when it's there
    const people = new Map();
    sheets.forEach(({ rows, punchDays, name }) => {
      if (punchDays) { const k = nameKeyOf(name); if (!people.has(k)) people.set(k, name); return; }
      rows.forEach(row => { const k = nameKeyOf(row[0]); if (!people.has(k)) people.set(k, String(row[0]).trim()); });
    });
    logBulkEmployeeSelect.innerHTML = '';
    people.forEach((label, key) => logBulkEmployeeSelect.appendChild(new Option(label, key)));
    logBulkEmployeeSelect.style.display = people.size > 1 ? 'block' : 'none';
    const saved = nameKeyOf(userName);
    if (people.has(saved)) logBulkEmployeeSelect.value = saved;

    loadEmployeeRowIntoTextarea(logBulkEmployeeSelect.value, unreadable);
    updateBulkReady();
  });

  logBulkEmployeeSelect.addEventListener('change', () => {
    loadEmployeeRowIntoTextarea(logBulkEmployeeSelect.value);
    updateBulkReady();
  });

  logBulkImportBtn.addEventListener('click', () => {
    const rawLines = logBulkArea.value.split('\n');
    let imported = 0;

    rawLines.forEach(line => {
      const parsed = parseBulkLine(line);
      if (parsed && parsed.date) {
        // A day that's already logged is rewritten with the imported data, not added twice
        const existing = logEntries.find(e => e.date === parsed.date);
        if (existing) {
          existing.hh = parsed.hh; existing.mm = parsed.mm; existing.ss = parsed.ss; existing.target = parsed.target;
        } else {
          logEntryCount++;
          logEntries.push({ id: logEntryCount, hh: parsed.hh, mm: parsed.mm, ss: parsed.ss, target: parsed.target, date: parsed.date });
        }
        imported++;
      }
    });

    if (imported > 0 || uploadedToday) {
      saveLogEntries();
      renderLogList();
      calculateLog();
      if (imported > 0) refreshCalendar('latest');
      if (uploadedToday) applyTodayShift(uploadedToday);
      if (uploadedHolidays.length) addHolidays(uploadedHolidays);
      if (uploadedEmployeeName) setUserName(uploadedEmployeeName);
      const todayDone = uploadedToday ? ' Today\'s clock-in and breaks are set in Shift Details.' : '';
      resetBulkImport();
      logBulkFeedback.className = 'log-paste-feedback success';
      logBulkFeedback.textContent = `✅ Imported ${imported} day${imported === 1 ? '' : 's'}.${todayDone}`;
      toast(`📥 Imported ${imported} day${imported === 1 ? '' : 's'}`);
    } else {
      logBulkFeedback.className = 'log-paste-feedback error';
      logBulkFeedback.textContent = '⚠️ No valid entries found. Use format: 8h 1m 36s, 8, 15-10-2026 (the date is required, up to 24h per day).';
    }
  });

  // ========================================================================
  // 8. OVERVIEW TAB
  // Month stats, holidays, absences, month picker, past months, name.
  // ========================================================================

  let userName = '';
  let meMonthKey = null; // null = the current month, otherwise 'YYYY-MM' of an earlier month
  let holidays = new Set(); // 'YYYY-MM-DD' dates that aren't working days
  let leaveDays = new Map(); // 'YYYY-MM-DD' -> 'paid' | 'paidHalf' | 'unpaidHalf'
  let monthlySalary = 0;

  // Consecutive logged days that met their target, counting back from the end
  // of the given month (or from the latest entry when no month is given).
  function targetStreak(uptoDate) {
    const dated = logEntries.filter(e => e.date && (!uptoDate || e.date <= uptoDate))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    let n = 0;
    for (let i = dated.length - 1; i >= 0; i--) {
      if (entrySeconds(dated[i]) >= dated[i].target * 3600) n++; else break;
    }
    return n;
  }

  function saveHolidays() {
    try { localStorage.setItem('cmoHolidays', JSON.stringify([...holidays].sort())); } catch (e) { /* storage unavailable */ }
  }

  function savePay() {
    const leave = {};
    [...leaveDays.keys()].sort().forEach(d => { leave[d] = leaveDays.get(d); });
    try { localStorage.setItem('cmoPay', JSON.stringify({ salary: monthlySalary, leave })); } catch (e) { /* storage unavailable */ }
  }

  function saveMarks() { saveHolidays(); savePay(); }

  // A day carries exactly one mark: holiday or a leave type (an unmarked past working day with nothing logged is unpaid leave)
  const LEAVE_LABEL = { paid: 'Paid leave', paidHalf: 'Half day · paid', unpaidHalf: 'Half day · unpaid' };
  const MARK_LABEL = { holiday: 'a holiday', paid: 'paid leave', paidHalf: 'a paid half day', unpaidHalf: 'an unpaid half day' };
  function markOf(d) { return holidays.has(d) ? 'holiday' : leaveDays.get(d) || null; }
  function setMark(d, mark) {
    holidays.delete(d); leaveDays.delete(d);
    if (mark === 'holiday') holidays.add(d);
    else if (LEAVE_LABEL[mark]) leaveDays.set(d, mark);
  }
  function addHolidays(list) { list.forEach(d => setMark(d, 'holiday')); saveMarks(); }

  function leaveInMonth(y, m) {
    const prefix = monthPrefix(y, m);
    return [...leaveDays].filter(([d]) => d.startsWith(prefix)).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  }

  const fmtDays = n => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  const fmtMoney = n => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtPct = n => `${Math.round(n * 100) / 100}%`;

  // Unpaid leave = past working days with nothing logged (from the first logged day on, like the calendar)
  // + half an unpaid day per unpaid half day. Paid leave and holidays never deduct.
  function salaryBreakdown(y, m) {
    const prefix = monthPrefix(y, m);
    const now = new Date();
    const todayISO = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const logged = new Set(logEntries.filter(e => e.date).map(e => e.date));
    const firstLoggedISO = [...logged].sort()[0] || null;
    const monthDays = new Date(y, m + 1, 0).getDate();
    let unpaid = 0, paid = 0;
    for (let day = 1; day <= monthDays; day++) {
      const iso = `${prefix}${pad(day)}`;
      if (isWeeklyOffDay(new Date(y, m, day).getDay()) || holidays.has(iso)) continue;
      const leave = leaveDays.get(iso);
      if (leave === 'paid') paid += 1;
      else if (leave === 'paidHalf') paid += 0.5;
      else if (leave === 'unpaidHalf') unpaid += 0.5;
      else if (!logged.has(iso) && firstLoggedISO && iso >= firstLoggedISO && iso < todayISO) unpaid += 1;
    }
    const pct = Math.min(100, unpaid / monthDays * 100); // per calendar day, so Sundays and holidays stay paid
    const cut = monthlySalary * pct / 100;
    return { monthDays, unpaid, paid, pct, cut, net: monthlySalary - cut };
  }

  function holidaysInMonth(y, m) {
    const prefix = monthPrefix(y, m);
    return [...holidays].filter(d => d.startsWith(prefix)).sort();
  }

  function isWeeklyOffDay(wd) { return wd === 0; } // Sundays are the day off; mark any other off days as holidays

  function workingDaysInMonth(y, m) {
    const last = new Date(y, m + 1, 0).getDate();
    let n = 0;
    for (let d = 1; d <= last; d++) {
      if (isWeeklyOffDay(new Date(y, m, d).getDay())) continue;
      if (holidays.has(`${y}-${pad(m + 1)}-${pad(d)}`)) continue;
      n++;
    }
    return n;
  }

  // Earlier months with logs, newest first: the 12 months before the current one.
  function previousMonthKeys() {
    const now = new Date();
    const curKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
    const oldest = new Date(now.getFullYear(), now.getMonth() - 12, 1);
    const oldestKey = `${oldest.getFullYear()}-${pad(oldest.getMonth() + 1)}`;
    const keys = new Set();
    logEntries.forEach(e => {
      const k = e.date ? e.date.slice(0, 7) : '';
      if (k && k < curKey && k >= oldestKey) keys.add(k);
    });
    return [...keys].sort().reverse();
  }

  function selectedMonth() {
    const now = new Date();
    if (meMonthKey && previousMonthKeys().includes(meMonthKey)) {
      const [y, mo] = meMonthKey.split('-').map(Number);
      return { y, m: mo - 1, isCurrent: false };
    }
    meMonthKey = null;
    return { y: now.getFullYear(), m: now.getMonth(), isCurrent: true };
  }

  function entriesForMonth(y, m, isCurrent) {
    return logEntries.filter(e => (e.date ? e.date.startsWith(monthPrefix(y, m)) : isCurrent));
  }

  function setUserName(name, persist) {
    userName = String(name || '').trim().slice(0, 40);
    if (persist !== false) { try { localStorage.setItem('cmoUserName', userName); } catch (e) { /* storage unavailable */ } }
    renderWelcomeGreeting();
    renderMyMonth();
  }

  function renderMyMonth() {
    if (calendarYear !== null) renderCalendar(); // holidays and absences are drawn in the calendar too
    const $ = id => document.getElementById(id);
    const now = new Date();
    const { y, m, isCurrent } = selectedMonth();
    const monthDate = new Date(y, m, 1);
    const monthTitle = monthDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const monthName = monthDate.toLocaleDateString(undefined, { month: 'long' });
    const cur = entriesForMonth(y, m, isCurrent);
    const targetSec = (getTargetHours() || 8) * 3600;
    const selKey = `${y}-${pad(m + 1)}`;
    const curKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;

    // Settings: the name field mirrors the saved name (unless it is being edited)
    const nameInput = $('meNameInput');
    if (document.activeElement !== nameInput) nameInput.value = userName;
    $('meNameHint').hidden = !!userName;

    // Month picker: only when earlier months have logs; the current month is highlighted
    const prevKeys = previousMonthKeys();
    // With the picker showing, it already names the month, so the title stays generic instead of repeating it
    $('meMonthTitle').textContent = prevKeys.length ? '📈 Monthly Summary' : `📈 ${monthTitle}`;
    $('meMonthPicker').hidden = prevKeys.length === 0;
    if (!prevKeys.length) setMonthMenuOpen(false);
    $('meMonthBtnLabel').textContent = monthTitle;
    $('meMonthBadge').hidden = !isCurrent;
    $('meMonthMenu').innerHTML = [curKey, ...prevKeys].map(k => {
      const [ky, km] = k.split('-').map(Number);
      const label = new Date(ky, km - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      const n = k === curKey ? currentMonthEntries().length : logEntries.filter(e => e.date && e.date.startsWith(k + '-')).length;
      return `<button type="button" role="option" class="me-month-opt${k === curKey ? ' current' : ''}${k === selKey ? ' selected' : ''}" data-key="${k}" aria-selected="${k === selKey}">` +
        `<span class="me-month-opt-label">${label}</span>` +
        (k === curKey ? '<span class="me-month-badge">Current</span>' : `<span class="me-month-opt-meta">${n} day${n === 1 ? '' : 's'}</span>`) +
        `<span class="me-month-check">${k === selKey ? '✓' : ''}</span></button>`;
    }).join('');

    // Tiles for the selected month
    const diff = cur.reduce((a, e) => a + entrySeconds(e) - e.target * 3600, 0);
    const total = cur.reduce((a, e) => a + entrySeconds(e), 0);
    const setTile = (id, value, sub, cls) => {
      const v = $(id); v.textContent = value; v.className = 'me-tile-value' + (cls ? ' ' + cls : '');
      $(id + 'Sub').textContent = sub || '\u00A0';
    };
    setTile('meDays', String(cur.length), cur.length ? `of ${workingDaysInMonth(y, m)} working days` : 'nothing logged yet');
    if (cur.length) {
      const best = cur.reduce((a, e) => (entrySeconds(e) > entrySeconds(a) ? e : a));
      const met = cur.filter(e => entrySeconds(e) >= e.target * 3600).length;
      const bestLabel = best.date ? fmtDay(best.date) : 'undated';
      setTile('meAvg', fmtHM(total / cur.length), `target ${fmtHM(targetSec)}`);
      const bal = Math.abs(diff) < 30 ? 'On target' : `${diff > 0 ? '+' : '−'}${fmtHM(diff)}`;
      const when = isCurrent ? 'this month' : `in ${monthName}`;
      setTile('meBalance', bal, diff > 30 ? `ahead ${when}` : diff < -30 ? `behind ${when}` : 'right on track', diff > 30 ? 'ahead' : diff < -30 ? 'behind' : '');
      setTile('meBest', fmtHM(entrySeconds(best)), bestLabel);
      setTile('meMet', `${met} of ${cur.length}`, `${Math.round(met / cur.length * 100)}% of days`);
    } else {
      setTile('meAvg', '—', ''); setTile('meBalance', '—', ''); setTile('meBest', '—', ''); setTile('meMet', '—', '');
    }
    const streak = targetStreak(`${y}-${pad(m + 1)}-31`);
    setTile('meStreak', String(streak), streak === 1 ? 'day in a row' : 'days in a row', streak >= 3 ? 'ahead' : '');

    // Month goal: what each remaining working day needs to average
    const todayKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const loggedToday = logEntries.some(e => e.date === todayKey);
    const lastDay = new Date(y, m + 1, 0).getDate();
    let remaining = 0;
    if (isCurrent) {
      for (let d = now.getDate(); d <= lastDay; d++) {
        if (d === now.getDate() && loggedToday) continue;
        if (isWeeklyOffDay(new Date(y, m, d).getDay())) continue;
        const dayKey = `${y}-${pad(m + 1)}-${pad(d)}`;
        if (holidays.has(dayKey) || leaveDays.get(dayKey) === 'paid') continue;
        remaining++;
      }
    }
    const goalMain = $('meGoalMain'), goalSub = $('meGoalSub');
    goalMain.classList.remove('ahead');
    const standing = diff > 30 ? `You're ${fmtHM(diff)} ahead` : diff < -30 ? `You're ${fmtHM(diff)} behind` : `You're on target`;
    if (remaining === 0) {
      goalMain.textContent = cur.length ? (diff >= 0 ? `+${fmtHM(diff)}` : `−${fmtHM(diff)}`) : '—';
      goalSub.textContent = cur.length
        ? `${monthName}'s working days are done. That's where you finished.`
        : `No working days left in ${monthName}.`;
    } else {
      const need = targetSec - diff / remaining;
      if (need <= 0) {
        goalMain.textContent = 'All covered 🎉';
        goalMain.classList.add('ahead');
        goalSub.textContent = `${standing}, which already covers the rest of ${monthName}.`;
      } else {
        goalMain.textContent = `${fmtHM(need)} / day`;
        goalSub.textContent = `Average this over the ${remaining} remaining working day${remaining === 1 ? '' : 's'} to finish ${monthName} even. ${standing}.`;
      }
    }
    const monthHolidays = holidaysInMonth(y, m);
    $('meHolidayLine').textContent = `Holidays: ${monthHolidays.length ? monthHolidays.length : 'None'} in ${monthName}`;
    $('meHolidayPills').innerHTML = monthHolidays.map(d => `<span class="me-pill">${fmtDay(d)}</span>`).join('');

    // Salary deduction for the selected month
    const sb = salaryBreakdown(y, m);
    $('mePayEdit').textContent = monthlySalary ? '✏️ Edit salary' : '➕ Add salary';
    const monthLeave = leaveInMonth(y, m);
    $('meLeaveLine').textContent = `Leave: ${monthLeave.length ? monthLeave.length : 'None'} in ${monthName}`;
    $('meLeavePills').innerHTML = monthLeave.map(([d, t]) => `<span class="me-pill leave">${fmtDay(d)} · ${LEAVE_LABEL[t]}</span>`).join('');
    setTile('mePayWork', String(sb.monthDays), `in ${monthName}`);
    setTile('mePayUnpaid', fmtDays(sb.unpaid), sb.unpaid === 1 ? 'day' : 'days', sb.unpaid ? 'cut' : '');
    setTile('mePayPaid', fmtDays(sb.paid), sb.paid === 1 ? 'day, no deduction' : 'days, no deduction');
    setTile('mePayPct', fmtPct(sb.pct), 'of salary', sb.pct ? 'cut' : '');
    setTile('mePayCut', monthlySalary ? fmtMoney(sb.cut) : '—', monthlySalary ? '' : 'add your salary', sb.cut ? 'cut' : '');
    setTile('mePayNet', monthlySalary ? fmtMoney(sb.net) : '—', '');
    $('mePayFormula').textContent = `${fmtDays(sb.unpaid)} unpaid ÷ ${sb.monthDays} days in the month = ${fmtPct(sb.pct)}. Past working days with nothing logged count as unpaid leave, plus half a day per unpaid half day. Paid leave, Sundays and holidays don't deduct.`;

    // Past months (read-only history, newest first)
    const months = {};
    logEntries.filter(e => e.date).forEach(e => {
      const key = e.date.slice(0, 7);
      const mo = months[key] || (months[key] = { diff: 0, n: 0 });
      mo.diff += entrySeconds(e) - e.target * 3600; mo.n++;
    });
    const keys = prevKeys; // up to the last 12 months
    // Past Months only exists (and the page only goes to 3 columns) once earlier months have logs
    const hasPast = keys.length > 0;
    $('mePastCol').hidden = !hasPast;
    const viewMe = $('viewMe');
    if (viewMe.classList.contains('me-two-col') === hasPast) {
      viewMe.classList.toggle('me-two-col', !hasPast);
    }
    if (!hasPast) {
      $('mePastMonths').innerHTML = '';
      $('mePastInsight').textContent = '';
    } else {
      const maxAbs = Math.max(60, ...keys.map(k => Math.abs(months[k].diff)));
      $('mePastMonths').innerHTML = keys.map(k => {
        const mo = months[k];
        const [ky, km] = k.split('-').map(Number);
        const label = new Date(ky, km - 1, 1).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
        const w = (Math.abs(mo.diff) / maxAbs * 100).toFixed(1);
        const neg = mo.diff < -30, pos = mo.diff > 30;
        const val = neg || pos ? `${pos ? '+' : '−'}${fmtHM(mo.diff)}` : 'Even';
        return `<div class="me-pm-row${k === selKey ? ' sel' : ''}"><span class="me-pm-label">${label}<small>${mo.n} day${mo.n === 1 ? '' : 's'}</small></span>` +
          `<div class="me-pm-bar"><div class="me-pm-neg">${neg ? `<i style="width:${w}%"></i>` : ''}</div><div class="me-pm-pos">${pos ? `<i style="width:${w}%"></i>` : ''}</div></div>` +
          `<span class="me-pm-val ${pos ? 'ahead' : neg ? 'behind' : ''}">${val}</span>` +
          `<button class="me-pm-del" type="button" data-month="${k}" title="Delete ${label}" aria-label="Delete all logs of ${label}">❌</button></div>`;
      }).join('');
      $('mePastInsight').textContent = 'Your last 12 months. Green is hours ahead of target, amber is behind. Each month is counted on its own.';
    }
  }

  function setMonthMenuOpen(open) {
    document.getElementById('meMonthMenu').hidden = !open;
    document.getElementById('meMonthBtn').setAttribute('aria-expanded', String(open));
  }

  function renderHolidayModal() {
    const { y, m } = selectedMonth();
    const monthTitle = new Date(y, m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    document.getElementById('holidayModalTitle').textContent = `🗓️ Holidays & leave · ${monthTitle}`;
    const chips = holidaysInMonth(y, m).map(d => ({ d, type: 'holiday' }))
      .concat(leaveInMonth(y, m).map(([d, type]) => ({ d, type })))
      .sort((a, b) => (a.d < b.d ? -1 : 1));
    document.getElementById('holidayList').innerHTML = chips.length
      ? chips.map(c => `<span class="holiday-chip${LEAVE_LABEL[c.type] ? ' leave' : ''}">${fmtDay(c.d, true)}${LEAVE_LABEL[c.type] ? ` · ${LEAVE_LABEL[c.type]}` : ''}<button type="button" data-date="${c.d}" aria-label="Remove ${fmtDay(c.d)}">×</button></span>`).join('')
      : `<span class="holiday-empty">Nothing marked for ${new Date(y, m, 1).toLocaleDateString(undefined, { month: 'long' })}.</span>`;
    const input = document.getElementById('holidayDateInput');
    input.min = `${y}-${pad(m + 1)}-01`;
    input.max = `${y}-${pad(m + 1)}-${pad(new Date(y, m + 1, 0).getDate())}`;
  }

  function openHolidayModal() {
    document.getElementById('holidayFeedback').textContent = '';
    document.getElementById('holidayDateInput').value = '';
    renderHolidayModal();
    document.getElementById('holidayOverlay').style.display = 'flex';
    document.getElementById('holidayDateInput').focus();
  }

  function closeHolidayModal() {
    document.getElementById('holidayOverlay').style.display = 'none';
    renderMyMonth();
  }

  function addHolidayFromInput() {
    const input = document.getElementById('holidayDateInput'), fb = document.getElementById('holidayFeedback');
    const type = document.getElementById('holidayTypeSelect').value;
    const { y, m } = selectedMonth();
    fb.className = 'log-paste-feedback error';
    if (!input.value) { fb.textContent = 'Pick a date first.'; return; }
    if (!input.value.startsWith(monthPrefix(y, m))) { fb.textContent = `Pick a date inside ${new Date(y, m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}.`; return; }
    if (markOf(input.value) === type) { fb.textContent = `That day is already marked as ${MARK_LABEL[type]}.`; return; }
    setMark(input.value, type); // moves it if it was marked another way
    saveMarks();
    fb.textContent = '';
    input.value = '';
    renderHolidayModal();
    renderMyMonth();
    toast(type === 'holiday' ? '🎉 Holiday added' : `🌴 ${LEAVE_LABEL[type]} added`);
  }

  // ❌ on each Past Months row deletes that month's data
  document.getElementById('mePastMonths').addEventListener('click', ev => {
    const btn = ev.target.closest('.me-pm-del');
    if (!btn) return;
    const key = btn.dataset.month;
    // Deletes right away (no popup): the month's logged days, holidays and leave
    const gone = logEntries.filter(e => e.date && e.date.startsWith(key + '-'));
    const ids = new Set(gone.map(e => e.id));
    const goneHolidays = [...holidays].filter(d => d.startsWith(key + '-'));
    const goneLeave = [...leaveDays].filter(([d]) => d.startsWith(key + '-'));
    goneHolidays.forEach(d => holidays.delete(d));
    goneLeave.forEach(([d]) => leaveDays.delete(d));
    saveMarks();
    logEntries = logEntries.filter(e => !ids.has(e.id));
    if (logEditingId !== null && ids.has(logEditingId)) cancelEditLogEntry();
    if (meMonthKey === key) meMonthKey = null;
    saveLogEntries();
    renderLogList();
    calculateLog();
    renderMyMonth();
    toast('🗑️ Month deleted', () => {
      goneHolidays.forEach(d => holidays.add(d));
      goneLeave.forEach(([d, t]) => leaveDays.set(d, t));
      saveMarks();
      restoreLogEntries(gone);
      toast('↩️ Month restored');
    });
  });

  targetHoursInput.addEventListener('input', renderMyMonth);

  document.getElementById('meMonthBtn').addEventListener('click', () => setMonthMenuOpen(document.getElementById('meMonthMenu').hidden));

  document.getElementById('meMonthMenu').addEventListener('click', e => {
    const opt = e.target.closest('.me-month-opt');
    if (!opt) return;
    const now = new Date();
    meMonthKey = opt.dataset.key === `${now.getFullYear()}-${pad(now.getMonth() + 1)}` ? null : opt.dataset.key;
    setMonthMenuOpen(false);
    renderMyMonth();
  });

  document.addEventListener('click', e => { if (!e.target.closest('#meMonthPicker')) setMonthMenuOpen(false); });

  document.getElementById('meHolidayEdit').addEventListener('click', openHolidayModal);

  document.getElementById('meLeaveEdit').addEventListener('click', openHolidayModal);

  const salaryOverlay = document.getElementById('salaryOverlay');
  const salaryInput = document.getElementById('salaryInput');
  const salaryFeedback = document.getElementById('salaryFeedback');

  function openSalaryModal() {
    salaryFeedback.textContent = '';
    salaryInput.value = monthlySalary ? String(monthlySalary) : '';
    salaryOverlay.style.display = 'flex';
    salaryInput.focus();
    salaryInput.select();
  }

  function closeSalaryModal() { salaryOverlay.style.display = 'none'; }

  function saveSalary() {
    const raw = salaryInput.value.trim();
    const n = Number(raw);
    if (raw === '' || !Number.isFinite(n) || n < 0 || n > 999999999) { salaryFeedback.textContent = 'Enter a salary between 0 and 999,999,999.'; flashInvalid(salaryInput); return; }
    monthlySalary = Math.round(n * 100) / 100;
    savePay();
    closeSalaryModal();
    renderMyMonth();
    toast(monthlySalary ? '💰 Salary saved' : '💰 Salary removed');
  }

  function removeSalary() {
    const before = monthlySalary;
    if (!before) { closeSalaryModal(); return; }
    monthlySalary = 0;
    savePay();
    closeSalaryModal();
    renderMyMonth();
    toast('💰 Salary removed', () => { monthlySalary = before; savePay(); renderMyMonth(); toast('↩️ Salary restored'); });
  }

  document.getElementById('mePayEdit').addEventListener('click', openSalaryModal);
  document.getElementById('salaryCloseBtn').addEventListener('click', closeSalaryModal);
  document.getElementById('salarySaveBtn').addEventListener('click', saveSalary);
  document.getElementById('salaryRemoveBtn').addEventListener('click', removeSalary);
  salaryInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveSalary(); } });
  salaryOverlay.addEventListener('click', e => { if (e.target === salaryOverlay) closeSalaryModal(); });

  document.getElementById('holidayCloseBtn').addEventListener('click', closeHolidayModal);

  document.getElementById('holidayDoneBtn').addEventListener('click', closeHolidayModal);

  document.getElementById('holidayOverlay').addEventListener('click', e => { if (e.target.id === 'holidayOverlay') closeHolidayModal(); });

  document.getElementById('holidayAddBtn').addEventListener('click', addHolidayFromInput);

  document.getElementById('holidayDateInput').addEventListener('keydown', e => { if (e.key === 'Enter') addHolidayFromInput(); });

  document.getElementById('holidayList').addEventListener('click', e => {
    const btn = e.target.closest('button[data-date]');
    if (!btn) return;
    const day = btn.dataset.date, was = markOf(day);
    setMark(day, null);
    saveMarks();
    renderHolidayModal();
    renderMyMonth();
    toast('Day removed', () => {
      setMark(day, was);
      saveMarks();
      renderHolidayModal();
      renderMyMonth();
      toast('↩️ Day restored');
    });
  });

  document.getElementById('holidayClearBtn').addEventListener('click', () => {
    const { y, m } = selectedMonth();
    const goneHolidays = holidaysInMonth(y, m), goneLeave = leaveInMonth(y, m);
    goneHolidays.forEach(d => holidays.delete(d));
    goneLeave.forEach(([d]) => leaveDays.delete(d));
    saveMarks();
    renderHolidayModal();
    renderMyMonth();
    toast('🗑️ Month cleared of holidays and leave', () => {
      goneHolidays.forEach(d => holidays.add(d));
      goneLeave.forEach(([d, t]) => leaveDays.set(d, t));
      saveMarks();
      renderHolidayModal();
      renderMyMonth();
      toast('↩️ Holidays and leave restored');
    });
  });

  // ========================================================================
  // 9. SETTINGS
  // Name field, backup / restore, reset all data.
  // ========================================================================

  const meNameInput = document.getElementById('meNameInput'), meNameSave = document.getElementById('meNameSave');
  const BACKUP_KEYS = ['cmoLogEntries', 'cmoLogEntryCount', 'cmoShiftState', 'cmoHolidays', 'cmoPay', 'cmoUserName'];
  const backupHint = document.getElementById('backupHint');
  const backupFileInput = document.getElementById('backupFileInput');
  const resetOverlay = document.getElementById('resetOverlay');
  const closeResetModal = () => { resetOverlay.style.display = 'none'; };

  function saveNameFromSettings() {
    setUserName(meNameInput.value);
    meNameInput.value = userName;
    meNameSave.textContent = 'Saved ✓';
    toast(userName ? '👤 Name saved' : 'Name cleared');
    setTimeout(() => { meNameSave.textContent = 'Save'; }, 1400);
  }

  function backupMessage(text, bad) { backupHint.textContent = text; backupHint.style.color = bad ? '#C0392B' : ''; }

  meNameSave.addEventListener('click', saveNameFromSettings);

  meNameInput.addEventListener('keydown', e => { if (e.key === 'Enter') saveNameFromSettings(); });

  document.getElementById('backupDownloadBtn').addEventListener('click', () => {
    const data = {};
    try { BACKUP_KEYS.forEach(k => { const v = localStorage.getItem(k); if (v !== null) data[k] = v; }); } catch (e) { /* storage unavailable */ }
    const now = new Date();
    const payload = { app: 'clock-me-out', version: document.getElementById('versionBadge').textContent.trim(), exportedAt: now.toISOString(), data };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clock-me-out-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    backupMessage('✅ Backup downloaded.');
    toast('⬇️ Backup downloaded');
  });

  document.getElementById('backupRestoreBtn').addEventListener('click', () => backupFileInput.click());

  backupFileInput.addEventListener('change', () => {
    const file = backupFileInput.files && backupFileInput.files[0];
    backupFileInput.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => backupMessage('Couldn\'t read that file.', true);
    reader.onload = () => {
      let payload;
      try { payload = JSON.parse(String(reader.result)); } catch (e) { payload = null; }
      const data = payload && payload.app === 'clock-me-out' && payload.data && typeof payload.data === 'object' ? payload.data : null;
      const keys = data ? BACKUP_KEYS.filter(k => typeof data[k] === 'string') : [];
      let valid = keys.length > 0;
      try { // the stored values must be well-formed before anything is replaced
        if (valid && 'cmoLogEntries' in data && !Array.isArray(JSON.parse(data.cmoLogEntries))) valid = false;
        if (valid && 'cmoHolidays' in data && !Array.isArray(JSON.parse(data.cmoHolidays))) valid = false;
        if (valid && 'cmoPay' in data && (typeof JSON.parse(data.cmoPay) !== 'object' || JSON.parse(data.cmoPay) === null)) valid = false;
        if (valid && 'cmoShiftState' in data && typeof JSON.parse(data.cmoShiftState) !== 'object') valid = false;
      } catch (e) { valid = false; }
      if (!valid) { backupMessage('That doesn\'t look like a Clock me Out backup file.', true); return; }
      resettingData = true; // nothing re-saves over the restored data before the reload
      try {
        Object.keys(localStorage).filter(k => k.startsWith('cmo') && k !== 'cmoTheme' && k !== 'cmoView' && k !== 'cmoFx' && k !== 'cmoSound' && k !== 'cmoSoundStyle' && k !== 'cmoNotify' && k !== 'cmoCalView').forEach(k => localStorage.removeItem(k));
        keys.forEach(k => localStorage.setItem(k, data[k]));
      } catch (e) { resettingData = false; backupMessage('Couldn\'t write to storage, nothing was restored.', true); return; }
      backupMessage('Restoring…');
      try { sessionStorage.setItem('clk_toast', '⬆️ Backup restored'); } catch (e) { /* storage unavailable */ }
      location.reload();
    };
    reader.readAsText(file);
  });

  // ========================================================================
  // Cloud sync: the same data a backup holds, saved to the signed-in account in our database.
  // The sync engine is the script at the very top of the page head (window.clkCloud); this block is its UI.
  // ========================================================================
  const cloud = window.clkCloud;
  const cloudBtn = document.getElementById('cloudBtn');
  const cloudHint = document.getElementById('cloudHint');
  let cloudNote = '', cloudNoteBad = false, cloudNoteTimer = 0, cloudFlash = '', cloudFlashTimer = 0, toastTimer = 0;
  const fmtClock = ms => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const CONFLICT_TEXT = 'Both this device and the cloud changed since the last sync. Choose Upload to keep this device\'s data, or Restore to take the cloud copy.';

  // toast(text) shows a message; toast(text, undoFn) also shows an Undo button for a few seconds
  var pendingUndo = null;
  function toast(text, undo) {
    const t = document.getElementById('cmoToast');
    t.textContent = text;
    pendingUndo = typeof undo === 'function' ? undo : null;
    t.classList.toggle('has-undo', !!pendingUndo);
    if (pendingUndo) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cmo-toast-undo';
      b.textContent = 'Undo';
      b.addEventListener('click', runUndo);
      t.appendChild(b);
    }
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.classList.remove('show'); pendingUndo = null; }, pendingUndo ? 7000 : 3200);
  }
  function runUndo() {
    const fn = pendingUndo;
    if (!fn) return;
    pendingUndo = null;
    clearTimeout(toastTimer);
    document.getElementById('cmoToast').classList.remove('show');
    fn();
  }
  function restoreLogEntries(list) {
    const have = new Set(logEntries.map(e => e.id));
    list.forEach(e => { if (!have.has(e.id)) logEntries.push(e); });
    saveLogEntries();
    renderLogList();
    calculateLog();
    renderMyMonth();
  }

  function cloudMsg(text, bad) {
    cloudNote = text; cloudNoteBad = !!bad;
    clearTimeout(cloudNoteTimer);
    cloudNoteTimer = setTimeout(() => { cloudNote = ''; refreshCloudUI(); }, 8000);
    refreshCloudUI();
  }

  function setCloudFlash(state, ms) {
    cloudFlash = state;
    clearTimeout(cloudFlashTimer);
    if (ms) cloudFlashTimer = setTimeout(() => { cloudFlash = ''; refreshCloudUI(); }, ms);
    refreshCloudUI();
  }

  // The sync engine calls this just before it writes restored data, so nothing re-saves over it before the reload
  window.clkBeforeApply = () => { resettingData = true; };

  window.addEventListener('clk-sync', e => {
    const d = e.detail || {};
    if (d.state === 'syncing') setCloudFlash('syncing');
    else if (d.state === 'ok') { setCloudFlash('ok', 2600); if (d.manual) toast(d.message); }
    else if (d.state === 'conflict') {
      setCloudFlash('err', 6000);
      toast('Cloud and this device both changed. Open Settings → Cloud sync and choose Upload or Restore.');
      cloudMsg(CONFLICT_TEXT, true);
    } else if (d.state === 'err') {
      setCloudFlash('err', 6000);
      if (d.manual) toast(d.message);
      cloudMsg(d.message, true);
    }
  });

  function dmy(iso) { return iso ? iso.split('-').reverse().join('-') : ''; }

  // Profile: Google photo, name and email of the signed-in account
  var picFailed = '';
  function renderAccount() {
    let u = {};
    try { u = JSON.parse(localStorage.getItem('clk_user') || 'null') || {}; } catch (e) { /* ignore */ }
    const name = u.name || cloud.email || 'Your account';
    document.getElementById('acctName').textContent = name;
    document.getElementById('acctEmail').textContent = u.email || cloud.email || '';
    const pic = document.getElementById('acctPic'), initial = document.getElementById('acctInitial'), via = document.getElementById('acctVia');
    initial.textContent = (name.trim()[0] || '?').toUpperCase();
    const showPic = !!u.picture && picFailed !== u.picture;
    if (showPic && pic.getAttribute('src') !== u.picture) {
      pic.onerror = () => { picFailed = u.picture; renderAccount(); };
      pic.src = u.picture;
    }
    pic.hidden = !showPic;
    initial.hidden = showPic;
    via.hidden = !u.picture; // a profile photo means a Google account
  }

  function refreshCloudUI() {
    renderAccount();
    refreshRecoverUi();
    const st = cloud.state();
    const dirty = st.dirty;
    cloudBtn.classList.remove('off');
    cloudBtn.classList.toggle('dirty', dirty && !cloudFlash && !st.conflict);
    cloudBtn.classList.toggle('syncing', cloudFlash === 'syncing');
    cloudBtn.classList.toggle('ok', cloudFlash === 'ok');
    cloudBtn.classList.toggle('err', cloudFlash === 'err' || st.conflict);
    const when = st.lastSyncAt ? `last synced ${fmtClock(st.lastSyncAt)}` : 'not synced yet';
    const tip = st.conflict ? 'Cloud and this device both changed. Open Settings to choose' : dirty ? `Unsynced changes (${when}). Tap to sync` : `Saved to your account. Tap to sync (${when})`;
    cloudBtn.title = tip;
    cloudBtn.setAttribute('aria-label', tip);
    if (cloudNote) { cloudHint.textContent = cloudNote; cloudHint.style.color = cloudNoteBad ? '#C0392B' : ''; return; }
    cloudHint.style.color = st.conflict ? '#C0392B' : '';
    cloudHint.textContent = st.conflict
      ? CONFLICT_TEXT
      : `Signed in${cloud.email ? ' as ' + cloud.email : ''}, ${when}. Your data is loaded from the cloud every time the app opens, and changes save automatically.${dirty ? ' This device has changes that are not saved yet.' : ''} Upload replaces the cloud copy with this device\'s (the old one stays in Version history); Restore replaces this device with the cloud copy.`;
  }

  cloudBtn.addEventListener('click', () => cloud.sync({ manual: true }));
  document.getElementById('cloudSyncBtn').addEventListener('click', () => cloud.sync({ manual: true }));
  document.getElementById('cloudUpBtn').addEventListener('click', () => {
    if (confirm('Replace the cloud copy with this device\'s data? The current cloud copy stays in Version history.')) cloud.sync({ force: 'up', manual: true });
  });
  document.getElementById('cloudDownBtn').addEventListener('click', () => {
    if (confirm('Replace everything on this device with the cloud copy?')) cloud.sync({ force: 'down', manual: true });
  });
  document.getElementById('signOutBtn').addEventListener('click', () => {
    cloud.signOut(); // saves first, and stays signed in if the changes could not be saved
  });

  // Recover: days this device had that the cloud lost, and the cloud's version history
  const stashRow = document.getElementById('stashRow'), stashText = document.getElementById('stashText');
  const historyBtn = document.getElementById('historyBtn'), historyList = document.getElementById('historyList');
  function refreshRecoverUi() {
    const st = cloud.stash ? cloud.stash() : null;
    stashRow.hidden = !st;
    if (st) stashText.textContent = `This device had ${st.days} logged day${st.days === 1 ? '' : 's'} that the cloud copy did not have (set aside ${new Date(st.at).toLocaleString()}). They were not deleted.`;
  }
  document.getElementById('stashAddBtn').addEventListener('click', () => {
    cloud.recoverStash().catch(e => toast(e.message));
  });
  document.getElementById('stashDismissBtn').addEventListener('click', () => {
    if (!confirm('Delete the set-aside days for good?')) return;
    cloud.dismissStash();
    refreshRecoverUi();
  });
  historyBtn.addEventListener('click', async () => {
    if (!historyList.hidden) { historyList.hidden = true; return; }
    historyList.innerHTML = '<li>Loading…</li>';
    historyList.hidden = false;
    try {
      const items = await cloud.history();
      historyList.innerHTML = '';
      if (!items.length) { historyList.innerHTML = '<li>No earlier versions yet.</li>'; return; }
      items.forEach(it => {
        const li = document.createElement('li');
        const label = document.createElement('span');
        label.textContent = `${new Date(it.savedAt).toLocaleString()} · ${it.days} day${it.days === 1 ? '' : 's'}`;
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'me-link-btn'; btn.textContent = 'Restore';
        btn.addEventListener('click', () => {
          if (confirm('Replace your current data with this version? Your current data is kept in the history too.')) cloud.restoreVersion(it.id).catch(e => toast(e.message));
        });
        li.append(label, btn);
        historyList.appendChild(li);
      });
    } catch (e) { historyList.innerHTML = ''; historyList.hidden = true; toast(e.message); }
  });

  setInterval(refreshCloudUI, 5000);

  if (window.clkLoadNote) { setCloudFlash('err', 6000); setTimeout(() => toast(window.clkLoadNote), 600); }

  document.addEventListener('keydown', e => {
    if (!pendingUndo || e.key.toLowerCase() !== 'z' || !(e.ctrlKey || e.metaKey) || e.shiftKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return; // leave normal text undo alone
    e.preventDefault();
    runUndo();
  });

  // Clear Log: removes every day shown in the Table View, after a warning
  const clearLogOverlay = document.getElementById('clearLogOverlay');
  const closeClearLog = () => { clearLogOverlay.style.display = 'none'; };
  document.getElementById('logClearBtn').addEventListener('click', () => {
    const list = entriesInTableMonth();
    if (!list.length) return;
    const { y, m } = tableMonth();
    const label = new Date(y, m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const n = list.length, days = `${n} logged day${n === 1 ? '' : 's'}`;
    document.getElementById('clearLogTitle').textContent = `⚠️ Clear ${label}?`;
    document.getElementById('clearLogLead').innerHTML = `This permanently deletes <b>${days}</b> from ${label}:`;
    document.getElementById('clearLogConfirmBtn').textContent = `🗑️ Clear ${n} day${n === 1 ? '' : 's'}`;
    clearLogOverlay.style.display = 'flex';
    document.getElementById('clearLogCancelBtn').focus();
  });
  document.getElementById('clearLogConfirmBtn').addEventListener('click', () => {
    const ids = new Set(entriesInTableMonth().map(e => e.id));
    const removed = logEntries.filter(e => ids.has(e.id));
    logEntries = logEntries.filter(e => !ids.has(e.id));
    if (logEditingId !== null && ids.has(logEditingId)) cancelEditLogEntry();
    closeClearLog();
    saveLogEntries();
    renderLogList();
    calculateLog();
    renderMyMonth();
    toast(`🗑️ Cleared ${ids.size} day${ids.size === 1 ? '' : 's'} from the log`, () => { restoreLogEntries(removed); toast(`↩️ ${removed.length} day${removed.length === 1 ? '' : 's'} restored`); });
  });
  document.getElementById('clearLogCloseBtn').addEventListener('click', closeClearLog);
  document.getElementById('clearLogCancelBtn').addEventListener('click', closeClearLog);
  clearLogOverlay.addEventListener('click', e => { if (e.target === clearLogOverlay) closeClearLog(); });

  // Bulk Import: the Import button stays off until there is something to import
  function updateBulkReady() {
    const lines = logBulkArea.value.split('\n').filter(l => l.trim());
    const valid = lines.filter(l => { const p = parseBulkLine(l); return p && p.date; }).length;
    const skipped = lines.length - valid;
    const ready = valid > 0 || !!uploadedToday;
    logBulkImportBtn.disabled = !ready;
    logBulkImportBtn.textContent = valid > 0 ? `Import ${valid} day${valid === 1 ? '' : 's'}` : 'Import';
    const note = document.getElementById('bulkCount');
    note.className = 'bulk-count' + (ready ? ' ready' : '');
    note.textContent = lines.length === 0
      ? (uploadedToday ? 'Today\'s clock-in from the sheet is ready to import.' : 'Nothing to import yet. Upload a sheet or paste entries.')
      : valid === 0
        ? 'No valid entries yet. Check the format: 8h 30m 0s, 8, 15-10-2026'
        : `${valid} valid ${valid === 1 ? 'entry' : 'entries'}${skipped ? ` · ${skipped} line${skipped === 1 ? '' : 's'} will be skipped` : ''}`;
  }
  (function () { // refresh the button whenever the box changes, including when the app fills it from a sheet
    const d = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
    Object.defineProperty(logBulkArea, 'value', { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); updateBulkReady(); } });
  })();
  logBulkArea.addEventListener('input', updateBulkReady);
  const baseResetBulk = resetBulkImport;
  resetBulkImport = function () { baseResetBulk(); updateBulkReady(); };
  ['dragenter', 'dragover'].forEach(t => logBulkUploadBtn.addEventListener(t, e => { e.preventDefault(); logBulkUploadBtn.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach(t => logBulkUploadBtn.addEventListener(t, e => { e.preventDefault(); logBulkUploadBtn.classList.remove('drag'); }));
  logBulkUploadBtn.addEventListener('drop', e => {
    const files = e.dataTransfer && e.dataTransfer.files;
    if (!files || !files.length) return;
    ensureXlsx();
    logBulkFileInput.files = files;
    logBulkFileInput.dispatchEvent(new Event('change'));
  });
  updateBulkReady();
  updateClearLogBtn();

  // Install as an app (PWA)
  const installBlock = document.getElementById('installBlock'), installBtn = document.getElementById('installBtn'), installHint = document.getElementById('installHint');
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function refreshInstallUi() {
    const can = !!window.clkInstallEvent;
    installBlock.hidden = isStandalone() || !(can || isIos);
    installBtn.hidden = !can;
    installHint.textContent = can
      ? 'Add Clock me Out to your home screen or desktop. It opens in its own window, starts fast, and still opens when you are offline.'
      : 'On iPhone or iPad: tap the Share button, then "Add to Home Screen".';
  }
  installBtn.addEventListener('click', async () => {
    const ev = window.clkInstallEvent;
    if (!ev) return;
    ev.prompt();
    const choice = await ev.userChoice;
    window.clkInstallEvent = null;
    refreshInstallUi();
    toast(choice.outcome === 'accepted' ? '📲 Installing Clock me Out…' : 'Install cancelled');
  });
  window.addEventListener('clk-install-ready', refreshInstallUi);
  window.addEventListener('clk-installed', () => { refreshInstallUi(); toast('✅ Clock me Out is installed'); });
  refreshInstallUi();

  // Colour themes: six palettes, each with a light and a dark look (saved on this device)
  const THEMES = ['ocean', 'forest', 'sunset', 'grape', 'rose', 'slate'];
  function currentThemeColor() { return THEMES.find(t => document.body.classList.contains('theme-' + t)) || 'ocean'; }
  function syncThemeUi() {
    const dark = document.body.classList.contains('dark-mode'), cur = currentThemeColor();
    document.querySelectorAll('#themeBlock [data-mode]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.mode === 'dark') === dark)));
    document.querySelectorAll('#themeGrid [data-theme]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.theme === cur)));
    updateThemeColor();
  }
  // The browser / phone status bar follows the chosen theme
  function updateThemeColor() {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    const cs = getComputedStyle(document.body);
    const c = cs.getPropertyValue(document.body.classList.contains('dark-mode') ? '--page-a' : '--sky-light').trim();
    if (c) meta.setAttribute('content', c);
  }
  document.querySelectorAll('#themeGrid [data-theme]').forEach(b => b.addEventListener('click', () => {
    THEMES.forEach(t => document.body.classList.remove('theme-' + t));
    if (b.dataset.theme !== 'ocean') document.body.classList.add('theme-' + b.dataset.theme);
    try { localStorage.setItem('cmoThemeColor', b.dataset.theme); } catch (e) { /* storage unavailable */ }
    syncThemeUi();
    toast(`🎨 ${b.querySelector('b').textContent} theme applied`);
  }));
  document.querySelectorAll('#themeBlock [data-mode]').forEach(b => b.addEventListener('click', () => {
    if (document.body.classList.contains('dark-mode') !== (b.dataset.mode === 'dark')) document.getElementById('themeToggleBtn').click();
  }));
  new MutationObserver(syncThemeUi).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  syncThemeUi();

  // Click a column title to sort the table; click again to reverse
  document.getElementById('logSortHeader').addEventListener('click', e => {
    const btn = e.target.closest('[data-sort]');
    if (!btn) return;
    const key = btn.dataset.sort, cur = currentSort();
    logSort = cur.key === key ? { key, dir: -cur.dir } : { key, dir: key === 'date' || key === 'target' ? 1 : -1 };
    try { localStorage.setItem('cmoLogSort', JSON.stringify(logSort)); } catch (err) { /* storage unavailable */ }
    renderLogList();
  });

  // Hovering a calendar day highlights its row in the table, and hovering a row highlights its day in the calendar
  function linkHighlight(iso, on) {
    if (!iso) return;
    document.querySelectorAll(`#logEntriesContainer [data-iso="${iso}"], #calendarGrid [data-iso="${iso}"], #calendarList [data-iso="${iso}"]`)
      .forEach(el => el.classList.toggle('link-hl', on));
  }
  [calendarGrid, calendarList, logEntriesContainer].forEach(box => {
    const on = e => { const t = e.target.closest('[data-iso]'); if (t) linkHighlight(t.dataset.iso, true); };
    const off = e => { const t = e.target.closest('[data-iso]'); if (t) linkHighlight(t.dataset.iso, false); };
    box.addEventListener('mouseover', on);
    box.addEventListener('mouseout', off);
    box.addEventListener('focusin', on);
    box.addEventListener('focusout', off);
  });

  // Actions that reload the page (restore, flush) leave their message for the next load
  try {
    const later = sessionStorage.getItem('clk_toast');
    if (later) { sessionStorage.removeItem('clk_toast'); setTimeout(() => toast(later), 500); }
  } catch (e) { /* storage unavailable */ }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshCloudUI(); });
  refreshCloudUI();

  // Settings is its own tab; the name field is refreshed each time the tab opens
  const syncSettingsView = () => {
    refreshCloudUI();
    if (document.activeElement !== meNameInput) meNameInput.value = userName;
    document.getElementById('meNameHint').hidden = !!userName;
  };

  const soundSwitch = document.getElementById('soundSwitch');
  const syncSoundSwitch = () => soundSwitch.setAttribute('aria-checked', String(soundOn));
  syncSoundSwitch();
  soundSwitch.addEventListener('click', () => {
    soundOn = !soundOn;
    try { localStorage.setItem(SOUND_KEY, soundOn ? 'on' : 'off'); } catch (e) { /* storage unavailable */ }
    syncSoundSwitch();
    if (soundOn) { const c = audioReady(); if (c) c.resume().then(() => playSound('preview')).catch(() => {}); }
  });

  // Sound style: tap a style to select it and hear it
  const soundPicker = document.getElementById('soundPicker');
  const syncSoundPicker = () => {
    soundPicker.classList.toggle('is-off', !soundOn);
    document.getElementById('soundFold').classList.toggle('collapsed', !soundOn); // sound off: style picker folds away
    soundPicker.querySelectorAll('.sound-opt').forEach(b => b.setAttribute('aria-checked', String(b.dataset.style === soundStyle)));
  };
  syncSoundPicker();
  soundPicker.addEventListener('click', e => {
    const b = e.target.closest('.sound-opt');
    if (!b) return;
    soundStyle = b.dataset.style;
    try { localStorage.setItem(SOUND_STYLE_KEY, soundStyle); } catch (err) { /* storage unavailable */ }
    syncSoundPicker();
    const c = audioReady();
    if (c) c.resume().then(() => playSound('preview', true)).catch(() => {}); // picking a style always lets you hear it
  });
  soundSwitch.addEventListener('click', syncSoundPicker);

  // Browser notifications
  const notifySwitch = document.getElementById('notifySwitch'), notifyHint = document.getElementById('notifyHint');
  const NOTIFY_HINT = 'Shows a notification at the same three moments, even when this tab is in the background. The page has to stay open.';
  const notifyBlockedMsg = () => notifySupported ? "Notifications are blocked for this page. Allow them in your browser's site settings, then switch this on again." : "This browser doesn't support notifications.";
  let notifyMsgTimer = 0;
  // Off keeps the description folded away. A message (why it can't be switched on) opens it for a few seconds, then it folds again.
  function syncNotifyUi(msg) {
    clearTimeout(notifyMsgTimer);
    notifySwitch.setAttribute('aria-checked', String(notifyActive()));
    document.getElementById('notifyTestBtn').hidden = !notifyActive();
    notifyHint.textContent = msg || NOTIFY_HINT;
    document.getElementById('notifyFold').classList.toggle('collapsed', !notifyActive() && !msg);
    if (msg) notifyMsgTimer = setTimeout(() => syncNotifyUi(), 6000);
  }
  const saveNotify = () => { try { localStorage.setItem(NOTIFY_KEY, notifyOn ? 'on' : 'off'); } catch (e) { /* storage unavailable */ } };
  syncNotifyUi();
  notifySwitch.addEventListener('click', () => {
    if (!notifySupported) { syncNotifyUi(notifyBlockedMsg()); return; }
    if (notifyActive()) { notifyOn = false; saveNotify(); syncNotifyUi(); return; }
    if (Notification.permission === 'denied') { notifyOn = false; saveNotify(); syncNotifyUi(notifyBlockedMsg()); return; }
    const done = perm => {
      notifyOn = perm === 'granted';
      saveNotify();
      syncNotifyUi(notifyOn ? null : (perm === 'denied' ? notifyBlockedMsg() : 'Permission was not given. Switch this on again and choose Allow.'));
      if (notifyOn) sendNotification(userName ? userName + ', notifications are on 👍' : 'Notifications are on 👍', 'cmo-on');
    };
    if (Notification.permission === 'granted') done('granted');
    else Promise.resolve(Notification.requestPermission(done)).then(done).catch(() => syncNotifyUi());
  });
  document.getElementById('notifyTestBtn').addEventListener('click', () => {
    if (!notifyActive()) { syncNotifyUi(notifySupported && Notification.permission !== 'denied' ? 'Switch browser notifications on first.' : null); return; }
    if (!sendNotification(userName ? userName + ', this is a test notification 🔔' : 'This is a test notification 🔔', 'cmo-test')) syncNotifyUi("This browser didn't show the notification.");
  });

  document.getElementById('meResetBtn').addEventListener('click', () => { resetOverlay.style.display = 'flex'; document.getElementById('resetCancelBtn').focus(); });

  document.getElementById('resetCloseBtn').addEventListener('click', closeResetModal);

  document.getElementById('resetCancelBtn').addEventListener('click', closeResetModal);

  resetOverlay.addEventListener('click', e => { if (e.target === resetOverlay) closeResetModal(); });

  document.getElementById('resetConfirmBtn').addEventListener('click', () => {
    resettingData = true;
    try {
      // everything the app stores, except the light/dark and pointer-effects preferences
      Object.keys(localStorage).filter(k => k.startsWith('cmo') && k !== 'cmoTheme' && k !== 'cmoFx' && k !== 'cmoSound' && k !== 'cmoSoundStyle' && k !== 'cmoNotify' && k !== 'cmoCalView').forEach(k => localStorage.removeItem(k));
    } catch (e) { /* storage unavailable */ }
    try { sessionStorage.setItem('clk_toast', '🚽 Everything flushed'); } catch (e) { /* storage unavailable */ }
    location.reload();
  });

  // One Escape handler closes whichever popup is open
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    setMonthMenuOpen(false);
    let closed = false;
    if (resetOverlay.style.display === 'flex') { closeResetModal(); closed = true; }
    const clearOverlay = document.getElementById('clearLogOverlay');
    if (clearOverlay.style.display === 'flex') { clearOverlay.style.display = 'none'; closed = true; }
    if (document.getElementById('holidayOverlay').style.display === 'flex') { closeHolidayModal(); closed = true; }
    if (salaryOverlay.style.display === 'flex') { closeSalaryModal(); closed = true; }
    if (!closed && currentView === 'settings') leaveSettings();
  });

  // ========================================================================
  // 10. NAVIGATION & THEME
  // Tabs, header links, light/dark mode.
  // ========================================================================

  const themeToggleBtn = document.getElementById('themeToggleBtn');
  // Version badge reloads the whole page
  const versionBadge = document.getElementById('versionBadge');
  let currentView = 'overview';
  let lastMainView = 'overview';
  // Clicking the app name (or its icon) in the header goes home: the Shift Details tab
  const brandTitle = document.getElementById('brandTitle');
  let savedView = null;

  // Internal names: 'overview' is the 💼 Shift Details tab, 'me' is the 📊 Overview tab, 'settings' is the Settings page opened from the header gear.
  function switchView(name, persist) {
    currentView = (name === 'log' || name === 'me' || name === 'settings') ? name : 'overview';
    [['overview', 'viewOverview', 'tabOverview'], ['log', 'viewLog', 'tabLog'], ['me', 'viewMe', 'tabMe'], ['settings', 'viewSettings', null]].forEach(([key, viewId, tabId]) => {
      const on = key === currentView;
      document.getElementById(viewId).hidden = !on;
      if (!tabId) return;
      const tab = document.getElementById(tabId);
      tab.classList.toggle('active', on);
      tab.setAttribute('aria-selected', String(on));
    });
    document.getElementById('viewBar').dataset.view = currentView;
    updateLogChip();
    if (currentView === 'me') renderMyMonth();
    if (currentView === 'settings') syncSettingsView();
    const gearBtn = document.getElementById('settingsBtn');
    gearBtn.classList.toggle('active', currentView === 'settings');
    gearBtn.setAttribute('aria-pressed', String(currentView === 'settings'));
    if (currentView !== 'settings') lastMainView = currentView;
    if (persist !== false && currentView !== 'settings') { try { localStorage.setItem('cmoView', currentView); } catch (e) { /* storage unavailable */ } }
    window.scrollTo(0, 0);
  }

  // The bulb is the theme switch: light on = light theme, light off = dark theme
  themeToggleBtn.addEventListener('click', () => {
    const isDark = document.body.classList.toggle('dark-mode');
    themeToggleBtn.setAttribute('aria-pressed', String(!isDark));
    themeToggleBtn.setAttribute('aria-label', isDark ? 'Light is off. Switch to light theme' : 'Light is on. Switch to dark theme');
    themeToggleBtn.title = isDark ? 'Light is off. Click to switch it on' : 'Light is on. Click to switch it off';
    try { localStorage.setItem('cmoTheme', isDark ? 'dark' : 'light'); } catch (e) { /* storage unavailable */ }
  });

  versionBadge.addEventListener('click', () => location.reload());

  versionBadge.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); location.reload(); }
  });

  document.getElementById('tabOverview').addEventListener('click', () => switchView('overview'));

  brandTitle.addEventListener('click', () => switchView('overview'));

  brandTitle.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); switchView('overview'); } });

  document.getElementById('tabLog').addEventListener('click', () => switchView('log'));

  document.getElementById('tabMe').addEventListener('click', () => switchView('me'));

  // The gear opens Settings as a full page (no popup); the gear again, Back, or Escape returns to the tab you came from
  const leaveSettings = () => switchView(lastMainView);
  document.getElementById('settingsBtn').addEventListener('click', () => (currentView === 'settings' ? leaveSettings() : switchView('settings')));

  // Swipe left / right to move between the three tabs (touch devices only).
  // Ignored when: more than one finger, the gesture starts near the screen edge (browser back gesture),
  // on form controls, inside anything that scrolls sideways (tables, calendar), or while a popup is open.
  (function initSwipeTabs() {
    const ORDER = ['overview', 'log', 'me'];
    const MIN_DX = 60, MAX_MS = 700, EDGE = 24;
    let t0 = null;
    const scrollsSideways = el => {
      for (; el && el !== document.body; el = el.parentElement) {
        if (el.scrollWidth > el.clientWidth + 1) {
          const ox = getComputedStyle(el).overflowX;
          if (ox === 'auto' || ox === 'scroll') return true;
        }
      }
      return false;
    };
    const popupOpen = () => Array.from(document.querySelectorAll('.modal-overlay')).some(o => o.style.display === 'flex');
    document.addEventListener('touchstart', e => {
      t0 = null;
      if (e.touches.length !== 1 || popupOpen()) return;
      const t = e.touches[0];
      if (t.clientX < EDGE || t.clientX > window.innerWidth - EDGE) return;
      if (e.target.closest && e.target.closest('input, select, textarea, [contenteditable="true"]')) return;
      if (scrollsSideways(e.target)) return;
      t0 = { x: t.clientX, y: t.clientY, time: Date.now() };
    }, { passive: true });
    document.addEventListener('touchend', e => {
      if (!t0) return;
      const t = e.changedTouches[0], dx = t.clientX - t0.x, dy = t.clientY - t0.y, dt = Date.now() - t0.time;
      t0 = null;
      if (dt > MAX_MS || Math.abs(dx) < MIN_DX || Math.abs(dx) < Math.abs(dy) * 1.6) return;
      const sel = window.getSelection && window.getSelection();
      if (sel && String(sel).length) return; // user is selecting text
      if (currentView === 'settings') return;
      const next = ORDER.indexOf(currentView) + (dx < 0 ? 1 : -1);
      if (next >= 0 && next < ORDER.length) switchView(ORDER[next]);
    }, { passive: true });
    document.addEventListener('touchcancel', () => { t0 = null; }, { passive: true });
  })();

  // ========================================================================
  // 11. POINTER EFFECTS
  // Six independent effects: custom cursor (dot + trailing ring), cursor trail, card spotlight,
  // click ripple, magnetic buttons, 3D card tilt. Each has its own card in the Settings page (plus a master switch).
  // Mouse / trackpad only, never with "reduce motion". One requestAnimationFrame loop drives everything
  // and goes to sleep when the pointer is still.
  // ========================================================================

  const FX_KEY = 'cmoFx';
  const FX_DEFAULTS = { on: true, cursor: true, trail: true, glow: true, ripple: true, magnet: false, tilt: false };
  const FX_CAPABLE = window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FX_TEXT = 'input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]), textarea';
  const FX_CLICKABLE = 'button, a[href], select, label, summary, [role="button"], [role="switch"], [role="tab"], [role="link"], .calendar-cell:not(.empty), .me-month-opt';
  const FX_MAGNETIC = '.add-btn, .btn-ghost, .modal-import-btn, .modal-upload-btn, .sync-btn, .me-link-btn, .me-save-btn, .me-danger-btn, .log-copy-btn, .theme-toggle-btn:not(#settingsBtn), .log-chip, .x-btn';
  const FX_TRAIL_MS = 520;
  const fx = {
    opts: Object.assign({}, FX_DEFAULTS),
    on: false, built: false, raf: 0, last: 0, lastMove: 0, seen: false, down: false,
    x: -200, y: -200, rx: -200, ry: -200, target: null, mode: '',
    card: null, trail: [], trailDirty: false,
    tilt: new Map(), magnet: new Map(), magList: [], magAt: -1e9,
    dot: null, ring: null, aura: null, canvas: null, ctx: null, dpr: 1
  };

  // Saved as JSON in localStorage; the older single "on"/"off" value still loads.
  function fxLoadPrefs() {
    const prefs = Object.assign({}, FX_DEFAULTS);
    let raw = null;
    try { raw = localStorage.getItem(FX_KEY); } catch (e) { /* storage unavailable */ }
    if (raw === 'off') prefs.on = false;
    else if (raw && raw.charAt(0) === '{') {
      try { const o = JSON.parse(raw); Object.keys(FX_DEFAULTS).forEach(k => { if (typeof o[k] === 'boolean') prefs[k] = o[k]; }); } catch (e) { /* keep defaults */ }
    }
    return prefs;
  }

  function fxBuild() {
    if (fx.built) return;
    fx.built = true;
    const add = (tag, cls, parent) => { const n = document.createElement(tag); n.className = cls; n.setAttribute('aria-hidden', 'true'); (parent || document.body).appendChild(n); return n; };
    fx.aura = add('div', 'fx-aura');
    fx.ring = add('div', 'fx-ring');
    fx.dot = add('div', 'fx-dot');
    fx.canvas = add('canvas', 'fx-trail');
    fx.ctx = fx.canvas.getContext('2d');
    fxResizeCanvas();
    document.querySelectorAll('.card').forEach(card => {
      card.classList.add('fx-host');
      add('div', 'fx-glow', card); // spotlight
      add('div', 'fx-shine', card); // moving shine for the tilt
    });
  }

  function fxResizeCanvas() {
    if (!fx.canvas) return;
    fx.dpr = Math.min(2, window.devicePixelRatio || 1);
    fx.canvas.width = Math.round(window.innerWidth * fx.dpr);
    fx.canvas.height = Math.round(window.innerHeight * fx.dpr);
  }

  function fxKick() { if (!fx.raf && fx.on) fx.raf = requestAnimationFrame(fxFrame); }

  function fxSetTarget(elem) {
    if (elem === fx.target) return;
    fx.target = elem;
    const text = elem && elem.closest ? elem.closest(FX_TEXT) : null;
    const clickable = !text && elem && elem.closest ? elem.closest(FX_CLICKABLE) : null;
    fx.mode = text ? 'text' : clickable ? 'link' : '';
    [fx.ring, fx.dot].forEach(n => {
      n.classList.toggle('fx-link', fx.mode === 'link');
      n.classList.toggle('fx-text', fx.mode === 'text');
    });
    const card = (fx.opts.glow || fx.opts.tilt) && elem && elem.closest ? elem.closest('.fx-host') : null;
    if (card !== fx.card) {
      if (fx.card) fx.card.classList.remove('fx-hot');
      fx.card = card;
      if (card) card.classList.add('fx-hot');
    }
  }

  function fxOnMove(e) {
    if (!fx.on || e.pointerType === 'touch') return;
    const now = performance.now();
    fx.lastMove = now;
    if (!fx.seen) { fx.seen = true; fx.rx = e.clientX; fx.ry = e.clientY; document.documentElement.classList.add('fx-seen'); }
    if (fx.opts.trail) {
      // fill the gap between events so a fast flick still leaves a smooth string of dots
      const prev = fx.trail[fx.trail.length - 1];
      if (prev) {
        const dx = e.clientX - prev.x, dy = e.clientY - prev.y, dist = Math.hypot(dx, dy);
        const steps = Math.min(8, Math.floor(dist / 9));
        for (let i = 1; i <= steps; i++) fx.trail.push({ x: prev.x + dx * i / (steps + 1), y: prev.y + dy * i / (steps + 1), t: now });
        if (dist > 3) fx.trail.push({ x: e.clientX, y: e.clientY, t: now });
      } else fx.trail.push({ x: e.clientX, y: e.clientY, t: now });
      if (fx.trail.length > 70) fx.trail.splice(0, fx.trail.length - 70);
    }
    fx.x = e.clientX; fx.y = e.clientY;
    // the separate translate property, so the dot's own scale never stretches the offset
    fx.dot.style.translate = fx.x + 'px ' + fx.y + 'px';
    fxSetTarget(e.target);
    fxKick();
  }

  function fxFrame(now) {
    fx.raf = 0;
    if (!fx.on) return;
    const o = fx.opts;
    const dt = Math.min(48, now - (fx.last || now)); fx.last = now;
    const k = 1 - Math.pow(0.82, dt / 16.67);
    let busy = now - fx.lastMove < 900;

    // ring + aura ease toward the pointer
    if (o.cursor || o.glow) {
      fx.rx += (fx.x - fx.rx) * k; fx.ry += (fx.y - fx.ry) * k;
      if (Math.abs(fx.x - fx.rx) > 0.15 || Math.abs(fx.y - fx.ry) > 0.15) busy = true;
      const at = fx.rx.toFixed(1) + 'px ' + fx.ry.toFixed(1) + 'px';
      fx.ring.style.translate = at;
      fx.aura.style.translate = at;
    }

    // card spotlight + tilt (the hovered card; cards that were left ease back to flat)
    const card = fx.card;
    if (card) {
      const r = card.getBoundingClientRect();
      const px = fx.x - r.left, py = fx.y - r.top;
      card.style.setProperty('--mx', px.toFixed(0) + 'px');
      card.style.setProperty('--my', py.toFixed(0) + 'px');
      card.style.setProperty('--sx', Math.max(0, Math.min(100, px / r.width * 100)).toFixed(0) + '%');
      const calm = !o.tilt || fx.down || fx.mode === 'text';
      const max = Math.min(4.2, 1500 / Math.max(r.width, r.height));
      let st = fx.tilt.get(card);
      if (!st) { st = { x: 0, y: 0 }; fx.tilt.set(card, st); }
      st.tx = calm ? 0 : -((py / r.height) * 2 - 1) * max;
      st.ty = calm ? 0 : ((px / r.width) * 2 - 1) * max;
    }
    fx.tilt.forEach((st, el) => {
      if (el !== card) { st.tx = 0; st.ty = 0; }
      st.x += (st.tx - st.x) * k * 0.9; st.y += (st.ty - st.y) * k * 0.9;
      const mag = Math.hypot(st.x, st.y);
      if (el !== card && mag < 0.02) { el.style.rotate = ''; el.style.removeProperty('--mx'); fx.tilt.delete(el); return; }
      if (mag > 0.01) { busy = true; el.style.rotate = st.x.toFixed(3) + ' ' + st.y.toFixed(3) + ' 0 ' + mag.toFixed(3) + 'deg'; }
      else if (!o.tilt) el.style.rotate = '';
    });

    // magnetic buttons: drift toward the pointer when it is near, spring back when it leaves
    if (o.magnet && fx.seen && !fx.down) {
      if (now - fx.magAt > 500) { fx.magList = Array.from(document.querySelectorAll(FX_MAGNETIC)); fx.magAt = now; }
      fx.magList.forEach(el => {
        if (el.disabled || el.offsetParent === null) return;
        let st = fx.magnet.get(el);
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2 - (st ? st.x : 0), cy = r.top + r.height / 2 - (st ? st.y : 0);
        const dx = fx.x - cx, dy = fx.y - cy, dist = Math.hypot(dx, dy);
        const reach = Math.max(r.width, r.height) / 2 + 64;
        if (dist < reach) {
          const pull = 1 - dist / reach;
          if (!st) { st = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 }; fx.magnet.set(el, st); }
          st.tx = Math.max(-9, Math.min(9, dx * 0.32 * (0.35 + pull)));
          st.ty = Math.max(-7, Math.min(7, dy * 0.4 * (0.35 + pull)));
        } else if (st) { st.tx = 0; st.ty = 0; }
      });
    } else fx.magnet.forEach(st => { st.tx = 0; st.ty = 0; });
    fx.magnet.forEach((st, el) => {
      st.vx = (st.vx + (st.tx - st.x) * 0.16) * 0.7; st.vy = (st.vy + (st.ty - st.y) * 0.16) * 0.7;
      st.x += st.vx; st.y += st.vy;
      if (!st.tx && !st.ty && Math.abs(st.x) < 0.03 && Math.abs(st.y) < 0.03 && Math.abs(st.vx) < 0.03 && Math.abs(st.vy) < 0.03) { el.style.translate = ''; fx.magnet.delete(el); return; }
      busy = true;
      el.style.translate = st.x.toFixed(2) + 'px ' + st.y.toFixed(2) + 'px';
    });

    // trail: a string of dots that shrinks and fades
    const ctx = fx.ctx, cutoff = now - FX_TRAIL_MS;
    while (fx.trail.length && fx.trail[0].t < cutoff) fx.trail.shift();
    if (fx.trail.length || fx.trailDirty) {
      ctx.setTransform(fx.dpr, 0, 0, fx.dpr, 0, 0);
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      const rgb = document.body.classList.contains('dark-mode') ? '124,196,255' : '45,127,196';
      for (const p of fx.trail) {
        const life = 1 - (now - p.t) / FX_TRAIL_MS;
        if (life <= 0) continue;
        ctx.beginPath();
        ctx.fillStyle = 'rgba(' + rgb + ',' + (0.5 * life * life).toFixed(3) + ')';
        ctx.arc(p.x, p.y, 0.8 + 3.4 * life, 0, 6.2832);
        ctx.fill();
      }
      fx.trailDirty = fx.trail.length > 0;
      busy = busy || fx.trail.length > 0;
    }
    if (busy) fx.raf = requestAnimationFrame(fxFrame);
  }

  function fxReset() {
    if (fx.card) fx.card.classList.remove('fx-hot');
    fx.card = null; fx.target = null; fx.mode = '';
    fx.tilt.forEach((st, el) => { el.style.rotate = ''; });
    fx.tilt.clear();
    fx.magnet.forEach((st, el) => { el.style.translate = ''; });
    fx.magnet.clear();
    fx.trail.length = 0;
    if (fx.ctx) fx.ctx.clearRect(0, 0, fx.canvas.width, fx.canvas.height);
  }

  // Applies fx.opts: html classes switch each effect's CSS, the settings switches mirror the state.
  function applyFx(persist) {
    const o = fx.opts, on = FX_CAPABLE && o.on;
    fx.on = on;
    if (on) fxBuild();
    const root = document.documentElement.classList;
    root.toggle('fx-on', on);
    root.toggle('fx-cur', on && o.cursor);
    root.toggle('fx-glow-on', on && o.glow);
    root.toggle('fx-tilt-on', on && o.tilt);
    fxReset();
    if (!on) { root.remove('fx-seen'); fx.seen = false; if (fx.raf) { cancelAnimationFrame(fx.raf); fx.raf = 0; } }
    document.getElementById('fxSubs').classList.toggle('collapsed', !o.on); // master off: the individual switches fold away
    document.getElementById('fxSettings').classList.toggle('fx-collapsed', !o.on); // and the tile gives its second row back to the grid
    document.querySelectorAll('#fxSettings .fx-switch, #fxSettings .fx-card').forEach(btn => {
      const key = btn.dataset.fx;
      btn.setAttribute('aria-checked', o[key] ? 'true' : 'false');
      if (key !== 'on') btn.disabled = !o.on;
    });
    if (persist) { try { localStorage.setItem(FX_KEY, JSON.stringify(o)); } catch (e) { /* storage unavailable */ } }
    if (on) fxKick();
  }

  window.addEventListener('pointermove', fxOnMove, { passive: true });
  // Click ripple: a ring spreads out from the click point and removes itself when its animation ends
  function fxRipple(x, y) {
    const r = document.createElement('div');
    r.className = 'fx-ripple';
    r.setAttribute('aria-hidden', 'true');
    r.style.translate = x + 'px ' + y + 'px';
    r.addEventListener('animationend', () => r.remove());
    document.body.appendChild(r);
  }
  window.addEventListener('pointerdown', e => { if (fx.on && fx.opts.ripple && e.pointerType !== 'touch' && e.button === 0) fxRipple(e.clientX, e.clientY); }, { passive: true });
  window.addEventListener('pointerdown', e => { if (fx.on && e.pointerType !== 'touch') { fx.down = true; fx.ring.classList.add('fx-down'); fx.dot.classList.add('fx-down'); fxKick(); } }, { passive: true });
  window.addEventListener('pointerup', () => { if (fx.on) { fx.down = false; fx.ring.classList.remove('fx-down'); fx.dot.classList.remove('fx-down'); fxKick(); } }, { passive: true });
  document.addEventListener('pointerout', e => { if (fx.on && !e.relatedTarget) { document.documentElement.classList.remove('fx-seen'); fxSetTarget(null); fx.seen = false; fxKick(); } });
  window.addEventListener('scroll', () => { if (fx.on && fx.seen) { fxSetTarget(document.elementFromPoint(fx.x, fx.y)); fxKick(); } }, { passive: true });
  window.addEventListener('resize', fxResizeCanvas);
  document.getElementById('fxSettings').addEventListener('click', e => {
    const btn = e.target.closest('.fx-switch, .fx-card');
    if (!btn || btn.disabled) return;
    fx.opts[btn.dataset.fx] = !fx.opts[btn.dataset.fx];
    applyFx(true);
  });

  // ========================================================================
  // 12. STARTUP
  // Load saved data and paint the first frame. Order matters here.
  // ========================================================================

  // Static face (ticks + numbers) is built once.
  (function buildClockFace() {
    const ticks = document.getElementById('clockTicks');
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 60; i++) {
      const major = i % 5 === 0;
      const a = i * 6 * Math.PI / 180;
      const r1 = 67, r2 = major ? 61 : 64;
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('class', 'clock-tick' + (major ? ' major' : ''));
      line.setAttribute('x1', (100 + r1 * Math.sin(a)).toFixed(2));
      line.setAttribute('y1', (100 - r1 * Math.cos(a)).toFixed(2));
      line.setAttribute('x2', (100 + r2 * Math.sin(a)).toFixed(2));
      line.setAttribute('y2', (100 - r2 * Math.cos(a)).toFixed(2));
      frag.appendChild(line);
      if (major) {
        const n = i / 5 || 12;
        const t = document.createElementNS(SVG_NS, 'text');
        t.setAttribute('class', 'clock-num');
        t.setAttribute('x', (100 + 52 * Math.sin(a)).toFixed(2));
        t.setAttribute('y', (100 - 52 * Math.cos(a)).toFixed(2));
        t.textContent = n;
        frag.appendChild(t);
      }
    }
    ticks.appendChild(frag);
  })();


  try {
    userName = localStorage.getItem('cmoUserName') || '';
    holidays = new Set(JSON.parse(localStorage.getItem('cmoHolidays') || '[]').filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)));
    const pay = JSON.parse(localStorage.getItem('cmoPay') || '{}') || {};
    monthlySalary = Number.isFinite(Number(pay.salary)) && Number(pay.salary) > 0 ? Number(pay.salary) : 0;
    Object.entries(pay.leave && typeof pay.leave === 'object' ? pay.leave : {}).forEach(([d, t]) => {
      // a holiday marked on another device wins over a leave type for the same day
      if (/^\d{4}-\d{2}-\d{2}$/.test(d) && LEAVE_LABEL[t] && !holidays.has(d)) leaveDays.set(d, t);
    });
  } catch (e) { /* storage unavailable or corrupt: start with no holidays */ }

  // Phones: the bottom bar steps aside while a text, number, date or time field is focused
  const kbField = t => t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !/^(checkbox|radio|button|submit|file|range)$/.test(t.type || '');
  document.addEventListener('focusin', e => { if (kbField(e.target)) document.body.classList.add('kb-open'); });
  document.addEventListener('focusout', () => document.body.classList.remove('kb-open'));

  loadShiftStateFromStorage();

  loadLogEntriesFromStorage();
  if (pendingEnded && logForShiftDay()) setShiftEnded(true, pendingEnded); // the shift's day is still logged: it stays ended
  pendingEnded = null;

  renderLogList();

  calculateLog();

  refreshCalendar('current');

  calculate();

  dateBanner.textContent = new Date().toLocaleDateString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric'
  });

  let tickTimer = setInterval(tick, 1000);

  setUserName(userName, false); // just paint the saved name; nothing to write yet

  placePlanCards();
  fx.opts = fxLoadPrefs();
  applyFx(false);
  if (!FX_CAPABLE) document.getElementById('fxSettings').hidden = true; // touch screens and "reduce motion" have no pointer effects

  try { savedView = localStorage.getItem('cmoView'); } catch (e) { /* storage unavailable */ }

  switchView(savedView === 'log' || savedView === 'me' ? savedView : 'overview', false);

  // ========================================================================
  // 13. MASCOT
  // CRT character from page-mascot (MIT): follows the cursor, reacts when poked.
  // ========================================================================

  // Mascot: nine head directions + nine expressions, each a 3x3 sprite sheet.
  // Based on page-mascot (https://github.com/nilbuild/page-mascot), MIT License, (c) Kamran Ahmed. CRT character, sheets resized.
  (function () {
    const DIR_SHEET = 'data:image/webp;base64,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';
    const REACT_SHEET = 'data:image/webp;base64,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';
    const DIRECTIONS = ['up-left', 'up', 'up-right', 'left', 'center', 'right', 'down-left', 'down', 'down-right'];
    const REACTIONS = ['blink', 'heart', 'sparkle', 'surprised', 'wink', 'bashful', 'sleepy', 'dizzy', 'delighted'];
    const CLOCKWISE = ['right', 'down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right'];
    const SECTOR = (Math.PI * 2) / CLOCKWISE.length, HYSTERESIS = 0.12, DEAD_ZONE = 70;
    const PAYOFFS = ['heart', 'sparkle', 'delighted'];
    const BOOP_PAYOFF = 120, BOOP_END = 560, SQUASH_MS = 420, DIZZY_AFTER = 4, DIZZY_WINDOW = 1600, DIZZY_END = 1100;
    const SQUASH = [
      { transform: 'scale(1, 1)', easing: 'ease-in' },
      { transform: 'scale(1.10, 0.86)', offset: 0.18, easing: 'ease-out' },
      { transform: 'scale(0.95, 1.08)', offset: 0.45, easing: 'ease-in-out' },
      { transform: 'scale(1.03, 0.97)', offset: 0.72, easing: 'ease-in-out' },
      { transform: 'scale(1, 1)' }
    ];

    const btn = document.getElementById('mascot');
    const squash = document.getElementById('mascotSquash');
    const dirLayer = document.getElementById('mascotDir');
    const reactLayer = document.getElementById('mascotReact');
    if (!btn) return;
    dirLayer.style.backgroundImage = 'url(' + DIR_SHEET + ')';
    reactLayer.style.backgroundImage = 'url(' + REACT_SHEET + ')';

    const cell = (el, i) => { el.style.backgroundPosition = (i % 3) * 50 + '% ' + Math.floor(i / 3) * 50 + '%'; };
    const setDirection = d => cell(dirLayer, DIRECTIONS.indexOf(d));
    const setReaction = r => {
      reactLayer.style.opacity = r ? 1 : 0;
      dirLayer.style.opacity = r ? 0 : 1;
      cell(reactLayer, REACTIONS.indexOf(r || 'blink'));
    };
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    setDirection('center');
    setReaction(null);

    // head follows the pointer: a mouse / trackpad, or a finger on touch screens
    let sector = -1, pointer = null, releaseTimer = 0;
    let aimQueued = false;
    const aim = () => { // pointermove can fire faster than the screen draws; look once per frame
      if (aimQueued) return;
      aimQueued = true;
      requestAnimationFrame(() => { aimQueued = false; aimNow(); });
    };
    const aimNow = () => {
      if (!pointer) return;
      const box = btn.getBoundingClientRect();
      const dx = pointer.x - (box.left + box.width / 2);
      const dy = pointer.y - (box.top + box.height / 2);
      if (Math.hypot(dx, dy) < DEAD_ZONE) { sector = -1; setDirection('center'); return; }
      const angle = Math.atan2(dy, dx);
      if (sector !== -1 && Math.abs(wrap(angle - sector * SECTOR)) < SECTOR / 2 + HYSTERESIS) return;
      sector = (Math.round(angle / SECTOR) + CLOCKWISE.length) % CLOCKWISE.length;
      setDirection(CLOCKWISE[sector]);
    };
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      window.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; pointer = { x: e.clientX, y: e.clientY }; aim(); }, { passive: true });
    }
    // Touch: look at the finger while it is down (touch events keep firing while the page scrolls), then glance back to the middle
    const touchAt = e => {
      const t = e.touches[0] || e.changedTouches[0];
      if (!t) return;
      clearTimeout(releaseTimer);
      pointer = { x: t.clientX, y: t.clientY };
      aim();
    };
    window.addEventListener('touchstart', touchAt, { passive: true });
    window.addEventListener('touchmove', touchAt, { passive: true });
    const touchDone = e => {
      if (e.touches.length) return; // another finger is still down
      clearTimeout(releaseTimer);
      releaseTimer = setTimeout(() => { pointer = null; sector = -1; setDirection('center'); }, 1800);
    };
    window.addEventListener('touchend', touchDone, { passive: true });
    window.addEventListener('touchcancel', touchDone, { passive: true });
    window.addEventListener('scroll', aim, { passive: true });

    // poke it: blink, then a happy face; poke it four times quickly and it gets dizzy
    let timers = [], boops = { count: 0, at: 0 };
    btn.addEventListener('click', () => {
      timers.forEach(clearTimeout); timers = [];
      const later = (ms, next) => timers.push(setTimeout(() => setReaction(next), ms));
      const now = Date.now();
      boops.count = now - boops.at < DIZZY_WINDOW ? boops.count + 1 : 1;
      boops.at = now;
      if (boops.count >= DIZZY_AFTER) {
        boops.count = 0;
        setReaction('dizzy');
        later(DIZZY_END, null);
      } else {
        setReaction('blink');
        later(BOOP_PAYOFF, PAYOFFS[(boops.count - 1) % PAYOFFS.length]);
        later(BOOP_END, null);
      }
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      squash.animate(SQUASH, { duration: SQUASH_MS, easing: 'linear' });
    });
  })();
}
