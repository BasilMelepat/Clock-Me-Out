'use strict';
const assert = require('node:assert/strict');
const { parseShift, describeShift, fmtHMS, fmtHM } = require('../shift.js');

const at = (h, m = 0) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.getTime(); };
const state = (o) => JSON.stringify({ clockIn: '09:00', savedAt: at(9), anchor: at(0), ...o });

assert.equal(fmtHMS(3725000), '1:02:05');
assert.equal(fmtHM(90 * 60000), '1h 30m');
assert.equal(fmtHM(59 * 60000 + 1), '1h 00m');

assert.equal(parseShift(null).kind, 'none');
assert.equal(parseShift('{bad').kind, 'none');
assert.equal(parseShift(state({ clockIn: '' })).kind, 'none');

const run = parseShift(state({ endsAt: at(18) }), at(15));
assert.equal(run.kind, 'shift');
const v = describeShift(run, at(15));
assert.equal(v.phase, 'running');
assert.equal(v.big, '3:00:00');
assert.match(v.subShort, /^Out /);
assert.ok(Math.abs(v.fraction - 6 / 9) < 1e-9);

assert.equal(describeShift(run, at(8)).phase, 'pending');
assert.equal(describeShift(run, at(18, 5)).phase, 'overtime');
assert.equal(describeShift(run, at(18, 5)).big, '+0:05:00');

const ended = parseShift(state({ endsAt: null, ended: at(17, 30) }), at(18));
assert.equal(describeShift(ended, at(18)).phase, 'ended');

// yesterday's finished shift is dropped; an overnight shift still running is kept
const old = { savedAt: at(9) - 86400000, anchor: at(0) - 86400000 };
assert.equal(parseShift(state({ ...old, endsAt: at(18) - 86400000 }), at(10)).kind, 'none');
assert.equal(parseShift(state({ ...old, endsAt: at(2) }), at(1)).kind, 'shift');

assert.equal(describeShift(run, at(15), false).phase, 'signedout');
console.log('shift.js: all tests passed');
