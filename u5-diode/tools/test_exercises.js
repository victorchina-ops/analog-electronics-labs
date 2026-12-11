/**
 * test_exercises.js - checks exercises.js (DiodeExercises) against the lesson material.
 *
 *   node u5-diode/tools/test_exercises.js
 *
 * 1. Every exercise of meetings 21 and 22 is present, and every numeric part's engine-computed answer
 *    equals the answer printed in the teacher's version (an independent, hand-typed list below).
 * 2. Nothing curated or generated reproduces the reserved quiz questions.
 * 3. Every generator family, run 3000 times with a seeded random source, gives well-formed,
 *    non-degenerate exercises; traps differ from the answer; hints do not show the answer.
 * 4. validateAnswer accepts each expected value written the way a student would round it.
 */
'use strict';
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine.js'));
const X = require(path.join(__dirname, '..', 'exercises.js'));

let failed = 0, passed = 0;
function ok(name, cond, detail) {
  if (cond) { passed++; return; }
  failed++;
  console.log('FAIL  ' + name + (detail ? ': ' + detail : ''));
}
function near(got, want) { return Math.abs(got - want) <= Math.max(Math.abs(want) * 0.006, 0.006); }

// ---- 1. The printed answers, typed from "מפגש 21 - למורה" and "מפגש 22 - למורה" ----------------
const PRINTED = {
  'm21-exA': { a: 10, b: 9.3, c: 9.12, d: 0.88 },
  'm21-1': { a: 10, b: 12 },
  'm21-2': { a: 9.5, b: 11.4 },
  'm21-3': { a: 8.77, b: 1.48 },
  'm21-4': { b: 0, c: 0, d: 12 },
  'm21-5': { b: 0, c: 0.5 },
  'm21-6': { b: 3, c: 0, d: 0, e: 2 },
  'm21-7': { a: 430, b: 7 },
  'm21-8': { a: 2, b: 4.6 },
  'm21-exB': { a1: 0.6, a2: 10, b1: 30, b2: 1.5, d1: 15, d2: 0.75 },
  'm21-9': { b1: 20, b2: 3 },
  'm21-10': { a: 6, b: 500 },
  'm21-11': { a1: 0.6, a2: 10, b1: 20, b2: 0.8, c: 33.3 },
  'm21-12': { a1: 0.6, a2: 10, b1: 4.677, b2: 0.647 },
  'm21-13': { a1: 60, a2: 3, b1: 40, b2: 1 },
  'm21-14': { a2: 15, b1: 8.18, b2: 0.68 },
  'm21-s1': { a1: 6, a2: 9, b1: 5.53, b2: 8.3, c1: 0.87, c2: 5.42, c3: 8.13 },
  'm21-s2': { b1: 3.63, b2: 0.75 },
  'm21-s3': { a: 0.75, b: 0.6625, c1: 0.6708, c2: 0.6335 },
  'm21-s4': { b: 0, c: 3.3, d: 4.65, e: 0 },
  'm21-s5': { a1: 0.5, a2: 40, b1: 10, b2: 1, c1: 3.57, c2: 0.64 },
  'm21-s6': { a1: 4, a2: 200, b: 16.5 },
  'm21-s7': { a: 0, b: 9 },
  'm21-h1': { a: 4.3, b: 3.01, c: 18.49 },
  'm21-h2': { a: 415 },
  'm21-h3': { a1: 0.6, a2: 5, b1: 48, b2: 1.2, c1: 20, c2: 0.7 },
  'm21-h4': { r1a: 30, r1i: 15, r1v: 0.75, r2a: 60, r2i: 40, r2v: 1, r3a: 15, r3i: 8.18, r3v: 0.68, r4a: 30, r4i: 21.82, r4v: 0.82 },
  'm21-h5': { a1: 0.5, a2: 25, b1: 2, b2: 100, c1: 12, c2: 0.8 },
  'm21-h6': { b: 1.44, c: 0.56, d: 0 },
  'm22-x1': { a: 16.5 },
  'm22-x2': { b2: 30, c2: 10 },
  'm22-x3': { a: 9 },
  'm22-1': { a: 280 },
  'm22-2': { a: 20, b: 3 },
  'm22-3': { a: 500 },
  'm22-4': { a: 4.5 },
  'm22-5': { a2: 21, b2: 14 },
  'm22-6': { b: 11.5 },
  'm22-7': { a: 13.6, b: 0 },
  'm22-8': { a: 4.3 },
  'm22-sum': { b1: 1.2, b2: 25, b3: 1.45, b4: 610, c1: 12.28, c2: 1.51 },
  'm22-9': { a1: 20, a2: 2.4, b: 14.17 },
  'm22-10': { a1: 5, a2: 200, b: 16 },
  'm22-11': { a: 10, b: 10 },
  'm22-12': { a: 20, b: 12.5 },
  'm22-z13': { a: 5, b1: 1, b2: 0.625, b3: 0.375, c: 20, d1: 1 },
  'm22-13': { a: 9, b1: 60, b2: 20, b3: 40 },
  'm22-s1': { a: 500 },
  'm22-s2': { redV: 3.2, redR: 320, greenV: 2.8, greenR: 280, blueV: 1.8, blueR: 180 },
  'm22-s3': { a2: 7.5, b2: 0, c2: 0 },
  'm22-s4': { a2: 20, b2: 12 },
  'm22-s5': { a: 9.8, b: 0 },
  'm22-s6': { a1: 3, a2: 100, b: 12 },
  'm22-h1': { b1: 1.2, b2: 25, b3: 1.4, b4: 650 },
  'm22-h2': { b: 8, c: 17 },
  'm22-h3': { a: 5, b: 3.5 },
  'm22-h4': { a: 5.3 },
  'm22-h5': { a: 11.84, b1: 50, b2: 20, b3: 30 }
};

// The choices printed in the lesson (the text of the correct option must contain this).
const PRINTED_CHOICE = {
  'm21-4': { a: 'ממתח אחורי' }, 'm21-5': { a: 'קטן ממתח הסף' }, 'm21-6': { a: '1 ו-4' }, 'm21-s4': { a: '2 ו-3' },
  'm21-13': { c: 'ביותר מפי שניים' }, 'm21-14': { a1: 'A יורדת' }, 'm21-h4': { m: 'הכפלת המקור' }, 'm21-h6': { a: 'רק הראשונה' },
  'm22-x2': { b1: 'LED2', c1: 'LED1' }, 'm22-4': { b: 'כבויה' }, 'm22-5': { a1: 'LED2', b1: 'LED1', c: 'שתיהן כבויות' },
  'm22-6': { a: '1.5V' }, 'm22-h2': { a: '2V' }, 'm22-s3': { a1: 'דולקת', b1: 'כבויה', c1: 'כבויה' }, 'm22-s4': { a1: 'LED2', b1: 'LED1' },
  'm22-12': { c: 'חלש' }, 'm22-z13': { d2: 'לא' }, 'm22-sum': { a: 'מגביל את הזרם' }
};

const ids = X.EXERCISES.map(function (e) { return e && e.id; });
ok('no missing entries in the ordered list', ids.every(Boolean));
Object.keys(PRINTED).forEach(function (id) { ok('exercise present: ' + id, ids.indexOf(id) >= 0); });
ok('58 curated exercises (21: 14 + 7 + 6 + 2 examples; 22: 12 + 3 exam + summary + 6 + 4 + 3 zener)', ids.length === 58, 'have ' + ids.length);
ok('ids are unique', new Set(ids).size === ids.length);

X.EXERCISES.forEach(function (ex) {
  const pr = PRINTED[ex.id] || {};
  ex.parts.forEach(function (p) {
    if (p.kind !== 'num') return;
    const name = ex.id + ' ' + p.id;
    ok(name + ' has a printed answer in the test list', Object.prototype.hasOwnProperty.call(pr, p.id));
    if (Object.prototype.hasOwnProperty.call(pr, p.id)) ok(name + ' = printed ' + pr[p.id], near(p.expected, pr[p.id]), 'engine gives ' + p.expected);
  });
  Object.keys(pr).forEach(function (pid) {
    ok(ex.id + ' ' + pid + ' exists as a numeric part', ex.parts.some(function (p) { return p.id === pid && p.kind === 'num'; }));
  });
  const ch = PRINTED_CHOICE[ex.id] || {};
  Object.keys(ch).forEach(function (pid) {
    const p = ex.parts.filter(function (q) { return q.id === pid; })[0];
    const right = p && p.options && p.options.filter(function (o) { return o.correct; })[0];
    ok(ex.id + ' ' + pid + ' correct choice contains "' + ch[pid] + '"', right && right.textHe.indexOf(ch[pid]) >= 0, right ? right.textHe : 'no part');
  });
});

// Each exercise of the list in the task is there with its source label.
ok('exam sections labelled with their exact source',
  /2024, שאלה 3, סעיף א'/.test(X.byId('m22-x1').sourceHe) && /2024, שאלה 4, סעיפים ב' ו-ג'/.test(X.byId('m22-x2').sourceHe) &&
  /2023, שאלה 4, סעיף ג'/.test(X.byId('m22-x3').sourceHe) && /2013, שאלה 3/.test(X.byId('m22-z13').sourceHe));
ok('the zener items are optional (רשות)', ['m22-z13', 'm22-13', 'm22-h5'].every(function (id) { const e = X.byId(id); return e.optional && /רשות/.test(e.titleHe + e.sourceHe); }));
ok('nothing else is optional', X.EXERCISES.filter(function (e) { return e.optional; }).length === 3);

// ---- Well-formedness of the curated list ----------------------------------------------------------
X.EXERCISES.forEach(function (ex) {
  const probs = X.validateExercise(ex);
  ok('well formed: ' + ex.id, probs.length === 0, probs.join('; '));
});

// ---- 2. Reserved: the quiz questions never appear ---------------------------------------------------
function seriesCfgs(ex) {
  const out = [];
  if (ex.lab && ex.lab.mode === 'series') out.push(ex.lab.cfg);
  (ex.figures || []).forEach(function (f) { if (f.fn === 'drawSeriesCircuit') out.push(f.cfg); });
  return out;
}
function ledCfgs(ex) {
  const out = [];
  if (ex.lab && ex.lab.mode === 'led') out.push(ex.lab.cfg);
  (ex.figures || []).forEach(function (f) {
    if (f.fn !== 'drawLedBranch') return;
    const s = f.spec;
    if (s.kind === 'pair') { out.push({ V_V: s.Vo_V, VLED_V: s.VLED_V, R_ohm: s.R5_ohm }, { V_V: s.Vo_V, VLED_V: s.VLED_V, R_ohm: s.R6_ohm }); }
    else if (s.V_V !== undefined) out.push({ V_V: s.V_V, VLED_V: s.VLED_V, R_ohm: s.R_ohm });
  });
  return out;
}
function charsOf(ex) {
  const out = [];
  (ex.figures || []).forEach(function (f) { if (f.fn === 'drawIVGraph') (f.spec.chars || []).forEach(function (c) { out.push(c.cfg); }); });
  return out;
}
function isQuiz(ex) {
  if (seriesCfgs(ex).some(function (c) { return E.isReservedSeries(c); })) return 'series';
  if (ledCfgs(ex).some(function (c) { return E.isReservedLed(c); })) return 'led';
  // the quiz characteristic (0.6 V, 20 ohm) together with the quiz source or resistor
  const quizChar = charsOf(ex).some(function (c) { return Math.abs(c.VD0_V - 0.6) < 1e-9 && Math.abs(c.rd_ohm - 20) < 1e-9; });
  if (quizChar && seriesCfgs(ex).some(function (c) { return Math.abs(c.E_V - 4) < 1e-9 || Math.abs(c.R_ohm - 100) < 1e-9; })) return 'char';
  const text = ex.textHe + JSON.stringify(ex.given);
  if (/\b4 ?V\b/.test(text) && /\b100 ?Ω/.test(text) && /\b20 ?Ω/.test(text)) return 'text';
  return '';
}
X.EXERCISES.forEach(function (ex) { ok('not the quiz: ' + ex.id, !isQuiz(ex), isQuiz(ex)); });

// ---- 3. The generator ----------------------------------------------------------------------------
const MUST_CONDUCT = { models: true, resistor: true, loadline: true, fromline: true, char: true, led: true, switch: true, collector: true, zener: true };
X.FAMILIES.forEach(function (fam, fi) {
  const rng = X.mulberry32(1000 + fi * 7919);
  let bad = 0, reserved = 0, degenerate = 0, trapEq = 0, hintShows = 0, firstProblem = '';
  const seen = new Set();
  for (let k = 0; k < 3000; k++) {
    const ex = X.generate(fam.key, rng);
    const probs = X.validateExercise(ex);
    if (probs.length) { bad++; if (!firstProblem) firstProblem = probs[0]; }
    if (isQuiz(ex) || fam.reserved(ex.params)) reserved++;
    seen.add(JSON.stringify(ex.params));
    ex.parts.forEach(function (p) {
      if (p.kind !== 'num') return;
      p.traps.forEach(function (t) { if (E.isClose(p.expected, t.value, p.tolRel)) trapEq++; });
      p.hints.forEach(function (h) { if (X.textShowsValue(h, p.expected)) hintShows++; });
    });
    // non-degenerate
    const p = ex.params;
    let deg = '';
    if (fam.check(p) || !fam.ok(p)) deg = 'params rejected by the family itself';
    if (MUST_CONDUCT[fam.key]) {
      const first = ex.parts.filter(function (q) { return q.kind === 'num'; })[0];
      if (!(first && first.expected > 0)) deg = 'first answer is not positive';
      ex.parts.forEach(function (q) { if (q.kind === 'num' && !(Number.isFinite(q.expected))) deg = 'not finite'; });
    }
    if (fam.key === 'models') ['source', 'sourceR'].forEach(function (m) { if (!E.solveSeries(Object.assign({ model: m }, p)).conducting) deg = 'model ' + m + ' does not conduct'; });
    if (fam.key === 'resistor' && !(E.resistorForCurrent(p.E_V, p.VD_V, p.I_mA) > 0)) deg = 'resistor not positive';
    if (fam.key === 'led' && p.mode === 'R' && !(E.ledResistor({ V_V: p.V_V, VLED_V: p.VLED_V, I_mA: p.I_mA }) > 0)) deg = 'led resistor not positive';
    if (fam.key === 'zener' && !E.solveZener(p).regulating) deg = 'zener not regulating';
    if (fam.key === 'collector' && !(E.nodeBelowDiode(p) > 0)) deg = 'VY not positive';
    if (fam.key === 'state') {
      const s = E.solveSeries(Object.assign({ model: 'source' }, p));
      if (s.state === 'on' && !(s.ID_mA > 0)) deg = 'on without current';
    }
    if (fam.key === 'pair') {
      const q = E.solveLedPair(p);
      if (q.lit && !(q.I_mA > 0)) deg = 'lit without current';
      if (p.Vo_V === 0) deg = 'zero output';
    }
    if (deg) { degenerate++; if (!firstProblem) firstProblem = deg + ' ' + JSON.stringify(p); }
  }
  ok('generator ' + fam.key + ': 3000 well formed', bad === 0, bad + ' bad, e.g. ' + firstProblem);
  ok('generator ' + fam.key + ': none reserved', reserved === 0, reserved + ' reserved');
  ok('generator ' + fam.key + ': none degenerate', degenerate === 0, degenerate + ', e.g. ' + firstProblem);
  ok('generator ' + fam.key + ': traps differ from the answer', trapEq === 0, String(trapEq));
  ok('generator ' + fam.key + ': hints never show the answer', hintShows === 0, String(hintShows));
  ok('generator ' + fam.key + ': varied (' + seen.size + ' different exercises)', seen.size >= 8);
});
{ // the conducting / not conducting family really produces all three states
  const rng = X.mulberry32(42), states = {};
  for (let k = 0; k < 600; k++) { const ex = X.generate('state', rng); states[E.solveSeries(Object.assign({ model: 'source' }, ex.params)).state] = true; }
  ok('state family gives on, reverse and below', states.on && states.reverse && states.below, JSON.stringify(states));
}
{ // surprise never gives the optional family
  const rng = X.mulberry32(7);
  let z = 0;
  for (let k = 0; k < 500; k++) if (X.generate('surprise', rng).family === 'zener') z++;
  ok('"surprise me" leaves out the optional zener family', z === 0);
}
{ // the homework checker
  const bad = X.buildCustom('models', { E_V: 9, R_ohm: -1000, VD_V: 0.7, VD0_V: 0.6, rd_ohm: 10 });
  ok('custom: a negative resistor is refused in words', bad.errorHe && /גדול מאפס/.test(bad.errorHe));
  const off = X.buildCustom('state', { E_V: 0.5, R_ohm: 1000, VD_V: 0.7, diodeReversed: false, sourceReversed: false });
  ok('custom: a combination that does not conduct is said in words', off.ex && /אינה מוליכה/.test(off.noteHe));
  const quiz = X.buildCustom('char', { VD0_V: 0.6, V2_V: 1, I2_mA: 20, E_V: 4, R_ohm: 100 });
  ok('custom: the quiz values are refused', Boolean(quiz.errorHe));
  const led = X.buildCustom('led', { V_V: 6, VLED_V: 2, mode: 'I', R_ohm: 250 });
  ok('custom: the quiz LED is refused', Boolean(led.errorHe));
  const led2 = X.buildCustom('led', { V_V: 6, VLED_V: 2, mode: 'R', I_mA: 10 });
  ok('custom: the quiz LED variant (10 mA) is refused', Boolean(led2.errorHe));
  const led3 = X.buildCustom('led', { V_V: 6, VLED_V: 2, mode: 'I', R_ohm: 300 });
  ok('custom: a student LED of 6 V / 2 V with another resistor is solved', Boolean(led3.ex));
  const good = X.buildCustom('switch', { V_V: 5, VLED_V: 1.5, R_ohm: 200, extraDrop_V: 0.2 });
  ok('custom: 2024 q3 values solve to 16.5 mA', good.ex && near(good.ex.parts[0].expected, 16.5));
}

// ---- The drill -------------------------------------------------------------------------------------
{
  const rng = X.mulberry32(99);
  let bad = 0;
  for (let k = 0; k < 500; k++) {
    const m = X.drill.model(rng);
    if (m.options.filter(function (o) { return o.correct; }).length !== 1) bad++;
    const s = X.drill.state(rng);
    s.steps.forEach(function (st) { if (st.options.filter(function (o) { return o.correct; }).length !== 1) bad++; });
    if (E.isReservedSeries(s.cfg)) bad++;
  }
  ok('drill items have exactly one correct option and are never reserved', bad === 0, String(bad));
}

// ---- 4. Student-style rounding is accepted ------------------------------------------------------------
X.EXERCISES.forEach(function (ex) {
  ex.parts.forEach(function (p) {
    if (p.kind !== 'num') return;
    const forms = [E.smart(p.expected), String(Number(p.expected.toPrecision(3))), E.fmtNum(p.expected, 2).replace('.', ',')];
    if (Math.abs(p.expected) >= 10) forms.push(String(Number(p.expected.toPrecision(3))));
    forms.forEach(function (f) {
      const r = X.check(p, f);
      ok('accepts "' + f + '" for ' + ex.id + ' ' + p.id, r.status === 'correct', r.feedbackHe);
    });
    p.traps.forEach(function (t) {
      const r = X.check(p, E.smart(t.value));
      ok('trap fires for ' + ex.id + ' ' + p.id + ' (' + E.smart(t.value) + ')', r.status === 'wrong' && r.feedbackHe === t.msgHe, r.feedbackHe);
    });
  });
});
{ const p = X.byId('m21-4').parts.filter(function (q) { return q.id === 'd'; })[0];
  ok('the reverse voltage is accepted with its sign too', X.check(p, '-12').status === 'correct'); }

// ---- 5. Scoring: every graded part has points by the rule of BUILD_NOTES section 10 -------------------
{
  const S = X.scoring;
  const RULE = { 'א': 2, 'ב': 3, 'ג': 4 };
  const items = S.trackItems();
  const byId = {};
  items.forEach(function (it) { ok('track id is unique: ' + it.id, !byId[it.id]); byId[it.id] = it; });
  X.EXERCISES.forEach(function (ex) {
    ex.parts.forEach(function (p) {
      const id = 'ws.' + ex.id + '.' + p.id;
      const it = byId[id];
      if (p.kind === 'reveal') { ok('a revealed model answer is not graded: ' + id, !it && S.pointsFor(ex, p) === 0); return; }
      const want = p.kind === 'mc' ? 2 : RULE[ex.level];
      ok('points by the rule: ' + id, it && it.pts === want && S.pointsFor(ex, p) === want, it ? it.pts + ' != ' + want : 'not declared');
      if (!it) return;
      ok('group of ' + id, it.group === (ex.lesson === 21 ? 'ws21' : 'ws22'), it.group);
      ok('optional flag of ' + id, it.optional === Boolean(ex.optional));
      ok('kind of ' + id, it.kind === p.kind);
      ok('title and skill of ' + id, it.titleHe && !/[<>]/.test(it.titleHe) && it.skillHe && !/—|–/.test(it.titleHe));
    });
  });
  ok('scoring rule: first try', S.earnedFor(3, 0, 0, false) === 3);
  ok('scoring rule: one wrong, one hint', S.earnedFor(4, 1, 1, false) === 2);
  ok('scoring rule: at least 1 when solved', S.earnedFor(2, 3, 2, false) === 1);
  ok('scoring rule: revealed is 0', S.earnedFor(4, 0, 0, true) === 0);
  ok('zener exercises are optional', items.filter(function (it) { return /m22-(z13|13|h5)\./.test(it.id); }).every(function (it) { return it.optional; }));
  // totals per group, for the teacher's guide
  ['ws21', 'ws22'].forEach(function (g) {
    const all = items.filter(function (it) { return it.group === g; });
    const req = all.filter(function (it) { return !it.optional; });
    const sum = function (a) { return a.reduce(function (s, it) { return s + it.pts; }, 0); };
    console.log('  ' + g + ': ' + req.length + ' items, max ' + sum(req) + ' points' +
      (all.length !== req.length ? '  (with the optional items: ' + all.length + ' items, ' + sum(all) + ' points)' : '  (no optional items)'));
  });
}

console.log((failed ? 'FAILED ' : 'OK ') + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
