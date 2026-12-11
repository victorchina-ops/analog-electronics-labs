/**
 * exercises.js - DiodeExercises: the exercises of unit U5 (meetings 21 and 22) as data.
 *
 *   EXERCISES      every exercise of the two lessons, in the teacher's wording, with parts whose
 *                  expected values, worked solutions, hints and traps are all computed by DiodeEngine
 *   FAMILIES       the random generator: one family per kind of exercise; build(params) is also used
 *                  by the homework checker with the student's own numbers
 *   drill          the quick multiple-choice items (which model / is it conducting)
 *   check(part, raw)            checks a numeric answer (engine validateAnswer + accepted alternatives)
 *   validateExercise(ex)        a list of problems (empty when the exercise is well formed)
 *
 * The two questions of the U5 quiz are reserved and never appear (BUILD_NOTES section 2): generated
 * values are filtered with DiodeEngine.isReservedSeries / isReservedLed.
 *
 * No DOM. Runs in the page (window.DiodeExercises) and under Node (module.exports), needing only engine.js.
 */
(function (global) {
  'use strict';

  const E = global.DiodeEngine || (typeof require === 'function' ? require('./engine.js') : null);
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
  // Part factories: the series circuit
  // ---------------------------------------------------------------------------------------------
  function modelHintI(s) {
    if (s.model === 'ideal') return 'דיודה אידיאלית מוליכה היא חוט: כל מתח המקור נופל על הנגד. ' + L('ID = E / R');
    if (s.model === 'source') {
      return s.nDiodes > 1
        ? 'כל דיודה מוליכה לוקחת מתח קבוע, ושני המפלים יורדים מהמקור: ' + L('ID = (E - VD1 - VD2) / R')
        : 'במודל מקור המתח על הדיודה המוליכה נופל מתח קבוע, ומה שנשאר נופל על הנגד: ' + L('ID = (E - VD) / R');
    }
    return 'במודל מקור המתח והנגד, הנגד הפנימי בטור לנגד, ומתח הסף יורד מהמקור: ' + L('ID = (E - VD0) / (R + rd)');
  }

  function iName(o) { return (o && o.name) || 'ID'; }

  /** The current of a series circuit (any model, conducting or not). */
  function pI(cfg, id, label, askHe, o) {
    o = o || {};
    const s = E.solveSeries(cfg);
    const d = E.deriveSeries(cfg);
    const name = iName(o);
    if (!s.conducting) {
      const asIf = s.E_V > s.Vth_V * s.nDiodes ? (s.E_V - s.Vth_V * s.nDiodes) / (s.R_ohm + s.rd_ohm * s.nDiodes) * 1000 : s.E_V / s.R_ohm * 1000;
      const rev = s.state === 'reverse';
      return num(id, label, askHe, {
        unit: 'mA', expected: 0, solution: d,
        hints: [rev ? 'בדקו לאיזה הדק של המקור פונה האנודה. בממתח אחורי הדיודה היא נתק.'
          : 'הוציאו את הדיודה בדמיון והשוו את המתח שמגיע אליה למתח הסף שלה.',
        'דיודה שאינה מוליכה היא נתק: זרם לא יכול לעבור דרכה.'],
        traps: [
          { value: asIf, msgHe: rev ? 'חישבתם זרם כאילו הדיודה מוליכה, אבל היא בממתח אחורי: היא נתק, ואין זרם.'
            : 'חישבתם זרם, אבל המקור קטן ממתח הסף: הדיודה אינה מוליכה, ואין זרם.' },
          { value: s.E_V / s.R_ohm * 1000, msgHe: 'זה הזרם של דיודה מקוצרת. הדיודה כאן אינה מוליכה - היא נתק.' }
        ],
        whyHe: rev ? 'דיודה בממתח אחורי היא נתק, ולכן הזרם אפס.' : 'המקור קטן ממתח הסף, הדיודה היא נתק והזרם אפס.'
      });
    }
    const traps = [];
    if (s.model === 'ideal') {
      traps.push({ value: (s.E_V - 0.7) / s.R_ohm * 1000, msgHe: 'הדיודה אידיאלית: אין עליה מתח בכלל, ולא מחסירים ' + L('0.7V') + '.' });
    } else if (s.model === 'source') {
      traps.push({ value: s.E_V / s.R_ohm * 1000, msgHe: 'שכחתם להחסיר את מתח ההולכה של הדיודה. רק מה שנשאר אחריו נופל על הנגד.' });
      if (s.nDiodes > 1) traps.push({ value: (s.E_V - s.Vth_V) / s.R_ohm * 1000, msgHe: 'החסרתם רק מפל מתח אחד. יש שתי דיודות מוליכות בטור, ועל כל אחת נופל ' + L(cV(s.Vth_V)) + '.' });
    } else {
      traps.push({ value: (s.E_V - s.Vth_V) / s.R_ohm * 1000, msgHe: 'שכחתם את ' + T('rd') + ' במכנה. הנגד הפנימי בטור לנגד החיצוני: ' + L('R + rd') + '.' });
      traps.push({ value: s.E_V / (s.R_ohm + s.rd_ohm) * 1000, msgHe: 'שכחתם להחסיר את מתח הסף ' + T('VD0') + ' מהמקור.' });
      traps.push({ value: s.E_V / s.R_ohm * 1000, msgHe: 'חישבתם כאילו הדיודה אידיאלית. כאן נתונים ' + T('VD0') + ' ו-' + T('rd') + ': מודל 3.' });
    }
    const why = s.model === 'ideal' ? 'דיודה אידיאלית היא חוט, וכל מתח המקור על הנגד.'
      : s.model === 'source' ? 'מחסירים את מתח ההולכה, ומחלקים את מה שנשאר בנגד.'
        : 'מחסירים את מתח הסף, ומחלקים בשני הנגדים שבטור.';
    return num(id, label, askHe, {
      unit: 'mA', expected: s.ID_mA, solution: [d[0]], tolRel: o.tolRel,
      hints: [modelHintI(s), 'הציבו: ' + L(name + ' = ' + sub(d[0].lines[1])) + '. שימו לב: ' + L(s.R_ohm >= 1000 ? 'V / kΩ = mA' : 'V / Ω = A = 1000 mA') + '.'],
      traps: traps, whyHe: why
    });
  }

  /** The voltage on the diode (model 3 at the operating point, or the whole source when it does not conduct). */
  function pVD(cfg, id, label, askHe) {
    const s = E.solveSeries(cfg);
    const d = E.deriveSeries(cfg);
    if (!s.conducting) {
      return num(id, label, askHe, {
        unit: 'V', expected: Math.abs(s.VD_V), accept: [s.VD_V], solution: d,
        hints: ['דיודה שאינה מוליכה היא נתק. אין זרם, ולכן אין מפל מתח על הנגד.',
          'כתבו את חוק המתחים בחוג: ' + L('E = VR + VD') + ', כש-' + L('VR = 0') + '.'],
        traps: [
          { value: 0, msgHe: 'דיודה שאינה מוליכה אינה "אפס וולט". היא נתק, ולכן כל מתח המקור נופל עליה.' },
          { value: s.Vth_V, msgHe: 'מתח ההולכה נופל רק על דיודה שמוליכה. דיודה שאינה מוליכה היא נתק, וכל מתח המקור עליה.' }
        ],
        whyHe: 'הדיודה נתק: אין זרם, אין מפל על הנגד, וכל מתח המקור נופל עליה' + (s.state === 'reverse' ? ' בכיוון האחורי.' : '.')
      });
    }
    if (s.model !== 'sourceR') {
      return num(id, label, askHe, {
        unit: 'V', expected: s.VD_V, solution: [blk('המתח על הדיודה', [s.model === 'ideal' ? 'VD = 0 V' : 'VD = ' + E.fmtV(s.VD_V)])],
        hints: [s.model === 'ideal' ? 'דיודה אידיאלית מוליכה היא חוט.' : 'במודל מקור המתח, המתח על דיודה מוליכה קבוע: זה הנתון של השאלה.'],
        traps: [{ value: s.E_V, msgHe: 'כל מתח המקור נופל על דיודה רק כשהיא אינה מוליכה. הדיודה כאן מוליכה.' }],
        whyHe: s.model === 'ideal' ? 'על חוט לא נופל מתח.' : 'במודל 2 על דיודה מוליכה נופל מתח ההולכה הקבוע.'
      });
    }
    return num(id, label, askHe, {
      unit: 'V', expected: s.VD_V, solution: [d[1]],
      hints: ['המתח על הדיודה הוא מתח הסף ועוד המפל על הנגד הפנימי: ' + L('VD = VD0 + ID · rd'),
        'הציבו את הזרם שמצאתם: ' + L('VD = ' + sub(d[1].lines[1]))],
      traps: [
        { value: s.Vth_V, msgHe: 'זה מתח הסף ' + T('VD0') + '. בנקודת העבודה זורם זרם, ולכן המתח על הדיודה גדול ממנו: ' + L('VD = VD0 + ID · rd') + '.' },
        { value: s.ID_mA / 1000 * s.rd_ohm, msgHe: 'זה רק המפל על הנגד הפנימי. הוסיפו את מתח הסף ' + T('VD0') + '.' },
        { value: s.VR_V, msgHe: 'זה המתח על הנגד החיצוני, לא על הדיודה.' }
      ],
      whyHe: 'מתח הסף ועוד המפל של הזרם על הנגד הפנימי.'
    });
  }

  /** The voltage on the resistor. */
  function pVR(cfg, id, label, askHe) {
    const s = E.solveSeries(cfg);
    if (!s.conducting) {
      return num(id, label, askHe, {
        unit: 'V', expected: 0, solution: E.deriveSeries(cfg),
        hints: ['המתח על הנגד הוא הזרם כפול הנגד: ' + L('VR = ID · R') + '. כמה זרם עובר בנתק?'],
        traps: [{ value: s.E_V, msgHe: 'אין זרם, ולכן אין מפל מתח על הנגד. כל מתח המקור נופל על הדיודה.' },
          { value: Math.max(0, s.E_V - s.Vth_V), msgHe: 'החסרתם מתח הולכה, אבל הדיודה אינה מוליכה. בלי זרם אין מפל מתח על הנגד.' }],
        whyHe: 'בלי זרם אין מפל מתח על הנגד.'
      });
    }
    const lines = ['VR = ID · R', '= ' + cI(s.ID_mA) + ' · ' + cR(s.R_ohm), '= ' + E.fmtV(s.VR_V)];
    return num(id, label, askHe, {
      unit: 'V', expected: s.VR_V, solution: [blk('המתח על הנגד', lines)],
      hints: ['חוק אום על הנגד: ' + L('VR = ID · R') + ', או מה שנשאר מהמקור: ' + L('VR = E - VD') + '.', 'הציבו: ' + L('VR = ' + sub(lines[1])) + '. ' + L('mA · kΩ = V') + '.'],
      traps: s.Vth_V > 0 ? [
        { value: s.E_V, msgHe: 'זה כל מתח המקור. חלק ממנו נופל על הדיודה, ורק השאר על הנגד.' },
        { value: s.VD_V, msgHe: 'זה המתח על הדיודה, לא על הנגד.' }
      ] : [{ value: 0, msgHe: 'אפס וולט נמצא על הדיודה האידיאלית. על הנגד נופל כל מתח המקור.' }],
      whyHe: s.model === 'ideal' ? 'על הדיודה האידיאלית אין מתח, ולכן כל המקור על הנגד.' : 'המתח שנשאר אחרי המפל על הדיודה.'
    });
  }

  const STATE_TEXT = {
    on: 'מוליכה - ממתח קדמי, והמקור גדול ממתח הסף',
    reverse: 'אינה מוליכה - ממתח אחורי',
    below: 'אינה מוליכה - ממתח קדמי, אבל המקור קטן ממתח הסף'
  };

  /** Conducting or not: a multiple-choice part. */
  function pState(cfg, id, label, askHe) {
    const s = E.solveSeries(cfg);
    const fb = {
      on: s.state === 'reverse' ? 'בדקו את הכיוון: האנודה פונה להדק השלילי של המקור. זה ממתח אחורי.'
        : 'הכיוון נכון, אבל ' + L(cV(s.E_V)) + ' קטן ממתח הסף ' + L(cV(s.Vth_V * s.nDiodes)) + '. אין מספיק מתח כדי שהדיודה תוליך.',
      reverse: s.state === 'on' ? 'האנודה פונה להדק החיובי של המקור: זה ממתח קדמי.' : 'האנודה פונה להדק החיובי של המקור, כך שהכיוון קדמי. הבעיה היא גודל המתח.',
      below: s.state === 'on' ? L(cV(s.E_V)) + ' גדול ממתח הסף ' + L(cV(s.Vth_V * s.nDiodes)) + ', ולכן יש מספיק מתח.' : 'קודם הכיוון: האנודה פונה להדק השלילי של המקור. זה ממתח אחורי.'
    };
    const why = s.state === 'on' ? 'האנודה פונה להדק החיובי, והמקור גדול ממתח הסף.'
      : s.state === 'reverse' ? 'האנודה פונה להדק השלילי של המקור: ממתח אחורי, נתק.'
        : 'המקור קטן ממתח הסף: גם בכיוון הנכון הדיודה נשארת נתק.';
    return mc(id, label, askHe, ['on', 'reverse', 'below'].map(function (k) {
      return { textHe: STATE_TEXT[k], correct: k === s.state, fbHe: k === s.state ? why : fb[k] };
    }), { whyHe: why, solution: [blk(STATE_TEXT[s.state], s.state === 'on' ? ['E = ' + cV(s.E_V) + ' > ' + cV(s.Vth_V * s.nDiodes)]
      : (s.state === 'below' ? ['E = ' + cV(s.E_V) + ' < ' + cV(s.Vth_V * s.nDiodes), 'ID = 0 mA'] : ['ID = 0 mA']))] });
  }

  function pPD(cfg, id, label, askHe) {
    const s = E.solveSeries(cfg);
    const lines = ['PD = VD · ID', '= ' + cV(s.VD_V) + ' · ' + cI(s.ID_mA), '= ' + E.fmtP(s.PD_mW)];
    return num(id, label, askHe, {
      unit: 'mW', expected: s.PD_mW, solution: [blk('ההספק בדיודה', lines)],
      hints: ['הספק הוא מתח כפול זרם, של הרכיב עצמו: ' + L('PD = VD · ID'), 'הציבו: ' + L('PD = ' + sub(lines[1])) + '. ' + L('V · mA = mW') + '.'],
      traps: [{ value: s.E_V * s.ID_mA, msgHe: 'הכפלתם את מתח המקור בזרם: זה ההספק של המקור כולו. ההספק בדיודה הוא המתח עליה כפול הזרם.' },
        { value: s.VR_V * s.ID_mA, msgHe: 'זה ההספק על הנגד. ההספק בדיודה הוא ' + L('VD · ID') + '.' }],
      whyHe: 'המתח על הדיודה כפול הזרם דרכה.'
    });
  }

  function pPR(cfg, id, label, askHe) {
    const s = E.solveSeries(cfg);
    const lines = ['PR = ID² · R', '= (' + cI(s.ID_mA) + ')² · ' + cR(s.R_ohm), '= ' + E.fmtP(s.PR_mW)];
    return num(id, label, askHe, {
      unit: 'mW', expected: s.PR_mW, solution: [blk('ההספק על הנגד', lines)],
      hints: ['ההספק על נגד: ' + L('PR = ID² · R') + ', או ' + L('PR = VR · ID') + '.', 'הציבו: ' + L('PR = ' + sub(lines[1]))],
      traps: [{ value: s.PD_mW, msgHe: 'זה ההספק בדיודה. ביקשו את ההספק על הנגד.' },
        { value: s.E_V * s.ID_mA, msgHe: 'זה ההספק של המקור כולו. על הנגד נופל רק ' + L('VR = E - VD') + '.' }],
      whyHe: 'הזרם בריבוע כפול הנגד, או המתח על הנגד כפול הזרם.'
    });
  }

  /**
   * The series resistor for a wanted current. o: { V_V, Vsym:'E', drops:[{sym, V_V}], I_mA, Isym:'ID' }
   */
  function pRes(o, id, label, askHe) {
    const sum = o.drops.reduce(function (a, d) { return a + d.V_V; }, 0);
    const R = (o.V_V - sum) / (o.I_mA / 1000);
    const syms = o.drops.map(function (d) { return d.sym; });
    const nums = o.drops.map(function (d) { return cV(d.V_V); });
    const Isym = o.Isym || 'I';
    const lines = ['R = (' + o.Vsym + ' - ' + syms.join(' - ') + ') / ' + Isym,
      '= (' + cV(o.V_V) + ' - ' + nums.join(' - ') + ') / ' + cI(o.I_mA), '= ' + E.fmtR(R)];
    const traps = [{ value: o.V_V / (o.I_mA / 1000), msgHe: 'שכחתם להחסיר את מתח ההולכה. על הנגד נופל רק מה שנשאר מהמקור.' },
      { value: sum / (o.I_mA / 1000), msgHe: 'חילקתם את המתח על ' + (o.drops[0].sym.indexOf('LED') >= 0 ? 'הנורית' : 'הדיודה') + ' בזרם. הנגד מקבל את המתח שנשאר: ' + L(o.Vsym + ' - ' + syms.join(' - ')) + '.' }];
    if (o.drops.length > 1) traps.push({ value: (o.V_V - o.drops[0].V_V) / (o.I_mA / 1000), msgHe: 'החסרתם רק מפל מתח אחד. גם ' + T(o.drops[1].sym) + ' יורד מהמקור.' });
    return num(id, label, askHe, {
      unit: 'Ω', expected: R, solution: [blk('הנגד', lines)],
      hints: ['מחלצים את הנגד ממשוואת המתחים: המתח שנשאר לנגד, חלקי הזרם הרצוי. ' + L(lines[0]),
        'הציבו: ' + L('R = ' + sub(lines[1])) + '. ' + L('V / mA = kΩ') + '.'],
      traps: traps, whyHe: 'המתח שנשאר לנגד חלקי הזרם הרצוי.'
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Part factories: load line, characteristic, operating point
  // ---------------------------------------------------------------------------------------------
  function pA(E_V, R_ohm, id, label, askHe, ctx) {
    ctx = ctx || {};
    const d = E.deriveLoadLine(E_V, R_ohm);
    const A = E_V / R_ohm * 1000;
    const traps = [];
    if (ctx.Vth_V) traps.push({ value: (E_V - ctx.Vth_V) / R_ohm * 1000, msgHe: 'בנקודה A מקצרים את הדיודה: המתח עליה אפס, ולא מחסירים את מתח ההולכה.' });
    if (ctx.ID_mA) traps.push({ value: ctx.ID_mA, msgHe: 'זה הזרם בנקודת העבודה. A היא החיתוך של קו העבודה עם ציר הזרם.' });
    traps.push({ value: E_V, msgHe: 'זה המתח של הנקודה B. בנקודה A מחשבים זרם: ' + L('E / R') + '.' });
    return num(id, label, askHe, {
      unit: 'mA', expected: A, solution: [d[0]],
      hints: ['הנקודה A: מקצרים את הדיודה בדמיון. המתח עליה אפס, וכל המקור על הנגד: ' + L('ID(A) = E / R'), 'הציבו: ' + L('ID(A) = ' + sub(d[0].lines[1]))],
      traps: traps, whyHe: 'דיודה מקוצרת: כל המקור על הנגד, ' + L('ID(A) = E / R') + '.'
    });
  }

  function pB(E_V, R_ohm, id, label, askHe, ctx) {
    ctx = ctx || {};
    const d = E.deriveLoadLine(E_V, R_ohm);
    const traps = [{ value: 0, msgHe: 'B יושבת על ציר המתח, אבל לא בראשית: בנתק כל מתח המקור מגיע אל הדיודה.' }];
    if (ctx.Vth_V) traps.push({ value: ctx.Vth_V, msgHe: 'זה מתח ההולכה. בנקודה B הדיודה מנותקת, ולכן כל מתח המקור עליה.' });
    if (ctx.VD_V) traps.push({ value: ctx.VD_V, msgHe: 'זה המתח בנקודת העבודה. B היא נקודת הנתק: הזרם אפס וכל המקור על הדיודה.' });
    traps.push({ value: E_V / R_ohm * 1000, msgHe: 'זה הזרם של הנקודה A. בנקודה B מחפשים מתח.' });
    return num(id, label, askHe, {
      unit: 'V', expected: E_V, solution: [d[1]],
      hints: ['הנקודה B: מנתקים את הדיודה. אין זרם, ולכן אין מפל על הנגד, וכל מתח המקור מגיע אל הדיודה: ' + L('VD(B) = E')],
      traps: traps, whyHe: 'בנתק אין זרם, וכל מתח המקור על הדיודה.'
    });
  }

  function pRd(V1, I1, V2, I2, id, label, askHe) {
    const d = E.deriveModelFromPoints(V1, I1, V2, I2);
    const m = E.modelFromTwoPoints(V1, I1, V2, I2);
    return num(id, label, askHe, {
      unit: 'Ω', expected: m.rd_ohm, solution: [d[0]],
      hints: ['בחרו שתי נקודות על הקטע המשופע, וחלקו את שינוי המתח בשינוי הזרם: ' + L('rd = ΔVD / ΔID'),
        'הציבו: ' + L('rd = ' + sub(d[0].lines[1])) + '. ' + L('V / mA = kΩ') + '.'],
      traps: [{ value: V2 / (I2 / 1000), msgHe: 'חילקתם את המתח כולו בזרם. ' + T('rd') + ' הוא השיפוע: שינוי המתח מתחילת העלייה, חלקי שינוי הזרם.' },
        { value: (V2 - V1) / (I2 - I1), msgHe: 'חילקתם וולט במיליאמפר בלי להמיר: ' + L('V / mA = kΩ') + '. כתבו את התשובה באום.' }],
      whyHe: 'השיפוע של הקטע המוליך: ' + L('ΔVD / ΔID') + '.'
    });
  }

  function pVD0(V1, I1, V2, I2, id, label, askHe) {
    const d = E.deriveModelFromPoints(V1, I1, V2, I2);
    const m = E.modelFromTwoPoints(V1, I1, V2, I2);
    return num(id, label, askHe, {
      unit: 'V', expected: m.VD0_V, solution: [d[1]],
      hints: ['מתח הסף הוא המקום שבו האופיין מתחיל לעלות מציר המתח. זו הסוללה הפנימית.'],
      traps: [{ value: V2, msgHe: 'זו נקודה על הקטע המוליך, שבה כבר זורם זרם. מתח הסף הוא המקום שבו האופיין עוזב את ציר המתח.' },
        { value: 0.7, msgHe: 'בגרף הזה האופיין לא מתחיל לעלות ב-' + L('0.7V') + '. קראו את המתח מהגרף.' }],
      whyHe: 'שם האופיין עוזב את ציר המתח.'
    });
  }

  function pLineE(B_V, A_mA, id, label, askHe) {
    const d = E.deriveCircuitFromLoadLine(B_V, A_mA);
    return num(id, label, askHe, {
      unit: 'V', expected: B_V, solution: [d[0]],
      hints: ['מתח המקור הוא המקום שבו הקו חותך את ציר המתח (הנקודה B): שם הזרם אפס.'],
      traps: [{ value: A_mA, msgHe: 'זה הזרם שבו הקו חותך את ציר הזרם. את מתח המקור קוראים על ציר המתח.' }],
      whyHe: 'בנקודה B הזרם אפס וכל המקור על הדיודה.'
    });
  }

  function pLineR(B_V, A_mA, id, label, askHe) {
    const d = E.deriveCircuitFromLoadLine(B_V, A_mA);
    const R = E.circuitFromLoadLine(B_V, A_mA).R_ohm;
    return num(id, label, askHe, {
      unit: 'Ω', expected: R, solution: [d[1]],
      hints: ['השיפוע של קו העבודה נותן את הנגד החיצוני: המתח של B חלקי הזרם של A. ' + L('R = E / Imax'), 'הציבו: ' + L('R = ' + sub(d[1].lines[1]))],
      traps: [{ value: A_mA / B_V, msgHe: 'הפכתם את המנה. נגד הוא מתח חלקי זרם: ' + L('R = E / Imax') + '.' },
        { value: B_V / A_mA, msgHe: 'חילקתם וולט במיליאמפר בלי להמיר: ' + L('V / mA = kΩ') + '. כתבו את התשובה באום.' }],
      whyHe: 'מתח המקור חלקי הזרם המרבי.'
    });
  }

  function pVledChar(VD0_V, rd_ohm, I_mA, id, label, askHe) {
    const v = VD0_V + I_mA / 1000 * rd_ohm;
    const lines = ['VLED = VD0 + I · rd', '= ' + cV(VD0_V) + ' + ' + cI(I_mA) + ' · ' + cR(rd_ohm), '= ' + E.fmtV(v)];
    return num(id, label, askHe, {
      unit: 'V', expected: v, solution: [blk('המתח על נורית בזרם הזה', lines)],
      hints: ['בזרם הזה הנורית כבר מעל מתח הסף שלה: ' + L('VLED = VD0 + I · rd'), 'הציבו: ' + L('VLED = ' + sub(lines[1]))],
      traps: [{ value: VD0_V, msgHe: 'זה מתח הסף. בזרם של ' + L(cI(I_mA)) + ' המתח על הנורית גדול ממנו.' }],
      whyHe: 'מתח הסף ועוד המפל על הנגד הפנימי.'
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Part factories: LED branches
  // ---------------------------------------------------------------------------------------------
  /**
   * The current in an LED branch. cfg as solveLedBranch; o: { Vsym:'E'|'Vo'|'VCC', Rsym:'R', Isym:'I',
   * absV:bool (the |Vo| form of a negative output), otherR_ohm (the resistor of the other LED), unit }
   */
  function pLedI(cfg, id, label, askHe, o) {
    o = o || {};
    const b = E.solveLedBranch(cfg);
    const k = o.unit === 'A' ? 1000 : 1;
    const Vs = o.Vsym || 'E', Rs = o.Rsym || 'R', Is = o.Isym || 'I';
    const Vabs = Math.abs(b.V_V);
    if (!b.on) {
      const asIf = (Vabs - b.need_V) / b.R_ohm * 1000;
      const msg = b.state === 'open' ? 'המתג פתוח: זה נתק, ושום זרם לא עובר בענף.'
        : b.state === 'reverse' ? 'המתח שמגיע לענף הפוך לכיוון ההולכה של הנורית: היא כבויה, והזרם אפס.'
          : 'המתח שמגיע לענף קטן ממתח ההולכה: הנורית כבויה, והזרם אפס.';
      return num(id, label, askHe, {
        unit: o.unit || 'mA', expected: 0, solution: E.deriveLedBranch(cfg),
        hints: [b.state === 'open' ? 'מה עושה מתג פתוח בענף טורי?' : 'קודם בודקים כיוון ומתח הולכה, ורק אחר כך מחשבים.'],
        traps: [{ value: Math.abs(asIf) / k, msgHe: 'חישבתם זרם כאילו הנורית דולקת. ' + msg }, { value: Vabs / b.R_ohm * 1000 / k, msgHe: msg }],
        whyHe: msg
      });
    }
    const dropsSym = (b.nLeds > 1 ? ['VLED1', 'VLED2'] : ['VLED']).concat(b.extraDrop_V ? [o.VSsym || 'VS'] : []);
    const dropsNum = (b.nLeds > 1 ? [cV(b.VLED_V), cV(b.VLED_V)] : [cV(b.VLED_V)]).concat(b.extraDrop_V ? [cV(b.extraDrop_V)] : []);
    const Vtxt = o.absV ? '|' + Vs + '|' : Vs;
    const lines = [Is + ' = (' + Vtxt + ' - ' + dropsSym.join(' - ') + ') / ' + Rs,
      '= (' + cV(Vabs) + ' - ' + dropsNum.join(' - ') + ') / ' + cR(b.R_ohm), '= ' + E.fmtI(b.I_mA)];
    const traps = [{ value: (Vabs - b.extraDrop_V) / b.R_ohm * 1000 / k, msgHe: 'שכחתם להחסיר את מתח ההולכה של הנורית. רק מה שנשאר נופל על הנגד.' }];
    if (b.extraDrop_V) traps.push({ value: Vabs / b.R_ohm * 1000 / k, msgHe: 'שכחתם להחסיר את מפלי המתח הקבועים: גם את מתח ההולכה של הנורית וגם את המתח על המתג הסגור.' });
    if (b.nLeds > 1) traps.push({ value: (Vabs - b.VLED_V - b.extraDrop_V) / b.R_ohm * 1000 / k, msgHe: 'החסרתם מתח של נורית אחת. בענף שתי נוריות בטור, ועל כל אחת ' + L(cV(b.VLED_V)) + '.' });
    if (b.extraDrop_V) traps.push({ value: (Vabs - b.nLeds * b.VLED_V) / b.R_ohm * 1000 / k, msgHe: 'שכחתם את המתח שנשאר על המתג הסגור (' + L(cV(b.extraDrop_V)) + '). גם הוא יורד מהמתח של הענף.' });
    if (o.otherR_ohm) traps.push({ value: (Vabs - b.VLED_V) / o.otherR_ohm * 1000 / k, msgHe: 'חישבתם עם הנגד של הנורית השנייה. הזרם עובר בענף של הנורית שדולקת, דרך הנגד שלה.' });
    return num(id, label, askHe, {
      unit: o.unit || 'mA', expected: b.I_mA / k, solution: [blk('הזרם בנורית', lines)], tolRel: o.tolRel,
      hints: ['מחסירים מהמתח של הענף את כל מפלי המתח הקבועים, ומחלקים בנגד: ' + L(lines[0]), 'הציבו: ' + L(Is + ' = ' + sub(lines[1]))],
      traps: traps, whyHe: 'מה שנשאר אחרי ' + (dropsSym.length > 1 ? 'מפלי המתח הקבועים' : 'מתח ההולכה') + ' נופל על הנגד.'
    });
  }

  function pLedVR(cfg, id, label, askHe, o) {
    o = o || {};
    const b = E.solveLedBranch(cfg);
    const Rs = o.Rsym || 'R', Is = o.Isym || 'I';
    const lines = ['V' + Rs + ' = ' + Is + ' · ' + Rs, '= ' + cI(b.I_mA) + ' · ' + cR(b.R_ohm), '= ' + E.fmtV(b.VR_V)];
    return num(id, label, askHe, {
      unit: 'V', expected: b.VR_V, solution: [blk('המתח על הנגד', lines)],
      hints: ['על הנגד נופל מה שנשאר אחרי הנורית, או לפי חוק אום: ' + L(lines[0])],
      traps: [{ value: Math.abs(b.V_V), msgHe: 'זה כל המתח של הענף. חלק ממנו נופל על הנורית.' }, { value: b.VLED_V, msgHe: 'זה המתח על הנורית, לא על הנגד.' }],
      whyHe: 'המתח של הענף פחות מתח ההולכה של הנורית.'
    });
  }

  /** The limiting resistor of an LED branch. o: { V_V, VLED_V, nLeds, extraDrop_V, I_mA, Vsym } */
  function pLedR(o, id, label, askHe) {
    const drops = [];
    const n = o.nLeds || 1;
    for (let i = 0; i < n; i++) drops.push({ sym: n > 1 ? 'VLED' + (i + 1) : 'VLED', V_V: o.VLED_V });
    if (o.extraDrop_V) drops.push({ sym: 'VS', V_V: o.extraDrop_V });
    return pRes({ V_V: Math.abs(o.V_V), Vsym: o.Vsym || 'E', drops: drops, I_mA: o.I_mA, Isym: 'I' }, id, label, askHe);
  }

  const LED_STATE_TEXT = { on: 'דולקת', below: 'כבויה - המתח קטן ממתח ההולכה', reverse: 'כבויה - ממתח אחורי', open: 'כבויה - המתג פתוח' };

  function pLedState(cfg, id, label, askHe, keys) {
    const b = E.solveLedBranch(cfg);
    keys = keys || ['on', 'below', 'reverse'];
    const why = b.state === 'on' ? 'הנורית בכיוון ההולכה, והמתח ' + L(cV(Math.abs(b.V_V))) + ' גדול ממתח ההולכה.'
      : b.state === 'below' ? L(cV(Math.abs(b.V_V))) + ' קטן ממתח ההולכה ' + L(cV(b.need_V)) + ': אין מספיק מתח, והזרם אפס.'
        : b.state === 'reverse' ? 'המתח הפוך לכיוון ההולכה של הנורית: ממתח אחורי, והזרם אפס.' : 'מתג פתוח הוא נתק.';
    return mc(id, label, askHe, keys.map(function (k) {
      let fb = why;
      if (k !== b.state) {
        fb = k === 'on' ? (b.state === 'reverse' ? 'בדקו את הסימן: מתח שלילי דוחף זרם נגד כיוון החץ של הנורית.' : 'השוו את המתח למתח ההולכה של הנורית: הוא לא מספיק.')
          : k === 'reverse' ? (b.V_V >= 0 ? 'המתח חיובי, ולכן הוא בכיוון ההולכה של הנורית. בדקו את גודלו.' : 'הכיוון נכון לבדוק, אבל כאן הוא כבר מכריע.')
            : k === 'below' ? (b.state === 'on' ? 'המתח גדול ממתח ההולכה, ולכן יש מספיק מתח.' : 'קודם הכיוון: המתח שלילי, כלומר הפוך לכיוון ההולכה.') : 'המתג לא פתוח כאן.';
      }
      return { textHe: LED_STATE_TEXT[k], correct: k === b.state, fbHe: fb };
    }), { whyHe: why, solution: E.deriveLedBranch(cfg).slice(0, 1) });
  }

  function pPairLit(cfg, id, label, askHe) {
    const p = E.solveLedPair(cfg);
    const why = p.lit === 'LED2' ? 'מוצא חיובי: הזרם יכול לזרום רק מהמוצא אל האדמה, בכיוון של ' + T('LED2') + '.'
      : p.lit === 'LED1' ? 'מוצא שלילי: הזרם זורם מהאדמה אל המוצא, בכיוון של ' + T('LED1') + '.'
        : L(cV(Math.abs(p.Vo_V))) + ' קטן ממתח ההולכה, ולכן אף נורית לא נדלקת.';
    const opts = [
      { k: 'LED1', t: 'דולקת ' + T('LED1') + ' בלבד' },
      { k: 'LED2', t: 'דולקת ' + T('LED2') + ' בלבד' },
      { k: null, t: 'שתיהן כבויות' },
      { k: 'both', t: 'שתיהן דולקות' }
    ];
    return mc(id, label, askHe, opts.map(function (o) {
      let fb = why;
      if (o.k !== p.lit) {
        fb = o.k === 'both' ? 'שתי הנוריות פונות לכיוונים הפוכים: לכל היותר אחת מהן בממתח קדמי.'
          : o.k === null ? 'המתח במוצא גדול ממתח ההולכה, ולכן אחת הנוריות מוליכה. איזו פונה בכיוון הזרם?'
            : 'בדקו לאן יכול לזרום הזרם לפי הסימן של מתח המוצא, ואיזו נורית פונה בכיוון הזה.';
        if (p.lit === null && o.k !== 'both') fb = 'גודל המתח ' + L(cV(Math.abs(p.Vo_V))) + ' קטן ממתח ההולכה: אף נורית לא נדלקת.';
      }
      return { textHe: o.t, correct: o.k === p.lit, fbHe: fb };
    }), { whyHe: why, solution: [blk(p.lit ? p.lit + ' דולקת' : 'שתי הנוריות כבויות', ['Vo = ' + cV(p.Vo_V)])] });
  }

  function pPairI(cfg, id, label, askHe) {
    const p = E.solveLedPair(cfg);
    const two = p.lit === 'LED2';
    return pLedI({ V_V: Math.abs(cfg.Vo_V), VLED_V: cfg.VLED_V, R_ohm: two ? cfg.R6_ohm : cfg.R5_ohm }, id, label, askHe,
      { Vsym: 'Vo', absV: !two, Rsym: two ? 'R6' : 'R5', Isym: two ? 'ILED2' : 'ILED1', otherR_ohm: two ? cfg.R5_ohm : cfg.R6_ohm });
  }

  function pVmax(o, id, label, askHe) {
    const v = E.ledVmax(o);
    const lines = ['Vo(max) = VLED + Imax · R', '= ' + cV(o.VLED_V) + ' + ' + cI(o.Imax_mA) + ' · ' + cR(o.R_ohm), '= ' + E.fmtV(v)];
    return num(id, label, askHe, {
      unit: 'V', expected: v, solution: [blk('המתח המרבי במוצא', lines)],
      hints: ['בזרם המרבי, על הנגד נופל ' + L('Imax · R') + ', ועל הנורית ' + T('VLED') + '. מחברים את שניהם.', 'הציבו: ' + L('Vo(max) = ' + sub(lines[1]))],
      traps: [{ value: o.Imax_mA / 1000 * o.R_ohm, msgHe: 'זה רק המתח על הנגד. המוצא צריך לספק גם את מתח ההולכה של הנורית.' },
        { value: o.Imax_mA / 1000 * o.R_ohm - o.VLED_V, msgHe: 'החסרתם את מתח הנורית במקום להוסיף אותו. המוצא מספק את שני המפלים.' }],
      whyHe: 'המוצא צריך לספק את מתח הנורית ועוד המפל של הזרם המרבי על הנגד.'
    });
  }

  function pRange(VLED_V, Vmax_V, id, label, askHe) {
    const why = 'הנורית בכיוון ההולכה, והיא דולקת רק כשהמתח עליה גדול ממתח ההולכה.';
    return mc(id, label, askHe, [
      { textHe: L('Vo > ' + cV(VLED_V)), correct: true, fbHe: why },
      { textHe: L('Vo > 0V'), correct: false, fbHe: 'מתח חיובי קטן לא מספיק: הנורית צריכה לפחות את מתח ההולכה שלה.' },
      { textHe: L('Vo < ' + cV(VLED_V)), correct: false, fbHe: 'הפוך: מתחת למתח ההולכה הנורית כבויה.' },
      { textHe: L('Vo = ' + cV(VLED_V)) + ' בלבד', correct: false, fbHe: 'בדיוק במתח ההולכה עוד אין זרם. הנורית דולקת בכל מתח גדול ממנו.' }
    ], { whyHe: why, solution: [blk('התנאי שהנורית דולקת', ['Vo > VLED', 'Vo > ' + cV(VLED_V)])] });
  }

  function pNodeY(o, id, label, askHe) {
    const v = E.nodeBelowDiode(o);
    const lines = ['VY = VCC - VD - I · RC', '= ' + cV(o.VCC_V) + ' - ' + cV(o.VD_V) + ' - ' + cI(o.I_mA) + ' · ' + cR(o.RC_ohm), '= ' + E.fmtV(v)];
    return num(id, label, askHe, {
      unit: 'V', expected: v, solution: [blk('המתח בנקודה Y', lines, 'יורדים ממתח הספק אל הנקודה Y דרך הדיודה ודרך הנגד.')],
      hints: ['יורדים ממתח הספק אל הנקודה, ומחסירים כל מפל מתח בדרך: ' + L('VY = VCC - VD - I · RC'), 'הציבו: ' + L('VY = ' + sub(lines[1]))],
      traps: [{ value: o.VCC_V - o.I_mA / 1000 * o.RC_ohm, msgHe: 'שכחתם להחסיר את המפל על הדיודה המוליכה.' },
        { value: o.I_mA / 1000 * o.RC_ohm, msgHe: 'זה המתח על הנגד. ביקשו את המתח בנקודה Y ביחס לאדמה.' },
        { value: o.VCC_V - o.VD_V, msgHe: 'שכחתם את המפל על הנגד ' + T('RC') + '.' }],
      whyHe: 'מתח הספק פחות שני המפלים שבדרך.'
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Part factories: the zener regulator (optional)
  // ---------------------------------------------------------------------------------------------
  function zScale(unit) { return unit === 'A' ? 1000 : 1; }

  function pZOpen(cfg, id, label, askHe) {
    const z = E.solveZener(cfg);
    const d = E.deriveZener(cfg);
    return num(id, label, askHe, {
      unit: 'V', expected: z.VoOpen_V, solution: [d[0]],
      hints: ['מוציאים את הזנר בדמיון: נשאר מחלק מתח של ' + T('R') + ' ו-' + T('RL') + '. ' + L('Vo(open) = E · RL / (R + RL)'), 'הציבו: ' + L('Vo(open) = ' + sub(d[0].lines[1]))],
      traps: [{ value: z.E_V * z.R_ohm / (z.R_ohm + z.RL_ohm), msgHe: 'החלפתם בין הנגדים: המוצא הוא המתח על העומס ' + T('RL') + '.' },
        { value: z.E_V, msgHe: 'זה מתח המקור. עם עומס מחובר המתח מתחלק בין ' + T('R') + ' ל-' + T('RL') + '.' }],
      whyHe: z.regulating ? 'גדול ממתח הזנר, ולכן הזנר מוליך.' : 'קטן ממתח הזנר, ולכן הזנר אינו מוליך.'
    });
  }

  function pZI(cfg, id, label, askHe, unit) {
    const z = E.solveZener(cfg), k = zScale(unit);
    const d = E.deriveZener(cfg).filter(function (b) { return /^I = /.test(b.lines[0]); });
    return num(id, label, askHe, {
      unit: unit || 'mA', expected: z.I_mA / k, solution: d,
      hints: ['על הנגד הטורי נופל מה שנשאר אחרי מתח הזנר: ' + L('I = (E - VZ) / R'), 'הציבו: ' + L('I = ' + sub(d[0].lines[1]))],
      traps: [{ value: z.E_V / z.R_ohm * 1000 / k, msgHe: 'שכחתם להחסיר את מתח הזנר: על הנגד הטורי נופל רק ' + L('E - VZ') + '.' },
        { value: z.VZ_V / z.R_ohm * 1000 / k, msgHe: 'חילקתם את מתח הזנר בנגד הטורי. על הנגד הטורי נופל ' + L('E - VZ') + '.' }],
      whyHe: 'המתח על הנגד הטורי חלקי הנגד.'
    });
  }

  function pZIL(cfg, id, label, askHe, unit) {
    const z = E.solveZener(cfg), k = zScale(unit);
    const lines = ['IL = VZ / RL', '= ' + cV(z.VZ_V) + ' / ' + cR(z.RL_ohm), '= ' + E.fmtI(z.IL_mA)];
    return num(id, label, askHe, {
      unit: unit || 'mA', expected: z.IL_mA / k, solution: [blk('הזרם בעומס', lines)],
      hints: ['העומס במקביל לזנר, ולכן עליו המתח המיוצב: ' + L('IL = VZ / RL')],
      traps: [{ value: z.E_V / z.RL_ohm * 1000 / k, msgHe: 'על העומס לא נופל מתח המקור. הוא במקביל לזנר, ולכן עליו ' + T('VZ') + '.' },
        { value: z.VoOpen_V / z.RL_ohm * 1000 / k, msgHe: 'חישבתם עם המתח שהיה על העומס בלי הזנר. כשהזנר מוליך, המתח על העומס הוא ' + T('VZ') + '.' }],
      whyHe: 'המתח המיוצב חלקי העומס.'
    });
  }

  function pZIZ(cfg, id, label, askHe, unit) {
    const z = E.solveZener(cfg), k = zScale(unit);
    const lines = Number.isFinite(z.RL_ohm) ? ['IZ = I - IL', '= ' + cI(z.I_mA) + ' - ' + cI(z.IL_mA), '= ' + E.fmtI(z.IZ_mA)] : ['IZ = I', '= ' + E.fmtI(z.IZ_mA)];
    return num(id, label, askHe, {
      unit: unit || 'mA', expected: z.IZ_mA / k, solution: [blk('הזרם בזנר', lines, Number.isFinite(z.RL_ohm) ? '' : 'בלי עומס כל הזרם של הנגד הטורי עובר בזנר.')],
      hints: ['חוק הזרמים בצומת המוצא: מה שלא עובר בעומס עובר בזנר. ' + L('IZ = I - IL')],
      traps: Number.isFinite(z.RL_ohm) ? [{ value: (z.I_mA + z.IL_mA) / k, msgHe: 'חיברתם במקום לחסר. הזרם הטורי מתפצל: חלק לעומס, והשאר לזנר.' },
        { value: z.I_mA / k, msgHe: 'זה הזרם בנגד הטורי. חלק ממנו עובר בעומס - החסירו אותו.' }] : [{ value: 0, msgHe: 'גם בלי עומס הזנר מוליך: כל הזרם של הנגד הטורי עובר בו.' }],
      whyHe: 'מה שלא עובר בעומס עובר בזנר.'
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Figures (DiodeVisuals contract, BUILD_NOTES section 7)
  // ---------------------------------------------------------------------------------------------
  const HIDE_ALL = { I: true, VD: true, VR: true };
  function figSeries(cfg, opts, extra) {
    return Object.assign({ fn: 'drawSeriesCircuit', cfg: cfg,
      opts: Object.assign({ view: 'symbol', showValues: true, meters: false, hide: HIDE_ALL }, opts || {}), h: 230 }, extra || {});
  }
  function figModel(cfg, opts) {
    return { fn: 'drawModelInside', cfg: { model: cfg.model, VD_V: cfg.VD_V, VD0_V: cfg.VD0_V, rd_ohm: cfg.rd_ohm, conducting: true },
      opts: Object.assign({ showValues: true, name: 'D' }, opts || {}), h: 120 };
  }
  function figIV(spec, opts, extra) {
    return Object.assign({ fn: 'drawIVGraph', spec: spec, opts: Object.assign({ xLabel: 'VD [V]', yLabel: 'ID [mA]', hideTicks: false }, opts || {}), h: 270 }, extra || {});
  }
  function figLed(spec, opts, extra) {
    return Object.assign({ fn: 'drawLedBranch', spec: spec, opts: Object.assign({ showValues: true, meters: false, hide: { I: true, VR: true } }, opts || {}), h: 240 }, extra || {});
  }
  function figZener(cfg, opts) {
    return { fn: 'drawZenerCircuit', cfg: cfg, opts: Object.assign({ showValues: true, meters: false, hide: { I: true, IZ: true, IL: true, Vo: true } }, opts || {}), h: 240 };
  }
  function charCfg(VD0_V, rd_ohm) { return { model: 'sourceR', VD0_V: VD0_V, rd_ohm: rd_ohm }; }

  /** The characteristic as the lesson draws it: a dashed reading point on the sloped part, no Q. */
  function figChar(VD0_V, rd_ohm, readV, readI, range, opts) {
    return figIV({ vMax_V: range[0], iMax_mA: range[1], chars: [{ cfg: charCfg(VD0_V, rd_ohm) }],
      points: [{ V_V: readV, I_mA: readI, kind: 'dot', project: true, label: '(' + E.fmtV(readV) + ', ' + E.fmtI(readI) + ')' }] }, opts);
  }

  /** A drawn load line with its two intercepts marked, for "from the line to the circuit". */
  function figLine(B_V, A_mA, range, opts) {
    const c = E.circuitFromLoadLine(B_V, A_mA);
    return figIV({ vMax_V: range[0], iMax_mA: range[1], lines: [{ E_V: c.E_V, R_ohm: c.R_ohm }],
      points: [{ V_V: 0, I_mA: A_mA, kind: 'A', label: E.fmtI(A_mA) }, { V_V: B_V, I_mA: 0, kind: 'B', label: E.fmtV(B_V) }] }, opts);
  }

  // ---------------------------------------------------------------------------------------------
  // The given data, as rows for the "נתונים" strip
  // ---------------------------------------------------------------------------------------------
  function giv() {
    const out = [];
    for (let i = 0; i < arguments.length; i += 2) out.push({ sym: arguments[i], val: arguments[i + 1] });
    return out;
  }

  const TOPICS = {
    models: 'שלושת המודלים',
    state: 'מוליכה או לא',
    resistor: 'בחירת נגד',
    loadline: 'קו העבודה',
    op: 'נקודת העבודה',
    led: 'נורית LED',
    exam: 'נורית בענף של בגרות',
    zener: 'זנר (רשות)'
  };

  // ---------------------------------------------------------------------------------------------
  // The curated exercises - meeting 21
  // ---------------------------------------------------------------------------------------------
  const X = [];
  function add(ex) {
    ex.optional = Boolean(ex.optional);
    X.push(ex);
  }

  // Worked example A: the same circuit in the three models
  (function () {
    const base = { E_V: 10, R_ohm: 1000, VD_V: 0.7, VD0_V: 0.7, rd_ohm: 20 };
    const m = function (k) { return Object.assign({}, base, { model: k }); };
    add({
      id: 'm21-exA', sourceHe: 'מפגש 21 · דוגמה מודרכת: אותו מעגל בשלושת המודלים', lesson: 21, level: 'א', topic: 'models',
      titleHe: 'דוגמה: אותו מעגל בשלושת המודלים',
      textHe: H('במעגל שבאיור מקור מתח, נגד ודיודה בממתח קדמי. חשבו את הזרם במעגל ואת המתח על הדיודה בכל אחד משלושת המודלים. בכל מודל מציירים קודם את מעגל התמורה, ורק אז מחשבים.'),
      given: giv('E', '10 V', 'R', '1 kΩ', 'VD', '0.7 V', 'VD0', '0.7 V', 'rd', '20 Ω'),
      figures: [figSeries(m('source'))],
      lab: { mode: 'series', cfg: m('sourceR'), model: 'sourceR' },
      parts: [
        pI(m('ideal'), 'a', 'א', 'מודל 1, דיודה אידיאלית: מה הזרם במעגל?'),
        pI(m('source'), 'b', 'ב', 'מודל 2, מקור מתח: מה הזרם במעגל?'),
        pI(m('sourceR'), 'c', 'ג', 'מודל 3, מקור מתח ונגד: מה הזרם במעגל?', { tolRel: 0.01 }),
        pVD(m('sourceR'), 'd', 'ד', 'מודל 3: מה המתח על הדיודה?')
      ]
    });
  })();

  // Class exercises 1-3: the same circuit three times
  (function () {
    const c1 = { E_V: 12, R_ohm: 1200, model: 'ideal' };
    add({
      id: 'm21-1', sourceHe: 'מפגש 21 · תרגול בכיתה · תרגיל 1', lesson: 21, level: 'א', topic: 'models',
      titleHe: '1. דיודה אידיאלית',
      textHe: H('במעגל שבאיור הדיודה אידיאלית.\nחשבו את הזרם במעגל ואת המתח על הנגד.'),
      given: giv('E', '12 V', 'R', '1.2 kΩ'),
      figures: [figSeries(c1), figModel(c1)],
      lab: { mode: 'series', cfg: c1, model: 'ideal' },
      parts: [pI(c1, 'a', 'א', 'מה הזרם במעגל?'), pVR(c1, 'b', 'ב', 'מה המתח על הנגד?')]
    });
    const c2 = { E_V: 12, R_ohm: 1200, model: 'source', VD_V: 0.6 };
    add({
      id: 'm21-2', sourceHe: 'מפגש 21 · תרגול בכיתה · תרגיל 2', lesson: 21, level: 'א', topic: 'models',
      titleHe: '2. מודל מקור המתח',
      textHe: H('אותו מעגל, אבל עכשיו על הדיודה המוליכה נופל מתח קבוע.\nחשבו את הזרם במעגל ואת המתח על הנגד.'),
      given: giv('E', '12 V', 'R', '1.2 kΩ', 'VD', '0.6 V'),
      figures: [figSeries(c2), figModel(c2)],
      lab: { mode: 'series', cfg: c2, model: 'source' },
      parts: [pI(c2, 'a', 'א', 'מה הזרם במעגל?'), pVR(c2, 'b', 'ב', 'מה המתח על הנגד?')]
    });
    const c3 = { E_V: 12, R_ohm: 1200, model: 'sourceR', VD0_V: 0.6, rd_ohm: 100 };
    add({
      id: 'm21-3', sourceHe: 'מפגש 21 · תרגול בכיתה · תרגיל 3', lesson: 21, level: 'א', topic: 'models',
      titleHe: '3. מודל מקור המתח והנגד',
      textHe: H('אותו מעגל, במודל השלישי.\nחשבו את הזרם במעגל ואת המתח על הדיודה.'),
      given: giv('E', '12 V', 'R', '1.2 kΩ', 'VD0', '0.6 V', 'rd', '100 Ω'),
      figures: [figSeries(c3), figModel(c3)],
      lab: { mode: 'series', cfg: c3, model: 'sourceR' },
      parts: [pI(c3, 'a', 'א', 'מה הזרם במעגל?'), pVD(c3, 'b', 'ב', 'מה המתח על הדיודה?')]
    });
  })();

  (function () {
    const c = { E_V: 12, R_ohm: 1200, model: 'source', VD_V: 0.6, diodeReversed: true };
    add({
      id: 'm21-4', sourceHe: 'מפגש 21 · תרגול בכיתה · תרגיל 4', lesson: 21, level: 'ב', topic: 'state',
      titleHe: '4. הופכים את הדיודה',
      textHe: H('הופכים את הדיודה במעגל של התרגילים הקודמים.\nמה הזרם במעגל? מה המתח על הנגד, ומה המתח על הדיודה?'),
      given: giv('E', '12 V', 'R', '1.2 kΩ', 'VD', '0.6 V'),
      figures: [figSeries(c, {}, { noState: true })],
      lab: { mode: 'series', cfg: c, model: 'source' },
      parts: [pState(c, 'a', 'א', 'האם הדיודה מוליכה?'), pI(c, 'b', 'ב', 'מה הזרם במעגל?'), pVR(c, 'c', 'ג', 'מה המתח על הנגד?'),
        pVD(c, 'd', 'ד', 'מה המתח על הדיודה (בגודלו)?')]
    });
  })();

  (function () {
    const c = { E_V: 0.5, R_ohm: 100, model: 'source', VD_V: 0.7 };
    add({
      id: 'm21-5', sourceHe: 'מפגש 21 · תרגול בכיתה · תרגיל 5', lesson: 21, level: 'ב', topic: 'state',
      titleHe: '5. מקור קטן ממתח הסף',
      textHe: H('במעגל שבאיור הדיודה בממתח קדמי, ומתח ההולכה שלה 0.7V.\nהאם הדיודה מוליכה? מה הזרם במעגל?'),
      given: giv('E', '0.5 V', 'R', '100 Ω', 'VD', '0.7 V'),
      figures: [figSeries(c, {}, { noState: true })],
      lab: { mode: 'series', cfg: c, model: 'source' },
      parts: [pState(c, 'a', 'א', 'האם הדיודה מוליכה?'), pI(c, 'b', 'ב', 'מה הזרם במעגל?'), pVD(c, 'c', 'ג', 'מה המתח בין האנודה לקתודה?')]
    });
  })();

  // Four circuits, ideal diodes
  (function () {
    const cs = [
      { E_V: 6, R_ohm: 2000, model: 'ideal' },
      { E_V: 9, R_ohm: 3000, model: 'ideal', diodeReversed: true },
      { E_V: 5, R_ohm: 1000, model: 'ideal', sourceReversed: true },
      { E_V: 8, R_ohm: 4000, model: 'ideal', sourceReversed: true, diodeReversed: true }
    ];
    const why = 'במעגלים 1 ו-4 האנודה פונה להדק החיובי של המקור. במעגל 2 הדיודה הפוכה, ובמעגל 3 המקור הפוך.';
    add({
      id: 'm21-6', sourceHe: 'מפגש 21 · תרגול בכיתה · תרגיל 6', lesson: 21, level: 'ב', topic: 'state',
      titleHe: '6. ארבעה מעגלים',
      textHe: H('בארבעת המעגלים שבאיור הדיודות אידיאליות.\nבאילו מעגלים הדיודה מוליכה? חשבו את הזרם בכל מעגל.'),
      given: [],
      figures: cs.map(function (c, i) { return figSeries(c, { title: '(' + (i + 1) + ')' }, { h: 190, small: true, noState: true }); }),
      lab: { mode: 'series', cfg: cs[3], model: 'ideal' },
      parts: [
        mc('a', 'א', 'באילו מעגלים הדיודה מוליכה?', [
          { textHe: 'במעגלים 1 ו-4', correct: true, fbHe: why },
          { textHe: 'במעגל 1 בלבד', correct: false, fbHe: 'במעגל 4 הפכו גם את המקור וגם את הדיודה. שני היפוכים מחזירים את האנודה אל ההדק החיובי.' },
          { textHe: 'במעגלים 1 ו-3', correct: false, fbHe: 'במעגל 3 המקור הפוך והדיודה לא: האנודה פונה להדק השלילי. זה ממתח אחורי.' },
          { textHe: 'במעגלים 1, 3 ו-4', correct: false, fbHe: 'במעגל 3 רק המקור הפוך, ולכן הדיודה בממתח אחורי.' }
        ], { whyHe: why }),
        pI(cs[0], 'b', 'ב', 'מה הזרם במעגל 1?', { name: 'I1' }),
        pI(cs[1], 'c', 'ג', 'מה הזרם במעגל 2?', { name: 'I2' }),
        pI(cs[2], 'd', 'ד', 'מה הזרם במעגל 3?', { name: 'I3' }),
        pI(cs[3], 'e', 'ה', 'מה הזרם במעגל 4?', { name: 'I4' })
      ]
    });
  })();

  (function () {
    const c = { E_V: 5, R_ohm: E.resistorForCurrent(5, 0.7, 10), model: 'source', VD_V: 0.7 };
    add({
      id: 'm21-7', sourceHe: 'מפגש 21 · תרגול בכיתה · תרגיל 7', lesson: 21, level: 'ג', topic: 'resistor',
      titleHe: '7. בוחרים נגד',
      textHe: H('רוצים שבדיודה יזרום זרם של 10mA.\nא. איזה נגד צריך לחבר בטור?\nב. מה ההספק שמתפתח בדיודה?'),
      given: giv('E', '5 V', 'VD', '0.7 V', 'ID', '10 mA'),
      figures: [figSeries(c, { hide: { I: true, VD: true, VR: true, R: true }, labels: { R: 'R = ?' } })],
      lab: { mode: 'series', cfg: c, model: 'source' },
      parts: [pRes({ V_V: 5, Vsym: 'E', drops: [{ sym: 'VD', V_V: 0.7 }], I_mA: 10, Isym: 'ID' }, 'a', 'א', 'איזה נגד צריך לחבר בטור?'),
        pPD(c, 'b', 'ב', 'מה ההספק שמתפתח בדיודה?')]
    });
  })();

  (function () {
    const c = { E_V: 6, R_ohm: 2300, model: 'source', VD_V: 0.7, nDiodes: 2 };
    add({
      id: 'm21-8', sourceHe: 'מפגש 21 · תרגול בכיתה · תרגיל 8', lesson: 21, level: 'ג', topic: 'models',
      titleHe: '8. שתי דיודות בטור',
      textHe: H('במעגל שבאיור שתי דיודות זהות בטור, שתיהן בממתח קדמי. על כל דיודה מוליכה נופלים 0.7V.\nחשבו את הזרם במעגל ואת המתח על הנגד.'),
      given: giv('E', '6 V', 'R', '2.3 kΩ', 'VD', '0.7 V'),
      figures: [figSeries(c)],
      lab: { mode: 'series', cfg: c, model: 'source' },
      parts: [pI(c, 'a', 'א', 'מה הזרם במעגל?'), pVR(c, 'b', 'ב', 'מה המתח על הנגד?')]
    });
  })();

  // Worked example B: the operating point from the characteristic
  (function () {
    const c = { E_V: 1.5, R_ohm: 50, model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 };
    add({
      id: 'm21-exB', sourceHe: 'מפגש 21 · דוגמה מודרכת: נקודת העבודה מהאופיין', lesson: 21, level: 'ב', topic: 'op',
      titleHe: 'דוגמה: נקודת העבודה מהאופיין',
      textHe: H('באיור מעגל טורי ולצידו האופיין של הדיודה.\nא. מצאו מהאופיין את מתח הסף ואת ההתנגדות הדינמית.\nב. מצאו את שתי הנקודות של קו העבודה.\nג. שרטטו את קו העבודה על האופיין וקראו את נקודת העבודה.\nד. בדקו את הקריאה בחישוב.'),
      given: giv('E', '1.5 V', 'R', '50 Ω'),
      figures: [figSeries(c, { view: 'symbol' }), figChar(0.6, 10, 0.8, 20, [1.6, 35])],
      lab: { mode: 'series', cfg: c, model: 'sourceR' },
      parts: [pVD0(0.6, 0, 0.8, 20, 'a1', 'א', 'מה מתח הסף?'), pRd(0.6, 0, 0.8, 20, 'a2', 'א', 'מה ההתנגדות הדינמית?'),
        pA(1.5, 50, 'b1', 'ב', 'הנקודה A: מה הזרם שבו הקו חותך את ציר הזרם?'), pB(1.5, 50, 'b2', 'ב', 'הנקודה B: מה המתח שבו הקו חותך את ציר המתח?'),
        pI(c, 'd1', 'ד', 'מה הזרם בנקודת העבודה?'), pVD(c, 'd2', 'ד', 'מה המתח על הדיודה בנקודת העבודה?')]
    });
  })();

  (function () {
    const c = { E_V: 3, R_ohm: 150, model: 'source', VD_V: 0.7 };
    const why = 'משוואת המתחים של המעגל: ' + L('E = ID · R + VD') + ', ומחלצים את הזרם.';
    add({
      id: 'm21-9', sourceHe: 'מפגש 21 · תרגול בכיתה · תרגיל 9', lesson: 21, level: 'א', topic: 'loadline',
      titleHe: '9. שתי הנקודות של הקו',
      textHe: H('למעגל שבאיור:\nא. כתבו את משוואת קו העבודה.\nב. מצאו את נקודות החיתוך של הקו עם ציר הזרם ועם ציר המתח.'),
      given: giv('E', '3 V', 'R', '150 Ω'),
      figures: [figSeries(c)],
      lab: { mode: 'series', cfg: c, model: 'source' },
      parts: [
        mc('a', 'א', 'מהי משוואת קו העבודה?', [
          { textHe: L('ID = (3V - VD) / 150Ω'), correct: true, fbHe: why },
          { textHe: L('ID = (3V - 0.7V) / 150Ω'), correct: false, fbHe: 'זה זרם אחד, לא קו. בקו העבודה ' + T('VD') + ' הוא משתנה: כל מתח אפשרי על הדיודה נותן זרם אחר.' },
          { textHe: L('ID = 3V / 150Ω'), correct: false, fbHe: 'זו רק הנקודה A, שבה ' + L('VD = 0') + '. הקו כולו תלוי ב-' + T('VD') + '.' },
          { textHe: L('ID = (VD - 3V) / 150Ω'), correct: false, fbHe: 'הסימן הפוך: ככל שהמתח על הדיודה גדל, נשאר פחות מתח לנגד והזרם קטן.' }
        ], { whyHe: why }),
        pA(3, 150, 'b1', 'ב', 'מה הזרם בנקודת החיתוך עם ציר הזרם (A)?', { Vth_V: 0.7 }),
        pB(3, 150, 'b2', 'ב', 'מה המתח בנקודת החיתוך עם ציר המתח (B)?', { Vth_V: 0.7 })
      ]
    });
  })();

  (function () {
    const c = E.circuitFromLoadLine(6, 12);
    add({
      id: 'm21-10', sourceHe: 'מפגש 21 · תרגול בכיתה · תרגיל 10', lesson: 21, level: 'א', topic: 'loadline',
      titleHe: '10. מהקו אל המעגל',
      textHe: H('באיור משורטט קו העבודה של מעגל טורי: מקור, נגד ודיודה.\nמצאו מהקו את מתח המקור ואת התנגדות הנגד.'),
      given: [],
      figures: [figLine(6, 12, [7, 14])],
      lab: { mode: 'series', cfg: { E_V: c.E_V, R_ohm: c.R_ohm, model: 'source', VD_V: 0.7 }, model: 'source' },
      parts: [pLineE(6, 12, 'a', 'א', 'מה מתח המקור?'), pLineR(6, 12, 'b', 'ב', 'מה התנגדות הנגד?')]
    });
  })();

  (function () {
    const c = { E_V: 2, R_ohm: 60, model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 };
    const s = E.solveSeries(c);
    add({
      id: 'm21-11', sourceHe: 'מפגש 21 · תרגול בכיתה · תרגיל 11 (לפי שאלת בגרות ישנה)', lesson: 21, level: 'ב', topic: 'op',
      titleHe: '11. אופיין ומעגל',
      textHe: H('באיור האופיין של דיודה, והמעגל שבו היא מחוברת.\nא. מצאו מהאופיין את מתח הסף ואת ההתנגדות הדינמית.\nב. חשבו את נקודת העבודה של הדיודה.\nג. שרטטו את קו העבודה על האופיין, ובדקו שהוא עובר בנקודה שחישבתם.'),
      given: giv('E', '2 V', 'R', '60 Ω'),
      figures: [figSeries(c), figChar(0.6, 10, 0.7, 10, [2.2, 40])],
      lab: { mode: 'series', cfg: c, model: 'sourceR' },
      parts: [pVD0(0.6, 0, 0.7, 10, 'a1', 'א', 'מה מתח הסף?'), pRd(0.6, 0, 0.7, 10, 'a2', 'א', 'מה ההתנגדות הדינמית?'),
        pI(c, 'b1', 'ב', 'מה הזרם בנקודת העבודה?'), pVD(c, 'b2', 'ב', 'מה המתח על הדיודה בנקודת העבודה?'),
        pA(2, 60, 'c', 'ג', 'קו העבודה עובר דרך הנקודה ' + L('2V') + ' שעל ציר המתח. באיזה זרם הוא חותך את ציר הזרם?', { ID_mA: s.ID_mA, Vth_V: 0.6 })]
    });
  })();

  (function () {
    const c = { E_V: 10, R_ohm: 2000, model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 };
    const p1 = pI(c, 'b1', 'ב', 'מה הזרם בנקודת העבודה?');
    const p2 = pVD(c, 'b2', 'ב', 'מה המתח על הדיודה בנקודת העבודה?');
    p1.tolRel = 0.004; p2.tolRel = 0.004;
    add({
      id: 'm21-12', sourceHe: 'מפגש 21 · תרגול בכיתה · תרגיל 12 (מתוך ספר הלימוד, שאלה 5.2)', lesson: 21, level: 'ב', topic: 'op',
      titleHe: '12. מתוך ספר הלימוד',
      textHe: H('באיור מעגל עם דיודה, והאופיין המקורב שלה.\nא. מצאו את מתח הסף ואת ההתנגדות הדינמית.\nב. חשבו את נקודת העבודה של הדיודה.'),
      given: giv('E', '10 V', 'R', '2 kΩ'),
      figures: [figSeries(c), figChar(0.6, 10, 0.7, 10, [1, 12])],
      lab: { mode: 'series', cfg: c, model: 'sourceR' },
      parts: [pVD0(0.6, 0, 0.7, 10, 'a1', 'א', 'מה מתח הסף?'), pRd(0.6, 0, 0.7, 10, 'a2', 'א', 'מה ההתנגדות הדינמית?'), p1, p2]
    });
  })();

  (function () {
    const c = { E_V: 3, R_ohm: 50, model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 };
    const why = 'מתח הסף נשאר ' + L('0.6V') + ', ולכן המתח שנשאר לשני הנגדים גדל מ-' + L('0.9V') + ' ל-' + L('2.4V') + ': יותר מפי שניים.';
    add({
      id: 'm21-13', sourceHe: 'מפגש 21 · תרגול בכיתה · תרגיל 13', lesson: 21, level: 'ג', topic: 'loadline',
      titleHe: '13. מכפילים את המקור',
      textHe: H('בדוגמה שפתרנו המקור היה 1.5V והנגד 50Ω, ונקודת העבודה יצאה 0.75V ו-15mA. מחליפים את המקור במקור של 3V.\nא. מצאו את נקודות החיתוך של קו העבודה החדש.\nב. חשבו את נקודת העבודה החדשה.\nג. המקור הוכפל. האם גם הזרם הוכפל?'),
      given: giv('E', '3 V', 'R', '50 Ω', 'VD0', '0.6 V', 'rd', '10 Ω'),
      figures: [figSeries(c), figChar(0.6, 10, 0.75, 15, [3.2, 65], {})],
      lab: { mode: 'series', cfg: c, model: 'sourceR' },
      parts: [pA(3, 50, 'a1', 'א', 'הנקודה A של הקו החדש: מה הזרם?', { ID_mA: 15 }), pB(3, 50, 'a2', 'א', 'הנקודה B של הקו החדש: מה המתח?', { VD_V: 0.75 }),
        pI(c, 'b1', 'ב', 'מה הזרם בנקודת העבודה החדשה?'), pVD(c, 'b2', 'ב', 'מה המתח על הדיודה בנקודת העבודה החדשה?'),
        mc('c', 'ג', 'המקור הוכפל. האם גם הזרם הוכפל?', [
          { textHe: 'לא - הזרם גדל ביותר מפי שניים', correct: true, fbHe: why },
          { textHe: 'כן - הזרם גדל בדיוק פי שניים', correct: false, fbHe: 'זה היה נכון בלי מתח סף. כאן ' + L('0.6V') + ' נשארים על הדיודה בכל מקרה, ולכן החלק שנשאר לנגדים גדל יותר מפי שניים.' },
          { textHe: 'לא - הזרם גדל בפחות מפי שניים', correct: false, fbHe: 'השוו את התוצאות: ' + L('15mA') + ' מול הזרם החדש שחישבתם.' }
        ], { whyHe: why })]
    });
  })();

  (function () {
    const c = { E_V: 1.5, R_ohm: 100, model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 };
    const why = 'הנקודה B תלויה רק במקור, שלא השתנה. הנקודה A היא ' + L('E / R') + ', והנגד גדל.';
    add({
      id: 'm21-14', sourceHe: 'מפגש 21 · תרגול בכיתה · תרגיל 14', lesson: 21, level: 'ג', topic: 'loadline',
      titleHe: '14. מגדילים את הנגד',
      textHe: H('חוזרים למקור של 1.5V, ומחליפים את הנגד בנגד של 100Ω.\nא. איזו מנקודות החיתוך של קו העבודה זזה, ולאן?\nב. חשבו את נקודת העבודה החדשה.'),
      given: giv('E', '1.5 V', 'R', '100 Ω', 'VD0', '0.6 V', 'rd', '10 Ω'),
      figures: [figSeries(c), figChar(0.6, 10, 0.75, 15, [1.6, 35])],
      lab: { mode: 'series', cfg: c, model: 'sourceR' },
      parts: [
        mc('a1', 'א', 'איזו מנקודות החיתוך זזה, ולאן?', [
          { textHe: 'הנקודה A יורדת על ציר הזרם, והנקודה B נשארת', correct: true, fbHe: why },
          { textHe: 'הנקודה B זזה ימינה, והנקודה A נשארת', correct: false, fbHe: 'B היא מתח המקור, והוא לא השתנה.' },
          { textHe: 'שתי הנקודות זזות, והקו זז במקביל', correct: false, fbHe: 'קו שזז במקביל הוא מה שקורה כשמשנים את המקור. כאן השתנה הנגד, ולכן השיפוע משתנה.' },
          { textHe: 'הנקודה A עולה על ציר הזרם', correct: false, fbHe: 'A היא ' + L('E / R') + ': נגד גדול יותר נותן זרם קטן יותר.' }
        ], { whyHe: why }),
        pA(1.5, 100, 'a2', 'א', 'לאיזה זרם יורדת הנקודה A?', { ID_mA: 15 }),
        pI(c, 'b1', 'ב', 'מה הזרם בנקודת העבודה החדשה?'), pVD(c, 'b2', 'ב', 'מה המתח על הדיודה בנקודת העבודה החדשה?')]
    });
  })();

  // Self practice
  (function () {
    const base = { E_V: 9, R_ohm: 1500, VD_V: 0.7, VD0_V: 0.6, rd_ohm: 50 };
    const m = function (k) { return Object.assign({}, base, { model: k }); };
    add({
      id: 'm21-s1', sourceHe: 'מפגש 21 · תרגול עצמי · ע1', lesson: 21, level: 'א', topic: 'models',
      titleHe: 'ע1. שלושת המודלים בטבלה',
      textHe: H('במעגל שבאיור הדיודה בממתח קדמי.\nחשבו את המתח על הדיודה, את הזרם ואת המתח על הנגד בכל אחד מהמודלים, והשלימו את הטבלה.'),
      given: giv('E', '9 V', 'R', '1.5 kΩ', 'VD במודל 2', '0.7 V', 'VD0 במודל 3', '0.6 V', 'rd במודל 3', '50 Ω'),
      figures: [figSeries(m('source'))],
      lab: { mode: 'series', cfg: m('sourceR'), model: 'sourceR' },
      parts: [pI(m('ideal'), 'a1', 'אידיאלית', 'אידיאלית: מה הזרם?'), pVR(m('ideal'), 'a2', 'אידיאלית', 'אידיאלית: מה המתח על הנגד?'),
        pI(m('source'), 'b1', 'מקור מתח', 'מקור מתח של ' + L('0.7V') + ': מה הזרם?'), pVR(m('source'), 'b2', 'מקור מתח', 'מקור מתח של ' + L('0.7V') + ': מה המתח על הנגד?'),
        pI(m('sourceR'), 'c2', 'מקור ונגד', 'מקור מתח ' + L('0.6V') + ' ונגד ' + L('50Ω') + ': מה הזרם?'),
        pVD(m('sourceR'), 'c1', 'מקור ונגד', 'מקור מתח ונגד: מה המתח על הדיודה?'), pVR(m('sourceR'), 'c3', 'מקור ונגד', 'מקור מתח ונגד: מה המתח על הנגד?')]
    });
  })();

  (function () {
    const c = { E_V: 8, R_ohm: 2000, model: 'sourceR', VD0_V: 0.6, rd_ohm: 40 };
    add({
      id: 'm21-s2', sourceHe: 'מפגש 21 · תרגול עצמי · ע2', lesson: 21, level: 'ב', topic: 'models',
      titleHe: 'ע2. מציירים את מעגל התמורה',
      textHe: H('במעגל שבאיור הדיודה בממתח קדמי. במודל שלה יש מקור מתח פנימי של 0.6V ונגד פנימי של 40Ω.\nא. שרטטו במחברת את מעגל התמורה: המעגל, כשבמקום הדיודה מופיע המודל שלה. סמנו את הפלוס ואת המינוס של המקור הפנימי.\nב. חשבו מתוך מעגל התמורה את הזרם במעגל ואת המתח על הדיודה.'),
      given: giv('E', '8 V', 'R', '2 kΩ', 'VD0', '0.6 V', 'rd', '40 Ω'),
      figures: [figSeries(c)],
      lab: { mode: 'series', cfg: c, model: 'sourceR' },
      parts: [
        reveal('a', 'א', 'שרטטו במחברת את מעגל התמורה, ואז השוו לשרטוט.',
          'במקום הדיודה - מקור מתח ונגד בטור. הפלוס של המקור הפנימי בצד שממנו הזרם נכנס, כך שהוא מחובר נגד המקור של המעגל.',
          { figure: figSeries(c, { view: 'model' }) }),
        pI(c, 'b1', 'ב', 'מה הזרם במעגל?', { tolRel: 0.01 }), pVD(c, 'b2', 'ב', 'מה המתח על הדיודה?')]
    });
  })();

  (function () {
    const base = { E_V: 6, R_ohm: 8000, VD_V: 0.7, VD0_V: 0.6, rd_ohm: 50 };
    const m = function (k) { return Object.assign({}, base, { model: k }); };
    const parts = [pI(m('ideal'), 'a', 'א', 'הדיודה אידיאלית: מה הזרם?'), pI(m('source'), 'b', 'ב', 'מודל מקור מתח של ' + L('0.7V') + ': מה הזרם?'),
      pI(m('sourceR'), 'c1', 'ג', 'מקור מתח של ' + L('0.6V') + ' והתנגדות דינמית של ' + L('50Ω') + ': מה הזרם?'), pVD(m('sourceR'), 'c2', 'ג', 'ובמודל הזה: מה המתח על הדיודה?')];
    parts.forEach(function (p) { p.tolRel = 0.005; });
    add({
      id: 'm21-s3', sourceHe: 'מפגש 21 · תרגול עצמי · ע3 (מתוך ספר הלימוד, שאלה 5.1)', lesson: 21, level: 'א', topic: 'models',
      titleHe: 'ע3. מתוך ספר הלימוד',
      textHe: H('במעגל שבאיור חשבו את נקודת העבודה של הדיודה, כלומר את המתח עליה ואת הזרם דרכה, בשלושה מקרים:\nא. הדיודה אידיאלית.\nב. מודל מקור מתח של 0.7V.\nג. מודל מקור מתח של 0.6V והתנגדות דינמית של 50Ω.'),
      given: giv('E', '6 V', 'R', '8 kΩ'),
      figures: [figSeries(m('source'))],
      lab: { mode: 'series', cfg: m('sourceR'), model: 'sourceR' },
      parts: parts
    });
  })();

  (function () {
    const cs = [
      { E_V: 5, R_ohm: 1000, model: 'source', VD_V: 0.7, sourceReversed: true },
      { E_V: 4, R_ohm: 1000, model: 'source', VD_V: 0.7 },
      { E_V: 10, R_ohm: 2000, model: 'source', VD_V: 0.7, sourceReversed: true, diodeReversed: true },
      { E_V: 0.6, R_ohm: 100, model: 'source', VD_V: 0.7 }
    ];
    const why = 'מעגל 1: המקור הפוך. מעגל 4: המקור קטן ממתח הסף. במעגלים 2 ו-3 האנודה פונה להדק החיובי, והמקור גדול מ-' + L('0.7V') + '.';
    add({
      id: 'm21-s4', sourceHe: 'מפגש 21 · תרגול עצמי · ע4', lesson: 21, level: 'ב', topic: 'state',
      titleHe: 'ע4. מוליכה או לא',
      textHe: H('בארבעת המעגלים שבאיור מתח ההולכה של כל דיודה הוא 0.7V.\nקבעו לכל מעגל אם הדיודה מוליכה, וחשבו את הזרם.'),
      given: giv('VD', '0.7 V'),
      figures: cs.map(function (c, i) { return figSeries(c, { title: '(' + (i + 1) + ')' }, { h: 190, small: true, noState: true }); }),
      lab: { mode: 'series', cfg: cs[2], model: 'source' },
      parts: [
        mc('a', 'א', 'באילו מעגלים הדיודה מוליכה?', [
          { textHe: 'במעגלים 2 ו-3', correct: true, fbHe: why },
          { textHe: 'במעגלים 2, 3 ו-4', correct: false, fbHe: 'במעגל 4 הכיוון נכון, אבל ' + L('0.6V') + ' קטן ממתח הסף.' },
          { textHe: 'במעגל 2 בלבד', correct: false, fbHe: 'במעגל 3 הפכו גם את המקור וגם את הדיודה: שני היפוכים מחזירים ממתח קדמי.' },
          { textHe: 'במעגלים 1, 2 ו-3', correct: false, fbHe: 'במעגל 1 המקור הפוך: האנודה פונה להדק השלילי.' }
        ], { whyHe: why }),
        pI(cs[0], 'b', 'ב', 'מה הזרם במעגל 1?', { name: 'I1' }), pI(cs[1], 'c', 'ג', 'מה הזרם במעגל 2?', { name: 'I2' }),
        pI(cs[2], 'd', 'ד', 'מה הזרם במעגל 3?', { name: 'I3' }), pI(cs[3], 'e', 'ה', 'מה הזרם במעגל 4?', { name: 'I4' })]
    });
  })();

  (function () {
    const c = { E_V: 1, R_ohm: 100, model: 'sourceR', VD0_V: 0.5, rd_ohm: 40 };
    const s = E.solveSeries(c);
    add({
      id: 'm21-s5', sourceHe: 'מפגש 21 · תרגול עצמי · ע5', lesson: 21, level: 'ב', topic: 'op',
      titleHe: 'ע5. קו עבודה ונקודת עבודה',
      textHe: H('באיור מעגל עם דיודה, והאופיין שלה.\nא. מצאו מהאופיין את המודל של הדיודה: את מתח הסף, שהוא המקור הפנימי, ואת הנגד הפנימי, מתוך השיפוע של הקטע המוליך.\nב. מצאו את הנקודות A ו-B של קו העבודה, ושרטטו אותו על האופיין.\nג. קראו מהשרטוט את נקודת העבודה, ובדקו בחישוב.'),
      given: giv('E', '1 V', 'R', '100 Ω'),
      figures: [figSeries(c), figChar(0.5, 40, 0.7, 5, [1.1, 10])],
      lab: { mode: 'series', cfg: c, model: 'sourceR' },
      parts: [pVD0(0.5, 0, 0.7, 5, 'a1', 'א', 'מה מתח הסף?'), pRd(0.5, 0, 0.7, 5, 'a2', 'א', 'מה הנגד הפנימי?'),
        pA(1, 100, 'b1', 'ב', 'הנקודה A: מה הזרם?', { ID_mA: s.ID_mA, Vth_V: 0.5 }), pB(1, 100, 'b2', 'ב', 'הנקודה B: מה המתח?', { VD_V: s.VD_V }),
        pI(c, 'c1', 'ג', 'מה הזרם בנקודת העבודה?'), pVD(c, 'c2', 'ג', 'מה המתח על הדיודה בנקודת העבודה?')]
    });
  })();

  (function () {
    const r = E.circuitFromLoadLine(4, 20);
    const c = { E_V: r.E_V, R_ohm: r.R_ohm, model: 'source', VD_V: 0.7 };
    add({
      id: 'm21-s6', sourceHe: 'מפגש 21 · תרגול עצמי · ע6', lesson: 21, level: 'א', topic: 'loadline',
      titleHe: 'ע6. מהקו אל המעגל',
      textHe: H('באיור משורטט קו העבודה של מעגל טורי עם דיודה.\nא. מצאו את מתח המקור, ומצאו את הנגד החיצוני מתוך השיפוע של הקו.\nב. מתח ההולכה של הדיודה הוא 0.7V. חשבו את הזרם במעגל.'),
      given: [],
      figures: [figLine(4, 20, [4.6, 22])],
      lab: { mode: 'series', cfg: c, model: 'source' },
      parts: [pLineE(4, 20, 'a1', 'א', 'מה מתח המקור?'), pLineR(4, 20, 'a2', 'א', 'מה הנגד החיצוני?'), pI(c, 'b', 'ב', 'מה הזרם במעגל?')]
    });
  })();

  (function () {
    const c = { E_V: 9, R_ohm: 1000, model: 'source', VD_V: 0.7, diodeReversed: true };
    add({
      id: 'm21-s7', sourceHe: 'מפגש 21 · תרגול עצמי · ע7', lesson: 21, level: 'ב', topic: 'state',
      titleHe: 'ע7. מה מודד מד המתח',
      textHe: H('במעגל שבאיור הדיודה הפוכה. מחברים מד מתח פעם על הנגד ופעם על הדיודה.\nמה יראה מד המתח בכל אחת מהמדידות? נמקו.'),
      given: giv('E', '9 V', 'R', '1 kΩ'),
      figures: [figSeries(c, {}, { noState: true })],
      lab: { mode: 'series', cfg: c, model: 'source' },
      parts: [pVR(c, 'a', 'א', 'מה יראה מד המתח על הנגד?'), pVD(c, 'b', 'ב', 'מה יראה מד המתח על הדיודה (בגודלו)?')]
    });
  })();

  // Homework
  (function () {
    const c = { E_V: 5, R_ohm: 1000, model: 'source', VD_V: 0.7 };
    add({
      id: 'm21-h1', sourceHe: 'מפגש 21 · שיעורי בית · ב1', lesson: 21, level: 'א', topic: 'models',
      titleHe: 'ב1. זרם והספק',
      textHe: H('במעגל שבאיור מתח ההולכה של הדיודה 0.7V.\nחשבו את הזרם, את ההספק על הדיודה ואת ההספק על הנגד.'),
      given: giv('E', '5 V', 'R', '1 kΩ', 'VD', '0.7 V'),
      figures: [figSeries(c), figModel(c)],
      lab: { mode: 'series', cfg: c, model: 'source' },
      parts: [pI(c, 'a', 'א', 'מה הזרם?'), pPD(c, 'b', 'ב', 'מה ההספק על הדיודה?'), pPR(c, 'c', 'ג', 'מה ההספק על הנגד?')]
    });
  })();

  (function () {
    const c = { E_V: 9, R_ohm: E.resistorForCurrent(9, 0.7, 20), model: 'source', VD_V: 0.7 };
    add({
      id: 'm21-h2', sourceHe: 'מפגש 21 · שיעורי בית · ב2', lesson: 21, level: 'ג', topic: 'resistor',
      titleHe: 'ב2. בוחרים נגד',
      textHe: H('רוצים שבדיודה יזרום זרם של 20mA.\nאיזה נגד צריך לחבר בטור?'),
      given: giv('E', '9 V', 'VD', '0.7 V', 'ID', '20 mA'),
      figures: [figSeries(c, { hide: { I: true, VD: true, VR: true, R: true }, labels: { R: 'R = ?' } }), figModel(c)],
      lab: { mode: 'series', cfg: c, model: 'source' },
      parts: [pRes({ V_V: 9, Vsym: 'E', drops: [{ sym: 'VD', V_V: 0.7 }], I_mA: 20, Isym: 'ID' }, 'a', 'א', 'איזה נגד צריך לחבר בטור?')]
    });
  })();

  (function () {
    const c = { E_V: 1.2, R_ohm: 25, model: 'sourceR', VD0_V: 0.6, rd_ohm: 5 };
    const s = E.solveSeries(c);
    add({
      id: 'm21-h3', sourceHe: 'מפגש 21 · שיעורי בית · ב3', lesson: 21, level: 'ב', topic: 'op',
      titleHe: 'ב3. אופיין, קו ונקודה',
      textHe: H('באיור מעגל עם דיודה, והאופיין שלה.\nא. מצאו מהאופיין את המקור הפנימי ואת הנגד הפנימי של הדיודה.\nב. מצאו את הנקודות A ו-B של קו העבודה, ושרטטו אותו.\nג. חשבו את נקודת העבודה.'),
      given: giv('E', '1.2 V', 'R', '25 Ω'),
      figures: [figSeries(c), figChar(0.6, 5, 0.75, 30, [1.3, 55])],
      lab: { mode: 'series', cfg: c, model: 'sourceR' },
      parts: [pVD0(0.6, 0, 0.75, 30, 'a1', 'א', 'מה המקור הפנימי (מתח הסף)?'), pRd(0.6, 0, 0.75, 30, 'a2', 'א', 'מה הנגד הפנימי?'),
        pA(1.2, 25, 'b1', 'ב', 'הנקודה A: מה הזרם?', { ID_mA: s.ID_mA, Vth_V: 0.6 }), pB(1.2, 25, 'b2', 'ב', 'הנקודה B: מה המתח?', { VD_V: s.VD_V }),
        pI(c, 'c1', 'ג', 'מה הזרם בנקודת העבודה?'), pVD(c, 'c2', 'ג', 'מה המתח על הדיודה בנקודת העבודה?')]
    });
  })();

  (function () {
    const rows = [[1.5, 50], [3, 50], [1.5, 100], [3, 100]];
    const parts = [];
    rows.forEach(function (r, i) {
      const c = { E_V: r[0], R_ohm: r[1], model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 };
      const s = E.solveSeries(c);
      const tag = L(cV(r[0]) + ', ' + cR(r[1]));
      const lab = 'שורה ' + (i + 1);
      parts.push(pA(r[0], r[1], 'r' + (i + 1) + 'a', lab, tag + ': הנקודה A - מה הזרם?', { ID_mA: s.ID_mA, Vth_V: 0.6 }));
      parts.push(pI(c, 'r' + (i + 1) + 'i', lab, tag + ': מה הזרם ' + T('ID') + '?'));
      parts.push(pVD(c, 'r' + (i + 1) + 'v', lab, tag + ': מה המתח ' + T('VD') + '?'));
    });
    const why = 'הכפלת המקור הגדילה את הזרם מ-' + L('15mA') + ' ל-' + L('40mA') + ', יותר מפי שניים. הכפלת הנגד הקטינה אותו ל-' + L('8.18mA') + ', כמעט פי שניים.';
    parts.push(mc('m', 'סיכום', 'מה משפיע יותר על הזרם: הכפלת המקור או הכפלת הנגד?', [
      { textHe: 'הכפלת המקור: הזרם גדל ביותר מפי שניים', correct: true, fbHe: why },
      { textHe: 'הכפלת הנגד: הזרם קטן ביותר מפי שניים', correct: false, fbHe: 'השוו בטבלה: עם נגד כפול הזרם קטן מ-' + L('15mA') + ' ל-' + L('8.18mA') + ' - פחות מפי שניים.' },
      { textHe: 'שתיהן משפיעות בדיוק באותה מידה', correct: false, fbHe: 'מתח הסף שובר את הסימטריה: הוא לא גדל עם המקור.' }
    ], { whyHe: why }));
    add({
      id: 'm21-h4', sourceHe: 'מפגש 21 · שיעורי בית · ב4', lesson: 21, level: 'ג', topic: 'loadline',
      titleHe: 'ב4. משנים את המעגל',
      textHe: H('לדיודה שבאיור מתח סף של 0.6V והתנגדות דינמית של 10Ω. מחברים אותה, כל פעם, לאחד מארבעת המעגלים שבטבלה.\nהשלימו בטבלה את הנקודות A ו-B של קו העבודה ואת נקודת העבודה. מה משפיע יותר על הזרם: הכפלת המקור או הכפלת הנגד?'),
      given: giv('VD0', '0.6 V', 'rd', '10 Ω', 'מעגל 1', '1.5 V, 50 Ω', 'מעגל 2', '3 V, 50 Ω', 'מעגל 3', '1.5 V, 100 Ω', 'מעגל 4', '3 V, 100 Ω'),
      figures: [figChar(0.6, 10, 0.8, 20, [2, 60]), figModel({ model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 })],
      lab: { mode: 'series', cfg: { E_V: 3, R_ohm: 100, model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 }, model: 'sourceR' },
      parts: parts
    });
  })();

  (function () {
    const r = E.circuitFromLoadLine(2, 20);
    const c = { E_V: r.E_V, R_ohm: r.R_ohm, model: 'sourceR', VD0_V: 0.5, rd_ohm: 25 };
    add({
      id: 'm21-h5', sourceHe: 'מפגש 21 · שיעורי בית · ב5', lesson: 21, level: 'ב', topic: 'op',
      titleHe: 'ב5. שני שיפועים, שני נגדים',
      textHe: H('באיור משורטטים על אותו גרף האופיין של דיודה וקו העבודה של המעגל שבו היא מחוברת.\nא. מצאו מהאופיין את המקור הפנימי ואת הנגד הפנימי של הדיודה.\nב. מצאו מקו העבודה את מתח המקור ואת הנגד החיצוני.\nג. קראו מהגרף את נקודת העבודה, ובדקו בחישוב.'),
      given: [],
      figures: [figIV({ vMax_V: 2.2, iMax_mA: 22, chars: [{ cfg: charCfg(0.5, 25) }], lines: [{ E_V: 2, R_ohm: 100 }],
        points: [{ V_V: 0.75, I_mA: 10, kind: 'dot', project: true, label: '(0.75 V, 10 mA)' }, { V_V: 0, I_mA: 20, kind: 'A', label: '20 mA' }, { V_V: 2, I_mA: 0, kind: 'B', label: '2 V' }] })],
      lab: { mode: 'series', cfg: c, model: 'sourceR' },
      parts: [pVD0(0.5, 0, 0.75, 10, 'a1', 'א', 'מה המקור הפנימי (מתח הסף)?'), pRd(0.5, 0, 0.75, 10, 'a2', 'א', 'מה הנגד הפנימי?'),
        pLineE(2, 20, 'b1', 'ב', 'מה מתח המקור?'), pLineR(2, 20, 'b2', 'ב', 'מה הנגד החיצוני?'),
        pI(c, 'c1', 'ג', 'מה הזרם בנקודת העבודה?'), pVD(c, 'c2', 'ג', 'מה המתח על הדיודה בנקודת העבודה?')]
    });
  })();

  // Challenge: two different diodes in parallel
  (function () {
    const cfg = { E_V: 2, R_ohm: 1000, d1: { VD0_V: 0.5, rd_ohm: 40 }, d2: { VD0_V: 0.6, rd_ohm: 20 } };
    const p = E.solveParallelPair(cfg);
    const one = { E_V: 2, R_ohm: 1000, model: 'sourceR', VD0_V: 0.5, rd_ohm: 40 };
    const why = 'המתח המשותף ' + L(E.fmtV(p.V_V)) + ' קטן ממתח הסף של הדיודה השנייה, ' + L('0.6V') + '.';
    const pI1 = pI(one, 'b', 'ב', 'מה הזרם בדיודה הראשונה?', { name: 'ID1' });
    const pV = pVD(one, 'c', 'ג', 'מה המתח על הדיודות (המשותף לשתיהן)?');
    pI1.hints.unshift('מניחים שרק הדיודה הראשונה מוליכה, כי מתח הסף שלה נמוך יותר. אז המעגל הוא מקור, נגד ודיודה אחת במודל מקור המתח והנגד.');
    pI1.hints = pI1.hints.slice(0, 2);
    const off = num('d', 'ד', 'מה הזרם בדיודה השנייה?', {
      unit: 'mA', expected: p.I_mA[1],
      solution: [blk('בדיקת ההנחה', ['VD = ' + E.fmtV(p.V_V) + ' < 0.6V', 'ID2 = 0 mA'], why + ' ההנחה נכונה: הדיודה השנייה אינה מוליכה.')],
      hints: ['השוו את המתח המשותף למתח הסף של הדיודה השנייה.'],
      traps: [{ value: p.I_mA[0], msgHe: 'זה הזרם בדיודה הראשונה. השנייה מקבלת את אותו מתח, והוא קטן ממתח הסף שלה.' },
        { value: E.solveSeries({ E_V: 2, R_ohm: 1000, model: 'sourceR', VD0_V: 0.6, rd_ohm: 20 }).ID_mA, msgHe: 'חישבתם את הדיודה השנייה לבד, כאילו הראשונה לא קיימת. שתיהן במקביל, ולכן המתח עליהן משותף.' }],
      whyHe: why
    });
    add({
      id: 'm21-h6', sourceHe: 'מפגש 21 · שיעורי בית · ב6 (אתגר, מתוך החומר הקיים של המגמה, תרגיל 5)', lesson: 21, level: 'ג', topic: 'op',
      titleHe: 'ב6. אתגר: שתי דיודות במקביל',
      textHe: H('במעגל שבאיור שתי דיודות שונות מחוברות במקביל. האופיין של כל אחת מהן נתון באיור.\nחשבו את הזרם ואת המתח של כל אחת מהדיודות.\nרמז: בדקו קודם אם שתיהן מוליכות.'),
      given: giv('E', '2 V', 'R', '1 kΩ', 'D1, D2', 'במקביל'),
      figures: [figIV({ vMax_V: 1, iMax_mA: 12, chars: [{ cfg: charCfg(0.5, 40), label: 'D1' }, { cfg: charCfg(0.6, 20), label: 'D2', dash: [6, 4] }],
        points: [{ V_V: 0.7, I_mA: 5, kind: 'dot', project: true, label: '(0.7 V, 5 mA)' }, { V_V: 0.8, I_mA: 10, kind: 'dot', project: true, label: '(0.8 V, 10 mA)' }] })],
      lab: { mode: 'series', cfg: one, model: 'sourceR' },
      parts: [
        mc('a', 'א', 'האם שתי הדיודות מוליכות?', [
          { textHe: 'רק הראשונה, שמתח הסף שלה נמוך יותר', correct: true, fbHe: why },
          { textHe: 'שתיהן מוליכות', correct: false, fbHe: 'חשבו את המתח המשותף כשרק הראשונה מוליכה. הוא נשאר מתחת ל-' + L('0.6V') + '.' },
          { textHe: 'רק השנייה, שההתנגדות הדינמית שלה קטנה יותר', correct: false, fbHe: 'מה שקובע מי מתחילה להוליך הוא מתח הסף, לא ההתנגדות הדינמית.' },
          { textHe: 'אף אחת מהן', correct: false, fbHe: 'המקור ' + L('2V') + ' גדול ממתח הסף של הראשונה.' }
        ], { whyHe: why }), pI1, pV, off]
    });
  })();

  // ---------------------------------------------------------------------------------------------
  // The curated exercises - meeting 22
  // ---------------------------------------------------------------------------------------------
  (function () {
    const cfg = { V_V: 5, VLED_V: 1.5, R_ohm: 200, extraDrop_V: 0.2 };
    add({
      id: 'm22-x1', sourceHe: 'בגרות 815381, קיץ 2024, שאלה 3, סעיף א\'', lesson: 22, level: 'ב', topic: 'exam',
      titleHe: 'בגרות 2024, שאלה 3, סעיף א\'',
      textHe: H('באיור מעגל של מתג טרנזיסטורי. את הטרנזיסטור נלמד ביחידה הבאה; כאן מספיק לדעת שבמצב רוויה הוא מתנהג כמו מתג סגור, שנשאר עליו מתח קטן של 0.2V. חשבו את הזרם העובר בנורית.'),
      given: giv('VCC', '5 V', 'VLED', '1.5 V', 'R', '0.2 kΩ', 'VCE(sat)', '0.2 V'),
      figures: [figLed({ kind: 'switch', V_V: 5, VLED_V: 1.5, R_ohm: 200, extraDrop_V: 0.2, switchOpen: false })],
      lab: { mode: 'led', cfg: cfg },
      parts: [pLedI(cfg, 'a', 'א', 'מה הזרם העובר בנורית?', { Vsym: 'VCC', Isym: 'ILED', VSsym: 'VCE(sat)' })]
    });
  })();

  (function () {
    const base = { VLED_V: 2, R5_ohm: 200, R6_ohm: 100 };
    const pos = Object.assign({ Vo_V: 5 }, base), neg = Object.assign({ Vo_V: -4 }, base);
    add({
      id: 'm22-x2', sourceHe: 'בגרות 815381, קיץ 2024, שאלה 4, סעיפים ב\' ו-ג\'', lesson: 22, level: 'ב', topic: 'exam',
      titleHe: 'בגרות 2024, שאלה 4, סעיפים ב\' ו-ג\'',
      textHe: H('באיור מגבר שרת, ובמוצא שלו שתי נוריות. את מגבר השרת נלמד בסוף השנה; מהחישוב שלו מתקבל שמתח המוצא הוא 5V. קבעו איזו משתי הנוריות דולקת, וחשבו את הזרם שזורם דרכה.\nבסעיף ג\' של אותה שאלה מקצרים נגד, ומתח המוצא הופך למינוס 4V.'),
      given: giv('Vo', '5 V, ואחר כך -4 V', 'VLED1 = VLED2', '2 V', 'R5', '0.2 kΩ', 'R6', '0.1 kΩ'),
      figures: [figLed({ kind: 'pair', Vo_V: 0, VLED_V: 2, R5_ohm: 200, R6_ohm: 100 }, { hide: { V: true, I: true, VR: true, state: true } })],
      lab: { mode: 'led', cfg: { kind: 'pair', Vo_V: 5, VLED_V: 2, R5_ohm: 200, R6_ohm: 100 } },
      parts: [pPairLit(pos, 'b1', 'ב', 'מתח המוצא ' + L('5V') + ': איזו נורית דולקת?'), pPairI(pos, 'b2', 'ב', 'מה הזרם בנורית שדולקת?'),
        pPairLit(neg, 'c1', 'ג', 'מתח המוצא ' + L('-4V') + ': איזו נורית דולקת?'), pPairI(neg, 'c2', 'ג', 'מה הזרם בנורית שדולקת עכשיו?')]
    });
  })();

  (function () {
    const cfg = { V_V: 6, VLED_V: 1.5, R_ohm: 500 };
    add({
      id: 'm22-x3', sourceHe: 'בגרות 815381, קיץ 2023, שאלה 4, סעיף ג\'', lesson: 22, level: 'ב', topic: 'exam',
      titleHe: 'בגרות 2023, שאלה 4, סעיף ג\'',
      textHe: H('במוצא של מגבר השרת מחוברים נורית ונגד בטור. כשהנורית דולקת, מתח המוצא של מגבר השרת שווה למתח הספק, 6V. חשבו את זרם המוצא של מגבר השרת.'),
      given: giv('VCC', '6 V', 'VLED', '1.5 V', 'R3', '500 Ω'),
      figures: [figLed({ kind: 'output', V_V: 6, VLED_V: 1.5, R_ohm: 500, label: 'Vo', rName: 'R3' })],
      lab: { mode: 'led', cfg: cfg },
      parts: [pLedI(cfg, 'a', 'א', 'מה זרם המוצא של מגבר השרת?', { Vsym: 'VCC', Rsym: 'R3', Isym: 'Io' })]
    });
  })();

  (function () {
    const R = E.ledResistor({ V_V: 4, VLED_V: 1.2, I_mA: 10 });
    add({
      id: 'm22-1', sourceHe: 'מפגש 22 · תרגול בכיתה · תרגיל 1', lesson: 22, level: 'א', topic: 'led',
      titleHe: '1. נגד הגבלה',
      textHe: H('במעגל שבאיור רוצים שבנורית יזרום זרם של 10mA.\nחשבו את התנגדות הנגד.'),
      given: giv('E', '4 V', 'VLED', '1.2 V', 'I', '10 mA'),
      figures: [figLed({ kind: 'loop', V_V: 4, VLED_V: 1.2, R_ohm: R, nLeds: 1 }, { hide: { I: true, VR: true, R: true } }),
        { fn: 'drawModelInside', cfg: { model: 'source', VD_V: 1.2, conducting: true }, opts: { showValues: true, name: 'LED' }, h: 120 }],
      lab: { mode: 'led', cfg: { V_V: 4, VLED_V: 1.2, R_ohm: R } },
      parts: [pLedR({ V_V: 4, VLED_V: 1.2, I_mA: 10 }, 'a', 'א', 'מה התנגדות הנגד?')]
    });
  })();

  (function () {
    const cfg = { V_V: 5, VLED_V: 2, R_ohm: 150 };
    add({
      id: 'm22-2', sourceHe: 'מפגש 22 · תרגול בכיתה · תרגיל 2', lesson: 22, level: 'א', topic: 'led',
      titleHe: '2. הזרם בנורית',
      textHe: H('במעגל שבאיור מתח ההולכה של הנורית הוא 2V.\nחשבו את הזרם בנורית ואת המתח על הנגד.'),
      given: giv('E', '5 V', 'R', '150 Ω', 'VLED', '2 V'),
      figures: [figLed({ kind: 'loop', V_V: 5, VLED_V: 2, R_ohm: 150, nLeds: 1 }),
        { fn: 'drawModelInside', cfg: { model: 'source', VD_V: 2, conducting: true }, opts: { showValues: true, name: 'LED' }, h: 120 }],
      lab: { mode: 'led', cfg: cfg },
      parts: [pLedI(cfg, 'a', 'א', 'מה הזרם בנורית?'), pLedVR(cfg, 'b', 'ב', 'מה המתח על הנגד?')]
    });
  })();

  (function () {
    const R = E.ledResistor({ V_V: 9, VLED_V: 2, I_mA: 10, nLeds: 2 });
    add({
      id: 'm22-3', sourceHe: 'מפגש 22 · תרגול בכיתה · תרגיל 3', lesson: 22, level: 'א', topic: 'led',
      titleHe: '3. שתי נוריות בטור',
      textHe: H('במעגל שבאיור שתי נוריות זהות בטור. מתח ההולכה של כל נורית הוא 2V, ורוצים זרם של 10mA.\nחשבו את התנגדות הנגד.'),
      given: giv('E', '9 V', 'VLED', '2 V', 'I', '10 mA'),
      figures: [figLed({ kind: 'loop', V_V: 9, VLED_V: 2, R_ohm: R, nLeds: 2 }, { hide: { I: true, VR: true, R: true } })],
      lab: { mode: 'led', cfg: { V_V: 9, VLED_V: 2, R_ohm: R, nLeds: 2 } },
      parts: [pLedR({ V_V: 9, VLED_V: 2, I_mA: 10, nLeds: 2 }, 'a', 'א', 'מה התנגדות הנגד?')]
    });
  })();

  (function () {
    const on = { V_V: 6, VLED_V: 1.5, R_ohm: 1000 }, off = { V_V: 0, VLED_V: 1.5, R_ohm: 1000 };
    add({
      id: 'm22-4', sourceHe: 'מפגש 22 · תרגול בכיתה · תרגיל 4', lesson: 22, level: 'ב', topic: 'led',
      titleHe: '4. במוצא של משווה',
      textHe: H('המוצא של משווה מחובר לנורית דרך נגד, כמו באיור. מתח ההולכה של הנורית הוא 1.5V. מתח המוצא של המשווה יכול להיות 6V או 0V.\nא. חשבו את הזרם בנורית כשמתח המוצא 6V.\nב. מה מצב הנורית כשמתח המוצא 0V?'),
      given: giv('Vo', '6 V או 0 V', 'VLED', '1.5 V', 'R', '1 kΩ'),
      figures: [figLed({ kind: 'output', V_V: 0, VLED_V: 1.5, R_ohm: 1000, label: 'Vo' }, { hide: { V: true, I: true, VR: true, state: true } })],
      lab: { mode: 'led', cfg: on },
      parts: [pLedI(on, 'a', 'א', 'מתח המוצא ' + L('6V') + ': מה הזרם בנורית?', { Vsym: 'E' }),
        pLedState(off, 'b', 'ב', 'מתח המוצא ' + L('0V') + ': מה מצב הנורית?')]
    });
  })();

  (function () {
    const base = { VLED_V: 1.8, R5_ohm: 300, R6_ohm: 200 };
    const a = Object.assign({ Vo_V: 6 }, base), b = Object.assign({ Vo_V: -6 }, base), c = Object.assign({ Vo_V: 1 }, base);
    add({
      id: 'm22-5', sourceHe: 'מפגש 22 · תרגול בכיתה · תרגיל 5 (אותו מבנה כמו בבגרות 2024 שאלה 4)', lesson: 22, level: 'ב', topic: 'exam',
      titleHe: '5. שתי נוריות במוצא',
      textHe: H('במעגל שבאיור שתי נוריות, ומתח ההולכה של כל אחת מהן 1.8V.\nקבעו איזו נורית דולקת וחשבו את הזרם דרכה, בכל אחד מהמקרים:\nא. מתח המוצא 6V.\nב. מתח המוצא מינוס 6V.\nג. מתח המוצא 1V.'),
      given: giv('VLED', '1.8 V', 'R5', '0.3 kΩ', 'R6', '0.2 kΩ'),
      figures: [figLed({ kind: 'pair', Vo_V: 0, VLED_V: 1.8, R5_ohm: 300, R6_ohm: 200 }, { hide: { V: true, I: true, VR: true, state: true } })],
      lab: { mode: 'led', cfg: { kind: 'pair', Vo_V: 6, VLED_V: 1.8, R5_ohm: 300, R6_ohm: 200 } },
      parts: [pPairLit(a, 'a1', 'א', L('Vo = 6V') + ': איזו נורית דולקת?'), pPairI(a, 'a2', 'א', 'מה הזרם דרכה?'),
        pPairLit(b, 'b1', 'ב', L('Vo = -6V') + ': איזו נורית דולקת?'), pPairI(b, 'b2', 'ב', 'מה הזרם דרכה?'),
        pPairLit(c, 'c', 'ג', L('Vo = 1V') + ': איזו נורית דולקת?')]
    });
  })();

  (function () {
    const o = { VLED_V: 1.5, Imax_mA: 20, R_ohm: 500 };
    add({
      id: 'm22-6', sourceHe: 'מפגש 22 · תרגול בכיתה · תרגיל 6', lesson: 22, level: 'ב', topic: 'led',
      titleHe: '6. תחום המתחים',
      textHe: H('במעגל שבאיור מתח ההולכה של הנורית 1.5V, והזרם המרבי המותר בה הוא 20mA.\nא. לאילו ערכים של מתח המוצא הנורית דולקת?\nב. מה המתח המרבי שמותר במוצא בלי לפגוע בנורית?'),
      given: giv('VLED', '1.5 V', 'Imax', '20 mA', 'R', '0.5 kΩ'),
      figures: [figLed({ kind: 'output', V_V: 0, VLED_V: 1.5, R_ohm: 500, label: 'Vo' }, { hide: { V: true, I: true, VR: true, state: true } })],
      lab: { mode: 'led', cfg: { V_V: 6, VLED_V: 1.5, R_ohm: 500, Imax_mA: 20 } },
      parts: [pRange(1.5, null, 'a', 'א', 'לאילו ערכים של מתח המוצא הנורית דולקת?'), pVmax(o, 'b', 'ב', 'מה המתח המרבי שמותר במוצא?')]
    });
  })();

  (function () {
    const cfg = { V_V: 9, VLED_V: 2, R_ohm: 500, extraDrop_V: 0.2 };
    add({
      id: 'm22-7', sourceHe: 'מפגש 22 · תרגול בכיתה · תרגיל 7 (אותו מבנה כמו בבגרות 2024 שאלה 3)', lesson: 22, level: 'ג', topic: 'exam',
      titleHe: '7. נורית בענף של מתג',
      textHe: H('בענף שבאיור נורית, נגד ומתג סגור. מתח ההולכה של הנורית 2V, ועל המתג הסגור נשאר מתח של 0.2V.\nא. חשבו את הזרם בנורית.\nב. פותחים את המתג. מה הזרם בנורית עכשיו?'),
      given: giv('VCC', '9 V', 'VLED', '2 V', 'R', '0.5 kΩ', 'VS', '0.2 V'),
      figures: [figLed({ kind: 'switch', V_V: 9, VLED_V: 2, R_ohm: 500, extraDrop_V: 0.2, switchOpen: false })],
      lab: { mode: 'led', cfg: cfg },
      parts: [pLedI(cfg, 'a', 'א', 'מה הזרם בנורית?', { Vsym: 'VCC' }), pLedI(Object.assign({ switchOpen: true }, cfg), 'b', 'ב', 'המתג פתוח: מה הזרם בנורית?')]
    });
  })();

  (function () {
    const o = { VCC_V: 10, VD_V: 0.7, I_mA: 5, RC_ohm: 1000 };
    add({
      id: 'm22-8', sourceHe: 'מפגש 22 · תרגול בכיתה · תרגיל 8 (אותו מבנה כמו בבגרות 2025 שאלה 3)', lesson: 22, level: 'ג', topic: 'exam',
      titleHe: '8. מתח בנקודה מתחת לדיודה',
      textHe: H('בענף שבאיור זורם זרם של 5mA, ומתח ההולכה של הדיודה 0.7V.\nחשבו את המתח בנקודה Y ביחס לאדמה.'),
      given: giv('VCC', '10 V', 'VD', '0.7 V', 'RC', '1 kΩ', 'I', '5 mA'),
      figures: [figLed({ kind: 'collector', VCC_V: 10, VD_V: 0.7, RC_ohm: 1000, I_mA: 5 }, { hide: { VY: true } })],
      lab: null,
      parts: [pNodeY(o, 'a', 'א', 'מה המתח בנקודה Y ביחס לאדמה?')]
    });
  })();

  // The summary example: two LEDs and a characteristic
  (function () {
    const m = E.modelFromTwoPoints(1.2, 0, 1.5, 12);
    const vled = m.VD0_V + 10 / 1000 * m.rd_ohm;
    const R = E.ledResistor({ V_V: 9, VLED_V: vled, I_mA: 10, nLeds: 2 });
    const one = { E_V: 9, R_ohm: R, model: 'sourceR', VD0_V: m.VD0_V, rd_ohm: m.rd_ohm };
    const roleAnswer = 'הנגד מגביל את הזרם. בלעדיו כל המתח שמעל מתח ההולכה היה נופל על ההתנגדות הדינמית הקטנה של הנוריות, והזרם היה שורף אותן.';
    add({
      id: 'm22-sum', sourceHe: 'מפגש 22 · דוגמה מסכמת: שתי נוריות ואופיין', lesson: 22, level: 'ג', topic: 'led',
      titleHe: 'דוגמה מסכמת: שתי נוריות ואופיין',
      textHe: H('במעגל שבאיור שתי נוריות זהות בטור, והאופיין של כל אחת מהן נתון.\nא. מה תפקיד הנגד במעגל?\nב. רוצים זרם של 10mA. מצאו מהאופיין את המתח על כל נורית, וחשבו את הנגד.\nג. מוציאים נורית אחת ומשאירים את אותו נגד. חשבו את הזרם החדש.'),
      given: giv('E', '9 V', 'I', '10 mA'),
      figures: [figLed({ kind: 'loop', V_V: 9, VLED_V: vled, R_ohm: R, nLeds: 2 }, { hide: { I: true, VR: true, R: true, VLED: true } }),
        figChar(1.2, 25, 1.5, 12, [2, 16], { xLabel: 'VLED [V]', yLabel: 'I [mA]' })],
      lab: { mode: 'led', cfg: { V_V: 9, VLED_V: vled, R_ohm: R, nLeds: 2 } },
      parts: [
        mc('a', 'א', 'מה תפקיד הנגד במעגל?', [
          { textHe: 'הוא מגביל את הזרם, כדי שהנוריות לא יישרפו', correct: true, fbHe: roleAnswer },
          { textHe: 'הוא מוריד את המתח על הנוריות למתח ההולכה', correct: false, fbHe: 'המתח על נורית מוליכה כמעט קבוע בכל מקרה. מה שהנגד קובע הוא הזרם.' },
          { textHe: 'הוא מגן על המקור מפני קצר', correct: false, fbHe: 'גם זה קורה, אבל התפקיד שלו כאן הוא לקבוע את הזרם בנוריות.' },
          { textHe: 'אין לו תפקיד - אפשר לחבר בלעדיו', correct: false, fbHe: 'בלי נגד, מעל מתח ההולכה הזרם עולה בתלילות והנוריות נשרפות.' }
        ], { whyHe: roleAnswer }),
        pVD0(1.2, 0, 1.5, 12, 'b1', 'ב', 'מהאופיין: מה מתח הסף של נורית?'), pRd(1.2, 0, 1.5, 12, 'b2', 'ב', 'מה ההתנגדות הדינמית של נורית?'),
        pVledChar(m.VD0_V, m.rd_ohm, 10, 'b3', 'ב', 'מה המתח על כל נורית בזרם של ' + L('10mA') + '?'),
        pLedR({ V_V: 9, VLED_V: vled, I_mA: 10, nLeds: 2 }, 'b4', 'ב', 'מה הנגד?'),
        pI(one, 'c1', 'ג', 'נורית אחת עם אותו נגד: מה הזרם החדש?'), pVD(one, 'c2', 'ג', 'ומה המתח על הנורית עכשיו?')]
    });
  })();

  (function () {
    const c = { E_V: 2.4, R_ohm: 120, model: 'source', VD_V: 0.7 };
    const s = E.solveSeries(c);
    add({
      id: 'm22-9', sourceHe: 'מפגש 22 · תרגול מסכם · תרגיל 9', lesson: 22, level: 'ב', topic: 'op',
      titleHe: '9. קו עבודה ונקודת עבודה',
      textHe: H('במעגל שבאיור מתח ההולכה של הדיודה 0.7V.\nא. מצאו את שתי נקודות החיתוך של קו העבודה.\nב. חשבו את נקודת העבודה של הדיודה.'),
      given: giv('E', '2.4 V', 'R', '120 Ω', 'VD', '0.7 V'),
      figures: [figSeries(c)],
      lab: { mode: 'series', cfg: c, model: 'source' },
      parts: [pA(2.4, 120, 'a1', 'א', 'הנקודה A: מה הזרם?', { Vth_V: 0.7, ID_mA: s.ID_mA }), pB(2.4, 120, 'a2', 'א', 'הנקודה B: מה המתח?', { Vth_V: 0.7 }),
        pI(c, 'b', 'ב', 'מה הזרם בנקודת העבודה?')]
    });
  })();

  (function () {
    const r = E.circuitFromLoadLine(5, 25);
    const cfg = { V_V: 5, VLED_V: 1.8, R_ohm: r.R_ohm };
    add({
      id: 'm22-10', sourceHe: 'מפגש 22 · תרגול מסכם · תרגיל 10', lesson: 22, level: 'א', topic: 'loadline',
      titleHe: '10. מהקו אל הנורית',
      textHe: H('באיור משורטט קו העבודה של מעגל טורי: מקור, נגד ונורית.\nא. מצאו את מתח המקור ואת הנגד.\nב. מתח ההולכה של הנורית 1.8V. חשבו את הזרם בנורית.'),
      given: [],
      figures: [figLine(5, 25, [5.8, 30], { xLabel: 'VLED [V]', yLabel: 'I [mA]' })],
      lab: { mode: 'led', cfg: cfg },
      parts: [pLineE(5, 25, 'a1', 'א', 'מה מתח המקור?'), pLineR(5, 25, 'a2', 'א', 'מה הנגד?'), pLedI(cfg, 'b', 'ב', 'מה הזרם בנורית?')]
    });
  })();

  (function () {
    const cfg = { V_V: 12, VLED_V: 2, R_ohm: 1000 };
    add({
      id: 'm22-11', sourceHe: 'מפגש 22 · תרגול מסכם · תרגיל 11 (אותו עיקרון כמו בבגרות 2023 שאלה 4)', lesson: 22, level: 'ב', topic: 'exam',
      titleHe: '11. במוצא של מגבר שרת',
      textHe: H('המוצא של מגבר שרת מחובר לנורית ולנגד בטור, כמו באיור. כשהנורית דולקת, מתח המוצא של המגבר הוא 12V. מתח ההולכה של הנורית 2V.\nחשבו את זרם המוצא של המגבר ואת המתח על הנגד.'),
      given: giv('Vo', '12 V', 'VLED', '2 V', 'R3', '1 kΩ'),
      figures: [figLed({ kind: 'output', V_V: 12, VLED_V: 2, R_ohm: 1000, label: 'Vo', rName: 'R3' })],
      lab: { mode: 'led', cfg: cfg },
      parts: [pLedI(cfg, 'a', 'א', 'מה זרם המוצא של המגבר?', { Rsym: 'R3', Isym: 'Io' }), pLedVR(cfg, 'b', 'ב', 'מה המתח על הנגד?', { Rsym: 'R3', Isym: 'Io' })]
    });
  })();

  (function () {
    const red = { V_V: 5, VLED_V: 1.8, R_ohm: 160 }, blue = { V_V: 5, VLED_V: 3, R_ohm: 160 };
    const why = 'מתח ההולכה של הכחולה גבוה יותר, ולכן נשאר פחות מתח לנגד והזרם קטן: בקירוב היא תאיר חלש יותר.';
    add({
      id: 'm22-12', sourceHe: 'מפגש 22 · תרגול מסכם · תרגיל 12', lesson: 22, level: 'ב', topic: 'led',
      titleHe: '12. מחליפים נורית',
      textHe: H('במעגל שבאיור נורית אדומה, שמתח ההולכה שלה 1.8V. מחליפים אותה בנורית כחולה, שמתח ההולכה שלה 3V, בלי להחליף את הנגד.\nחשבו את הזרם לפני ההחלפה ואחריה. האם הנורית הכחולה תאיר חזק יותר או חלש יותר?'),
      given: giv('E', '5 V', 'R', '160 Ω', 'VLED אדומה', '1.8 V', 'VLED כחולה', '3 V'),
      figures: [figLed({ kind: 'loop', V_V: 5, VLED_V: 1.8, R_ohm: 160, nLeds: 1 }, { ledColor: '#ef4444' })],
      lab: { mode: 'led', cfg: red },
      parts: [pLedI(red, 'a', 'א', 'הנורית האדומה: מה הזרם?', { Isym: 'I1' }), pLedI(blue, 'b', 'ב', 'הנורית הכחולה: מה הזרם?', { Isym: 'I2' }),
        mc('c', 'ג', 'האם הנורית הכחולה תאיר חזק יותר או חלש יותר?', [
          { textHe: 'חלש יותר - הזרם קטן', correct: true, fbHe: why },
          { textHe: 'חזק יותר - מתח ההולכה שלה גבוה יותר', correct: false, fbHe: 'מתח הולכה גבוה יותר משאיר פחות מתח לנגד, ולכן הזרם קטן.' },
          { textHe: 'אותו דבר - הנגד לא השתנה', correct: false, fbHe: 'הנגד אותו נגד, אבל המתח שנשאר עליו קטן. השוו את שני הזרמים שחישבתם.' }
        ], { whyHe: why })]
    });
  })();

  // Optional: the zener regulator
  (function () {
    const cfg = { E_V: 10, R_ohm: 5, RL_ohm: 8, VZ_V: 5, IZmax_mA: 1500 };
    const r = E.zenerLoadForIz({ E_V: 10, R_ohm: 5, VZ_V: 5, IZ_mA: 750 });
    const open = { E_V: 10, R_ohm: 5, RL_ohm: Infinity, VZ_V: 5, IZmax_mA: 1500 };
    const zo = E.solveZener(open);
    const pVo = num('a', 'א', 'מה המתח המיוצב על העומס?', {
      unit: 'V', expected: E.solveZener(cfg).Vo_V, solution: E.deriveZener(cfg).slice(0, 1).concat([blk('המתח המיוצב', ['Vo = VZ', '= 5 V'])]),
      hints: ['קודם בודקים שהזנר מוליך: המתח על העומס בלי הזנר גדול ממתח הזנר?', 'כשהזנר מוליך הוא מחזיק את המוצא על מתח הזנר.'],
      traps: [{ value: E.solveZener(cfg).VoOpen_V, msgHe: 'זה המתח בלי הזנר. הוא גדול ממתח הזנר, ולכן הזנר מוליך ומחזיק את המוצא על ' + T('VZ') + '.' },
        { value: 10, msgHe: 'זה מתח המקור. על הנגד הטורי נופל חלק ממנו.' }],
      whyHe: 'הזנר מוליך ומחזיק את המוצא על מתח הזנר.'
    });
    const rlLines = [['IL = I - IZ', '= ' + cI(r.I_mA) + ' - ' + cI(750), '= ' + E.fmtI(r.IL_mA)], ['RL = VZ / IL', '= 5V / ' + cI(r.IL_mA), '= ' + E.fmtR(r.RL_ohm)]];
    const pRL = num('c', 'ג', 'מה התנגדות העומס כשהזרם בזנר ' + L('0.75A') + '?', {
      unit: 'Ω', expected: r.RL_ohm, solution: [blk('הזרם בעומס', rlLines[0]), blk('העומס', rlLines[1])],
      hints: ['הזרם בנגד הטורי לא תלוי בעומס. מה שלא עובר בזנר עובר בעומס: ' + L('IL = I - IZ'), 'ואז חוק אום על העומס: ' + L('RL = VZ / IL')],
      traps: [{ value: 5 / 0.75, msgHe: 'חילקתם את מתח הזנר בזרם הזנר. העומס מקבל את הזרם שנשאר: ' + L('IL = I - IZ') + '.' },
        { value: 5 / 1.75, msgHe: 'חיברתם את הזרמים. הזרם בעומס הוא ההפרש: ' + L('IL = I - IZ') + '.' }],
      whyHe: 'הזרם שנשאר לעומס, ' + L(E.fmtI(r.IL_mA)) + ', ומתח הזנר עליו.'
    });
    const why = 'בלי עומס כל הזרם, ' + L(E.fmtI(zo.IZ_mA)) + ', עובר בזנר. הוא קטן מהזרם המרבי ' + L('1.5A') + ', ולכן לא ייגרם נזק.';
    add({
      id: 'm22-z13', sourceHe: 'שאלון 815201, קיץ 2013, שאלה 3 (רשות)', lesson: 22, level: 'ג', topic: 'zener', optional: true,
      titleHe: 'רשות - בגרות 2013, שאלה 3: מייצב זנר',
      textHe: H('באיור מעגל לייצוב המתח על נגד עומס משתנה, ואופיין אידיאלי של דיודת הזנר.\nא. מה המתח המיוצב על העומס?\nב. חשבו את הזרם בנגד הטורי ואת הזרם בזנר, כשהעומס הוא 8Ω.\nג. מה התנגדות העומס כשהזרם בזנר הוא 0.75A?\nד. מנתקים את העומס. מה הזרם בזנר, והאם ייגרם לו נזק?'),
      given: giv('E', '10 V', 'R', '5 Ω', 'VZ', '5 V', 'IZ max', '1.5 A'),
      figures: [figZener(cfg), { fn: 'drawZenerCharacteristic', spec: { VZ_V: 5, IZmax_mA: 1500 }, opts: {}, h: 200 }],
      lab: { mode: 'zener', cfg: cfg },
      parts: [pVo, pZI(cfg, 'b1', 'ב', 'העומס ' + L('8Ω') + ': מה הזרם בנגד הטורי?', 'A'), pZIL(cfg, 'b2', 'ב', 'מה הזרם בעומס?', 'A'),
        pZIZ(cfg, 'b3', 'ב', 'מה הזרם בזנר?', 'A'), pRL,
        relabel(pZIZ(open, 'd1', 'ד', '', 'A'), 'd1', 'ד', 'העומס מנותק: מה הזרם בזנר?'),
        mc('d2', 'ד', 'האם ייגרם לזנר נזק?', [
          { textHe: 'לא - הזרם קטן מהזרם המרבי המותר', correct: true, fbHe: why },
          { textHe: 'כן - כל הזרם עובר עכשיו בזנר', correct: false, fbHe: 'נכון שכל הזרם עובר בזנר, אבל השוו אותו ל-' + L('IZ max = 1.5A') + '.' }
        ], { whyHe: why })]
    });
  })();

  (function () {
    const cfg = { E_V: 12, R_ohm: 100, RL_ohm: 300, VZ_V: 6 };
    add({
      id: 'm22-13', sourceHe: 'מפגש 22 · תרגול בכיתה · תרגיל 13 (רשות)', lesson: 22, level: 'ג', topic: 'zener', optional: true,
      titleHe: 'רשות - 13. מייצב זנר',
      textHe: H('במעגל הייצוב שבאיור מתח הזנר הוא 6V.\nא. בדקו שהזנר מוליך.\nב. חשבו את הזרם בנגד הטורי, את הזרם בעומס ואת הזרם בזנר.'),
      given: giv('E', '12 V', 'R', '100 Ω', 'RL', '300 Ω', 'VZ', '6 V'),
      figures: [figZener(cfg)],
      lab: { mode: 'zener', cfg: cfg },
      parts: [pZOpen(cfg, 'a', 'א', 'בלי הזנר: מה המתח על העומס?'), pZI(cfg, 'b1', 'ב', 'מה הזרם בנגד הטורי?'), pZIL(cfg, 'b2', 'ב', 'מה הזרם בעומס?'), pZIZ(cfg, 'b3', 'ב', 'מה הזרם בזנר?')]
    });
  })();

  // Self practice
  (function () {
    const R = E.ledResistor({ V_V: 12, VLED_V: 2, I_mA: 20 });
    add({
      id: 'm22-s1', sourceHe: 'מפגש 22 · תרגול עצמי · ע1', lesson: 22, level: 'א', topic: 'led',
      titleHe: 'ע1. נגד הגבלה',
      textHe: H('במעגל שבאיור רוצים שבנורית יזרום זרם של 20mA. מתח ההולכה של הנורית 2V.\nחשבו את התנגדות הנגד.'),
      given: giv('E', '12 V', 'VLED', '2 V', 'I', '20 mA'),
      figures: [figLed({ kind: 'loop', V_V: 12, VLED_V: 2, R_ohm: R, nLeds: 1 }, { hide: { I: true, VR: true, R: true } }),
        { fn: 'drawModelInside', cfg: { model: 'source', VD_V: 2, conducting: true }, opts: { showValues: true, name: 'LED' }, h: 120 }],
      lab: { mode: 'led', cfg: { V_V: 12, VLED_V: 2, R_ohm: R } },
      parts: [pLedR({ V_V: 12, VLED_V: 2, I_mA: 20 }, 'a', 'א', 'מה התנגדות הנגד?')]
    });
  })();

  (function () {
    const cols = [['red', 'אדומה', 1.8], ['green', 'ירוקה', 2.2], ['blue', 'כחולה', 3.2]];
    const parts = [];
    cols.forEach(function (c, i) {
      const vr = 5 - c[2];
      const lines = ['VR = E - VLED', '= 5V - ' + cV(c[2]), '= ' + E.fmtV(vr)];
      parts.push(num(c[0] + 'V', c[1], 'נורית ' + c[1] + ' (' + L(cV(c[2])) + '): מה המתח על הנגד?', {
        unit: 'V', expected: vr, solution: [blk('המתח על הנגד', lines)],
        hints: ['על הנגד נופל מה שנשאר מהמקור אחרי הנורית: ' + L('VR = E - VLED')],
        traps: [{ value: c[2], msgHe: 'זה המתח על הנורית. על הנגד נופל מה שנשאר.' }, { value: 5, msgHe: 'זה מתח המקור. חלק ממנו נופל על הנורית.' }],
        whyHe: 'מתח המקור פחות מתח הנורית.'
      }));
      parts.push(pLedR({ V_V: 5, VLED_V: c[2], I_mA: 10 }, c[0] + 'R', c[1], 'נורית ' + c[1] + ': מה הנגד הדרוש?'));
      parts[parts.length - 1].solution = [blk('הנגד', ['R = VR / I', '= ' + cV(vr) + ' / 10mA', '= ' + E.fmtR(vr / 0.01)])];
      if (i === 0) parts[parts.length - 1].solution[0].noteHe = '';
    });
    add({
      id: 'm22-s2', sourceHe: 'מפגש 22 · תרגול עצמי · ע2', lesson: 22, level: 'א', topic: 'led',
      titleHe: 'ע2. נגד לכל צבע',
      textHe: H('מקור של 5V מזין נורית דרך נגד, ורוצים זרם של 10mA. מתח ההולכה תלוי בצבע הנורית, כמו בטבלה.\nחשבו לכל נורית את המתח על הנגד ואת הנגד הדרוש, והשלימו את הטבלה.'),
      given: giv('E', '5 V', 'I', '10 mA', 'אדומה', '1.8 V', 'ירוקה', '2.2 V', 'כחולה', '3.2 V'),
      figures: [figLed({ kind: 'loop', V_V: 5, VLED_V: 2.2, R_ohm: 280, nLeds: 1 }, { hide: { I: true, VR: true, R: true, VLED: true }, ledColor: '#22c55e' })],
      lab: { mode: 'led', cfg: { V_V: 5, VLED_V: 1.8, R_ohm: 320 } },
      parts: parts
    });
  })();

  (function () {
    const mk = function (v) { return { V_V: v, VLED_V: 2, R_ohm: 400 }; };
    add({
      id: 'm22-s3', sourceHe: 'מפגש 22 · תרגול עצמי · ע3', lesson: 22, level: 'ב', topic: 'led',
      titleHe: 'ע3. דולקת או כבויה',
      textHe: H('המוצא של משווה מחובר לנורית דרך נגד, כמו באיור. מתח ההולכה של הנורית 2V.\nלכל אחד משלושת מתחי המוצא שבטבלה קבעו אם הנורית דולקת, וחשבו את הזרם. השלימו את הטבלה.'),
      given: giv('VLED', '2 V', 'R', '0.4 kΩ', 'Vo', '5 V, 1 V, -5 V'),
      figures: [figLed({ kind: 'output', V_V: 0, VLED_V: 2, R_ohm: 400, label: 'Vo' }, { hide: { V: true, I: true, VR: true, state: true } })],
      lab: { mode: 'led', cfg: mk(5) },
      parts: [pLedState(mk(5), 'a1', L('5 V'), L('Vo = 5V') + ': דולקת או כבויה?'), pLedI(mk(5), 'a2', L('5 V'), L('Vo = 5V') + ': מה הזרם?', { Vsym: 'E' }),
        pLedState(mk(1), 'b1', L('1 V'), L('Vo = 1V') + ': דולקת או כבויה?'), pLedI(mk(1), 'b2', L('1 V'), L('Vo = 1V') + ': מה הזרם?'),
        pLedState(mk(-5), 'c1', L('-5 V'), L('Vo = -5V') + ': דולקת או כבויה?'), pLedI(mk(-5), 'c2', L('-5 V'), L('Vo = -5V') + ': מה הזרם?')]
    });
  })();

  (function () {
    const base = { VLED_V: 2, R5_ohm: 500, R6_ohm: 300 };
    const a = Object.assign({ Vo_V: 8 }, base), b = Object.assign({ Vo_V: -8 }, base);
    add({
      id: 'm22-s4', sourceHe: 'מפגש 22 · תרגול עצמי · ע4', lesson: 22, level: 'ב', topic: 'exam',
      titleHe: 'ע4. שתי נוריות במוצא',
      textHe: H('במעגל שבאיור מתח ההולכה של כל נורית 2V.\nקבעו איזו נורית דולקת וחשבו את הזרם דרכה:\nא. כשמתח המוצא 8V.\nב. כשמתח המוצא מינוס 8V.'),
      given: giv('VLED', '2 V', 'R5', '0.5 kΩ', 'R6', '0.3 kΩ'),
      figures: [figLed({ kind: 'pair', Vo_V: 0, VLED_V: 2, R5_ohm: 500, R6_ohm: 300 }, { hide: { V: true, I: true, VR: true, state: true } })],
      lab: { mode: 'led', cfg: { kind: 'pair', Vo_V: 8, VLED_V: 2, R5_ohm: 500, R6_ohm: 300 } },
      parts: [pPairLit(a, 'a1', 'א', L('Vo = 8V') + ': איזו נורית דולקת?'), pPairI(a, 'a2', 'א', 'מה הזרם דרכה?'),
        pPairLit(b, 'b1', 'ב', L('Vo = -8V') + ': איזו נורית דולקת?'), pPairI(b, 'b2', 'ב', 'מה הזרם דרכה?')]
    });
  })();

  (function () {
    const cfg = { V_V: 12, VLED_V: 2, R_ohm: 1000, extraDrop_V: 0.2 };
    add({
      id: 'm22-s5', sourceHe: 'מפגש 22 · תרגול עצמי · ע5', lesson: 22, level: 'ג', topic: 'exam',
      titleHe: 'ע5. נורית בענף של מתג',
      textHe: H('בענף שבאיור המתג סגור, ונשאר עליו מתח של 0.2V. מתח ההולכה של הנורית 2V.\nא. חשבו את הזרם בנורית.\nב. מה הזרם כשהמתג פתוח?'),
      given: giv('VCC', '12 V', 'VLED', '2 V', 'R', '1 kΩ', 'VS', '0.2 V'),
      figures: [figLed({ kind: 'switch', V_V: 12, VLED_V: 2, R_ohm: 1000, extraDrop_V: 0.2, switchOpen: false })],
      lab: { mode: 'led', cfg: cfg },
      parts: [pLedI(cfg, 'a', 'א', 'מה הזרם בנורית?', { Vsym: 'VCC', tolRel: 0.01 }), pLedI(Object.assign({ switchOpen: true }, cfg), 'b', 'ב', 'המתג פתוח: מה הזרם?')]
    });
  })();

  (function () {
    const r = E.circuitFromLoadLine(3, 30);
    const cfg = { V_V: 3, VLED_V: 1.8, R_ohm: r.R_ohm };
    add({
      id: 'm22-s6', sourceHe: 'מפגש 22 · תרגול עצמי · ע6', lesson: 22, level: 'א', topic: 'loadline',
      titleHe: 'ע6. מהקו אל הנורית',
      textHe: H('באיור משורטט קו העבודה של מעגל טורי עם נורית.\nא. מצאו את מתח המקור, ומצאו את הנגד החיצוני מתוך השיפוע של הקו.\nב. מתח ההולכה של הנורית 1.8V. חשבו את הזרם.'),
      given: [],
      figures: [figLine(3, 30, [3.5, 33], { xLabel: 'VLED [V]', yLabel: 'I [mA]' })],
      lab: { mode: 'led', cfg: cfg },
      parts: [pLineE(3, 30, 'a1', 'א', 'מה מתח המקור?'), pLineR(3, 30, 'a2', 'א', 'מה הנגד החיצוני?'), pLedI(cfg, 'b', 'ב', 'מה הזרם?')]
    });
  })();

  // Homework
  (function () {
    const m = E.modelFromTwoPoints(1.2, 0, 1.5, 12);
    const vled = m.VD0_V + 8 / 1000 * m.rd_ohm;
    const R = E.ledResistor({ V_V: 8, VLED_V: vled, I_mA: 8, nLeds: 2 });
    add({
      id: 'm22-h1', sourceHe: 'מפגש 22 · שיעורי בית · ב1', lesson: 22, level: 'ג', topic: 'led',
      titleHe: 'ב1. שתי נוריות ואופיין',
      textHe: H('במעגל שבאיור שתי נוריות זהות בטור, והאופיין של כל אחת מהן נתון.\nא. הסבירו מה תפקיד הנגד במעגל.\nב. חשבו את הנגד שנותן זרם של 8mA.'),
      given: giv('E', '8 V', 'I', '8 mA'),
      figures: [figLed({ kind: 'loop', V_V: 8, VLED_V: vled, R_ohm: R, nLeds: 2 }, { hide: { I: true, VR: true, R: true, VLED: true } }),
        figChar(1.2, 25, 1.5, 12, [2, 16], { xLabel: 'VLED [V]', yLabel: 'I [mA]' })],
      lab: { mode: 'led', cfg: { V_V: 8, VLED_V: vled, R_ohm: R, nLeds: 2 } },
      parts: [reveal('a', 'א', 'הסבירו במחברת מה תפקיד הנגד במעגל, ואז השוו לתשובה.', 'הנגד מגביל את הזרם בנוריות. בלעדיו, מעל מתח ההולכה הזרם עולה בתלילות (ההתנגדות הדינמית קטנה), והנוריות נשרפות.'),
        pVD0(1.2, 0, 1.5, 12, 'b1', 'ב', 'מהאופיין: מה מתח הסף של נורית?'), pRd(1.2, 0, 1.5, 12, 'b2', 'ב', 'מה ההתנגדות הדינמית?'),
        pVledChar(m.VD0_V, m.rd_ohm, 8, 'b3', 'ב', 'מה המתח על כל נורית בזרם של ' + L('8mA') + '?'),
        pLedR({ V_V: 8, VLED_V: vled, I_mA: 8, nLeds: 2 }, 'b4', 'ב', 'מה הנגד?')]
    });
  })();

  (function () {
    const cfg = { V_V: 10, VLED_V: 2, R_ohm: 1000 };
    add({
      id: 'm22-h2', sourceHe: 'מפגש 22 · שיעורי בית · ב2', lesson: 22, level: 'ב', topic: 'led',
      titleHe: 'ב2. תחום המתחים',
      textHe: H('במעגל שבאיור מתח ההולכה של הנורית 2V.\nא. לאילו ערכים של מתח המוצא הנורית דולקת?\nב. חשבו את הזרם כשמתח המוצא 10V.\nג. הזרם המרבי המותר בנורית 15mA. מה המתח המרבי המותר במוצא?'),
      given: giv('VLED', '2 V', 'R', '1 kΩ'),
      figures: [figLed({ kind: 'output', V_V: 0, VLED_V: 2, R_ohm: 1000, label: 'Vo' }, { hide: { V: true, I: true, VR: true, state: true } })],
      lab: { mode: 'led', cfg: cfg },
      parts: [pRange(2, null, 'a', 'א', 'לאילו ערכים של מתח המוצא הנורית דולקת?'), pLedI(cfg, 'b', 'ב', 'מה הזרם כשמתח המוצא ' + L('10V') + '?'),
        pVmax({ VLED_V: 2, Imax_mA: 15, R_ohm: 1000 }, 'c', 'ג', 'מה המתח המרבי המותר במוצא?')]
    });
  })();

  (function () {
    const cfg = { V_V: 5, VLED_V: 1.5, R_ohm: 700 };
    add({
      id: 'm22-h3', sourceHe: 'מפגש 22 · שיעורי בית · ב3', lesson: 22, level: 'ב', topic: 'exam',
      titleHe: 'ב3. במוצא של מגבר שרת',
      textHe: H('המוצא של מגבר שרת מחובר לנורית ולנגד בטור, כמו באיור. כשהנורית דולקת, מתח המוצא של המגבר הוא 5V. מתח ההולכה של הנורית 1.5V.\nחשבו את זרם המוצא ואת המתח על הנגד.'),
      given: giv('Vo', '5 V', 'VLED', '1.5 V', 'R3', '700 Ω'),
      figures: [figLed({ kind: 'output', V_V: 5, VLED_V: 1.5, R_ohm: 700, label: 'Vo', rName: 'R3' })],
      lab: { mode: 'led', cfg: cfg },
      parts: [pLedI(cfg, 'a', 'א', 'מה זרם המוצא?', { Rsym: 'R3', Isym: 'Io' }), pLedVR(cfg, 'b', 'ב', 'מה המתח על הנגד?', { Rsym: 'R3', Isym: 'Io' })]
    });
  })();

  (function () {
    const o = { VCC_V: 12, VD_V: 0.7, I_mA: 3, RC_ohm: 2000 };
    add({
      id: 'm22-h4', sourceHe: 'מפגש 22 · שיעורי בית · ב4', lesson: 22, level: 'ג', topic: 'exam',
      titleHe: 'ב4. מתח בנקודה מתחת לדיודה',
      textHe: H('בענף שבאיור זורם זרם של 3mA, ומתח ההולכה של הדיודה 0.7V.\nחשבו את המתח בנקודה Y ביחס לאדמה.'),
      given: giv('VCC', '12 V', 'VD', '0.7 V', 'RC', '2 kΩ', 'I', '3 mA'),
      figures: [figLed({ kind: 'collector', VCC_V: 12, VD_V: 0.7, RC_ohm: 2000, I_mA: 3 }, { hide: { VY: true } })],
      lab: null,
      parts: [pNodeY(o, 'a', 'א', 'מה המתח בנקודה Y ביחס לאדמה?')]
    });
  })();

  (function () {
    const cfg = { E_V: 15, R_ohm: 120, RL_ohm: 450, VZ_V: 9 };
    add({
      id: 'm22-h5', sourceHe: 'מפגש 22 · שיעורי בית · ב5 (רשות)', lesson: 22, level: 'ג', topic: 'zener', optional: true,
      titleHe: 'רשות - ב5. מייצב זנר',
      textHe: H('במעגל הייצוב שבאיור מתח הזנר 9V.\nא. בדקו שהזנר מוליך.\nב. חשבו את הזרם בנגד הטורי, את הזרם בעומס ואת הזרם בזנר.'),
      given: giv('E', '15 V', 'R', '120 Ω', 'RL', '450 Ω', 'VZ', '9 V'),
      figures: [figZener(cfg)],
      lab: { mode: 'zener', cfg: cfg },
      parts: [pZOpen(cfg, 'a', 'א', 'בלי הזנר: מה המתח על העומס?'), pZI(cfg, 'b1', 'ב', 'מה הזרם בנגד הטורי?'), pZIL(cfg, 'b2', 'ב', 'מה הזרם בעומס?'), pZIZ(cfg, 'b3', 'ב', 'מה הזרם בזנר?')]
    });
  })();

  // The order inside each lesson, as in the lesson document
  const ORDER = ['m21-exA', 'm21-1', 'm21-2', 'm21-3', 'm21-4', 'm21-5', 'm21-6', 'm21-7', 'm21-8', 'm21-exB', 'm21-9', 'm21-10', 'm21-11', 'm21-12', 'm21-13', 'm21-14',
    'm21-s1', 'm21-s2', 'm21-s3', 'm21-s4', 'm21-s5', 'm21-s6', 'm21-s7', 'm21-h1', 'm21-h2', 'm21-h3', 'm21-h4', 'm21-h5', 'm21-h6',
    'm22-x1', 'm22-x2', 'm22-x3', 'm22-1', 'm22-2', 'm22-3', 'm22-4', 'm22-5', 'm22-6', 'm22-7', 'm22-8', 'm22-sum', 'm22-9', 'm22-10', 'm22-11', 'm22-12',
    'm22-s1', 'm22-s2', 'm22-s3', 'm22-s4', 'm22-s5', 'm22-s6', 'm22-h1', 'm22-h2', 'm22-h3', 'm22-h4', 'm22-z13', 'm22-13', 'm22-h5'];
  const EXERCISES = ORDER.map(function (id) { return X.filter(function (x) { return x.id === id; })[0]; });

  // ---------------------------------------------------------------------------------------------
  // Random source and the generator families
  // ---------------------------------------------------------------------------------------------
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; }
  function chance(rng, p) { return rng() < p; }

  const Rk = [500, 1000, 1500, 2000, 2500, 3000, 4000, 5000];
  const LEDS = [{ he: 'אדומה', V: 1.8, css: '#ef4444' }, { he: 'צהובה', V: 2, css: '#eab308' }, { he: 'ירוקה', V: 2.2, css: '#22c55e' }, { he: 'כחולה', V: 3.2, css: '#3b82f6' }];

  /** Validation of numbers typed by a student: returns an error text or ''. */
  function need(p, key, nameHe, rule) {
    const v = p[key];
    if (!Number.isFinite(v)) return 'חסר ערך עבור ' + nameHe + '.';
    if (rule === 'pos' && !(v > 0)) return nameHe + ' חייב להיות גדול מאפס.';
    if (rule === 'nonneg' && v < 0) return nameHe + ' לא יכול להיות שלילי.';
    return '';
  }
  function firstError(list) { for (let i = 0; i < list.length; i++) if (list[i]) return list[i]; return ''; }

  function genShell(fam, p, o) {
    return Object.assign({ id: 'gen-' + fam + '-' + Math.floor(Math.random() * 1e9).toString(36), generated: true, family: fam,
      lesson: o.lesson, level: o.level || 'ב', topic: o.topic, optional: Boolean(o.optional), sourceHe: 'מחולל אקראי · ' + FAMILY_NAME[fam], params: p }, o);
  }

  const FAMILY_NAME = {
    models: 'שלושת המודלים על מעגל אחד', state: 'מוליכה או לא', resistor: 'בוחרים נגד', loadline: 'שתי הנקודות של קו העבודה',
    fromline: 'מקו העבודה אל המעגל', char: 'מודל מהאופיין ונקודת עבודה', led: 'זרם בנורית ונגד הגבלה', pair: 'שתי נוריות במוצא',
    switch: 'נורית בענף של מתג', collector: 'מתח בנקודה מתחת לדיודה', zener: 'מייצב זנר (רשות)'
  };

  const F = {};

  F.models = {
    fields: [['E_V', 'E', 'V'], ['R_ohm', 'R', 'Ω'], ['VD_V', 'VD במודל 2', 'V'], ['VD0_V', 'VD0 במודל 3', 'V'], ['rd_ohm', 'rd במודל 3', 'Ω']],
    defaults: { E_V: 9, R_ohm: 1500, VD_V: 0.7, VD0_V: 0.6, rd_ohm: 50 },
    sample: function (rng) { return { E_V: pick(rng, [3, 5, 6, 9, 10, 12, 15]), R_ohm: pick(rng, Rk), VD_V: pick(rng, [0.6, 0.7]), VD0_V: pick(rng, [0.5, 0.6, 0.7]), rd_ohm: pick(rng, [10, 20, 25, 40, 50, 100]) }; },
    check: function (p) { return firstError([need(p, 'E_V', 'מתח המקור', 'pos'), need(p, 'R_ohm', 'הנגד', 'pos'), need(p, 'VD_V', 'מתח ההולכה', 'nonneg'), need(p, 'VD0_V', 'מתח הסף', 'nonneg'), need(p, 'rd_ohm', 'ההתנגדות הדינמית', 'nonneg')]); },
    ok: function (p) { return p.E_V > p.VD_V + 0.5 && p.E_V > p.VD0_V + 0.5 && p.rd_ohm < p.R_ohm / 4; },
    build: function (p) {
      const m = function (k) { return Object.assign({ model: k }, p); };
      const off = !E.solveSeries(m('source')).conducting || !E.solveSeries(m('sourceR')).conducting;
      return genShell('models', p, {
        lesson: 21, level: 'א', topic: 'models', titleHe: 'שלושת המודלים על מעגל אחד',
        textHe: 'במעגל טורי מקור של ' + L(cV(p.E_V)) + ', נגד של ' + L(cR(p.R_ohm)) + ' ודיודה בממתח קדמי. חשבו את הזרם בכל אחד משלושת המודלים, ואת המתח על הדיודה במודל 3.' +
          (off ? '\nשימו לב: המקור קטן ממתח הסף של אחד המודלים.' : ''),
        given: giv('E', E.fmtV(p.E_V), 'R', E.fmtR(p.R_ohm), 'VD', E.fmtV(p.VD_V), 'VD0', E.fmtV(p.VD0_V), 'rd', E.fmtR(p.rd_ohm)),
        figures: [figSeries(m('source'))],
        lab: { mode: 'series', cfg: m('sourceR'), model: 'sourceR' },
        parts: [pI(m('ideal'), 'a', 'מודל 1', 'דיודה אידיאלית: מה הזרם?'), pVR(m('ideal'), 'a2', 'מודל 1', 'דיודה אידיאלית: מה המתח על הנגד?'),
          pI(m('source'), 'b', 'מודל 2', 'מקור מתח של ' + L(cV(p.VD_V)) + ': מה הזרם?'), pVR(m('source'), 'b2', 'מודל 2', 'מודל 2: מה המתח על הנגד?'),
          pI(m('sourceR'), 'c', 'מודל 3', 'מקור מתח ' + L(cV(p.VD0_V)) + ' ונגד ' + L(cR(p.rd_ohm)) + ': מה הזרם?'), pVD(m('sourceR'), 'd', 'מודל 3', 'מודל 3: מה המתח על הדיודה?')]
      });
    },
    reserved: function (p) { return E.isReservedSeries(p); }
  };

  F.state = {
    fields: [['E_V', 'E', 'V'], ['R_ohm', 'R', 'Ω'], ['VD_V', 'VD', 'V'], ['diodeReversed', 'הדיודה הפוכה', 'bool'], ['sourceReversed', 'המקור הפוך', 'bool']],
    defaults: { E_V: 9, R_ohm: 1000, VD_V: 0.7, diodeReversed: true, sourceReversed: false },
    sample: function (rng) {
      const kind = pick(rng, ['on', 'reverse', 'below']);
      const dr = chance(rng, 0.5);
      const VD = 0.7;
      const p = { R_ohm: pick(rng, Rk.concat([100, 200])), VD_V: VD, diodeReversed: dr };
      if (kind === 'reverse') { p.E_V = pick(rng, [3, 5, 6, 9, 12]); p.sourceReversed = !dr; }
      else { p.sourceReversed = dr; p.E_V = kind === 'on' ? pick(rng, [2, 3, 5, 6, 9, 10, 12]) : pick(rng, [0.3, 0.4, 0.5, 0.6]); }
      return p;
    },
    check: function (p) { return firstError([need(p, 'E_V', 'מתח המקור', 'pos'), need(p, 'R_ohm', 'הנגד', 'pos'), need(p, 'VD_V', 'מתח ההולכה', 'nonneg')]); },
    ok: function () { return true; },
    build: function (p) {
      const c = Object.assign({ model: 'source' }, p);
      return genShell('state', p, {
        lesson: 21, level: 'ב', topic: 'state', titleHe: 'מוליכה או לא',
        textHe: 'במעגל שבאיור מקור של ' + L(cV(p.E_V)) + ', נגד של ' + L(cR(p.R_ohm)) + ' ודיודה שמתח ההולכה שלה ' + L(cV(p.VD_V)) + '.' +
          (p.diodeReversed ? ' הדיודה הפוכה.' : '') + (p.sourceReversed ? ' המקור הפוך.' : '') + '\nהאם הדיודה מוליכה? חשבו את הזרם, את המתח על הדיודה ואת המתח על הנגד.',
        given: giv('E', E.fmtV(p.E_V), 'R', E.fmtR(p.R_ohm), 'VD', E.fmtV(p.VD_V)),
        figures: [figSeries(c, {}, { noState: true })],
        lab: { mode: 'series', cfg: c, model: 'source' },
        parts: [pState(c, 'a', 'א', 'האם הדיודה מוליכה?'), pI(c, 'b', 'ב', 'מה הזרם?'), pVD(c, 'c', 'ג', 'מה המתח על הדיודה (בגודלו)?'), pVR(c, 'd', 'ד', 'מה המתח על הנגד?')]
      });
    },
    reserved: function (p) { return E.isReservedSeries(p); }
  };

  F.resistor = {
    fields: [['E_V', 'E', 'V'], ['VD_V', 'VD', 'V'], ['I_mA', 'ID', 'mA']],
    defaults: { E_V: 5, VD_V: 0.7, I_mA: 10 },
    sample: function (rng) { return { E_V: pick(rng, [3, 5, 6, 9, 10, 12, 15]), VD_V: pick(rng, [0.6, 0.7]), I_mA: pick(rng, [2, 4, 5, 10, 15, 20, 25]) }; },
    check: function (p) {
      const e = firstError([need(p, 'E_V', 'מתח המקור', 'pos'), need(p, 'VD_V', 'מתח ההולכה', 'nonneg'), need(p, 'I_mA', 'הזרם הרצוי', 'pos')]);
      if (e) return e;
      if (p.E_V <= p.VD_V) return 'המקור לא גדול ממתח ההולכה: הדיודה לא תוליך בשום נגד, ואין נגד שנותן את הזרם הזה.';
      return '';
    },
    ok: function (p) { return p.E_V > p.VD_V + 1; },
    build: function (p) {
      const R = E.resistorForCurrent(p.E_V, p.VD_V, p.I_mA);
      const c = { E_V: p.E_V, R_ohm: R, model: 'source', VD_V: p.VD_V };
      return genShell('resistor', p, {
        lesson: 21, level: 'ג', topic: 'resistor', titleHe: 'בוחרים נגד',
        textHe: 'רוצים שבדיודה יזרום זרם של ' + L(cI(p.I_mA)) + '. המקור ' + L(cV(p.E_V)) + ', ומתח ההולכה של הדיודה ' + L(cV(p.VD_V)) + '.\nא. איזה נגד צריך לחבר בטור?\nב. מה ההספק שמתפתח בדיודה?',
        given: giv('E', E.fmtV(p.E_V), 'VD', E.fmtV(p.VD_V), 'ID', E.fmtI(p.I_mA)),
        figures: [figSeries(c, { hide: { I: true, VD: true, VR: true, R: true }, labels: { R: 'R = ?' } })],
        lab: { mode: 'series', cfg: c, model: 'source' },
        parts: [pRes({ V_V: p.E_V, Vsym: 'E', drops: [{ sym: 'VD', V_V: p.VD_V }], I_mA: p.I_mA, Isym: 'ID' }, 'a', 'א', 'איזה נגד צריך לחבר בטור?'), pPD(c, 'b', 'ב', 'מה ההספק בדיודה?')]
      });
    },
    reserved: function () { return false; }
  };

  F.loadline = {
    fields: [['E_V', 'E', 'V'], ['R_ohm', 'R', 'Ω'], ['VD_V', 'VD', 'V']],
    defaults: { E_V: 3, R_ohm: 150, VD_V: 0.7 },
    sample: function (rng) { return { E_V: pick(rng, [1.5, 2, 2.4, 3, 4, 5, 6, 9]), R_ohm: pick(rng, [50, 100, 120, 150, 200, 250, 300, 500]), VD_V: 0.7 }; },
    check: function (p) { return firstError([need(p, 'E_V', 'מתח המקור', 'pos'), need(p, 'R_ohm', 'הנגד', 'pos'), need(p, 'VD_V', 'מתח ההולכה', 'nonneg')]); },
    ok: function (p) { return p.E_V > p.VD_V + 0.4; },
    build: function (p) {
      const c = { E_V: p.E_V, R_ohm: p.R_ohm, model: 'source', VD_V: p.VD_V };
      const s = E.solveSeries(c);
      return genShell('loadline', p, {
        lesson: 21, level: 'א', topic: 'loadline', titleHe: 'שתי הנקודות של קו העבודה',
        textHe: 'במעגל שבאיור מקור של ' + L(cV(p.E_V)) + ', נגד של ' + L(cR(p.R_ohm)) + ' ודיודה שמתח ההולכה שלה ' + L(cV(p.VD_V)) + '.\nא. מצאו את נקודות החיתוך של קו העבודה עם הצירים.\nב. חשבו את הזרם בנקודת העבודה.',
        given: giv('E', E.fmtV(p.E_V), 'R', E.fmtR(p.R_ohm), 'VD', E.fmtV(p.VD_V)),
        figures: [figSeries(c)],
        lab: { mode: 'series', cfg: c, model: 'source' },
        parts: [pA(p.E_V, p.R_ohm, 'a1', 'א', 'הנקודה A: מה הזרם?', { Vth_V: p.VD_V, ID_mA: s.conducting ? s.ID_mA : 0 }), pB(p.E_V, p.R_ohm, 'a2', 'א', 'הנקודה B: מה המתח?', { Vth_V: p.VD_V }),
          pI(c, 'b', 'ב', 'מה הזרם בנקודת העבודה?')]
      });
    },
    reserved: function (p) { return E.isReservedSeries(p); }
  };

  F.fromline = {
    fields: [['B_V', 'B: המתח על ציר המתח', 'V'], ['A_mA', 'A: הזרם על ציר הזרם', 'mA'], ['VD_V', 'VD', 'V']],
    defaults: { B_V: 6, A_mA: 12, VD_V: 0.7 },
    sample: function (rng) { return { B_V: pick(rng, [2, 3, 4, 5, 6, 8, 10, 12]), A_mA: pick(rng, [5, 10, 12, 15, 20, 25, 30, 40]), VD_V: pick(rng, [0.7, 0.7, 1.8, 2]) }; },
    check: function (p) { return firstError([need(p, 'B_V', 'המתח של B', 'pos'), need(p, 'A_mA', 'הזרם של A', 'pos'), need(p, 'VD_V', 'מתח ההולכה', 'nonneg')]); },
    ok: function (p) { const R = p.B_V / p.A_mA * 1000; return p.B_V > p.VD_V + 0.5 && Math.abs(R - Math.round(R)) < 1e-9; },
    build: function (p) {
      const r = E.circuitFromLoadLine(p.B_V, p.A_mA);
      const led = p.VD_V > 1.2;
      const c = { E_V: r.E_V, R_ohm: r.R_ohm, model: 'source', VD_V: p.VD_V };
      const name = led ? 'נורית' : 'דיודה';
      return genShell('fromline', p, {
        lesson: 21, level: 'א', topic: 'loadline', titleHe: 'מקו העבודה אל המעגל',
        textHe: 'באיור משורטט קו העבודה של מעגל טורי: מקור, נגד ו' + name + '.\nא. מצאו מהקו את מתח המקור ואת הנגד.\nב. מתח ההולכה של ה' + name + ' ' + L(cV(p.VD_V)) + '. חשבו את הזרם.',
        given: [],
        figures: [figLine(p.B_V, p.A_mA, [p.B_V * 1.15, p.A_mA * 1.15])],
        lab: led ? { mode: 'led', cfg: { V_V: r.E_V, VLED_V: p.VD_V, R_ohm: r.R_ohm } } : { mode: 'series', cfg: c, model: 'source' },
        parts: [pLineE(p.B_V, p.A_mA, 'a1', 'א', 'מה מתח המקור?'), pLineR(p.B_V, p.A_mA, 'a2', 'א', 'מה הנגד?'),
          led ? pLedI({ V_V: r.E_V, VLED_V: p.VD_V, R_ohm: r.R_ohm }, 'b', 'ב', 'מה הזרם בנורית?') : pI(c, 'b', 'ב', 'מה הזרם?')]
      });
    },
    reserved: function (p) {
      const R = p.B_V / p.A_mA * 1000;
      return E.isReservedSeries({ E_V: p.B_V, R_ohm: R }) || E.isReservedLed({ V_V: p.B_V, VLED_V: p.VD_V, R_ohm: R }) || E.isReservedLed({ V_V: p.B_V, VLED_V: p.VD_V });
    },
    reservedExact: function (p) {
      const R = p.B_V / p.A_mA * 1000;
      return E.isReservedSeries({ E_V: p.B_V, R_ohm: R }) || E.isReservedLed({ V_V: p.B_V, VLED_V: p.VD_V, R_ohm: R });
    }
  };

  F.char = {
    fields: [['VD0_V', 'מתח הסף VD0, מהאופיין', 'V'], ['V2_V', 'נקודה על האופיין: VD', 'V'], ['I2_mA', 'ובאותה נקודה: ID', 'mA'], ['E_V', 'E', 'V'], ['R_ohm', 'R', 'Ω']],
    defaults: { VD0_V: 0.6, V2_V: 0.7, I2_mA: 10, E_V: 2, R_ohm: 60 },
    sample: function (rng) {
      const vd0 = pick(rng, [0.5, 0.6]), rd = pick(rng, [5, 10, 20, 25, 40, 50]), i2 = pick(rng, [5, 10, 20, 30]);
      return { VD0_V: vd0, V2_V: Math.round((vd0 + i2 / 1000 * rd) * 1000) / 1000, I2_mA: i2, E_V: pick(rng, [1, 1.2, 1.5, 2, 2.5, 3]), R_ohm: pick(rng, [25, 50, 60, 100, 150, 200]) };
    },
    check: function (p) {
      const e = firstError([need(p, 'VD0_V', 'מתח הסף', 'nonneg'), need(p, 'V2_V', 'המתח של הנקודה', 'pos'), need(p, 'I2_mA', 'הזרם של הנקודה', 'pos'), need(p, 'E_V', 'מתח המקור', 'pos'), need(p, 'R_ohm', 'הנגד', 'pos')]);
      if (e) return e;
      if (p.V2_V <= p.VD0_V) return 'הנקודה שבחרתם צריכה להיות על הקטע המשופע, כלומר במתח גדול ממתח הסף.';
      return '';
    },
    ok: function (p) {
      const v5 = Math.round(p.V2_V * 100) / 5;
      return Math.abs(v5 - Math.round(v5)) < 1e-6 && p.E_V > p.VD0_V + 0.3 && p.V2_V <= 1.6;
    },
    build: function (p) {
      const m = E.modelFromTwoPoints(p.VD0_V, 0, p.V2_V, p.I2_mA);
      const c = { E_V: p.E_V, R_ohm: p.R_ohm, model: 'sourceR', VD0_V: m.VD0_V, rd_ohm: m.rd_ohm };
      const s = E.solveSeries(c);
      const vMax = Math.max(p.E_V, p.V2_V) * 1.1, iMax = Math.max(p.I2_mA, s.A_mA > 4 * p.I2_mA ? p.I2_mA * 2 : s.A_mA) * 1.15;
      return genShell('char', p, {
        lesson: 21, level: 'ב', topic: 'op', titleHe: 'מודל מהאופיין ונקודת עבודה',
        textHe: 'באיור האופיין של דיודה, והמעגל שבו היא מחוברת: מקור של ' + L(cV(p.E_V)) + ' ונגד של ' + L(cR(p.R_ohm)) + '.\nא. מצאו מהאופיין את מתח הסף ואת ההתנגדות הדינמית.\nב. מצאו את הנקודה A של קו העבודה.\nג. חשבו את נקודת העבודה.',
        given: giv('E', E.fmtV(p.E_V), 'R', E.fmtR(p.R_ohm)),
        figures: [figSeries(c), figChar(p.VD0_V, m.rd_ohm, p.V2_V, p.I2_mA, [vMax, iMax])],
        lab: { mode: 'series', cfg: c, model: 'sourceR' },
        parts: [pVD0(p.VD0_V, 0, p.V2_V, p.I2_mA, 'a1', 'א', 'מה מתח הסף?'), pRd(p.VD0_V, 0, p.V2_V, p.I2_mA, 'a2', 'א', 'מה ההתנגדות הדינמית?'),
          pA(p.E_V, p.R_ohm, 'b', 'ב', 'הנקודה A: מה הזרם?', { ID_mA: s.ID_mA, Vth_V: p.VD0_V }),
          pI(c, 'c1', 'ג', 'מה הזרם בנקודת העבודה?'), pVD(c, 'c2', 'ג', 'מה המתח על הדיודה בנקודת העבודה?')]
      });
    },
    reserved: function (p) {
      const m = E.modelFromTwoPoints(p.VD0_V, 0, p.V2_V, p.I2_mA);
      return E.isReservedSeries({ E_V: p.E_V, R_ohm: p.R_ohm, VD0_V: m.VD0_V, rd_ohm: m.rd_ohm }) || (near(p.VD0_V, 0.6) && near(p.V2_V, 1) && near(p.I2_mA, 20));
    }
  };
  function near(a, b) { return Math.abs(a - b) < 1e-9; }

  F.led = {
    fields: [['V_V', 'E, או מתח המוצא', 'V'], ['VLED_V', 'VLED', 'V'], ['mode', 'מה מחפשים', ['R', 'I']], ['I_mA', 'I, כשמחפשים נגד', 'mA'], ['R_ohm', 'R, כשמחפשים זרם', 'Ω']],
    defaults: { V_V: 5, VLED_V: 2, mode: 'I', I_mA: 10, R_ohm: 150 },
    sample: function (rng) {
      const led = pick(rng, LEDS);
      return { V_V: pick(rng, [5, 6, 9, 12]), VLED_V: led.V, mode: pick(rng, ['R', 'I']), I_mA: pick(rng, [5, 8, 10, 15, 20]), R_ohm: pick(rng, [150, 200, 300, 400, 500, 1000]) };
    },
    check: function (p) {
      const e = firstError([need(p, 'V_V', 'המתח', 'pos'), need(p, 'VLED_V', 'מתח ההולכה', 'pos'), p.mode === 'R' ? need(p, 'I_mA', 'הזרם הרצוי', 'pos') : need(p, 'R_ohm', 'הנגד', 'pos')]);
      if (e) return e;
      if (p.mode === 'R' && p.V_V <= p.VLED_V) return 'המתח לא גדול ממתח ההולכה של הנורית: היא לא תידלק בשום נגד.';
      return '';
    },
    ok: function (p) { return p.V_V > p.VLED_V + 1 && (p.mode === 'R' || (p.V_V - p.VLED_V) / p.R_ohm * 1000 <= 30); },
    build: function (p) {
      const findR = p.mode === 'R';
      const R = findR ? E.ledResistor({ V_V: p.V_V, VLED_V: p.VLED_V, I_mA: p.I_mA }) : p.R_ohm;
      const cfg = { V_V: p.V_V, VLED_V: p.VLED_V, R_ohm: R };
      return genShell('led', p, {
        lesson: 22, level: 'א', topic: 'led', titleHe: findR ? 'נגד הגבלה' : 'הזרם בנורית',
        textHe: findR ? 'מקור של ' + L(cV(p.V_V)) + ' מזין נורית שמתח ההולכה שלה ' + L(cV(p.VLED_V)) + '. רוצים שבנורית יזרום זרם של ' + L(cI(p.I_mA)) + '.\nחשבו את התנגדות הנגד.'
          : 'במעגל שבאיור מקור של ' + L(cV(p.V_V)) + ', נגד של ' + L(cR(p.R_ohm)) + ' ונורית שמתח ההולכה שלה ' + L(cV(p.VLED_V)) + '.\nחשבו את הזרם בנורית ואת המתח על הנגד.',
        given: findR ? giv('E', E.fmtV(p.V_V), 'VLED', E.fmtV(p.VLED_V), 'I', E.fmtI(p.I_mA)) : giv('E', E.fmtV(p.V_V), 'R', E.fmtR(p.R_ohm), 'VLED', E.fmtV(p.VLED_V)),
        figures: [figLed({ kind: 'loop', V_V: p.V_V, VLED_V: p.VLED_V, R_ohm: R, nLeds: 1 }, findR ? { hide: { I: true, VR: true, R: true } } : {})],
        lab: { mode: 'led', cfg: cfg },
        parts: findR ? [pLedR({ V_V: p.V_V, VLED_V: p.VLED_V, I_mA: p.I_mA }, 'a', 'א', 'מה התנגדות הנגד?')]
          : [pLedI(cfg, 'a', 'א', 'מה הזרם בנורית?'), pLedVR(cfg, 'b', 'ב', 'מה המתח על הנגד?')]
      });
    },
    reserved: function (p) {
      const R = p.mode === 'R' ? E.ledResistor({ V_V: p.V_V, VLED_V: p.VLED_V, I_mA: p.I_mA }) : p.R_ohm;
      return E.isReservedLed({ V_V: p.V_V, VLED_V: p.VLED_V, R_ohm: R }) || E.isReservedLed({ V_V: p.V_V, VLED_V: p.VLED_V });
    },
    reservedExact: function (p) {
      const R = p.mode === 'R' ? E.ledResistor({ V_V: p.V_V, VLED_V: p.VLED_V, I_mA: p.I_mA }) : p.R_ohm;
      return E.isReservedLed({ V_V: p.V_V, VLED_V: p.VLED_V, R_ohm: R }) || (p.mode === 'R' && near(p.I_mA, 10) && near(Math.abs(p.V_V), 6) && near(p.VLED_V, 2));
    }
  };

  F.pair = {
    fields: [['Vo_V', 'Vo, עם הסימן', 'V'], ['VLED_V', 'VLED', 'V'], ['R5_ohm', 'R5, הנגד של LED1', 'Ω'], ['R6_ohm', 'R6, הנגד של LED2', 'Ω']],
    defaults: { Vo_V: 5, VLED_V: 2, R5_ohm: 200, R6_ohm: 100 },
    sample: function (rng) {
      const sign = chance(rng, 0.5) ? 1 : -1;
      const small = chance(rng, 0.15);
      return { Vo_V: sign * (small ? pick(rng, [1, 1.5]) : pick(rng, [4, 5, 6, 8, 10, 12])), VLED_V: pick(rng, [1.8, 2, 2.2]),
        R5_ohm: pick(rng, [100, 150, 200, 300, 400, 500]), R6_ohm: pick(rng, [100, 150, 200, 300, 400, 500]) };
    },
    check: function (p) { return firstError([need(p, 'Vo_V', 'מתח המוצא'), need(p, 'VLED_V', 'מתח ההולכה', 'pos'), need(p, 'R5_ohm', 'R5', 'pos'), need(p, 'R6_ohm', 'R6', 'pos')]); },
    ok: function (p) { const q = E.solveLedPair(p); return p.R5_ohm !== p.R6_ohm && (q.lit === null || q.I_mA <= 40); },
    build: function (p) {
      const q = E.solveLedPair(p);
      const parts = [pPairLit(p, 'a', 'א', 'איזו נורית דולקת?')];
      if (q.lit) parts.push(pPairI(p, 'b', 'ב', 'מה הזרם בנורית שדולקת?'));
      return genShell('pair', p, {
        lesson: 22, level: 'ב', topic: 'exam', titleHe: 'שתי נוריות במוצא',
        textHe: 'במוצא של מגבר שרת שתי נוריות, כמו באיור: ' + T('LED2') + ' עם ' + T('R6') + ' פונה מהמוצא אל האדמה, ו-' + T('LED1') + ' עם ' + T('R5') + ' פונה מהאדמה אל המוצא. מתח ההולכה של כל נורית ' + L(cV(p.VLED_V)) + '.\nמתח המוצא ' + L(cV(p.Vo_V)) + '. קבעו איזו נורית דולקת' + (q.lit ? ' וחשבו את הזרם דרכה.' : '.'),
        given: giv('Vo', E.fmtV(p.Vo_V), 'VLED', E.fmtV(p.VLED_V), 'R5', E.fmtR(p.R5_ohm), 'R6', E.fmtR(p.R6_ohm)),
        figures: [figLed({ kind: 'pair', Vo_V: 0, VLED_V: p.VLED_V, R5_ohm: p.R5_ohm, R6_ohm: p.R6_ohm }, { hide: { V: true, I: true, VR: true, state: true } })],
        lab: { mode: 'led', cfg: { kind: 'pair', Vo_V: p.Vo_V, VLED_V: p.VLED_V, R5_ohm: p.R5_ohm, R6_ohm: p.R6_ohm } },
        parts: parts
      });
    },
    reserved: function (p) {
      return E.isReservedLed({ V_V: p.Vo_V, VLED_V: p.VLED_V, R_ohm: p.R5_ohm }) || E.isReservedLed({ V_V: p.Vo_V, VLED_V: p.VLED_V, R_ohm: p.R6_ohm }) || E.isReservedLed({ V_V: p.Vo_V, VLED_V: p.VLED_V });
    },
    reservedExact: function (p) {
      return E.isReservedLed({ V_V: p.Vo_V, VLED_V: p.VLED_V, R_ohm: p.R5_ohm }) || E.isReservedLed({ V_V: p.Vo_V, VLED_V: p.VLED_V, R_ohm: p.R6_ohm });
    }
  };

  F.switch = {
    fields: [['V_V', 'VCC', 'V'], ['VLED_V', 'VLED', 'V'], ['R_ohm', 'R', 'Ω'], ['extraDrop_V', 'VS, על המתג הסגור', 'V']],
    defaults: { V_V: 9, VLED_V: 2, R_ohm: 500, extraDrop_V: 0.2 },
    sample: function (rng) { return { V_V: pick(rng, [5, 9, 12]), VLED_V: pick(rng, [1.5, 1.8, 2, 2.2]), R_ohm: pick(rng, [200, 300, 500, 700, 1000]), extraDrop_V: 0.2 }; },
    check: function (p) { return firstError([need(p, 'V_V', 'VCC', 'pos'), need(p, 'VLED_V', 'מתח ההולכה', 'pos'), need(p, 'R_ohm', 'הנגד', 'pos'), need(p, 'extraDrop_V', 'המתח על המתג', 'nonneg')]); },
    ok: function (p) { return E.solveLedBranch(p).on && E.solveLedBranch(p).I_mA <= 40; },
    build: function (p) {
      const cfg = { V_V: p.V_V, VLED_V: p.VLED_V, R_ohm: p.R_ohm, extraDrop_V: p.extraDrop_V };
      return genShell('switch', p, {
        lesson: 22, level: 'ג', topic: 'exam', titleHe: 'נורית בענף של מתג',
        textHe: 'בענף שבאיור נורית, נגד ומתג סגור, שנשאר עליו מתח של ' + L(cV(p.extraDrop_V)) + '. מתח ההולכה של הנורית ' + L(cV(p.VLED_V)) + '.\nא. חשבו את הזרם בנורית.\nב. פותחים את המתג. מה הזרם עכשיו?',
        given: giv('VCC', E.fmtV(p.V_V), 'VLED', E.fmtV(p.VLED_V), 'R', E.fmtR(p.R_ohm), 'VS', E.fmtV(p.extraDrop_V)),
        figures: [figLed({ kind: 'switch', V_V: p.V_V, VLED_V: p.VLED_V, R_ohm: p.R_ohm, extraDrop_V: p.extraDrop_V, switchOpen: false })],
        lab: { mode: 'led', cfg: cfg },
        parts: [pLedI(cfg, 'a', 'א', 'מה הזרם בנורית?', { Vsym: 'VCC', tolRel: 0.01 }), pLedI(Object.assign({ switchOpen: true }, cfg), 'b', 'ב', 'המתג פתוח: מה הזרם?')]
      });
    },
    reserved: function (p) { return E.isReservedLed({ V_V: p.V_V, VLED_V: p.VLED_V, R_ohm: p.R_ohm }); }
  };

  F.collector = {
    fields: [['VCC_V', 'VCC', 'V'], ['VD_V', 'VD', 'V'], ['I_mA', 'I', 'mA'], ['RC_ohm', 'RC', 'Ω']],
    defaults: { VCC_V: 10, VD_V: 0.7, I_mA: 5, RC_ohm: 1000 },
    sample: function (rng) { return { VCC_V: pick(rng, [9, 10, 12, 15]), VD_V: 0.7, I_mA: pick(rng, [1, 2, 2.5, 3, 4, 5]), RC_ohm: pick(rng, [1000, 1500, 2000, 2200]) }; },
    check: function (p) {
      const e = firstError([need(p, 'VCC_V', 'מתח הספק', 'pos'), need(p, 'VD_V', 'מתח ההולכה', 'nonneg'), need(p, 'I_mA', 'הזרם', 'pos'), need(p, 'RC_ohm', 'הנגד', 'pos')]);
      if (e) return e;
      if (E.nodeBelowDiode(p) < 0) return 'עם הערכים האלה המתח בנקודה Y יוצא שלילי: הזרם גדול מדי לנגד ולמתח הספק האלה, ומעגל כזה לא קיים.';
      return '';
    },
    ok: function (p) { return E.nodeBelowDiode(p) > 0.5; },
    build: function (p) {
      return genShell('collector', p, {
        lesson: 22, level: 'ג', topic: 'exam', titleHe: 'מתח בנקודה מתחת לדיודה',
        textHe: 'בענף שבאיור זורם זרם של ' + L(cI(p.I_mA)) + ', ומתח ההולכה של הדיודה ' + L(cV(p.VD_V)) + '.\nחשבו את המתח בנקודה ' + T('Y') + ' ביחס לאדמה.',
        given: giv('VCC', E.fmtV(p.VCC_V), 'VD', E.fmtV(p.VD_V), 'RC', E.fmtR(p.RC_ohm), 'I', E.fmtI(p.I_mA)),
        figures: [figLed({ kind: 'collector', VCC_V: p.VCC_V, VD_V: p.VD_V, RC_ohm: p.RC_ohm, I_mA: p.I_mA }, { hide: { VY: true } })],
        lab: null,
        parts: [pNodeY(p, 'a', 'א', 'מה המתח בנקודה Y ביחס לאדמה?')]
      });
    },
    reserved: function () { return false; }
  };

  F.zener = {
    optional: true,
    fields: [['E_V', 'E', 'V'], ['R_ohm', 'R הטורי', 'Ω'], ['RL_ohm', 'RL, העומס', 'Ω'], ['VZ_V', 'VZ', 'V']],
    defaults: { E_V: 12, R_ohm: 100, RL_ohm: 300, VZ_V: 6 },
    sample: function (rng) { return { E_V: pick(rng, [9, 10, 12, 15, 18, 20]), R_ohm: pick(rng, [50, 100, 120, 150, 200]), RL_ohm: pick(rng, [200, 300, 450, 500, 600, 1000]), VZ_V: pick(rng, [5, 6, 9]) }; },
    check: function (p) { return firstError([need(p, 'E_V', 'מתח המקור', 'pos'), need(p, 'R_ohm', 'הנגד הטורי', 'pos'), need(p, 'RL_ohm', 'העומס', 'pos'), need(p, 'VZ_V', 'מתח הזנר', 'pos')]); },
    ok: function (p) { const z = E.solveZener(p); return z.regulating && z.IZ_mA > 1 && z.VoOpen_V > p.VZ_V + 0.3; },
    build: function (p) {
      const z = E.solveZener(p);
      const parts = [pZOpen(p, 'a', 'א', 'בלי הזנר: מה המתח על העומס?')];
      if (z.regulating) parts.push(pZI(p, 'b1', 'ב', 'מה הזרם בנגד הטורי?'), pZIL(p, 'b2', 'ב', 'מה הזרם בעומס?'), pZIZ(p, 'b3', 'ב', 'מה הזרם בזנר?'));
      else parts.push(num('b', 'ב', 'הזנר אינו מוליך. מה הזרם בזנר?', { unit: 'mA', expected: 0, solution: E.deriveZener(p).slice(1),
        hints: ['השוו את המתח שחישבתם למתח הזנר.'], traps: [{ value: (p.E_V - p.VZ_V) / p.R_ohm * 1000 - p.VZ_V / p.RL_ohm * 1000, msgHe: 'חישבתם כאילו הזנר מוליך. בלעדיו המתח על העומס קטן ממתח הזנר, ולכן הוא אינו מוליך.' }],
        whyHe: 'הזנר מוליך רק כשבלעדיו המתח על העומס היה גדול ממתח הזנר.' }));
      return genShell('zener', p, {
        lesson: 22, level: 'ג', topic: 'zener', optional: true, titleHe: 'רשות - מייצב זנר',
        textHe: 'במעגל הייצוב שבאיור מתח הזנר ' + L(cV(p.VZ_V)) + '.\nא. בדקו שהזנר מוליך.\nב. חשבו את הזרם בנגד הטורי, את הזרם בעומס ואת הזרם בזנר.',
        given: giv('E', E.fmtV(p.E_V), 'R', E.fmtR(p.R_ohm), 'RL', E.fmtR(p.RL_ohm), 'VZ', E.fmtV(p.VZ_V)),
        figures: [figZener(p)],
        lab: { mode: 'zener', cfg: p },
        parts: parts
      });
    },
    reserved: function () { return false; }
  };

  const FAMILY_KEYS = ['models', 'state', 'resistor', 'loadline', 'fromline', 'char', 'led', 'pair', 'switch', 'collector', 'zener'];
  const FAMILIES = FAMILY_KEYS.map(function (k) {
    return Object.assign({ key: k, nameHe: FAMILY_NAME[k], optional: Boolean(F[k].optional) }, F[k]);
  });
  function family(key) { return FAMILIES.filter(function (f) { return f.key === key; })[0] || null; }

  /** A fresh random exercise of a family ('surprise' = any non-optional family). */
  function generate(key, rng) {
    rng = rng || Math.random;
    if (!key || key === 'surprise') key = pick(rng, FAMILY_KEYS.filter(function (k) { return !F[k].optional; }));
    const f = family(key);
    for (let tries = 0; tries < 500; tries++) {
      const p = f.sample(rng);
      if (f.check(p) || !f.ok(p) || f.reserved(p)) continue;
      return f.build(p);
    }
    return f.build(f.defaults);
  }

  /** The homework checker: the student's own values. Returns { ex } or { errorHe }. */
  function buildCustom(key, params) {
    const f = family(key);
    if (!f) return { errorHe: 'בחרו סוג תרגיל.' };
    const err = f.check(params);
    if (err) return { errorHe: err };
    if ((f.reservedExact || f.reserved)(params)) return { errorHe: 'את הצירוף הזה הבודק לא פותר. בדקו את הנתונים שהקלדתם, או שנו אחד מהם.' };
    const ex = f.build(params);
    return { ex: ex, noteHe: customNote(key, params) };
  }

  /** A plain-words remark when the typed combination does not conduct. */
  function customNote(key, p) {
    if (key === 'models') {
      const off = ['source', 'sourceR'].filter(function (m) { return !E.solveSeries(Object.assign({ model: m }, p)).conducting; });
      if (off.length) return 'שימו לב: המקור ' + L(cV(p.E_V)) + ' קטן ממתח הסף ב' + (off.length === 2 ? 'מודלים 2 ו-3' : 'מודל ' + E.MODELS[off[0]].num) + '. שם הדיודה אינה מוליכה: הזרם אפס, וכל מתח המקור נופל עליה.';
    }
    if (key === 'state' || key === 'loadline') {
      const s = E.solveSeries(Object.assign({ model: 'source' }, p));
      if (!s.conducting) return s.state === 'reverse' ? 'הדיודה בממתח אחורי: היא אינה מוליכה. הזרם אפס, ועליה נופל כל מתח המקור, ' + L(cV(s.E_V)) + '.'
        : 'המקור ' + L(cV(s.E_V)) + ' קטן ממתח ההולכה ' + L(cV(s.Vth_V)) + ': הדיודה אינה מוליכה. הזרם אפס, וכל מתח המקור נופל עליה.';
    }
    if (key === 'char') {
      const m = E.modelFromTwoPoints(p.VD0_V, 0, p.V2_V, p.I2_mA);
      if (p.E_V <= m.VD0_V) return 'המקור קטן ממתח הסף: הדיודה אינה מוליכה, ונקודת העבודה היא הנקודה B עצמה (זרם אפס).';
    }
    if (key === 'fromline' && p.B_V <= p.VD_V) return 'מתח המקור קטן ממתח ההולכה: אין זרם.';
    if (key === 'led' && p.mode === 'I' && p.V_V <= p.VLED_V) return 'המתח קטן ממתח ההולכה של הנורית: היא כבויה, והזרם אפס.';
    if (key === 'pair' && !E.solveLedPair(p).lit) return 'גודל מתח המוצא קטן ממתח ההולכה: שתי הנוריות כבויות.';
    if (key === 'switch' && !E.solveLedBranch(p).on) return 'המתח של הענף קטן מסכום מפלי המתח הקבועים: הנורית כבויה, והזרם אפס.';
    if (key === 'zener' && !E.solveZener(p).regulating) return 'בלי הזנר המתח על העומס קטן ממתח הזנר, ולכן הזנר אינו מוליך והמוצא אינו מיוצב.';
    return '';
  }

  // ---------------------------------------------------------------------------------------------
  // The quick drill: which model, and is it conducting
  // ---------------------------------------------------------------------------------------------
  const APPROACH = {
    ideal: { textHe: 'מודל 1 - ' + L('ID = E / R'), short: 'מודל 1' },
    source: { textHe: 'מודל 2 - ' + L('ID = (E - VD) / R'), short: 'מודל 2' },
    sourceR: { textHe: 'מודל 3 - ' + L('ID = (E - VD0) / (R + rd)'), short: 'מודל 3' },
    graph: { textHe: 'קו עבודה, וחיתוך עם האופיין שבגרף', short: 'קו עבודה' }
  };

  function drillModel(rng) {
    rng = rng || Math.random;
    const kind = pick(rng, ['ideal', 'source', 'sourceR', 'graph', 'source']);
    const Ev = pick(rng, [3, 5, 6, 9, 10, 12]), R = pick(rng, Rk);
    const ctx = 'מקור של ' + L(cV(Ev)) + ', נגד של ' + L(cR(R)) + ' ודיודה בטור. ';
    const vd = pick(rng, [0.6, 0.7]);
    const texts = {
      ideal: [ctx + 'הדיודה אידיאלית. חשבו את הזרם.', ctx + 'הניחו שהדיודה אידיאלית, ומצאו את המתח על הנגד.', 'במעגל של ' + L(cV(Ev)) + ' ו-' + L(cR(R)) + ', "הזניחו את המתח על הדיודה המוליכה". מה הזרם?'],
      source: [ctx + 'מתח ההולכה של הדיודה ' + L(cV(vd)) + '. חשבו את הזרם.', ctx + 'על הדיודה המוליכה נופל מתח קבוע של ' + L(cV(vd)) + '.', 'מקור של ' + L(cV(Ev)) + ' מזין נורית ' + T('LED') + ' שמתח ההולכה שלה ' + L('2V') + ', דרך נגד של ' + L(cR(R)) + '. מה הזרם?'],
      sourceR: [ctx + 'במודל של הדיודה מקור מתח של ' + L('0.6V') + ' והתנגדות דינמית של ' + L('10Ω') + '.', ctx + 'נתונים ' + L('VD0 = 0.5V') + ' ו-' + L('rd = 20Ω') + '. חשבו את נקודת העבודה.'],
      graph: [ctx + 'האופיין של הדיודה נתון בגרף, בלי ערכים של מודל. מצאו את נקודת העבודה בשרטוט.', 'מצאו את נקודת העבודה של דיודה שהאופיין שלה מעוגל (דיודה אמיתית), כשהיא מחוברת למקור של ' + L(cV(Ev)) + ' ולנגד של ' + L(cR(R)) + '.']
    };
    const text = pick(rng, texts[kind]);
    const why = {
      ideal: 'כתוב שהדיודה אידיאלית: היא חוט, ואין עליה מתח. ' + L('ID = E / R') + '.',
      source: 'נתון מתח הולכה קבוע (' + T('VD') + ' או ' + T('VLED') + '): מקור מתח פנימי. ' + L('ID = (E - VD) / R') + '.',
      sourceR: 'נתונים מתח סף והתנגדות דינמית: מקור מתח ונגד פנימי. ' + L('ID = (E - VD0) / (R + rd)') + '.',
      graph: 'נתון רק גרף של האופיין: משרטטים את קו העבודה מ-' + T('A') + ' ומ-' + T('B') + ' וקוראים את נקודת המפגש. אם האופיין משופע וישר, אפשר גם למצוא ממנו ' + T('VD0') + ' ו-' + T('rd') + '.'
    };
    const wrong = {
      ideal: 'לא כתוב שהדיודה אידיאלית, ולא אמרו להזניח את המתח עליה.',
      source: 'מודל 2 מתאים כשנתון מתח הולכה אחד וקבוע.',
      sourceR: 'מודל 3 צריך מתח סף והתנגדות דינמית, נתונים או נקראים מאופיין משופע.',
      graph: 'קו עבודה משרטטים כשהאופיין נתון בגרף ואין נתוני מודל.'
    };
    return {
      kind: 'model', textHe: text,
      options: ['ideal', 'source', 'sourceR', 'graph'].map(function (k) { return { textHe: APPROACH[k].textHe, correct: k === kind, fbHe: k === kind ? why[k] : wrong[k] }; }),
      explainHe: why[kind]
    };
  }

  function drillState(rng) {
    rng = rng || Math.random;
    let p;
    do { p = F.state.sample(rng); } while (E.isReservedSeries(p));
    const c = Object.assign({ model: 'source' }, p);
    const s = E.solveSeries(c);
    const step1 = pState(c, 'a', '', 'האם הדיודה מוליכה?');
    const vals = [
      { v: s.Vth_V, t: L(cV(s.Vth_V)) + ' - מתח ההולכה' },
      { v: 0, t: L('0 V') },
      { v: s.E_V, t: L(cV(s.E_V)) + ' - כל מתח המקור' },
      { v: s.E_V - s.Vth_V, t: L(cV(s.E_V - s.Vth_V)) }
    ].filter(function (o, i, a) { return o.v >= 0 && a.findIndex(function (q) { return Math.abs(q.v - o.v) < 1e-9; }) === i; });
    const right = s.conducting ? s.Vth_V : s.E_V;
    const why2 = s.conducting ? 'דיודה מוליכה במודל 2: עליה נופל מתח ההולכה הקבוע, והשאר על הנגד.'
      : 'דיודה שאינה מוליכה היא נתק: אין זרם, אין מפל על הנגד, וכל מתח המקור עליה' + (s.state === 'reverse' ? ' (בכיוון האחורי).' : '.');
    const step2 = mc('b', '', 'ומה המתח על הדיודה (בגודלו)?', vals.map(function (o) {
      const ok = Math.abs(o.v - right) < 1e-9;
      let fb = why2;
      if (!ok) {
        fb = o.v === 0 ? 'אפס וולט יש על חוט. ' + (s.conducting ? 'כאן נתון מתח הולכה.' : 'דיודה שאינה מוליכה היא נתק, וכל המתח עליה.')
          : Math.abs(o.v - s.Vth_V) < 1e-9 ? 'מתח ההולכה נופל רק על דיודה מוליכה.'
            : Math.abs(o.v - s.E_V) < 1e-9 ? 'כל מתח המקור נופל על הדיודה רק כשהיא נתק. כאן היא מוליכה.'
              : (s.conducting ? 'זה המתח על הנגד, לא על הדיודה.' : 'החסרתם את מתח ההולכה, כאילו הדיודה מוליכה. היא נתק: אין זרם, וכל מתח המקור עליה.');
      }
      return { textHe: o.t, correct: ok, fbHe: fb };
    }), { whyHe: why2 });
    return { kind: 'state', cfg: c, textHe: 'מקור של ' + L(cV(p.E_V)) + ', נגד של ' + L(cR(p.R_ohm)) + ', ודיודה שמתח ההולכה שלה ' + L(cV(p.VD_V)) + '. הסתכלו על הכיוונים באיור.', steps: [step1, step2],
      figure: figSeries(c, { hide: { I: true, VD: true, VR: true } }, { noState: true }) };
  }

  // ---------------------------------------------------------------------------------------------
  // Checking and well-formedness
  // ---------------------------------------------------------------------------------------------
  /** Checks a typed answer for a numeric part: { status, feedbackHe, trap } as DiodeEngine.validateAnswer. */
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
    (ex.figures || []).forEach(function (f) { if (!f.fn) out.push(where + 'figure without fn'); });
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
  function trackGroup(ex) { return ex.lesson === 21 ? 'ws21' : 'ws22'; }
  /** A short plain-text name of a part for the results sheet: the exercise's source label plus the part. */
  function partTitle(ex, part) {
    const label = stripTags(part.label || '').replace(/\s+/g, ' ').trim();
    const same = ex.parts.filter(function (p) { return p.label === part.label; });
    const nth = same.length > 1 ? ' (' + (same.indexOf(part) + 1) + ')' : '';
    const name = !label ? 'סעיף ' + part.id : (label.length <= 2 ? 'סעיף ' + label : label);
    return stripTags(ex.sourceHe).replace(/\s+/g, ' ').trim() + ' · ' + name + nth;
  }
  /** Every graded part of every curated exercise, in the shape DiodeTrack.declare() takes. */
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
    drill: { model: drillModel, state: drillState, APPROACH: APPROACH },
    check: check, validateExercise: validateExercise, textShowsValue: textShowsValue, H: H,
    byId: function (id) { return EXERCISES.filter(function (x) { return x.id === id; })[0] || null; }
  };

  global.DiodeExercises = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
