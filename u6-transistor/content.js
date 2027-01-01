/**
 * content.js - BjtContent: the texts shared by the tabs of the U6 transistor site: the learning route and the formula sheet.
 * Formulas are plain left-to-right strings; Hebrew cells may contain L()/T() markup.
 */
(function (global) {
  'use strict';
  const E = global.BjtEngine || require('./engine.js'), L = E.L, T = E.T;

  // Ids are used by the home chips, by BjtApp.go('learn', { station }) and by learn.js. thumb: a small drawing (BjtVisuals).
  const LEARN_STATIONS = [
    { id: 's1', img: 'st-tap', titleHe: 'שלוש רגליים וברז אחד', shortHe: 'שלוש רגליים', formula: 'B · C · E', meeting: 26, thumb: function (v) { return v.tap(0.6); } },
    { id: 's2', img: 'st-rivers', titleHe: 'הזרמים וההגבר', shortHe: 'הזרמים', formula: 'IC = β · IB', meeting: 26, thumb: function (v) { return v.symbol({}); } },
    { id: 's3', img: 'st-gates', titleHe: 'קיטעון, פעיל ורוויה', shortHe: 'שלושת המצבים', formula: 'VCE = 0.2V ?', meeting: 26, thumb: function (v) { return v.inside('active'); } },
    { id: 's4', img: 'st-loops', titleHe: 'שני חוגים וארבעה צעדים', shortHe: 'נקודת העבודה', formula: 'IB → IC → VCE', meeting: 26, thumb: function (v) { return v.circuit({ loop: 'both' }); } },
    { id: 's5', img: 'st-loadline', titleHe: 'קו העבודה ומשפחת האופיינים', shortHe: 'קו העבודה', formula: 'A = VCC / RC', meeting: 27, thumb: function (v) { return v.graph({ vMax: 12, iMax: 6, beta: 100, curves: [0.01, 0.02, 0.03, 0.04], line: { V: 10, I: 5 }, Q: { V: 4, I: 3, label: ' ' }, labels: false, noX: true, noY: true }); } },
    { id: 's6', img: 'st-overflow', titleHe: 'מה מזיז את הנקודה, ומתי רוויה', shortHe: 'הזזת Q ורוויה', formula: 'β·IB > ICmax ?', meeting: 27, thumb: function (v) { return v.inside('sat'); } },
    { id: 's7', img: 'st-switch', titleHe: 'הטרנזיסטור כמתג', shortHe: 'מתג ונורית', formula: 'RB(max)', meeting: 28, thumb: function (v) { return v.circuit({ vi: true, led: true, lit: 1, vo: true }); } },
    { id: 's8', img: 'st-toolbox', titleHe: 'התוספות של הבגרות', shortHe: 'תוספות הבגרות', formula: 'VD · RE · R2', meeting: 29, thumb: function (v) { return v.circuit({ re: true, r2: true }); } }
  ];

  const FORMULA_SHEET = [
    { titleHe: 'שלושת המצבים של הטרנזיסטור',
      compare: [['', '1. קיטעון', '2. מצב פעיל', '3. רוויה'], ['הברז', 'סגור', 'פתוח חלקית', 'פתוח עד הסוף'], ['בין קולט לאמיטר', 'נתק', 'מקור זרם', 'כמעט קצר'], ['זרם הקולט', L('IC = 0'), L('IC = β · IB'), L('IC = ICmax')], ['המתח', L('VCE = VCC'), 'בין ' + L('0.2V') + ' ל-' + L('VCC'), L('VCE = 0.2V')], ['כמתג', 'פתוח', '-', 'סגור']],
      noteHe: 'רק במצב פעיל מותר לכתוב ' + L('IC = β · IB') + '.' },
    { titleHe: 'הזרמים ונקודת העבודה',
      rows: [
        { f: 'IC = β · IB', what: 'מהבסיס אל הקולט כופלים', when: 'רק במצב פעיל' },
        { f: 'IE = IC + IB = (β + 1) · IB', what: 'האמיטר נושא את שני הזרמים', when: 'תמיד. הצורה השנייה רק במצב פעיל' },
        { f: 'IB = (VCC - VBE) / RB', what: 'חוג הבסיס', when: 'הצעד הראשון כשהנגדים נתונים' },
        { f: 'VCE = VCC - IC · RC', what: 'חוג הקולט', when: 'אחרי שמצאו את IC' },
        { f: 'RC = (VCC - VCE) / IC', what: 'חוג הקולט, הפוך', when: 'כשנקודת העבודה נתונה' },
        { f: 'RB = (VCC - VBE) / IB', what: 'חוג הבסיס, הפוך', when: 'כשנקודת העבודה נתונה' }] },
    { titleHe: 'קו העבודה',
      rows: [
        { f: 'A: IC(A) = VCC / RC', what: 'הקצה על ציר הזרם', when: 'מדמיינים קצר בין קולט לאמיטר' },
        { f: 'B: VCE(B) = VCC', what: 'הקצה על ציר המתח', when: 'מדמיינים נתק' },
        { f: 'RC = VCC / IC(A)', what: 'מהגרף אל הנגד', when: 'כשהקו נתון בגרף' }],
      bulletsHe: [T('RB') + ' קטן יותר: הקו במקום, והנקודה עולה.', T('RC') + ' גדול יותר: הקצה ' + T('A') + ' יורד, והקצה ' + T('B') + ' במקום.', L('VCC') + ' גדול יותר: הקו זז במקביל.'] },
    { titleHe: 'רוויה ומתג',
      rows: [
        { f: 'ICmax = (VCC - VCE(sat)) / RC', what: 'מה שהענף מאפשר', when: 'משווים ל-β·IB, או מחשבים זרם ברוויה' },
        { f: 'IC = (VCC - VLED - VCE(sat)) / R', what: 'זרם הנורית', when: 'מתג סגור עם נורית' },
        { f: 'IB(min) = IC / β', what: 'זרם הבסיס המזערי לרוויה', when: 'כשמתכננים מתג' },
        { f: 'RB(max) = (Vi - VBE) / IB(min)', what: 'נגד הבסיס המרבי', when: 'כשמתכננים מתג' }] },
    { titleHe: 'תוספות',
      rows: [
        { f: 'IB = (VCC - VD - VBE) / RB', what: 'דיודה אחרי הספק', when: 'מחסירים אותה בשני החוגים' },
        { f: 'IB = (VCC - VBE) / (RB + (β + 1) · RE)', what: 'נגד באמיטר', when: 'כש-IB לא נתון' },
        { f: 'VCE = VCC - IC · RC - IE · RE', what: 'חוג הקולט עם נגד באמיטר', when: 'אחרי שמצאו את הזרמים' },
        { f: 'I1 = (VCC - VBE) / R1 , I2 = VBE / R2', what: 'שני נגדים בבסיס, האמיטר על האדמה', when: 'ואז IB = I1 - I2' }] },
    { titleHe: 'סדר הפתרון',
      stepsHe: ['מסתכלים על המעגל: איפה חוג הבסיס, איפה חוג הקולט, ומה נוסף. קבלים מוחקים.', 'רושמים מה נתון ומה מחפשים.', 'מתחילים בחוג שיש בו נעלם אחד.', 'עוברים לצד השני בעזרת ' + L('β') + ', רק אם המצב פעיל.', 'מסיימים במבחן ' + L('VCE') + ': אם יצא פחות מ-' + L('0.2V') + ', הטרנזיסטור ברוויה, ומחשבים מחדש.'] }
  ];

  global.BjtContent = { LEARN_STATIONS: LEARN_STATIONS, FORMULA_SHEET: FORMULA_SHEET };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.BjtContent;
})(typeof window !== 'undefined' ? window : globalThis);
