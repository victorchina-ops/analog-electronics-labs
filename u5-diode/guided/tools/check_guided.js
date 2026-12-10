// Checks guided/content.js of the diode activity under Node, with no browser.
//
//   1. structure: ids, step types, points, skills, hints, options - for the fixed stations and for
//      the personal station of 2000 different names;
//   2. personal values: the same name always gives the same values; how many distinct questions exist;
//   3. RECHECK: every expected value recomputed independently, in closed form, from the numbers of each
//      question typed here by hand (stations 1-4) or from the personal values only (station 5), without
//      DiodeEngine and without any helper of content.js. Then the validity conditions of the personal
//      value space, proved over every combination and over 2000 names.
//
// usage, from the unit folder: node guided/tools/check_guided.js . engine.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = process.argv[2] || '.';
const sb = { console };
sb.window = sb; sb.globalThis = sb;
vm.createContext(sb);
for (const f of process.argv.slice(3).concat(['guided/lib.js', 'guided/content.js'])) {
  if (f === 'guided/lib.js' && !fs.existsSync(path.join(root, f))) continue;
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), sb, { filename: f });
}
const C = sb.GuidedContent;
let bad = 0, n = 0;
const fail = (msg) => { bad++; if (bad < 60) console.log('PROBLEM', msg); };
function eq(id, got, want, tol = 1e-9) { n++; if (!(Math.abs(got - want) <= tol * Math.max(1, Math.abs(want)))) fail('value ' + id + ': content has ' + got + ', recheck gives ' + want); }
function ok(cond, msg) { n++; if (!cond) fail(msg); }
const idx = (A) => { const by = {}; A.stations.forEach((st) => st.steps.forEach((sp) => { by[sp.id] = sp; })); return by; };
const plain = (h) => String(h).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const correctText = (sp) => plain(sp.options.find((o) => o.correct).html);
const correctIndex = (sp) => sp.options.findIndex((o) => o.correct);
// the answer tolerance of guided/sim-diode.js: 2.4 percent or 0.006, whichever is larger
const near = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(b) * 0.024, 0.006);

// ---------------------------------------------------------------- 1. structure
function structure(A, who) {
  const seen = {};
  A.stations.forEach((st) => {
    if (!st.id || !st.short || !st.title) fail(who + ': a station needs id, short and title');
    st.steps.forEach((sp) => {
      n++;
      const at = who + ' ' + sp.id + ': ';
      if (seen[sp.id]) fail(at + 'id used twice'); seen[sp.id] = true;
      if (['info', 'sim', 'num', 'mc'].indexOf(sp.type) < 0) fail(at + 'unknown type ' + sp.type);
      if (!sp.titleHe || !sp.bodyHe) fail(at + 'needs titleHe and bodyHe');
      if (!sp.sim) fail(at + 'every step of this activity has a panel state (sim)');
      if (sp.type === 'sim' && !(sp.task && sp.sim && sp.sim.check)) fail(at + "a 'sim' step needs task and sim.check");
      if (sp.type === 'num') {
        if (!Number.isFinite(sp.expected)) fail(at + 'expected is not a number');
        if (!sp.unit) fail(at + 'needs a unit');
        if (sp.pts && !(sp.solution && sp.solution.length)) fail(at + 'a graded calculation needs a solution to show');
        if (sp.pts >= 2 && !(sp.hints && sp.hints.length)) fail(at + 'a calculation of 2 points or more needs at least one hint');
        if (!sp.found) fail(at + 'a calculation needs the text it adds to the panel (found)');
        (sp.traps || []).forEach((t, i) => {
          if (!Number.isFinite(t.val)) fail(at + 'a trap is not a number');
          if (near(t.val, sp.expected) || near(sp.expected, t.val)) fail(at + 'a trap value equals the right answer');
          if (!t.msgHtml) fail(at + 'a trap without a message');
          (sp.traps || []).slice(0, i).forEach((u) => { if (near(t.val, u.val)) fail(at + 'two traps with the same value'); });
        });
      }
      if (sp.type === 'mc') {
        if (!(sp.options && sp.options.length >= 2)) fail(at + 'needs at least two options');
        else if (sp.options.filter((o) => o.correct).length !== 1) fail(at + 'needs exactly one correct option');
        else if (sp.options.some((o) => !o.fb || plain(o.fb).length < 12)) fail(at + 'every option needs feedback that explains it');
      }
      if ((sp.type === 'num' || sp.type === 'mc') && !sp.pts) fail(at + 'a question with no points');
      if (sp.pts && !(C.SKILLS && C.SKILLS[sp.skill])) fail(at + 'unknown skill ' + sp.skill);
      const hintSum = (sp.hints || []).reduce((a, h) => a + h.cost, 0);
      if (sp.pts && hintSum >= sp.pts) fail(at + 'the hints together cost ' + hintSum + ' of ' + sp.pts + ' points: nothing is left for the answer');
      if ((sp.hints || []).some((h, i) => i > 0 && h.cost < sp.hints[i - 1].cost - 1)) fail(at + 'hint prices go down sharply');
      // plain hyphen only, in everything a student reads
      const text = [sp.titleHe, sp.bodyHe, sp.afterHe || '', (sp.hints || []).map((h) => h.html).join(' '), (sp.options || []).map((o) => o.html + o.fb).join(' '),
        (sp.traps || []).map((t) => t.msgHtml).join(' ')].join(' ');
      if (/[—–]/.test(text)) fail(at + 'a long dash in the text');
      if ((text.match(/!/g) || []).length > 0 && !/מצוין!/.test(text)) fail(at + 'an exclamation mark');
    });
  });
}
const A0 = C.build(C.makePersonal('בדיקה ראשונה'));
structure(A0, 'fixed');
ok(C.ACTIVITY_ID === 'u5-diode-guided', 'ACTIVITY_ID must be u5-diode-guided');
ok(A0.stations.length === 5, 'five stations (the sheet has five station columns)');

// ---------------------------------------------------------------- 3a. RECHECK of stations 1-4 (numbers typed from the outline)
(function recheckFixed() {
  const b = idx(A0);
  // station 1: E = 10 V, R = 1 kOhm; model 2 VD = 0.7 V; model 3 VD0 = 0.7 V, rd = 20 Ohm
  eq('s1-i1', b['s1-i1'].expected, 10 / 1000 * 1000);
  eq('s1-i2', b['s1-i2'].expected, (10 - 0.7) / 1000 * 1000);
  const i3 = (10 - 0.7) / (1000 + 20);
  eq('s1-i3', b['s1-i3'].expected, i3 * 1000);
  eq('s1-vd3', b['s1-vd3'].expected, 0.7 + i3 * 20);
  ok(/10 V/.test(correctText(b['s1-rev'])), 's1-rev: the right option must be the whole 10 V');
  ok(/^לא/.test(correctText(b['s1-small'])) && /0\.5 V/.test(correctText(b['s1-small'])), 's1-small: not conducting, 0.5 V on the diode');
  // station 2: E = 1.5 V, R = 50 Ohm, VD0 = 0.6 V, rd = 10 Ohm
  eq('s2-a', b['s2-a'].expected, 1.5 / 50 * 1000);
  eq('s2-b', b['s2-b'].expected, 1.5);
  eq('s2-iq', b['s2-iq'].expected, (1.5 - 0.6) / (50 + 10) * 1000);
  eq('s2-vq', b['s2-vq'].expected, 0.6 + (1.5 - 0.6) / (50 + 10) * 10);
  eq('s2-i3', b['s2-i3'].expected, (3 - 0.6) / (50 + 10) * 1000);
  ok(/ביותר/.test(correctText(b['s2-pred'])) && (3 - 0.6) / (1.5 - 0.6) > 2, 's2-pred: more than double');
  ok(correctText(b['s2-r2']).indexOf('15 mA') >= 0 && correctText(b['s2-r2']).indexOf('1.5 V') >= 0, 's2-r2: A drops to 15 mA, B stays at 1.5 V');
  eq('s2-fromline', b['s2-fromline'].expected, 6 / (12 / 1000));
  // station 3: E = 2 V, R = 60 Ohm, characteristic through (0.6 V, 0) and (0.7 V, 10 mA)
  const rd3 = (0.7 - 0.6) / (10e-3 - 0);
  eq('s3-vd0', b['s3-vd0'].expected, 0.6);
  eq('s3-rd', b['s3-rd'].expected, rd3);
  ok(/מודל 3/.test(correctText(b['s3-model'])), 's3-model: model 3');
  eq('s3-a', b['s3-a'].expected, 2 / 60 * 1000);
  eq('s3-b', b['s3-b'].expected, 2);
  ok(/יותר/.test(correctText(b['s3-pred'])), 's3-pred: more than 0.6 V');
  const iq3 = (2 - 0.6) / (60 + rd3);
  eq('s3-iq', b['s3-iq'].expected, iq3 * 1000);
  eq('s3-vq', b['s3-vq'].expected, 0.6 + iq3 * rd3);
  eq('s3-vr', b['s3-vr'].expected, iq3 * 60);
  eq('s3-pd', b['s3-pd'].expected, (0.6 + iq3 * rd3) * iq3 * 1000);
  eq('s3 check: VR + VD = E', iq3 * 60 + 0.6 + iq3 * rd3, 2);
  ok(/יורדת/.test(correctText(b['s3-bigr'])), 's3-bigr: the point moves down');
  // station 4, part 1: 2024 Q3a - VCC = 5 V, VLED = 1.5 V, R = 0.2 kOhm, VCE(sat) = 0.2 V
  eq('s4-vr', b['s4-vr'].expected, 5 - 1.5 - 0.2);
  eq('s4-i', b['s4-i'].expected, (5 - 1.5 - 0.2) / 0.2);
  ok(/1\.5 V/.test(correctText(b['s4-series'])) && /0\.2 V/.test(correctText(b['s4-series'])), 's4-series: two fixed drops');
  // part 2: 2024 Q4 b, c - VLED = 2 V, R5 = 0.2 kOhm (LED1 faces the output), R6 = 0.1 kOhm (LED2 faces ground)
  ok(correctText(b['s4-which']) === 'LED2', 's4-which: +5 V lights LED2');
  eq('s4-i2', b['s4-i2'].expected, (5 - 2) / 0.1);
  ok(correctText(b['s4-which2']) === 'LED1', 's4-which2: -4 V lights LED1');
  eq('s4-i1', b['s4-i1'].expected, (4 - 2) / 0.2);
  // part 3: 2023 Q4c - Vo = 6 V, VLED = 1.5 V, R3 = 500 Ohm
  eq('s4-io', b['s4-io'].expected, (6 - 1.5) / 500 * 1000);
  ok(/1\.5 V/.test(correctText(b['s4-range'])) && />/.test(correctText(b['s4-range'])), 's4-range: above 1.5 V');
  // part 4: the structure of 2025 Q3 - VCC = 10 V, VD = 0.7 V, RC = 1 kOhm, I = 5 mA
  eq('s4-vy', b['s4-vy'].expected, 10 - 0.7 - 5e-3 * 1000);
})();

// ---------------------------------------------------------------- 3b. RECHECK of station 5, from the personal values only
const clean = (x, d) => Math.abs(x * Math.pow(10, d) - Math.round(x * Math.pow(10, d))) < 1e-6;
const isIn = (x, list) => list.some((v) => Math.abs(v - x) < 1e-9);
/** The validity conditions of one personal question; returns the list of what is wrong. */
function invalid(P) {
  const w = [];
  const rd = (P.V2 - P.VD0) / (P.I2 / 1000);
  const iq = (P.E - P.VD0) / (P.R + rd) * 1000, vq = P.VD0 + iq / 1000 * rd, pd = vq * iq, a = P.E / P.R * 1000;
  const iled = (P.Vh - P.VLED) / P.RL * 1000, r2 = (P.Vh - P.VLED) / (P.IL2 / 1000), vmax = P.VLED + P.Imax / 1000 * P.RL;
  [P.E, P.R, P.VD0, P.V2, P.I2, P.Vh, P.VLED, P.RL, P.Vl, P.IL2, P.Imax, rd, iq, vq, pd, a, iled, r2, vmax].forEach((x) => { if (!Number.isFinite(x)) w.push('not finite'); });
  // from the lists of the outline
  if (!isIn(P.VD0, [0.5, 0.6, 0.7]) || !isIn(rd, [5, 10, 20, 25, 40]) || !isIn(P.R, [40, 50, 60, 75, 80, 100, 120, 150, 160, 200])) w.push('part A outside its lists');
  if (!isIn(iq, [10, 12, 15, 16, 20, 24, 25, 30, 40]) || Math.abs(iq - P.IQ) > 1e-9 || !isIn(P.I2, [10, 20, 30])) w.push('operating current outside its list');
  if (!isIn(P.Vh, [5, 8, 9, 10, 12]) || !isIn(P.VLED, [1.5, 1.8, 2, 2.2, 2.5, 3]) || !isIn(P.RL, [100, 150, 200, 250, 300, 400, 500, 600, 800, 1000])) w.push('part B outside its lists');
  if (!isIn(P.Vl, [0.5, 1, 1.2]) || !isIn(P.IL2, [5, 8, 10, 16, 20]) || !isIn(P.Imax, [20, 25, 30])) w.push('part B outside its lists');
  // clean results
  if (!clean(P.E, 1) || P.E < 1 - 1e-9 || P.E > 6 + 1e-9) w.push('E not a multiple of 0.1 V between 1 and 6 V');
  if (!clean(a, 1)) w.push('point A with more than one decimal');
  if (!clean(vq, 3) || !clean(pd, 2) || !clean(P.V2, 3)) w.push('VQ, PD or V2 not clean');
  if (!clean(iled, 1) || iled < 4 - 1e-9 || iled > 25 + 1e-9) w.push('LED current not clean or outside 4-25 mA');
  if (!clean(r2, 0)) w.push('the new resistor is not a whole number of ohms');
  if (!clean(vmax, 2)) w.push('Vmax not clean');
  // well posed
  if (Math.abs(P.I2 - iq) < 1e-9) w.push('the given point of the characteristic is the operating point');
  if (!(iq < a && vq < P.E && vq > P.VD0)) w.push('Q not between the axes');
  if (iq * rd > 600 + 1e-6) w.push('more than 0.6 V on the internal resistor at Q');
  if (P.I2 * rd > 800 + 1e-6) w.push('the given point of the characteristic is above VD0 + 0.8 V');
  if (Math.abs(P.V2 - vq) <= Math.max(0.024 * vq, 0.006)) w.push('the voltage of the given point would be accepted as VD at Q');
  if (!(P.Vl < P.VLED)) w.push('Vlow does not turn the LED off');
  if (Math.abs(P.IL2 - iled) < 1e-9) w.push('the second current equals the first');
  if (!(P.Imax > iled)) w.push('Imax not above the first current');
  // reserved: the quiz (4 V, 100 Ohm, a diode of 0.6 V / 20 Ohm; an LED of 2 V at 6 V with 250 or 400 Ohm) - and anything near it
  if (Math.abs(P.E - 4) < 1e-9 || P.R === 100 && Math.abs(P.E - 4) < 1e-9) w.push('the quiz source');
  if (Math.abs(P.VD0 - 0.6) < 1e-9 && Math.abs(rd - 20) < 1e-9) w.push('the quiz diode');
  [[P.Vh, P.RL], [vmax, P.RL], [P.Vh, r2]].forEach((c) => { if (Math.abs(c[0] - 6) < 1e-9 && Math.abs(P.VLED - 2) < 1e-9) w.push('the quiz LED (2 V at 6 V)'); });
  // not the circuits of stations 2 and 3 (nor station 2 with the doubled source)
  [[1.5, 50], [3, 50], [2, 60]].forEach((c) => { if (Math.abs(P.E - c[0]) < 1e-9 && P.R === c[1]) w.push('the circuit of station 2 or 3'); });
  return { w, rd, iq, vq, pd, a, iled, r2, vmax };
}
function recheckPersonal(P, b, name) {
  const v = invalid(P);
  if (v.w.length) fail(name + ': ' + v.w.join('; ') + ' ' + JSON.stringify(P));
  eq(name + ' s5-vd0', b['s5-vd0'].expected, P.VD0);
  eq(name + ' s5-rd', b['s5-rd'].expected, v.rd);
  eq(name + ' s5-a', b['s5-a'].expected, v.a);
  eq(name + ' s5-b', b['s5-b'].expected, P.E);
  eq(name + ' s5-iq', b['s5-iq'].expected, v.iq);
  eq(name + ' s5-vq', b['s5-vq'].expected, v.vq);
  eq(name + ' s5-pd', b['s5-pd'].expected, v.pd);
  eq(name + ' s5-iled', b['s5-iled'].expected, v.iled);
  eq(name + ' s5-r2', b['s5-r2'].expected, v.r2);
  eq(name + ' s5-vmax', b['s5-vmax'].expected, v.vmax);
  ok(correctIndex(b['s5-low']) === 0 && /כבויה/.test(correctText(b['s5-low'])), name + ' s5-low: off, zero current');
}

// ---------------------------------------------------------------- 2. personal values over 2000 names
const sig = (A) => JSON.stringify(A.stations.map((st) => st.steps.map((sp) => (sp.type === 'num' ? Number(sp.expected.toFixed(9)) : sp.type === 'mc' ? correctIndex(sp) : 0))));
const sigFixed = (A) => JSON.stringify(A.stations.slice(0, 4).map((st) => st.steps.map((sp) => (sp.type === 'num' ? sp.expected : sp.type === 'mc' ? correctIndex(sp) : 0))));
const fixed0 = sigFixed(A0);
const distinct = new Set(), distA = new Set(), distB = new Set();
const NAMES = 2000;
for (let i = 0; i < NAMES; i++) {
  const name = 'תלמיד ' + i + ' משפחה ' + (i * 7919 % 1013);
  const P = C.makePersonal(name);
  let A;
  try { A = C.build(P); } catch (e) { fail('build failed for "' + name + '": ' + e.message); continue; }
  if (i < 200) structure(A, name);
  ok(sigFixed(A) === fixed0, name + ': stations 1-4 must be the same for everyone');
  distinct.add(sig(A));
  distA.add([P.E, P.R, P.VD0, P.V2, P.I2].join('|'));
  distB.add([P.Vh, P.VLED, P.RL, P.Vl, P.IL2, P.Imax].join('|'));
  if (i % 200 === 0) ok(sig(C.build(C.makePersonal('  ' + name.toUpperCase().replace(' ', '   ') + ' '))) === sig(A), 'spaces or letter case change the personal values of "' + name + '"');
  const line = C.paramsText(P);
  ok(!/undefined|NaN|Infinity/.test(line) && line.indexOf('|') > 0, 'paramsText is incomplete for "' + name + '": ' + line);
  recheckPersonal(P, idx(A), name);
}

// ---------------------------------------------------------------- the whole value space, every combination once
let spaceBad = 0;
const SA = C._space.A, SB = C._space.B;
SA.forEach((a) => {
  const P = { E: a.E, R: a.R, VD0: a.VD0, I2: a.I2, IQ: a.IQ, V2: Math.round((a.VD0 + a.I2 * a.rd / 1000) * 1e4) / 1e4, Vh: 9, VLED: 1.8, RL: 400, Vl: 1, IL2: 10, Imax: 25 };
  const v = invalid(P); n++; if (v.w.length) { spaceBad++; fail('space A: ' + v.w.join('; ') + ' ' + JSON.stringify(a)); }
});
SB.forEach((b) => {
  const P = { E: 2.1, R: 60, VD0: 0.7, I2: 30, IQ: 20, V2: 1, Vh: b.Vh, VLED: b.VLED, RL: b.R, Vl: b.Vl, IL2: b.I2, Imax: b.Imax };
  const v = invalid(P); n++; if (v.w.length) { spaceBad++; fail('space B: ' + v.w.join('; ') + ' ' + JSON.stringify(b)); }
});

// ---------------------------------------------------------------- report
let pts = 0, steps = 0;
A0.stations.forEach((st) => {
  const p = st.steps.reduce((a, sp) => a + (sp.pts || 0), 0);
  pts += p; steps += st.steps.length;
  console.log('  ' + st.id + '  ' + String(st.steps.length).padStart(2) + ' steps  ' + String(p).padStart(3) + ' pts  ' + st.short);
});
console.log('total ' + steps + ' steps, ' + pts + ' points');
console.log('personal value space: part A ' + SA.length + ' circuits, part B ' + SB.length + ' LED branches (' + spaceBad + ' invalid)');
console.log('in ' + NAMES + ' names: ' + distA.size + ' distinct part-A circuits, ' + distB.size + ' distinct part-B branches, ' + distinct.size + ' distinct whole questions');
console.log('checks ' + n + ' problems ' + bad);
process.exit(bad ? 1 : 0);
