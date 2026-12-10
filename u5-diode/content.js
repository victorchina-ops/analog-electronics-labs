/**
 * content.js - DiodeContent: the texts shared by the tabs of the U5 diode lab.
 * The formula sheet follows the unit's one-page formula sheet (the page allowed in the quiz and the test).
 * Formulas are plain left-to-right strings; Hebrew cells may contain L()/T() markup.
 */
(function (global) {
  'use strict';
  const E = global.DiodeEngine;
  const L = E.L, T = E.T;

  // The learning route. Ids are used by the home chips, by DiodeApp.go('learn', { station }) and by learn.js.
  // img: the station's vignette in guided/img/ (house-style illustration; a missing file is simply not shown).
  const LEARN_STATIONS = [
    { id: 's1', img: 'st-valve', titleHe: 'הדיודה: רכיב שמוליך בכיוון אחד', shortHe: 'רכיב חד-כיווני', formula: 'A → K', meeting: 21 },
    { id: 's2', img: 'st-boxes', titleHe: 'האופיין ושלושת המודלים', shortHe: 'שלושת המודלים', formula: 'VD = 0 | 0.7V | VD0 + ID·rd', meeting: 21 },
    { id: 's3', img: 'st-bridge', titleHe: 'מוליכה או לא?', shortHe: 'מוליכה או לא', formula: 'E > VD ?', meeting: 21 },
    { id: 's4', img: 'st-lines', titleHe: 'קו העבודה: הנקודות A ו-B', shortHe: 'קו העבודה', formula: 'ID = (E - VD) / R', meeting: 21 },
    { id: 's5', img: 'st-crossroads', titleHe: 'נקודת העבודה Q', shortHe: 'נקודת העבודה', formula: 'Q = (VD , ID)', meeting: 21 },
    { id: 's6', img: 'st-lamp', titleHe: 'נורית LED ונגד הגבלה', shortHe: 'נורית LED', formula: 'R = (V - VLED) / I', meeting: 22 },
    { id: 's7', img: 'st-exam', titleHe: 'הנורית בתוך שאלת בגרות', shortHe: 'הנורית בבגרות', formula: 'I = (V - VLED) / R', meeting: 22 },
    { id: 's8', img: 'st-tank', titleHe: 'רשות: מייצב זנר', shortHe: 'זנר (רשות)', formula: 'IZ = I - IL', meeting: 22, optional: true }
  ];

  // The formula sheet, section by section.
  const FORMULA_SHEET = [
    {
      titleHe: 'שלושת המודלים של הדיודה - מה יש בתוכה',
      compare: [
        ['', 'אידיאלית', 'מקור מתח', 'מקור מתח ונגד'],
        ['כשמוליכה היא', 'קצר', 'מקור מתח קבוע', 'מקור מתח ונגד קטן'],
        ['המתח עליה', L('VD = 0'), L('VD = 0.7V'), L('VD = VD0 + ID·rd')],
        ['הזרם במעגל טורי', L('ID = E/R'), L('ID = (E-VD)/R'), L('ID = (E-VD0)/(R+rd)')],
        ['כשאינה מוליכה', 'נתק', 'נתק', 'נתק'],
        ['האופיין', 'קו אנכי על ציר הזרם', 'קו אנכי ב-' + T('VD'), 'קו משופע מ-' + T('VD0')],
        ['מתי משתמשים', 'כשכתוב אידיאלית', 'כשנתון ' + T('VD'), 'כשנתונים ' + T('VD0') + ' ו-' + T('rd')]
      ],
      noteHe: 'דיודה מוליכה רק בממתח קדמי, ורק כשהמתח שמגיע אליה גדול ממתח הסף. אחרת היא נתק: הזרם אפס, וכל המתח נופל עליה.'
    },
    {
      titleHe: 'קו העבודה ונקודת העבודה',
      rows: [
        { f: 'E = ID · R + VD', what: 'משוואת המתחים של מעגל טורי: מקור, נגד ודיודה', when: 'תמיד; כל שאר הנוסחאות נגזרות ממנה' },
        { f: 'ID = (E - VD) / R', what: 'קו העבודה: קו ישר במישור האופיין', when: 'כשמבקשים את משוואת קו העבודה' },
        { f: 'VD = 0 → ID = E / R', what: 'הנקודה A: החיתוך עם ציר הזרם (מקצרים את הדיודה)', when: 'הנקודה הראשונה לשרטוט' },
        { f: 'ID = 0 → VD = E', what: 'הנקודה B: החיתוך עם ציר המתח (מנתקים את הדיודה)', when: 'הנקודה השנייה לשרטוט' },
        { f: 'R = E / Imax', what: 'מקו נתון: E מציר המתח, Imax מציר הזרם', when: 'כשהקו נתון ומבקשים את רכיבי המעגל' },
        { f: 'rd = ΔVD / ΔID', what: 'ההתנגדות הדינמית: שיפוע הקטע המוליך של האופיין', when: 'כשהאופיין נתון בגרף' },
        { f: 'ID = (E - VD0) / (R + rd)', what: 'נקודת העבודה במודל 3: שני הנגדים בטור', when: 'אחרי שמצאו VD0 ו-rd מהאופיין' },
        { f: 'VD = VD0 + ID · rd', what: 'המתח על הדיודה בנקודת העבודה', when: 'במודל 3, אחרי שמצאו את הזרם' }
      ],
      bulletsHe: [
        'שני שיפועים, שני נגדים: השיפוע של האופיין נותן את הנגד הפנימי, והשיפוע של קו העבודה נותן את הנגד החיצוני.',
        'מקור גדול יותר: הקו זז במקביל לעצמו. נגד גדול יותר: הנקודה ' + T('A') + ' יורדת, והנקודה ' + T('B') + ' נשארת.',
        'נקודת העבודה היא החיתוך של קו העבודה עם האופיין. בטרנזיסטור אותו קו, עם מתח הספק במקום המקור ונגד הקולט במקום הנגד.'
      ]
    },
    {
      titleHe: 'נורית LED, ודיודה בתוך ענף',
      rows: [
        { f: 'I = (V - VLED) / R', what: 'הזרם בנורית: המתח שנשאר על הנגד חלקי הנגד', when: 'כשהמתח V גדול מ-VLED והנורית בכיוון ההולכה' },
        { f: 'R = (V - VLED) / I', what: 'נגד ההגבלה לזרם רצוי', when: 'כשבוחרים נגד לנורית' },
        { f: 'V > VLED', what: 'התנאי שהנורית דולקת, כשהיא בכיוון ההולכה', when: 'כשמבקשים תחום מתחים שבו הנורית דולקת' },
        { f: 'PD = VD · ID', what: 'ההספק שמתפתח בדיודה', when: 'כשמבקשים הספק' }
      ],
      noteHe: 'כל מפל מתח קבוע שבענף - נורית, דיודה או מתג סגור - יורד מהמתח שמגיע לענף, ומה שנשאר נופל על הנגד.'
    },
    {
      titleHe: 'סדר הפתרון',
      stepsHe: [
        'מוצאים את המתח בשני הקצוות של הענף שבו הדיודה או הנורית.',
        'בודקים כיוון ומתח סף: ממתח אחורי, או מתח קטן ממתח הסף - נתק, והזרם אפס.',
        'אם מוליכה: מחליפים במודל שהשאלה נותנת, ומחשבים את הזרם.',
        'אם נתון אופיין בגרף: הנקודות ' + T('A') + ' ו-' + T('B') + ' של קו העבודה, מחברים, וקוראים את נקודת המפגש.',
        'הטעות הנפוצה: לשכוח להחסיר את מתח ההולכה, או לכתוב "אפס וולט" על דיודה שאינה מוליכה - עליה נופל כל מתח המקור.'
      ]
    },
    {
      titleHe: 'רשות: מייצב זנר',
      rows: [
        { f: 'I = (E - VZ) / R', what: 'הזרם בנגד הטורי של מייצב זנר', when: 'כשהזנר מוליך ומחזיק את VZ' },
        { f: 'IL = VZ / RL', what: 'הזרם בעומס: המתח המיוצב חלקי העומס', when: 'במייצב זנר' },
        { f: 'IZ = I - IL', what: 'מה שלא עובר בעומס עובר בזנר', when: 'חוק הזרמים בצומת המוצא' }
      ],
      noteHe: 'הזנר מייצב רק אם בלעדיו המתח על העומס היה גדול ממתח הזנר.'
    }
  ];

  // The diode today, the transistor in the next unit: the same load line with new names.
  const TRANSISTOR_BRIDGE = [
    ['', 'דיודה - היום', 'טרנזיסטור - היחידה הבאה'],
    ['מקור המתח', 'E', 'VCC'],
    ['הנגד שבטור', 'R', 'RC'],
    ['המתח על הרכיב', 'VD', 'VCE'],
    ['הזרם ברכיב', 'ID', 'IC'],
    ['משוואת קו העבודה', 'ID = (E - VD) / R', 'IC = (VCC - VCE) / RC'],
    ['חיתוך עם ציר המתח', 'E', 'VCC'],
    ['חיתוך עם ציר הזרם', 'E / R', 'VCC / RC']
  ];

  // Where the diode shows up in paper 815381, and what is asked there.
  const EXAM_MAP = [
    { year: 2018, q: 3, whereHe: 'שתי נוריות במוצא של שני משווים', askedHe: 'באיזה תחום מתחים הנוריות דולקות' },
    { year: 2020, q: 5, whereHe: 'נורית במוצא של משווה', askedHe: 'כמה זמן הנורית דולקת' },
    { year: 2021, q: 3, whereHe: 'קו עבודה של טרנזיסטור', askedHe: 'מתח הספק ונגד הקולט מתוך הקו' },
    { year: 2023, q: 4, whereHe: 'נורית במוצא של מגבר שרת', askedHe: 'מתי הנורית דולקת, והזרם במוצא' },
    { year: 2024, q: 3, whereHe: 'נורית בענף של מתג טרנזיסטורי', askedHe: 'הזרם בנורית' },
    { year: 2024, q: 4, whereHe: 'שתי נוריות במוצא של מגבר שרת', askedHe: 'איזו נורית דולקת, והזרם דרכה' },
    { year: 2025, q: 3, whereHe: 'דיודה בענף הקולט של מגבר', askedHe: 'נקודת העבודה של הטרנזיסטור' }
  ];

  // Everything the unit says in one table: what is given, what to do, the formula.
  const UNIT_TABLE = [
    ['מה נתון', 'מה עושים', 'הנוסחה'],
    ['ממתח אחורי', 'נתק', 'I = 0'],
    ['ממתח קדמי, מתחת למתח הסף', 'נתק', 'I = 0'],
    ['דיודה אידיאלית שמוליכה', 'קצר', 'ID = E / R'],
    ['נתון מתח הולכה', 'מקור מתח קבוע', 'ID = (E - VD) / R'],
    ['נתונים מתח סף והתנגדות דינמית', 'מקור מתח ונגד', 'ID = (E - VD0) / (R + rd)'],
    ['נתון אופיין בגרף', 'קו עבודה, וחיתוך עם האופיין', 'ID = (E - VD) / R'],
    ['נורית עם נגד', 'כמו מקור מתח קבוע', 'I = (V - VLED) / R']
  ];

  // Typical conduction voltages of LEDs by colour (the exam always gives VLED).
  const LED_COLOURS = [
    { key: 'red', nameHe: 'אדומה', VLED_V: 1.8, css: '#ef4444' },
    { key: 'yellow', nameHe: 'צהובה', VLED_V: 2.0, css: '#eab308' },
    { key: 'green', nameHe: 'ירוקה', VLED_V: 2.2, css: '#22c55e' },
    { key: 'blue', nameHe: 'כחולה', VLED_V: 3.2, css: '#3b82f6' }
  ];

  global.DiodeContent = {
    LEARN_STATIONS: LEARN_STATIONS,
    FORMULA_SHEET: FORMULA_SHEET,
    TRANSISTOR_BRIDGE: TRANSISTOR_BRIDGE,
    EXAM_MAP: EXAM_MAP,
    UNIT_TABLE: UNIT_TABLE,
    LED_COLOURS: LED_COLOURS
  };
})(typeof window !== 'undefined' ? window : globalThis);
