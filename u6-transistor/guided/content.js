/**
 * guided/content.js - the guided activity of unit U6: the transistor in DC (window.GuidedContent).
 *
 * Five stations: (1) warm-up, legs, currents and states; (2) operating point and load line in the open
 * simulator; (3) bagrut 2021 Q3 a-c; (4) bagrut 2024 Q3; (5) a personal task: operating point with a
 * saturation check, and an LED switch. Every step of a calculation follows the lesson's order: read the
 * drawing, what is given, what is asked, where to start, and only then compute.
 *
 * No number is typed by hand: expected values, traps, hints and solutions come from BjtEngine, and
 * tools/check_guided.js recomputes them in closed form. Every formula, number with a unit and Latin term
 * goes through L() / T(). step.sim is described at the top of guided/sim-transistor.js.
 */
(function (global) {
  'use strict';
  const E = global.BjtEngine, V = global.BjtVisuals, d = E.derive;
  const L = E.L, T = E.T, cV = E.cV, cI = E.cI, cR = E.cR, fV = E.fmtV, fI = E.fmtI, fR = E.fmtR, sm = E.smart;
  const uA = (mA) => Math.round(mA * 1e6) / 1e3;             // the number of µA
  const kO = (ohm) => Math.round(ohm * 1e3) / 1e6;           // the number of kΩ

  const SKILLS = {
    currents: 'שלושת הזרמים ו-β', state: 'קיטעון, פעיל או רוויה', base: 'חוג הבסיס', collector: 'חוג הקולט', test: 'מבחן VCE',
    line: 'קו העבודה', graph: 'קריאה מאופייני המוצא', sat: 'זרם הרוויה', switch: 'תכנון מתג: נגד בסיס מרבי', pulse: 'דופק בכניסה'
  };

  // ---------------------------------------------------------------- the help sheet (always free)
  const FORMULAS = {
    headers: ['נוסחה', 'מה היא אומרת', 'מתי משתמשים'],
    rows: [
      { f: 'IE = IC + IB', what: 'מה שנכנס בבסיס ובקולט יוצא באמיטר', when: 'תמיד, בכל מצב' },
      { f: 'IC = β · IB', what: 'זרם הבסיס הקטן קובע את זרם הקולט הגדול', when: 'רק במצב פעיל' },
      { f: 'IB = (VCC - VBE) / RB', what: 'חוג הבסיס: מה שלא נופל על הבסיס נופל על הנגד', when: `כשיש רק ${L('RB')} בין הספק לבסיס` },
      { f: 'VCE = VCC - IC · RC', what: 'חוג הקולט: מה שנשאר לטרנזיסטור', when: 'כשהאמיטר מחובר לאדמה' },
      { f: '0.2V < VCE < VCC', what: 'מבחן VCE: התוצאה אפשרית, וההנחה של מצב פעיל נכונה', when: 'אחרי כל חישוב שהתחיל בהנחה של מצב פעיל' },
      { f: 'ICmax = (VCC - VCE(sat)) / RC', what: 'הזרם הגדול ביותר שענף הקולט מאפשר', when: 'בבדיקת רוויה, וזה הזרם האמיתי ברוויה' },
      { f: 'IC(A) = VCC / RC ; VCE(B) = VCC', what: 'שני הקצוות של קו העבודה: קצר בטרנזיסטור, ונתק בטרנזיסטור', when: 'כשמציירים קו עבודה' },
      { f: 'RC = VCC / IC(A)', what: 'אותה נוסחה, הפעם מחלצים את הנגד', when: 'כשקו העבודה נתון בגרף' },
      { f: 'β = IC / IB', what: 'זרם הקולט חלקי הזרם שכתוב על האופיין', when: 'בכל נקודה בחלק השטוח' },
      { f: 'RB = (VCC - VBE) / IB', what: 'חוג הבסיס, הפעם מחלצים את הנגד', when: `כשמבקשים את ${L('RB')}` },
      { f: 'IC = (VCC - VLED - VCE(sat)) / R', what: 'חוג הקולט ברוויה: מה שנשאר נופל על הנגד', when: 'זרם הנורית כשהמתג סגור' },
      { f: 'IB(min) = IC / β', what: 'הזרם הקטן ביותר שמספיק לרוויה', when: 'כשבודקים או מתכננים מתג' },
      { f: 'RB(max) = (Vi - VBE) / IB(min)', what: 'לזרם הקטן ביותר מתאים הנגד הגדול ביותר', when: `כשמבקשים את ${L('RB')} המרבי` }
    ],
    compareTitle: 'שלושת המצבים בטבלה אחת',
    compare: [
      ['', '(1) קיטעון', '(2) מצב פעיל', '(3) רוויה'],
      ['המתח בסיס-אמיטר', `קטן מ-${L('0.7V')}`, L('VBE = 0.7V'), L('VBE = 0.7V')],
      ['זרם הקולט', L('IC = 0'), L('IC = β · IB'), L('IC = ICmax')],
      ['המתח קולט-אמיטר', L('VCE = VCC'), `בין ${L('0.2V')} ל-${L('VCC')}`, L('VCE = 0.2V')],
      ['שימוש', 'מתג פתוח', 'מגבר', 'מתג סגור']
    ],
    tableTitle: 'יחידות שכדאי לזכור',
    table: [['1000 µA', '20 µA', '1V / 1kΩ', '1V / 1µA'], ['1 mA', '0.02 mA', '1 mA', '1000 kΩ']],
    noteHe: `זרם בסיס כותבים ב-${L('µA')}, זרם קולט ב-${L('mA')}. לפני שמחברים זרמים מעבירים אותם לאותה יחידה.`
  };

  // ---------------------------------------------------------------- personal values (station 5)
  // Every valid combination is listed once, then one is picked by the student's name.
  const clean = (x, k) => Math.abs(x * k - Math.round(x * k)) < 1e-6;
  const SPACE_A = (function () {
    const out = [];
    [9, 12, 15].forEach((VCC) => [1000, 1500, 2000, 2500, 3000, 4000].forEach((RC) => [50, 80, 100, 120, 150, 200].forEach((beta) => [20, 25, 40, 50].forEach((ib) => {
      const RB = (VCC - 0.7) / ib * 1e6, IC = beta * ib / 1000, VCE = VCC - IC * RC / 1000;
      if (!clean(RB, 0.01) || !clean(IC, 100) || !clean(VCE, 100) || VCE < 0.25 * VCC || VCE > 0.75 * VCC) return;
      if (VCC === 9 && RC === 1500 && beta === 100) return;                                    // station 2
      const ICmax = (VCC - 0.2) / RC * 1000;
      [50, 100, 200].forEach((ib2) => {
        const RB2 = (VCC - 0.7) / ib2 * 1e6, want = beta * ib2 / 1000;
        if (ib2 <= ib || want < 1.3 * ICmax || want > 5 * ICmax) return;                       // clearly saturated
        const c = { VCC_V: VCC, RB_ohm: RB, RC_ohm: RC, beta: beta };
        if (E.isReservedBias(c) || E.isReservedBias(Object.assign({}, c, { RB_ohm: RB2 }))) return;
        out.push({ VCC, RC, beta, RB: Math.round(RB), RB2: Math.round(RB2) });
      });
    }))));
    return out;
  })();
  const E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2].reduce((a, x) => a.concat([x * 1e3, x * 1e4, x * 1e5]), []).sort((a, b) => a - b).map((x) => Math.round(x));
  const SPACE_B = (function () {
    const out = [];
    [5, 6, 9, 12].forEach((VCC) => [1.5, 1.8, 2, 2.2, 3].forEach((VLED) => [100, 150, 200, 250, 300, 400, 600, 680, 750, 1000].forEach((R) => [50, 80, 100, 150, 200].forEach((beta) => [3.3, 5].forEach((Vi) => {
      const w = E.designSwitch({ VCC_V: VCC, VLED_V: VLED, RC_ohm: R, beta: beta, Vi_V: Vi });
      if (w.IC_mA < 5 - 1e-9 || w.IC_mA > 25 + 1e-9 || !clean(w.IC_mA, 10) || !clean(w.IBmin_mA, 1e4) || !clean(w.RBmax_ohm, 0.1)) return;
      if (E.isReservedSwitch({ VCC_V: VCC, VLED_V: VLED }) || E.isReservedR(w.RBmax_ohm) || (VCC === 5 && VLED === 1.5)) return;   // blocked, or station 4
      const good = E12.filter((x) => x <= 0.85 * w.RBmax_ohm && x > 0.45 * w.RBmax_ohm).pop(), bad = E12.filter((x) => x >= 1.25 * w.RBmax_ohm);
      if (!good || bad.length < 3) return;
      out.push({ VCC, VLED, R, beta, Vi, RBs: [good, bad[0], bad[2]] });
    })))));
    return out;
  })();
  function makePersonal(name) {
    const pick = global.GuidedLib.personalPicker('u6-transistor-v1', name);
    return { A: pick(SPACE_A), B: pick(SPACE_B) };
  }
  function paramsText(P) {
    return 'VCC=' + cV(P.A.VCC) + ', RB=' + cR(P.A.RB) + ', RC=' + cR(P.A.RC) + ', β=' + P.A.beta + ', RB2=' + cR(P.A.RB2)
      + ' | VCC=' + cV(P.B.VCC) + ', VLED=' + cV(P.B.VLED) + ', R=' + cR(P.B.R) + ', β=' + P.B.beta + ', Vi=' + cV(P.B.Vi);
  }

  // ---------------------------------------------------------------- building blocks
  const sol = (b) => ({ f: b.lines[0], s: b.lines[1], r: b.lines[2] });
  const hint = (cost, html) => ({ cost, html });
  /** Two hints from a derivation: the formula, then the substitution. */
  const two = (b, c1, c2, sayHe) => [hint(c1, (sayHe ? sayHe + ' ' : '') + L(b.lines[0])), hint(c2, L(b.lines[0].split(' = ')[0] + ' ' + b.lines[1]))];
  const trap = (val, msgHtml) => ({ val, msgHtml });
  const traps = (expected, list, tolRel) => list.filter((t, i) => Number.isFinite(t.val) && !E.isClose(expected, t.val, tolRel || 0.024, 0.006)
    && !list.slice(0, i).some((u) => E.isClose(u.val, t.val, 0.03, 0.006) || E.isClose(t.val, u.val, 0.03, 0.006)));
  const opt = (html, fb, correct) => ({ html, fb, correct: Boolean(correct) });
  const P_ = (html) => '<p>' + html + '</p>', ASK = (html) => '<p class="ask">' + html + '</p>';
  const ul = (items) => '<ul>' + items.map((x) => '<li>' + x + '</li>').join('') + '</ul>';
  const tradeU = `זה ב-${L('mA')}. התשובה ב-${L('µA')}: ${L('1 mA = 1000 µA')}.`;

  function build(personal) {
    // ============================================================ station 1
    const s1ib = 0.03, s1b = 100, s1ic = s1b * s1ib, s1ie = s1ic + s1ib;
    const sy = (o) => ({ mode: 'compute', fig: 'symbol', sym: o });
    const s1 = {
      id: 's1', short: 'חימום', title: 'חימום: הרגליים, הזרמים ושלושת המצבים', img: 'st-tap',
      introHe: 'מזכירים לעצמנו מה עושה כל רגל, איך הזרמים קשורים, ואיך מזהים מצב לפי שני מתחים.',
      steps: [
        { id: 's1-tap', type: 'sim', task: 'tap', titleHe: 'פותחים את הברז',
          bodyHe: P_(`הטרנזיסטור עובד כמו ברז. הידית היא הבסיס ${T('B')}. המים נכנסים בקולט ${T('C')} ויוצאים באמיטר ${T('E')}.`) + ASK(`הגדילו את ${L('IB')} בסימולטור עד שהברז פתוח עד הסוף.`),
          taskWaitHe: 'ממתין: הזיזו את המחוון ימינה.', afterHe: 'עברתם בשלושת המצבים: סגור (1), פתוח חלקית (2) ופתוח עד הסוף (3). סיבוב נוסף כבר לא מוסיף מים.',
          sim: { mode: 'open', fig: 'tap', cfg: { tap: 0 }, free: { IB: [0, 0.08, 0.005] }, check: (s, c) => c.tap >= 0.06, auto: { IB: 0.07 } } },
        { id: 's1-leg', type: 'mc', skill: 'currents', pts: 1, titleHe: 'מי שולט', bodyHe: ASK('דרך איזו רגל שולטים בזרם הגדול?'),
          options: [opt('הבסיס', 'נכון. זרם קטן בבסיס קובע כמה זרם יעבור מהקולט לאמיטר.', true), opt('הקולט', 'בקולט נכנס הזרם הגדול עצמו. מי שקובע את הגודל שלו הוא הבסיס.'), opt('האמיטר', 'באמיטר כל הזרם יוצא. מי ששולט הוא הבסיס.')],
          sim: sy({}) },
        { id: 's1-ic', type: 'num', skill: 'currents', pts: 2, titleHe: 'מהבסיס אל הקולט', unit: 'mA', expected: s1ic,
          bodyHe: P_(`הטרנזיסטור במצב פעיל. נתון: ${L('IB = ' + cI(s1ib))} ו-${L('β = ' + s1b)}.`) + ASK(`חשבו את זרם הקולט, ב-${L('mA')}.`),
          traps: traps(s1ic, [trap(uA(s1ic), `זה ב-${L('µA')}. התשובה ב-${L('mA')}: מחלקים ב-${L('1000')}.`), trap(s1ib / s1b, `חילקתם ב-${L('β')}. מהבסיס אל הקולט כופלים.`)]),
          hints: two(d.IC(s1b, s1ib), 1, 1), solution: [sol(d.IC(s1b, s1ib))], found: 'IC = ' + fI(s1ic),
          sim: sy({ IB: cI(s1ib), IC: [cI(s1ic), 's1-ic'] }) },
        { id: 's1-ie', type: 'num', skill: 'currents', pts: 2, titleHe: 'מה יוצא באמיטר', unit: 'mA', expected: s1ie, tolRel: 0.003,
          bodyHe: ASK(`חשבו את זרם האמיטר, ב-${L('mA')}. כתבו שתי ספרות אחרי הנקודה.`),
          traps: [trap(s1ic, 'זה זרם הקולט. באמיטר יוצא גם זרם הבסיס.'), trap(s1ic + uA(s1ib), `חיברתם ${L('mA')} עם ${L('µA')}. קודם מעבירים לאותה יחידה: ${L(cI(s1ib) + ' = ' + sm(s1ib) + 'mA')}.`)],
          hints: [hint(1, `${L('IE = IC + IB')}, באותה יחידה`)], solution: [sol(d.IE(s1ic, s1ib))], found: 'IE = ' + fI(s1ie),
          sim: sy({ IB: cI(s1ib), IC: cI(s1ic), IE: [cI(s1ie), 's1-ie'] }) },
        { id: 's1-beta', type: 'num', skill: 'currents', pts: 2, titleHe: 'מוצאים את β', unit: '', expected: 150,
          bodyHe: P_(`בטרנזיסטור אחר, במצב פעיל, מדדו ${L('IC = 6mA')} ו-${L('IB = 40µA')}.`) + ASK(`חשבו את ${L('β')}.`),
          traps: [trap(0.15, 'היחידות שונות. קודם מעבירים את שני הזרמים לאותה יחידה, ורק אז מחלקים.'), trap(240, 'כפלתם. מקדם ההגבר הוא היחס בין הזרמים, ולכן מחלקים.')],
          hints: two(d.beta(6, 0.04), 1, 1), solution: [sol(d.beta(6, 0.04))], sim: sy({ IB: '40µA', IC: '6mA' }) },
        { id: 's1-st1', type: 'mc', skill: 'state', pts: 1, titleHe: 'איזה מצב: ראשון', bodyHe: P_(`ספק של ${L('12V')}. מדדו ${L('VBE = 0.3V')} ו-${L('VCE = 12V')}.`) + ASK('באיזה מצב הטרנזיסטור?'),
          options: [opt('קיטעון', `נכון. ${L('0.3V')} לא מספיקים לדיודה שבין הבסיס לאמיטר, ולכן אין זרם בסיס. כל מתח הספק נופל על הטרנזיסטור.`, true), opt('מצב פעיל', `במצב פעיל ${L('VBE = 0.7V')}. כאן המתח קטן יותר, ואין זרם בסיס.`), opt('רוויה', `ברוויה נשאר על הטרנזיסטור רק ${L('0.2V')}. כאן נופל עליו כל מתח הספק.`)],
          sim: sy({ VBE: '0.3V', VCE: '12V' }) },
        { id: 's1-st2', type: 'mc', skill: 'state', pts: 1, titleHe: 'איזה מצב: שני', bodyHe: P_(`עכשיו ${L('VBE = 0.7V')} ו-${L('VCE = 0.2V')}.`) + ASK('באיזה מצב הטרנזיסטור?'),
          options: [opt('מצב פעיל', `במצב פעיל ${L('VCE')} גדול מ-${L('0.2V')}. כאן הוא הגיע לערך הקטן ביותר.`), opt('רוויה', 'נכון. הטרנזיסטור מוליך עד הסוף, כמו מתג סגור.', true), opt('קיטעון', `בקיטעון אין זרם בסיס. כאן ${L('VBE = 0.7V')}, ולכן יש.`)],
          sim: sy({ VBE: '0.7V', VCE: '0.2V' }) },
        { id: 's1-use', type: 'mc', skill: 'state', pts: 1, titleHe: 'מגבר או מתג', bodyHe: P_(`בטרנזיסטור שלישי ${L('VBE = 0.7V')} ו-${L('VCE = 5V')}.`) + ASK('לאיזה שימוש המצב הזה מתאים?'),
          options: [opt('מתג סגור', `מתג סגור צריך רוויה, עם ${L('VCE = 0.2V')}.`), opt('מגבר', `נכון. זה מצב פעיל: שינוי קטן ב-${L('IB')} נותן שינוי גדול פי ${L('β')} ב-${L('IC')}.`, true), opt('מתג פתוח', 'מתג פתוח הוא קיטעון, בלי זרם בכלל.')],
          sim: sy({ VBE: '0.7V', VCE: '5V' }) },
        { id: 's1-sat', type: 'mc', skill: 'sat', pts: 1, titleHe: 'מגדילים זרם בסיס ברוויה', bodyHe: P_('טרנזיסטור כבר נמצא ברוויה. מגדילים את זרם הבסיס פי 2.') + ASK('מה קורה לזרם הקולט?'),
          options: [opt('גדל פי 2', 'כך זה במצב פעיל. ברוויה הברז כבר פתוח עד הסוף.'), opt('כמעט לא משתנה', `נכון. את הזרם מגביל עכשיו הענף, כלומר ${L('VCC')} והנגד, ולא הבסיס.`, true), opt(`גדל פי ${L('β')}`, `${L('β')} מקשר בין שני הזרמים רק במצב פעיל.`)],
          sim: { mode: 'compute', fig: 'inside', inside: 'sat', note: `ברוויה: בין הקולט לאמיטר נשאר מתח קטן וקבוע, ${L('0.2V')}.` } }
      ]
    };

    // ============================================================ station 2
    const c2 = { VCC_V: 9, RB_ohm: 207500, RC_ohm: 1500, beta: 100 }, r2 = E.solve(c2), A2 = E.loadLine(c2).A.I_mA;
    const c2b = Object.assign({}, c2, { RC_ohm: 3000 }), r2b = E.solve(c2b), A2b = E.loadLine(c2b).A.I_mA;
    const G2 = (o) => Object.assign({ vMax: 10, iMax: 7, step: 0.01 }, o);
    const v2 = { IB: 's2-ib', IC: 's2-ic', VCE: 's2-vce' };
    const open2 = (o) => Object.assign({ mode: 'open', cfg: c2, loop: 'both' }, o);
    const s2 = {
      id: 's2', short: 'נקודת עבודה', title: 'נקודת העבודה וקו העבודה', img: 'st-loadline',
      introHe: 'אותו מעגל פעמיים: קודם בחישוב, ואחר כך בגרף. בסוף מזיזים את הנגדים ורואים מה קורה לנקודה Q.'.replace('Q', T('Q')),
      steps: [
        { id: 's2-read', type: 'info', titleHe: 'קוראים את התרשים',
          bodyHe: P_('לפני שמחשבים, מסתכלים על המעגל שבסימולטור:') + ul([`ספק אחד מזין שני חוגים. בתכלת חוג הבסיס, דרך ${L('RB')}. באדום חוג הקולט, דרך ${L('RC')}.`, `האמיטר מחובר לאדמה, ולכן בין הבסיס לאדמה יש ${L('0.7V')}.`, `נתון: ${L('VCC = ' + cV(9))}, ${L('RB = ' + cR(c2.RB_ohm))}, ${L('RC = ' + cR(c2.RC_ohm))}, ${L('β = 100')}.`, `מחפשים את נקודת העבודה: ${L('IC')} ו-${L('VCE')}.`]),
          sim: open2({ note: 'תכלת: חוג הבסיס. אדום: חוג הקולט.' }) },
        { id: 's2-start', type: 'mc', skill: 'base', pts: 1, titleHe: 'מאיפה מתחילים', bodyHe: ASK('באיזה חוג יש רק נעלם אחד, ולכן מתחילים ממנו?'),
          options: [opt('חוג הקולט', `בחוג הקולט שני נעלמים: ${L('IC')} ו-${L('VCE')}. עדיין אי אפשר לפתור אותו.`), opt('חוג הבסיס', `נכון. בחוג הבסיס ידועים ${L('VCC')}, ${L('VBE')} ו-${L('RB')}, וחסר רק ${L('IB')}.`, true), opt('אפשר להתחיל מכל אחד', 'סופרים נעלמים בכל חוג. רק באחד מהם יש נעלם יחיד.')],
          sim: open2({}) },
        { id: 's2-ib', type: 'num', skill: 'base', pts: 2, titleHe: 'צעד 1: חוג הבסיס', unit: 'µA', expected: uA(r2.IB_mA), bodyHe: ASK(`חשבו את זרם הבסיס, ב-${L('µA')}.`),
          traps: traps(uA(r2.IB_mA), [trap(9 / 207.5 * 1000, `שכחתם להחסיר את ${L('VBE = 0.7V')}.`), trap(r2.IB_mA, tradeU), trap(8.3 / 1.5 * 1000, `השתמשתם ב-${L('RC')}. בחוג הבסיס נמצא ${L('RB')}.`)]),
          hints: two(d.IB(c2, r2.IB_mA), 1, 1), solution: [sol(d.IB(c2, r2.IB_mA))], found: 'IB = ' + fI(r2.IB_mA), sim: open2({ loop: 'b', vals: { IB: 's2-ib' } }) },
        { id: 's2-ic', type: 'num', skill: 'currents', pts: 2, titleHe: 'צעד 2: מהבסיס אל הקולט', unit: 'mA', expected: r2.IC_mA, bodyHe: P_('מניחים שהמצב פעיל. את ההנחה נבדוק בסוף.') + ASK(`חשבו את זרם הקולט, ב-${L('mA')}.`),
          traps: traps(r2.IC_mA, [trap(r2.ICmax_mA, 'זה הזרם ברוויה. עדיין לא יודעים שיש רוויה, ולכן מניחים מצב פעיל.')]), hints: two(d.IC(100, r2.IB_mA), 1, 1), solution: [sol(d.IC(100, r2.IB_mA))], found: 'IC = ' + fI(r2.IC_mA), sim: open2({ vals: { IB: true, IC: 's2-ic' } }) },
        { id: 's2-vce', type: 'num', skill: 'collector', pts: 2, titleHe: 'צעד 3: חוג הקולט', unit: 'V', expected: r2.VCE_V, bodyHe: ASK(`חשבו את ${L('VCE')}.`),
          traps: traps(r2.VCE_V, [trap(r2.VRC_V, `זה המתח על ${L('RC')}. ${L('VCE')} הוא מה שנשאר ממתח הספק.`), trap(r2.VCE_V - 0.7, `${L('0.7V')} שייך לחוג הבסיס. בחוג הקולט הוא לא מופיע.`)]),
          hints: two(d.VCE(c2, r2.IC_mA), 1, 1), solution: [sol(d.VCE(c2, r2.IC_mA))], found: 'VCE = ' + fV(r2.VCE_V), sim: open2({ loop: 'c', vals: { IB: true, IC: true, VCE: 's2-vce' } }) },
        { id: 's2-test', type: 'mc', skill: 'test', pts: 1, titleHe: 'צעד 4: מבחן ' + T('VCE'), bodyHe: P_(`קיבלנו ${L('VCE = ' + cV(r2.VCE_V))}.`) + V.vceTest(r2.VCE_V, 9) + ASK('מה המסקנה?'),
          options: [opt('ההנחה נכונה, והמצב פעיל', `נכון. התוצאה נמצאת בין ${L('0.2V')} ל-${L('9V')}.`, true), opt('ההנחה לא נכונה, והמצב רוויה', `רוויה מתקבלת כשהתוצאה קטנה מ-${L('0.2V')} או שלילית.`), opt('הטרנזיסטור בקיטעון', 'יש זרם בסיס, ולכן זה לא קיטעון.')],
          sim: open2({ vals: { IB: true, IC: true, VCE: true }, live: 's2-test' }) },
        { id: 's2-a', type: 'num', skill: 'line', pts: 2, titleHe: `קו העבודה: הקצה ${T('A')}`, unit: 'mA', expected: A2, bodyHe: P_(`עכשיו בגרף. קו העבודה הוא חוג הקולט, ומספיקות לו שתי נקודות. בקצה ${T('A')} מדמיינים קצר בין הקולט לאמיטר: כל מתח הספק נופל על ${L('RC')}.`) + ASK(`חשבו את ${L('IC(A)')}, ב-${L('mA')}.`),
          traps: traps(A2, [trap(r2.IC_mA, `זה הזרם של ${T('Q')}. בקצה ${T('A')} על הטרנזיסטור אין מתח בכלל.`)], 0.01), tolRel: 0.01, hints: two(d.A(c2), 1, 1), solution: [sol(d.A(c2))], found: 'IC(A) = ' + fI(A2), sim: open2({ loop: 'c', vals: v2, graph: G2({ A: 's2-a', noY: 1 }) }) },
        { id: 's2-b', type: 'num', skill: 'line', pts: 1, titleHe: `קו העבודה: הקצה ${T('B')}`, unit: 'V', expected: 9, tolRel: 0.01, bodyHe: P_('בקצה השני מדמיינים נתק: אין זרם קולט.') + ASK(`מהו ${L('VCE(B)')}?`),
          traps: [trap(0, `בלי זרם אין מפל מתח על ${L('RC')}, ולכן כל מתח הספק נופל על הטרנזיסטור.`), trap(8.8, `ההחסרה של ${L('0.2V')} שייכת לרוויה. כאן הטרנזיסטור הוא נתק.`)], hints: [hint(1, `בלי זרם אין מפל על ${L('RC')}. נשאר כל מתח הספק.`)], solution: [{ f: 'VCE(B) = VCC - 0 · RC', s: '= 9V - 0', r: '= 9 V' }], found: 'VCE(B) = 9 V',
          afterHe: `חיבור של ${T('A')} ו-${T('B')} נותן את קו העבודה. הוא חותך את האופיין של ${L('40µA')} בדיוק בנקודה שחישבתם.`, sim: open2({ loop: 'c', vals: v2, graph: G2({ A: true, B: 's2-b', line: 's2-b', Q: 's2-b' }) }) },
        { id: 's2-moverb', type: 'sim', task: 'rb', titleHe: `מקטינים את ${T('RB')}`, bodyHe: ASK(`הקטינו את ${L('RB')} עד שהטרנזיסטור נכנס לרוויה, מצב (3). הביטו בנקודה ${T('Q')}.`), taskWaitHe: 'ממתין: הטרנזיסטור עדיין לא ברוויה.',
          sim: open2({ vals: { IB: true, IC: true, VCE: true }, live: true, graph: G2({ A: true, B: true, line: true, Q: true }), free: { RB: [70000, 300000, 2500] }, check: (s) => s.state === 'sat', auto: { RB: 100000 } }) },
        { id: 's2-rbq', type: 'mc', skill: 'line', pts: 1, titleHe: 'מה ראיתם', bodyHe: ASK(`מה קרה כשהקטנתם את ${L('RB')}?`),
          options: [opt('קו העבודה הסתובב', `קו העבודה תלוי רק ב-${L('VCC')} וב-${L('RC')}, והם לא השתנו.`), opt(`${T('Q')} עלתה לאורך אותו קו`, `נכון. זרם הבסיס גדל, ועברנו לאופיין גבוה יותר על אותו קו, עד לקצה ${T('A')}.`, true), opt(`${T('Q')} ירדה אל הקצה ${T('B')}`, `אל ${T('B')} מגיעים כשזרם הבסיס קטן. נגד קטן יותר נותן זרם גדול יותר.`)],
          sim: open2({ vals: { IB: true, IC: true, VCE: true }, live: true, graph: G2({ A: true, B: true, line: true, Q: true }), free: { RB: [70000, 300000, 2500] } }) },
        { id: 's2-moverc', type: 'sim', task: 'rc', titleHe: `מגדילים את ${T('RC')}`, bodyHe: P_(`${L('RB')} חזר לערך המקורי.`) + ASK(`הגדילו את ${L('RC')} עד ${L(cR(3000))}.`), taskWaitHe: `ממתין: ${L('RC')} עדיין לא ${L(cR(3000))}.`,
          afterHe: `הקו הסתובב סביב ${T('B')} ונעשה פחות תלול, והטרנזיסטור נכנס לרוויה.`,
          sim: open2({ vals: { IB: true, VCE: 's2-icmax', IC: 's2-icmax' }, live: 's2-rcst', graph: G2({ A: true, B: true, line: true, ghosts: [c2] }), free: { RC: [1000, 3500, 100] }, check: (s, c) => Math.abs(c.RC_ohm - 3000) < 51, auto: { RC: 3000 } }) },
        { id: 's2-icmax', type: 'num', skill: 'sat', pts: 2, titleHe: 'מה הענף מאפשר', unit: 'mA', expected: r2b.ICmax_mA, bodyHe: P_(`עם ${L('RC = ' + cR(3000))}, חשבו את הזרם הגדול ביותר שענף הקולט מאפשר. נתון ${L('VCE(sat) = 0.2V')}.`) + ASK(`מהו ${L('ICmax')}, ב-${L('mA')}?`), tolRel: 0.012,
          traps: [trap(A2b, `שכחתם את ${L('0.2V')} שנשארים על הטרנזיסטור ברוויה.`), trap(r2b.demand_mA, `זה הזרם שהבסיס מבקש. השאלה היא כמה חוג הקולט מאפשר.`)], hints: two(d.ICmax(c2b), 1, 1), solution: [sol(d.ICmax(c2b))], found: 'ICmax = ' + fI(r2b.ICmax_mA),
          sim: open2({ cfg: c2b, loop: 'c', vals: { IB: true, IC: 's2-icmax' }, graph: G2({ A: 's2-icmax', B: true, line: true, ghosts: [c2] }) }) },
        { id: 's2-rcst', type: 'mc', skill: 'state', pts: 2, titleHe: 'משווים ומחליטים', bodyHe: P_(`זרם הבסיס נשאר ${L(cI(r2b.IB_mA))}, ולכן הבסיס מבקש ${L('β · IB = ' + cI(r2b.demand_mA))}. הענף מאפשר ${L(cI(r2b.ICmax_mA))}.`) + ASK('מה המצב, ומהו זרם הקולט האמיתי?'),
          options: [opt(`פעיל, ${L('IC = ' + cI(r2b.demand_mA))}`, `הענף לא יכול לתת יותר מ-${L(cI(r2b.ICmax_mA))}. בדקו: ${L(cI(4) + ' · ' + cR(3000) + ' = 12V')}, יותר ממתח הספק.`), opt(`רוויה, ${L('IC = ' + cI(r2b.demand_mA))}`, `המצב נכון, אבל ברוויה הזרם הוא מה שהענף מאפשר, ולא ${L('β · IB')}.`), opt(`רוויה, ${L('IC = ' + cI(r2b.ICmax_mA))}`, `נכון. הבסיס מבקש יותר ממה שהענף מאפשר, ולכן ${L('IC = ICmax')} ו-${L('VCE = 0.2V')}.`, true)],
          sim: open2({ cfg: c2b, vals: { IB: true, IC: 's2-rcst', VCE: 's2-rcst' }, live: 's2-rcst', graph: G2({ A: true, B: true, line: true, Q: 's2-rcst', ghosts: [c2] }) }) }
      ]
    };

    // ============================================================ station 3: bagrut 2021 Q3 a-c
    const q3 = { VCC: 10, A: 5, IC: 2, IB: 0.04, VCE: 6 }, b3 = q3.IC / q3.IB, RC3 = q3.VCC / q3.A * 1000;
    const c3 = { VCC_V: q3.VCC, RC_ohm: RC3, beta: b3, RB_ohm: E.designRB({ VCC_V: q3.VCC, IB_mA: q3.IB }) };
    const S3 = (o) => Object.assign({ mode: 'compute', cfg: c3, vals: { VCC: 's3-vcc', RC: 's3-rc', RB: 's3-rb', IB: 's3-qib', IC: 's3-qic' }, loop: 'both', given: ['VBE = 0.7V'],
      graph: { vMax: 12, iMax: 5.6, step: 0.02, line: true, A: 's3-a', B: 's3-vcc', Q: 's3-qic' } }, o);
    const s3 = {
      id: 's3', short: 'בגרות 2021', title: 'בגרות 2021, שאלה 3: מהגרף אל המעגל', img: 'st-loops',
      introHe: 'הגרף נתון והמעגל חסר. קוראים מהגרף, ומכל קריאה מחשבים רכיב אחד.',
      question: { sourceHe: 'בגרות 815381, קיץ 2021, שאלה 3, סעיפים א עד ג',
        textHe: P_(`באיור נתון מגבר טרנזיסטורי, ולידו אופייני הטרנזיסטור, קו העבודה ונקודת העבודה. נתון: ${L('hfe = β')}, ${L('VBE = 0.7V')}. היגבי הקבלים זניחים.`) + P_(`א. חשבו את ${L('β')}.<br>ב. מצאו את ${L('VCC')}, וחשבו את ${L('RC')}.<br>ג. חשבו את ${L('RB')}.`),
        figs: [{ src: 'bagrut-2021-q3-circuit.png', cap: 'איור א, הציור המקורי' }, { src: 'bagrut-2021-q3-graph.png', cap: 'איור ב, הציור המקורי', wide: true }] },
      steps: [
        { id: 's3-read', type: 'info', titleHe: 'קוראים את שני התרשימים', bodyHe: ul([`במעגל: קבל הוא נתק בזרם ישר. מוחקים את ${L('C1')}, את ${L('C2')} ואת מה שמעבר להם, ונשארים ${L('RB')}, ${L('RC')} והטרנזיסטור.`, `בגרף: הציר האופקי הוא ${L('VCE')} והאנכי ${L('IC')}. ליד כל אופיין כתוב זרם הבסיס שלו.`, `על הגרף שלושה מקומות חשובים: שני הקצוות של קו העבודה, ונקודת העבודה ${T('Q')}.`, 'במעגל אין אף ערך. הכול בא מהגרף.']), sim: S3({}) },
        { id: 's3-start', type: 'mc', skill: 'graph', pts: 1, tagHe: 'סעיף א', titleHe: 'איך מתחילים', bodyHe: ASK(`כדי לחשב את ${L('β')}, מאיזו נקודה בגרף קוראים?`),
          options: [opt(`מהקצה על ציר הזרם, ${L('5mA')}`, `בקצה הזה הטרנזיסטור לא במצב פעיל, ולא רשום לידו זרם בסיס.`), opt(`מנקודת העבודה ${T('Q')}`, `נכון. ב-${T('Q')} ידועים שני הזרמים: ${L('IC')} לפי הגובה, ו-${L('IB')} לפי הכיתוב על האופיין.`, true), opt(`מהקצה על ציר המתח, ${L('10V')}`, `בקצה הזה ${L('IC = 0')}. אי אפשר לחשב ממנו ${L('β')}.`)], sim: S3({}) },
        { id: 's3-qic', type: 'num', skill: 'graph', pts: 2, tagHe: 'סעיף א', titleHe: 'קוראים את הגובה של ' + T('Q'), unit: 'mA', expected: q3.IC, bodyHe: ASK(`מהו ${L('IC')} בנקודת העבודה?`), traps: [trap(6, `זה ${L('VCE')}, הציר האופקי. את הזרם קוראים על הציר האנכי.`), trap(5, `זה הקצה של הקו. קוראים את הגובה של ${T('Q')}.`), trap(40, `זה זרם הבסיס שכתוב על האופיין.`)], hints: [hint(1, `מ-${T('Q')} הולכים שמאלה עד הציר האנכי.`)], solution: [{ f: 'IC(Q)', s: '', r: '= 2 mA' }], found: 'IC = 2 mA', sim: S3({}) },
        { id: 's3-qib', type: 'num', skill: 'graph', pts: 2, tagHe: 'סעיף א', titleHe: 'האופיין של ' + T('Q'), unit: 'µA', expected: 40, bodyHe: ASK(`מהו ${L('IB')} בנקודת העבודה?`), traps: [trap(20, 'זה האופיין שמתחת.'), trap(60, 'זה האופיין שמעל.')], hints: [hint(1, `מ-${T('Q')} הולכים ימינה לאורך האופיין, וקוראים מה כתוב לידו.`)], solution: [{ f: 'IB(Q)', s: '', r: '= 40 µA' }], found: 'IB = 40 µA', sim: S3({}) },
        { id: 's3-beta', type: 'num', skill: 'currents', pts: 3, tagHe: 'סעיף א', titleHe: 'התשובה לסעיף א', unit: '', expected: b3, bodyHe: ASK(`חשבו את ${L('β')}.`), traps: [trap(0.05, `חילקתם ${L('mA')} ב-${L('µA')}. קודם מעבירים לאותה יחידה: ${L('2mA = 2000µA')}.`), trap(125, `לקחתם את הזרם של הקצה, ${L('5mA')}. משתמשים בזרם של ${T('Q')}.`)], hints: two(d.beta(q3.IC, q3.IB), 1, 1), solution: [sol(d.beta(q3.IC, q3.IB))], found: 'β = 50', sim: S3({}) },
        { id: 's3-vcc', type: 'num', skill: 'line', pts: 2, tagHe: 'סעיף ב', titleHe: 'מתח הספק', unit: 'V', expected: q3.VCC, bodyHe: ASK(`מצאו בגרף את ${L('VCC')}.`), traps: [trap(6, `זה המתח של ${T('Q')}. מתח הספק הוא הקצה של הקו.`), trap(12, 'זה סוף הציר. קוראים את המקום שבו קו העבודה נגמר.')], hints: [hint(1, `בקצה ${T('B')} אין זרם, ולכן ${L('VCE = VCC')}. איפה הקו פוגש את ציר המתח?`)], solution: [{ f: 'VCC = VCE(B)', s: '', r: '= 10 V' }], found: 'VCC = 10 V', sim: S3({ loop: 'c' }) },
        { id: 's3-a', type: 'num', skill: 'line', pts: 1, tagHe: 'סעיף ב', titleHe: 'הקצה על ציר הזרם', unit: 'mA', expected: q3.A, bodyHe: ASK(`מהו ${L('IC(A)')}, הזרם בקצה העליון של הקו?`), traps: [trap(2, `זה הזרם של ${T('Q')}.`)], hints: [hint(1, 'המקום שבו הקו פוגש את הציר האנכי.')], solution: [{ f: 'IC(A)', s: '', r: '= 5 mA' }], found: 'IC(A) = 5 mA', sim: S3({ loop: 'c' }) },
        { id: 's3-rc', type: 'num', skill: 'line', pts: 3, tagHe: 'סעיף ב', titleHe: 'התשובה לסעיף ב', unit: 'kΩ', expected: kO(RC3), bodyHe: ASK(`חשבו את ${L('RC')}, ב-${L('kΩ')}.`), traps: [trap(5, `חילקתם בזרם של ${T('Q')}. בקצה ${T('A')} כל מתח הספק על ${L('RC')}, ולכן מחלקים בזרם של הקצה.`), trap(2000, `זה באוהם. התשובה ב-${L('kΩ')}.`), trap(0.5, 'הפכתם את החילוק: מתח חלקי זרם.')], hints: two(d.RCfromA(q3.VCC, q3.A), 1, 1), solution: [sol(d.RCfromA(q3.VCC, q3.A))], found: 'RC = 2 kΩ', sim: S3({ loop: 'c' }) },
        { id: 's3-rb', type: 'num', skill: 'base', pts: 4, tagHe: 'סעיף ג', titleHe: 'התשובה לסעיף ג', unit: 'kΩ', expected: kO(c3.RB_ohm), bodyHe: ASK(`חשבו את ${L('RB')}, ב-${L('kΩ')}.`), tolRel: 0.01, traps: [trap(250, `שכחתם להחסיר את ${L('VBE = 0.7V')}.`), trap(4.65, `השתמשתם בזרם הקולט. דרך ${L('RB')} עובר זרם הבסיס.`), trap(0.2325, `זה ב-${L('MΩ')}. ${L('1V / 1µA = 1000kΩ')}.`)], hints: two(d.RB({ VCC_V: q3.VCC }, q3.IB), 1, 2), solution: [sol(d.RB({ VCC_V: q3.VCC }, q3.IB))], found: 'RB = ' + fR(c3.RB_ohm), sim: S3({ loop: 'b' }) },
        { id: 's3-check', type: 'num', skill: 'collector', pts: 2, titleHe: 'בודקים את עצמנו', unit: 'V', expected: 6, bodyHe: P_('בדיקה שלא ביקשו בבחינה, ותמיד כדאי: האם המעגל שמצאתם נותן את המתח שבגרף?') + ASK(`חשבו את ${L('VCE')} מתוך ${L('VCC')}, ${L('IC')} ו-${L('RC')}.`), traps: [trap(4, `זה המתח על ${L('RC')}. מחסירים אותו ממתח הספק.`)], hints: two(d.VCE(c3, q3.IC), 1, 1), solution: [sol(d.VCE(c3, q3.IC))], found: 'VCE = 6 V', afterHe: `${L('6V')}, בדיוק המתח של ${T('Q')} בגרף. הערכים מתאימים זה לזה.`, sim: S3({ loop: 'c', vals: { IB: true, IC: true, VCE: 's3-check' }, live: 's3-check' }) }
      ]
    };

    // ============================================================ station 4: bagrut 2024 Q3
    const c4 = { VCC_V: 5, VLED_V: 1.5, RC_ohm: 200, beta: 100, Vi_V: 5, RB_ohm: 26060 }, w4 = E.designSwitch(c4);
    const S4 = (o) => Object.assign({ mode: 'compute', cfg: c4, vo: true, vals: { RB: 's4-rb', IC: 's4-ic', IB: 's4-ib' }, loop: 'both', given: ['β = 100', 'VBE = 0.7V', 'VCE(sat) = 0.2V', 'VLED = 1.5V'], live: 's4-ic' }, o);
    const pulse4 = { Vi: 5, VCC: 5, T: 15 }, pic = (levels) => V.pulse({ Vi: 5, VCC: 5, T: 15, vo: true, only: 'vo', levels: levels, noValues: true });
    const s4 = {
      id: 's4', short: 'בגרות 2024', title: 'בגרות 2024, שאלה 3: הטרנזיסטור כמתג', img: 'st-switch',
      introHe: 'שאלה שלמה על מתג שמדליק נורית: הזרם בנורית, נגד הבסיס המרבי, ודופק בכניסה.',
      question: { sourceHe: 'בגרות 815381, קיץ 2024, שאלה 3',
        textHe: P_(`באיור א מתג טרנזיסטורי. נתון: ${L('β = 100')}, ${L('VBE = 0.7V')}, ${L('VCE(SAT) = 0.2V')}, ${L('VLED = 1.5V')}.`) + P_(`א. הטרנזיסטור ברוויה. חשבו את הזרם בנורית.<br>ב. חשבו את ההתנגדות המרבית של ${L('RB')} שעבורה הטרנזיסטור עדיין ברוויה, כאשר ${L('Vi = 5V')}.<br>ג. לכניסה מספקים את הדופק שבאיור ב. סרטטו מתחתיו בהתאמה את ${L('Vo')}.`),
        figs: [{ src: 'bagrut-2024-q3-circuit.png', cap: 'איור א, הציור המקורי' }, { src: 'bagrut-2024-q3-pulse.png', cap: 'איור ב, הציור המקורי' }] },
      steps: [
        { id: 's4-read', type: 'info', titleHe: 'קוראים את התרשים', bodyHe: ul([`שני חוגים, ולכל אחד מקור משלו. בתכלת: הכניסה ${L('Vi')} דרך ${L('RB')}. באדום: הספק ${L('5V')} דרך הנורית והנגד.`, `המוצא ${L('Vo')} נמדד בין הקולט לאדמה, והאמיטר על האדמה. לכן ${L('Vo = VCE')}.`, `מחפשים: זרם הנורית, ${L('RB')} המרבי, וצורת המוצא.`]), sim: S4({ live: false }) },
        { id: 's4-start', type: 'mc', skill: 'sat', pts: 1, tagHe: 'סעיף א', titleHe: 'איך מתחילים', bodyHe: P_('בשאלה כתוב שהטרנזיסטור ברוויה.') + ASK('מאיזה חוג מתחילים?'),
          options: [opt('מחוג הבסיס, כמו תמיד', `${L('RB')} לא נתון, ולכן אי אפשר לחשב את ${L('IB')}. חוץ מזה, ברוויה ${L('β · IB')} לא נותן את זרם הקולט.`), opt('מחוג הקולט', `נכון. ברוויה ידועים כל המתחים בחוג הקולט: ${L('VLED')} על הנורית ו-${L('0.2V')} על הטרנזיסטור. נשאר נעלם אחד, הזרם.`, true)], sim: S4({ live: false }) },
        { id: 's4-ic', type: 'num', skill: 'sat', pts: 4, tagHe: 'סעיף א', titleHe: 'הזרם בנורית', unit: 'mA', expected: w4.IC_mA, bodyHe: ASK(`חשבו את הזרם בנורית, ב-${L('mA')}.`), traps: traps(w4.IC_mA, [trap(17.5, `שכחתם את ${L('VCE(sat) = 0.2V')}.`), trap(24, `שכחתם את הנורית, ${L('1.5V')}.`), trap(25, 'חילקתם את כל מתח הספק בנגד. קודם מחסירים את הנורית ואת הטרנזיסטור.'), trap(0.0165, `זה באמפר. התשובה ב-${L('mA')}.`)]), hints: two(d.ICmax(c4, 'IC'), 1, 1), solution: [sol(d.ICmax(c4, 'IC'))], found: 'IC = ' + fI(w4.IC_mA), sim: S4({ loop: 'c' }) },
        { id: 's4-ib', type: 'num', skill: 'switch', pts: 3, tagHe: 'סעיף ב', titleHe: 'זרם הבסיס המזערי', unit: 'µA', expected: uA(w4.IBmin_mA), bodyHe: P_('כדי שכל הזרם הזה יעבור, הבסיס צריך לתת לפחות זרם מסוים.') + ASK(`חשבו את ${L('IB(min)')}, ב-${L('µA')}.`), traps: [trap(w4.IBmin_mA, tradeU), trap(1650, `כפלתם ב-${L('β')}. מהקולט אל הבסיס מחלקים.`)], hints: two(d.IBmin(w4.IC_mA, 100), 1, 1), solution: [sol(d.IBmin(w4.IC_mA, 100))], found: 'IB(min) = ' + fI(w4.IBmin_mA), sim: S4({ loop: 'both' }) },
        { id: 's4-rb', type: 'num', skill: 'switch', pts: 4, tagHe: 'סעיף ב', titleHe: 'נגד הבסיס המרבי', unit: 'kΩ', expected: w4.RBmax_ohm / 1000, tolRel: 0.012, bodyHe: ASK(`חשבו את ${L('RB(max)')}, ב-${L('kΩ')}.`), traps: [trap(30.303, `שכחתם להחסיר את ${L('VBE = 0.7V')}.`), trap(26060.6, `זה באוהם. התשובה ב-${L('kΩ')}.`), trap(16.97, `החסרתם את ${L('VLED')}. הנורית לא נמצאת בחוג הבסיס.`), trap(0.2606, 'השתמשתם בזרם הקולט. בחוג הבסיס עובר זרם הבסיס.')], hints: two(d.RB({ VCC_V: 5, Vi_V: 5 }, w4.IBmin_mA, 0, true), 1, 2), solution: [sol(d.RB({ VCC_V: 5, Vi_V: 5 }, w4.IBmin_mA, 0, true))], found: 'RB(max) = ' + fR(w4.RBmax_ohm), sim: S4({ loop: 'b' }) },
        { id: 's4-why', type: 'mc', skill: 'switch', pts: 2, tagHe: 'סעיף ב', titleHe: 'למה דווקא מרבי', bodyHe: P_(`חיברו נגד של ${L('15kΩ')} במקום ${L(cR(w4.RBmax_ohm))}.`) + ASK('מה יקרה?'), options: [opt('הטרנזיסטור ייצא מהרוויה', 'יוצאים מהרוויה כשאין מספיק זרם בסיס, כלומר עם נגד גדול יותר.'), opt(`הזרם בנורית יגדל, כי ${L('IB')} גדל`, `ברוויה הזרם בנורית נקבע בחוג הקולט: ${L(cI(w4.IC_mA))}. הוא לא יגדל.`), opt('הטרנזיסטור יישאר ברוויה', `נכון. נגד קטן יותר נותן זרם בסיס גדול יותר מהמזערי, והרוויה נשמרת.`, true)], sim: S4({ vals: { IC: true, IB: true }, cfg: Object.assign({}, c4, { RB_ohm: 15000 }), plain: ['RB'], live: 's4-why' }) },
        { id: 's4-high', type: 'num', skill: 'pulse', pts: 2, tagHe: 'סעיף ג', titleHe: 'בזמן הדופק', unit: 'V', expected: 0.2, bodyHe: P_(`בין ${L('0')} ל-${L('15 ms')} הכניסה ${L('5V')}, והטרנזיסטור ברוויה.`) + ASK(`מהו ${L('Vo')}?`), traps: [trap(5, `זה מתח הספק. ברוויה הטרנזיסטור כמעט קצר, ועליו נשאר רק מתח הרוויה.`), trap(0, `כמעט. ברוויה נשאר על הטרנזיסטור מתח קטן, והוא נתון בשאלה.`), trap(3.5, `שימו לב איפה מודדים: ${L('Vo')} הוא המתח על הטרנזיסטור.`)], hints: [hint(1, `${L('Vo = VCE')}, וברוויה ${L('VCE = VCE(sat)')}.`)], solution: [{ f: 'Vo = VCE(sat)', s: '', r: '= 0.2 V' }], found: 'Vo = 0.2 V', sim: S4({ vals: { IC: true, IB: true }, live: true }) },
        { id: 's4-low', type: 'num', skill: 'pulse', pts: 2, tagHe: 'סעיף ג', titleHe: 'לפני הדופק ואחריו', unit: 'V', expected: 5, bodyHe: P_(`הכניסה ${L('0V')}. אין זרם בסיס, והטרנזיסטור בקיטעון.`) + ASK(`מהו ${L('Vo')}?`), traps: [trap(0, `כשהכניסה ${L('0V')} הטרנזיסטור נתק, ולא קצר. אין זרם, אין מפל על הנגד, והמוצא עולה אל הספק.`), trap(0.2, `זה המתח ברוויה. כאן הטרנזיסטור בקיטעון.`), trap(3.5, `בלי זרם מניחים שאין מפל גם על הנורית, ולכן ${L('Vo = VCC')}.`)], hints: [hint(1, `אין זרם, ולכן אין מפל מתח על ${L('R')}.`)], solution: [{ f: 'Vo = VCC', s: '', r: '= 5 V' }], found: 'Vo = 5 V', sim: S4({ cfg: Object.assign({}, c4, { Vi_V: 0 }), vals: {}, plain: ['RB'], live: true }) },
        { id: 's4-plot', type: 'mc', skill: 'pulse', pts: 2, tagHe: 'סעיף ג', titleHe: 'התשובה לסעיף ג', bodyHe: ASK(`איזה גרף הוא ${L('Vo')}?`), options: [opt(pic([0, 5, 0]), 'הגרף הזה עוקב אחרי הכניסה. המתג הופך: כשהכניסה גבוהה, המוצא נמוך.'), opt(pic([5, 0.2, 5]), 'נכון. המוצא הפוך לכניסה, ומחליף מצב באותם רגעים.', true), opt(pic([5, 3.5, 5]), `בזמן הדופק הטרנזיסטור ברוויה, ולכן ${L('Vo = 0.2V')}.`)], sim: { mode: 'compute', fig: 'pulse', pulse: Object.assign({ after: 's4-plot' }, pulse4), note: 'שני הגרפים על אותו ציר זמן, זה מתחת לזה.' } }
      ]
    };

    // ============================================================ station 5: the personal task
    const A = personal.A, B = personal.B;
    const ca = { VCC_V: A.VCC, RB_ohm: A.RB, RC_ohm: A.RC, beta: A.beta }, ra = E.solve(ca), la = E.loadLine(ca).A.I_mA;
    const ca2 = Object.assign({}, ca, { RB_ohm: A.RB2 }), ra2 = E.solve(ca2);
    const cb = { VCC_V: B.VCC, VLED_V: B.VLED, RC_ohm: B.R, beta: B.beta, Vi_V: B.Vi, RB_ohm: B.RBs[0] }, wb = E.designSwitch(cb);
    const GA = { vMax: Math.ceil(A.VCC * 1.15), iMax: la * 1.25 };
    const PA = (o) => Object.assign({ mode: 'compute', part: 'a', cfg: ca, loop: 'both', given: ['β = ' + A.beta, 'VBE = 0.7V', 'VCE(sat) = 0.2V'] }, o);
    const PB = (o) => Object.assign({ mode: 'compute', part: 'b', cfg: cb, vo: true, loop: 'both', plain: ['RB'], given: ['β = ' + B.beta, 'VBE = 0.7V', 'VCE(sat) = 0.2V'] }, o);
    const t5 = (x) => 'חלק א: ' + x, t5b = (x) => 'חלק ב: ' + x;
    const swOpt = (RB) => { const s = E.solve(Object.assign({}, cb, { RB_ohm: RB })); return opt(L(cR(RB)), s.state === 'sat' ? `נכון. הנגד קטן מ-${L(cR(wb.RBmax_ohm))}, ולכן זרם הבסיס גדול מהמזערי.` : `הנגד גדול מ-${L(cR(wb.RBmax_ohm))}. זרם הבסיס ${L(cI(s.IB_mA))} קטן מהמזערי, והטרנזיסטור לא ברוויה.`, s.state === 'sat'); };
    const order = [1, 0, 2];                                    // the right resistor is not always first
    const s5 = {
      id: 's5', short: 'משימה אישית', title: 'משימה אישית: נקודת עבודה, רוויה ומתג', img: 'ws-notebook',
      introHe: 'אותם סוגי שאלות, עם נתונים משלכם. הרמזים כאן יקרים יותר, כי זו חזרה לבוחן.',
      question: { sourceHe: 'המשימה האישית', personal: true,
        textHe: P_(`<b>חלק א.</b> במעגל עם ${L('RB')} ו-${L('RC')}: ${L('VCC = ' + cV(A.VCC))}, ${L('RB = ' + cR(A.RB))}, ${L('RC = ' + cR(A.RC))}, ${L('β = ' + A.beta)}. מצאו את נקודת העבודה. אחר כך מחליפים את ${L('RB')} ל-${L(cR(A.RB2))}.`)
          + P_(`<b>חלק ב.</b> מתג לנורית: ${L('VCC = ' + cV(B.VCC))}, ${L('VLED = ' + cV(B.VLED))}, ${L('R = ' + cR(B.R))}, ${L('β = ' + B.beta)}, ובכניסה ${L('Vi = ' + cV(B.Vi))}.`) + P_(`בשני החלקים ${L('VBE = 0.7V')} ו-${L('VCE(sat) = 0.2V')}.`) },
      steps: [
        { id: 's5-ib', part: 'a', type: 'num', skill: 'base', pts: 4, titleHe: t5('זרם הבסיס'), unit: 'µA', expected: uA(ra.IB_mA), bodyHe: ASK(`חשבו את ${L('IB')}, ב-${L('µA')}.`), traps: traps(uA(ra.IB_mA), [trap(A.VCC / A.RB * 1e6, `שכחתם להחסיר את ${L('VBE')}.`), trap(ra.IB_mA, tradeU)]), hints: two(d.IB(ca, ra.IB_mA), 2, 2), solution: [sol(d.IB(ca, ra.IB_mA))], found: 'IB = ' + fI(ra.IB_mA), sim: PA({ loop: 'b', vals: { IB: 's5-ib', IC: 's5-ic', VCE: 's5-vce' } }) },
        { id: 's5-ic', part: 'a', type: 'num', skill: 'currents', pts: 3, titleHe: t5('זרם הקולט'), unit: 'mA', expected: ra.IC_mA, bodyHe: ASK(`מניחים מצב פעיל. חשבו את ${L('IC')}, ב-${L('mA')}.`), traps: traps(ra.IC_mA, [trap(ra.IC_mA * 1000, `זה ב-${L('µA')}.`), trap(ra.ICmax_mA, 'זה הזרם ברוויה. קודם מניחים מצב פעיל.')]), hints: two(d.IC(A.beta, ra.IB_mA), 1, 2), solution: [sol(d.IC(A.beta, ra.IB_mA))], found: 'IC = ' + fI(ra.IC_mA), sim: PA({ vals: { IB: 's5-ib', IC: 's5-ic', VCE: 's5-vce' } }) },
        { id: 's5-vce', part: 'a', type: 'num', skill: 'collector', pts: 4, titleHe: t5('המתח ' + T('VCE')), unit: 'V', expected: ra.VCE_V, bodyHe: ASK(`חשבו את ${L('VCE')}.`), traps: traps(ra.VCE_V, [trap(ra.VRC_V, `זה המתח על ${L('RC')}.`), trap(ra.VCE_V - 0.7, `${L('0.7V')} שייך לחוג הבסיס בלבד.`)]), hints: two(d.VCE(ca, ra.IC_mA), 2, 2), solution: [sol(d.VCE(ca, ra.IC_mA))], found: 'VCE = ' + fV(ra.VCE_V), sim: PA({ loop: 'c', vals: { IB: 's5-ib', IC: 's5-ic', VCE: 's5-vce' } }) },
        { id: 's5-a', part: 'a', type: 'num', skill: 'line', pts: 3, titleHe: t5('קצה קו העבודה'), unit: 'mA', expected: la, tolRel: 0.012, bodyHe: ASK(`קו העבודה פוגש את ציר הזרם בנקודה ${T('A')}. חשבו את ${L('IC(A)')}, ב-${L('mA')}.`), traps: traps(la, [trap(ra.IC_mA, `זה הזרם של ${T('Q')}.`), trap(ra.ICmax_mA, `בקצה הקו מדמיינים קצר מלא, בלי ${L('0.2V')}.`)], 0.012), hints: two(d.A(ca), 2, 1), solution: [sol(d.A(ca))], found: 'IC(A) = ' + fI(la), sim: PA({ loop: 'c', vals: { IB: true, IC: true, VCE: true }, graph: Object.assign({ after: 's5-a', line: true, A: true, B: true, Q: true }, GA) }) },
        { id: 's5-dem', part: 'a', type: 'num', skill: 'base', pts: 4, titleHe: t5('מחליפים את ' + T('RB')), unit: 'mA', expected: ra2.demand_mA, bodyHe: P_(`עכשיו ${L('RB = ' + cR(A.RB2))}.`) + ASK(`כמה זרם קולט הבסיס מבקש? חשבו את ${L('β · IB')}, ב-${L('mA')}.`), traps: traps(ra2.demand_mA, [trap(ra2.ICmax_mA, 'זה מה שהענף מאפשר. השאלה היא כמה הבסיס מבקש.'), trap(ra.IC_mA, `זה הזרם עם הנגד הקודם. מחשבים מחדש את ${L('IB')}.`), trap(uA(ra2.IBactive_mA), `זה ${L('IB')} ב-${L('µA')}. עכשיו כופלים ב-${L('β')}.`)]), hints: [hint(2, `קודם ${L('IB = (VCC - VBE) / RB')} עם הנגד החדש, ואז כופלים ב-${L('β')}.`), hint(2, L('IB = ' + cI(ra2.IBactive_mA)))], solution: [sol(d.IB(ca2, ra2.IBactive_mA)), sol(d.demand(A.beta, ra2.IBactive_mA))], found: 'β·IB = ' + fI(ra2.demand_mA), sim: PA({ cfg: ca2, loop: 'b', vals: { IB: 's5-dem' } }) },
        { id: 's5-max', part: 'a', type: 'num', skill: 'sat', pts: 4, titleHe: t5('מה הענף מאפשר'), unit: 'mA', expected: ra2.ICmax_mA, tolRel: 0.01, bodyHe: ASK(`חשבו את ${L('ICmax')}, ב-${L('mA')}.`), traps: traps(ra2.ICmax_mA, [trap(la, `שכחתם את ${L('VCE(sat) = 0.2V')}.`), trap(ra2.demand_mA, 'זה מה שהבסיס מבקש.')], 0.01), hints: two(d.ICmax(ca2), 2, 2), solution: [sol(d.ICmax(ca2))], found: 'ICmax = ' + fI(ra2.ICmax_mA), sim: PA({ cfg: ca2, loop: 'c', vals: { IB: true } }) },
        { id: 's5-st', part: 'a', type: 'mc', skill: 'state', pts: 4, titleHe: t5('המצב החדש'), bodyHe: ASK('מה המצב עכשיו, ומהם הזרם והמתח?'), options: [opt(`פעיל: ${L('IC = ' + cI(ra2.demand_mA))}`, `הזרם הזה גדול ממה שהענף מאפשר, ${L(cI(ra2.ICmax_mA))}.`), opt(`רוויה: ${L('IC = ' + cI(ra2.ICmax_mA))}, ${L('VCE = 0.2V')}`, `נכון. ${L('β · IB > ICmax')}, ולכן הזרם הוא מה שהענף מאפשר.`, true), opt(`רוויה: ${L('IC = ' + cI(ra2.demand_mA))}, ${L('VCE = 0.2V')}`, 'המצב והמתח נכונים. הזרם לא: ברוויה הענף קובע אותו.'), opt(`קיטעון: ${L('IC = 0')}, ${L('VCE = ' + cV(A.VCC))}`, 'יש זרם בסיס, ולכן זה לא קיטעון.')], sim: PA({ cfg: ca2, vals: { IB: true, IC: 's5-st', VCE: 's5-st' }, live: 's5-st', graph: Object.assign({ after: 's5-st', line: true, A: true, B: true, Q: true }, GA) }) },
        { id: 's5-led', part: 'b', type: 'num', skill: 'sat', pts: 4, titleHe: t5b('זרם הנורית'), unit: 'mA', expected: wb.IC_mA, bodyHe: P_('כדי שהמתג יהיה סגור, הטרנזיסטור צריך להיות ברוויה.') + ASK(`חשבו את זרם הנורית ברוויה, ב-${L('mA')}.`), traps: traps(wb.IC_mA, [trap((B.VCC - B.VLED) / B.R * 1000, `שכחתם את ${L('VCE(sat) = 0.2V')}.`), trap((B.VCC - 0.2) / B.R * 1000, 'שכחתם את הנורית.'), trap(B.VCC / B.R * 1000, 'קודם מחסירים את הנורית ואת הטרנזיסטור.')]), hints: two(d.ICmax(cb, 'IC'), 2, 2), solution: [sol(d.ICmax(cb, 'IC'))], found: 'IC = ' + fI(wb.IC_mA), sim: PB({ loop: 'c', vals: { IC: 's5-led' }, live: 's5-led' }) },
        { id: 's5-ibm', part: 'b', type: 'num', skill: 'switch', pts: 3, titleHe: t5b('זרם הבסיס המזערי'), unit: 'µA', expected: uA(wb.IBmin_mA), bodyHe: ASK(`חשבו את ${L('IB(min)')}, ב-${L('µA')}.`), traps: [trap(wb.IBmin_mA, tradeU)], hints: two(d.IBmin(wb.IC_mA, B.beta), 2, 1), solution: [sol(d.IBmin(wb.IC_mA, B.beta))], found: 'IB(min) = ' + fI(wb.IBmin_mA), sim: PB({ vals: { IC: true } }) },
        { id: 's5-rbm', part: 'b', type: 'num', skill: 'switch', pts: 5, titleHe: t5b('נגד הבסיס המרבי'), unit: 'kΩ', expected: kO(wb.RBmax_ohm), tolRel: 0.012, bodyHe: ASK(`חשבו את ${L('RB(max)')}, ב-${L('kΩ')}.`), traps: traps(kO(wb.RBmax_ohm), [trap(B.Vi / wb.IBmin_mA, `שכחתם להחסיר את ${L('VBE')}.`), trap(wb.RBmax_ohm, `זה באוהם. התשובה ב-${L('kΩ')}.`), trap((B.VCC - 0.7) / wb.IBmin_mA, `המקור של חוג הבסיס כאן הוא ${L('Vi')}, ולא ${L('VCC')}.`)], 0.012), hints: two(d.RB(cb, wb.IBmin_mA, 0, true), 2, 3), solution: [sol(d.RB(cb, wb.IBmin_mA, 0, true))], found: 'RB(max) = ' + fR(wb.RBmax_ohm), sim: PB({ loop: 'b', vals: { IC: true } }) },
        { id: 's5-pick', part: 'b', type: 'mc', skill: 'switch', pts: 3, titleHe: t5b('בוחרים נגד מהמגירה'), bodyHe: ASK('איזה נגד ישאיר את הטרנזיסטור ברוויה?'), options: order.map((i) => swOpt(B.RBs[i])), sim: PB({ vals: { IC: true }, live: 's5-pick' }) },
        { id: 's5-vo', part: 'b', type: 'num', skill: 'pulse', pts: 3, titleHe: t5b('הכניסה יורדת'), unit: 'V', expected: B.VCC, bodyHe: P_(`הכניסה יורדת ל-${L('0V')}.`) + ASK(`מהו ${L('Vo')}?`), traps: [trap(0, 'הטרנזיסטור עכשיו נתק, ולא קצר. בלי זרם אין מפל על הנגד.'), trap(0.2, 'זה המוצא ברוויה. עכשיו הטרנזיסטור בקיטעון.')], hints: [hint(2, 'אין זרם בסיס, ולכן אין זרם קולט ואין מפל על הנגד.')], solution: [{ f: 'Vo = VCC', s: '', r: '= ' + fV(B.VCC) }], found: 'Vo = ' + fV(B.VCC), afterHe: 'סיימתם. בבוחן יופיעו אותם שני סוגי שאלות, עם מספרים אחרים.', sim: PB({ cfg: Object.assign({}, cb, { Vi_V: 0 }), loop: undefined, vals: {}, live: true }) }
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
    ACTIVITY_ID: 'u6-transistor-guided',              // the key in gas/Code.gs APPS and in the browser's storage: never change it once students started
    VERSION: 1,
    ACTIVITY_TITLE: 'פעילות מודרכת: הטרנזיסטור ב-DC, נקודת עבודה ומתג',
    ACTIVITY_TITLE_HTML: 'פעילות מודרכת: <span style="white-space:nowrap">הטרנזיסטור ב-<bdi dir="ltr">DC</bdi>,</span> <span style="white-space:nowrap">נקודת עבודה ומתג</span>',
    KICKER_HTML: 'יחידה <span dir="ltr">U6</span> · אלקטרוניקה תקבילית י"א · שאלון <span dir="ltr">815381</span>',
    INTRO_HTML: 'חמש תחנות: חימום, נקודת עבודה וקו עבודה בסימולטור, בגרות 2021, בגרות 2024, ומשימה אישית שהיא חזרה לבוחן. בכל שלב מחשבים ומקלידים תשובה.',
    HERO_IMG: 'hero', BRAND_MARK: 'U6', BRAND_TEXT: 'פעילות מודרכת · הטרנזיסטור',
    SHEET_NAME: 'דף הנוסחאות', SHEET_BUTTON: 'דף נוסחאות', SHEET_TITLE: 'דף נוסחאות: הטרנזיסטור ב-DC',
    FOOTER_HTML: 'מגמת הנדסת אלקטרוניקה ומחשבים · כיתה י"א · הסימולטור: מעבדת הטרנזיסטור של יחידה <bdi dir="ltr">U6</bdi>',
    RULES_HTML: [
      'לכל שלב יש ניקוד. תשובה נכונה בניסיון ראשון ובלי רמזים נותנת את מלוא הנקודות.',
      '<b>רמז עולה נקודות</b>: המחיר כתוב על הכפתור. תשובה שגויה מורידה נקודה.',
      '<b>דף הנוסחאות חינם</b> וזמין תמיד בכפתור שלמעלה.',
      'מה שצריך לחשב מסומן בסימולטור בסימן שאלה כתום. אחרי תשובה נכונה הוא מתחלף בערך ירוק.',
      'זרם בסיס כותבים ב-<bdi dir="ltr">µA</bdi>, זרם קולט ב-<bdi dir="ltr">mA</bdi>. היחידה כתובה ליד תיבת התשובה.',
      'העבודה נשמרת כל הזמן. אפשר לסגור את הדף ולהמשיך אחר כך מאותו מקום.',
      'בתחנה האחרונה לכל אחד נתונים משלו, והרמזים יקרים יותר. התוצאות נשלחות למורה.'
    ],
    SKILLS, FORMULAS, makePersonal, paramsText,
    /** for tools/check_guided.js: the value spaces of station 5 */
    _space: { A: SPACE_A, B: SPACE_B },
    build
  };
})(typeof window !== 'undefined' ? window : globalThis);
