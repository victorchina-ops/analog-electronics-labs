/**
 * engine.js - BjtEngine: the NPN transistor in DC (unit U6).
 *
 * One solver (solve) covers every circuit of the unit: RB and RC from one supply, the switch with its own
 * input voltage, an LED or a diode in the collector branch, a diode after the supply, a resistor in the
 * emitter and two base resistors. Around it: the load line, design formulas (RB, RC, RB(max)), exam-style
 * derivations (formula / substitution / result), number formatting, BiDi helpers and the answer checker.
 *
 * No DOM and no modules: attaches window.BjtEngine, and also runs under Node (module.exports).
 * Units are in the field names: _V, _ohm, _mA. Currents are in mA everywhere.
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
    if (a > 0 && a < 0.5 - 1e-9) return smart(mA * 1000) + ' µA';          // base currents: always in µA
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
  // The transistor
  // ---------------------------------------------------------------------------------------------
  const DEFAULTS = { VBE_V: 0.7, VCEsat_V: 0.2, beta: 100 };
  const STATES = {
    off: { key: 'off', num: 1, nameHe: 'קיטעון', switchHe: 'מתג פתוח', insideHe: 'נתק' },
    active: { key: 'active', num: 2, nameHe: 'מצב פעיל', switchHe: 'מגבר', insideHe: 'מקור זרם' },
    sat: { key: 'sat', num: 3, nameHe: 'רוויה', switchHe: 'מתג סגור', insideHe: 'כמעט קצר' }
  };
  const pos = function (v) { v = Number(v); return Number.isFinite(v) && v > 0 ? v : 0; };

  /** Fills the defaults of a circuit. */
  function circuit(c) {
    const o = {
      VCC_V: Number(c.VCC_V), RB_ohm: Number(c.RB_ohm), RC_ohm: Number(c.RC_ohm),
      beta: c.beta === undefined ? DEFAULTS.beta : Number(c.beta),
      VBE_V: c.VBE_V === undefined ? DEFAULTS.VBE_V : Number(c.VBE_V),
      VCEsat_V: c.VCEsat_V === undefined ? DEFAULTS.VCEsat_V : Number(c.VCEsat_V),
      RE_ohm: pos(c.RE_ohm), R2_ohm: pos(c.R2_ohm),
      VD_V: pos(c.VD_V),              // a diode after the supply: both loops
      VLED_V: pos(c.VLED_V)           // an LED in the collector branch: the collector loop only
    };
    o.hasVi = c.Vi_V !== undefined && c.Vi_V !== null;
    o.Vi_V = o.hasVi ? Number(c.Vi_V) : o.VCC_V - o.VD_V;        // what feeds the base resistor
    o.VC_V = o.VCC_V - o.VD_V - o.VLED_V;                        // what the collector loop has for RC, the transistor and RE
    return o;
  }

  /**
   * Solves the circuit: assume active, compute VCE, and let the result decide.
   * Returns IB, IC, IE, VCE, VE, state, the demand (beta * IB), the limit ICmax, and the assumed VCE.
   */
  function solve(cfg) {
    const c = circuit(cfg);
    // the base side as one source and one resistor (two base resistors become their Thevenin equivalent)
    const k = c.R2_ohm ? c.R2_ohm / (c.RB_ohm + c.R2_ohm) : 1;
    const Vb = c.Vi_V * k, Rb = c.RB_ohm * k;
    const drive = Vb - c.VBE_V;
    const ICmax = Math.max(0, (c.VC_V - c.VCEsat_V) / (c.RC_ohm + c.RE_ohm) * 1000);
    const out = Object.assign({}, c, { ICmax_mA: ICmax, IB_mA: 0, IC_mA: 0, IE_mA: 0, VE_V: 0, VCE_V: c.VCC_V - c.VD_V, state: 'off', demand_mA: 0, VCEassumed_V: c.VC_V });
    if (!(drive > 1e-9)) return finish(out);
    const IB = drive / (Rb + (c.beta + 1) * c.RE_ohm) * 1000;
    const IC = c.beta * IB, IE = IC + IB;
    const VCE = c.VC_V - IC / 1000 * c.RC_ohm - IE / 1000 * c.RE_ohm;
    out.demand_mA = IC; out.VCEassumed_V = VCE; out.IBactive_mA = IB;
    if (VCE > c.VCEsat_V + 1e-9) {
      return finish(Object.assign(out, { state: 'active', IB_mA: IB, IC_mA: IC, IE_mA: IE, VE_V: IE / 1000 * c.RE_ohm, VCE_V: VCE }));
    }
    // saturation: VCE is known, and the two loops share RE
    const a = Math.max(0, c.VC_V - c.VCEsat_V), R = c.RC_ohm, e = c.RE_ohm;
    const det = (R + e) * (Rb + e) - e * e;
    const ic = (a * (Rb + e) - drive * e) / det * 1000, ib = (drive * (R + e) - a * e) / det * 1000;
    return finish(Object.assign(out, { state: 'sat', IB_mA: ib, IC_mA: ic, IE_mA: ic + ib, VE_V: (ic + ib) / 1000 * e, VCE_V: c.VCEsat_V }));
  }
  function finish(o) {
    o.stateNum = STATES[o.state].num;
    o.VRC_V = o.IC_mA / 1000 * o.RC_ohm;
    o.VC_node_V = o.VCE_V + o.VE_V;                // the collector against ground: the output Vo
    return o;
  }

  // ---------------------------------------------------------------- the load line: the collector loop as two points
  function loadLine(cfg) {
    const c = circuit(cfg), R = c.RC_ohm + c.RE_ohm;
    return {
      A: { V_V: 0, I_mA: c.VC_V / R * 1000 }, B: { V_V: c.VC_V, I_mA: 0 },
      I_mA_at: function (v) { return (c.VC_V - v) / R * 1000; }
    };
  }

  // ---------------------------------------------------------------- design
  function designRB(c) { const k = circuit(c); return (k.Vi_V - k.VBE_V - (c.VE_V || 0)) / c.IB_mA * 1000; }
  function designRC(c) { const k = circuit(c); return (k.VC_V - c.VCE_V - (c.VE_V || 0)) / c.IC_mA * 1000; }
  /** The switch: the saturation current, the smallest base current and the largest base resistor. */
  function designSwitch(cfg) {
    const c = circuit(Object.assign({ RB_ohm: 1 }, cfg));
    const IC = (c.VC_V - c.VCEsat_V) / c.RC_ohm * 1000, IBmin = IC / c.beta;
    return { IC_mA: IC, IBmin_mA: IBmin, RBmax_ohm: (c.Vi_V - c.VBE_V) / IBmin * 1000 };
  }

  // ---------------------------------------------------------------- the output characteristics
  /** One characteristic: steep up to the knee, flat after it (drawing and reading only). */
  function characteristicI_mA(v, IB_mA, beta, VCEsat_V) {
    const top = beta * IB_mA, k = (VCEsat_V === undefined ? 0.2 : VCEsat_V) * 1.5;
    if (v <= 0) return 0;
    return top * Math.min(1, 1 - Math.pow(1 - Math.min(1, v / (2 * k)), 2));
  }

  // ---------------------------------------------------------------------------------------------
  // Derivations: each returns { titleHe, lines: [formula, substitution, result], noteHe }
  // ---------------------------------------------------------------------------------------------
  function D3(titleHe, f, s, r, noteHe) { return { titleHe: titleHe, lines: [f, '= ' + s, '= ' + r], noteHe: noteHe || '' }; }
  const derive = {
    IB: function (c0, IB) {
      const c = circuit(c0), src = c.hasVi ? 'Vi' : 'VCC';
      const vd = !c.hasVi && c.VD_V ? [' - VD', ' - ' + cV(c.VD_V)] : ['', ''];
      const re = c.RE_ohm ? [' + (β + 1) · RE', ' + (' + c.beta + ' + 1) · ' + cR(c.RE_ohm)] : ['', ''];
      const wrap = c.RE_ohm ? ['(RB' + re[0] + ')', '(' + cR(c.RB_ohm) + re[1] + ')'] : ['RB', cR(c.RB_ohm)];
      return D3('חוג הבסיס', 'IB = (' + src + vd[0] + ' - VBE) / ' + wrap[0],
        '(' + cV(c.hasVi ? c.Vi_V : c.VCC_V) + vd[1] + ' - ' + cV(c.VBE_V) + ') / ' + wrap[1], fmtI(IB));
    },
    IC: function (beta, IB) { return D3('מהבסיס אל הקולט', 'IC = β · IB', beta + ' · ' + cI(IB), fmtI(beta * IB)); },
    demand: function (beta, IB) { return D3('מה הבסיס מבקש', 'β·IB = β · IB', beta + ' · ' + cI(IB), fmtI(beta * IB)); },
    IE: function (IC, IB) { return D3('זרם האמיטר', 'IE = IC + IB', cI(IC) + ' + ' + cI(IB), fmtI(IC + IB)); },
    beta: function (IC, IB) { return D3('מקדם ההגבר', 'β = IC / IB', cI(IC) + ' / ' + cI(IB), smart(IC / IB)); },
    IBfromIC: function (IC, beta) { return D3('מהקולט אל הבסיס', 'IB = IC / β', cI(IC) + ' / ' + beta, fmtI(IC / beta)); },
    IBfromIE: function (IE, beta) { return D3('מהאמיטר אל הבסיס', 'IB = IE / (β + 1)', cI(IE) + ' / (' + beta + ' + 1)', fmtI(IE / (beta + 1))); },
    VE: function (IE, RE) { return D3('המתח על ' + 'RE', 'VE = IE · RE', cI(IE) + ' · ' + cR(RE), fmtV(IE / 1000 * RE)); },
    VCE: function (c0, IC, VE) {
      const c = circuit(c0);
      const d = (c.VD_V ? [' - VD', ' - ' + cV(c.VD_V)] : ['', '']), l = (c.VLED_V ? [' - VLED', ' - ' + cV(c.VLED_V)] : ['', '']);
      const e = c.RE_ohm ? [' - VE', ' - ' + cV(VE)] : ['', ''];
      return D3('חוג הקולט', 'VCE = VCC' + d[0] + l[0] + ' - IC · RC' + e[0], cV(c.VCC_V) + d[1] + l[1] + ' - ' + cI(IC) + ' · ' + cR(c.RC_ohm) + e[1],
        fmtV(c.VC_V - IC / 1000 * c.RC_ohm - (c.RE_ohm ? VE : 0)));
    },
    ICmax: function (c0, name) {
      const c = circuit(Object.assign({ RB_ohm: 1 }, c0));
      const d = (c.VD_V ? [' - VD', ' - ' + cV(c.VD_V)] : ['', '']), l = (c.VLED_V ? [' - VLED', ' - ' + cV(c.VLED_V)] : ['', '']);
      return D3('מה הענף מאפשר', (name || 'ICmax') + ' = (VCC' + d[0] + l[0] + ' - VCE(sat)) / RC', '(' + cV(c.VCC_V) + d[1] + l[1] + ' - ' + cV(c.VCEsat_V) + ') / ' + cR(c.RC_ohm),
        fmtI((c.VC_V - c.VCEsat_V) / c.RC_ohm * 1000));
    },
    RB: function (c0, IB, VE, max) {
      const c = circuit(Object.assign({ RB_ohm: 1, RC_ohm: 1 }, c0)), src = c.hasVi ? 'Vi' : 'VCC';
      const d = !c.hasVi && c.VD_V ? [' - VD', ' - ' + cV(c.VD_V)] : ['', ''], e = VE ? [' - VE', ' - ' + cV(VE)] : ['', ''];
      return D3('חוג הבסיס', (max ? 'RB(max)' : 'RB') + ' = (' + src + d[0] + ' - VBE' + e[0] + ') / ' + (max ? 'IB(min)' : 'IB'),
        '(' + cV(c.hasVi ? c.Vi_V : c.VCC_V) + d[1] + ' - ' + cV(c.VBE_V) + e[1] + ') / ' + cI(IB), fmtR((c.Vi_V - c.VBE_V - (VE || 0)) / IB * 1000));
    },
    RC: function (c0, VCE, IC, VE) {
      const c = circuit(Object.assign({ RB_ohm: 1, RC_ohm: 1 }, c0)), e = VE ? [' - VE', ' - ' + cV(VE)] : ['', ''], d = c.VD_V ? [' - VD', ' - ' + cV(c.VD_V)] : ['', ''];
      return D3('חוג הקולט', 'RC = (VCC' + d[0] + ' - VCE' + e[0] + ') / IC', '(' + cV(c.VCC_V) + d[1] + ' - ' + cV(VCE) + e[1] + ') / ' + cI(IC), fmtR((c.VC_V - VCE - (VE || 0)) / IC * 1000));
    },
    ICfromVCE: function (c0, VCE) {
      const c = circuit(Object.assign({ RB_ohm: 1 }, c0));
      return D3('חוג הקולט', 'IC = (VCC - VCE) / RC', '(' + cV(c.VCC_V) + ' - ' + cV(VCE) + ') / ' + cR(c.RC_ohm), fmtI((c.VC_V - VCE) / c.RC_ohm * 1000));
    },
    A: function (c0) {
      const c = circuit(Object.assign({ RB_ohm: 1 }, c0)), d = c.VD_V ? [' - VD', ' - ' + cV(c.VD_V)] : ['', ''];
      return D3('הקצה A, על ציר הזרם', d[0] ? 'IC(A) = (VCC - VD) / RC' : 'IC(A) = VCC / RC', (d[0] ? '(' + cV(c.VCC_V) + d[1] + ')' : cV(c.VCC_V)) + ' / ' + cR(c.RC_ohm), fmtI(c.VC_V / c.RC_ohm * 1000));
    },
    RCfromA: function (B_V, A_mA) { return D3('הקצוות של הקו', 'RC = VCC / IC(A)', cV(B_V) + ' / ' + cI(A_mA), fmtR(B_V / A_mA * 1000)); },
    IBmin: function (IC, beta) { return D3('זרם הבסיס המזערי', 'IB(min) = IC / β', cI(IC) + ' / ' + beta, fmtI(IC / beta)); },
    I1: function (VCC, VBE, R1) { return D3('הזרם דרך R1', 'I1 = (VCC - VBE) / R1', '(' + cV(VCC) + ' - ' + cV(VBE) + ') / ' + cR(R1), fmtI((VCC - VBE) / R1 * 1000)); },
    I2: function (VBE, R2) { return D3('הזרם דרך R2', 'I2 = VBE / R2', cV(VBE) + ' / ' + cR(R2), fmtI(VBE / R2 * 1000)); },
    node: function (I1, I2) { return D3('חוק הזרמים בצומת הבסיס', 'IB = I1 - I2', cI(I1) + ' - ' + cI(I2), fmtI(I1 - I2)); }
  };

  /** The whole solution of a circuit as the lesson writes it: base, beta, collector, the VCE test. */
  function deriveAll(cfg) {
    const s = solve(cfg), out = [], c = s;
    if (s.state === 'off') return [{ titleHe: 'אין זרם בסיס', lines: [(c.hasVi ? 'Vi' : 'VCC') + ' ≤ VBE', 'IB = 0 , IC = 0', 'VCE = ' + fmtV(s.VCE_V)], noteHe: 'הטרנזיסטור בקיטעון: נתק. אין זרם, ולכן אין מפל מתח על ' + L('RC') + '.' }];
    let IB = s.IBactive_mA;
    if (c.R2_ohm && !c.RE_ohm) {
      const I1 = (c.Vi_V - c.VBE_V) / c.RB_ohm * 1000, I2 = c.VBE_V / c.R2_ohm * 1000;
      out.push(derive.I1(c.VCC_V, c.VBE_V, c.RB_ohm), derive.I2(c.VBE_V, c.R2_ohm), derive.node(I1, I2));
    } else out.push(derive.IB(cfg, IB));
    const IC = c.beta * IB, IE = IC + IB, VE = IE / 1000 * c.RE_ohm;
    const ic = derive.IC(c.beta, IB); ic.noteHe = 'מניחים מצב פעיל. את ההנחה בודקים בסוף.'; out.push(ic);
    if (c.RE_ohm) out.push(derive.IE(IC, IB), derive.VE(IE, c.RE_ohm));
    const v = derive.VCE(cfg, IC, VE);
    if (s.state === 'active') { v.noteHe = 'מבחן ' + L('VCE') + ': התוצאה גדולה מ-' + L(cV(c.VCEsat_V)) + ', ולכן ההנחה נכונה והמצב פעיל.'; out.push(v); }
    else {
      v.noteHe = 'מבחן ' + L('VCE') + ': התוצאה לא אפשרית, ולכן ההנחה נופלת והטרנזיסטור ברוויה. מחשבים מחדש עם ' + L('VCE = ' + cV(c.VCEsat_V)) + '.'; out.push(v);
      if (!c.RE_ohm) { const m = derive.ICmax(cfg, 'IC'); m.titleHe = 'הזרם האמיתי, ברוויה'; out.push(m); }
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
      return { status: 'wrong', feedbackHe: 'הסדר גודל שונה פי 1000. בדקו יחידות: ' + L('µA') + ' מול ' + L('mA') + ', ' + L('kΩ') + ' מול ' + L('Ω') + '.', trap: 'unit' };
    }
    if (expected !== 0 && isClose(-expected, v, o.tolRel, o.tolAbs)) {
      return { status: 'wrong', feedbackHe: 'הגודל נכון, הסימן הפוך. בדקו את סדר החיסור.', trap: 'sign' };
    }
    return { status: 'wrong', feedbackHe: 'לא מדויק. חזרו לשורת ההצבה ובדקו יחידות לפני שמחפשים טעות חשבון.', trap: null };
  }

  // ---------------------------------------------------------------------------------------------
  // Circuits kept out of the site. The repository is public, so they are listed only as hashes of their values.
  // ---------------------------------------------------------------------------------------------
  function hash(text) { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return h >>> 0; }
  const BLOCKED = [2655098519, 1799781276, 2341090571, 4262993892, 930953721];
  function blocked(key) { return BLOCKED.indexOf(hash(key)) >= 0; }
  function isReservedBias(c) { return blocked('b|' + [c.VCC_V, c.RC_ohm, c.beta].map(smart).join('|')); }
  function isReservedSwitch(c) { return blocked('s|' + [c.VCC_V, c.VLED_V].map(smart).join('|')); }
  function isReservedR(ohm) { return blocked('r|' + Math.round(ohm)); }

  const api = {
    escapeHtml: escapeHtml, L: L, T: T,
    R_UNITS: R_UNITS, I_UNITS: I_UNITS, V_UNITS: V_UNITS, toOhms: toOhms, toMilliAmps: toMilliAmps, toVolts: toVolts,
    fmtNum: fmtNum, smart: smart, fmtV: fmtV, fmtI: fmtI, fmtR: fmtR, fmtP: fmtP, cV: cV, cI: cI, cR: cR,
    DEFAULTS: DEFAULTS, STATES: STATES, circuit: circuit, solve: solve, loadLine: loadLine,
    designRB: designRB, designRC: designRC, designSwitch: designSwitch, characteristicI_mA: characteristicI_mA,
    derive: derive, deriveAll: deriveAll,
    parseNumber: parseNumber, isClose: isClose, validateAnswer: validateAnswer,
    isReservedBias: isReservedBias, isReservedSwitch: isReservedSwitch, isReservedR: isReservedR
  };

  global.BjtEngine = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
