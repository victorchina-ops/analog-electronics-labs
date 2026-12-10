/**
 * guided/content.js - the guided activity of unit U5: the diode, its three models, the load line and the
 * operating point, and the LED inside exam circuits (window.GuidedContent).
 *
 * Five stations. Stations 1-2 are a reminder with the simulator open (the circuit with what is inside the
 * diode, the model, the source and the I-V graph); stations 3-4 walk through an old exam's characteristic
 * question and four LED sections of the exams of 2023-2025, in "compute mode": the panel shows the circuit
 * and the given data, and each value the student finds is added to it; station 5 is the rehearsal for the
 * unit quiz, the same two kinds of question with values derived from the student's name.
 *
 * No number is typed by hand: every expected value and every trap value is computed here from DiodeEngine
 * (engine.js), and tools/check_guided.js recomputes all of them independently in closed form.
 * BiDi: every formula, number with a unit and Latin term goes through L() / T().
 *
 * step.sim is read by guided/sim-diode.js; its shape is described at the top of that file.
 */
(function (global) {
  'use strict';

  const D = global.DiodeEngine;
  const L = D.L;
  const T = D.T;
  const fV = D.fmtV, fI = D.fmtI, fR = D.fmtR, fP = D.fmtP, sm = D.smart;
  const cV = D.cV, cI = D.cI, cR = D.cR;

  // the answer tolerance of the adapter: 2.4 percent or 0.006, whichever is larger (0.7 must not pass for 0.75)
  const TOL_REL = 0.024, TOL_ABS = 0.006;
  const close = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(b) * TOL_REL, TOL_ABS);

  const SKILLS = {
    models: 'חישוב בשלושת המודלים',
    conduct: 'מוליכה או לא',
    loadline: 'קו העבודה: הנקודות A ו-B',
    fromline: 'מהקו אל המעגל',
    fromchar: 'המודל מתוך האופיין',
    qpoint: 'נקודת העבודה',
    ledcurrent: 'הזרם בנורית ונגד ההגבלה',
    ledstate: 'דולקת או כבויה',
    branch: 'מפלי מתח קבועים בענף'
  };

  // ---------------------------------------------------------------- the help sheet (always free)
  const FORMULAS = {
    headers: ['נוסחה', 'מה היא אומרת', 'מתי משתמשים'],
    rows: [
      { f: 'E = ID · R + VD', what: 'משוואת המתחים של מעגל טורי: מקור, נגד ודיודה', when: 'תמיד: כל שאר הנוסחאות של המעגל הטורי נגזרות ממנה' },
      { f: 'ID = E / R', what: 'דיודה אידיאלית מוליכה היא חוט: כל המתח על הנגד', when: 'כשכתוב שהדיודה אידיאלית (מודל 1)' },
      { f: 'ID = (E - VD) / R', what: 'על הדיודה נופל מתח קבוע, והשאר על הנגד', when: `כשנתון מתח ההולכה ${L('VD')}, למשל ${L('0.7 V')} (מודל 2)` },
      { f: 'ID = (E - VD0) / (R + rd)', what: 'מתח סף ועוד נגד פנימי קטן בטור לנגד', when: `כשנתונים ${L('VD0')} ו-${L('rd')}, או אופיין משופע (מודל 3)` },
      { f: 'VD = VD0 + ID · rd', what: 'המתח על הדיודה גדל מעט עם הזרם', when: 'במודל 3, אחרי שמצאתם את הזרם' },
      { f: 'ID = 0 ; VR = 0 ; VD = E', what: 'דיודה שאינה מוליכה היא נתק: כל מתח המקור נופל עליה', when: 'בממתח אחורי, או כשהמתח שמגיע אליה קטן ממתח הסף' },
      { f: 'rd = ΔVD / ΔID', what: 'ההתנגדות הדינמית: שיפוע הקטע המוליך של האופיין', when: `כשהאופיין נתון בגרף. המירו ${L('mA')} ל-${L('A')}` },
      { f: 'A: ID = E / R ; B: VD = E', what: 'שתי הנקודות של קו העבודה: מקצרים את הדיודה, ומנתקים אותה', when: 'כדי לשרטט את קו העבודה' },
      { f: 'R = E / Imax', what: 'מקו עבודה נתון אל הנגד: המתח של B חלקי הזרם של A', when: 'כשהקו נתון ומבקשים את רכיבי המעגל' },
      { f: 'PD = VD · ID', what: 'ההספק בדיודה', when: `אחרי שמצאתם את נקודת העבודה. ${L('V · mA = mW')}` },
      { f: 'I = (V - VLED - Vs) / R', what: 'הזרם בנורית: מה שנשאר לנגד, חלקי הנגד', when: `כשהנורית בכיוון ההולכה והמתח גדול מ-${L('VLED')}. ${L('Vs')}: כל מפל קבוע נוסף בענף` },
      { f: 'R = (V - VLED) / I', what: 'נגד ההגבלה לזרם רצוי', when: 'כשבוחרים נגד לנורית' },
      { f: 'V > VLED', what: 'התנאי שהנורית דולקת, כשהיא בכיוון ההולכה', when: 'כשמבקשים תחום מתחים שבו הנורית דולקת' },
      { f: 'Vmax = VLED + Imax · R', what: 'המתח הגדול ביותר שמותר בלי לעבור את הזרם המרבי', when: 'כשנתון הזרם המרבי של הנורית' }
    ],
    compareTitle: 'שלושת המודלים בטבלה אחת',
    compare: [
      ['', 'מודל 1: אידיאלית', 'מודל 2: מקור מתח', 'מודל 3: מקור מתח ונגד'],
      ['כשמוליכה, בתוכה', 'חוט', 'מקור מתח קבוע', 'מקור מתח ונגד קטן'],
      ['המתח עליה', L('VD = 0'), L('VD = 0.7 V'), L('VD = VD0 + ID · rd')],
      ['הזרם במעגל טורי', L('ID = E / R'), L('ID = (E - VD) / R'), L('ID = (E - VD0) / (R + rd)')],
      ['כשאינה מוליכה', 'נתק', 'נתק', 'נתק'],
      ['האופיין', 'קו אנכי על ציר הזרם', `קו אנכי ב-${L('VD')}`, `קו משופע מ-${L('VD0')}`],
      ['מתי משתמשים', 'כשכתוב אידיאלית', `כשנתון ${L('VD')}`, `כשנתונים ${L('VD0')} ו-${L('rd')}`]
    ],
    tableTitle: 'יחידות שכדאי לזכור',
    table: [['10 mA', '0.2 kΩ', '1 V · 1 mA', '0.1 V / 10 mA'], ['0.01 A', '200 Ω', '1 mW', '10 Ω']],
    noteHe: `זרמים כותבים ב-${L('mA')}. כשמחלקים מתח בזרם כדי לקבל התנגדות, ממירים קודם ל-${L('A')}: ${L('0.1 V / 0.01 A = 10 Ω')}.`
  };

  // ---------------------------------------------------------------- personal values (station 5)
  // Short lists of round values. Part A: the source is derived (never picked) from the operating current,
  // so the answers come out clean. Every valid combination is listed once, then one is picked by name.
  const isClean = (x, digits) => { const k = Math.pow(10, digits); return Math.abs(x * k - Math.round(x * k)) < 1e-6; };
  const round = (x, digits) => { const k = Math.pow(10, digits); return Math.round(x * k) / k; };
  const NOT_THESE_CIRCUITS = [[1.5, 50], [3, 50], [2, 60]];          // stations 2 and 3 (and station 2 with the doubled source)

  const SPACE_A = (function () {
    const out = [];
    [0.5, 0.6, 0.7].forEach((VD0) => [5, 10, 20, 25, 40].forEach((rd) => [40, 50, 60, 75, 80, 100, 120, 150, 160, 200].forEach((R) =>
      [10, 12, 15, 16, 20, 24, 25, 30, 40].forEach((IQ) => {
        const e = VD0 + IQ * (R + rd) / 1000;
        if (!isClean(e, 1) || e < 1 - 1e-9 || e > 6 + 1e-9) return;
        const Ev = round(e, 1);
        if (!isClean(Ev / R * 1000, 1)) return;                                         // point A with at most one decimal
        if (D.isReservedSeries({ E_V: Ev, R_ohm: R, VD0_V: VD0, rd_ohm: rd })) return;   // the quiz
        if (Math.abs(Ev - 4) < 1e-9 || (VD0 === 0.6 && rd === 20)) return;              // too close to the quiz
        if (NOT_THESE_CIRCUITS.some((c) => Math.abs(c[0] - Ev) < 1e-9 && c[1] === R)) return;
        if (IQ * rd > 600) return;                                                       // a realistic diode: at most 0.6 V on the internal resistor
        const VQ = VD0 + IQ * rd / 1000, PD = VQ * IQ;
        if (!isClean(PD, 2)) return;
        [10, 20, 30].forEach((I2) => {
          const V2 = VD0 + I2 * rd / 1000;
          if (I2 === IQ || I2 * rd > 800) return;                                        // the given point is not Q, and stays below 1.5 V
          if (Math.abs(V2 - VQ) <= 0.06 * VQ) return;                                    // far enough from Q that typing it cannot pass as VD
          out.push({ E: Ev, R: R, VD0: VD0, rd: rd, IQ: IQ, I2: I2 });
        });
      }))));
    return out;
  })();

  const SPACE_B = (function () {
    const out = [];
    [5, 8, 9, 10, 12].forEach((Vh) => [1.5, 1.8, 2, 2.2, 2.5, 3].forEach((VL) => [100, 150, 200, 250, 300, 400, 500, 600, 800, 1000].forEach((R) => {
      const I1 = (Vh - VL) / R * 1000;
      if (I1 < 4 - 1e-9 || I1 > 25 + 1e-9 || !isClean(I1, 1)) return;
      if (D.isReservedLed({ V_V: Vh, VLED_V: VL, R_ohm: R })) return;
      [0.5, 1, 1.2].forEach((Vl) => {
        if (!(Vl < VL)) return;
        [5, 8, 10, 16, 20].forEach((I2) => {
          if (Math.abs(I2 - I1) < 1e-9 || !isClean((Vh - VL) / I2 * 1000, 0)) return;
          [20, 25, 30].forEach((Imax) => {
            if (!(Imax > I1)) return;
            const Vmax = VL + Imax * R / 1000;
            if (D.isReservedLed({ V_V: Vmax, VLED_V: VL, R_ohm: R }) || (Math.abs(Vmax - 6) < 1e-9 && VL === 2)) return;
            out.push({ Vh: Vh, VLED: VL, R: R, Vl: Vl, I2: I2, Imax: Imax });
          });
        });
      });
    })));
    return out;
  })();

  /** Deterministic: the same name always gets the same two circuits, on every device. */
  function makePersonal(fullName) {
    const pick = global.GuidedLib.personalPicker('u5-diode-guided-v1', fullName);
    const a = pick(SPACE_A), b = pick(SPACE_B);
    return {
      seed: pick.seed,
      E: a.E, R: a.R, VD0: a.VD0, rd: a.rd, IQ: a.IQ, I2: a.I2, V2: round(a.VD0 + a.I2 * a.rd / 1000, 4),
      Vh: b.Vh, VLED: b.VLED, RL: b.R, Vl: b.Vl, IL2: b.I2, Imax: b.Imax
    };
  }

  const paramsText = (p) => 'E=' + sm(p.E) + 'V, R=' + sm(p.R) + 'Ω, (' + sm(p.VD0) + 'V,0)-(' + sm(p.V2) + 'V,' + sm(p.I2) + 'mA)'
    + ' | Vo=' + sm(p.Vh) + 'V, VLED=' + sm(p.VLED) + 'V, R=' + sm(p.RL) + 'Ω, Vlow=' + sm(p.Vl) + 'V, I2=' + sm(p.IL2) + 'mA, Imax=' + sm(p.Imax) + 'mA';

  // ---------------------------------------------------------------- small builders
  const sol3 = (f, s, r) => ({ f, s, r });
  /** an engine derivation block (formula, substitution, result) as a solution block */
  const blk = (b) => (b.lines.length >= 3 ? sol3(b.lines[0], b.lines[1], b.lines[2]) : sol3(b.lines[0], '', b.lines[1]));
  const hint = (cost, html) => ({ cost, html });
  const opt = (html, fb, correct) => ({ html, fb, correct: Boolean(correct) });
  const trap = (val, msgHtml) => ({ val, msgHtml });
  /** Traps that could collide with the right answer, or with an earlier trap, are dropped (personal values). */
  const traps = (expected, list) => {
    const out = [];
    list.forEach((t) => { if (Number.isFinite(t.val) && !close(t.val, expected) && !out.some((o) => close(t.val, o.val))) out.push(t); });
    return out;
  };

  // ================================================================ the activity
  function build(personal) {
    const P = personal;

    // ---------- station 1: what is inside the diode (simulator open) ----------
    const C1 = { E_V: 10, R_ohm: 1000, VD_V: 0.7, VD0_V: 0.7, rd_ohm: 20 };
    const m1 = D.solveSeries(Object.assign({}, C1, { model: 'ideal' }));
    const m2 = D.solveSeries(Object.assign({}, C1, { model: 'source' }));
    const m3 = D.solveSeries(Object.assign({}, C1, { model: 'sourceR' }));
    const rev = D.solveSeries(Object.assign({}, C1, { model: 'source', diodeReversed: true }));
    const small = D.solveSeries(Object.assign({}, C1, { model: 'source', E_V: 0.5 }));
    const d1 = D.deriveSeries(Object.assign({}, C1, { model: 'ideal' }));
    const d2 = D.deriveSeries(Object.assign({}, C1, { model: 'source' }));
    const d3 = D.deriveSeries(Object.assign({}, C1, { model: 'sourceR' }));
    const G1 = { vMax: 11, iMax: 12, char: true, line: true, Q: true };
    // the meters stay covered while the model buttons are free and the four calculations are still ahead
    const H1 = { I: ['s1-i1', 's1-i2', 's1-i3'], VR: ['s1-i1', 's1-i2', 's1-i3'], VD: 's1-vd3' };
    const open1 = (model, extra) => Object.assign({ mode: 'open', panel: 'series', cfg: Object.assign({}, C1, { model: model }), view: 'model', graph: G1 }, extra || {});
    const s1 = {
      id: 's1', short: 'חימום', title: 'חימום: מה יש בתוך הדיודה', img: 'st-valve',
      introHe: 'כמה דקות של תזכורת. כאן הסימולטור פתוח: בוחרים מודל, מזיזים את המקור והופכים את הדיודה.',
      steps: [
        {
          id: 's1-idea', type: 'info', titleHe: 'מחליפים את הדיודה במה שיש בתוכה', img: 'formula',
          bodyHe: `<p>האופיין של דיודה אמיתית עקום, ואי אפשר לחשב איתו ביד. לכן מחליפים דיודה <b>מוליכה</b> ברכיבים שאנחנו מכירים. לכל החלפה כזאת קוראים <b>מודל</b>:</p>
            <ol><li><b>דיודה אידיאלית</b>: בתוכה חוט. ${L('VD = 0')}.</li>
            <li><b>מודל מקור המתח</b>: בתוכה מקור מתח קטן, נגד כיוון הזרם. ${L('VD = 0.7 V')}.</li>
            <li><b>מודל מקור המתח והנגד</b>: אותו מקור, ועוד נגד פנימי קטן ${L('rd')} בטור.</li></ol>
            <p>דיודה ש<b>אינה</b> מוליכה היא נתק, בכל אחד מהמודלים.</p>`,
          sim: open1('sourceR', { free: { model: true }, hide: H1 })
        },
        {
          id: 's1-models', type: 'sim', task: 'models', titleHe: 'מציצים לתוך הדיודה',
          bodyHe: `<p>בסימולטור: מקור ${L('E = 10 V')}, נגד ${L('R = 1 kΩ')} ודיודה בממתח קדמי.</p>
            <p class="do">עברו בין שלושת המודלים בכפתורים שמעל המעגל, והביטו מה מופיע בתוך הקופסה המקווקווה של הדיודה ואיך משתנה האופיין בגרף.</p>`,
          taskWaitHe: 'ממתין: בחרו כל אחד משלושת המודלים...', taskDoneHe: 'ראיתם את שלושת המודלים ✓',
          afterHe: 'קו העבודה האדום לא זז כשמחליפים מודל: הוא תלוי רק במקור ובנגד. רק האופיין משתנה.',
          sim: open1('ideal', { free: { model: true }, check: { kind: 'models' }, hide: H1 })
        },
        {
          id: 's1-i1', type: 'num', skill: 'models', pts: 2, titleHe: 'מודל 1: הזרם',
          bodyHe: `<p>הסימולטור נעול על מודל 1, ומד הזרם מכוסה: קודם מחשבים.</p><p class="ask">חשבו את הזרם במעגל ${L('ID')} כשהדיודה אידיאלית, ב-${L('mA')}.</p>`,
          unit: 'mA', expected: m1.ID_mA,
          traps: traps(m1.ID_mA, [trap(m2.ID_mA, `זה הזרם של מודל 2. בדיודה אידיאלית אין מתח בכלל: ${L('VD = 0')}.`)]),
          hints: [hint(1, `בתוך הדיודה חוט, ולכן כל ${L('10 V')} על הנגד: ${L('ID = E / R = 10 V / 1 kΩ')}`)],
          solution: [blk(d1[0])], found: 'ID(1) = ' + fI(m1.ID_mA),
          afterHe: 'זה הזרם הגדול ביותר שהמעגל הזה יכול להעביר: כל מתח המקור על הנגד.',
          sim: open1('ideal', { hide: { I: 's1-i1', VR: 's1-i1' } })
        },
        {
          id: 's1-i2', type: 'num', skill: 'models', pts: 2, titleHe: 'מודל 2: הזרם',
          bodyHe: `<p>עכשיו בתוך הדיודה מקור מתח של ${L('VD = 0.7 V')}.</p><p class="ask">חשבו את הזרם ${L('ID')}, ב-${L('mA')}.</p>`,
          unit: 'mA', expected: m2.ID_mA,
          traps: traps(m2.ID_mA, [trap(m1.ID_mA, `לא החסרתם את ${L('VD')}. המקור הפנימי מחובר נגד המקור, ולכן לנגד נשאר רק ${L('10 V - 0.7 V')}.`),
            trap((C1.E_V + C1.VD_V) / C1.R_ohm * 1000, `חיברתם את ${L('0.7 V')}. המקור הפנימי לוקח מתח מהמקור: מחסירים.`)]),
          hints: [hint(1, `${L('ID = (E - VD) / R')}`)],
          solution: [blk(d2[0])], found: 'ID(2) = ' + fI(m2.ID_mA),
          sim: open1('source', { hide: { I: 's1-i2', VR: 's1-i2' } })
        },
        {
          id: 's1-i3', type: 'num', skill: 'models', pts: 2, titleHe: 'מודל 3: הזרם',
          bodyHe: `<p>במודל 3: ${L('VD0 = 0.7 V')} ונגד פנימי ${L('rd = 20 Ω')}.</p><p class="ask">חשבו את הזרם ${L('ID')}, ב-${L('mA')}.</p>`,
          unit: 'mA', expected: m3.ID_mA,
          traps: traps(m3.ID_mA, [trap(m2.ID_mA, `שכחתם את ${L('rd')}. הנגד הפנימי בטור לנגד של המעגל: ${L('R + rd')}.`),
            trap(m1.ID_mA, `זה הזרם של דיודה אידיאלית. במודל 3 מחסירים את ${L('VD0')} ומוסיפים את ${L('rd')}.`)]),
          hints: [hint(1, `${L('ID = (E - VD0) / (R + rd)')}, עם ${L('R + rd = 1020 Ω')}`)],
          solution: [blk(d3[0])], found: 'ID(3) = ' + fI(m3.ID_mA),
          sim: open1('sourceR', { hide: { I: 's1-i3', VR: 's1-i3', VD: 's1-i3' } })
        },
        {
          id: 's1-vd3', type: 'num', skill: 'models', pts: 2, titleHe: 'מודל 3: המתח על הדיודה',
          bodyHe: `<p class="ask">חשבו את המתח על הדיודה ${L('VD')} במודל 3.</p>`,
          unit: 'V', expected: m3.VD_V,
          traps: traps(m3.VD_V, [trap(C1.VD0_V, `זה רק המקור הפנימי. על הנגד הפנימי נופל עוד ${L('ID · rd')}.`),
            trap(m3.ID_mA / 1000 * C1.rd_ohm, `זה רק המפל על הנגד הפנימי. מוסיפים לו את ${L('VD0')}.`)]),
          hints: [hint(1, `${L('VD = VD0 + ID · rd')}, עם ${L('ID')} באמפר: ${L(fI(m3.ID_mA) + ' = ' + D.fmtNum(m3.ID_mA / 1000, 5) + ' A')}`)],
          solution: [blk(d3[1])], found: 'VD(3) = ' + fV(m3.VD_V),
          afterHe: `${L(fV(m3.VD_V))} ולא ${L('0.7 V')}: במודל 3 המתח על הדיודה גדל מעט עם הזרם.`,
          sim: open1('sourceR', { hide: { VD: 's1-vd3', VR: 's1-vd3' } })
        },
        {
          id: 's1-close', type: 'mc', skill: 'models', pts: 1, titleHe: 'למה שלושת הזרמים קרובים?',
          bodyHe: `<p>יצא ${L(fI(m1.ID_mA))}, ${L(fI(m2.ID_mA))} ו-${L(fI(m3.ID_mA))}: כמעט אותו זרם.</p><p class="ask">למה?</p>`,
          options: [
            opt(`מתח המקור (${L('10 V')}) גדול בהרבה מהמתח על הדיודה, ולכן מה שהדיודה לוקחת כמעט לא משנה`, 'נכון. עם מקור קטן, למשל 1.5 וולט, ההבדל בין המודלים גדול, ואז המודל שבוחרים קובע את התשובה.', true),
            opt('כי שלושת המודלים תמיד נותנים אותו זרם', 'לא תמיד. כשהמקור קטן ומתקרב ל-0.7 וולט, ההבדלים גדולים מאוד.'),
            opt('כי הנגד הפנימי קטן', `זה מסביר רק את ההבדל בין מודל 2 למודל 3. בין מודל 1 למודל 2 אין נגד פנימי בכלל: שם ההבדל הוא ${L('0.7 V')} מתוך ${L('10 V')}.`)
          ],
          sim: open1('sourceR', { free: { model: true } })
        },
        {
          id: 's1-flip', type: 'sim', task: 'flip', titleHe: 'הופכים את הדיודה',
          bodyHe: `<p class="do">לחצו על "הפיכת הדיודה" בסימולטור, והביטו מה קורה בתוך הקופסה של הדיודה ולזרם.</p>`,
          taskWaitHe: 'ממתין: הפכו את הדיודה...', taskDoneHe: 'הדיודה בממתח אחורי ✓',
          afterHe: 'בממתח אחורי הדיודה אינה מוליכה בשום מודל: במקומה נתק, והזרם אפס.',
          sim: open1('source', { free: { flip: true }, check: { kind: 'flip' }, hide: { VD: 's1-rev', VR: 's1-rev' } })
        },
        {
          id: 's1-rev', type: 'mc', skill: 'conduct', pts: 2, titleHe: 'מה מראה מד המתח על הדיודה?',
          bodyHe: `<p>הדיודה הפוכה, המקור עדיין ${L('10 V')} והנגד ${L('1 kΩ')}.</p><p class="ask">מד מתח מחובר על הדיודה. כמה הוא מראה (בגודלו)?</p>`,
          options: [
            opt(`${L(fV(Math.abs(rev.VD_V)))}: כל מתח המקור`, `נכון. אין זרם, ולכן אין מפל על הנגד ${L('VR = 0')}, וכל מתח המקור נופל על הנתק.`, true),
            opt(L('0 V'), 'דיודה חוסמת אינה "אפס וולט". היא נתק, ועל נתק יכול ליפול מתח גדול. כאן כל מתח המקור.'),
            opt(L(fV(C1.VD_V)), `${L('0.7 V')} נופלים על דיודה שמוליכה. דיודה הפוכה אינה מוליכה, ואין בה מקור פנימי פעיל.`),
            opt(L(fV(m2.VR_V)), `${L(fV(m2.VR_V))} הוא המתח על הנגד כשהדיודה מוליכה. כשהיא הפוכה אין זרם, ולכן על הנגד אין מתח בכלל.`)
          ],
          sim: open1('source', { cfg: Object.assign({}, C1, { model: 'source', diodeReversed: true }), hide: { VD: 's1-rev', VR: 's1-rev' } })
        },
        {
          id: 's1-small', type: 'mc', skill: 'conduct', pts: 2, titleHe: 'מקור קטן ממתח הסף',
          bodyHe: `<p>הדיודה שוב בממתח קדמי, אבל המקור עכשיו ${L('E = 0.5 V')}. הדיודה במודל 2, ${L('VD = 0.7 V')}.</p><p class="ask">האם הדיודה מוליכה?</p>`,
          options: [
            opt(`לא. ${L('0.5 V < 0.7 V')}: הזרם ${L('0 mA')}, ועל הדיודה ${L(fV(small.VD_V))}`, 'נכון. מוציאים את הדיודה בדמיון: המתח שמגיע אליה קטן ממתח הסף, ולכן היא נתק וכל מתח המקור עליה.', true),
            opt(`כן, והזרם ${L(fI((0.5 - C1.VD_V) / C1.R_ohm * 1000))}`, 'זרם שלילי בדיודה פירושו שהנחנו שהיא מוליכה, וההנחה לא נכונה. דיודה לא מעבירה זרם הפוך: היא נתק.'),
            opt(`לא, ועל הדיודה ${L('0 V')}`, 'נכון שאינה מוליכה, אבל נתק אינו אפס וולט: אין מפל על הנגד, ולכן כל מתח המקור נופל על הדיודה.'),
            opt(`כן, והזרם ${L(fI(0.5 / C1.R_ohm * 1000))}`, 'זה החישוב של דיודה אידיאלית. במודל 2 הדיודה צריכה לפחות 0.7 וולט כדי להתחיל להוליך.')
          ],
          afterHe: 'כך בודקים בכל שאלה: מוציאים את הדיודה, מודדים בדמיון את המתח שמגיע אליה, ומשווים למתח הסף.',
          sim: open1('source', { cfg: Object.assign({}, C1, { model: 'source', E_V: 0.5 }), view: 'symbol',
            hide: { I: 's1-small', VD: 's1-small', VR: 's1-small', state: 's1-small' }, graph: Object.assign({}, G1, { vMax: 1, iMax: 1, after: 's1-small' }) })
        }
      ]
    };

    // ---------- station 2: the load line and the operating point (simulator open) ----------
    const C2 = { E_V: 1.5, R_ohm: 50, model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 };
    const ll2 = D.loadLine(C2.E_V, C2.R_ohm);
    const q2 = D.solveSeries(C2);
    const q2x = D.solveSeries(Object.assign({}, C2, { E_V: 3 }));
    const ll2r = D.loadLine(C2.E_V, 100);
    const back2 = D.circuitFromLoadLine(6, 12);
    const dl2 = D.deriveLoadLine(C2.E_V, C2.R_ohm), ds2 = D.deriveSeries(C2), ds2x = D.deriveSeries(Object.assign({}, C2, { E_V: 3 }));
    const dfl = D.deriveCircuitFromLoadLine(6, 12);
    const G2 = { vMax: 1.8, iMax: 36, char: true, A: 's2-a', B: 's2-b', line: 's2-draw', Q: ['s2-iq', 's2-vq'],
      hideTicks: [['x', 'all', 's2-vq', 'line'], ['y', 'all', 's2-iq', 'line']] };
    const H2 = { I: 's2-iq', VR: 's2-vq', VD: 's2-vq' };            // VR = E - VD: covered until VD is found
    const open2 = (extra) => Object.assign({ mode: 'open', panel: 'series', cfg: C2, view: 'model', graph: G2, hide: H2 }, extra || {});
    const G2x = { vMax: 3.3, iMax: 66, char: true, line: true, Q: true, hideTicks: [['x', 'all', 's2-i3'], ['y', 'all', 's2-i3']] };
    const H2x = { I: 's2-i3', VR: 's2-i3', VD: 's2-i3' };
    const s2 = {
      id: 's2', short: 'קו העבודה', title: 'קו העבודה ונקודת העבודה', img: 'st-lines',
      introHe: 'שני קווים על גרף אחד. קודם מחשבים, ורק אחר כך הסימולטור מראה.',
      steps: [
        {
          id: 's2-idea', type: 'info', titleHe: 'שני קווים, נקודה אחת', img: 'hint',
          bodyHe: `<p>בסימולטור: מקור ${L('E = 1.5 V')}, נגד ${L('R = 50 Ω')}, ודיודה במודל 3 עם ${L('VD0 = 0.6 V')} ו-${L('rd = 10 Ω')}.</p>
            <ul><li>ה<b>אופיין</b> (כחול): כל הצירופים של מתח וזרם שהדיודה מרשה.</li>
            <li><b>קו העבודה</b> (אדום): כל הצירופים שהמקור והנגד מרשים.</li></ul>
            <p>המעגל יושב בנקודה היחידה שנמצאת על שניהם: <b>נקודת העבודה</b> ${T('Q')}. המדים מכוסים: את המספרים מוצאים קודם בחישוב.</p>`,
          sim: open2()
        },
        {
          id: 's2-a', type: 'num', skill: 'loadline', pts: 2, titleHe: 'הנקודה A: מקצרים את הדיודה',
          bodyHe: `<p>מה היה הזרם אילו לא היה נופל על הדיודה מתח בכלל? זו הנקודה ${T('A')}, על ציר הזרם.</p><p class="ask">חשבו את הזרם בנקודה ${T('A')}, ב-${L('mA')}.</p>`,
          unit: 'mA', expected: ll2.A.I_mA,
          traps: traps(ll2.A.I_mA, [trap(ll2.A.I_mA / 1000, `זה באמפר. התשובה ב-${L('mA')}: כפלו ב-${L('1000')}.`),
            trap((C2.E_V - C2.VD0_V) / C2.R_ohm * 1000, `החסרתם את ${L('VD0')}. בנקודה ${T('A')} הדיודה מקוצרת: אין עליה מתח בכלל.`)]),
          hints: [hint(1, `בקצר כל מתח המקור על הנגד: ${L('ID(A) = E / R = 1.5 V / 50 Ω')}`)],
          solution: [blk(dl2[0])], found: 'A: ' + fI(ll2.A.I_mA),
          sim: open2()
        },
        {
          id: 's2-b', type: 'num', skill: 'loadline', pts: 1, titleHe: 'הנקודה B: מנתקים את הדיודה',
          bodyHe: `<p>ומה היה המתח על הדיודה אילו לא זרם זרם בכלל? זו הנקודה ${T('B')}, על ציר המתח.</p><p class="ask">מהו המתח בנקודה ${T('B')}?</p>`,
          unit: 'V', expected: ll2.B.V_V,
          traps: traps(ll2.B.V_V, [trap(C2.E_V - C2.VD0_V, `החסרתם את ${L('VD0')}. בנקודה ${T('B')} הדיודה מנותקת: בלי זרם אין מפל על הנגד, וכל מתח המקור מגיע אל הדיודה.`), trap(0, 'אפס הוא הזרם בנקודה B. המתח בה הוא כל מתח המקור.')]),
          hints: [],
          solution: [blk(dl2[1])], found: 'B: ' + fV(ll2.B.V_V),
          sim: open2()
        },
        {
          id: 's2-draw', type: 'sim', task: 'line', titleHe: 'משרטטים את קו העבודה',
          bodyHe: `<p class="do">לחצו בסימולטור על "שרטטו את קו העבודה": קו ישר מ-${T('A')} אל ${T('B')}.</p>`,
          taskWaitHe: 'ממתין: שרטטו את הקו בסימולטור...', taskDoneHe: 'הקו משורטט ✓',
          afterHe: 'הקו האדום חותך את האופיין בנקודה אחת. את המספרים שלה מוצאים עכשיו בחישוב, ולכן המספרים על הצירים מכוסים.',
          sim: open2({ lineButton: true, check: { kind: 'line' } })
        },
        {
          id: 's2-iq', type: 'num', skill: 'qpoint', pts: 2, titleHe: 'הזרם בנקודת העבודה',
          bodyHe: `<p>בנקודת המפגש הזרם של קו העבודה שווה לזרם של האופיין. מההשוואה יוצאת הנוסחה של מודל 3.</p><p class="ask">חשבו את הזרם ${L('ID')} בנקודת העבודה, ב-${L('mA')}.</p>`,
          unit: 'mA', expected: q2.ID_mA,
          traps: traps(q2.ID_mA, [trap((C2.E_V - C2.VD0_V) / C2.R_ohm * 1000, `שכחתם את ${L('rd')}: ${L('R + rd = 60 Ω')}.`),
            trap(ll2.A.I_mA, `זו הנקודה ${T('A')}, הזרם בקצר. הדיודה לוקחת חלק מהמתח, ולכן הזרם קטן יותר.`),
            trap(C2.E_V / (C2.R_ohm + C2.rd_ohm) * 1000, `שכחתם להחסיר את ${L('VD0')}.`)]),
          hints: [hint(1, `${L('ID = (E - VD0) / (R + rd) = (1.5 V - 0.6 V) / 60 Ω')}`)],
          solution: [blk(ds2[0])], found: 'ID(Q) = ' + fI(q2.ID_mA),
          sim: open2()
        },
        {
          id: 's2-vq', type: 'num', skill: 'qpoint', pts: 2, titleHe: 'המתח בנקודת העבודה',
          bodyHe: `<p class="ask">חשבו את המתח על הדיודה ${L('VD')} בנקודת העבודה.</p>`,
          unit: 'V', expected: q2.VD_V,
          traps: traps(q2.VD_V, [trap(C2.VD0_V, `זה מתח הסף בלבד. על הנגד הפנימי נופל עוד ${L('ID · rd')}.`),
            trap(q2.ID_mA / 1000 * C2.rd_ohm, `זה רק המפל על ${L('rd')}. מוסיפים את ${L('VD0')}.`)]),
          hints: [hint(1, `${L('VD = VD0 + ID · rd = 0.6 V + 0.015 A · 10 Ω')}`)],
          solution: [blk(ds2[1])], found: 'VD(Q) = ' + fV(q2.VD_V),
          afterHe: `עכשיו ${T('Q')} מסומנת על הגרף, והמדים בסימולטור מראים בדיוק את מה שחישבתם.`,
          sim: open2()
        },
        {
          id: 's2-pred', type: 'mc', skill: 'qpoint', pts: 2, titleHe: 'ניבוי: מכפילים את המקור',
          bodyHe: `<p>מחליפים את המקור במקור של ${L('3 V')}, פי שניים.</p><p class="ask">מה יקרה לזרם בנקודת העבודה?</p>`,
          options: [
            opt('יגדל ביותר מפי שניים', `נכון. מתח הסף נשאר ${L('0.6 V')}, ולכן המתח שנשאר לנגדים גדל מ-${L('0.9 V')} ל-${L('2.4 V')}: יותר מפי שניים.`, true),
            opt('יגדל בדיוק פי שניים', `כך היה בלי מתח סף. הדיודה לוקחת ${L('0.6 V')} גם במקור הגדול, ולכן לנגדים נשאר יותר מפי שניים.`),
            opt('יגדל, אבל פחות מפי שניים', 'הנגד הפנימי לא "בולע" את התוספת: הוא בטור לנגד, ושניהם קבועים. מה שגדל הוא המתח שנשאר להם.'),
            opt('לא ישתנה: הדיודה מחזיקה זרם קבוע', 'הדיודה מחזיקה מתח כמעט קבוע, לא זרם. הזרם נקבע על ידי מה שנשאר לנגד.')
          ],
          sim: open2()
        },
        {
          id: 's2-e3', type: 'sim', task: 'E3', titleHe: 'מזיזים את המקור',
          bodyHe: `<p class="do">גררו את מחוון המקור עד ${L('3 V')}, והביטו בקו העבודה. המדים מכוסים: את הזרם החדש מחשבים בשלב הבא.</p>`,
          taskWaitHe: 'ממתין: הביאו את המקור ל-3V...', taskDoneHe: 'המקור על 3V ✓',
          afterHe: `הקו זז במקביל לעצמו: ${T('A')} ו-${T('B')} התרחקו מהראשית, והשיפוע לא השתנה כי הנגד לא השתנה.`,
          sim: open2({ cfg: C2, graph: G2x, hide: H2x, free: { E: true }, Erange: [0.5, 3.2, 0.1], check: { kind: 'E', E_V: 3 } })
        },
        {
          id: 's2-i3', type: 'num', skill: 'qpoint', pts: 2, titleHe: 'הזרם החדש',
          bodyHe: `<p class="ask">חשבו את הזרם בנקודת העבודה כשהמקור ${L('3 V')}, ב-${L('mA')}.</p>`,
          unit: 'mA', expected: q2x.ID_mA,
          traps: traps(q2x.ID_mA, [trap(2 * q2.ID_mA, `הכפלתם את ${L('15 mA')}. מתח הסף לא הוכפל, ולכן הזרם גדל ביותר מפי שניים.`),
            trap(3 / C2.R_ohm * 1000, `זו הנקודה ${T('A')} של הקו החדש. הדיודה לוקחת חלק מהמתח.`),
            trap((3 - C2.VD0_V) / C2.R_ohm * 1000, `שכחתם את ${L('rd')}.`)]),
          hints: [hint(1, `אותה נוסחה עם ${L('E = 3 V')}: ${L('ID = (3 V - 0.6 V) / 60 Ω')}`)],
          solution: [blk(ds2x[0])], found: 'ID(3V) = ' + fI(q2x.ID_mA),
          afterHe: `מ-${L(fI(q2.ID_mA))} ל-${L(fI(q2x.ID_mA))}: יותר מפי שניים, כמו שניבאתם.`,
          sim: open2({ cfg: Object.assign({}, C2, { E_V: 3 }), graph: G2x, hide: H2x })
        },
        {
          id: 's2-r2', type: 'mc', skill: 'loadline', pts: 2, titleHe: 'מכפילים את הנגד',
          bodyHe: `<p>חוזרים למקור של ${L('1.5 V')}, ומחליפים את הנגד בנגד של ${L('100 Ω')}.</p><p class="ask">איזו נקודה של קו העבודה זזה?</p>`,
          options: [
            opt(`${T('A')} יורדת ל-${L(fI(ll2r.A.I_mA))}, ו-${T('B')} נשארת ב-${L(fV(ll2r.B.V_V))}`, `נכון. ${T('B')} תלויה רק במקור, ${T('A')} היא ${L('E / R')}. הקו נעשה שטוח יותר, ונקודת העבודה יורדת לאורך האופיין.`, true),
            opt(`${T('B')} זזה ימינה, ו-${T('A')} נשארת`, `${T('B')} היא מתח המקור, והמקור לא השתנה. הנגד משפיע רק על ${L('E / R')}.`),
            opt('שתי הנקודות זזות, והקו זז במקביל לעצמו', 'קו שזז במקביל לעצמו הוא מה שקורה כשמשנים את המקור. נגד אחר משנה את השיפוע.'),
            opt('אף אחת: הקו תלוי רק במקור', `הקו תלוי במקור ובנגד. הנקודה ${T('A')} היא ${L('E / R')}.`)
          ],
          sim: open2({ graph: Object.assign({}, G2, { hideTicks: [], ghosts: [{ after: 's2-r2', E_V: C2.E_V, R_ohm: 100, label: 'R = 100 Ω' }] }), hide: {} })
        },
        {
          id: 's2-fromline', type: 'num', skill: 'fromline', pts: 3, titleHe: 'בכיוון ההפוך: מהקו אל הנגד',
          bodyHe: `<p>כמו בבגרות 2021 עם הטרנזיסטור: בסימולטור קו עבודה של מעגל אחר. הוא חותך את ציר המתח ב-${L('6 V')} ואת ציר הזרם ב-${L('12 mA')}.</p><p class="ask">מהי התנגדות הנגד ${L('R')} של המעגל, באוהם?</p>`,
          unit: 'Ω', expected: back2.R_ohm,
          traps: traps(back2.R_ohm, [trap(back2.R_ohm / 1000, `זה ב-${L('kΩ')}. התשובה באוהם.`),
            trap(6 * 12, `הכפלתם. ${L('R = E / Imax')}: מחלקים את המתח בזרם.`),
            trap(12 / 6, `חילקתם זרם במתח. ${L('R = E / Imax')}, והזרם באמפר.`)]),
          hints: [hint(1, `${L('R = E / Imax')}`), hint(1, `${L('R = 6 V / 0.012 A')}`)],
          solution: [blk(dfl[1])], found: 'R = ' + fR(back2.R_ohm),
          afterHe: 'שני שיפועים, שני נגדים: שיפוע האופיין נותן את rd, ושיפוע קו העבודה נותן את R. בטרנזיסטור כך מוצאים את נגד הקולט.',
          sim: { mode: 'open', panel: 'series', cfg: { E_V: back2.E_V, R_ohm: back2.R_ohm, model: 'source', VD_V: 0.7 }, view: 'symbol',
            hide: { R: 's2-fromline', I: true, VD: true, VR: true, state: true },
            graph: { vMax: 7, iMax: 14, char: false, line: true, A: true, B: true, givenAB: true, keepTicks: true }, bare: true }
        }
      ]
    };

    // ---------- station 3: an old exam question - characteristic and operating point (compute mode) ----------
    const m3c = D.modelFromTwoPoints(0.6, 0, 0.7, 10);
    const C3 = { E_V: 2, R_ohm: 60, model: 'sourceR', VD0_V: m3c.VD0_V, rd_ohm: m3c.rd_ohm };
    const ll3 = D.loadLine(C3.E_V, C3.R_ohm);
    const q3 = D.solveSeries(C3);
    const dm3 = D.deriveModelFromPoints(0.6, 0, 0.7, 10), dl3 = D.deriveLoadLine(C3.E_V, C3.R_ohm), ds3 = D.deriveSeries(C3);
    const comp3 = (extra) => Object.assign({
      mode: 'compute', panel: 'series', cfg: C3, view: 'symbol', modelView: 's3-model',
      given: ['E = 2 V', 'R = 60 Ω', 'D: (0.7 V, 10 mA)'],
      graph: { vMax: 2.2, iMax: 42, char: true, given: [{ V_V: 0.7, I_mA: 10, label: '(0.7 V, 10 mA)' }],
        threshold: 's3-vd0', slope: { after: 's3-rd', V1_V: 0.6, I1_mA: 0, V2_V: 1, I2_mA: 40 },
        A: 's3-a', B: 's3-b', line: ['s3-a', 's3-b'], Q: ['s3-iq', 's3-vq'],
        hideTicks: [['y', 'all', 's3-iq', 'line'], ['x', 'all', 's3-vq', 'line']],
        ghosts: [{ after: 's3-bigr', E_V: C3.E_V, R_ohm: 120 }] }
    }, extra || {});
    const s3 = {
      id: 's3', short: 'אופיין', title: 'שאלת אופיין ונקודת עבודה', img: 'st-curve',
      introHe: 'שאלה מלאה, סעיף אחרי סעיף. הסימולטור במצב חישוב: רואים את המעגל ואת האופיין, וכל מה שתמצאו נוסף אליהם.',
      question: {
        sourceHe: 'לפי שאלת בגרות ישנה (מתוך החומר של המגמה)',
        textHe: `<p>באיור מעגל טורי: מקור ${L('E = 2 V')}, נגד ${L('R = 60 Ω')} ודיודה ${T('D')}. לצידו האופיין של הדיודה.</p>
          <ol class="heb"><li>מצאו מהאופיין את מתח הסף ואת ההתנגדות הדינמית של הדיודה.</li>
          <li>מצאו את שתי הנקודות של קו העבודה, ושרטטו אותו על האופיין.</li>
          <li>חשבו את נקודת העבודה של הדיודה, ובדקו שהקו עובר בה.</li>
          <li>חשבו את ההספק בדיודה.</li></ol>`,
        figs: [{ src: 'char-question.png', cap: 'המעגל והאופיין של הדיודה', wide: true }]
      },
      steps: [
        {
          id: 's3-vd0', type: 'num', skill: 'fromchar', pts: 2, titleHe: 'סעיף א: מתח הסף',
          bodyHe: `<p class="ask">קראו מהאופיין: באיזה מתח הוא מתחיל לעלות?</p>`,
          unit: 'V', expected: m3c.VD0_V,
          traps: traps(m3c.VD0_V, [trap(0.7, `${L('0.7 V')} הוא המתח של הנקודה המסומנת, שבה כבר זורמים ${L('10 mA')}. מתח הסף הוא המקום שבו הקו עוזב את ציר המתח.`),
            trap(0.5, 'קראו שוב בגרף שבסימולטור: בין 0.5 ל-1 יש קווי רשת דקים כל 0.1 וולט.')]),
          hints: [hint(1, 'עד מתח הסף הקו צמוד לציר המתח (אין זרם). חפשו את הנקודה שבה הוא מתחיל לטפס')],
          solution: [sol3('ID = 0  עד  VD = VD0', '\u2067הקו עוזב את ציר המתח ב-0.6V\u2069', 'VD0 = ' + fV(m3c.VD0_V))], found: 'VD0 = ' + fV(m3c.VD0_V),
          afterHe: 'זה המקור הפנימי של הדיודה: המתח שהיא "לוקחת" לפני שהיא מתחילה להוליך.',
          sim: comp3()
        },
        {
          id: 's3-rd', type: 'num', skill: 'fromchar', pts: 4, titleHe: 'סעיף א: ההתנגדות הדינמית',
          bodyHe: `<p>השיפוע של הקטע המוליך נותן את הנגד הפנימי. בחרו שתי נקודות על הקטע: ${L('(0.6 V, 0 mA)')} ו-${L('(0.7 V, 10 mA)')}.</p><p class="ask">חשבו את ההתנגדות הדינמית ${L('rd')}, באוהם.</p>`,
          unit: 'Ω', expected: m3c.rd_ohm,
          traps: traps(m3c.rd_ohm, [trap(m3c.rd_ohm / 1000, `חילקתם וולט ב-${L('mA')}. המירו: ${L('10 mA = 0.01 A')}.`),
            trap(0.7 / 0.01, `חילקתם מתח בזרם בנקודה אחת. ${L('rd')} הוא יחס בין <b>שינויים</b>: ${L('ΔVD / ΔID')}.`),
            trap(10 / 0.1, `חילקתם זרם במתח. ההתנגדות היא שינוי המתח חלקי שינוי הזרם.`)]),
          hints: [hint(1, `${L('rd = ΔVD / ΔID = (V2 - V1) / (I2 - I1)')}`), hint(2, `${L('rd = (0.7 V - 0.6 V) / (0.01 A - 0 A)')}`)],
          solution: [blk(dm3[0])], found: 'rd = ' + fR(m3c.rd_ohm),
          afterHe: 'קטע תלול יותר היה נותן נגד פנימי קטן יותר. קטע אנכי לגמרי: אין נגד פנימי, וזה מודל 2.',
          sim: comp3()
        },
        {
          id: 's3-model', type: 'mc', skill: 'models', pts: 2, titleHe: 'איזה מודל זה?',
          bodyHe: `<p class="ask">לפי מה שמצאתם, באיזה מודל צריך לפתור את המעגל?</p>`,
          options: [
            opt(`מודל 3: מקור פנימי ${L(fV(m3c.VD0_V))} ונגד פנימי ${L(fR(m3c.rd_ohm))}`, 'נכון. אופיין משופע שמתחיל במתח סף הוא בדיוק מודל 3. עכשיו המעגל בסימולטור מראה מה יש בתוך הדיודה.', true),
            opt(`מודל 2: מקור פנימי ${L('0.7 V')}`, 'במודל 2 האופיין אנכי. כאן הוא משופע, ולכן יש גם נגד פנימי.'),
            opt('מודל 1: דיודה אידיאלית', 'האופיין של דיודה אידיאלית הוא ציר הזרם עצמו. כאן יש מתח סף ושיפוע.')
          ],
          sim: comp3()
        },
        {
          id: 's3-a', type: 'num', skill: 'loadline', pts: 3, titleHe: 'סעיף ב: הנקודה A',
          bodyHe: `<p class="ask">חשבו את הנקודה ${T('A')} של קו העבודה, על ציר הזרם, ב-${L('mA')}.</p>`,
          unit: 'mA', expected: ll3.A.I_mA,
          traps: traps(ll3.A.I_mA, [trap(ll3.A.I_mA / 1000, `זה באמפר. התשובה ב-${L('mA')}.`),
            trap((C3.E_V - C3.VD0_V) / C3.R_ohm * 1000, `החסרתם את ${L('VD0')}. בנקודה ${T('A')} מקצרים את הדיודה: אין עליה מתח.`)]),
          hints: [hint(1, `מקצרים את הדיודה: ${L('ID(A) = E / R')}`), hint(1, `${L('ID(A) = 2 V / 60 Ω')}`)],
          solution: [blk(dl3[0])], found: 'A: ' + fI(ll3.A.I_mA),
          sim: comp3()
        },
        {
          id: 's3-b', type: 'num', skill: 'loadline', pts: 2, titleHe: 'סעיף ב: הנקודה B',
          bodyHe: `<p class="ask">מהי הנקודה ${T('B')} של קו העבודה, על ציר המתח?</p>`,
          unit: 'V', expected: ll3.B.V_V,
          traps: traps(ll3.B.V_V, [trap(C3.E_V - C3.VD0_V, `החסרתם את ${L('VD0')}. בנקודה ${T('B')} מנתקים את הדיודה: אין זרם, וכל מתח המקור מגיע אליה.`)]),
          hints: [hint(1, 'מנתקים את הדיודה: בלי זרם אין מפל על הנגד')],
          solution: [blk(dl3[1])], found: 'B: ' + fV(ll3.B.V_V),
          afterHe: `שתי הנקודות ידועות, ולכן קו העבודה משורטט עכשיו על האופיין.`,
          sim: comp3()
        },
        {
          id: 's3-pred', type: 'mc', skill: 'qpoint', pts: 2, titleHe: 'ניבוי: המתח בנקודת העבודה',
          bodyHe: `<p class="ask">לפני החישוב: המתח על הדיודה בנקודת העבודה יהיה ${L('0.6 V')}, יותר, או פחות?</p>`,
          options: [
            opt(`יותר מ-${L('0.6 V')}`, `נכון. עובר זרם, ולכן על הנגד הפנימי נופל עוד ${L('ID · rd')} מעבר למתח הסף.`, true),
            opt(`בדיוק ${L('0.6 V')}`, `${L('0.6 V')} הוא המתח כשהזרם עוד אפס. במודל 3 המתח גדל עם הזרם.`),
            opt(`פחות מ-${L('0.6 V')}`, 'מתחת למתח הסף הדיודה אינה מוליכה בכלל. כאן היא מוליכה, ולכן המתח עליה לפחות מתח הסף.')
          ],
          sim: comp3()
        },
        {
          id: 's3-iq', type: 'num', skill: 'qpoint', pts: 5, titleHe: 'סעיף ג: הזרם בנקודת העבודה',
          bodyHe: `<p class="ask">חשבו את הזרם ${L('ID')} בנקודת העבודה, ב-${L('mA')}.</p>`,
          unit: 'mA', expected: q3.ID_mA,
          traps: traps(q3.ID_mA, [trap((C3.E_V - C3.VD0_V) / C3.R_ohm * 1000, `שכחתם את ${L('rd')}: הוא בטור לנגד, ${L('R + rd')}.`),
            trap(ll3.A.I_mA, `זו הנקודה ${T('A')}: הזרם בקצר. הדיודה לוקחת חלק מהמתח.`),
            trap(C3.E_V / (C3.R_ohm + C3.rd_ohm) * 1000, `שכחתם להחסיר את ${L('VD0')}.`)]),
          hints: [hint(1, `${L('ID = (E - VD0) / (R + rd)')}`), hint(2, `${L('ID = (2 V - 0.6 V) / (60 Ω + 10 Ω)')}`)],
          solution: [blk(ds3[0])], found: 'ID(Q) = ' + fI(q3.ID_mA),
          sim: comp3()
        },
        {
          id: 's3-vq', type: 'num', skill: 'qpoint', pts: 4, titleHe: 'סעיף ג: המתח על הדיודה',
          bodyHe: `<p class="ask">חשבו את המתח על הדיודה ${L('VD')} בנקודת העבודה.</p>`,
          unit: 'V', expected: q3.VD_V,
          traps: traps(q3.VD_V, [trap(C3.VD0_V, `זה מתח הסף בלבד. מוסיפים את המפל על הנגד הפנימי.`),
            trap(0.7, `${L('0.7 V')} הוא המתח של הנקודה המסומנת על האופיין, שבה ${L('10 mA')}. בנקודת העבודה הזרם אחר.`),
            trap(q3.ID_mA / 1000 * C3.rd_ohm, `זה רק המפל על ${L('rd')}. מוסיפים את ${L('VD0')}.`)]),
          hints: [hint(1, `${L('VD = VD0 + ID · rd')}`), hint(2, `${L('VD = 0.6 V + 0.02 A · 10 Ω')}`)],
          solution: [blk(ds3[1])], found: 'VD(Q) = ' + fV(q3.VD_V),
          afterHe: `${T('Q')} מסומנת עכשיו על הגרף: היא יושבת בדיוק במפגש של קו העבודה עם האופיין. הקריאה מהגרף והחישוב נותנים אותה נקודה.`,
          sim: comp3()
        },
        {
          id: 's3-vr', type: 'num', skill: 'models', pts: 2, titleHe: 'המתח על הנגד',
          bodyHe: `<p class="ask">חשבו את המתח על הנגד ${L('VR')}.</p>`,
          unit: 'V', expected: q3.VR_V,
          traps: traps(q3.VR_V, [trap(C3.E_V, 'זה מתח המקור. על הנגד נופל רק מה שהדיודה משאירה.'),
            trap(C3.E_V - C3.VD0_V, `החסרתם רק את ${L('VD0')}. על הדיודה נופל ${L(fV(q3.VD_V))}, לא ${L('0.6 V')}.`)]),
          hints: [hint(1, `${L('VR = ID · R')}, או ${L('VR = E - VD')}`)],
          solution: [sol3('VR = ID · R', '= ' + cI(q3.ID_mA) + ' · ' + cR(C3.R_ohm), '= ' + fV(q3.VR_V))], found: 'VR = ' + fV(q3.VR_V),
          afterHe: `בדיקה: ${L(sm(q3.VR_V) + ' V + ' + sm(q3.VD_V) + ' V = ' + sm(C3.E_V) + ' V')}, בדיוק מתח המקור.`,
          sim: comp3()
        },
        {
          id: 's3-pd', type: 'num', skill: 'qpoint', pts: 3, titleHe: 'סעיף ד: ההספק בדיודה',
          bodyHe: `<p class="ask">חשבו את ההספק בדיודה ${L('PD')}, ב-${L('mW')}.</p>`,
          unit: 'mW', expected: q3.PD_mW,
          traps: traps(q3.PD_mW, [trap(q3.PD_mW / 1000, `זה בוואט. ${L('V · mA = mW')}.`),
            trap(C3.VD0_V * q3.ID_mA, `השתמשתם ב-${L('0.6 V')}. ההספק לפי המתח האמיתי על הדיודה בנקודת העבודה.`),
            trap(C3.E_V * q3.ID_mA, 'זה ההספק שהמקור נותן לכל המעגל. בדיודה מכפילים במתח שעליה בלבד.')]),
          hints: [hint(1, `${L('PD = VD · ID')}, ו-${L('V · mA = mW')}`)],
          solution: [sol3('PD = VD · ID', '= ' + cV(q3.VD_V) + ' · ' + cI(q3.ID_mA), '= ' + fP(q3.PD_mW))], found: 'PD = ' + fP(q3.PD_mW),
          sim: comp3()
        },
        {
          id: 's3-bigr', type: 'mc', skill: 'loadline', pts: 2, titleHe: 'מחליפים את הנגד בנגד גדול יותר', tagHe: 'הכנה לטרנזיסטור',
          bodyHe: `<p class="ask">מחליפים את הנגד של ${L('60 Ω')} בנגד גדול יותר. מה קורה לנקודת העבודה?</p>`,
          options: [
            opt(`יורדת לאורך האופיין: ${T('A')} יורדת, ${T('B')} נשארת, והקו נעשה שטוח יותר`, 'נכון. פחות זרם, ולכן גם פחות מתח על הדיודה. בטרנזיסטור, נגד הקולט מזיז כך את נקודת העבודה.', true),
            opt(`עולה לאורך האופיין: ${T('B')} זזה ימינה`, `${T('B')} היא מתח המקור, והוא לא השתנה. נגד גדול יותר נותן ${L('E / R')} קטן יותר.`),
            opt('לא זזה: היא נקבעת רק על ידי הדיודה', 'נקודת העבודה היא מפגש של שני קווים. אחד מהם, קו העבודה, תלוי בנגד.'),
            opt('הקו זז במקביל לעצמו, למטה', 'קו שזז במקביל הוא שינוי של המקור. שינוי של הנגד משנה את השיפוע.')
          ],
          sim: comp3()
        }
      ]
    };

    // ---------- station 4: the LED in the exam questions (compute mode) ----------
    const b41 = D.solveLedBranch({ V_V: 5, VLED_V: 1.5, R_ohm: 200, extraDrop_V: 0.2 });
    const PAIR = { VLED_V: 2, R5_ohm: 200, R6_ohm: 100 };
    const p42 = D.solveLedPair(Object.assign({ Vo_V: 5 }, PAIR));
    const p43 = D.solveLedPair(Object.assign({ Vo_V: -4 }, PAIR));
    const b43 = D.solveLedBranch({ V_V: 6, VLED_V: 1.5, R_ohm: 500 });
    const vy = D.nodeBelowDiode({ VCC_V: 10, VD_V: 0.7, I_mA: 5, RC_ohm: 1000 });
    const led = (branch, given, extra) => Object.assign({ mode: 'compute', panel: 'led', branch: branch, given: given }, extra || {});
    const L41 = () => led({ kind: 'switch', V_V: 5, VLED_V: 1.5, R_ohm: 200, extraDrop_V: 0.2, switchOpen: false },
      ['VCC = 5 V', 'VLED = 1.5 V', 'R = 0.2 kΩ', 'VCE(sat) = 0.2 V'], { lit: 's4-i', hide: { I: 's4-i', VR: 's4-vr' }, part: 1 });
    const L42 = () => led({ kind: 'pair', Vo_V: 5, VLED_V: 2, R5_ohm: 200, R6_ohm: 100 },
      ['Vo = 5 V', 'VLED = 2 V', 'R5 = 0.2 kΩ', 'R6 = 0.1 kΩ'], { lit: 's4-which', hide: { I: 's4-i2' }, part: 2 });
    const L43 = () => led({ kind: 'pair', Vo_V: -4, VLED_V: 2, R5_ohm: 200, R6_ohm: 100 },
      ['Vo = -4 V', 'VLED = 2 V', 'R5 = 0.2 kΩ', 'R6 = 0.1 kΩ'], { lit: 's4-which2', hide: { I: 's4-i1' }, part: 2 });
    const L44 = () => led({ kind: 'output', V_V: 6, VLED_V: 1.5, R_ohm: 500, label: 'Vout', rName: 'R3' },
      ['Vout = 6 V', 'VLED = 1.5 V', 'R3 = 500 Ω'], { lit: 's4-io', hide: { I: 's4-io' }, part: 3 });
    const L45 = () => led({ kind: 'collector', VCC_V: 10, VD_V: 0.7, RC_ohm: 1000, I_mA: 5 },
      ['VCC = 10 V', 'VD = 0.7 V', 'RC = 1 kΩ', 'I = 5 mA'], { lit: true, hide: { VY: 's4-vy' }, part: 4 });
    /** LED1 and LED2 always in this order; the right one comes from the engine. */
    const whichOpts = (pair, vo) => {
      const dirTxt = vo > 0 ? 'מהמוצא אל האדמה' : 'מהאדמה אל המוצא';
      const one = (name) => (name === pair.lit
        ? opt(T(name), `נכון. המוצא ${vo > 0 ? 'חיובי' : 'שלילי'}, ולכן זרם יכול לזרום רק ${dirTxt}. ${T(name)} פונה בכיוון הזה: היא בממתח קדמי.`, true)
        : opt(T(name), `${T(name)} פונה נגד הזרם שהמוצא ה${vo > 0 ? 'חיובי' : 'שלילי'} דוחף (${dirTxt}): היא בממתח אחורי, נתק.`));
      return [one('LED1'), one('LED2'),
        opt('שתיהן', 'שתי הנוריות פונות לכיוונים הפוכים. בכל מוצא אחת מהן בממתח אחורי.'),
        opt('אף אחת', `${L(fV(Math.abs(vo)))} גדול ממתח ההולכה ${L('2 V')}, ולכן הנורית שבכיוון הנכון דולקת.`)];
    };
    const s4 = {
      id: 's4', short: 'הנורית בבגרות', title: `הנורית ${T('LED')} בשאלות הבגרות`, img: 'st-lamp',
      introHe: 'ארבעה סעיפים מהבגרות שבהם נורית או דיודה הם חלק ממעגל גדול. פותרים רק את הענף שלהן.',
      question: {
        sourceHe: 'שאלון 815381: קיץ 2024 שאלה 3 סעיף א, קיץ 2024 שאלה 4 סעיפים ב ו-ג, קיץ 2023 שאלה 4 סעיף ג, ומבנה של קיץ 2025 שאלה 3',
        textHe: `<p>את הטרנזיסטור ואת מגבר השרת עוד לא למדנו. לכן בכל סעיף <b>נתון</b> מה שצריך מהם: המתח במוצא, או שהטרנזיסטור הוא מתג סגור. מה שנשאר הוא חישוב של ענף אחד.</p>
          <ol class="heb"><li>2024 שאלה 3: הטרנזיסטור ברוויה, מתג סגור שנשאר עליו ${L('VCE(sat) = 0.2 V')}. ${L('VCC = 5 V')}, ${L('VLED = 1.5 V')}, ${L('R = 0.2 kΩ')}. חשבו את הזרם בנורית.</li>
          <li>2024 שאלה 4: שתי נוריות במוצא, ${L('VLED = 2 V')} לכל אחת. מתח המוצא ${L('+5 V')}, ואחרי שמקצרים נגד ${L('-4 V')}. קבעו איזו נורית דולקת וחשבו את הזרם בה.</li>
          <li>2023 שאלה 4: כשהנורית דולקת, מתח המוצא של מגבר השרת שווה למתח הספק, ${L('6 V')}. ${L('VLED = 1.5 V')}, ${L('R3 = 500 Ω')}. חשבו את זרם המוצא.</li>
          <li>מבנה של 2025 שאלה 3: דיודה בענף הקולט. ${L('VCC = 10 V')}, ${L('VD = 0.7 V')}, ${L('RC = 1 kΩ')}, ובענף זורם ${L('5 mA')}. חשבו את המתח בנקודה ${T('Y')}.</li></ol>`,
        figs: [
          { src: 'bagrut-2024-q3.png', cap: 'קיץ 2024, שאלה 3' },
          { src: 'bagrut-2024-q4.png', cap: 'קיץ 2024, שאלה 4', wide: true },
          { src: 'bagrut-2023-q4.png', cap: 'קיץ 2023, שאלה 4' },
          { src: 'collector-branch.png', cap: 'דיודה בענף הקולט (מבנה 2025 שאלה 3)' }
        ]
      },
      steps: [
        {
          id: 's4-series', type: 'mc', skill: 'branch', pts: 2, titleHe: '2024 שאלה 3: מה בטור בענף?',
          bodyHe: `<p>בענף של הנורית: ${L('+5 V')}, הנורית, הנגד ${L('R')} והטרנזיסטור ברוויה.</p><p class="ask">מה יורד ממתח הספק לפני שנשאר מתח לנגד?</p>`,
          options: [
            opt(`שני מפלים קבועים: ${L('VLED = 1.5 V')} על הנורית ו-${L('0.2 V')} על המתג הסגור`, 'נכון. שלושה רכיבים בטור: הנורית, הנגד והמתג. שני המפלים הקבועים יורדים מהספק, ומה שנשאר נופל על הנגד.', true),
            opt(`רק ${L('VLED')}: מתג סגור הוא חוט`, `מתג אידיאלי הוא חוט, אבל טרנזיסטור ברוויה משאיר עליו מתח קטן, והשאלה נותנת אותו: ${L('0.2 V')}.`),
            opt('כלום: כל מתח הספק על הנגד', 'הנורית מוליכה, ולכן יש עליה מתח ההולכה שלה. בדיוק כמו דיודה במודל 2.'),
            opt(`${L('VLED')} ו-${L('Vo')}`, `${L('Vo')} הוא המתח בין הקולט לאדמה, כלומר המתח על המתג עצמו, ${L('0.2 V')}. הוא לא מפל נוסף.`)
          ],
          sim: L41()
        },
        {
          id: 's4-vr', type: 'num', skill: 'branch', pts: 3, titleHe: '2024 שאלה 3: המתח שנשאר לנגד',
          bodyHe: `<p class="ask">כמה וולט נשארים לנגד ${L('R')}?</p>`,
          unit: 'V', expected: b41.VR_V,
          traps: traps(b41.VR_V, [trap(5 - 1.5, `שכחתם את המתג: גם עליו נשארים ${L('0.2 V')}.`), trap(5, 'זה כל מתח הספק. הנורית והמתג לוקחים ממנו.'),
            trap(5 - 0.2, `שכחתם את הנורית: עליה ${L('1.5 V')}.`)]),
          hints: [hint(1, `${L('VR = VCC - VLED - VCE(sat)')}`)],
          solution: [sol3('VR = VCC - VLED - VCE(sat)', '= 5V - 1.5V - 0.2V', '= ' + fV(b41.VR_V))], found: 'VR = ' + fV(b41.VR_V),
          sim: L41()
        },
        {
          id: 's4-i', type: 'num', skill: 'ledcurrent', pts: 4, titleHe: '2024 שאלה 3: הזרם בנורית',
          bodyHe: `<p class="ask">חשבו את הזרם בנורית, ב-${L('mA')}.</p>`,
          unit: 'mA', expected: b41.I_mA,
          traps: traps(b41.I_mA, [trap((5 - 1.5) / 0.2, `שכחתם את ${L('0.2 V')} של המתג.`), trap(5 / 0.2, 'חילקתם את כל מתח הספק. על הנגד נופל רק מה שנשאר.'),
            trap(b41.I_mA / 1000, `זה באמפר. התשובה ב-${L('mA')}.`)]),
          hints: [hint(1, `${L('I = VR / R')}`), hint(2, `${L('I = 3.3 V / 0.2 kΩ')}, ו-${L('V / kΩ = mA')}`)],
          solution: [sol3('ILED = (VCC - VLED - VCE(sat)) / R', '= (5V - 1.5V - 0.2V) / 0.2kΩ', '= ' + fI(b41.I_mA))], found: 'I = ' + fI(b41.I_mA),
          afterHe: `${L('V / kΩ')} נותן ישר ${L('mA')}: נוח לזכור בשאלות הנורית.`,
          sim: L41()
        },
        {
          id: 's4-which', type: 'mc', skill: 'ledstate', pts: 3, titleHe: '2024 שאלה 4: איזו נורית דולקת?',
          bodyHe: `<p>מתח המוצא ${L('Vo = +5 V')}. באיור המקורי ${T('LED1')} (עם ${L('R5')}) פונה אל צומת המוצא, ו-${T('LED2')} (עם ${L('R6')}) פונה אל האדמה.</p><p class="ask">איזו נורית דולקת?</p>`,
          options: whichOpts(p42, 5),
          sim: L42()
        },
        {
          id: 's4-i2', type: 'num', skill: 'ledcurrent', pts: 4, titleHe: '2024 שאלה 4: הזרם בנורית שדולקת',
          bodyHe: `<p class="ask">חשבו את הזרם בנורית ${T(p42.lit)}, ב-${L('mA')}.</p>`,
          unit: 'mA', expected: p42.I_mA,
          traps: traps(p42.I_mA, [trap((5 - 2) / 0.2, `השתמשתם ב-${L('R5')}, הנגד של הנורית הכבויה. ל-${T('LED2')} שייך ${L('R6 = 0.1 kΩ')}.`),
            trap(5 / 0.1, `לא החסרתם את ${L('VLED')}.`)]),
          hints: [hint(1, `${L('I = (Vo - VLED) / R6')}`), hint(2, `${L('I = (5 V - 2 V) / 0.1 kΩ')}`)],
          solution: [sol3('ILED2 = (Vo - VLED) / R6', '= (5V - 2V) / 0.1kΩ', '= ' + fI(p42.I_mA))], found: 'I(' + p42.lit + ') = ' + fI(p42.I_mA),
          sim: L42()
        },
        {
          id: 's4-which2', type: 'mc', skill: 'ledstate', pts: 2, titleHe: '2024 שאלה 4, סעיף ג: המוצא שלילי',
          bodyHe: `<p>מקצרים נגד, ומתח המוצא הופך ל-${L('Vo = -4 V')}.</p><p class="ask">איזו נורית דולקת עכשיו?</p>`,
          options: whichOpts(p43, -4),
          sim: L43()
        },
        {
          id: 's4-i1', type: 'num', skill: 'ledcurrent', pts: 4, titleHe: '2024 שאלה 4, סעיף ג: הזרם',
          bodyHe: `<p class="ask">חשבו את הזרם בנורית ${T(p43.lit)}, ב-${L('mA')}. במוצא שלילי עובדים עם הגודל ${L('|Vo|')}.</p>`,
          unit: 'mA', expected: p43.I_mA,
          traps: traps(p43.I_mA, [trap((4 - 2) / 0.1, `השתמשתם ב-${L('R6')}. ל-${T('LED1')} שייך ${L('R5 = 0.2 kΩ')}.`),
            trap((4 + 2) / 0.2, `חיברתם את ${L('VLED')}. הנורית לוקחת מתח: מחסירים אותו מ-${L('|Vo|')}.`)]),
          hints: [hint(1, `${L('I = (|Vo| - VLED) / R5')}`), hint(2, `${L('I = (4 V - 2 V) / 0.2 kΩ')}`)],
          solution: [sol3('ILED1 = (|Vo| - VLED) / R5', '= (4V - 2V) / 0.2kΩ', '= ' + fI(p43.I_mA))], found: 'I(LED1) = ' + fI(p43.I_mA),
          sim: L43()
        },
        {
          id: 's4-io', type: 'num', skill: 'ledcurrent', pts: 4, titleHe: '2023 שאלה 4: זרם המוצא',
          bodyHe: `<p>הנורית דולקת, ולכן מתח המוצא של מגבר השרת שווה למתח הספק: ${L('Vout = 6 V')}. הנורית ו-${L('R3 = 500 Ω')} בטור ממוצא המגבר אל האדמה. (באיור ${L('Vo')} הוא המתח על ${L('R3')}, לא מוצא המגבר.)</p><p class="ask">חשבו את זרם המוצא ${L('Io')}, ב-${L('mA')}.</p>`,
          unit: 'mA', expected: b43.I_mA,
          traps: traps(b43.I_mA, [trap(6 / 500 * 1000, `לא החסרתם את ${L('VLED')}.`), trap((6 + 1.5) / 500 * 1000, `חיברתם את ${L('VLED')} במקום להחסיר.`)]),
          hints: [hint(1, `${L('Io = (Vout - VLED) / R3')}`), hint(2, `${L('Io = (6 V - 1.5 V) / 500 Ω')}`)],
          solution: [sol3('Io = (VCC - VLED) / R3', '= (6V - 1.5V) / 500Ω', '= ' + fI(b43.I_mA))], found: 'Io = ' + fI(b43.I_mA),
          sim: L44()
        },
        {
          id: 's4-range', type: 'mc', skill: 'ledstate', pts: 2, titleHe: '2023 שאלה 4: מתי הנורית דולקת?',
          bodyHe: `<p class="ask">לאילו ערכים של מתח המוצא של מגבר השרת ${L('Vout')} הנורית הזאת דולקת?</p>`,
          options: [
            opt(`${L('Vout > 1.5 V')}`, 'נכון. הנורית בכיוון ההולכה כשהמוצא חיובי, ודולקת רק כשהמתח גדול ממתח ההולכה שלה.', true),
            opt(`${L('Vout > 0 V')}`, `מוצא חיובי שם את הנורית בכיוון ההולכה, אבל מתחת ל-${L('1.5 V')} המתח לא מספיק: היא נתק.`),
            opt(`כל מוצא שאינו אפס, חיובי או שלילי`, 'במוצא שלילי הנורית בממתח אחורי. נורית היא דיודה: היא מוליכה בכיוון אחד בלבד.'),
            opt(`${L('Vout < 1.5 V')}`, 'הפוך: מתחת למתח ההולכה הנורית כבויה.')
          ],
          sim: L44()
        },
        {
          id: 's4-vy', type: 'num', skill: 'branch', pts: 4, titleHe: 'מבנה 2025 שאלה 3: המתח בנקודה Y',
          bodyHe: `<p>בענף הקולט: מ-${L('+10 V')} יורדים דרך הדיודה (${L('VD = 0.7 V')}) ודרך ${L('RC = 1 kΩ')} אל הנקודה ${T('Y')}. בענף זורם ${L('5 mA')}.</p><p class="ask">חשבו את המתח בנקודה ${T('Y')} ביחס לאדמה.</p>`,
          unit: 'V', expected: vy,
          traps: traps(vy, [trap(10 - 5, 'שכחתם את הדיודה: גם עליה יורדים 0.7 וולט.'), trap(10 - 0.7, `שכחתם את הנגד: עליו ${L('I · RC = 5 V')}.`),
            trap(10 + 0.7 - 5, `חיברתם את ${L('VD')}. כשיורדים לאורך הזרם, כל מפל מחסירים.`)]),
          hints: [hint(1, `יורדים מהספק לאורך הזרם: ${L('VY = VCC - VD - I · RC')}`), hint(2, `${L('VY = 10 V - 0.7 V - 5 mA · 1 kΩ')}`)],
          solution: [sol3('VY = VCC - VD - I · RC', '= 10V - 0.7V - 5mA · 1kΩ', '= ' + fV(vy))], found: 'VY = ' + fV(vy),
          afterHe: 'זה החלק של הדיודה בשאלת הטרנזיסטור של 2025: בחישוב נקודת העבודה מחסירים 0.7 וולט ממתח הספק.',
          sim: L45()
        }
      ]
    };

    // ---------- station 5: the personal task (compute mode, personal values) ----------
    const mp = D.modelFromTwoPoints(P.VD0, 0, P.V2, P.I2);
    const CP = { E_V: P.E, R_ohm: P.R, model: 'sourceR', VD0_V: mp.VD0_V, rd_ohm: mp.rd_ohm };
    const llp = D.loadLine(P.E, P.R);
    const qp = D.solveSeries(CP);
    const dmp = D.deriveModelFromPoints(P.VD0, 0, P.V2, P.I2), dlp = D.deriveLoadLine(P.E, P.R), dsp = D.deriveSeries(CP);
    const bp = D.solveLedBranch({ V_V: P.Vh, VLED_V: P.VLED, R_ohm: P.RL });
    const bpl = D.solveLedBranch({ V_V: P.Vl, VLED_V: P.VLED, R_ohm: P.RL });
    const Rp2 = D.ledResistor({ V_V: P.Vh, VLED_V: P.VLED, I_mA: P.IL2 });
    const Vmax = D.ledVmax({ VLED_V: P.VLED, Imax_mA: P.Imax, R_ohm: P.RL });
    const dbp = D.deriveLedBranch({ V_V: P.Vh, VLED_V: P.VLED, R_ohm: P.RL });
    const drp = D.deriveLedResistor({ V_V: P.Vh, VLED_V: P.VLED, I_mA: P.IL2 });
    const ES = fV(P.E), RS = fR(P.R), V0S = fV(P.VD0), V2S = fV(P.V2), I2S = fI(P.I2);
    const VhS = fV(P.Vh), VLS = fV(P.VLED), RLS = fR(P.RL), VlS = fV(P.Vl);
    const vTop = Math.max(P.E, P.V2) * 1.12, iTop = Math.max(llp.A.I_mA, P.I2, qp.ID_mA) * 1.15;
    const compA = () => ({
      mode: 'compute', panel: 'series', cfg: CP, view: 'symbol', modelView: 's5-rd',
      given: ['E = ' + ES, 'R = ' + RS, 'D: (' + V0S + ', 0) - (' + V2S + ', ' + I2S + ')'],
      graph: { vMax: vTop, iMax: iTop, char: true,
        given: [{ V_V: P.VD0, I_mA: 0, label: '(' + V0S + ', 0)', low: true }, { V_V: P.V2, I_mA: P.I2, label: '(' + V2S + ', ' + I2S + ')' }],
        threshold: 's5-vd0',
        A: 's5-a', B: 's5-b', line: ['s5-a', 's5-b'], Q: ['s5-iq', 's5-vq'],
        hideTicks: [['y', 'all', 's5-iq', 'line'], ['x', 'all', 's5-vq', 'line']] },
      part: 1
    });
    const compB = (V, R, extra) => Object.assign({
      mode: 'compute', panel: 'led', branch: { kind: 'output', V_V: V, VLED_V: P.VLED, R_ohm: R, label: 'Vo' },
      given: ['Vo = ' + fV(V), 'VLED = ' + VLS, 'R = ' + fR(R)], part: 2
    }, extra || {});
    const s5 = {
      id: 's5', short: 'משימה אישית', title: 'המשימה האישית שלך', img: 'st-final',
      introHe: 'שתי שאלות כמו בבוחן, עם מספרים שרק לך יש. כאן הרמזים יקרים יותר.',
      question: {
        sourceHe: 'שאלה בסגנון הבוחן, עם נתונים אישיים',
        personal: true,
        textHe: `<p><b>חלק א.</b> במעגל טורי מקור ${L('E = ' + ES)}, נגד ${L('R = ' + RS)} ודיודה. האופיין של הדיודה משורטט בסימולטור: הוא צמוד לציר המתח עד ${L(V0S)}, ומשם עולה בקו ישר ועובר בנקודה ${L('(' + V2S + ', ' + I2S + ')')}.</p>
          <ol class="heb"><li>מצאו את מתח הסף ואת ההתנגדות הדינמית של הדיודה.</li><li>מצאו את שתי הנקודות של קו העבודה.</li>
          <li>חשבו את נקודת העבודה: הזרם והמתח על הדיודה.</li><li>חשבו את ההספק בדיודה.</li></ol>
          <p><b>חלק ב.</b> במוצא של משווה מחוברים בטור נגד ${L('R = ' + RLS)} ונורית ${T('LED')} עם מתח הולכה ${L('VLED = ' + VLS)}, אל האדמה, והנורית בכיוון ההולכה למוצא חיובי. מתח המוצא ${L(VhS)} או ${L(VlS)}.</p>
          <ol class="heb"><li>חשבו את הזרם בנורית כשהמוצא ${L(VhS)}.</li><li>מה מצב הנורית כשהמוצא ${L(VlS)}?</li>
          <li>איזה נגד ייתן זרם של ${L(fI(P.IL2))} כשהמוצא ${L(VhS)}?</li>
          <li>הזרם המרבי המותר בנורית ${L(fI(P.Imax))}. מה מתח המוצא הגדול ביותר שמותר עם הנגד המקורי?</li></ol>`
      },
      steps: [
        {
          id: 's5-vd0', type: 'num', skill: 'fromchar', pts: 3, titleHe: 'חלק א: מתח הסף',
          bodyHe: `<p class="ask">מהו מתח הסף ${L('VD0')} של הדיודה?</p>`,
          unit: 'V', expected: mp.VD0_V,
          traps: traps(mp.VD0_V, [trap(P.V2, `זה המתח של הנקודה השנייה, שבה כבר זורמים ${L(I2S)}. מתח הסף הוא המקום שבו האופיין עוזב את ציר המתח.`),
            trap(0.7, `${L('0.7 V')} הוא הערך הרגיל של דיודת סיליקון, אבל כאן האופיין נתון: קראו ממנו.`)]),
          hints: [hint(1, 'עד מתח הסף האופיין צמוד לציר המתח, כי אין זרם. חפשו איפה הוא מתחיל לעלות')],
          solution: [sol3('ID = 0  עד  VD = VD0', '\u2067האופיין עוזב את ציר המתח ב-' + cV(P.VD0) + '\u2069', 'VD0 = ' + fV(mp.VD0_V))], found: 'VD0 = ' + fV(mp.VD0_V),
          sim: compA()
        },
        {
          id: 's5-rd', type: 'num', skill: 'fromchar', pts: 6, titleHe: 'חלק א: ההתנגדות הדינמית',
          bodyHe: `<p class="ask">חשבו את ההתנגדות הדינמית ${L('rd')} של הדיודה, באוהם.</p>`,
          unit: 'Ω', expected: mp.rd_ohm,
          traps: traps(mp.rd_ohm, [trap(mp.rd_ohm / 1000, `חילקתם וולט ב-${L('mA')}. המירו את הזרם לאמפר.`),
            trap(P.V2 / (P.I2 / 1000), `חילקתם מתח בזרם בנקודה אחת. ${L('rd')} הוא יחס בין שינויים: ${L('ΔVD / ΔID')}.`),
            trap(P.I2 / (P.V2 - P.VD0), 'חילקתם זרם במתח. ההתנגדות היא שינוי המתח חלקי שינוי הזרם.')]),
          hints: [hint(2, `${L('rd = ΔVD / ΔID')}: בין ${L('(' + V0S + ', 0)')} לנקודה השנייה, עם הזרם באמפר`),
            hint(3, `${L('rd = (' + cV(P.V2) + ' - ' + cV(P.VD0) + ') / ' + sm(P.I2 / 1000) + 'A')}`)],
          solution: [blk(dmp[0])], found: 'rd = ' + fR(mp.rd_ohm),
          sim: compA()
        },
        {
          id: 's5-a', type: 'num', skill: 'loadline', pts: 5, titleHe: 'חלק א: הנקודה A',
          bodyHe: `<p class="ask">חשבו את נקודת החיתוך של קו העבודה עם ציר הזרם, ב-${L('mA')}.</p>`,
          unit: 'mA', expected: llp.A.I_mA,
          traps: traps(llp.A.I_mA, [trap(llp.A.I_mA / 1000, `זה באמפר. התשובה ב-${L('mA')}.`),
            trap((P.E - P.VD0) / P.R * 1000, `החסרתם את ${L('VD0')}. בנקודה ${T('A')} מקצרים את הדיודה: אין עליה מתח.`),
            trap(P.E / (P.R + mp.rd_ohm) * 1000, `הוספתם את ${L('rd')}. בנקודה ${T('A')} הדיודה כולה מקוצרת, ונשאר רק הנגד ${L('R')}.`)]),
          hints: [hint(2, `מקצרים את הדיודה: ${L('ID(A) = E / R')}`), hint(2, `${L('ID(A) = ' + cV(P.E) + ' / ' + cR(P.R))}`)],
          solution: [blk(dlp[0])], found: 'A: ' + fI(llp.A.I_mA),
          sim: compA()
        },
        {
          id: 's5-b', type: 'num', skill: 'loadline', pts: 3, titleHe: 'חלק א: הנקודה B',
          bodyHe: `<p class="ask">מהי נקודת החיתוך של קו העבודה עם ציר המתח?</p>`,
          unit: 'V', expected: llp.B.V_V,
          traps: traps(llp.B.V_V, [trap(P.E - P.VD0, `החסרתם את ${L('VD0')}. מנתקים את הדיודה: אין זרם, וכל מתח המקור מגיע אליה.`)]),
          hints: [hint(2, 'מנתקים את הדיודה: בלי זרם אין מפל על הנגד')],
          solution: [blk(dlp[1])], found: 'B: ' + fV(llp.B.V_V),
          sim: compA()
        },
        {
          id: 's5-iq', type: 'num', skill: 'qpoint', pts: 7, titleHe: 'חלק א: הזרם בנקודת העבודה',
          bodyHe: `<p class="ask">חשבו את הזרם ${L('ID')} בנקודת העבודה, ב-${L('mA')}.</p>`,
          unit: 'mA', expected: qp.ID_mA,
          traps: traps(qp.ID_mA, [trap((P.E - P.VD0) / P.R * 1000, `שכחתם את ${L('rd')}: הוא בטור לנגד.`),
            trap(llp.A.I_mA, `זו הנקודה ${T('A')}, הזרם בקצר.`),
            trap(P.E / (P.R + mp.rd_ohm) * 1000, `שכחתם להחסיר את ${L('VD0')}.`),
            trap(P.I2, 'זה הזרם של הנקודה שנתונה על האופיין, לא של נקודת העבודה.')]),
          hints: [hint(2, `${L('ID = (E - VD0) / (R + rd)')}`), hint(3, `${L('ID = (' + cV(P.E) + ' - ' + cV(mp.VD0_V) + ') / (' + cR(P.R) + ' + ' + cR(mp.rd_ohm) + ')')}`)],
          solution: [blk(dsp[0])], found: 'ID(Q) = ' + fI(qp.ID_mA),
          sim: compA()
        },
        {
          id: 's5-vq', type: 'num', skill: 'qpoint', pts: 6, titleHe: 'חלק א: המתח על הדיודה',
          bodyHe: `<p class="ask">חשבו את המתח על הדיודה ${L('VD')} בנקודת העבודה.</p>`,
          unit: 'V', expected: qp.VD_V,
          traps: traps(qp.VD_V, [trap(mp.VD0_V, 'זה מתח הסף בלבד. מוסיפים את המפל על הנגד הפנימי.'),
            trap(P.V2, 'זה המתח של הנקודה הנתונה על האופיין. בנקודת העבודה הזרם אחר, ולכן גם המתח.'),
            trap(qp.ID_mA / 1000 * mp.rd_ohm, `זה רק המפל על ${L('rd')}. מוסיפים את ${L('VD0')}.`)]),
          hints: [hint(2, `${L('VD = VD0 + ID · rd')}, עם הזרם באמפר`), hint(3, `${L('VD = ' + cV(mp.VD0_V) + ' + ' + sm(qp.ID_mA / 1000) + 'A · ' + cR(mp.rd_ohm))}`)],
          solution: [blk(dsp[1])], found: 'VD(Q) = ' + fV(qp.VD_V),
          sim: compA()
        },
        {
          id: 's5-pd', type: 'num', skill: 'qpoint', pts: 4, titleHe: 'חלק א: ההספק בדיודה',
          bodyHe: `<p class="ask">חשבו את ההספק בדיודה ${L('PD')}, ב-${L('mW')}.</p>`,
          unit: 'mW', expected: qp.PD_mW,
          traps: traps(qp.PD_mW, [trap(qp.PD_mW / 1000, `זה בוואט. ${L('V · mA = mW')}.`),
            trap(mp.VD0_V * qp.ID_mA, 'השתמשתם במתח הסף. מכפילים במתח האמיתי על הדיודה בנקודת העבודה.'),
            trap(P.E * qp.ID_mA, 'זה ההספק של כל המעגל. בדיודה מכפילים במתח שעליה בלבד.')]),
          hints: [hint(1, `${L('PD = VD · ID')}`), hint(2, `${L('PD = ' + cV(qp.VD_V) + ' · ' + cI(qp.ID_mA))}`)],
          solution: [sol3('PD = VD · ID', '= ' + cV(qp.VD_V) + ' · ' + cI(qp.ID_mA), '= ' + fP(qp.PD_mW))], found: 'PD = ' + fP(qp.PD_mW),
          sim: compA()
        },
        {
          id: 's5-iled', type: 'num', skill: 'ledcurrent', pts: 6, titleHe: 'חלק ב: הזרם בנורית',
          bodyHe: `<p class="ask">המוצא ${L(VhS)}. חשבו את הזרם בנורית, ב-${L('mA')}.</p>`,
          unit: 'mA', expected: bp.I_mA,
          traps: traps(bp.I_mA, [trap(P.Vh / P.RL * 1000, `לא החסרתם את ${L('VLED')}.`), trap((P.Vh + P.VLED) / P.RL * 1000, `חיברתם את ${L('VLED')} במקום להחסיר.`),
            trap(bp.I_mA / 1000, `זה באמפר. התשובה ב-${L('mA')}.`)]),
          hints: [hint(2, `${L('I = (Vo - VLED) / R')}`), hint(3, `${L('I = (' + cV(P.Vh) + ' - ' + cV(P.VLED) + ') / ' + cR(P.RL))}`)],
          solution: [blk(dbp[0])], found: 'I(' + sm(P.Vh) + 'V) = ' + fI(bp.I_mA),
          sim: compB(P.Vh, P.RL, { lit: 's5-iled', hide: { I: 's5-iled' } })
        },
        {
          id: 's5-low', type: 'mc', skill: 'ledstate', pts: 4, titleHe: `חלק ב: המוצא ${L(VlS)}`,
          bodyHe: `<p class="ask">המוצא יורד ל-${L(VlS)}. מה מצב הנורית, ומה הזרם בה?</p>`,
          options: [
            opt(`כבויה, והזרם ${L('0 mA')}: ${L(VlS + ' < ' + VLS)}`, 'נכון. המתח שמגיע לענף קטן ממתח ההולכה, ולכן הנורית נתק והזרם אפס.', bpl.state !== 'on'),
            opt(`דולקת חלש, והזרם ${L(fI((P.Vl - P.VLED) / P.RL * 1000))}`, 'זרם שלילי פירושו שההנחה "הנורית מוליכה" שגויה. נורית לא מעבירה זרם הפוך: היא כבויה והזרם אפס.'),
            opt(`דולקת, והזרם ${L(fI(P.Vl / P.RL * 1000))}`, `החישוב הזה מתעלם מ-${L('VLED')}. הנורית צריכה לפחות ${L(VLS)} כדי להתחיל להוליך.`),
            opt(`כבויה, אבל על הנגד ${L(VlS)}`, 'כשאין זרם אין מפל על הנגד. כל המתח נופל על הנורית, שהיא נתק.')
          ],
          sim: compB(P.Vl, P.RL, { lit: 's5-low', unknown: 's5-low', hide: { I: 's5-low' } })
        },
        {
          id: 's5-r2', type: 'num', skill: 'ledcurrent', pts: 6, titleHe: 'חלק ב: נגד לזרם אחר',
          bodyHe: `<p class="ask">המוצא שוב ${L(VhS)}. איזה נגד ייתן בנורית זרם של ${L(fI(P.IL2))}? באוהם.</p>`,
          unit: 'Ω', expected: Rp2,
          traps: traps(Rp2, [trap(P.Vh / (P.IL2 / 1000), `לא החסרתם את ${L('VLED')}.`), trap(Rp2 / 1000, `זה ב-${L('kΩ')}. התשובה באוהם.`),
            trap((P.Vh - P.VLED) / P.IL2, `חילקתם ב-${L('mA')} בלי להמיר. ${L(fI(P.IL2) + ' = ' + sm(P.IL2 / 1000) + ' A')}.`)]),
          hints: [hint(2, `${L('R = (Vo - VLED) / I')}, עם הזרם באמפר`), hint(3, `${L('R = (' + cV(P.Vh) + ' - ' + cV(P.VLED) + ') / ' + sm(P.IL2 / 1000) + 'A')}`)],
          solution: [blk(drp[0])], found: 'R(' + sm(P.IL2) + 'mA) = ' + fR(Rp2),
          sim: compB(P.Vh, Rp2, { lit: true, hide: { R: 's5-r2', VR: 's5-r2' }, given: ['Vo = ' + VhS, 'VLED = ' + VLS, 'I = ' + fI(P.IL2)] })
        },
        {
          id: 's5-vmax', type: 'num', skill: 'ledcurrent', pts: 5, titleHe: 'חלק ב: המתח המרבי',
          bodyHe: `<p>חוזרים לנגד המקורי ${L(RLS)}. הזרם המרבי המותר בנורית ${L(fI(P.Imax))}.</p><p class="ask">מה מתח המוצא הגדול ביותר שמותר?</p>`,
          unit: 'V', expected: Vmax,
          traps: traps(Vmax, [trap(P.Imax / 1000 * P.RL, `זה רק המתח על הנגד. מוסיפים את ${L('VLED')}: גם הוא חלק ממתח המוצא.`),
            trap(P.Imax / 1000 * P.RL - P.VLED, `החסרתם את ${L('VLED')}. מתח המוצא מתחלק בין הנורית לנגד: מחברים.`),
            trap(P.VLED + P.Imax / 1000 * Rp2, `השתמשתם בנגד של הסעיף הקודם. כאן הנגד המקורי, ${L(RLS)}.`)]),
          hints: [hint(2, `${L('Vmax = VLED + Imax · R')}`), hint(2, `${L('Vmax = ' + cV(P.VLED) + ' + ' + sm(P.Imax / 1000) + 'A · ' + cR(P.RL))}`)],
          solution: [sol3('Vmax = VLED + Imax · R', '= ' + cV(P.VLED) + ' + ' + cI(P.Imax) + ' · ' + cR(P.RL), '= ' + fV(Vmax))], found: 'Vmax = ' + fV(Vmax),
          afterHe: 'סיימתם. אותם שני סוגי שאלות יופיעו בבוחן, עם מספרים אחרים.',
          sim: compB(Vmax, P.RL, { lit: 's5-vmax', hide: { V: 's5-vmax' }, given: ['VLED = ' + VLS, 'R = ' + RLS, 'Imax = ' + fI(P.Imax)] })
        }
      ]
    };

    const stations = [s1, s2, s3, s4, s5];
    // a mistake in the content should stop the page loudly, not give a student a step nobody can pass
    const seen = {};
    stations.forEach((st) => st.steps.forEach((sp) => {
      sp.station = st.id;
      if (!sp.pts) sp.pts = 0;
      if (!sp.hints) sp.hints = [];
      if (seen[sp.id]) throw new Error('guided content: step id used twice: ' + sp.id);
      seen[sp.id] = true;
      if (sp.type === 'num' && !Number.isFinite(sp.expected)) throw new Error('guided content: no expected value for ' + sp.id);
      if (sp.type === 'mc' && sp.options.filter((o) => o.correct).length !== 1) throw new Error('guided content: ' + sp.id + ' needs exactly one correct option');
      if (sp.pts && !SKILLS[sp.skill]) throw new Error('guided content: ' + sp.id + ' has points but no known skill');
    }));
    return { stations };
  }

  global.GuidedContent = {
    ACTIVITY_ID: 'u5-diode-guided',                   // the key in gas/Code.gs APPS and in the browser's storage: never change it once students started
    VERSION: 1,
    ACTIVITY_TITLE: 'פעילות מודרכת: הדיודה, נקודת העבודה ונורית LED',
    ACTIVITY_TITLE_HTML: 'פעילות מודרכת: <span style="white-space:nowrap">הדיודה, נקודת העבודה</span> <span style="white-space:nowrap">ונורית <bdi dir="ltr">LED</bdi></span>',
    KICKER_HTML: 'יחידה <span dir="ltr">U5</span> · אלקטרוניקה תקבילית י"א · שאלון <span dir="ltr">815381</span>',
    INTRO_HTML: 'חמש תחנות: מה יש בתוך הדיודה, קו העבודה בסימולטור, שאלת אופיין, הנורית בשאלות הבגרות, ומשימה אישית שהיא חזרה לבוחן. בכל שלב מחשבים ומקלידים תשובה.',
    HERO_IMG: 'hero',
    BRAND_MARK: 'U5',
    BRAND_TEXT: 'פעילות מודרכת · הדיודה',
    SHEET_NAME: 'דף הנוסחאות',
    SHEET_BUTTON: 'דף נוסחאות',
    SHEET_TITLE: 'דף נוסחאות: הדיודה, נקודת העבודה ונורית LED',
    FOOTER_HTML: 'מגמת הנדסת אלקטרוניקה ומחשבים · כיתה י"א · הסימולטור: מעבדת הדיודה של יחידה <bdi dir="ltr">U5</bdi>',
    RULES_HTML: [
      'לכל שלב יש ניקוד. תשובה נכונה בניסיון ראשון ובלי רמזים נותנת את מלוא הנקודות.',
      '<b>רמז עולה נקודות</b>: המחיר כתוב על הכפתור. תשובה שגויה מורידה נקודה.',
      '<b>דף הנוסחאות חינם</b> וזמין תמיד בכפתור שלמעלה.',
      'בתחנות 1 ו-2 הסימולטור פתוח, אבל מה שצריך לחשב מכוסה עד שמחשבים. מתחנה 3 כל תשובה נכונה נוספת לסימולטור.',
      'זרמים כותבים ב-mA, מתחים ב-V והתנגדויות ב-Ω. היחידה כתובה ליד תיבת התשובה.',
      'העבודה נשמרת כל הזמן. אפשר לסגור את הדף ולהמשיך אחר כך מאותו מקום.',
      'בתחנה האחרונה לכל אחד נתונים משלו, והרמזים יקרים יותר. התוצאות נשלחות למורה.'
    ],
    SKILLS,
    FORMULAS,
    makePersonal,
    /** The personal values as one line for the results sheet. */
    paramsText,
    /** for tools/check_guided.js: the value spaces of station 5 */
    _space: { A: SPACE_A, B: SPACE_B },
    build
  };
})(typeof window !== 'undefined' ? window : globalThis);
