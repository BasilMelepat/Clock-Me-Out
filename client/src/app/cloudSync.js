// Cloud sync engine. Runs once, before the app core: loads the cloud copy, then calls window.clkStartApp (see boot.js).
// Body is unchanged from the old app.html head script, wrapped so it can be imported.
export function initCloudSync() {
/* ===== Cloud sync engine (added for the MERN version) =====
   The cloud is the only source of truth. Every time the app opens it loads your data from the cloud first and replaces
   whatever is on this device, so an old copy on a device is never trusted. The device copy is scratch space for the open page.
   Every save names the cloud version it was based on, and the server refuses a save based on an old version, so a stale
   device can never overwrite newer data. When two devices both changed something, the changes are merged, not replaced. */
(function () {
  var KEYS = ['cmoLogEntries', 'cmoLogEntryCount', 'cmoShiftState', 'cmoHolidays', 'cmoPay', 'cmoUserName'];
  var LS = window.localStorage, SP = Storage.prototype;
  var _get = SP.getItem, _set = SP.setItem, _rem = SP.removeItem, _clr = SP.clear;
  var token = null, api = null;
  try { token = _get.call(LS, 'clk_token'); api = _get.call(LS, 'clk_api'); } catch (e) {}

  if (!token || !api) { // not signed in: save nothing and go to the sign-in page
    SP.setItem = SP.removeItem = SP.clear = function () {};
    document.documentElement.style.visibility = 'hidden';
    location.replace('/');
    return;
  }
  try { _rem.call(LS, 'clk_synced'); } catch (e) {} // marker from older versions, no longer used

  // The shift state carries a savedAt timestamp that changes on every save; it must not count as a change.
  function strip(k, v) {
    if (k === 'cmoShiftState' && typeof v === 'string') { try { var o = JSON.parse(v); if (o && typeof o === 'object') { delete o.savedAt; return JSON.stringify(o); } } catch (e) {} }
    return v;
  }
  function same(k, a, b) { return strip(k, a) === strip(k, b); }
  function norm(o) { var a = []; KEYS.forEach(function (k) { if (o && typeof o[k] === 'string') a.push([k, strip(k, o[k])]); }); return JSON.stringify(a); }
  function snap() { var o = {}; KEYS.forEach(function (k) { var v = _get.call(LS, k); if (v !== null) o[k] = v; }); return o; }
  function read(key) { try { return JSON.parse(_get.call(LS, key) || 'null'); } catch (e) { return null; } }
  function write(key, val) { try { if (val === null) _rem.call(LS, key); else _set.call(LS, key, JSON.stringify(val)); } catch (e) {} }
  function setLast() { try { _set.call(LS, 'clk_last', String(Date.now())); } catch (e) {} }
  function headers() { return { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }; }
  function emit(state, message, manual) {
    try { window.dispatchEvent(new CustomEvent('clk-sync', { detail: { state: state, message: message || '', manual: !!manual } })); } catch (e) {}
  }

  var leaving = false;
  function leave(wipe) {
    leaving = true;
    try {
      _rem.call(LS, 'clk_token');
      if (wipe) ['clk_pending', 'clk_stash', 'clk_last', 'clk_user', 'clk_uid'].concat(KEYS).forEach(function (k) { _rem.call(LS, k); });
    } catch (e) {}
    location.replace('/');
  }

  // ---------- merging two devices' changes ----------
  function arr(v) { try { var a = JSON.parse(v); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function eKey(e) { return e && e.date ? 'd:' + e.date : 'i:' + (e && e.id); }
  function mapOf(list) { var m = {}; list.forEach(function (e) { m[eKey(e)] = e; }); return m; }
  function jsonEq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  // Log days are matched by date. Start from the cloud's days, then apply what changed on this device since it loaded the cloud copy.
  function mergeEntries(base, local, remote) {
    var b = mapOf(base), l = mapOf(local), out = mapOf(remote), k;
    for (k in l) if (!(k in b) || !jsonEq(l[k], b[k])) out[k] = l[k];                       // added or edited here
    for (k in b) if (!(k in l) && k in out && jsonEq(out[k], b[k])) delete out[k];          // deleted here, untouched elsewhere
    var list = Object.keys(out).map(function (x) { return out[x]; });
    list.sort(function (x, y) { return (x.date || '').localeCompare(y.date || '') || (x.id || 0) - (y.id || 0); });
    var seen = {}, max = 0;
    list.forEach(function (e) { if (e.id > max) max = e.id; });
    list.forEach(function (e) { if (!e.id || seen[e.id]) e.id = ++max; seen[e.id] = 1; }); // ids stay unique
    return list;
  }
  function mergeSets(base, local, remote) {
    var b = new Set(base), l = new Set(local), out = new Set(remote);
    local.forEach(function (x) { if (!b.has(x)) out.add(x); });
    base.forEach(function (x) { if (!l.has(x)) out.delete(x); });
    return Array.from(out).sort();
  }
  // Salary and leave: { salary: number, leave: { 'YYYY-MM-DD': 'paid' | 'paidHalf' | 'unpaidHalf' } }
  function payOf(v) {
    var o = null; try { o = JSON.parse(v); } catch (e) {}
    if (!o || typeof o !== 'object' || Array.isArray(o)) o = {};
    var leave = o.leave && typeof o.leave === 'object' && !Array.isArray(o.leave) ? o.leave : {};
    return { salary: Number(o.salary) || 0, leave: leave };
  }
  function mergePay(base, local, remote, preferRemote) {
    var b = payOf(base), l = payOf(local), r = payOf(remote), out = { salary: 0, leave: {} }, k;
    out.salary = l.salary === b.salary ? r.salary : r.salary === b.salary ? l.salary : (preferRemote ? r.salary : l.salary);
    for (k in r.leave) out.leave[k] = r.leave[k];
    for (k in l.leave) if (b.leave[k] !== l.leave[k]) out.leave[k] = l.leave[k];                          // added or changed here
    for (k in b.leave) if (!(k in l.leave) && out.leave[k] === b.leave[k]) delete out.leave[k];          // removed here, untouched elsewhere
    var sorted = {}; Object.keys(out.leave).sort().forEach(function (d) { sorted[d] = out.leave[d]; });
    return JSON.stringify({ salary: out.salary, leave: sorted });
  }
  // preferRemote: for single values changed in both places, take the cloud's (used when recovering a set-aside copy)
  function mergeState(base, local, remote, preferRemote) {
    var out = {};
    KEYS.forEach(function (k) {
      var b = base[k], l = local[k], r = remote[k];
      if (same(k, l, b)) { if (r !== undefined) out[k] = r; return; }   // not changed here: the cloud's value
      if (same(k, r, b)) { if (l !== undefined) out[k] = l; return; }   // changed only here: ours
      if (k === 'cmoLogEntries') out[k] = JSON.stringify(mergeEntries(arr(b), arr(l), arr(r)));
      else if (k === 'cmoHolidays') out[k] = JSON.stringify(mergeSets(arr(b), arr(l), arr(r)));
      else if (k === 'cmoPay') out[k] = mergePay(b, l, r, preferRemote);
      else if (preferRemote && r !== undefined) out[k] = r;
      else if (l !== undefined) out[k] = l;
      else if (r !== undefined) out[k] = r;
    });
    if (out.cmoLogEntries) { // the next new id must be above every id in use
      var mx = 0; arr(out.cmoLogEntries).forEach(function (e) { if (e.id > mx) mx = e.id; });
      out.cmoLogEntryCount = String(Math.max(mx, Number(out.cmoLogEntryCount) || 0));
    }
    return out;
  }
  // Does this device have days or holidays that the cloud copy lacks?
  function richer(local, srv) {
    var have = mapOf(arr(srv.cmoLogEntries)), list = arr(local.cmoLogEntries), i;
    for (i = 0; i < list.length; i++) if (!(eKey(list[i]) in have)) return true;
    var h = new Set(arr(srv.cmoHolidays).concat(Object.keys(payOf(srv.cmoPay).leave)));
    return arr(local.cmoHolidays).concat(Object.keys(payOf(local.cmoPay).leave)).some(function (x) { return !h.has(x); });
  }

  // ---------- talking to the cloud ----------
  var baseVer = 0, baseData = {}, ready = false, busy = false, timer = null;
  function dirty() { return ready && norm(snap()) !== norm(baseData); }
  function setLocal(data) { KEYS.forEach(function (k) { if (typeof data[k] === 'string') _set.call(LS, k, data[k]); else _rem.call(LS, k); }); }
  function saved(data, ver) { baseVer = ver; baseData = data; write('clk_pending', null); setLast(); }
  function reloadSoon() { try { if (window.clkBeforeApply) window.clkBeforeApply(); } catch (e) {} setTimeout(function () { location.reload(); }, 350); }

  function request(method, path, body, keepalive, signal) {
    return fetch(api + path, { method: method, headers: headers(), body: body ? JSON.stringify(body) : undefined, keepalive: !!keepalive, cache: 'no-store', signal: signal }).then(function (r) {
      if (r.status === 401 || r.status === 403) { leave(false); throw new Error('session'); }
      return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, ok: r.ok, json: j }; });
    }, function () { throw new Error('Couldn\'t reach the server. Check your connection.'); });
  }
  function fail(res) { return new Error((res.json && res.json.error) || ('Server error ' + res.status)); }
  function put(data, ver, force) {
    return request('PUT', '/state', { data: data, baseVersion: ver, force: !!force }).then(function (r) {
      if (r.status === 409) return { conflict: true };
      if (!r.ok) throw fail(r);
      return { version: r.json.version };
    });
  }

  function schedule() { clearTimeout(timer); if (!dirty()) return; timer = setTimeout(function () { sync({}); }, 1200); }

  // o.force: 'up' (replace the cloud with this device) or 'down' (replace this device with the cloud). Otherwise: sync safely.
  function sync(o) {
    o = o || {};
    if (!ready || busy) return Promise.resolve();
    busy = true;
    emit('syncing', '', o.manual);
    var attempts = 0;
    function finish(msg) { busy = false; emit('ok', msg, o.manual); }
    function adopt(data, ver, msg) { setLocal(data); saved(data, ver); finish(msg); reloadSoon(); } // take this copy and reload onto it
    function again() { if (++attempts > 3) throw new Error('The cloud changed while saving. Try again in a moment.'); return once(); }
    function once() {
      return request('GET', '/state').then(function (res) {
        if (!res.ok) throw fail(res);
        var srv = res.json.data || {}, ver = res.json.version || 0, local = snap(), changed = norm(local) !== norm(baseData);
        if (o.force === 'down') {
          if (!res.json.data) throw new Error('There is nothing in the cloud to restore yet.');
          return adopt(srv, ver, 'Restored from the cloud ✓');
        }
        if (o.force === 'up') return put(local, ver, true).then(function (r) { saved(local, r.version); finish('Uploaded to the cloud ✓'); });
        if (norm(srv) === norm(local)) { saved(srv, ver); return finish('Already up to date ✓'); }
        if (ver === baseVer) { // the cloud is unchanged since this page loaded it
          if (!changed) return finish('Already up to date ✓');
          return put(local, ver).then(function (r) {
            if (r.conflict) return again();
            saved(local, r.version); finish('Synced to the cloud ✓');
            if (norm(snap()) !== norm(local)) schedule();
          });
        }
        if (!changed) return adopt(srv, ver, 'Updated from the cloud ✓'); // another device saved and nothing here needs keeping
        var merged = mergeState(baseData, local, srv); // both changed: combine them
        return put(merged, ver).then(function (r) {
          if (r.conflict) return again();
          if (norm(merged) === norm(local)) { saved(merged, r.version); return finish('Synced to the cloud ✓'); }
          adopt(merged, r.version, 'Merged with changes from another device ✓');
        });
      });
    }
    return once().catch(function (e) { busy = false; if (e.message !== 'session') emit('err', e.message, o.manual); });
  }

  // Last-chance save when the page is hidden or closed. It still names its base version, so it cannot overwrite newer data.
  // The unsaved copy is kept until the cloud confirms, and is merged in at the next start if this attempt did not get through.
  function flush() {
    clearTimeout(timer); timer = null;
    if (!dirty()) return;
    var s = snap(), body = JSON.stringify({ data: s, baseVersion: baseVer });
    write('clk_pending', { baseVer: baseVer, baseData: baseData, data: s, at: Date.now() });
    try { fetch(api + '/state', { method: 'PUT', headers: headers(), body: body, keepalive: body.length < 60000 }).catch(function () {}); } catch (e) {}
  }

  SP.setItem = function (k) { _set.apply(this, arguments); if (this === LS && KEYS.indexOf(String(k)) > -1) schedule(); };
  SP.removeItem = function (k) { _rem.apply(this, arguments); if (this === LS && KEYS.indexOf(String(k)) > -1) schedule(); };
  SP.clear = function () { _clr.apply(this, arguments); if (this === LS) schedule(); };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); else sync({}); });
  window.addEventListener('focus', function () { sync({}); });

  // ---------- start-up: cloud first, strictly ----------
  (function startUp() {
    var ctl = window.AbortController ? new AbortController() : null;
    var cut = setTimeout(function () { if (ctl) ctl.abort(); }, 10000), note = '';
    fetch(api + '/auth/me', { headers: headers(), cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (j && j.user) write('clk_user', { name: j.user.name, email: j.user.email, picture: j.user.picture });
    }).catch(function () {});
    request('GET', '/state', null, false, ctl ? ctl.signal : undefined).then(function (res) {
      clearTimeout(cut);
      if (!res.ok) throw fail(res);
      var srv = res.json.data || {}, ver = res.json.version || 0, local = snap(), pend = read('clk_pending');
      if (pend && pend.data) { // changes from an earlier visit that never got confirmed: merge them into the cloud copy
        var merged = mergeState(pend.baseData || {}, pend.data, srv);
        setLocal(merged); baseVer = ver; baseData = srv;
        if (norm(merged) === norm(srv)) { saved(srv, ver); return; }
        return put(merged, ver).then(function (r) {
          if (r.conflict) throw new Error('The cloud changed while loading. Please try again.');
          saved(merged, r.version);
        });
      }
      if (!res.json.data && Object.keys(local).length) { // brand-new cloud account, data already on this device: upload it
        baseVer = ver; baseData = {};
        return put(local, ver).then(function (r) { if (r.conflict) throw new Error('The cloud changed while loading. Please try again.'); saved(local, r.version); });
      }
      if (richer(local, srv)) { // never silently throw away days that only this device has
        write('clk_stash', { at: Date.now(), data: local });
        note = 'This device had days the cloud did not have, so they were set aside, not deleted. Open Settings, Your data, Recover to add them back.';
      }
      setLocal(srv); saved(srv, ver);
    }).then(function () {
      if (leaving) return;
      ready = true; window.clkLoadNote = note;
      if (window.clkStartApp) window.clkStartApp();
    }).catch(function (e) {
      clearTimeout(cut);
      if (leaving || e.message === 'session') return;
      var msg = e.message || 'Something went wrong';
      if (window.clkLoadFail) window.clkLoadFail('Could not load your data. ' + msg);
    });
  })();

  var user = read('clk_user') || {};
  window.clkCloud = {
    email: user.email || '',
    state: function () { return { dirty: dirty(), conflict: false, busy: busy, lastSyncAt: Number(_get.call(LS, 'clk_last')) || 0 }; },
    sync: function (o) { return sync(o || { manual: true }); },
    signOut: function () { // never sign out while changes here are still unsaved
      sync({ manual: true }).then(function () {
        if (dirty()) { emit('err', 'Your latest changes could not be saved, so you were not signed out.', true); return; }
        leave(true);
      });
    },
    stash: function () { var s = read('clk_stash'); return s && s.data ? { at: s.at, days: arr(s.data.cmoLogEntries).length } : null; },
    dismissStash: function () { _rem.call(LS, 'clk_stash'); },
    // Add the set-aside days back to the cloud copy (a merge: nothing already in the cloud is removed)
    recoverStash: function () {
      var s = read('clk_stash');
      if (!s || !s.data) return Promise.reject(new Error('Nothing to recover.'));
      return request('GET', '/state').then(function (res) {
        if (!res.ok) throw fail(res);
        var merged = mergeState({}, s.data, res.json.data || {}, true);
        return put(merged, res.json.version || 0).then(function (r) {
          if (r.conflict) throw new Error('The cloud changed. Please try again.');
          _rem.call(LS, 'clk_stash'); setLocal(merged); saved(merged, r.version);
          emit('ok', 'Added back to the cloud ✓', true); reloadSoon();
        });
      });
    },
    history: function () { return request('GET', '/state/history').then(function (r) { if (!r.ok) throw fail(r); return r.json.items || []; }); },
    restoreVersion: function (id) {
      return request('POST', '/state/restore', { id: id }).then(function (r) {
        if (!r.ok) throw fail(r);
        setLocal(r.json.data || {}); saved(r.json.data || {}, r.json.version);
        emit('ok', 'Version restored ✓', true); reloadSoon();
      });
    }
  };
})();
}
