/**
 * test_site.js - node tools/test_site.js
 * Checks the workshop, the generator, the drill and the lab presets against an independent solution of every circuit.
 * The independent solver knows nothing of engine.js: it finds the base current by bisection on Kirchhoff's two loops.
 */
'use strict';
const path = require('path'), R = path.join(__dirname, '..');
global.BjtVisuals = require(R + '/visuals.js');
const E = require(R + '/engine.js'), X = require(R + '/exercises.js');
const fails = []; let n = 0;
const ok = function (c, m) { n++; if (!c) fails.push(m); };
const near = function (a, b, t) { return Math.abs(a - b) <= (t || 1e-6) * Math.max(1, Math.abs(b)); };

/** Base voltage balance for a given base current (A); the collector takes beta*ib, or what the branch allows at 0.2 V. */
function kirchhoff(c) {
  const re = c.RE_ohm || 0, vbe = 0.7, sat = 0.2, top = c.VCC_V - (c.VD_V || 0), src = c.Vi_V === undefined ? top : c.Vi_V, vc = top - (c.VLED_V || 0);
  const icOf = function (ib) { const lim = (vc - sat - ib * re) / (c.RC_ohm + re); return Math.max(0, Math.min(c.beta * ib, lim)); };
  const err = function (ib, ic) { const vb = vbe + (ib + ic) * re, i2 = c.R2_ohm ? vb / c.R2_ohm : 0; return src - (ib + i2) * c.RB_ohm - vb; };
  const root = function (f) { if (err(0, 0) <= 0) return 0; let lo = 0, hi = src / c.RB_ohm; for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (err(m, f(m)) > 0) lo = m; else hi = m; } return (lo + hi) / 2; };
  const ib = root(icOf), ic = icOf(ib), ia = root(function (x) { return c.beta * x; });
  return { ib: ib, ic: ic, vce: top - (c.VLED_V || 0) * (ic > 0) - ic * c.RC_ohm - (ic + ib) * re, sat: ib > 0 && ic < c.beta * ib * (1 - 1e-9), ia: ia, vceA: vc - c.beta * ia * c.RC_ohm - (c.beta + 1) * ia * re, lim: (vc - sat) / (c.RC_ohm + re), top: top, vc: vc, src: src };
}
/** What every part of an exercise must be, by its id, from the circuit alone. */
function want(id, c, k) {
  const b = id.replace(/\d+$/, ''), ic = c.beta * k.ia;
  return { ib: k.ia * 1e6, ic: ic * 1e3, dem: ic * 1e3, vce: k.vceA, max: k.lim * 1e3, real: k.ic * 1e3, rc: c.RC_ohm / 1e3, rb: c.RB_ohm / 1e3, ibc: k.ia * 1e6, a: k.vc / c.RC_ohm * 1e3, b: k.vc, ie: (c.beta + 1) * k.ia * 1e3, ve: (c.beta + 1) * k.ia * c.RE_ohm,
    ibm: k.lim / c.beta * 1e6, rbm: (k.src - 0.7) / (k.lim / c.beta) / 1e3, vcc: c.VCC_V, beta: c.beta, i: NaN }[b];
}
function checkEx(e) {
  X.validateExercise(e).forEach(function (m) { ok(false, m); });
  e.figures.forEach(function (f) { ok(/^<svg/.test(f.svg()) && !/NaN|undefined|Infinity/.test(f.svg()), e.id + ' figure'); });
  const text = JSON.stringify(e.parts) + e.textHe;
  ok(!/NaN|undefined|Infinity|—|–/.test(text), e.id + ' text');
  if (e.lab) {
    const c = e.lab.cfg, k = kirchhoff(c);
    ok(!E.isReservedBias(c) && !E.isReservedSwitch(c), e.id + ' uses a blocked circuit');
    e.parts.forEach(function (p) {
      if (p.kind === 'num') {
        if (/^i[12]$/.test(p.id)) { ok(near(p.expected, p.id === 'i1' ? (c.VCC_V - 0.7) / c.RB_ohm * 1e6 : 0.7 / c.R2_ohm * 1e6, 1e-4), e.id + ' ' + p.id); return; }
        if (/^vo/.test(p.id)) { ok(p.expected === (p.id === 'voh' ? 0.2 : c.VCC_V), e.id + ' ' + p.id); ok(k.sat, e.id + ' pulse not saturated'); return; }
        const w = e.id === 'm28-s3' && p.id === 'beta' ? k.lim / k.ia : want(p.id, c, k);
        ok(near(p.expected, w, 1e-4), e.id + ' ' + p.id + ': ' + p.expected + ' and independently ' + w);
      } else if (p.id === 'st') {
        const right = p.options.filter(function (o) { return o.correct; })[0].textHe;
        if (p.options.length === 3) ok(right === (k.ib <= 0 ? 'קיטעון' : k.sat ? 'רוויה' : 'מצב פעיל'), e.id + ' state ' + right);
      }
    });
  }
}
X.EXERCISES.forEach(checkEx);
// the exercises without a full circuit: the answers of the lesson's teacher file
const LESSON = { 'm26-1': [4.5, 4.53], 'm26-2': [40, 2.04], 'm26-3': [200], 'm26-4': [40, 4], 'm26-9': [1.96, 3.06, 288], 'm27-1': [4.5, 150], 'm27-5': [16, 2, 200, 765], 'm27-6': [12, 3, 200, 3.933], 'm27-7': [50, 10, 2, 232.5], 'm27-8': [3, 1, 10, 1130], 'm28-1': [10], 'm28-6': [12, 20, 565, 5.65, 3.933], 'm28-s6': [1.01, 1.01, 829, 3.99], 'm29-5': [0.51, 0.51, 1079, 10.98] };
Object.keys(LESSON).forEach(function (id) { X.byId(id).parts.filter(function (p) { return p.kind === 'num'; }).forEach(function (p, i) { ok(near(p.expected, LESSON[id][i], 0.002), id + ' ' + p.id + ' ' + p.expected); }); });
ok(X.EXERCISES.every(function (e) { return e.lab || LESSON[e.id] || e.id === 'm26-5' || e.id === 'm29-b5'; }), 'an exercise nobody checks');
const r = X.mulberry32(Number(process.argv[2]) || 7), N = 400;
X.FAMILY_KEYS.forEach(function (k) { for (let i = 0; i < N; i++) checkEx(X.generate(k, r)); const o = X.buildCustom(k, Object.assign({}, X.family(k).defaults)); ok(o.ex, 'custom ' + k); if (o.ex) checkEx(o.ex); });
for (let i = 0; i < 400; i++) { const d = X.drill.model(r), s = X.drill.state(r); ok(d.options.filter(function (o) { return o.correct; }).length === 1, 'drill'); s.steps.forEach(function (q) { ok(q.options.filter(function (o) { return o.correct; }).length === 1, 'drill state'); }); }
// the engine itself on random circuits, including saturation with an emitter resistor
for (let i = 0; i < 3000; i++) {
  const c = { VCC_V: 5 + 10 * r(), RB_ohm: 2e4 + 8e5 * r(), RC_ohm: 300 + 5000 * r(), beta: 30 + 200 * r() };
  if (r() < 0.4) c.RE_ohm = 100 + 1500 * r(); if (r() < 0.3) c.R2_ohm = 5e3 + 2e5 * r(); if (r() < 0.3) c.VD_V = 0.7; if (r() < 0.3) { c.VLED_V = 2; c.Vi_V = 5 * r(); }
  const s = E.solve(c), k = kirchhoff(c);
  ok(near(s.IC_mA, k.ic * 1e3, 1e-5) && near(s.IB_mA, k.ib * 1e3, 1e-5), 'engine ' + JSON.stringify(c));
}
let pts = {}; X.scoring.trackItems().forEach(function (i) { const g = pts[i.group] = pts[i.group] || [0, 0]; g[0]++; g[1] += i.pts; });
console.log(n + ' checks, ' + fails.length + ' problems', JSON.stringify(pts));
Array.from(new Set(fails)).slice(0, 25).forEach(function (f) { console.log(' - ' + f); });
process.exit(fails.length ? 1 : 0);
