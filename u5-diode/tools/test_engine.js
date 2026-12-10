/**
 * test_engine.js - checks DiodeEngine against every worked example and exercise of meetings 21 and 22
 * (unit U5), using the final answers printed in the lesson material.
 *
 *   node u5-diode/tools/test_engine.js
 */
'use strict';
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine.js'));

let failed = 0, passed = 0;
function eq(name, got, want, tol) {
  const t = tol === undefined ? Math.max(Math.abs(want) * 0.006, 0.006) : tol;
  if (typeof want === 'boolean' || typeof want === 'string' || want === null) {
    if (got === want) { passed++; return; }
  } else if (Math.abs(got - want) <= t) { passed++; return; }
  failed++;
  console.log('FAIL  ' + name + ': got ' + got + ', want ' + want);
}
const S = (c) => E.solveSeries(c);

// ---- Meeting 21, part A: the three models ---------------------------------------------------
{ // worked example: 10V, 1k
  const three = E.solveThreeModels({ E_V: 10, R_ohm: 1000, VD_V: 0.7, VD0_V: 0.7, rd_ohm: 20 });
  eq('ex A ideal I', three[0].ID_mA, 10); eq('ex A ideal VD', three[0].VD_V, 0);
  eq('ex A source I', three[1].ID_mA, 9.3); eq('ex A source VD', three[1].VD_V, 0.7);
  eq('ex A sourceR I', three[2].ID_mA, 9.12); eq('ex A sourceR VD', three[2].VD_V, 0.88);
}
{ const s = S({ E_V: 12, R_ohm: 1200, model: 'ideal' }); eq('21.1 I', s.ID_mA, 10); eq('21.1 VR', s.VR_V, 12); }
{ const s = S({ E_V: 12, R_ohm: 1200, model: 'source', VD_V: 0.6 }); eq('21.2 I', s.ID_mA, 9.5); eq('21.2 VR', s.VR_V, 11.4); }
{ const s = S({ E_V: 12, R_ohm: 1200, model: 'sourceR', VD0_V: 0.6, rd_ohm: 100 }); eq('21.3 I', s.ID_mA, 8.77); eq('21.3 VD', s.VD_V, 1.48); }
{ const s = S({ E_V: 12, R_ohm: 1200, model: 'source', VD_V: 0.6, diodeReversed: true });
  eq('21.4 conducting', s.conducting, false); eq('21.4 I', s.ID_mA, 0); eq('21.4 VR', s.VR_V, 0); eq('21.4 VD', s.VD_V, -12); eq('21.4 state', s.state, 'reverse'); }
{ const s = S({ E_V: 0.5, R_ohm: 1000, model: 'source', VD_V: 0.7 }); eq('21.5 I', s.ID_mA, 0); eq('21.5 state', s.state, 'below'); eq('21.5 VD', s.VD_V, 0.5); }
{ // four circuits, ideal diodes
  eq('21.6-1', S({ E_V: 6, R_ohm: 2000, model: 'ideal' }).ID_mA, 3);
  eq('21.6-2', S({ E_V: 9, R_ohm: 3000, model: 'ideal', diodeReversed: true }).ID_mA, 0);
  eq('21.6-3', S({ E_V: 5, R_ohm: 1000, model: 'ideal', sourceReversed: true }).ID_mA, 0);
  eq('21.6-4', S({ E_V: 8, R_ohm: 4000, model: 'ideal', sourceReversed: true, diodeReversed: true }).ID_mA, 2);
}
eq('21.7 R', E.resistorForCurrent(5, 0.7, 10), 430);
eq('21.7 PD', S({ E_V: 5, R_ohm: 430, model: 'source', VD_V: 0.7 }).PD_mW, 7);
{ const s = S({ E_V: 6, R_ohm: 2300, model: 'source', VD_V: 0.7, nDiodes: 2 }); eq('21.8 I', s.ID_mA, 2); eq('21.8 VR', s.VR_V, 4.6); }

// ---- Meeting 21, part B: load line and operating point --------------------------------------
{ const m = E.modelFromTwoPoints(0.6, 0, 0.8, 20); eq('ex B rd', m.rd_ohm, 10); eq('ex B VD0', m.VD0_V, 0.6);
  const ll = E.loadLine(1.5, 50); eq('ex B A', ll.A.I_mA, 30); eq('ex B B', ll.B.V_V, 1.5);
  const s = S({ E_V: 1.5, R_ohm: 50, model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 }); eq('ex B Q I', s.ID_mA, 15); eq('ex B Q V', s.VD_V, 0.75);
  eq('ex B Q on the load line', ll.I_mA_at(s.VD_V), s.ID_mA); }
{ const ll = E.loadLine(3, 150); eq('21.9 A', ll.A.I_mA, 20); eq('21.9 B', ll.B.V_V, 3); }
{ const c = E.circuitFromLoadLine(6, 12); eq('21.10 E', c.E_V, 6); eq('21.10 R', c.R_ohm, 500); }
{ const m = E.modelFromTwoPoints(0.6, 0, 0.7, 10); eq('21.11 rd', m.rd_ohm, 10); eq('21.11 VD0', m.VD0_V, 0.6);
  const s = S({ E_V: 2, R_ohm: 60, model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 }); eq('21.11 I', s.ID_mA, 20); eq('21.11 VD', s.VD_V, 0.8); eq('21.11 A', s.A_mA, 33.33, 0.01); }
{ const s = S({ E_V: 10, R_ohm: 2000, model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 }); eq('21.12 I', s.ID_mA, 4.677, 0.001); eq('21.12 VD', s.VD_V, 0.647, 0.001); }
{ const s = S({ E_V: 3, R_ohm: 50, model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 }); eq('21.13 A', s.A_mA, 60); eq('21.13 I', s.ID_mA, 40); eq('21.13 VD', s.VD_V, 1); }
{ const s = S({ E_V: 1.5, R_ohm: 100, model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 }); eq('21.14 A', s.A_mA, 15); eq('21.14 I', s.ID_mA, 8.18); eq('21.14 VD', s.VD_V, 0.68); }

// ---- Meeting 21: self practice and homework ---------------------------------------------------
{ const t = E.solveThreeModels({ E_V: 9, R_ohm: 1500, VD_V: 0.7, VD0_V: 0.6, rd_ohm: 50 });
  eq('21.s1 a I', t[0].ID_mA, 6); eq('21.s1 a VR', t[0].VR_V, 9);
  eq('21.s1 b I', t[1].ID_mA, 5.53); eq('21.s1 b VR', t[1].VR_V, 8.3);
  eq('21.s1 c I', t[2].ID_mA, 5.42); eq('21.s1 c VD', t[2].VD_V, 0.87); eq('21.s1 c VR', t[2].VR_V, 8.13); }
{ const s = S({ E_V: 8, R_ohm: 2000, model: 'sourceR', VD0_V: 0.6, rd_ohm: 40 }); eq('21.s2 I', s.ID_mA, 3.63); eq('21.s2 VD', s.VD_V, 0.75); }
{ const t = E.solveThreeModels({ E_V: 6, R_ohm: 8000, VD_V: 0.7, VD0_V: 0.6, rd_ohm: 50 });
  eq('21.s3 a', t[0].ID_mA, 0.75); eq('21.s3 b', t[1].ID_mA, 0.6625, 0.0005); eq('21.s3 c I', t[2].ID_mA, 0.6708, 0.0005); eq('21.s3 c VD', t[2].VD_V, 0.6335, 0.0005); }
{ eq('21.s4-1', S({ E_V: 5, R_ohm: 1000, model: 'source', VD_V: 0.7, sourceReversed: true }).ID_mA, 0);
  eq('21.s4-2', S({ E_V: 4, R_ohm: 1000, model: 'source', VD_V: 0.7 }).ID_mA, 3.3);
  eq('21.s4-3', S({ E_V: 10, R_ohm: 2000, model: 'source', VD_V: 0.7, sourceReversed: true, diodeReversed: true }).ID_mA, 4.65);
  eq('21.s4-4', S({ E_V: 0.5, R_ohm: 1000, model: 'source', VD_V: 0.7 }).ID_mA, 0); }
{ const m = E.modelFromTwoPoints(0.5, 0, 0.7, 5); eq('21.s5 rd', m.rd_ohm, 40); eq('21.s5 VD0', m.VD0_V, 0.5);
  const s = S({ E_V: 1, R_ohm: 100, model: 'sourceR', VD0_V: 0.5, rd_ohm: 40 }); eq('21.s5 A', s.A_mA, 10); eq('21.s5 I', s.ID_mA, 3.57); eq('21.s5 VD', s.VD_V, 0.64, 0.005); }
{ const c = E.circuitFromLoadLine(4, 20); eq('21.s6 R', c.R_ohm, 200); eq('21.s6 I', S({ E_V: 4, R_ohm: 200, model: 'source', VD_V: 0.7 }).ID_mA, 16.5); }
{ const s = S({ E_V: 9, R_ohm: 1000, model: 'source', VD_V: 0.7, diodeReversed: true }); eq('21.s7 VR', s.VR_V, 0); eq('21.s7 |VD|', Math.abs(s.VD_V), 9); }
{ const s = S({ E_V: 5, R_ohm: 1000, model: 'source', VD_V: 0.7 }); eq('21.h1 I', s.ID_mA, 4.3); eq('21.h1 PD', s.PD_mW, 3.01); eq('21.h1 PR', s.PR_mW, 18.49); }
eq('21.h2 R', E.resistorForCurrent(9, 0.7, 20), 415);
{ const m = E.modelFromTwoPoints(0.6, 0, 0.75, 30); eq('21.h3 rd', m.rd_ohm, 5);
  const s = S({ E_V: 1.2, R_ohm: 25, model: 'sourceR', VD0_V: 0.6, rd_ohm: 5 }); eq('21.h3 A', s.A_mA, 48); eq('21.h3 I', s.ID_mA, 20); eq('21.h3 VD', s.VD_V, 0.7); }
{ const s = S({ E_V: 3, R_ohm: 100, model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 }); eq('21.h4 row4 I', s.ID_mA, 21.82); eq('21.h4 row4 VD', s.VD_V, 0.82, 0.005); }
{ const m = E.modelFromTwoPoints(0.5, 0, 0.75, 10); eq('21.h5 rd', m.rd_ohm, 25);
  const c = E.circuitFromLoadLine(2, 20); eq('21.h5 R', c.R_ohm, 100);
  const s = S({ E_V: 2, R_ohm: 100, model: 'sourceR', VD0_V: 0.5, rd_ohm: 25 }); eq('21.h5 I', s.ID_mA, 12); eq('21.h5 VD', s.VD_V, 0.8); }
{ const p = E.solveParallelPair({ E_V: 2, R_ohm: 1000, d1: { VD0_V: 0.5, rd_ohm: 40 }, d2: { VD0_V: 0.6, rd_ohm: 20 } });
  eq('21.h6 I1', p.I_mA[0], 1.44, 0.005); eq('21.h6 V', p.V_V, 0.56, 0.005); eq('21.h6 I2', p.I_mA[1], 0); eq('21.h6 d2 off', p.conducting[1], false); }

// ---- Meeting 22: LED in a circuit -------------------------------------------------------------
eq('2024 q3 a', E.solveLedBranch({ V_V: 5, VLED_V: 1.5, R_ohm: 200, extraDrop_V: 0.2 }).I_mA, 16.5);
{ const p = E.solveLedPair({ Vo_V: 5, VLED_V: 2, R5_ohm: 200, R6_ohm: 100 }); eq('2024 q4 b lit', p.lit, 'LED2'); eq('2024 q4 b I', p.I_mA, 30);
  const n = E.solveLedPair({ Vo_V: -4, VLED_V: 2, R5_ohm: 200, R6_ohm: 100 }); eq('2024 q4 c lit', n.lit, 'LED1'); eq('2024 q4 c I', n.I_mA, 10); }
eq('2023 q4 c', E.solveLedBranch({ V_V: 6, VLED_V: 1.5, R_ohm: 500 }).I_mA, 9);
eq('22.1 R', E.ledResistor({ V_V: 4, VLED_V: 1.2, I_mA: 10 }), 280);
{ const b = E.solveLedBranch({ V_V: 5, VLED_V: 2, R_ohm: 150 }); eq('22.2 I', b.I_mA, 20); eq('22.2 VR', b.VR_V, 3); }
eq('22.3 R', E.ledResistor({ V_V: 9, VLED_V: 2, I_mA: 10, nLeds: 2 }), 500);
eq('22.4 a', E.solveLedBranch({ V_V: 6, VLED_V: 1.5, R_ohm: 1000 }).I_mA, 4.5);
eq('22.4 b', E.solveLedBranch({ V_V: 0, VLED_V: 1.5, R_ohm: 1000 }).on, false);
{ const a = E.solveLedPair({ Vo_V: 6, VLED_V: 1.8, R5_ohm: 300, R6_ohm: 200 }); eq('22.5 a', a.I_mA, 21); eq('22.5 a lit', a.lit, 'LED2');
  const b = E.solveLedPair({ Vo_V: -6, VLED_V: 1.8, R5_ohm: 300, R6_ohm: 200 }); eq('22.5 b', b.I_mA, 14); eq('22.5 b lit', b.lit, 'LED1');
  const c = E.solveLedPair({ Vo_V: 1, VLED_V: 1.8, R5_ohm: 300, R6_ohm: 200 }); eq('22.5 c', c.lit, null); }
eq('22.6 Vmax', E.ledVmax({ VLED_V: 1.5, Imax_mA: 20, R_ohm: 500 }), 11.5);
eq('22.7 a', E.solveLedBranch({ V_V: 9, VLED_V: 2, R_ohm: 500, extraDrop_V: 0.2 }).I_mA, 13.6);
eq('22.7 b', E.solveLedBranch({ V_V: 9, VLED_V: 2, R_ohm: 500, extraDrop_V: 0.2, switchOpen: true }).I_mA, 0);
eq('22.8 VY', E.nodeBelowDiode({ VCC_V: 10, VD_V: 0.7, I_mA: 5, RC_ohm: 1000 }), 4.3);
{ // summary example: two LEDs and a characteristic
  const m = E.modelFromTwoPoints(1.2, 0, 1.5, 12); eq('22 sum rd', m.rd_ohm, 25); eq('22 sum VD0', m.VD0_V, 1.2);
  const vled = m.VD0_V + 10 / 1000 * m.rd_ohm; eq('22 sum VLED', vled, 1.45);
  eq('22 sum R', E.ledResistor({ V_V: 9, VLED_V: vled, I_mA: 10, nLeds: 2 }), 610);
  const s = S({ E_V: 9, R_ohm: 610, model: 'sourceR', VD0_V: 1.2, rd_ohm: 25 }); eq('22 sum I', s.ID_mA, 12.28); eq('22 sum VD', s.VD_V, 1.51, 0.005); }
{ const s = S({ E_V: 2.4, R_ohm: 120, model: 'source', VD_V: 0.7 }); eq('22.9 A', s.A_mA, 20); eq('22.9 I', s.ID_mA, 14.17); }
{ const c = E.circuitFromLoadLine(5, 25); eq('22.10 R', c.R_ohm, 200); eq('22.10 I', E.solveLedBranch({ V_V: 5, VLED_V: 1.8, R_ohm: 200 }).I_mA, 16); }
{ const b = E.solveLedBranch({ V_V: 12, VLED_V: 2, R_ohm: 1000 }); eq('22.11 I', b.I_mA, 10); eq('22.11 VR', b.VR_V, 10); }
eq('22.12 red', E.solveLedBranch({ V_V: 5, VLED_V: 1.8, R_ohm: 160 }).I_mA, 20);
eq('22.12 blue', E.solveLedBranch({ V_V: 5, VLED_V: 3, R_ohm: 160 }).I_mA, 12.5);
eq('22.s1', E.ledResistor({ V_V: 12, VLED_V: 2, I_mA: 20 }), 500);
eq('22.s2 red', E.ledResistor({ V_V: 5, VLED_V: 1.8, I_mA: 10 }), 320);
eq('22.s2 green', E.ledResistor({ V_V: 5, VLED_V: 2.2, I_mA: 10 }), 280);
eq('22.s2 blue', E.ledResistor({ V_V: 5, VLED_V: 3.2, I_mA: 10 }), 180);
eq('22.s3 5V', E.solveLedBranch({ V_V: 5, VLED_V: 2, R_ohm: 400 }).I_mA, 7.5);
eq('22.s3 1V', E.solveLedBranch({ V_V: 1, VLED_V: 2, R_ohm: 400 }).state, 'below');
eq('22.s3 -5V', E.solveLedBranch({ V_V: -5, VLED_V: 2, R_ohm: 400 }).state, 'reverse');
eq('22.s4 a', E.solveLedPair({ Vo_V: 8, VLED_V: 2, R5_ohm: 500, R6_ohm: 300 }).I_mA, 20);
eq('22.s4 b', E.solveLedPair({ Vo_V: -8, VLED_V: 2, R5_ohm: 500, R6_ohm: 300 }).I_mA, 12);
eq('22.s5', E.solveLedBranch({ V_V: 12, VLED_V: 2, R_ohm: 1000, extraDrop_V: 0.2 }).I_mA, 9.8);
eq('22.s6', E.solveLedBranch({ V_V: 3, VLED_V: 1.8, R_ohm: E.circuitFromLoadLine(3, 30).R_ohm }).I_mA, 12);
eq('22.h1 R', E.ledResistor({ V_V: 8, VLED_V: 1.2 + 8 / 1000 * 25, I_mA: 8, nLeds: 2 }), 650);
eq('22.h2 b', E.solveLedBranch({ V_V: 10, VLED_V: 2, R_ohm: 1000 }).I_mA, 8);
eq('22.h2 c', E.ledVmax({ VLED_V: 2, Imax_mA: 15, R_ohm: 1000 }), 17);
{ const b = E.solveLedBranch({ V_V: 5, VLED_V: 1.5, R_ohm: 700 }); eq('22.h3 I', b.I_mA, 5); eq('22.h3 VR', b.VR_V, 3.5); }
eq('22.h4 VY', E.nodeBelowDiode({ VCC_V: 12, VD_V: 0.7, I_mA: 3, RC_ohm: 2000 }), 5.3);

// ---- Meeting 22, optional: the zener regulator --------------------------------------------------
{ const z = E.solveZener({ E_V: 10, R_ohm: 5, RL_ohm: 8, VZ_V: 5, IZmax_mA: 1500 });
  eq('2013 q3 open', z.VoOpen_V, 6.15, 0.005); eq('2013 q3 reg', z.regulating, true); eq('2013 q3 I', z.I_mA, 1000); eq('2013 q3 IL', z.IL_mA, 625); eq('2013 q3 IZ', z.IZ_mA, 375);
  const r = E.zenerLoadForIz({ E_V: 10, R_ohm: 5, VZ_V: 5, IZ_mA: 750 }); eq('2013 q3 c IL', r.IL_mA, 250); eq('2013 q3 c RL', r.RL_ohm, 20);
  const o = E.solveZener({ E_V: 10, R_ohm: 5, RL_ohm: Infinity, VZ_V: 5, IZmax_mA: 1500 }); eq('2013 q3 d IZ', o.IZ_mA, 1000); eq('2013 q3 d safe', o.safe, true); }
{ const z = E.solveZener({ E_V: 12, R_ohm: 100, RL_ohm: 300, VZ_V: 6 }); eq('22.13 open', z.VoOpen_V, 9); eq('22.13 I', z.I_mA, 60); eq('22.13 IL', z.IL_mA, 20); eq('22.13 IZ', z.IZ_mA, 40); }
{ const z = E.solveZener({ E_V: 15, R_ohm: 120, RL_ohm: 450, VZ_V: 9 }); eq('22.h5 open', z.VoOpen_V, 11.84, 0.005); eq('22.h5 I', z.I_mA, 50); eq('22.h5 IL', z.IL_mA, 20); eq('22.h5 IZ', z.IZ_mA, 30); }
{ const z = E.solveZener({ E_V: 10, R_ohm: 100, RL_ohm: 100, VZ_V: 6 }); eq('zener not regulating', z.regulating, false); eq('zener nr Vo', z.Vo_V, 5); eq('zener nr IZ', z.IZ_mA, 0); }

// ---- The reserved quiz: the engine must solve it, and must flag it as reserved -----------------
{ const m = E.modelFromTwoPoints(0.6, 0, 1, 20); eq('quiz rd', m.rd_ohm, 20);
  const s = S({ E_V: 4, R_ohm: 100, model: 'sourceR', VD0_V: 0.6, rd_ohm: 20 }); eq('quiz I', s.ID_mA, 28.33); eq('quiz VD', s.VD_V, 1.17, 0.005);
  eq('quiz reserved series', E.isReservedSeries({ E_V: 4, R_ohm: 100, VD0_V: 0.6, rd_ohm: 20 }), true);
  eq('quiz reserved led', E.isReservedLed({ V_V: 6, VLED_V: 2, R_ohm: 250 }), true);
  eq('lesson example is not reserved', E.isReservedSeries({ E_V: 1.5, R_ohm: 50, VD0_V: 0.6, rd_ohm: 10 }), false);
  eq('the quiz diode is reserved with any circuit', E.isReservedSeries({ E_V: 2, R_ohm: 60, VD0_V: 0.6, rd_ohm: 20 }), true);
  eq('the first lesson example (0.7 V, 20 ohm) is not reserved', E.isReservedSeries({ E_V: 10, R_ohm: 1000, VD0_V: 0.7, rd_ohm: 20 }), false);
  eq('exam 2023 is not reserved', E.isReservedLed({ V_V: 6, VLED_V: 1.5, R_ohm: 500 }), false); }

// ---- General properties ------------------------------------------------------------------------
{ // Kirchhoff holds, and the operating point is on both lines, over a grid
  let bad = 0, n = 0;
  [0.3, 1, 1.5, 3, 5, 9, 12].forEach(function (e) {
    [47, 100, 330, 1000, 4700].forEach(function (r) {
      E.MODEL_KEYS.forEach(function (m) {
        [false, true].forEach(function (rev) {
          const s = S({ E_V: e, R_ohm: r, model: m, VD_V: 0.7, VD0_V: 0.6, rd_ohm: 15, diodeReversed: rev });
          n++;
          const kvl = Math.abs(s.E_V - s.VR_V - Math.abs(s.VD_V)) < 1e-9;
          const onLine = !s.conducting || Math.abs(E.loadLine(e, r).I_mA_at(s.VD_V) - s.ID_mA) < 1e-9;
          const onChar = !s.conducting || s.rd_ohm === 0 || Math.abs(E.characteristicI_mA({ model: m, VD0_V: 0.6, rd_ohm: 15 }, s.VD_V) - s.ID_mA) < 1e-6;
          if (!kvl || !onLine || !onChar || s.ID_mA < 0) bad++;
        });
      });
    });
  });
  eq('grid of ' + n + ' circuits: KVL, on the load line, on the characteristic', bad, 0);
}
{ const r = E.solveRealDiode(10, 1000); eq('real diode near 0.7 V', r.VD_V, 0.7, 0.03); eq('real diode on the load line', (10 - r.VD_V) / 1000 * 1000, r.ID_mA, 1e-6); }
{ eq('validate correct', E.validateAnswer(9.3, '9.3').status, 'correct');
  eq('validate comma', E.validateAnswer(9.3, '9,3').status, 'correct');
  eq('validate rounding', E.validateAnswer(9.1176, '9.12').status, 'correct');
  eq('validate wrong', E.validateAnswer(9.3, '10').status, 'wrong');
  eq('validate unit', E.validateAnswer(9.3, '0.0093').trap, 'unit');
  eq('validate trap', E.validateAnswer(9.3, '10', { traps: [{ value: 10, msgHe: 'x' }] }).trap, 0);
  eq('validate invalid', E.validateAnswer(9.3, '9.3mA').status, 'invalid');
  eq('validate 0.7 is not 0.75', E.validateAnswer(0.75, '0.7').status, 'wrong'); }
{ eq('fmtI', E.fmtI(9.1176), '9.12 mA'); eq('fmtI small', E.fmtI(0.6625), '0.663 mA'); eq('fmtR', E.fmtR(1200), '1.2 kΩ'); eq('fmtR small', E.fmtR(50), '50 Ω');
  eq('fmtV', E.fmtV(0.75), '0.75 V'); eq('cV', E.cV(10), '10V'); eq('cR', E.cR(2300), '2.3kΩ'); eq('cI', E.cI(9.12), '9.12mA'); eq('fmtP', E.fmtP(18.49), '18.49 mW'); }
{ const d = E.deriveSeries({ E_V: 10, R_ohm: 1000, model: 'sourceR', VD0_V: 0.7, rd_ohm: 20 });
  eq('derive lines', d[0].lines.join(' | '), 'ID = (E - VD0) / (R + rd) | = (10V - 0.7V) / (1kΩ + 20Ω) | = 9.12 mA');
  eq('derive lines 2', d[1].lines.join(' | '), 'VD = VD0 + ID · rd | = 0.7V + 9.12mA · 20Ω | = 0.882 V'); }

console.log((failed ? 'FAILED ' : 'OK ') + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
