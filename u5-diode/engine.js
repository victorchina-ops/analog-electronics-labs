/**
 * engine.js - DiodeEngine: the diode in a DC circuit (unit U5).
 *
 * Three models of a conducting diode (wire / internal source / internal source + internal resistor),
 * "conducting or not", the load line and the operating point, LED branches as they appear in the
 * exam (comparator or op-amp output, saturated switch, collector branch), the optional zener
 * regulator, number formatting, BiDi helpers, exam-style derivations (formula / substitution /
 * result) and a tolerant answer checker.
 *
 * No DOM and no modules: attaches window.DiodeEngine, and also runs under Node (module.exports),
 * so the tools can recompute every expected answer.
 *
 * Units are in the field names: _V, _ohm, _mA, _mW. Currents are in mA everywhere.
 */
(function (global) {
  'use strict';

  // ---------------------------------------------------------------------------------------------
  // BiDi isolation helpers (mandatory for Hebrew + maths / Latin terms)
  // ---------------------------------------------------------------------------------------------
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /** Inline maths, signed numbers, variables and units: isolated left-to-right chip. */
  function L(text) {
    return '<bdi dir="ltr" class="ltr-inline">' + escapeHtml(text) + '</bdi>';
  }

  /** A short Latin term (LED, VD0, Q): isolated left-to-right, no chip. */
  function T(text) {
    return '<bdi dir="ltr" class="ltr-term">' + escapeHtml(text) + '</bdi>';
  }

  // ---------------------------------------------------------------------------------------------
  // Units and number formatting
  // ---------------------------------------------------------------------------------------------
  const R_UNITS = { 'Ω': 1, 'kΩ': 1e3, 'MΩ': 1e6 };
  const I_UNITS = { 'µA': 1e-3, 'mA': 1, 'A': 1e3 };      // to mA
  const V_UNITS = { 'mV': 1e-3, 'V': 1 };

  function toOhms(val, unit) { return Number(val) * (R_UNITS[unit] || 1); }
  function toMilliAmps(val, unit) { return Number(val) * (I_UNITS[unit] || 1); }
  function toVolts(val, unit) { return Number(val) * (V_UNITS[unit] || 1); }

  /** Fixed decimals, then trailing zeros removed: 9.30 -> "9.3", 10.00 -> "10", -0 -> "0". */
  function fmtNum(val, decimals) {
    if (!Number.isFinite(val)) return '—';
    const d = decimals === undefined ? 2 : decimals;
    // the tiny nudge makes 0.6625 round up to 0.663 even though its binary form is a hair below
    let r = Number((val + (val < 0 ? -1e-12 : 1e-12)).toFixed(d));
    if (Object.is(r, -0) || Math.abs(r) < 1e-12) r = 0;
    let s = r.toFixed(d);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s;
  }

  /** The rounding used in the lesson material: two decimals from 1 up, three below 1. */
  function smart(val) {
    if (!Number.isFinite(val)) return '—';
    const a = Math.abs(val);
    if (a >= 1) return fmtNum(val, 2);
    return fmtNum(val, 3);
  }

  function fmtV(volts) { return smart(volts) + ' V'; }

  function fmtI(mA) {
    if (!Number.isFinite(mA)) return '—';
    const a = Math.abs(mA);
    if (a >= 1000) return smart(mA / 1000) + ' A';
    if (a > 0 && a < 0.01) return smart(mA * 1000) + ' µA';
    return smart(mA) + ' mA';
  }

  function fmtR(ohms) {
    if (!Number.isFinite(ohms)) return '∞';
    const a = Math.abs(ohms);
    if (a >= 1e6) return fmtNum(ohms / 1e6, 2) + ' MΩ';
    if (a >= 1e3) return fmtNum(ohms / 1e3, 2) + ' kΩ';
    return fmtNum(ohms, 1) + ' Ω';
  }

  function fmtP(mW) {
    if (!Number.isFinite(mW)) return '—';
    const a = Math.abs(mW);
    if (a >= 1000) return smart(mW / 1000) + ' W';
    return smart(mW) + ' mW';
  }

  // Compact forms for substitution lines, as written in the lesson documents: 10V, 1.2kΩ, 9.12mA.
  function cV(volts) { return smart(volts) + 'V'; }
  function cI(mA) { return fmtI(mA).replace(' ', ''); }
  function cR(ohms) { return fmtR(ohms).replace(' ', ''); }

  // ---------------------------------------------------------------------------------------------
  // The three models
  // ---------------------------------------------------------------------------------------------
  const MODELS = {
    ideal: {
      key: 'ideal', num: 1, nameHe: 'דיודה אידיאלית', shortHe: 'אידיאלית', insideHe: 'חוט',
      whenHe: 'כשכתוב שהדיודה אידיאלית', formulaI: 'ID = E / R', formulaV: 'VD = 0'
    },
    source: {
      key: 'source', num: 2, nameHe: 'מודל מקור המתח', shortHe: 'מקור מתח', insideHe: 'מקור מתח פנימי',
      whenHe: 'כשנתון מתח ההולכה VD', formulaI: 'ID = (E - VD) / R', formulaV: 'VD = 0.7V'
    },
    sourceR: {
      key: 'sourceR', num: 3, nameHe: 'מודל מקור המתח והנגד', shortHe: 'מקור מתח ונגד',
      insideHe: 'מקור מתח פנימי ונגד פנימי', whenHe: 'כשנתונים VD0 ו-rd, או אופיין משופע',
      formulaI: 'ID = (E - VD0) / (R + rd)', formulaV: 'VD = VD0 + ID · rd'
    }
  };
  const MODEL_KEYS = ['ideal', 'source', 'sourceR'];

  const DEFAULTS = { VD_V: 0.7, VD0_V: 0.6, rd_ohm: 10 };

  /** Threshold voltage and internal resistance of one diode in the chosen model. */
  function diodeParams(cfg) {
    const model = MODELS[cfg.model] ? cfg.model : 'source';
    if (model === 'ideal') return { model: model, Vth_V: 0, rd_ohm: 0 };
    if (model === 'source') {
      const vd = cfg.VD_V === undefined ? DEFAULTS.VD_V : Number(cfg.VD_V);
      return { model: model, Vth_V: vd, rd_ohm: 0 };
    }
    const vd0 = cfg.VD0_V === undefined ? DEFAULTS.VD0_V : Number(cfg.VD0_V);
    const rd = cfg.rd_ohm === undefined ? DEFAULTS.rd_ohm : Number(cfg.rd_ohm);
    return { model: model, Vth_V: vd0, rd_ohm: rd };
  }

  /**
   * A source, a resistor and one diode (or nDiodes identical diodes) in series.
   *
   * cfg: { E_V, R_ohm, model: 'ideal' | 'source' | 'sourceR', VD_V, VD0_V, rd_ohm,
   *        diodeReversed, sourceReversed, nDiodes }
   * E_V is the size of the source; reversing is done with the two flags.
   *
   * Returns every quantity the unit asks about. VD_V is the voltage from anode to cathode of one
   * diode: positive when it conducts, and when it does not conduct the whole source voltage sits
   * on the diode (plus E below the threshold, minus E in reverse bias).
   */
  function solveSeries(cfg) {
    const E = Math.abs(Number(cfg.E_V) || 0);
    const R = Math.max(Number(cfg.R_ohm) || 0, 1e-9);
    const n = Math.max(1, Math.round(Number(cfg.nDiodes) || 1));
    const p = diodeParams(cfg);
    const forward = !(Boolean(cfg.diodeReversed) !== Boolean(cfg.sourceReversed));
    const Vth = p.Vth_V * n;
    const rd = p.rd_ohm * n;
    const conducting = forward && E > Vth + 1e-12;
    let I_A = 0, VDchain = forward ? E : -E, state = forward ? 'below' : 'reverse';
    if (conducting) {
      I_A = (E - Vth) / (R + rd);
      VDchain = Vth + I_A * rd;
      state = 'on';
    }
    const VR = I_A * R;
    const VD = VDchain / n;
    const ID_mA = I_A * 1000;
    return {
      model: p.model, modelNum: MODELS[p.model].num, nDiodes: n,
      E_V: E, R_ohm: R, Vth_V: p.Vth_V, rd_ohm: p.rd_ohm,
      diodeReversed: Boolean(cfg.diodeReversed), sourceReversed: Boolean(cfg.sourceReversed),
      forward: forward, conducting: conducting, state: state,          // 'on' | 'below' | 'reverse'
      ID_mA: ID_mA, VD_V: VD, VDchain_V: VDchain, VR_V: VR,
      PD_mW: Math.max(0, VD) * ID_mA, PR_mW: VR * ID_mA, PE_mW: E * ID_mA,
      A_mA: E / R * 1000, B_V: E,                                        // the two points of the load line
      Q: { V_V: conducting ? VD : (forward ? E : 0), I_mA: ID_mA }
    };
  }

  /** The same circuit solved in all three models, for the comparison table. */
  function solveThreeModels(cfg) {
    return MODEL_KEYS.map(function (m) {
      return solveSeries(Object.assign({}, cfg, { model: m }));
    });
  }

  // ---------------------------------------------------------------------------------------------
  // The load line and the characteristic
  // ---------------------------------------------------------------------------------------------
  /** The load line of a source E and a resistor R: A on the current axis, B on the voltage axis. */
  function loadLine(E_V, R_ohm) {
    const E = Number(E_V), R = Number(R_ohm);
    return {
      E_V: E, R_ohm: R,
      A: { V_V: 0, I_mA: E / R * 1000 },
      B: { V_V: E, I_mA: 0 },
      slope_mA_per_V: -1000 / R,
      I_mA_at: function (v) { return (E - v) / R * 1000; },
      V_V_at: function (i_mA) { return E - i_mA / 1000 * R; }
    };
  }

  /** From a drawn load line back to the circuit: E is where it meets the voltage axis, R = E / Imax. */
  function circuitFromLoadLine(B_V, A_mA) {
    return { E_V: Number(B_V), R_ohm: Number(B_V) / (Number(A_mA) / 1000) };
  }

  /** The model of a diode from two points on the conducting part of its characteristic. */
  function modelFromTwoPoints(V1_V, I1_mA, V2_V, I2_mA) {
    const rd = (V2_V - V1_V) / ((I2_mA - I1_mA) / 1000);
    return { rd_ohm: rd, VD0_V: V1_V - I1_mA / 1000 * rd };
  }

  /** Current of the characteristic of one diode at a forward voltage v (mA). Infinity on a vertical part. */
  function characteristicI_mA(cfg, v) {
    const p = diodeParams(cfg);
    if (v < p.Vth_V - 1e-12) return 0;
    if (p.rd_ohm <= 0) return v > p.Vth_V + 1e-12 ? Infinity : 0;
    return (v - p.Vth_V) / p.rd_ohm * 1000;
  }

  /**
   * The characteristic as a polyline for drawing, inside the window [Vmin, Vmax] x [0, Imax].
   * Returns [{ V_V, I_mA }, ...]: the blocked part on the voltage axis, then the conducting part.
   */
  function characteristicPolyline(cfg, Vmax_V, Imax_mA, Vmin_V) {
    const p = diodeParams(cfg);
    const v0 = Vmin_V === undefined ? 0 : Vmin_V;
    const pts = [{ V_V: v0, I_mA: 0 }, { V_V: p.Vth_V, I_mA: 0 }];
    if (p.rd_ohm <= 0) {
      pts.push({ V_V: p.Vth_V, I_mA: Imax_mA });
    } else {
      const vTop = p.Vth_V + Imax_mA / 1000 * p.rd_ohm;
      if (vTop <= Vmax_V) pts.push({ V_V: vTop, I_mA: Imax_mA });
      else pts.push({ V_V: Vmax_V, I_mA: (Vmax_V - p.Vth_V) / p.rd_ohm * 1000 });
    }
    return pts;
  }

  // A smooth "real" silicon diode, for the picture of the true characteristic and for comparing the models.
  const REAL = { Is_mA: 8.3e-6, nVt_V: 0.05 };       // about 10 mA at 0.7 V

  function realDiodeI_mA(v, real) {
    const r = real || REAL;
    return r.Is_mA * (Math.exp(v / r.nVt_V) - 1);
  }

  /** Operating point of the smooth diode with a source and a resistor (bisection on the load line). */
  function solveRealDiode(E_V, R_ohm, real) {
    const E = Number(E_V), R = Number(R_ohm);
    if (!(E > 0)) return { VD_V: E, ID_mA: realDiodeI_mA(E, real) };
    let lo = 0, hi = E;
    for (let k = 0; k < 80; k++) {
      const mid = (lo + hi) / 2;
      const f = realDiodeI_mA(mid, real) - (E - mid) / R * 1000;
      if (f > 0) hi = mid; else lo = mid;
    }
    const v = (lo + hi) / 2;
    return { VD_V: v, ID_mA: (E - v) / R * 1000 };
  }

  /** The series resistor that gives a wanted current, with any fixed drops in the branch. */
  function resistorForCurrent(E_V, drops_V, I_mA) {
    const sum = (Array.isArray(drops_V) ? drops_V : [drops_V || 0]).reduce(function (a, b) { return a + Number(b); }, 0);
    return (Number(E_V) - sum) / (Number(I_mA) / 1000);
  }

  // ---------------------------------------------------------------------------------------------
  // LED branches, as they appear in the exam
  // ---------------------------------------------------------------------------------------------
  /**
   * A branch fed by a voltage V (a source, a comparator or op-amp output, or VCC): resistor, nLeds
   * identical LEDs, and optionally one more fixed drop (a closed switch or a saturated transistor).
   *
   * cfg: { V_V, VLED_V, R_ohm, nLeds, extraDrop_V, ledReversed, switchOpen, Imax_mA }
   * V_V may be negative (an op-amp output); the LED lights only when the voltage in its own
   * direction is larger than everything that must drop before the resistor.
   */
  function solveLedBranch(cfg) {
    const V = Number(cfg.V_V) || 0;
    const VLED = Number(cfg.VLED_V) || 0;
    const R = Math.max(Number(cfg.R_ohm) || 0, 1e-9);
    const n = Math.max(1, Math.round(Number(cfg.nLeds) || 1));
    const extra = Number(cfg.extraDrop_V) || 0;
    const Vf = cfg.ledReversed ? -V : V;                       // the voltage in the LED's own direction
    const need = n * VLED + extra;
    let state = 'on';
    if (cfg.switchOpen) state = 'open';
    else if (Vf < 0) state = 'reverse';
    else if (Vf <= need + 1e-12) state = 'below';
    const on = state === 'on';
    const I_mA = on ? (Vf - need) / R * 1000 : 0;
    const Imax = cfg.Imax_mA === undefined ? Infinity : Number(cfg.Imax_mA);
    return {
      V_V: V, VLED_V: VLED, R_ohm: R, nLeds: n, extraDrop_V: extra,
      on: on, state: state,                                    // 'on' | 'below' | 'reverse' | 'open'
      I_mA: I_mA, VR_V: I_mA / 1000 * R, need_V: need,
      PLED_mW: VLED * I_mA, over: I_mA > Imax + 1e-9
    };
  }

  /** Limiting resistor for a wanted LED current. */
  function ledResistor(cfg) {
    const n = Math.max(1, Math.round(Number(cfg.nLeds) || 1));
    const extra = Number(cfg.extraDrop_V) || 0;
    return (Math.abs(Number(cfg.V_V)) - n * Number(cfg.VLED_V) - extra) / (Number(cfg.I_mA) / 1000);
  }

  /** The largest voltage that may reach the branch without exceeding the LED's maximum current. */
  function ledVmax(cfg) {
    return Number(cfg.VLED_V) + Number(cfg.Imax_mA) / 1000 * Number(cfg.R_ohm);
  }

  /**
   * Two LEDs at one output, each with its own resistor, facing opposite ways (exam 2024, question 4):
   * LED2 with R6 conducts from the output to ground (positive output), LED1 with R5 conducts from
   * ground to the output (negative output).
   */
  function solveLedPair(cfg) {
    const Vo = Number(cfg.Vo_V) || 0;
    const b2 = solveLedBranch({ V_V: Vo, VLED_V: cfg.VLED2_V === undefined ? cfg.VLED_V : cfg.VLED2_V, R_ohm: cfg.R6_ohm });
    const b1 = solveLedBranch({ V_V: -Vo, VLED_V: cfg.VLED1_V === undefined ? cfg.VLED_V : cfg.VLED1_V, R_ohm: cfg.R5_ohm });
    const lit = b2.on ? 'LED2' : (b1.on ? 'LED1' : null);
    return { Vo_V: Vo, lit: lit, LED1: b1, LED2: b2, I_mA: b2.on ? b2.I_mA : (b1.on ? b1.I_mA : 0) };
  }

  /** The voltage at a point below a conducting diode and a resistor that hang from VCC (exam 2025, question 3). */
  function nodeBelowDiode(cfg) {
    return Number(cfg.VCC_V) - Number(cfg.VD_V) - Number(cfg.I_mA) / 1000 * Number(cfg.RC_ohm);
  }

  // ---------------------------------------------------------------------------------------------
  // Optional: the zener regulator
  // ---------------------------------------------------------------------------------------------
  /**
   * Source E, series resistor R, an ideal zener of VZ across the load RL.
   * RL_ohm may be Infinity (load disconnected).
   */
  function solveZener(cfg) {
    const E = Number(cfg.E_V), R = Number(cfg.R_ohm), VZ = Number(cfg.VZ_V);
    const RL = cfg.RL_ohm === undefined || cfg.RL_ohm === null ? Infinity : Number(cfg.RL_ohm);
    const VoOpen = Number.isFinite(RL) ? E * RL / (R + RL) : E;        // the load voltage without the zener
    const regulating = VoOpen > VZ + 1e-12;
    let Vo, I_mA, IL_mA, IZ_mA;
    if (regulating) {
      Vo = VZ;
      I_mA = (E - VZ) / R * 1000;
      IL_mA = Number.isFinite(RL) ? VZ / RL * 1000 : 0;
      IZ_mA = I_mA - IL_mA;
    } else {
      Vo = VoOpen;
      I_mA = Number.isFinite(RL) ? E / (R + RL) * 1000 : 0;
      IL_mA = I_mA;
      IZ_mA = 0;
    }
    const IZmax = cfg.IZmax_mA === undefined ? Infinity : Number(cfg.IZmax_mA);
    return {
      E_V: E, R_ohm: R, RL_ohm: RL, VZ_V: VZ,
      VoOpen_V: VoOpen, regulating: regulating, Vo_V: Vo,
      I_mA: I_mA, IL_mA: IL_mA, IZ_mA: IZ_mA, PZ_mW: Vo * IZ_mA,
      safe: IZ_mA <= IZmax + 1e-9
    };
  }

  /** The load that leaves a given current in the zener. */
  function zenerLoadForIz(cfg) {
    const I_mA = (Number(cfg.E_V) - Number(cfg.VZ_V)) / Number(cfg.R_ohm) * 1000;
    const IL_mA = I_mA - Number(cfg.IZ_mA);
    return { I_mA: I_mA, IL_mA: IL_mA, RL_ohm: Number(cfg.VZ_V) / (IL_mA / 1000) };
  }

  // ---------------------------------------------------------------------------------------------
  // Challenge: two different diodes in parallel (model 3 each), fed through one resistor
  // ---------------------------------------------------------------------------------------------
  function solveParallelPair(cfg) {
    const E = Number(cfg.E_V), R = Number(cfg.R_ohm);
    const d = [cfg.d1, cfg.d2].map(function (x) { return { VD0_V: Number(x.VD0_V), rd_ohm: Number(x.rd_ohm) }; });
    const lowFirst = d[0].VD0_V <= d[1].VD0_V ? [0, 1] : [1, 0];
    const a = d[lowFirst[0]], b = d[lowFirst[1]];
    const out = { V_V: E, I_mA: [0, 0], conducting: [false, false] };
    if (E <= a.VD0_V) return out;                                       // neither conducts
    const Ia = (E - a.VD0_V) / (R + a.rd_ohm);
    const Va = a.VD0_V + Ia * a.rd_ohm;
    if (Va <= b.VD0_V + 1e-12) {                                        // only the lower threshold conducts
      out.V_V = Va; out.I_mA[lowFirst[0]] = Ia * 1000; out.conducting[lowFirst[0]] = true;
      return out;
    }
    // both conduct: (E - V)/R = (V - Va0)/ra + (V - Vb0)/rb
    const V = (E / R + a.VD0_V / a.rd_ohm + b.VD0_V / b.rd_ohm) / (1 / R + 1 / a.rd_ohm + 1 / b.rd_ohm);
    out.V_V = V;
    out.I_mA[lowFirst[0]] = (V - a.VD0_V) / a.rd_ohm * 1000;
    out.I_mA[lowFirst[1]] = (V - b.VD0_V) / b.rd_ohm * 1000;
    out.conducting = [true, true];
    return out;
  }

  // ---------------------------------------------------------------------------------------------
  // Derivations: the worked solution as blocks of formula / substitution / result lines
  // ---------------------------------------------------------------------------------------------
  function block(titleHe, lines, noteHe) { return { titleHe: titleHe || '', lines: lines, noteHe: noteHe || '' }; }

  /** The worked solution of a series circuit in its model, the way an exam answer is written. */
  function deriveSeries(cfg) {
    const s = solveSeries(cfg);
    const out = [];
    if (s.state === 'reverse') {
      out.push(block('הדיודה בממתח אחורי', ['ID = 0 mA', 'VR = ID · R = 0 V', 'VD = -' + cV(s.E_V) + ' (כל מתח המקור, בכיוון האחורי)'],
        'דיודה שאינה מוליכה היא נתק: אין זרם, אין מפל מתח על הנגד, וכל מתח המקור נופל עליה.'));
      return out;
    }
    if (s.state === 'below') {
      out.push(block('המקור קטן ממתח הסף', ['E = ' + cV(s.E_V) + ' < ' + cV(s.Vth_V * s.nDiodes), 'ID = 0 mA', 'VR = 0 V'],
        'מוציאים את הדיודה בדמיון: המתח שמגיע אליה קטן ממתח הסף, ולכן היא נתק.'));
      return out;
    }
    const n = s.nDiodes;
    if (s.model === 'ideal') {
      out.push(block('מודל 1 - דיודה אידיאלית (חוט)', ['ID = E / R', '= ' + cV(s.E_V) + ' / ' + cR(s.R_ohm), '= ' + fmtI(s.ID_mA)]));
      out.push(block('', ['VD = 0 V', 'VR = E = ' + fmtV(s.VR_V)]));
    } else if (s.model === 'source') {
      const drops = n === 1 ? ' - VD' : ' - ' + n + ' · VD';
      const dropsN = n === 1 ? ' - ' + cV(s.Vth_V) : ' - ' + n + ' · ' + cV(s.Vth_V);
      out.push(block('מודל 2 - מקור מתח', ['ID = (E' + drops + ') / R', '= (' + cV(s.E_V) + dropsN + ') / ' + cR(s.R_ohm), '= ' + fmtI(s.ID_mA)]));
      out.push(block('', ['VR = ID · R', '= ' + cI(s.ID_mA) + ' · ' + cR(s.R_ohm), '= ' + fmtV(s.VR_V)]));
    } else {
      out.push(block('מודל 3 - מקור מתח ונגד', ['ID = (E - VD0) / (R + rd)',
        '= (' + cV(s.E_V) + ' - ' + cV(s.Vth_V * n) + ') / (' + cR(s.R_ohm) + ' + ' + cR(s.rd_ohm * n) + ')', '= ' + fmtI(s.ID_mA)]));
      out.push(block('', ['VD = VD0 + ID · rd', '= ' + cV(s.Vth_V) + ' + ' + cI(s.ID_mA) + ' · ' + cR(s.rd_ohm), '= ' + fmtV(s.VD_V)]));
    }
    return out;
  }

  /** The two points of the load line. */
  function deriveLoadLine(E_V, R_ohm) {
    const ll = loadLine(E_V, R_ohm);
    return [
      block('הנקודה A - מקצרים את הדיודה', ['ID(A) = E / R', '= ' + cV(E_V) + ' / ' + cR(R_ohm), '= ' + fmtI(ll.A.I_mA)]),
      block('הנקודה B - מנתקים את הדיודה', ['VD(B) = E', '= ' + fmtV(E_V)])
    ];
  }

  /** rd and VD0 from two points of the characteristic. */
  function deriveModelFromPoints(V1_V, I1_mA, V2_V, I2_mA) {
    const m = modelFromTwoPoints(V1_V, I1_mA, V2_V, I2_mA);
    return [
      block('ההתנגדות הדינמית - שיפוע הקטע המוליך', ['rd = (V2 - V1) / (I2 - I1)',
        '= (' + cV(V2_V) + ' - ' + cV(V1_V) + ') / (' + cI(I2_mA) + ' - ' + cI(I1_mA) + ')', '= ' + fmtR(m.rd_ohm)]),
      block('מתח הסף', ['VD0 = V1 - I1 · rd', '= ' + cV(V1_V) + ' - ' + cI(I1_mA) + ' · ' + cR(m.rd_ohm), '= ' + fmtV(m.VD0_V)])
    ];
  }

  /** From a drawn load line back to the source and the resistor. */
  function deriveCircuitFromLoadLine(B_V, A_mA) {
    const c = circuitFromLoadLine(B_V, A_mA);
    return [
      block('מתח המקור - החיתוך עם ציר המתח', ['E = ' + fmtV(c.E_V)]),
      block('הנגד - מתח המקור חלקי הזרם המרבי', ['R = E / Imax', '= ' + cV(B_V) + ' / ' + cI(A_mA), '= ' + fmtR(c.R_ohm)])
    ];
  }

  /** The current of an LED branch, or why it is off. */
  function deriveLedBranch(cfg) {
    const s = solveLedBranch(cfg);
    if (s.state === 'open') return [block('המתג פתוח', ['I = 0 mA'], 'מתג פתוח הוא נתק: אין זרם בענף, והנורית כבויה.')];
    if (s.state === 'reverse') return [block('הנורית בממתח אחורי', ['I = 0 mA'], 'המתח שמגיע לענף הפוך לכיוון ההולכה של הנורית. היא כבויה.')];
    if (s.state === 'below') {
      return [block('המתח קטן ממתח ההולכה', [cV(Math.abs(s.V_V)) + ' < ' + cV(s.need_V), 'I = 0 mA'],
        'המתח שמגיע לענף קטן ממתח ההולכה. הנורית כבויה והזרם אפס.')];
    }
    const sym = (s.nLeds === 1 ? 'VLED' : s.nLeds + ' · VLED') + (s.extraDrop_V ? ' - VS' : '');
    const nums = (s.nLeds === 1 ? cV(s.VLED_V) : s.nLeds + ' · ' + cV(s.VLED_V)) + (s.extraDrop_V ? ' - ' + cV(s.extraDrop_V) : '');
    return [
      block('הזרם בנורית', ['I = (V - ' + sym + ') / R', '= (' + cV(Math.abs(s.V_V)) + ' - ' + nums + ') / ' + cR(s.R_ohm), '= ' + fmtI(s.I_mA)]),
      block('המתח על הנגד', ['VR = I · R', '= ' + cI(s.I_mA) + ' · ' + cR(s.R_ohm), '= ' + fmtV(s.VR_V)])
    ];
  }

  /** The limiting resistor of an LED. */
  function deriveLedResistor(cfg) {
    const R = ledResistor(cfg);
    const n = Math.max(1, Math.round(Number(cfg.nLeds) || 1));
    const extra = Number(cfg.extraDrop_V) || 0;
    const sym = (n === 1 ? 'VLED' : n + ' · VLED') + (extra ? ' - VS' : '');
    const nums = (n === 1 ? cV(cfg.VLED_V) : n + ' · ' + cV(cfg.VLED_V)) + (extra ? ' - ' + cV(extra) : '');
    return [block('נגד ההגבלה', ['R = (V - ' + sym + ') / I', '= (' + cV(Math.abs(cfg.V_V)) + ' - ' + nums + ') / ' + cI(cfg.I_mA), '= ' + fmtR(R)])];
  }

  /** The three currents of a zener regulator, after checking that it regulates. */
  function deriveZener(cfg) {
    const z = solveZener(cfg);
    const out = [];
    if (Number.isFinite(z.RL_ohm)) {
      out.push(block('בדיקה: המתח על העומס בלי הזנר', ['Vo(open) = E · RL / (R + RL)',
        '= ' + cV(z.E_V) + ' · ' + cR(z.RL_ohm) + ' / (' + cR(z.R_ohm) + ' + ' + cR(z.RL_ohm) + ')', '= ' + fmtV(z.VoOpen_V)],
      z.regulating ? 'גדול ממתח הזנר, ולכן הזנר מוליך ומחזיק את המוצא על ' + cV(z.VZ_V) + '.'
        : 'קטן ממתח הזנר, ולכן הזנר אינו מוליך והמוצא אינו מיוצב.'));
    }
    if (!z.regulating) {
      out.push(block('הזנר אינו מוליך', ['IZ = 0 mA', 'Vo = ' + fmtV(z.Vo_V)]));
      return out;
    }
    out.push(block('הזרם בנגד הטורי', ['I = (E - VZ) / R', '= (' + cV(z.E_V) + ' - ' + cV(z.VZ_V) + ') / ' + cR(z.R_ohm), '= ' + fmtI(z.I_mA)]));
    if (Number.isFinite(z.RL_ohm)) {
      out.push(block('הזרם בעומס', ['IL = VZ / RL', '= ' + cV(z.VZ_V) + ' / ' + cR(z.RL_ohm), '= ' + fmtI(z.IL_mA)]));
      out.push(block('הזרם בזנר', ['IZ = I - IL', '= ' + cI(z.I_mA) + ' - ' + cI(z.IL_mA), '= ' + fmtI(z.IZ_mA)]));
    } else {
      out.push(block('העומס מנותק', ['IL = 0 mA', 'IZ = I = ' + fmtI(z.IZ_mA)], 'בלי עומס כל הזרם של הנגד הטורי עובר בזנר.'));
    }
    return out;
  }

  // ---------------------------------------------------------------------------------------------
  // Checking a student's answer
  // ---------------------------------------------------------------------------------------------
  function parseNumber(raw) {
    if (typeof raw === 'number') return raw;
    const s = String(raw === undefined || raw === null ? '' : raw).trim().replace(/,/g, '.').replace(/[−–]/g, '-');
    if (s === '' || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return NaN;
    return Number(s);
  }

  /** True when value is the expected number within 2.4 percent, or within a small absolute floor. */
  function isClose(expected, value, tolRel, tolAbs) {
    const rel = tolRel === undefined ? 0.024 : tolRel;
    const abs = tolAbs === undefined ? 0.005 : tolAbs;
    return Math.abs(value - expected) <= Math.max(Math.abs(expected) * rel, abs);
  }

  /**
   * Tolerant comparison with messages for typical mistakes.
   * opts: { tolRel, tolAbs, traps: [{ value, msgHe }], unitHe }
   * Returns { status: 'correct' | 'wrong' | 'invalid', feedbackHe, trap }.
   */
  function validateAnswer(expected, raw, opts) {
    const o = opts || {};
    const v = parseNumber(raw);
    if (!Number.isFinite(v)) {
      return { status: 'invalid', feedbackHe: 'הקלידו מספר בלבד, בלי יחידות. אפשר נקודה עשרונית.', trap: null };
    }
    if (isClose(expected, v, o.tolRel, o.tolAbs)) return { status: 'correct', feedbackHe: 'נכון.', trap: null };
    const traps = o.traps || [];
    for (let i = 0; i < traps.length; i++) {
      if (Number.isFinite(traps[i].value) && isClose(traps[i].value, v, o.tolRel, o.tolAbs)) {
        return { status: 'wrong', feedbackHe: traps[i].msgHe, trap: i };
      }
    }
    if (expected !== 0 && (isClose(expected * 1000, v, o.tolRel, o.tolAbs) || isClose(expected / 1000, v, o.tolRel, 0))) {
      return { status: 'wrong', feedbackHe: 'הסדר גודל שונה פי 1000. בדקו יחידות: ' + L('mA') + ' מול ' + L('A') + ', ' + L('kΩ') + ' מול ' + L('Ω') + '.', trap: 'unit' };
    }
    if (expected !== 0 && isClose(-expected, v, o.tolRel, o.tolAbs)) {
      return { status: 'wrong', feedbackHe: 'הגודל נכון, הסימן הפוך. בדקו את סדר החיסור.', trap: 'sign' };
    }
    return { status: 'wrong', feedbackHe: 'לא מדויק. חזרו לשורת ההצבה ובדקו יחידות לפני שמחפשים טעות חשבון.', trap: null };
  }

  // ---------------------------------------------------------------------------------------------
  // Reserved: the two questions of the U5 quiz. Nothing on the site may reproduce them.
  // ---------------------------------------------------------------------------------------------
  function near(a, b) { return Math.abs(Number(a) - Number(b)) < 1e-9; }

  /**
   * True for a series circuit that repeats the quiz's first question: its source with its resistor,
   * or its diode (threshold 0.6 V with a dynamic resistance of 20 ohm - the characteristic drawn in
   * the quiz) with any source and resistor.
   */
  function isReservedSeries(c) {
    const sameCircuit = near(c.E_V, 4) && near(c.R_ohm, 100);
    const sameDiode = near(c.VD0_V, 0.6) && near(c.rd_ohm, 20);
    return sameCircuit || sameDiode;
  }

  /** True for an LED branch that repeats the quiz's second question. */
  function isReservedLed(c) {
    const v = Math.abs(Number(c.V_V));
    return near(v, 6) && near(c.VLED_V, 2) && (c.R_ohm === undefined || near(c.R_ohm, 250) || near(c.R_ohm, 400));
  }

  const api = {
    // text
    escapeHtml: escapeHtml, L: L, T: T,
    // units and numbers
    R_UNITS: R_UNITS, I_UNITS: I_UNITS, V_UNITS: V_UNITS,
    toOhms: toOhms, toMilliAmps: toMilliAmps, toVolts: toVolts,
    fmtNum: fmtNum, smart: smart, fmtV: fmtV, fmtI: fmtI, fmtR: fmtR, fmtP: fmtP, cV: cV, cI: cI, cR: cR,
    // models and the series circuit
    MODELS: MODELS, MODEL_KEYS: MODEL_KEYS, DEFAULTS: DEFAULTS,
    diodeParams: diodeParams, solveSeries: solveSeries, solveThreeModels: solveThreeModels,
    // load line and characteristic
    loadLine: loadLine, circuitFromLoadLine: circuitFromLoadLine, modelFromTwoPoints: modelFromTwoPoints,
    characteristicI_mA: characteristicI_mA, characteristicPolyline: characteristicPolyline,
    REAL: REAL, realDiodeI_mA: realDiodeI_mA, solveRealDiode: solveRealDiode,
    resistorForCurrent: resistorForCurrent,
    // LED branches
    solveLedBranch: solveLedBranch, ledResistor: ledResistor, ledVmax: ledVmax,
    solveLedPair: solveLedPair, nodeBelowDiode: nodeBelowDiode,
    // zener and the parallel challenge
    solveZener: solveZener, zenerLoadForIz: zenerLoadForIz, solveParallelPair: solveParallelPair,
    // derivations
    deriveSeries: deriveSeries, deriveLoadLine: deriveLoadLine, deriveModelFromPoints: deriveModelFromPoints,
    deriveCircuitFromLoadLine: deriveCircuitFromLoadLine, deriveLedBranch: deriveLedBranch,
    deriveLedResistor: deriveLedResistor, deriveZener: deriveZener,
    // checking
    parseNumber: parseNumber, isClose: isClose, validateAnswer: validateAnswer,
    // reserved quiz questions
    isReservedSeries: isReservedSeries, isReservedLed: isReservedLed
  };

  global.DiodeEngine = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
