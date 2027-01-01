/**
 * exercises.js - BjtExercises: the exercises of meetings 26-29, the random generator, the homework checker and the
 * quick drill. Every expected value, trap, hint and solution comes from BjtEngine; no number of an answer is typed.
 * A figure is { svg: function } and is drawn by BjtVisuals when the exercise is shown.
 */
(function (global) {
  'use strict';

  const E = global.BjtEngine || (typeof require === 'function' ? require('./engine.js') : null);
  const L = E.L, T = E.T, cV = E.cV, cI = E.cI, cR = E.cR;

  // ---------------------------------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------------------------------
  function blk(titleHe, lines, noteHe) { return { titleHe: titleHe || '', lines: lines, noteHe: noteHe || '' }; }
  function sub(line) { return String(line).replace(/^=\s*/, ''); }

  /**
   * Hebrew text with Latin terms and numbers isolated automatically: "10mA" and "-4 V" become L() chips,
   * "VD0", "LED1", "VCE(sat)" become T() terms. Paragraphs are separated by "\n".
   */
  const TOKEN = /((?:(?<=^|[\s(])-)?\d+(?:\.\d+)?\s?(?:kΩ|Ω|mA|µA|A|mW|W|V)?(?![A-Za-z0-9])|[A-Za-z][A-Za-z0-9]*(?:\((?:sat|max|open|A|B)\))?)/g;
  function H(text) {
    return String(text).split('\n').map(function (para) {
      let out = '', last = 0, m;
      TOKEN.lastIndex = 0;
      while ((m = TOKEN.exec(para))) {
        out += E.escapeHtml(para.slice(last, m.index));
        const tok = m[0];
        out += /\d/.test(tok) && !/^[A-Za-z]/.test(tok) ? L(tok) : T(tok);
        last = m.index + tok.length;
      }
      return out + E.escapeHtml(para.slice(last));
    }).join('\n');
  }

  function stripTags(html) { return String(html).replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&'); }

  /** The numbers written in a text (a "0" inside VD0 or LED1 is not a number). */
  function numbersIn(text) {
    const out = [];
    const re = /(?<![\w.])\d+(?:\.\d+)?(?![\d.]*\d)/g;
    let m;
    const s = stripTags(text);
    while ((m = re.exec(s))) out.push(Number(m[0]));
    return out;
  }

  /** True when a text shows the value (as it would be rounded on the screen). */
  function textShowsValue(text, value) {
    if (!Number.isFinite(value)) return false;
    const target = Math.abs(value);
    return numbersIn(text).some(function (n) {
      return Math.abs(n - target) <= Math.max(1e-9, 0.002 * target) || Number(E.smart(target)) === n;
    });
  }

  function close(a, b, tolRel) { return E.isClose(a, b, tolRel, undefined); }

  // ---------------------------------------------------------------------------------------------
  // Part builders
  // ---------------------------------------------------------------------------------------------
  /**
   * A numeric part. o: { unit, expected, solution:[blocks], hints:[html], traps:[{value,msgHe}],
   *                      whyHe, tolRel, accept:[values also correct] }
   * Traps equal to the answer are dropped (they could never fire), so are hints that show the answer.
   */
  function num(id, label, askHe, o) {
    const tolRel = o.tolRel;
    const accept = (o.accept || []).filter(Number.isFinite);
    const seen = [];
    const traps = (o.traps || []).filter(function (t) {
      if (!Number.isFinite(t.value)) return false;
      if (close(o.expected, t.value, tolRel)) return false;
      if (accept.some(function (a) { return close(a, t.value, tolRel); })) return false;
      if (seen.some(function (v) { return close(v, t.value, tolRel); })) return false;
      seen.push(t.value);
      return true;
    });
    const hints = (o.hints || []).filter(function (h) { return !textShowsValue(h, o.expected); });
    return {
      id: id, label: label, kind: 'num', askHe: askHe, unit: o.unit, expected: o.expected,
      accept: accept, tolRel: tolRel, solution: o.solution || [], hints: hints, traps: traps,
      whyHe: o.whyHe || ''
    };
  }

  /** A multiple-choice part. options: [{ textHe, correct, fbHe }] */
  function mc(id, label, askHe, options, o) {
    return { id: id, label: label, kind: 'mc', askHe: askHe, options: options,
      solution: (o && o.solution) || [], hints: (o && o.hints) || [], whyHe: (o && o.whyHe) || '' };
  }

  /** An explanatory part answered with a model answer the student reveals and compares. */
  function reveal(id, label, askHe, answerHe, o) {
    return { id: id, label: label, kind: 'reveal', askHe: askHe, answerHe: answerHe,
      figure: (o && o.figure) || null, solution: (o && o.solution) || [], hints: [] };
  }

  function relabel(part, id, label, askHe) {
    part.id = id; part.label = label; if (askHe) part.askHe = askHe;
    return part;
  }


  // ---------------------------------------------------------------------------------------------
  // Part factories. A circuit `c` is an engine config; every number, trap, hint and solution comes from it.
  // ---------------------------------------------------------------------------------------------
  const D = E.derive, uA = function (mA) { return Math.round(mA * 1e6) / 1e3; }, kO = function (o) { return Math.round(o * 1e3) / 1e6; };
  const tr = function (value, msgHe) { return { value: value, msgHe: msgHe }; };
  const VSAT = L('VCE(sat) = 0.2V');
  /** A numeric part from one derivation or several: the hint is the formula of the last one, in words when given. */
  function part(id, askHe, unit, expected, d, o) {
    o = o || {};
    const ds = Array.isArray(d) ? d : [d], last = ds[ds.length - 1];
    return num(id, '', askHe, { unit: unit, expected: expected, solution: ds, tolRel: o.tolRel, accept: o.accept, traps: o.traps,
      hints: [(o.say ? o.say + ' ' : '') + L(last.lines[0])].concat(ds.length > 1 ? ['קודם: ' + L(ds[0].lines[0])] : [L(last.lines[0].split(' = ')[0] + ' ' + last.lines[1])]), whyHe: o.whyHe || '' });
  }
  const P = {
    IB: function (c, o) { const s = E.solve(c), ib = s.IBactive_mA, src = s.hasVi ? 'Vi' : 'VCC';
      return part('ib', 'חשבו את זרם הבסיס ' + L('IB') + '.', 'µA', uA(ib), D.IB(c, ib), Object.assign({ say: 'חוג הבסיס:', traps: [
        tr(uA((s.Vi_V) / (s.RB_ohm + (s.beta + 1) * s.RE_ohm) * 1000), 'שכחתם להחסיר את ' + L('VBE = 0.7V') + '.'),
        tr(ib, 'זה ב-' + L('mA') + '. התשובה ב-' + L('µA') + '.'),
        s.RE_ohm ? tr(uA((s.Vi_V - s.VBE_V) / s.RB_ohm * 1000), 'שכחתם את המתח על ' + L('RE') + '. חוג הבסיס עובר גם דרכו, ושם הזרם הוא ' + L('IE') + '.') : tr(NaN),
        s.VD_V ? tr(uA((s.VCC_V - s.VBE_V) / s.RB_ohm * 1000), 'שכחתם את הדיודה. היא נמצאת לפני הפיצול, ולכן היא גם בחוג הבסיס.') : tr(NaN),
        tr(uA((s.Vi_V - s.VBE_V) / s.RC_ohm * 1000), 'השתמשתם בנגד של הקולט. בחוג הבסיס נמצא ' + L('RB') + '.')],
        whyHe: 'על ' + L('RB') + ' נופל מה שנשאר מ-' + L(src) + '.' }, o)); },
    IC: function (c) { const s = E.solve(c), ib = s.IBactive_mA; return part('ic', 'מניחים מצב פעיל. חשבו את זרם הקולט ' + L('IC') + '.', 'mA', s.demand_mA, D.IC(s.beta, ib), { say: 'מהבסיס אל הקולט:', traps: [tr(ib / s.beta, 'מהבסיס אל הקולט כופלים ב-' + L('β') + ', לא מחלקים.')] }); },
    demand: function (c) { const s = E.solve(c), ib = s.IBactive_mA; return part('dem', 'כמה זרם קולט הבסיס מבקש? חשבו את ' + L('β · IB') + '.', 'mA', s.demand_mA, [D.IB(c, ib), D.demand(s.beta, ib)], { traps: [tr(s.ICmax_mA, 'זה מה שהענף מאפשר. השאלה היא כמה הבסיס מבקש.'), tr(uA(ib), 'זה ' + L('IB') + '. עכשיו כופלים ב-' + L('β') + '.')] }); },
    VCE: function (c, o) { const s = E.solve(c), ib = s.IBactive_mA, ic = s.demand_mA, ve = (ic + ib) / 1000 * s.RE_ohm;
      return part('vce', 'חשבו את המתח ' + L('VCE') + (s.state === 'sat' ? ' לפי ההנחה של מצב פעיל' : '') + '.', 'V', s.VCEassumed_V, (s.RE_ohm ? [D.IE(ic, ib), D.VE(ic + ib, s.RE_ohm)] : []).concat([D.VCE(c, ic, ve)]), Object.assign({ say: 'חוג הקולט:', traps: [
        tr(ic / 1000 * s.RC_ohm, 'זה המתח על הנגד של הקולט. ' + L('VCE') + ' הוא מה שנשאר.'), tr(s.VCEassumed_V - s.VBE_V, L('VBE') + ' שייך לחוג הבסיס. בחוג הקולט הוא לא מופיע.'),
        s.VD_V ? tr(s.VCEassumed_V + s.VD_V, 'שכחתם את הדיודה שאחרי הספק.') : tr(NaN), s.VLED_V ? tr(s.VCEassumed_V + s.VLED_V, 'שכחתם את המתח על הנורית.') : tr(NaN), s.RE_ohm ? tr(s.VCEassumed_V + ve, 'שכחתם את המתח על ' + L('RE') + '.') : tr(NaN)] }, o)); },
    ICmax: function (c, name, ask) { const s = E.solve(Object.assign({ RB_ohm: 1e5 }, c)); const d = D.ICmax(c, name);
      return part('max', ask || 'כמה זרם ענף הקולט מאפשר? חשבו את ' + L('ICmax') + '. נתון ' + VSAT + '.', 'mA', s.ICmax_mA, d, { tolRel: 0.012, say: 'ברוויה נשאר על הטרנזיסטור ' + L('0.2V') + ':', traps: [tr(s.VC_V / s.RC_ohm * 1000, 'שכחתם את ' + VSAT + '.'), s.VLED_V ? tr((s.VCC_V - 0.2) / s.RC_ohm * 1000, 'שכחתם את המתח על הנורית.') : tr(NaN)] }); },
    state: function (c, o) { const s = E.solve(c), m = s.state, v = L('VCE = ' + cV(s.VCEassumed_V));
      const why = { active: 'מבחן ' + L('VCE') + ': ' + v + ' נמצא בין ' + L('0.2V') + ' ל-' + L(cV(s.VCC_V)) + ', וההנחה נכונה.', sat: 'ההנחה של מצב פעיל נותנת ' + v + ', ערך לא אפשרי. הטרנזיסטור ברוויה.', off: 'אין זרם בסיס, ולכן הטרנזיסטור בקיטעון.' }[m];
      return mc('st', '', (o && o.ask) || 'באיזה מצב הטרנזיסטור?', ['off', 'active', 'sat'].map(function (k) { return { textHe: E.STATES[k].nameHe, correct: k === m, fbHe: k === m ? why : k === 'off' ? 'יש זרם בסיס, ולכן זה לא קיטעון.' : k === 'sat' ? 'ברוויה ' + L('VCE = 0.2V') + '. כאן ' + v + '.' : m === 'off' ? 'המתח לבסיס קטן מ-' + L('0.7V') + ', ואין זרם בסיס.' : 'בדקו במבחן ' + L('VCE') + ': ' + v + ' לא אפשרי במצב פעיל.' }; }), { whyHe: why }); },
    ICreal: function (c) { const s = E.solve(c); return part('real', 'חשבו את זרם הקולט האמיתי. נתון ' + VSAT + '.', 'mA', s.IC_mA, D.ICmax(c, 'IC'), { tolRel: 0.012, say: 'ברוויה הענף קובע את הזרם:', traps: [tr(s.demand_mA, 'זה מה שהבסיס מבקש. הענף לא יכול לתת אותו.'), tr(s.VC_V / s.RC_ohm * 1000, 'שכחתם את ' + VSAT + '.')] }); },
    RC: function (c, VCE, IC, VE, o) { const rc = E.designRC(Object.assign({}, c, { VCE_V: VCE, IC_mA: IC, VE_V: VE })); return part('rc', 'חשבו את ' + L('RC') + '.', 'kΩ', kO(rc), D.RC(c, VCE, IC, VE), Object.assign({ say: 'חוג הקולט, הפעם מחלצים את הנגד:', traps: [tr(c.VCC_V / IC, 'על ' + L('RC') + ' לא נופל כל מתח הספק. קודם מחסירים את מה שנופל על הטרנזיסטור.'), tr(rc, 'זה באוהם. התשובה ב-' + L('kΩ') + '.'), VE ? tr((c.VCC_V - VCE) / IC, 'שכחתם את המתח על ' + L('RE') + '.') : tr(NaN)] }, o)); },
    IBfromIC: function (IC, beta) { return part('ibc', 'חשבו את זרם הבסיס.', 'µA', uA(IC / beta), D.IBfromIC(IC, beta), { say: 'מהקולט אל הבסיס מחלקים:', traps: [tr(IC / beta, 'זה ב-' + L('mA') + '. התשובה ב-' + L('µA') + '.')] }); },
    RB: function (c, IB, VE) { const rb = E.designRB(Object.assign({}, c, { IB_mA: IB, VE_V: VE })), k = E.circuit(Object.assign({ RB_ohm: 1, RC_ohm: 1 }, c)); return part('rb', 'חשבו את ' + L('RB') + '.', 'kΩ', kO(rb), D.RB(c, IB, VE), { tolRel: 0.012, say: 'חוג הבסיס, הפעם מחלצים את הנגד:', traps: [tr((k.Vi_V - (VE || 0)) / IB, 'שכחתם להחסיר את ' + L('VBE = 0.7V') + '.'), VE ? tr((k.Vi_V - 0.7) / IB, 'שכחתם את המתח על ' + L('RE') + '.') : tr(NaN), tr(rb, 'זה באוהם. התשובה ב-' + L('kΩ') + '.')] }); },
    IBmin: function (IC, beta) { return part('ibm', 'חשבו את זרם הבסיס המזערי לרוויה, ' + L('IB(min)') + '.', 'µA', uA(IC / beta), D.IBmin(IC, beta), { say: 'הבסיס צריך לתת לפחות:', traps: [tr(IC / beta, 'זה ב-' + L('mA') + '. התשובה ב-' + L('µA') + '.')] }); },
    RBmax: function (c) { const w = E.designSwitch(c); return part('rbm', 'חשבו את נגד הבסיס המרבי, ' + L('RB(max)') + '.', 'kΩ', kO(w.RBmax_ohm), D.RB(c, w.IBmin_mA, 0, true), { tolRel: 0.012, say: 'לזרם המזערי מתאים הנגד המרבי:', traps: [tr(c.Vi_V / w.IBmin_mA, 'שכחתם להחסיר את ' + L('VBE = 0.7V') + '.'), tr(w.RBmax_ohm, 'זה באוהם. התשובה ב-' + L('kΩ') + '.'), tr((c.VCC_V - 0.7) / w.IBmin_mA, 'המקור של חוג הבסיס הוא ' + L('Vi') + ', לא ' + L('VCC') + '.')] }); },
    A: function (c) { const a = E.loadLine(Object.assign({ RB_ohm: 1 }, c)).A.I_mA; return part('a', 'חשבו את הקצה של קו העבודה על ציר הזרם, ' + L('IC(A)') + '.', 'mA', a, D.A(c), { tolRel: 0.012, say: 'מדמיינים קצר בין הקולט לאמיטר:' }); },
    B: function (c) { const k = E.circuit(Object.assign({ RB_ohm: 1 }, c)); return part('b', 'מהו הקצה של קו העבודה על ציר המתח, ' + L('VCE(B)') + '?', 'V', k.VC_V, { titleHe: 'הקצה B, על ציר המתח', lines: k.VD_V ? ['VCE(B) = VCC - VD', '= ' + cV(k.VCC_V) + ' - ' + cV(k.VD_V), '= ' + E.fmtV(k.VC_V)] : ['VCE(B) = VCC', '= ' + E.fmtV(k.VC_V)] }, { tolRel: 0.01, say: 'מדמיינים נתק: אין זרם ואין מפל על ' + L('RC') + '.' }); },
    beta: function (IC, IB) { return part('beta', 'חשבו את ' + L('β') + '.', '-', IC / IB, D.beta(IC, IB), { say: 'שני זרמים של אותה נקודה, באותה יחידה:', traps: [tr(IC / IB / 1000, 'היחידות שונות. קודם מעבירים ' + L('mA') + ' ל-' + L('µA') + '.')] }); },
    IE: function (IC, IB) { return part('ie', 'חשבו את זרם האמיטר ' + L('IE') + '. כתבו שתי ספרות אחרי הנקודה.', 'mA', IC + IB, D.IE(IC, IB), { tolRel: 0.003, say: 'מה שנכנס יוצא, באותה יחידה:', traps: [] }); }
  };
  /** Renames the parts of an exercise: ids p1, p2... keep their meaning, labels are the section letters. */
  const LET = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח'];
  function lab(parts, labels) { const ids = {}; return parts.map(function (p, i) { const n = ids[p.id] = (ids[p.id] || 0) + 1; if (n > 1) p.id += n; p.label = (labels ? labels[i] : LET[i]); return p; }); }

  // ---------------------------------------------------------------------------------------------
  // Figures: a function that returns an SVG string, called when the exercise is shown
  // ---------------------------------------------------------------------------------------------
  const V = function () { return global.BjtVisuals; };
  const fc = function (c, o) { return { svg: function () { return V().fromCfg(c, Object.assign({ loop: 'both' }, o)); } }; };
  const fs = function (o) { return { svg: function () { return V().symbol(o); } }; };
  const fg = function (o) { return { svg: function () { return V().graph(o); } }; };
  /** A characteristics figure as in an exam: the family of curves, the load line and Q, nothing computed. */
  const fam = function (beta, step, n, VCC, A, Q, x) { const cs = []; for (let i = 1; i <= n; i++) cs.push(step * i); return fg(Object.assign({ vMax: VCC * 1.2, iMax: beta * step * n * 1.08, beta: beta, curves: cs, line: A ? { V: VCC, I: A } : null, Q: Q ? { V: Q[0], I: Q[1] } : null }, x)); };
  const giv = function (c, keys) {
    const s = E.circuit(Object.assign({ RB_ohm: 1, RC_ohm: 1 }, c)), m = { VCC: cV(s.VCC_V), RB: cR(s.RB_ohm), RC: cR(s.RC_ohm), R: cR(s.RC_ohm), RE: cR(s.RE_ohm), R1: cR(s.RB_ohm), R2: cR(s.R2_ohm), VD: cV(s.VD_V), VLED: cV(s.VLED_V), Vi: cV(s.Vi_V), 'β': String(s.beta), VBE: cV(s.VBE_V), 'VCE(sat)': cV(s.VCEsat_V) };
    return keys.map(function (k) { return { sym: k, val: m[k] }; });
  };
  const kBias = ['VCC', 'RB', 'RC', 'β', 'VBE'], kSw = ['VCC', 'VLED', 'R', 'Vi', 'β', 'VBE', 'VCE(sat)'];

  const TOPICS = {
    currents: 'שלושת הזרמים', state: 'קיטעון, פעיל או רוויה', qpoint: 'נקודת עבודה', design: 'מוצאים את הנגדים', line: 'קו העבודה והאופיינים',
    sw: 'הטרנזיסטור כמתג', diode: 'דיודה אחרי הספק', re: 'נגד באמיטר', two: 'שני נגדים בבסיס', bagrut: 'שאלות בגרות'
  };

  // ---------------------------------------------------------------------------------------------
  // The exercises of meetings 26-29 (the lesson's own numbers)
  // ---------------------------------------------------------------------------------------------
  const X = [];
  function add(id, lesson, sourceHe, titleHe, level, topic, textHe, o) { X.push(Object.assign({ id: id, lesson: lesson, sourceHe: sourceHe, titleHe: titleHe, level: level, topic: topic, textHe: textHe, figures: [], given: [] }, o)); }
  const qp = function (c, o) { return Object.assign({ figures: [fc(c)], given: giv(c, kBias), lab: { mode: 'bias', cfg: c } }, o); };
  const nq = function (t) { return 'מצאו את נקודת העבודה' + (t || '') + ', ובדקו אותה במבחן ' + L('VCE') + '.'; };
  const BG = function (y, q) { return 'בגרות ' + y + ', שאלה ' + q; };

  // ---- meeting 26
  let c = { VCC_V: 10, RB_ohm: 465e3, RC_ohm: 2500, beta: 100 };
  add('m26-d1', 26, 'מפגש 26, דוגמה 1', 'נקודת העבודה, צעד אחר צעד', 'א', 'qpoint', nq(), qp(c, { parts: lab([P.IB(c), P.IC(c), P.VCE(c), P.state(c)]) }));
  add('m26-1', 26, 'מפגש 26, תרגיל 1', 'מהבסיס אל הקולט', 'א', 'currents', 'הטרנזיסטור במצב פעיל.', { given: [{ sym: 'β', val: '150' }, { sym: 'IB', val: '30µA' }], figures: [fs({ IB: 'IB = 30µA', IC: 'IC', IE: 'IE' })],
    parts: lab([part('ic', 'חשבו את זרם הקולט.', 'mA', 4.5, D.IC(150, 0.03), { traps: [tr(4500, 'זה ב-' + L('µA') + '.')] }), P.IE(4.5, 0.03)]) });
  add('m26-2', 26, 'מפגש 26, תרגיל 2', 'מהקולט אל הבסיס', 'א', 'currents', 'הטרנזיסטור במצב פעיל.', { given: [{ sym: 'β', val: '50' }, { sym: 'IC', val: '2mA' }], figures: [fs({ IB: 'IB', IC: 'IC = 2mA', IE: 'IE' })], parts: lab([P.IBfromIC(2, 50), P.IE(2, 0.04)]) });
  add('m26-3', 26, 'מפגש 26, תרגיל 3', 'מוצאים את ההגבר', 'א', 'currents', 'מדדו שני זרמים בטרנזיסטור שנמצא במצב פעיל.', { given: [{ sym: 'IC', val: '3mA' }, { sym: 'IB', val: '15µA' }], figures: [fs({ IB: 'IB = 15µA', IC: 'IC = 3mA', IE: 'IE' })], parts: lab([P.beta(3, 0.015)]) });
  add('m26-4', 26, 'מפגש 26, תרגיל 4', 'ידוע זרם האמיטר', 'ב', 'currents', 'הטרנזיסטור במצב פעיל. מד הזרם מחובר באמיטר.', { given: [{ sym: 'β', val: '100' }, { sym: 'IE', val: '4.04mA' }], figures: [fs({ IB: 'IB', IC: 'IC', IE: 'IE = 4.04mA' })],
    parts: lab([part('ib', 'חשבו את זרם הבסיס.', 'µA', 40, D.IBfromIE(4.04, 100), { tolRel: 0.005, say: 'זרם האמיטר גדול פי ' + L('β + 1') + ':', traps: [tr(40.4, 'חילקתם ב-' + L('β') + '. זרם האמיטר כולל גם את זרם הבסיס, ולכן מחלקים ב-' + L('β + 1') + '.')] }), part('ic', 'חשבו את זרם הקולט.', 'mA', 4, D.IC(100, 0.04), { tolRel: 0.005, traps: [tr(4.04, 'זה זרם האמיטר. זרם הקולט קטן ממנו בזרם הבסיס.')] })]) });
  add('m26-5', 26, 'מפגש 26, תרגיל 5', 'באיזה מצב הטרנזיסטור', 'א', 'state', 'מדדו שני מתחים בארבעה טרנזיסטורים, במעגלים עם ספק של ' + L('12V') + '.', { figures: [fs({ VBE: 'VBE', VCE: 'VCE' })],
    parts: lab([[0.7, 5, 'active'], [0.7, 0.2, 'sat'], [0.3, 12, 'off'], [0.7, 9, 'active']].map(function (r, i) {
      const fb = { active: 'יש ' + L('0.7V') + ' בבסיס, ו-' + L('VCE') + ' נמצא באמצע, בין ' + L('0.2V') + ' ל-' + L('12V') + '.', sat: 'נשאר על הטרנזיסטור רק ' + L('0.2V') + ': הוא מוליך עד הסוף.', off: 'המתח ' + L('0.3V') + ' לא מספיק לדיודה שבבסיס, ולכן אין זרם.' }[r[2]];
      return mc('t' + (i + 1), '', 'טרנזיסטור ' + L(String(i + 1)) + ': ' + L('VBE = ' + cV(r[0])) + ', ' + L('VCE = ' + cV(r[1])) + '.', ['off', 'active', 'sat'].map(function (k) { return { textHe: E.STATES[k].nameHe, correct: k === r[2], fbHe: fb }; }), { whyHe: fb }); })) });
  c = { VCC_V: 12, RB_ohm: 226e3, RC_ohm: 2000, beta: 50 };
  add('m26-6', 26, 'מפגש 26, תרגיל 6', 'מוצאים את נקודת העבודה', 'א', 'qpoint', nq(), qp(c, { parts: lab([P.IB(c), P.IC(c), P.VCE(c), P.state(c)]) }));
  c = { VCC_V: 9, RC_ohm: 2000, RB_ohm: 415e3, beta: 100 };
  add('m26-7', 26, 'מפגש 26, תרגיל 7', 'מוצאים את שני הנגדים', 'ב', 'design', 'רוצים שנקודת העבודה תהיה ' + L('5V') + ' ו-' + L('2mA') + '.', { figures: [fc(c, { plain: ['RB', 'RC'] })], given: giv(c, ['VCC', 'β', 'VBE']).concat([{ sym: 'VCE', val: '5V' }, { sym: 'IC', val: '2mA' }]), parts: lab([P.RC(c, 5, 2), P.IBfromIC(2, 100), P.RB(c, 0.02)]), lab: { mode: 'bias', cfg: c } });
  c = { VCC_V: 12, RC_ohm: 3000, RB_ohm: 565e3, beta: 100 };
  add('m26-8', 26, BG(2016, 1) + ', א-ב', 'מגבר: הזרמים ונגד הבסיס', 'ב', 'bagrut', 'בציור המקורי יש גם קבלים ונגד עומס. בזרם ישר קבל הוא נתק, ולכן נשאר המעגל שכאן.', { figures: [fc(c, { plain: ['RB'] })], given: giv(c, ['VCC', 'RC', 'β', 'VBE']).concat([{ sym: 'VCE', val: '6V' }]),
    parts: lab([part('ic', 'חשבו את זרם הקולט.', 'mA', 2, D.ICfromVCE(c, 6), { say: 'חוג הקולט:', traps: [tr(4, 'על ' + L('RC') + ' לא נופל כל מתח הספק. מחסירים את ' + L('VCE') + '.')] }), P.IBfromIC(2, 100), P.RB(c, 0.02)], ['א', 'א', 'ב']), lab: { mode: 'bias', cfg: c } });
  const ib19 = 2 / 51, c19 = { VCC_V: 12, RC_ohm: 6 / (50 * ib19) * 1000, RB_ohm: 11.3 / ib19 * 1000, beta: 50 };
  add('m26-9', 26, BG(2019, 3) + ', א-ב', 'מד הזרם מחובר באמיטר', 'ג', 'bagrut', 'מד הזרם מחובר בין האמיטר לאדמה, והוא מראה ' + L('2mA') + '. מד הזרם אידיאלי.', { figures: [fc(c19, { plain: ['RB', 'RC'] })], given: giv(c19, ['VCC', 'β', 'VBE']).concat([{ sym: 'IE', val: '2mA' }, { sym: 'VCE', val: '6V' }]),
    parts: lab([part('ic', 'חשבו את זרם הקולט. כתבו שתי ספרות אחרי הנקודה.', 'mA', 50 * ib19, [D.IBfromIE(2, 50), D.IC(50, ib19)], { tolRel: 0.008, traps: [tr(2, 'זה זרם האמיטר. מד הזרם מחובר באמיטר, ולכן הוא מודד את ' + L('IE') + '.')] }), P.RC(c19, 6, 50 * ib19, 0, { accept: [3] }),
      part('rb', 'חשבו את ' + L('RB') + '.', 'kΩ', kO(c19.RB_ohm), D.RB(c19, ib19), { accept: [282.5], traps: [tr(12 / ib19, 'שכחתם להחסיר את ' + L('VBE = 0.7V') + '.')] })], ['א', 'ב', 'ב']) });
  c = { VCC_V: 12, RB_ohm: 113e3, RC_ohm: 2000, beta: 100 };
  add('m26-10', 26, 'מפגש 26, תרגיל 10', 'פעיל או רוויה', 'ג', 'state', 'באיזה מצב הטרנזיסטור? משווים בין מה שהבסיס מבקש לבין מה שהענף מאפשר.', qp(c, { parts: lab([P.IB(c), P.demand(c), P.ICmax(c), P.state(c, { ask: 'משווים בין שני הזרמים. באיזה מצב הטרנזיסטור?' })]) }));

  // ---- meeting 27
  add('m27-1', 27, 'מפגש 27, תרגיל 1', 'קוראים זרם מהגרף', 'א', 'line', 'זרם הבסיס ' + L('30µA') + ', והמתח ' + L('VCE = 5V') + '.', { figures: [fam(150, 0.01, 4, 10, 0, null, { vMax: 10 })],
    parts: lab([num('r', '', 'קראו מהגרף את זרם הקולט.', { unit: 'mA', expected: 4.5, solution: [{ titleHe: 'קריאה מהגרף', lines: ['IC = 4.5 mA'] }], hints: ['עולים מ-' + L('VCE = 5V') + ' עד האופיין של ' + L('30µA') + ', והולכים שמאלה עד הציר.'], traps: [tr(3, 'זה האופיין של ' + L('20µA') + '.'), tr(6, 'זה האופיין של ' + L('40µA') + '.')] }), P.beta(4.5, 0.03)]) });
  c = { VCC_V: 15, RB_ohm: 357500, RC_ohm: 2500, beta: 100 };
  add('m27-4', 27, 'מפגש 27, תרגיל 4', 'מציירים קו ומוצאים נקודה', 'א', 'line', 'ציירו במחברת את קו העבודה, וסמנו עליו את ' + T('Q') + '.', qp(c, { parts: lab([P.A(c), P.B(c), P.IB(c), P.IC(c), P.VCE(c)], ['א', 'א', 'ב', 'ג', 'ג']) }));
  const readB = function (v, trapQ) { return num('vcc', '', 'מצאו מהגרף את ' + L('VCC') + '.', { unit: 'V', expected: v, solution: [{ titleHe: 'הקצה על ציר המתח', lines: ['VCC = VCE(B)', '= ' + E.fmtV(v)] }], hints: ['בקצה ' + T('B') + ' אין זרם, ולכן ' + L('VCE = VCC') + '.'], traps: trapQ ? [tr(trapQ, 'זה המתח של ' + T('Q') + '. מתח הספק הוא הקצה של הקו.')] : [] }); };
  const rcA = function (v, a, q) { return part('rc', 'חשבו את ' + L('RC') + '.', 'kΩ', v / a, D.RCfromA(v, a), { say: 'בקצה ' + T('A') + ' כל מתח הספק על ' + L('RC') + ':', traps: q ? [tr(v / q, 'חילקתם בזרם של ' + T('Q') + '. מחלקים בזרם של הקצה ' + T('A') + '.')] : [] }); };
  add('m27-5', 27, 'מפגש 27, תרגיל 5', 'קוראים הכול מהגרף', 'ב', 'line', 'על הגרף קו העבודה והנקודה ' + T('Q') + '. נתון ' + L('VBE = 0.7V') + '.', { figures: [fam(200, 0.01, 5, 16, 8, [8, 4])], parts: lab([readB(16, 8), rcA(16, 8, 4), P.beta(4, 0.02), P.RB({ VCC_V: 16 }, 0.02)], ['א', 'א', 'ב', 'ג']) });
  const c18 = { VCC_V: 12, RC_ohm: 3000, RB_ohm: 11.3 / 0.02 * 1000, beta: 200 };
  add('m27-6', 27, BG(2018, 4) + ', א, ב, ד', 'מהגרף אל המעגל', 'ב', 'bagrut', 'נתונים אופייני המוצא, קו העבודה ונקודת העבודה ' + T('Q') + '. הציור כאן משוחזר לפי הבחינה.', { figures: [fam(200, 0.005, 4, 12, 4, [3, 3])],
    parts: lab([readB(12, 3), rcA(12, 4, 3), P.beta(3, 0.015), P.ICmax(c18), mc('st', '', 'באיזה מצב היה הטרנזיסטור אילו ' + T('Q') + ' הייתה על האופיין של ' + L('20µA') + '?', [{ textHe: 'מצב פעיל', correct: false, fbHe: 'הבסיס מבקש ' + L('200 · 20µA = 4mA') + ', והענף מאפשר רק ' + L('3.93mA') + '.' }, { textHe: 'רוויה', correct: true, fbHe: 'הבסיס מבקש ' + L('4mA') + ', יותר מ-' + L('3.93mA') + '. בגרף הקו חותך את האופיין הזה בעלייה התלולה.' }, { textHe: 'קיטעון', correct: false, fbHe: 'יש זרם בסיס, ולכן זה לא קיטעון.' }])], ['א', 'א', 'ב', 'ד', 'ד']) });
  add('m27-7', 27, BG(2021, 3) + ', א-ג', 'מהגרף אל המעגל, שוב', 'ב', 'bagrut', 'השאלה הזאת נמצאת גם בפעילות המודרכת, שם עם הציור המקורי. כאן בלי עזרה. נתון ' + L('VBE = 0.7V') + '.', { figures: [fam(50, 0.02, 5, 10, 5, [6, 2])], parts: lab([P.beta(2, 0.04), readB(10, 6), rcA(10, 5, 2), P.RB({ VCC_V: 10 }, 0.04)], ['א', 'ב', 'ב', 'ג']) });
  c = { VCC_V: 12, RC_ohm: 3000, beta: 100 };
  add('m27-8', 27, 'בגרות 2021 נבצרים, שאלה 3, א-ב', 'בוחרים את נקודת העבודה', 'ג', 'bagrut', 'נתון קו העבודה. נקודת עבודה לא מסומנת: בסעיף ב בוחרים אותה לפי ' + L('VCE = 9V') + '.', { given: [{ sym: 'β', val: '100' }, { sym: 'VBE', val: '0.7V' }], figures: [fam(100, 0.01, 4, 12, 4, null)],
    parts: lab([rcA(12, 4), part('ic', 'חשבו את זרם הקולט כאשר ' + L('VCE = 9V') + '.', 'mA', 1, D.ICfromVCE(c, 9), { say: 'חוג הקולט:', traps: [tr(3, 'חילקתם את ' + L('VCE') + ' בנגד. על ' + L('RC') + ' נופל מה שנשאר מהספק.')] }), P.IBfromIC(1, 100), P.RB({ VCC_V: 12 }, 0.01)], ['א', 'ב', 'ב', 'ב']) });
  c = { VCC_V: 10, RB_ohm: 465e3, RC_ohm: 4000, beta: 100 };
  add('m27-10', 27, 'מפגש 27, תרגיל 10', 'משנים את נגד הקולט', 'ג', 'line', 'במעגל של דוגמה 1 מחליפים את ' + L('RC') + ' ב-' + L('4kΩ') + '. ' + L('RB') + ' לא משתנה.', qp(c, { parts: lab([P.A(c), P.IC(c), P.VCE(c), P.ICmax(c), mc('st', '', 'עכשיו מגדילים את זרם הבסיס ל-' + L('30µA') + '. מה המצב?', [{ textHe: 'מצב פעיל', correct: false, fbHe: 'הבסיס מבקש ' + L('3mA') + ', יותר ממה שהענף מאפשר.' }, { textHe: 'רוויה', correct: true, fbHe: 'הבסיס מבקש ' + L('3mA') + ', והענף מאפשר ' + L('2.45mA') + '.' }])]) }));

  // ---- meeting 28
  const sw = function (c, o) { return Object.assign({ figures: [fc(c, { vo: true })], given: giv(c, kSw.filter(function (k) { return k !== 'VLED' || c.VLED_V; })), lab: { mode: 'switch', cfg: c } }, o); };
  c = { VCC_V: 5, VLED_V: 1.8, RC_ohm: 300, beta: 100, Vi_V: 5, RB_ohm: 21500 };
  add('m28-1', 28, 'מפגש 28, תרגיל 1', 'זרם הנורית', 'א', 'sw', 'הטרנזיסטור ברוויה.', { figures: [fc(c, { plain: ['RB', 'Vi'], loop: 'c' })], given: giv(c, ['VCC', 'VLED', 'R', 'VCE(sat)']), parts: lab([P.ICmax(c, 'IC', 'חשבו את זרם הנורית.')]) });
  c = { VCC_V: 5, RC_ohm: 480, beta: 80, Vi_V: 5, RB_ohm: 21500 };
  add('m28-2', 28, 'מפגש 28, תרגיל 2', 'האם המתג נסגר', 'ב', 'sw', 'במעגל אין נורית, רק נגד בקולט. האם הטרנזיסטור ברוויה?', sw(c, { parts: lab([P.demand(c), P.ICmax(c), P.state(c)]) }));
  c = { VCC_V: 12, VLED_V: 2, RC_ohm: 490, beta: 200, Vi_V: 3.3, RB_ohm: 22e3 };
  add('m28-3', 28, 'מפגש 28, תרגיל 3', 'נגד הבסיס המרבי', 'ב', 'sw', 'בקר עם יציאה של ' + L('3.3V') + ' מדליק את הנורית.', { figures: [fc(c, { vo: true, plain: ['RB'] })], given: giv(c, kSw), parts: lab([P.ICmax(c, 'IC', 'חשבו את זרם הנורית ברוויה.'), P.IBmin(20, 200), P.RBmax(c)], ['א', 'ב', 'ב']), lab: { mode: 'switch', cfg: c } });
  const voParts = function (VCC) { return [num('voh', '', 'מהו ' + L('Vo') + ' בזמן הדופק?', { unit: 'V', expected: 0.2, solution: [{ titleHe: 'רוויה', lines: ['Vo = VCE(sat)', '= 0.2 V'] }], hints: ['בזמן הדופק הטרנזיסטור ברוויה, ו-' + L('Vo = VCE') + '.'], traps: [tr(VCC, 'זה המוצא בלי דופק. ברוויה הטרנזיסטור כמעט קצר.')] }),
    num('vol', '', 'מהו ' + L('Vo') + ' לפני הדופק ואחריו?', { unit: 'V', expected: VCC, solution: [{ titleHe: 'קיטעון', lines: ['Vo = VCC', '= ' + E.fmtV(VCC)] }], hints: ['אין זרם, ולכן אין מפל מתח על הנגד.'], traps: [tr(0.2, 'זה המוצא ברוויה. בלי דופק הטרנזיסטור בקיטעון.')] })]; };
  const fp = function (Vi, VCC, T) { return { svg: function () { return V().pulse({ Vi: Vi, VCC: VCC, T: T, emptyVo: true }); } }; };
  c = { VCC_V: 6, RC_ohm: 580, beta: 150, Vi_V: 5, RB_ohm: 43e3 };
  add('m28-4', 28, 'מפגש 28, תרגיל 4', 'דופק בכניסה', 'ב', 'sw', 'לכניסה מספקים דופק של ' + L('5V') + '. הראו שבזמן הדופק הטרנזיסטור ברוויה, וציירו במחברת את ' + L('Vi') + ' ואת ' + L('Vo') + ' זה מתחת לזה.', sw(c, { figures: [fc(c, { vo: true }), fp(5, 6, 20)], parts: lab([P.demand(c), P.ICmax(c)].concat(voParts(6)), ['א', 'א', 'ב', 'ב']) }));
  c = { VCC_V: 5, VLED_V: 1.5, RC_ohm: 200, beta: 100, Vi_V: 5, RB_ohm: 22e3 };
  add('m28-5', 28, BG(2024, 3), 'מתג לנורית, שאלה שלמה', 'ג', 'bagrut', 'הטרנזיסטור ברוויה. השאלה נמצאת גם בפעילות המודרכת, שם עם הציור המקורי.', { figures: [fc(c, { vo: true, plain: ['RB'] }), fp(5, 5, 15)], given: giv(c, kSw), parts: lab([P.ICmax(c, 'IC', 'חשבו את הזרם בנורית.'), P.IBmin(16.5, 100), P.RBmax(c)].concat(voParts(5)), ['א', 'ב', 'ב', 'ג', 'ג']), lab: { mode: 'switch', cfg: c } });
  c = { VCC_V: 12, RC_ohm: 3000, RB_ohm: 200e3, beta: 100 };
  add('m28-6', 28, BG(2022, 1) + ', ב-ד', 'מחליפים את נגד הבסיס', 'ג', 'bagrut', 'נתונה נקודת העבודה ' + L('VCE = 6V') + ', ' + L('IC = 2mA') + ', והתקבל ' + L('RC = 3kΩ') + '. בסעיף ד משנים את ' + L('RB') + ' ל-' + L('200kΩ') + '.', { figures: [fc(c, { plain: ['VCC', 'RB'] })], given: [{ sym: 'β', val: '100' }, { sym: 'VBE', val: '0.7V' }, { sym: 'VCE(sat)', val: '0.2V' }],
    parts: lab([part('vcc', 'חשבו את ' + L('VCC') + '.', 'V', 12, { titleHe: 'חוג הקולט', lines: ['VCC = IC · RC + VCE', '= 2mA · 3kΩ + 6V', '= 12 V'] }, { traps: [tr(6, 'יש שני מתחים בחוג: על ' + L('RC') + ' ועל הטרנזיסטור. מחברים אותם.')] }), P.IBfromIC(2, 100), P.RB({ VCC_V: 12 }, 0.02), P.demand(c), P.ICmax(c), P.state(c, { ask: 'באיזה מצב הטרנזיסטור אחרי ההחלפה?' })], ['ב', 'ג', 'ג', 'ד', 'ד', 'ד']) });
  c = { VCC_V: 10, VD_V: 0.7, RB_ohm: 215e3, RC_ohm: 2400, beta: 50 };
  add('m28-7', 28, BG(2025, 3) + ', ב, ד', 'דיודה אחרי הספק', 'ג', 'bagrut', 'הדיודה נמצאת לפני הפיצול, ולכן שני החוגים עוברים דרכה. ' + L('RC = 2.4kΩ') + ' התקבל בסעיף א.', { figures: [fc(c)], given: giv(c, ['VCC', 'VD', 'RB', 'RC', 'β', 'VBE']), parts: lab([P.IB(c), P.IC(c), P.VCE(c), P.A(c), P.B(c)], ['ב', 'ב', 'ב', 'ד', 'ד']), lab: { mode: 'bias', cfg: c } });
  c = { VCC_V: 9, VD_V: 0.7, RB_ohm: 190e3, RC_ohm: 1000, beta: 100 };
  add('m28-s5', 28, 'מפגש 28, תרגול עצמי 5', 'דיודה לפני המעגל', 'ב', 'diode', nq(), { figures: [fc(c)], given: giv(c, ['VCC', 'VD', 'RB', 'RC', 'β', 'VBE']), parts: lab([P.IB(c), P.IC(c), P.VCE(c), P.state(c)]), lab: { mode: 'bias', cfg: c } });
  c = { VCC_V: 5, VLED_V: 1.8, RC_ohm: 300, beta: 50, Vi_V: 5, RB_ohm: 21500 };
  add('m28-s3', 28, 'מפגש 28, תרגול עצמי 3', 'איזה טרנזיסטור מתאים', 'ג', 'sw', 'מהו ה-' + L('β') + ' הקטן ביותר שמשאיר את הטרנזיסטור ברוויה?', { figures: [fc(c, { vo: true })], given: giv(c, kSw.filter(function (k) { return k !== 'β'; })), parts: lab([P.ICmax(c, 'IC', 'חשבו את זרם הנורית ברוויה.'), P.IB(c), part('beta', 'חשבו את ' + L('β(min)') + '.', '-', 50, { titleHe: 'היחס בין הזרמים', lines: ['β(min) = IC / IB', '= 10mA / 200µA', '= 50'] }, {})]), lab: { mode: 'switch', cfg: c } });
  c = { VCC_V: 10, RE_ohm: 1000, RB_ohm: 829e3, RC_ohm: 3990, beta: 100 };
  const veP = function (IE, RE) { return part('ve', 'חשבו את המתח על ' + L('RE') + '.', 'V', IE / 1000 * RE, D.VE(IE, RE), { tolRel: 0.008, say: 'חוק אוהם, עם זרם האמיטר:' }); };
  add('m28-s6', 28, 'מפגש 28, תרגול עצמי 6', 'נגד באמיטר', 'ג', 're', 'זרם הבסיס ' + L('10µA') + ', ו-' + L('VCE = 5V') + '.', { figures: [fc(c, { plain: ['RB', 'RC'] })], given: giv(c, ['VCC', 'RE', 'β', 'VBE']).concat([{ sym: 'IB', val: '10µA' }, { sym: 'VCE', val: '5V' }]), parts: lab([P.IE(1, 0.01), veP(1.01, 1000), P.RB({ VCC_V: 10 }, 0.01, 1.01), P.RC({ VCC_V: 10 }, 5, 1, 1.01)]) });

  // ---- meeting 29
  c = { VCC_V: 12, RB_ohm: 226e3, RC_ohm: 2000, beta: 80 };
  add('m29-1', 29, 'מפגש 29, תרגיל 1', 'מבחן VCE', 'א', 'qpoint', nq(), qp(c, { parts: lab([P.IB(c), P.IC(c), P.VCE(c), P.state(c)]) }));
  c = { VCC_V: 10, RC_ohm: 1000, beta: 150, Vi_V: 5, RB_ohm: 43e3 };
  add('m29-2', 29, 'מפגש 29, תרגיל 2', 'מוכיחים רוויה במתג', 'ב', 'sw', 'מניחים מצב פעיל, ומראים שמתקבלת סתירה. שימו לב לסימן של ' + L('VCE') + '.', sw(c, { parts: lab([P.IB(c), P.IC(c), P.VCE(c), P.ICreal(c)], ['א', 'א', 'א', 'ב']) }));
  c = { VCC_V: 15, RB_ohm: 143e3, RC_ohm: 2000, beta: 120 };
  add('m29-s2', 29, 'מפגש 29, תרגול עצמי 2', 'מוכיחים רוויה', 'ב', 'state', 'הוכיחו בדרך של סתירה שהטרנזיסטור ברוויה, וחשבו את זרם הקולט.', qp(c, { parts: lab([P.IC(c), P.VCE(c), P.ICreal(c)], ['א', 'א', 'ב']) }));
  const reG = ['VCC', 'RB', 'RC', 'RE', 'β', 'VBE'];
  c = { VCC_V: 10, RB_ohm: 365e3, RC_ohm: 2000, RE_ohm: 1000, beta: 99 };
  add('m29-4', 29, 'מפגש 29, תרגיל 4', 'נגד באמיטר: סופרים נעלמים', 'ב', 're', 'בחוג הבסיס שני זרמים, ' + L('IB') + ' ו-' + L('IE') + '. כותבים את ' + L('IE') + ' בעזרת ' + L('IB') + ', ונשאר נעלם אחד.', { figures: [fc(c)], given: giv(c, reG), parts: lab([P.IB(c), P.IC(c), P.VCE(c), P.state(c)], ['א', 'ב', 'ב', 'ב']), lab: { mode: 're', cfg: c } });
  const c17 = { VCC_V: 12, RE_ohm: 1000, RB_ohm: 1079e3, RC_ohm: 10980, beta: 50 };
  add('m29-5', 29, BG(2017, 2) + ', א-ב', 'נגד באמיטר', 'ג', 'bagrut', 'מוחקים את הקבלים. גם הקבל שבמקביל ל-' + L('RE') + ' הוא נתק, והנגד נשאר. נתון ' + L('IB = 10µA') + '.', { figures: [fc(c17, { plain: ['RB', 'RC'] })], given: giv(c17, ['VCC', 'RE', 'β', 'VBE']).concat([{ sym: 'IB', val: '10µA' }, { sym: 'VCE', val: '6V' }]), parts: lab([P.IE(0.5, 0.01), veP(0.51, 1000), P.RB({ VCC_V: 12 }, 0.01, 0.51), P.RC({ VCC_V: 12 }, 6, 0.5, 0.51)], ['א', 'א', 'א', 'ב']) });
  const two = function (c) { const s = E.solve(c), I1 = (s.VCC_V - 0.7) / s.RB_ohm * 1000, I2 = 0.7 / s.R2_ohm * 1000;
    return [part('i1', 'חשבו את הזרם דרך ' + L('R1') + '.', 'µA', uA(I1), D.I1(s.VCC_V, 0.7, s.RB_ohm), { say: 'המתח בבסיס ' + L('0.7V') + ':', traps: [tr(uA(s.VCC_V / s.RB_ohm * 1000), 'על ' + L('R1') + ' נופל מתח הספק פחות ' + L('0.7V') + '.')] }), part('i2', 'חשבו את הזרם דרך ' + L('R2') + '.', 'µA', uA(I2), D.I2(0.7, s.R2_ohm), { say: 'על ' + L('R2') + ' נופל ' + L('VBE') + ':' }),
      part('ib', 'חשבו את זרם הבסיס.', 'µA', uA(I1 - I2), D.node(I1, I2), { tolRel: 0.012, say: 'מה שנכנס לצומת מתחלק:', traps: [tr(uA(I1 + I2), 'הזרם דרך ' + L('R1') + ' מתחלק לשניים. לכן מחסירים.')] }), P.IC(c), P.VCE(c)]; };
  c = { VCC_V: 15, RB_ohm: 200e3, R2_ohm: 380e3, RC_ohm: 1000, beta: 50 };
  add('m29-6', 29, BG(2023, 5) + ', א', 'שני נגדים בבסיס', 'ג', 'bagrut', 'חשבו את נקודת העבודה. הנגד ' + L('R2') + ' נשאר גם אחרי שמוחקים את הקבלים.', { figures: [fc(c)], given: giv(c, ['VCC', 'R1', 'R2', 'RC', 'β', 'VBE']), parts: lab(two(c)), lab: { mode: 're', cfg: c } });
  c = { VCC_V: 12, RB_ohm: 113e3, R2_ohm: 14e3, RC_ohm: 2000, beta: 60 };
  add('m29-s5', 29, 'מפגש 29, תרגול עצמי 5', 'שני נגדים בבסיס, תרגול', 'ב', 'two', nq(), { figures: [fc(c)], given: giv(c, ['VCC', 'R1', 'R2', 'RC', 'β', 'VBE']), parts: lab(two(c)), lab: { mode: 're', cfg: c } });
  c = { VCC_V: 12, RB_ohm: 465e3, RC_ohm: 2000, RE_ohm: 1000, beta: 99 };
  add('m29-b5', 29, 'מפגש 29, שיעורי בית 5', 'איפה הטעות', 'ב', 're', 'תלמיד חישב את זרם הבסיס במעגל הזה, וקיבל ' + L('24.3µA') + '.', { figures: [fc(c)], given: giv(c, reG),
    parts: lab([mc('err', '', 'מה הוא שכח?', [{ textHe: 'את המתח ' + L('VBE'), correct: false, fbHe: 'בדקו: ' + L('(12V - 0.7V) / 465kΩ = 24.3µA') + '. את ' + L('VBE') + ' הוא החסיר.' }, { textHe: 'את המתח על ' + L('RE'), correct: true, fbHe: 'חוג הבסיס עובר גם דרך ' + L('RE') + ', ושם הזרם הוא ' + L('IE') + '.' }, { textHe: 'את ' + L('RC'), correct: false, fbHe: L('RC') + ' לא נמצא בחוג הבסיס.' }]), P.IB(c)]) });

  const EXERCISES = X;
  // ---------------------------------------------------------------------------------------------
  // Families: the random generator and the homework checker
  // ---------------------------------------------------------------------------------------------
  function mulberry32(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; }
  const BETAS = [50, 80, 100, 120, 150, 200], RCS = [1000, 1500, 2000, 2500, 3000, 4000], VCCS = [6, 9, 12, 15, 18];
  const fV = ['VCC_V', 'VCC', 'V'], fRB = ['RB_ohm', 'RB', 'Ω'], fRC = ['RC_ohm', 'RC', 'Ω'], fb = ['beta', 'β', ''];
  /** Draws random circuits until one fits: the numbers are round and the unit quiz's circuits never appear. */
  function draw(rng, make, ok) { for (let i = 0; i < 4000; i++) { const c = make(rng), s = E.solve(c); if (!E.isReservedBias(c) && !E.isReservedSwitch(c) && ok(s, c)) return c; } throw new Error('no circuit found'); }
  const biasOf = function (rng, extra) { const c = Object.assign({ VCC_V: pick(rng, VCCS), RC_ohm: pick(rng, RCS), beta: pick(rng, BETAS) }, extra); const ib = pick(rng, [20, 25, 40, 50, 100]); c.RB_ohm = Math.round((c.VCC_V - (c.VD_V || 0) - 0.7) / ib * 1e6); return c; };
  const round5 = function (c) { return Math.abs(c.RB_ohm / 500 - Math.round(c.RB_ohm / 500)) < 1e-6; };
  const act = function (s) { return s.state === 'active' && s.VCE_V > 0.15 * s.VCC_V && s.VCE_V < 0.85 * s.VCC_V; };
  const ex = function (key, c, textHe, topic, keys, parts, mode, figs, level) { return { id: 'gen-' + key, family: key, sourceHe: 'מחולל', titleHe: FAM[key].nameHe, level: level || 'ב', topic: topic, textHe: textHe, given: giv(c, keys), figures: figs || [fc(c)], parts: lab(parts), lab: mode ? { mode: mode, cfg: c } : null }; };
  const FAM = {
    bias: { nameHe: 'נקודת עבודה עם RB ו-RC', fields: [fV, fRB, fRC, fb], defaults: { VCC_V: 9, RB_ohm: 166e3, RC_ohm: 1000, beta: 100 },
      random: function (r) { const sat = r() < 0.35; return draw(r, biasOf, function (s, c) { return round5(c) && (sat ? s.state === 'sat' && s.demand_mA > 1.25 * s.ICmax_mA && s.demand_mA < 5 * s.ICmax_mA : act(s)); }); },
      build: function (c) { const s = E.solve(c); return ex('bias', c, nq(), 'qpoint', kBias, [P.IB(c), P.IC(c), P.VCE(c), P.state(c)].concat(s.state === 'sat' ? [P.ICreal(c)] : []), 'bias'); } },
    design: { nameHe: 'מוצאים את RB ואת RC', fields: [fV, ['VCE_V', 'VCE', 'V'], ['IC_mA', 'IC', 'mA'], fb], defaults: { VCC_V: 12, VCE_V: 5, IC_mA: 2, beta: 100 },
      random: function (r) { const c = draw(r, biasOf, function (s, k) { return round5(k) && act(s) && Math.abs(s.VCE_V * 2 - Math.round(s.VCE_V * 2)) < 1e-9; }), s = E.solve(c); return { VCC_V: c.VCC_V, VCE_V: s.VCE_V, IC_mA: s.IC_mA, beta: c.beta }; },
      build: function (p) { const c = { VCC_V: p.VCC_V, beta: p.beta, RC_ohm: E.designRC(p), RB_ohm: E.designRB({ VCC_V: p.VCC_V, IB_mA: p.IC_mA / p.beta }) }; const e = ex('design', c, 'רוצים שנקודת העבודה תהיה ' + L('VCE = ' + cV(p.VCE_V)) + ' ו-' + L('IC = ' + cI(p.IC_mA)) + '. חשבו את הנגדים.', 'design', ['VCC', 'β', 'VBE'], [P.RC(c, p.VCE_V, p.IC_mA), P.IBfromIC(p.IC_mA, p.beta), P.RB(c, p.IC_mA / p.beta)], 'bias', [fc(c, { plain: ['RB', 'RC'] })]); e.given.push({ sym: 'VCE', val: cV(p.VCE_V) }, { sym: 'IC', val: cI(p.IC_mA) }); return e; },
      check: function (p) { return p.VCE_V < p.VCC_V ? '' : L('VCE') + ' חייב להיות קטן מ-' + L('VCC') + '.'; } },
    fromgraph: { nameHe: 'מהגרף אל המעגל', fields: [['VCC_V', 'VCE(B)', 'V'], ['A_mA', 'IC(A)', 'mA'], ['IC_mA', 'IC(Q)', 'mA'], ['IB_uA', 'IB(Q)', 'µA']], defaults: { VCC_V: 9, A_mA: 3, IC_mA: 2, IB_uA: 40 },
      random: function (r) { const step = pick(r, [10, 20]), n = 5, b = pick(r, [50, 100, 150, 200]), k = pick(r, [2, 3]), iq = b * step * k / 1000, V0 = pick(r, [8, 10, 12, 15, 16]), A = b * step * n / 1000; if (V0 === 10 && b === 100) return FAM.fromgraph.random(r); return { VCC_V: V0, A_mA: A, IC_mA: iq, IB_uA: step * k, step: step }; },
      build: function (p) { const b = p.IC_mA / p.IB_uA * 1000, st = (p.step || p.IB_uA / 2) / 1000, c = { VCC_V: p.VCC_V, RC_ohm: p.VCC_V / p.A_mA * 1000, beta: b, RB_ohm: E.designRB({ VCC_V: p.VCC_V, IB_mA: p.IB_uA / 1000 }) }, vq = p.VCC_V * (1 - p.IC_mA / p.A_mA);
        return ex('fromgraph', c, 'קוראים מהגרף את הקצוות של הקו ואת ' + T('Q') + ', ומחשבים את רכיבי המעגל.', 'line', ['VBE'], [readB(p.VCC_V, vq), rcA(p.VCC_V, p.A_mA, p.IC_mA), P.beta(p.IC_mA, p.IB_uA / 1000), P.RB(c, p.IB_uA / 1000)], 'bias', [fam(b, st, Math.max(2, Math.min(8, Math.round(p.A_mA / b / st))), p.VCC_V, p.A_mA, [vq, p.IC_mA])]); },
      check: function (p) { return p.IC_mA < p.A_mA ? '' : 'הזרם של ' + T('Q') + ' חייב להיות קטן מהזרם של הקצה ' + T('A') + '.'; } },
    rbmax: { nameHe: 'מתג לנורית: נגד בסיס מרבי', fields: [fV, ['VLED_V', 'VLED', 'V'], ['RC_ohm', 'R', 'Ω'], ['Vi_V', 'Vi', 'V'], fb], defaults: { VCC_V: 9, VLED_V: 2, RC_ohm: 680, Vi_V: 5, beta: 100 },
      random: function (r) { return draw(r, function (r) { return { VCC_V: pick(r, [5, 6, 9, 12]), VLED_V: pick(r, [1.5, 1.8, 2, 2.2, 3]), RC_ohm: pick(r, [100, 150, 200, 250, 300, 400, 680, 1000]), Vi_V: pick(r, [3.3, 5]), beta: pick(r, BETAS), RB_ohm: 10e3 }; }, function (s) { const i = s.ICmax_mA; return i >= 4 && i <= 25 && Math.abs(i * 10 - Math.round(i * 10)) < 1e-6 && !E.isReservedR((s.Vi_V - 0.7) * s.beta / i * 1000); }); },
      build: function (c) { c = Object.assign({}, c); const w = E.designSwitch(c); c.RB_ohm = Math.floor(w.RBmax_ohm * 0.8 / 1000) * 1000 || w.RBmax_ohm * 0.8; return ex('rbmax', c, 'המתג צריך להדליק את הנורית כשהכניסה גבוהה.', 'sw', kSw, [P.ICmax(c, 'IC', 'חשבו את זרם הנורית ברוויה.'), P.IBmin(w.IC_mA, c.beta), P.RBmax(c)], 'switch', [fc(c, { vo: true, plain: ['RB'] })]); },
      check: function (p) { return p.VLED_V + 0.2 < p.VCC_V ? '' : 'הספק קטן מדי בשביל הנורית: צריך ' + L('VCC > VLED + 0.2V') + '.'; } },
    sw: { nameHe: 'האם המתג נסגר', fields: [fV, ['VLED_V', 'VLED', 'V'], ['RC_ohm', 'R', 'Ω'], ['Vi_V', 'Vi', 'V'], fRB, fb], defaults: { VCC_V: 9, VLED_V: 2, RC_ohm: 680, Vi_V: 5, RB_ohm: 86e3, beta: 100 },
      random: function (r) { return draw(r, function (r) { return { VCC_V: pick(r, [5, 6, 9, 12]), VLED_V: pick(r, [1.5, 1.8, 2, 2.2]), RC_ohm: pick(r, [200, 300, 400, 680, 1000]), Vi_V: 5, beta: pick(r, BETAS), RB_ohm: pick(r, [21.5e3, 43e3, 86e3, 10.75e3, 17.2e3]) }; }, function (s) { const q = s.demand_mA / s.ICmax_mA; return s.ICmax_mA > 3 && s.ICmax_mA < 30 && (q > 1.25 && q < 6 || q < 0.8 && q > 0.25); }); },
      build: function (c) { return ex('sw', c, 'הכניסה גבוהה. בדקו אם הטרנזיסטור ברוויה, כלומר אם המתג באמת נסגר.', 'sw', kSw.slice(0, 4).concat(['RB', 'β', 'VBE', 'VCE(sat)']), [P.demand(c), P.ICmax(c), P.state(c)], 'switch', [fc(c, { vo: true })]); },
      check: function (p) { return p.Vi_V <= 0.7 ? 'הכניסה קטנה מ-' + L('0.7V') + ': אין זרם בסיס, הטרנזיסטור בקיטעון והנורית כבויה.' : p.VLED_V + 0.2 < p.VCC_V ? '' : 'הספק קטן מדי בשביל הנורית.'; } },
    diode: { nameHe: 'דיודה אחרי הספק', fields: [fV, ['VD_V', 'VD', 'V'], fRB, fRC, fb], defaults: { VCC_V: 9, VD_V: 0.7, RB_ohm: 190e3, RC_ohm: 1000, beta: 100 },
      random: function (r) { return draw(r, function (r) { return biasOf(r, { VD_V: 0.7 }); }, function (s, c) { return round5(c) && act(s); }); },
      build: function (c) { return ex('diode', c, 'הדיודה לפני הפיצול. ' + nq(), 'diode', ['VCC', 'VD', 'RB', 'RC', 'β', 'VBE'], [P.IB(c), P.IC(c), P.VCE(c), P.state(c)], 'bias'); } },
    re: { nameHe: 'נגד באמיטר', fields: [fV, fRB, fRC, ['RE_ohm', 'RE', 'Ω'], fb], defaults: { VCC_V: 15, RB_ohm: 615e3, RC_ohm: 4000, RE_ohm: 1000, beta: 99 },
      random: function (r) { return draw(r, function (r) { const c = { VCC_V: pick(r, [9, 12, 15, 18]), RC_ohm: pick(r, RCS), RE_ohm: pick(r, [500, 1000]), beta: pick(r, [99, 149, 199]) }; c.RB_ohm = Math.round((c.VCC_V - 0.7) / pick(r, [10, 20, 25]) * 1e6 - (c.beta + 1) * c.RE_ohm); return c; }, function (s, c) { return c.RB_ohm > 1e5 && round5(c) && act(s); }); },
      build: function (c) { return ex('re', c, 'זרם הבסיס לא נתון. סופרים נעלמים בחוג הבסיס, ומוצאים את נקודת העבודה.', 're', reG, [P.IB(c), P.IC(c), P.VCE(c), P.state(c)], 're', null, 'ג'); } },
    two: { nameHe: 'שני נגדים בבסיס', fields: [fV, ['RB_ohm', 'R1', 'Ω'], ['R2_ohm', 'R2', 'Ω'], fRC, fb], defaults: { VCC_V: 12, RB_ohm: 113e3, R2_ohm: 14e3, RC_ohm: 2000, beta: 60 },
      random: function (r) { return draw(r, function (r) { const v = pick(r, [9, 12, 15]); return { VCC_V: v, RB_ohm: Math.round((v - 0.7) / pick(r, [50, 100]) * 1e6), R2_ohm: pick(r, [14e3, 28e3, 35e3, 70e3]), RC_ohm: pick(r, RCS), beta: pick(r, [50, 60, 80, 100]) }; }, function (s, c) { return act(s) && 0.7 / c.R2_ohm < 0.6 * (c.VCC_V - 0.7) / c.RB_ohm; }); },
      build: function (c) { return ex('two', c, nq(), 'two', ['VCC', 'R1', 'R2', 'RC', 'β', 'VBE'], two(c), 're', null, 'ג'); },
      check: function (p) { return 0.7 / p.R2_ohm < (p.VCC_V - 0.7) / p.RB_ohm ? '' : 'כל הזרם של ' + L('R1') + ' יוצא דרך ' + L('R2') + ', ולבסיס לא נשאר זרם. הטרנזיסטור בקיטעון.'; } }
  };
  const FAMILY_KEYS = Object.keys(FAM);
  const FAMILIES = FAMILY_KEYS.map(function (k) { return Object.assign({ key: k }, FAM[k]); });
  function family(key) { return FAMILIES.filter(function (f) { return f.key === key; })[0] || null; }
  function generate(key, rng) { const r = rng || Math.random, k = FAM[key] ? key : pick(r, FAMILY_KEYS); return FAM[k].build(FAM[k].random(r)); }
  function buildCustom(key, p) {
    const f = FAM[key];
    for (let i = 0; i < f.fields.length; i++) { const v = p[f.fields[i][0]]; if (!(Number.isFinite(v) && v > 0)) return { errorHe: 'בדקו את ' + L(f.fields[i][1]) + ': צריך מספר גדול מאפס.' }; }
    const e = f.check ? f.check(p) : '';
    if (e) return { errorHe: e };
    if (p.RB_ohm && p.Vi_V === undefined && p.VCC_V - (p.VD_V || 0) <= 0.7) return { errorHe: 'הספק קטן מדי: אין זרם בסיס, והטרנזיסטור בקיטעון.' };
    const out = f.build(p), s = out.lab && E.solve(out.lab.cfg);
    return { ex: out, noteHe: s && s.state === 'sat' && key !== 'rbmax' ? 'שימו לב: במעגל הזה הטרנזיסטור ברוויה.' + (s.RE_ohm ? ' עם ' + L('RE') + ' הזרם האמיתי ברוויה: ' + L('IC = ' + E.fmtI(s.IC_mA)) + '.' : ' הזרם האמיתי: ' + L('IC = ' + E.fmtI(s.IC_mA)) + '.') : '' };
  }

  // ---------------------------------------------------------------------------------------------
  // The quick drill: two decisions before any calculation
  // ---------------------------------------------------------------------------------------------
  const START = [
    { kind: 'base', say: 'נתונים ' + L('VCC') + ', ' + L('RB') + ', ' + L('RC') + ' ו-' + L('β') + '. מחפשים את נקודת העבודה.', f: 'IB = (VCC - VBE) / RB', why: 'בחוג הבסיס יש רק נעלם אחד, ' + L('IB') + '.', c: { VCC_V: 9, RB_ohm: 332e3, RC_ohm: 1500, beta: 100 } },
    { kind: 'coll', say: 'נתונים ' + L('VCC') + ', ' + L('RC') + ' ו-' + L('VCE') + '. מחפשים את ' + L('IC') + ' ואת ' + L('RB') + '.', f: 'IC = (VCC - VCE) / RC', why: 'הפעם ' + L('VCE') + ' ידוע, ולכן בחוג הקולט נשאר נעלם אחד. לבסיס חוזרים אחר כך.', c: { VCC_V: 12, RB_ohm: 452e3, RC_ohm: 3000, beta: 80 }, plain: ['RB'] },
    { kind: 'sat', say: 'נתון שהטרנזיסטור ברוויה. מחפשים את זרם הנורית.', f: 'IC = (VCC - VLED - VCE(sat)) / R', why: 'ברוויה כל המתחים בחוג הקולט ידועים. לא כופלים ב-' + L('β') + '.', c: { VCC_V: 6, VLED_V: 2, RC_ohm: 250, Vi_V: 5, RB_ohm: 10e3, beta: 100 } },
    { kind: 're', say: 'יש נגד באמיטר, ו-' + L('IB') + ' לא נתון.', f: 'IB = (VCC - VBE) / (RB + (β + 1) · RE)', why: 'חוג הבסיס עובר גם דרך ' + L('RE') + ', ושם הזרם גדול פי ' + L('β + 1') + '.', c: { VCC_V: 12, RB_ohm: 465e3, RC_ohm: 2000, RE_ohm: 1000, beta: 99 } },
    { kind: 'two', say: 'יש שני נגדים בבסיס, והאמיטר על האדמה.', f: 'IB = I1 - I2', why: 'המתח בבסיס ידוע, ' + L('0.7V') + ', ולכן כל נגד נפתר לבד, וחוק הזרמים נותן את ' + L('IB') + '.', c: { VCC_V: 12, RB_ohm: 113e3, R2_ohm: 14e3, RC_ohm: 2000, beta: 60 } },
    { kind: 'vi', say: 'הבסיס מחובר דרך ' + L('RB') + ' לכניסה ' + L('Vi') + ', ולא לספק.', f: 'IB = (Vi - VBE) / RB', why: 'המקור של חוג הבסיס הוא הכניסה ' + L('Vi') + '.', c: { VCC_V: 9, VLED_V: 2, RC_ohm: 680, Vi_V: 5, RB_ohm: 43e3, beta: 100 } },
    { kind: 'diode', say: 'יש דיודה בין הספק לפיצול.', f: 'IB = (VCC - VD - VBE) / RB', why: 'הדיודה נמצאת לפני הפיצול, ולכן מחסירים אותה בשני החוגים.', c: { VCC_V: 9, VD_V: 0.7, RB_ohm: 190e3, RC_ohm: 1000, beta: 100 } }
  ];
  function shuffle(r, a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function drillModel(rng) {
    const r = rng || Math.random, it = pick(r, START), others = shuffle(r, START.filter(function (x) { return x !== it; })).slice(0, 3);
    return { textHe: it.say, figure: fc(it.c, { plain: it.plain }), options: shuffle(r, [it].concat(others)).map(function (x) { return { textHe: L(x.f), correct: x === it, fbHe: x === it ? it.why : 'הנוסחה הזאת מתאימה למצב אחר. כאן: ' + it.why }; }) };
  }
  function drillState(rng) {
    const r = rng || Math.random, k = pick(r, ['off', 'active', 'sat', 'active', 'sat']);
    const c = draw(r, function (r) { return k === 'off' ? { VCC_V: pick(r, [6, 9, 12]), RC_ohm: 1000, beta: 100, Vi_V: pick(r, [0, 0.3, 0.5]), RB_ohm: 43e3 } : biasOf(r); }, function (s, c) { return s.state === k && (k === 'off' || round5(c)) && (k !== 'sat' || s.demand_mA > 1.25 * s.ICmax_mA); }), s = E.solve(c);
    const q1 = { askHe: 'האם יש זרם בסיס?', options: [{ textHe: 'יש', correct: k !== 'off', fbHe: k === 'off' ? L('Vi = ' + cV(s.Vi_V)) + ' קטן מ-' + L('0.7V') + ', ולכן אין זרם בסיס.' : 'המתח שמזין את הבסיס גדול מ-' + L('0.7V') + '.' }, { textHe: 'אין', correct: k === 'off', fbHe: k === 'off' ? L('Vi = ' + cV(s.Vi_V)) + ' קטן מ-' + L('0.7V') + '. הטרנזיסטור בקיטעון.' : 'המתח שמזין את הבסיס גדול מ-' + L('0.7V') + ', ולכן יש זרם.' }] };
    const q2 = k === 'off' ? { askHe: 'אז מהו ' + L('VCE') + '?', options: [{ textHe: L('0V'), correct: false, fbHe: 'בלי זרם אין מפל על ' + L('RC') + ', ולכן כל מתח הספק נופל על הטרנזיסטור.' }, { textHe: L(cV(s.VCC_V)), correct: true, fbHe: 'אין זרם, אין מפל על ' + L('RC') + ', וכל מתח הספק על הטרנזיסטור.' }, { textHe: L('0.2V'), correct: false, fbHe: 'זה המתח ברוויה. כאן קיטעון.' }] }
      : { askHe: 'הניחו מצב פעיל: יוצא ' + L('IC = ' + cI(s.demand_mA)) + ', ו-' + L('VCE = ' + cV(s.VCEassumed_V)) + '. מה המצב?', options: [{ textHe: 'פעיל', correct: k === 'active', fbHe: k === 'active' ? 'התוצאה בין ' + L('0.2V') + ' ל-' + L(cV(s.VCC_V)) + ', וההנחה נכונה.' : 'התוצאה קטנה מ-' + L('0.2V') + ', והיא לא אפשרית. ההנחה נופלת.' }, { textHe: 'רוויה', correct: k === 'sat', fbHe: k === 'sat' ? 'התוצאה לא אפשרית, ולכן רוויה: ' + L('VCE = 0.2V') + '.' : 'התוצאה אפשרית וגדולה מ-' + L('0.2V') + ', ולכן ההנחה נכונה.' }] };
    return { textHe: 'באיזה מצב הטרנזיסטור? שתי החלטות, בלי לחשב לבד.', figure: fc(c), steps: [q1, q2] };
  }

  // ---------------------------------------------------------------------------------------------
  // Checking and well-formedness
  // ---------------------------------------------------------------------------------------------
  /** Checks a typed answer for a numeric part: { status, feedbackHe, trap } as BjtEngine.validateAnswer. */
  function check(part, raw) {
    const opts = { traps: part.traps, tolRel: part.tolRel };
    const r = E.validateAnswer(part.expected, raw, opts);
    if (r.status === 'correct') return r;
    const v = E.parseNumber(raw);
    if (Number.isFinite(v) && (part.accept || []).some(function (a) { return E.isClose(a, v, part.tolRel); })) {
      return { status: 'correct', feedbackHe: 'נכון.', trap: null };
    }
    return r;
  }

  function validateExercise(ex) {
    const out = [];
    const where = ex.id + ': ';
    ['id', 'sourceHe', 'titleHe', 'textHe', 'topic', 'level'].forEach(function (k) { if (!ex[k]) out.push(where + 'missing ' + k); });
    if (!TOPICS[ex.topic]) out.push(where + 'unknown topic ' + ex.topic);
    if (['א', 'ב', 'ג'].indexOf(ex.level) < 0) out.push(where + 'bad level');
    if (!Array.isArray(ex.parts) || !ex.parts.length) out.push(where + 'no parts');
    if (!Array.isArray(ex.figures)) out.push(where + 'no figures array');
    (ex.figures || []).forEach(function (f) { if (typeof f.svg !== 'function') out.push(where + 'figure without svg'); });
    const ids = {};
    (ex.parts || []).forEach(function (p) {
      const w = where + p.id + ': ';
      if (ids[p.id]) out.push(w + 'duplicate part id');
      ids[p.id] = true;
      if (!p.askHe) out.push(w + 'no question');
      if (p.kind === 'num') {
        if (!Number.isFinite(p.expected)) out.push(w + 'expected not finite');
        if (!p.unit) out.push(w + 'no unit');
        if (!p.solution.length) out.push(w + 'no solution');
        if (!p.hints.length) out.push(w + 'no hint');
        p.traps.forEach(function (t) {
          if (!t.msgHe) out.push(w + 'trap without message');
          if (E.isClose(p.expected, t.value, p.tolRel)) out.push(w + 'trap equals the answer');
        });
        p.hints.forEach(function (h) { if (textShowsValue(h, p.expected)) out.push(w + 'hint shows the answer'); });
        if (/—|–/.test(p.askHe + p.hints.join('') + p.traps.map(function (t) { return t.msgHe; }).join(''))) out.push(w + 'long dash');
      } else if (p.kind === 'mc') {
        const n = p.options.filter(function (o) { return o.correct; }).length;
        if (n !== 1) out.push(w + 'needs exactly one correct option, has ' + n);
        p.options.forEach(function (o) { if (!o.fbHe) out.push(w + 'option without feedback'); });
      } else if (p.kind === 'reveal') {
        if (!p.answerHe) out.push(w + 'no model answer');
      } else out.push(w + 'unknown kind');
    });
    if (/—|–/.test(ex.textHe)) out.push(where + 'long dash in text');
    return out;
  }

  // ---------------------------------------------------------------------------------------------
  // Scoring (BUILD_NOTES section 10) - the one place the points rule of the workshop lives
  // ---------------------------------------------------------------------------------------------
  const LEVEL_PTS = { 'א': 2, 'ב': 3, 'ג': 4 };
  const MC_PTS = 2, DRILL_PTS = 1, RANDOM_PTS = 2;

  /** Points of one part of a curated exercise: numeric by level (א 2, ב 3, ג 4), multiple choice 2, a revealed model answer 0 (not graded). */
  function pointsFor(ex, part) {
    if (!part || part.kind === 'reveal') return 0;
    if (part.kind === 'mc') return MC_PTS;
    if (part.kind === 'num') return LEVEL_PTS[ex.level] || 0;
    return 0;
  }
  /** The guided activity's rule: first try 'pts'; -1 per wrong answer and per hint, at least 1 when solved; revealed 0. */
  function earnedFor(pts, wrong, hints, revealed) {
    if (revealed) return 0;
    return Math.max(1, pts - (wrong || 0) - (hints || 0));
  }
  function trackId(ex, part) { return 'ws.' + ex.id + '.' + part.id; }
  function trackGroup(ex) { return ex.lesson <= 27 ? 'ws26' : 'ws28'; }
  /** A short plain-text name of a part for the results sheet: the exercise's source label plus the part. */
  function partTitle(ex, part) {
    const label = stripTags(part.label || '').replace(/\s+/g, ' ').trim();
    const same = ex.parts.filter(function (p) { return p.label === part.label; });
    const nth = same.length > 1 ? ' (' + (same.indexOf(part) + 1) + ')' : '';
    const name = !label ? 'סעיף ' + part.id : (label.length <= 2 ? 'סעיף ' + label : label);
    return stripTags(ex.sourceHe).replace(/\s+/g, ' ').trim() + ' · ' + name + nth;
  }
  /** Every graded part of every curated exercise, in the shape BjtTrack.declare() takes. */
  function trackItems() {
    const out = [];
    EXERCISES.forEach(function (ex) {
      ex.parts.forEach(function (p) {
        const pts = pointsFor(ex, p);
        if (!pts) return;
        out.push({ id: trackId(ex, p), group: trackGroup(ex), pts: pts, optional: Boolean(ex.optional),
          titleHe: partTitle(ex, p), skillHe: TOPICS[ex.topic] || '', kind: p.kind });
      });
    });
    return out;
  }

  const api = {
    scoring: { pointsFor: pointsFor, earnedFor: earnedFor, trackId: trackId, trackGroup: trackGroup, partTitle: partTitle,
      trackItems: trackItems, LEVEL_PTS: LEVEL_PTS, MC_PTS: MC_PTS, DRILL_PTS: DRILL_PTS, RANDOM_PTS: RANDOM_PTS },
    EXERCISES: EXERCISES, TOPICS: TOPICS, FAMILIES: FAMILIES, FAMILY_KEYS: FAMILY_KEYS,
    family: family, generate: generate, buildCustom: buildCustom, mulberry32: mulberry32,
    drill: { model: drillModel, state: drillState },
    check: check, validateExercise: validateExercise, textShowsValue: textShowsValue, H: H,
    byId: function (id) { return EXERCISES.filter(function (x) { return x.id === id; })[0] || null; }
  };

  global.BjtExercises = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
