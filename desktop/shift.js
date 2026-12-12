'use strict';
// Pure logic: turns the app's saved `cmoShiftState` into what the tray and widget show. No Electron imports (unit-testable).

const pad = (n) => String(n).padStart(2, '0');
const clamp01 = (n) => Math.min(1, Math.max(0, n));
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

const fmtClock = (ts) => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function fmtHMS(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 3600)}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
}

function fmtHM(ms) {
  const mins = Math.max(0, Math.ceil(ms / 60000));
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${pad(mins % 60)}m` : `${mins}m`;
}

// Same drop rule as the app: a shift saved on an earlier day is ignored unless it is an overnight shift still running.
function parseShift(raw, now = Date.now()) {
  let s = null;
  try {
    s = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch { /* corrupt value: treat as no shift */ }
  if (!s || typeof s !== 'object' || typeof s.savedAt !== 'number' || !s.clockIn) return { kind: 'none' };

  const running = typeof s.endsAt === 'number' && s.endsAt > now && typeof s.ended !== 'number';
  if (!sameDay(s.savedAt, now) && !running) return { kind: 'none' };

  const [h, m] = String(s.clockIn).split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return { kind: 'none' };
  const start = new Date(typeof s.anchor === 'number' ? s.anchor : s.savedAt);
  start.setHours(0, 0, 0, 0);
  start.setMinutes(h * 60 + m);

  if (typeof s.ended === 'number') return { kind: 'ended', startMs: start.getTime(), endedAt: s.ended };
  if (typeof s.endsAt !== 'number') return { kind: 'none' };
  return { kind: 'shift', startMs: start.getTime(), endsAt: s.endsAt };
}

function describeShift(p, now, signedIn = true) {
  if (!signedIn) {
    return { phase: 'signedout', label: 'CLOCK ME OUT', big: '--:--', sub: 'Open the app to sign in', subShort: 'Sign in', fraction: 0, tip: 'Clock me Out: signed out', trayTitle: '' };
  }
  if (p.kind === 'ended') {
    return { phase: 'ended', label: 'SHIFT ENDED', big: fmtClock(p.endedAt), sub: 'Go home 🏡', subShort: 'Go home', fraction: 1, tip: `Shift ended at ${fmtClock(p.endedAt)}`, trayTitle: 'Done' };
  }
  if (p.kind !== 'shift') {
    return { phase: 'none', label: 'NO SHIFT', big: '--:--', sub: 'Clock in from the app', subShort: 'No shift', fraction: 0, tip: 'Clock me Out: no shift running', trayTitle: '' };
  }
  if (now < p.startMs) {
    return {
      phase: 'pending', label: 'CLOCK-IN IN', big: fmtHMS(p.startMs - now), sub: `Starts ${fmtClock(p.startMs)}`, subShort: `At ${fmtClock(p.startMs)}`, fraction: 0,
      tip: `Shift starts ${fmtClock(p.startMs)}`, trayTitle: fmtHM(p.startMs - now),
    };
  }
  const outAt = fmtClock(p.endsAt);
  const left = p.endsAt - now;
  if (left > 0) {
    const day = sameDay(p.endsAt, now) ? '' : ' (tomorrow)';
    return {
      phase: 'running', label: 'TIME LEFT', big: fmtHMS(left), sub: `Clock out ${outAt}${day}`, subShort: `Out ${outAt}${day ? ' +1' : ''}`,
      fraction: clamp01((now - p.startMs) / Math.max(1, p.endsAt - p.startMs)),
      tip: `Clock out ${outAt} · ${fmtHM(left)} left`, trayTitle: fmtHM(left), msLeft: left, endsAt: p.endsAt, outAt,
    };
  }
  return {
    phase: 'overtime', label: 'PAST CLOCK-OUT', big: `+${fmtHMS(-left)}`, sub: `Clock out was ${outAt}`, subShort: `Was ${outAt}`, fraction: 1,
    tip: `Past clock-out (${outAt}) by ${fmtHM(-left)}`, trayTitle: `+${fmtHM(-left)}`, msOver: -left, endsAt: p.endsAt, outAt,
  };
}

module.exports = { parseShift, describeShift, fmtHMS, fmtHM, fmtClock };
