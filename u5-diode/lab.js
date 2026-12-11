/**
 * lab.js - the live lab of unit U5 (the diode).
 *
 * Three modes on one page:
 *   series  - a source, a resistor and one or two diodes in series, in the three models; the circuit
 *             with "what is inside the diode", the voltage law as a bar, and the I-V graph with the
 *             load line whose points A and B can be dragged.
 *   led     - an LED in a branch, in the four shapes of the exam.
 *   zener   - the zener regulator (optional topic).
 *
 * Every number comes from DiodeEngine; every drawing from DiodeVisuals (guarded: the page works
 * and shows a placeholder when the drawing library is missing).
 *
 * DiodeApp.register('lab', { mount(root), show(payload), redraw() })
 * show({ mode: 'series' | 'led' | 'zener', cfg: {...}, model: 'ideal' | 'source' | 'sourceR' })
 */
(function (global) {
  'use strict';

  const EN = global.DiodeEngine;
  const CT = global.DiodeContent || {};
  const L = EN.L, T = EN.T, esc = EN.escapeHtml;
  const VIS = function () { return global.DiodeVisuals || null; };

  const E_MAX = 60;            // the largest source the number box accepts (the slider stops at 12 V)
  const MODEL_VAR = { ideal: 'var(--c-wire)', source: 'var(--c-src)', sourceR: 'var(--c-rd)' };
  const MODEL_PAL = { ideal: 'wire', source: 'src', sourceR: 'rd' };
  const LED_COLOURS = CT.LED_COLOURS || [{ key: 'red', nameHe: 'אדומה', VLED_V: 1.8, css: '#ef4444' }];

  // ---------------------------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------------------------
  const st = {
    mode: 'series',
    s: { E_V: 10, R_ohm: 1000, model: 'source', VD_V: 0.7, VD0_V: 0.7, rd_ohm: 20,
         diodeReversed: false, sourceReversed: false, nDiodes: 1 },
    view: 'symbol',                     // 'symbol' | 'model'
    g: { others: false, real: false, ghost: true, slope: true, zoom: false },
    settled: null,                      // the load line after the last finished change
    ghost: null,                        // the load line before it
    axes: null,                         // { v, i } the calm ranges of the graph
    drag: null,                         // { which: 'A' | 'B', id }
    hover: null,                        // 'E' | 'D' while the pointer is over them on the circuit
    explore: null,                      // { id, base: cfg }
    led: { kind: 'output', colour: 'red', VLED_V: 1.8, Vout_V: 5, VCC_V: 9, E_V: 9,
           R_ohm: 330, R5_ohm: 500, R6_ohm: 300, VS_V: 0.2, switchOpen: false, ledReversed: false,
           nLeds: 1, Imax_mA: 20, wantI_mA: 10 },
    z: { E_V: 10, R_ohm: 5, VZ_V: 5, RL_ohm: 8, RLon: true, IZmax_mA: 1500 }
  };

  let root = null;
  const ui = {};                       // element references
  const fields = [];                   // number fields: { mode, sync() }
  let lastGraph = null;                // the return value of drawIVGraph (toPx / fromPx)
  let lastHit = null;                  // the hit boxes of the series circuit
  let phase = 0, rafId = 0, lastT = 0;

  // ---------------------------------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------------------------------
  function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }
  function q(sel) { return root.querySelector(sel); }
  function qa(sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }

  function roundSig(x, n) {
    if (!(x > 0) || !Number.isFinite(x)) return x;
    const p = Math.pow(10, Math.floor(Math.log10(x)) - n + 1);
    return Number((Math.round(x / p) * p).toPrecision(12));
  }

  function niceCeil(x) {
    if (!(x > 0) || !Number.isFinite(x)) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(x)));
    const m = x / p;
    const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    for (let k = 0; k < steps.length; k++) if (m <= steps[k] + 1e-9) return Number((steps[k] * p).toPrecision(6));
    return 10 * p;
  }

  /** A CSS colour with transparency: '#rrggbb', '#rgb' or 'rgb(...)' -> 'rgba(...)'. */
  function alpha(color, a) {
    if (!color) return color;
    let c = String(color).trim();
    if (c[0] === '#') {
      if (c.length === 4) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
      const n = parseInt(c.slice(1, 7), 16);
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    }
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (m) {
      const p = m[1].split(',').map(function (s) { return s.trim(); });
      return 'rgba(' + p[0] + ',' + p[1] + ',' + p[2] + ',' + a + ')';
    }
    return c;
  }

  function cssVar(name, fallback) {
    try {
      const v = global.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return v || fallback;
    } catch (_) { return fallback; }
  }

  function palette() {
    const V = VIS();
    let p = null;
    if (V && V.palette) { try { p = V.palette(root); } catch (_) { p = null; } }
    return p || {
      ink: cssVar('--c-ink', '#1f3a5f'), char: cssVar('--c-char', '#1e3a8a'), wire: cssVar('--c-wire', '#0d9488'),
      src: cssVar('--c-src', '#ea580c'), rd: cssVar('--c-rd', '#7e22ce'), line: cssVar('--c-line', '#dc2626'),
      q: cssVar('--c-q', '#16a34a'), b: cssVar('--c-b', '#6b7280'), muted: cssVar('--muted', '#475569')
    };
  }

  function pt(p) {
    if (!p) return { x: NaN, y: NaN, V: NaN, I: NaN };
    if (Array.isArray(p)) return { x: p[0], y: p[1], V: p[0], I: p[1] };
    return {
      x: p.x, y: p.y,
      V: p.V_V !== undefined ? p.V_V : (p.V !== undefined ? p.V : p.x),
      I: p.I_mA !== undefined ? p.I_mA : (p.I !== undefined ? p.I : p.y)
    };
  }

  function isPhone() { return (global.innerWidth || 1200) < 640; }

  function labVisible() {
    const panel = document.getElementById('tab-lab');
    return !!panel && panel.classList.contains('active') && !document.hidden;
  }

  // ---------------------------------------------------------------------------------------------
  // Guarded drawing
  // ---------------------------------------------------------------------------------------------
  function placeholder(canvas, failed) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = global.devicePixelRatio || 1;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = cssVar('--muted', '#64748b');
    ctx.font = '600 14px Heebo, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    try { ctx.direction = 'rtl'; } catch (_) { /* old browsers */ }
    ctx.fillText(failed ? 'הציור לא הצליח. רעננו את הדף.' : 'הציור נטען...', w / 2, h / 2);
  }

  function draw(fn, canvas, a, b) {
    if (!canvas || !canvas.clientWidth) return null;
    const V = VIS();
    if (!V || typeof V[fn] !== 'function') { placeholder(canvas, false); return null; }
    try { return V[fn](canvas, a, b) || null; } catch (err) {
      if (global.console) global.console.error('[lab] ' + fn, err);
      placeholder(canvas, true);
      return null;
    }
  }

  // ---------------------------------------------------------------------------------------------
  // A labelled number field with an optional slider (linear or logarithmic) and unit select
  // ---------------------------------------------------------------------------------------------
  const R_UNITS = { 'Ω': 1, 'kΩ': 1000 };

  /**
   * o = { mode, labelHtml, fmt(v) -> read-out text, get(), set(v), min, max, positive, units,
   *       slider: { min, max, step, log }, errHe, decimals }
   */
  function numField(o) {
    const el = document.createElement('div');
    el.className = 'field-row lab-field';
    const unitSel = o.units
      ? '<select class="select-box lab-unit" dir="ltr">' + Object.keys(o.units).map(function (u) {
        return '<option value="' + esc(u) + '">' + esc(u) + '</option>'; }).join('') + '</select>'
      : (o.unitText ? '<span class="lab-unit-text" dir="ltr">' + esc(o.unitText) + '</span>' : '');
    el.innerHTML =
      '<div class="field-label"><span>' + o.labelHtml + '</span>' +
        '<span class="ltr-inline lab-field-read" dir="ltr"></span></div>' +
      '<div class="input-combo"><input class="input-box ltr-input" type="number" step="any" inputmode="decimal">' + unitSel + '</div>' +
      (o.slider ? '<input class="lab-range" type="range" min="0" max="1000" step="1" aria-label="' + esc(o.ariaHe || '') + '">' : '') +
      '<div class="lab-field-err" hidden></div>';
    const input = el.querySelector('input.input-box');
    const sel = el.querySelector('select');
    const range = el.querySelector('input[type="range"]');
    const read = el.querySelector('.lab-field-read');
    const err = el.querySelector('.lab-field-err');
    const sl = o.slider;

    function factor() { return sel ? (o.units[sel.value] || 1) : 1; }
    function toT(v) {
      if (sl.log) return clamp((Math.log10(Math.max(v, 1e-12)) - Math.log10(sl.min)) / (Math.log10(sl.max) - Math.log10(sl.min)), 0, 1) * 1000;
      return clamp((v - sl.min) / (sl.max - sl.min), 0, 1) * 1000;
    }
    function fromT(t) {
      const f = t / 1000;
      if (sl.log) return roundSig(Math.pow(10, Math.log10(sl.min) + f * (Math.log10(sl.max) - Math.log10(sl.min))), 2);
      const v = sl.min + f * (sl.max - sl.min);
      const step = sl.step || 0.1;
      return Number((Math.round(v / step) * step).toFixed(6));
    }
    function showErr(msg) {
      if (msg) { err.hidden = false; err.innerHTML = msg; input.classList.add('lab-invalid'); }
      else { err.hidden = true; err.textContent = ''; input.classList.remove('lab-invalid'); }
    }
    function fromInput(settle) {
      const raw = EN.parseNumber(input.value);
      if (!Number.isFinite(raw)) { showErr('הקלידו מספר.'); return; }
      const v = raw * factor();
      if (o.positive && !(v > 0)) { showErr(o.errHe || 'הערך חייב להיות גדול מאפס.'); return; }
      if (o.min !== undefined && v < o.min - 1e-12) { showErr('הערך הקטן ביותר: ' + L(o.fmt(o.min))); return; }
      if (o.max !== undefined && v > o.max + 1e-12) { showErr('הערך הגדול ביותר: ' + L(o.fmt(o.max))); return; }
      showErr('');
      o.set(v);
      update();
      if (settle) onSettle();
    }
    input.addEventListener('input', function () { fromInput(false); });
    input.addEventListener('change', function () { fromInput(true); });
    input.addEventListener('blur', function () { showErr(''); sync(true); });
    if (sel) sel.addEventListener('change', function () { fromInput(true); });
    if (range) {
      range.addEventListener('input', function () { showErr(''); o.set(fromT(Number(range.value))); update(); });
      range.addEventListener('change', function () { onSettle(); update(); });
    }

    function sync(force) {
      const v = o.get();
      read.textContent = o.fmt(v);
      if (range && document.activeElement !== range) range.value = String(Math.round(toT(v)));
      if (!force && document.activeElement === input) return;
      if (sel) {
        const unit = o.pickUnit ? o.pickUnit(v) : Object.keys(o.units)[0];
        sel.value = unit;
      }
      input.value = EN.fmtNum(v / factor(), o.decimals === undefined ? 3 : o.decimals);
    }
    const f = { el: el, mode: o.mode, sync: sync, input: input };
    fields.push(f);
    return f;
  }

  function pickOhmUnit(v) { return v >= 1000 ? 'kΩ' : 'Ω'; }

  // ---------------------------------------------------------------------------------------------
  // Presets from the lessons
  // ---------------------------------------------------------------------------------------------
  const SERIES_BASE = { VD_V: 0.7, VD0_V: 0.7, rd_ohm: 20, diodeReversed: false, sourceReversed: false, nDiodes: 1 };
  const SERIES_PRESETS = [
    { id: 'three', html: 'שלושת המודלים ' + L('10V, 1kΩ'),
      cfg: { E_V: 10, R_ohm: 1000, model: 'source', VD_V: 0.7, VD0_V: 0.7, rd_ohm: 20 }, g: { others: true, zoom: false } },
    { id: 'qpoint', html: 'נקודת העבודה ' + L('1.5V, 50Ω'),
      cfg: { E_V: 1.5, R_ohm: 50, model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 }, g: { zoom: false } },
    { id: 'below', html: 'מקור קטן ממתח הסף ' + L('0.5V'),
      cfg: { E_V: 0.5, R_ohm: 1000, model: 'source', VD_V: 0.7 }, g: { zoom: false } },
    { id: 'reverse', html: 'דיודה הפוכה ' + L('12V, 1.2kΩ'),
      cfg: { E_V: 12, R_ohm: 1200, model: 'source', VD_V: 0.6, diodeReversed: true }, g: { zoom: false } },
    { id: 'two', html: 'שתי דיודות בטור ' + L('6V, 2.3kΩ'),
      cfg: { E_V: 6, R_ohm: 2300, model: 'source', VD_V: 0.7, nDiodes: 2 }, g: { zoom: false } },
    { id: 'book', html: 'ספר הלימוד 5.2 ' + L('10V, 2kΩ'),
      cfg: { E_V: 10, R_ohm: 2000, model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 }, g: { zoom: true } }
  ];

  const LED_KINDS = [
    { key: 'output', html: 'במוצא של משווה או מגבר שרת', svg: 'output' },
    { key: 'pair', html: 'שתי נוריות במוצא', svg: 'pair' },
    { key: 'switch', html: 'בענף של מתג', svg: 'switch' },
    { key: 'loop', html: 'מקור ונוריות בטור', svg: 'loop' }
  ];

  const LED_PRESETS = [
    { id: 'b24q3', html: 'בגרות 2024 שאלה 3 סעיף א\'', note: 'מתג טרנזיסטורי ברוויה: מתג סגור עם 0.2V',
      set: { kind: 'switch', VCC_V: 5, VLED_V: 1.5, R_ohm: 200, VS_V: 0.2, switchOpen: false } },
    { id: 'b24q4b', html: 'בגרות 2024 שאלה 4 סעיף ב\'', note: 'מתח המוצא של מגבר השרת 5V',
      set: { kind: 'pair', Vout_V: 5, VLED_V: 2, R5_ohm: 200, R6_ohm: 100 } },
    { id: 'b24q4c', html: 'בגרות 2024 שאלה 4 סעיף ג\'', note: 'מקצרים נגד, ומתח המוצא מינוס 4V',
      set: { kind: 'pair', Vout_V: -4, VLED_V: 2, R5_ohm: 200, R6_ohm: 100 } },
    { id: 'b23q4c', html: 'בגרות 2023 שאלה 4 סעיף ג\'', note: 'המגבר עובד כמשווה: מתח המוצא שווה למתח הספק, 6V',
      set: { kind: 'output', Vout_V: 6, VLED_V: 1.5, R_ohm: 500, ledReversed: false } }
  ];

  function zPresets() {
    const rc = EN.zenerLoadForIz({ E_V: 10, R_ohm: 5, VZ_V: 5, IZ_mA: 750 }).RL_ohm;
    return [
      { id: 'z13b', html: 'בגרות 2013 שאלה 3 סעיף ב\' ' + L('RL = 8Ω'), set: { E_V: 10, R_ohm: 5, VZ_V: 5, RL_ohm: 8, RLon: true, IZmax_mA: 1500 } },
      { id: 'z13c', html: 'סעיף ג\' ' + L('IZ = 0.75A'), set: { E_V: 10, R_ohm: 5, VZ_V: 5, RL_ohm: rc, RLon: true, IZmax_mA: 1500 } },
      { id: 'z13d', html: 'סעיף ד\' העומס מנותק', set: { E_V: 10, R_ohm: 5, VZ_V: 5, RL_ohm: 8, RLon: false, IZmax_mA: 1500 } }
    ];
  }

  // ---------------------------------------------------------------------------------------------
  // The "explore" prompts of the series mode
  // ---------------------------------------------------------------------------------------------
  function pctGap(cfg) {
    const t = EN.solveThreeModels(cfg);
    if (!(t[0].ID_mA > 0)) return NaN;
    return (t[0].ID_mA - t[2].ID_mA) / t[0].ID_mA * 100;
  }

  const EXPLORE = [
    {
      id: 'dblE',
      qHe: 'מכפילים את המקור: האם גם הזרם מוכפל?',
      taskHe: 'הכפילו את ' + T('E') + ' מ-' + L('1.5V') + ' ל-' + L('3V') + ': גררו את הנקודה ' + T('B') + ' ימינה, או הזיזו את המחוון.',
      setup: function () { applySeries(SERIES_PRESETS[1]); },
      ready: function (b, s) { return Math.abs(s.E_V - b.E_V) >= 0.2; },
      concl: function (b, s) {
        const b0 = EN.solveSeries(b), s1 = EN.solveSeries(s);
        if (!s1.conducting) return 'הדיודה הפסיקה להוליך: המקור קטן ממתח הסף, והזרם אפס.';
        const rE = s.E_V / b.E_V, rI = s1.ID_mA / b0.ID_mA;
        let txt = 'המקור השתנה פי ' + L(EN.smart(rE)) + ', והזרם השתנה פי ' + L(EN.smart(rI)) +
          ' (' + L(EN.fmtI(b0.ID_mA) + ' → ' + EN.fmtI(s1.ID_mA)) + '). ';
        if (s1.Vth_V === 0 || Math.abs(rI - rE) < 0.01 * rE) txt += 'באותו יחס: בלי מתח סף כל המתח נופל על הנגד.';
        else txt += 'לא באותו יחס: מתח הסף ' + L(EN.cV(s1.Vth_V * s1.nDiodes)) + ' נשאר במקומו, ורק המתח שמעליו דוחף זרם דרך הנגדים.';
        return txt;
      }
    },
    {
      id: 'dblR',
      qHe: 'מכפילים את הנגד: איזו נקודה של הקו זזה?',
      taskHe: 'הכפילו את ' + T('R') + ' מ-' + L('50Ω') + ' ל-' + L('100Ω') + ': גררו את הנקודה ' + T('A') + ' למטה, או הקלידו.',
      setup: function () { applySeries(SERIES_PRESETS[1]); },
      ready: function (b, s) { return Math.abs(s.R_ohm / b.R_ohm - 1) > 0.05; },
      concl: function (b, s) {
        const b0 = EN.solveSeries(b), s1 = EN.solveSeries(s);
        const sameE = Math.abs(s.E_V - b.E_V) < 1e-9;
        let txt = sameE ? 'הנקודה ' + T('B') + ' נשארה ב-' + L(EN.fmtV(s.E_V)) + ': היא תלויה רק במקור. ' : '';
        txt += 'הנקודה ' + T('A') + ' זזה מ-' + L(EN.fmtI(b0.A_mA)) + ' ל-' + L(EN.fmtI(s1.A_mA)) +
          ', הקו נעשה ' + (s.R_ohm > b.R_ohm ? 'שטוח' : 'תלול') + ' יותר, ונקודת העבודה ' +
          (s1.ID_mA < b0.ID_mA ? 'ירדה' : 'עלתה') + ' לאורך האופיין: ' + L('ID = ' + EN.fmtI(s1.ID_mA)) + '.';
        return txt;
      }
    },
    {
      id: 'bigE',
      qHe: 'מקור גדול מאוד: האם שלושת המודלים עדיין שונים?',
      taskHe: 'שלושת האופיינים מוצגים יחד. הגדילו את ' + T('E') + ' עד ' + L('12V') + ', וצפו בשלוש נקודות העבודה ובטבלה.',
      setup: function () {
        applySeries({ cfg: { E_V: 1.5, R_ohm: 1000, model: 'source', VD_V: 0.7, VD0_V: 0.7, rd_ohm: 20 }, g: { others: true, zoom: false } });
      },
      ready: function (b, s) { return s.E_V >= 6; },
      concl: function (b, s) {
        return 'ב-' + L('E = ' + EN.fmtV(s.E_V)) + ' הזרם במודל 3 קטן מהזרם במודל 1 ב-' + L(EN.fmtNum(pctGap(s), 1) + '%') +
          ' בלבד; ב-' + L(EN.fmtV(b.E_V)) + ' ההפרש היה ' + L(EN.fmtNum(pctGap(b), 1) + '%') +
          '. כשהמקור גדול בהרבה ממתח הדיודה, שלושת המודלים נותנים כמעט אותו זרם.';
      }
    },
    {
      id: 'rev',
      qHe: 'הופכים את הדיודה: מה יראה מד מתח על הדיודה?',
      taskHe: 'לחצו על הדיודה בציור, או על "הפכו את הדיודה", וקראו את המדים.',
      setup: function () {
        applySeries({ cfg: { E_V: 9, R_ohm: 1000, model: 'source', VD_V: 0.7 }, g: { zoom: false } });
      },
      ready: function (b, s) { return EN.solveSeries(s).state === 'reverse'; },
      concl: function (b, s) {
        const s1 = EN.solveSeries(s);
        return 'מד מתח על הנגד מראה ' + L('0 V') + ': אין זרם, ולכן אין מפל מתח. מד מתח על הדיודה מראה ' +
          L(EN.fmtV(s1.VD_V)) + ' - כל מתח המקור, בכיוון האחורי. דיודה שאינה מוליכה היא נתק, לא "אפס וולט".';
      }
    }
  ];

  // ---------------------------------------------------------------------------------------------
  // HTML
  // ---------------------------------------------------------------------------------------------
  function modelCardsHtml() {
    return EN.MODEL_KEYS.map(function (k) {
      const m = EN.MODELS[k];
      return '<button type="button" class="lab-model-card" data-model="' + k + '" style="--mc:' + MODEL_VAR[k] + ';" aria-pressed="false">' +
        '<span class="lab-mc-num" dir="ltr">' + m.num + '</span>' +
        '<span class="lab-mc-text"><strong>' + esc(m.nameHe) + '</strong>' +
          '<span class="lab-mc-inside">בפנים: ' + esc(m.insideHe) + '</span>' +
          '</span><bdi dir="ltr" class="lab-mc-formula">' + esc(m.formulaI) + '</bdi>' +
        '<canvas class="lab-mc-canvas" aria-hidden="true"></canvas>' +
      '</button>';
    }).join('');
  }

  function presetRow(list, attr) {
    return list.map(function (p) {
      return '<button type="button" class="chip-btn lab-preset" ' + attr + '="' + p.id + '"' + (p.note ? ' title="' + esc(p.note) + '"' : '') + '>' + p.html + '</button>';
    }).join('');
  }

  function check(key, labelHtml) {
    return '<label class="check-label"><input type="checkbox" data-g="' + key + '"> ' + labelHtml + '</label>';
  }

  function seriesHtml() {
    return '' +
      '<div class="lab-presets"><span class="lab-presets-lbl">מעגלים מהשיעור:</span>' + presetRow(SERIES_PRESETS, 'data-sp') + '</div>' +
      '<div class="lab-grid">' +
        // ---- controls ----
        '<aside class="controls-stack lab-ctl">' +
          '<div class="control-group">' +
            '<div class="module-head"><h3>1. מה יש בתוך הדיודה</h3><span class="mod-badge"><span class="led-dot warn"></span>MODEL</span></div>' +
            '<div class="lab-model-cards">' + modelCardsHtml() + '</div>' +
          '</div>' +
          '<div class="control-group">' +
            '<h3>2. המקור והנגד</h3>' +
            '<div data-slot="s-E"></div><div data-slot="s-R"></div>' +
            '<div class="lab-flip-row">' +
              '<button type="button" class="btn btn-sm" data-act="flipD">⇄ הפכו את הדיודה</button>' +
              '<button type="button" class="btn btn-sm" data-act="flipE">⇅ הפכו את המקור</button>' +
            '</div>' +
          '</div>' +
          '<div class="control-group">' +
            '<h3>3. הדיודה</h3>' +
            '<div class="field-row"><div class="field-label"><span>כמה דיודות בטור</span></div>' +
              '<div class="segmented lab-seg-full" data-seg="n">' +
                '<button type="button" class="seg-btn" data-n="1">דיודה אחת</button>' +
                '<button type="button" class="seg-btn" data-n="2">שתי דיודות בטור</button>' +
              '</div></div>' +
            '<div data-slot="s-VD"></div><div data-slot="s-VD0"></div><div data-slot="s-rd"></div>' +
            '<p class="lab-hint" data-ref="paramHint"></p>' +
          '</div>' +
        '</aside>' +
        // ---- stage ----
        '<div class="lab-stage lab-main">' +
          '<div class="lab-live">' +
            '<div class="card lab-panel">' +
              '<div class="card-title"><span>המעגל</span>' +
                '<div class="segmented lab-seg-sm" data-seg="view">' +
                  '<button type="button" class="seg-btn" data-view="symbol">סמל הדיודה</button>' +
                  '<button type="button" class="seg-btn" data-view="model">מבט לתוך הדיודה</button>' +
                '</div></div>' +
              '<div class="canvas-wrap"><canvas class="lab-cv-circuit" data-ref="cvSeries"></canvas></div>' +
              '<p class="lab-tip">לחצו על הדיודה או על המקור בציור כדי להפוך אותם.</p>' +
              '<div class="lab-state" data-ref="sState"></div>' +
            '</div>' +
            '<div class="card lab-panel">' +
              '<div class="card-title"><span>האופיין וקו העבודה</span><span class="badge badge-accent lab-drag-badge">גררו את ' + T('A') + ' ואת ' + T('B') + '</span></div>' +
              '<div class="canvas-wrap lab-graph-wrap"><canvas class="lab-cv-graph" data-ref="cvGraph"></canvas>' +
                '<div class="lab-graph-note" data-ref="graphNote" hidden></div></div>' +
              '<div class="lab-toggles">' +
                check('others', 'שני המודלים האחרים') +
                check('real', 'דיודה אמיתית') +
                check('ghost', 'קו העבודה הקודם') +
                '<span data-ref="slopeWrap">' + check('slope', 'משולש השיפוע ' + T('rd')) + '</span>' +
                check('zoom', 'זום על האופיין') +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="card lab-kvl-card">' +
            '<div class="kvl-meter lab-kvl">' +
              '<div class="lab-kvl-head"><span>חוק המתחים: לאן הולך מתח המקור? ' + L('E = VR + VD') + '</span>' +
                '<bdi dir="ltr" class="ltr-inline lab-kvl-eq" data-ref="kvlEq"></bdi></div>' +
              '<div class="kvl-bar-track lab-kvl-track" data-ref="kvlTrack"></div>' +
              '<div class="kvl-legend lab-kvl-legend" data-ref="kvlLegend"></div>' +
            '</div>' +
            '<div class="live-readout-strip lab-readouts" data-ref="sRead"></div>' +
          '</div>' +
        '</div>' +
        // ---- more ----
        '<div class="lab-more">' +
          '<div class="card">' +
            '<div class="card-title"><span>חקרו</span><span class="lab-sub">שאלה, ניסוי, מסקנה</span></div>' +
            '<div class="lab-explore" data-ref="explore"></div>' +
          '</div>' +
          '<div class="lab-more-grid">' +
            '<div class="card">' +
              '<div class="card-title"><span>אותו מעגל בשלושת המודלים</span><span class="lab-sub" data-ref="cmpSub"></span></div>' +
              '<div class="u5-table-scroll"><table class="formula-table lab-cmp" data-ref="cmp"></table></div>' +
              '<p class="lab-hint">לחצו על שורה כדי לעבור למודל שלה.</p>' +
            '</div>' +
            '<details class="card lab-sol" data-ref="sSolBox">' +
              '<summary class="card-title"><span>פתרון מלא של המצב הנוכחי</span><span class="lab-sub">נוסחה, הצבה, תוצאה</span></summary>' +
              '<div data-ref="sSol"></div>' +
            '</details>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function ledKindSvg(kind) {
    const ink = 'currentColor';
    const led = '<path d="M0 -5 L8 0 L0 5 Z M8 -5 V5" fill="none" stroke="' + ink + '" stroke-width="1.6" stroke-linejoin="round"/>';
    if (kind === 'output') {
      return '<svg viewBox="0 0 64 28" class="topo-svg" aria-hidden="true"><circle cx="5" cy="9" r="2.4" fill="none" stroke="' + ink + '" stroke-width="1.5"/>' +
        '<path d="M8 9 H14 l2 -4 l4 8 l4 -8 l4 8 l2 -4 H44 V12" fill="none" stroke="' + ink + '" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<g transform="translate(44 15) rotate(90)">' + led + '</g><path d="M44 23 V25 M39 25 H49" stroke="' + ink + '" stroke-width="1.6"/></svg>';
    }
    if (kind === 'pair') {
      return '<svg viewBox="0 0 64 28" class="topo-svg" aria-hidden="true"><circle cx="5" cy="14" r="2.4" fill="none" stroke="' + ink + '" stroke-width="1.5"/>' +
        '<path d="M8 14 H12 V6 H22 M12 14 V22 H22 M34 6 H52 V22 H34 M52 14 H58" fill="none" stroke="' + ink + '" stroke-width="1.6"/>' +
        '<g transform="translate(34 6) rotate(180)">' + led + '</g><g transform="translate(24 22)">' + led + '</g>' +
        '<path d="M14 6 l2 -3 l2 6 l2 -3" fill="none" stroke="' + ink + '" stroke-width="1.2"/></svg>';
    }
    if (kind === 'switch') {
      return '<svg viewBox="0 0 64 28" class="topo-svg" aria-hidden="true"><path d="M2 14 H8 M8 9 V19" stroke="' + ink + '" stroke-width="1.6"/>' +
        '<g transform="translate(12 14)">' + led + '</g><path d="M20 14 H24 l2 -4 l4 8 l4 -8 l2 4 H42" fill="none" stroke="' + ink + '" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<circle cx="44" cy="14" r="1.8" fill="' + ink + '"/><path d="M44 14 L54 8" stroke="' + ink + '" stroke-width="1.6"/><circle cx="56" cy="14" r="1.8" fill="' + ink + '"/>' +
        '<path d="M56 14 H62" stroke="' + ink + '" stroke-width="1.6"/></svg>';
    }
    return '<svg viewBox="0 0 64 28" class="topo-svg" aria-hidden="true"><path d="M6 6 H30 l2 -3 l4 6 l4 -6 l2 3 H58 V10 M58 20 V24 H6 V17 M6 11 V6" fill="none" stroke="' + ink + '" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<path d="M1 11 H11 M3 17 H9" stroke="' + ink + '" stroke-width="1.6"/><g transform="translate(58 11) rotate(90)">' + led + '</g></svg>';
  }

  function ledHtml() {
    const colours = LED_COLOURS.map(function (c) {
      return '<button type="button" class="lab-colour" data-colour="' + c.key + '" style="--lc:' + c.css + ';">' +
        '<i></i><span>' + esc(c.nameHe) + '</span><bdi dir="ltr">' + esc(EN.fmtV(c.VLED_V)) + '</bdi></button>';
    }).join('');
    return '' +
      '<div class="lab-presets"><span class="lab-presets-lbl">סעיפי בגרות מהשיעור:</span>' + presetRow(LED_PRESETS, 'data-lp') + '</div>' +
      '<div class="lab-grid">' +
        '<aside class="controls-stack lab-ctl">' +
          '<div class="control-group">' +
            '<div class="module-head"><h3>1. איפה הנורית</h3><span class="mod-badge"><span class="led-dot warn"></span>LED</span></div>' +
            '<div class="lab-kind-grid">' + LED_KINDS.map(function (k) {
              return '<button type="button" class="topo-btn lab-kind" data-kind="' + k.key + '">' + ledKindSvg(k.svg) + '<span>' + k.html + '</span></button>';
            }).join('') + '</div>' +
          '</div>' +
          '<div class="control-group">' +
            '<h3>2. הנורית</h3>' +
            '<div class="lab-colours">' + colours + '</div>' +
            '<div data-slot="l-VLED"></div><div data-slot="l-Imax"></div>' +
          '</div>' +
          '<div class="control-group">' +
            '<h3>3. המתח שמזין את הענף, והנגד</h3>' +
            '<div data-slot="l-Vout"></div><div data-slot="l-VCC"></div><div data-slot="l-E"></div>' +
            '<div data-slot="l-R"></div><div data-slot="l-R5"></div><div data-slot="l-R6"></div><div data-slot="l-VS"></div>' +
            '<div class="lab-flip-row" data-ref="lExtra">' +
              '<button type="button" class="btn btn-sm" data-act="flipLed">⇄ הפכו את הנורית</button>' +
              '<button type="button" class="btn btn-sm" data-act="toggleSw">פתחו את המתג</button>' +
              '<div class="segmented lab-seg-full" data-seg="nLeds">' +
                '<button type="button" class="seg-btn" data-nl="1">נורית אחת</button>' +
                '<button type="button" class="seg-btn" data-nl="2">שתי נוריות בטור</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="control-group">' +
            '<h3>4. איזה נגד צריך?</h3>' +
            '<div class="field-row"><div class="field-label"><span>הזרם הרצוי בנורית</span></div>' +
              '<div class="input-combo"><input class="input-box ltr-input" data-ref="wantI" type="number" step="any" min="0" inputmode="decimal"><span class="lab-unit-text" dir="ltr">mA</span></div></div>' +
            '<div data-ref="wantOut"></div>' +
          '</div>' +
        '</aside>' +
        '<div class="lab-stage lab-main">' +
          '<div class="card lab-panel">' +
            '<div class="card-title"><span data-ref="lTitle">הענף של הנורית</span><span class="badge" data-ref="lBadge"></span></div>' +
            '<div class="canvas-wrap"><canvas class="lab-cv-led" data-ref="cvLed"></canvas></div>' +
            '<div class="lab-state" data-ref="lState"></div>' +
            '<div class="lab-warn" data-ref="lWarn" hidden></div>' +
            '<div class="live-readout-strip lab-readouts" data-ref="lRead"></div>' +
          '</div>' +
        '</div>' +
        '<div class="lab-more">' +
          '<details class="card lab-sol" data-ref="lSolBox" open>' +
            '<summary class="card-title"><span>פתרון מלא של המצב הנוכחי</span><span class="lab-sub">נוסחה, הצבה, תוצאה</span></summary>' +
            '<div data-ref="lSol"></div>' +
          '</details>' +
        '</div>' +
      '</div>';
  }

  function zenerHtml() {
    return '' +
      '<div class="lab-presets"><span class="lab-presets-lbl">מהשיעור:</span>' + presetRow(zPresets(), 'data-zp') + '</div>' +
      '<div class="lab-grid">' +
        '<aside class="controls-stack lab-ctl">' +
          '<div class="control-group">' +
            '<div class="module-head"><h3>1. המקור והנגד הטורי</h3><span class="mod-badge"><span class="led-dot warn"></span>רשות</span></div>' +
            '<div data-slot="z-E"></div><div data-slot="z-R"></div>' +
          '</div>' +
          '<div class="control-group">' +
            '<h3>2. הזנר והעומס</h3>' +
            '<div data-slot="z-VZ"></div><div data-slot="z-IZmax"></div><div data-slot="z-RL"></div>' +
            '<label class="check-label lab-switch"><input type="checkbox" data-ref="zOff"> נתקו את העומס</label>' +
          '</div>' +
        '</aside>' +
        '<div class="lab-stage lab-main">' +
          '<div class="lab-live">' +
            '<div class="card lab-panel">' +
              '<div class="card-title"><span>מייצב זנר</span><span class="badge" data-ref="zBadge"></span></div>' +
              '<div class="canvas-wrap"><canvas class="lab-cv-zener" data-ref="cvZener"></canvas></div>' +
              '<div class="lab-state" data-ref="zState"></div>' +
              '<div class="lab-warn" data-ref="zWarn" hidden></div>' +
            '</div>' +
            '<div class="card lab-panel">' +
              '<div class="card-title"><span>האופיין של דיודת הזנר</span></div>' +
              '<div class="canvas-wrap"><canvas class="lab-cv-zchar" data-ref="cvZchar"></canvas></div>' +
              '<p class="lab-hint">הזנר עובד בממתח אחורי: כשהמתח האחורי מגיע ל-' + T('VZ') + ' הוא מוליך ושומר על מתח קבוע, כמעט בלי תלות בזרם.</p>' +
            '</div>' +
          '</div>' +
          '<div class="card lab-kvl-card">' +
            '<div class="kvl-meter lab-kvl">' +
              '<div class="lab-kvl-head"><span>חוק הזרמים בצומת המוצא: ' + L('I = IL + IZ') + '</span>' +
                '<bdi dir="ltr" class="ltr-inline lab-kvl-eq" data-ref="zEq"></bdi></div>' +
              '<div class="kvl-bar-track lab-kvl-track" data-ref="zTrack"></div>' +
              '<div class="kvl-legend lab-kvl-legend" data-ref="zLegend"></div>' +
              '<div class="lab-gauge"><span class="lab-gauge-lbl">' + L('IZ') + ' מול ' + L('IZmax') + '</span>' +
                '<div class="lab-gauge-track"><div class="lab-gauge-fill" data-ref="zGauge"></div></div>' +
                '<bdi dir="ltr" class="ltr-inline" data-ref="zGaugeTxt"></bdi></div>' +
            '</div>' +
            '<div class="live-readout-strip lab-readouts" data-ref="zRead"></div>' +
          '</div>' +
        '</div>' +
        '<div class="lab-more">' +
          '<details class="card lab-sol" data-ref="zSolBox" open>' +
            '<summary class="card-title"><span>פתרון מלא של המצב הנוכחי</span><span class="lab-sub">נוסחה, הצבה, תוצאה</span></summary>' +
            '<div data-ref="zSol"></div>' +
          '</details>' +
        '</div>' +
      '</div>';
  }

  // ---------------------------------------------------------------------------------------------
  // Mount
  // ---------------------------------------------------------------------------------------------
  function mount(r) {
    root = r;
    root.classList.add('lab-root');
    root.innerHTML =
      '<div class="card lab-top has-art">' +
        '<div class="lab-top-text"><h2>מעבדת הדיודה</h2>' +
          '<p>משנים את המעגל ורואים מיד מה קורה בתוך הדיודה, לאן הולך מתח המקור, ואיפה קו העבודה פוגש את האופיין.</p>' +
          '<p class="lab-top-cap">כמו על מסך של סקופ: האופיין שטוח עד מתח הסף, ואז עולה.</p></div>' +
        '<div class="lab-top-art"><img src="img/st-curve.webp" alt="" loading="lazy" decoding="async" width="520" height="520"></div>' +
        '<div class="segmented lab-modes" role="tablist">' +
          '<button type="button" class="seg-btn" data-mode="series" role="tab">דיודה במעגל טורי</button>' +
          '<button type="button" class="seg-btn" data-mode="led" role="tab">נורית ' + T('LED') + ' בענף</button>' +
          '<button type="button" class="seg-btn" data-mode="zener" role="tab">מייצב זנר <span class="lab-opt">(רשות)</span></button>' +
        '</div>' +
      '</div>' +
      '<section class="lab-mode" data-pane="series">' + seriesHtml() + '</section>' +
      '<section class="lab-mode" data-pane="led" hidden>' + ledHtml() + '</section>' +
      '<section class="lab-mode" data-pane="zener" hidden>' + zenerHtml() + '</section>';

    qa('[data-ref]').forEach(function (el) { ui[el.dataset.ref] = el; });
    const art = q('.lab-top-art img');            // the header's drawing removes itself (and its frame) on error
    if (art) {
      const dropArt = function () { const top = q('.lab-top'); if (art.parentElement) art.parentElement.remove(); if (top) top.classList.remove('has-art'); };
      art.addEventListener('error', dropArt);
      if (art.complete && art.naturalWidth === 0) dropArt();
    }
    buildSeriesFields();
    buildLedFields();
    buildZenerFields();
    wire();
    st.settled = { E_V: st.s.E_V, R_ohm: st.s.R_ohm };
    ensureAxes(true);
    renderExplore();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) ensureLoop(); });
  }

  function slot(name, f) { const s = q('[data-slot="' + name + '"]'); if (s) s.appendChild(f.el); return f; }

  function buildSeriesFields() {
    ui.fE = slot('s-E', numField({
      mode: 'series', labelHtml: 'מתח המקור ' + T('E'), fmt: EN.fmtV, unitText: 'V', min: 0, max: E_MAX,
      get: function () { return st.s.E_V; }, set: function (v) { st.s.E_V = v; },
      slider: { min: 0, max: 12, step: 0.1 }, ariaHe: 'מתח המקור'
    }));
    ui.fR = slot('s-R', numField({
      mode: 'series', labelHtml: 'הנגד ' + T('R'), fmt: EN.fmtR, units: R_UNITS, pickUnit: pickOhmUnit, positive: true,
      min: 1, max: 1e6, errHe: 'נגד של ' + L('0 Ω') + ' אינו מותר: בלי נגד הזרם אינו מוגבל.',
      get: function () { return st.s.R_ohm; }, set: function (v) { st.s.R_ohm = v; },
      slider: { min: 10, max: 10000, log: true }, ariaHe: 'הנגד'
    }));
    ui.fVD = slot('s-VD', numField({
      mode: 'series', labelHtml: 'מתח ההולכה ' + T('VD') + ' <span class="c-src">(המקור הפנימי)</span>', fmt: EN.fmtV, unitText: 'V', min: 0, max: 5,
      get: function () { return st.s.VD_V; }, set: function (v) { st.s.VD_V = v; },
      slider: { min: 0.2, max: 3.5, step: 0.05 }, ariaHe: 'מתח ההולכה'
    }));
    ui.fVD0 = slot('s-VD0', numField({
      mode: 'series', labelHtml: 'מתח הסף ' + T('VD0') + ' <span class="c-src">(המקור הפנימי)</span>', fmt: EN.fmtV, unitText: 'V', min: 0, max: 5,
      get: function () { return st.s.VD0_V; }, set: function (v) { st.s.VD0_V = v; },
      slider: { min: 0.2, max: 3.5, step: 0.05 }, ariaHe: 'מתח הסף'
    }));
    ui.frd = slot('s-rd', numField({
      mode: 'series', labelHtml: 'ההתנגדות הדינמית ' + T('rd') + ' <span class="c-rd">(הנגד הפנימי)</span>', fmt: EN.fmtR, unitText: 'Ω', min: 0, max: 1000,
      get: function () { return st.s.rd_ohm; }, set: function (v) { st.s.rd_ohm = v; },
      slider: { min: 0, max: 100, step: 1 }, ariaHe: 'ההתנגדות הדינמית'
    }));
  }

  function buildLedFields() {
    const l = st.led;
    ui.lVLED = slot('l-VLED', numField({
      mode: 'led', labelHtml: 'מתח ההולכה ' + T('VLED'), fmt: EN.fmtV, unitText: 'V', min: 0, max: 6,
      get: function () { return l.VLED_V; }, set: function (v) { l.VLED_V = v; }, decimals: 2
    }));
    ui.lImax = slot('l-Imax', numField({
      mode: 'led', labelHtml: 'הזרם המרבי המותר בנורית', fmt: EN.fmtI, unitText: 'mA', positive: true, min: 0.1, max: 1000,
      get: function () { return l.Imax_mA; }, set: function (v) { l.Imax_mA = v; }
    }));
    ui.lVout = slot('l-Vout', numField({
      mode: 'led', labelHtml: 'מתח המוצא ' + T('Vo'), fmt: EN.fmtV, unitText: 'V', min: -E_MAX, max: E_MAX,
      get: function () { return l.Vout_V; }, set: function (v) { l.Vout_V = v; },
      slider: { min: -12, max: 12, step: 0.1 }, ariaHe: 'מתח המוצא'
    }));
    ui.lVCC = slot('l-VCC', numField({
      mode: 'led', labelHtml: 'מתח הספק ' + T('VCC'), fmt: EN.fmtV, unitText: 'V', min: 0, max: E_MAX,
      get: function () { return l.VCC_V; }, set: function (v) { l.VCC_V = v; },
      slider: { min: 0, max: 12, step: 0.1 }, ariaHe: 'מתח הספק'
    }));
    ui.lE = slot('l-E', numField({
      mode: 'led', labelHtml: 'מתח המקור ' + T('E'), fmt: EN.fmtV, unitText: 'V', min: 0, max: E_MAX,
      get: function () { return l.E_V; }, set: function (v) { l.E_V = v; },
      slider: { min: 0, max: 12, step: 0.1 }, ariaHe: 'מתח המקור'
    }));
    const rOpts = function (label, key) {
      return {
        mode: 'led', labelHtml: label, fmt: EN.fmtR, units: R_UNITS, pickUnit: pickOhmUnit, positive: true, min: 1, max: 1e6,
        errHe: 'נגד של ' + L('0 Ω') + ' אינו מותר: נורית בלי נגד נשרפת.',
        get: function () { return l[key]; }, set: function (v) { l[key] = v; },
        slider: { min: 10, max: 10000, log: true }, ariaHe: 'נגד'
      };
    };
    ui.lR = slot('l-R', numField(rOpts('נגד ההגבלה ' + T('R'), 'R_ohm')));
    ui.lR5 = slot('l-R5', numField(rOpts('הנגד ' + T('R5') + ' (בענף של ' + T('LED1') + ')', 'R5_ohm')));
    ui.lR6 = slot('l-R6', numField(rOpts('הנגד ' + T('R6') + ' (בענף של ' + T('LED2') + ')', 'R6_ohm')));
    ui.lVS = slot('l-VS', numField({
      mode: 'led', labelHtml: 'המתח על המתג הסגור ' + T('VS'), fmt: EN.fmtV, unitText: 'V', min: 0, max: 5,
      get: function () { return l.VS_V; }, set: function (v) { l.VS_V = v; }, decimals: 2
    }));
  }

  function buildZenerFields() {
    const z = st.z;
    ui.zE = slot('z-E', numField({
      mode: 'zener', labelHtml: 'מתח המקור ' + T('E'), fmt: EN.fmtV, unitText: 'V', min: 0, max: E_MAX,
      get: function () { return z.E_V; }, set: function (v) { z.E_V = v; },
      slider: { min: 0, max: 30, step: 0.1 }, ariaHe: 'מתח המקור'
    }));
    ui.zR = slot('z-R', numField({
      mode: 'zener', labelHtml: 'הנגד הטורי ' + T('R'), fmt: EN.fmtR, units: R_UNITS, pickUnit: pickOhmUnit, positive: true, min: 0.1, max: 1e6,
      errHe: 'נגד של ' + L('0 Ω') + ' אינו מותר.',
      get: function () { return z.R_ohm; }, set: function (v) { z.R_ohm = v; },
      slider: { min: 1, max: 10000, log: true }, ariaHe: 'הנגד הטורי'
    }));
    ui.zVZ = slot('z-VZ', numField({
      mode: 'zener', labelHtml: 'מתח הזנר ' + T('VZ'), fmt: EN.fmtV, unitText: 'V', positive: true, min: 0.1, max: 100,
      get: function () { return z.VZ_V; }, set: function (v) { z.VZ_V = v; },
      slider: { min: 1, max: 20, step: 0.1 }, ariaHe: 'מתח הזנר'
    }));
    ui.zIZmax = slot('z-IZmax', numField({
      mode: 'zener', labelHtml: 'הזרם המרבי בזנר ' + T('IZmax'), fmt: EN.fmtI, units: { 'mA': 1, 'A': 1000 },
      pickUnit: function (v) { return v >= 1000 ? 'A' : 'mA'; }, positive: true, min: 0.01, max: 1e6,
      get: function () { return z.IZmax_mA; }, set: function (v) { z.IZmax_mA = v; }
    }));
    ui.zRL = slot('z-RL', numField({
      mode: 'zener', labelHtml: 'העומס ' + T('RL'), fmt: EN.fmtR, units: R_UNITS, pickUnit: pickOhmUnit, positive: true, min: 0.1, max: 1e7,
      errHe: 'עומס של ' + L('0 Ω') + ' הוא קצר במוצא. כדי לנתק את העומס סמנו "נתקו את העומס".',
      get: function () { return z.RL_ohm; }, set: function (v) { z.RL_ohm = v; },
      slider: { min: 1, max: 100000, log: true }, ariaHe: 'העומס'
    }));
  }

  // ---------------------------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------------------------
  function wire() {
    qa('.lab-modes [data-mode]').forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.dataset.mode); });
    });

    // ---- series ----
    qa('.lab-model-card').forEach(function (b) {
      b.addEventListener('click', function () { st.s.model = b.dataset.model; onSettle(); update(); });
    });
    qa('[data-sp]').forEach(function (b) {
      b.addEventListener('click', function () {
        const p = SERIES_PRESETS.filter(function (x) { return x.id === b.dataset.sp; })[0];
        st.explore = null; applySeries(p); renderExplore();
      });
    });
    q('[data-act="flipD"]').addEventListener('click', function () { st.s.diodeReversed = !st.s.diodeReversed; update(); });
    q('[data-act="flipE"]').addEventListener('click', function () { st.s.sourceReversed = !st.s.sourceReversed; update(); });
    qa('[data-seg="n"] [data-n]').forEach(function (b) {
      b.addEventListener('click', function () { st.s.nDiodes = Number(b.dataset.n); onSettle(); update(); });
    });
    qa('[data-seg="view"] [data-view]').forEach(function (b) {
      b.addEventListener('click', function () { st.view = b.dataset.view; update(); });
    });
    qa('[data-g]').forEach(function (c) {
      c.addEventListener('change', function () {
        st.g[c.dataset.g] = c.checked;
        if (c.dataset.g === 'zoom') ensureAxes(true);
        update();
      });
    });
    wireCircuit(ui.cvSeries);
    wireGraph(ui.cvGraph);
    ui.cmp.addEventListener('click', function (e) {
      const tr = e.target.closest('tr[data-model]');
      if (tr) { st.s.model = tr.dataset.model; onSettle(); update(); }
    });
    ui.explore.addEventListener('click', function (e) {
      const b = e.target.closest('[data-ex]');
      if (!b) return;
      const ex = EXPLORE.filter(function (x) { return x.id === b.dataset.ex; })[0];
      ex.setup();
      st.explore = { id: ex.id, base: Object.assign({}, st.s) };
      renderExplore();
      update();
    });

    // ---- led ----
    qa('.lab-kind').forEach(function (b) {
      b.addEventListener('click', function () { st.led.kind = b.dataset.kind; update(); redraw(); });
    });
    qa('.lab-colour').forEach(function (b) {
      b.addEventListener('click', function () {
        const c = LED_COLOURS.filter(function (x) { return x.key === b.dataset.colour; })[0];
        st.led.colour = c.key; st.led.VLED_V = c.VLED_V; update();
      });
    });
    qa('[data-lp]').forEach(function (b) {
      b.addEventListener('click', function () {
        const p = LED_PRESETS.filter(function (x) { return x.id === b.dataset.lp; })[0];
        Object.assign(st.led, p.set);
        update(); redraw();
      });
    });
    q('[data-act="flipLed"]').addEventListener('click', function () { st.led.ledReversed = !st.led.ledReversed; update(); });
    q('[data-act="toggleSw"]').addEventListener('click', function () { st.led.switchOpen = !st.led.switchOpen; update(); });
    qa('[data-seg="nLeds"] [data-nl]').forEach(function (b) {
      b.addEventListener('click', function () { st.led.nLeds = Number(b.dataset.nl); update(); });
    });
    ui.wantI.value = EN.fmtNum(st.led.wantI_mA, 2);
    ui.wantI.addEventListener('input', function () {
      const v = EN.parseNumber(ui.wantI.value);
      st.led.wantI_mA = Number.isFinite(v) ? v : NaN;
      update();
    });
    ui.wantOut.addEventListener('click', function (e) {
      const b = e.target.closest('[data-act="applyR"]');
      if (!b) return;
      const r = Number(b.dataset.r);
      if (r > 0) { st.led[b.dataset.key] = r; update(); }
    });

    // ---- zener ----
    qa('[data-zp]').forEach(function (b) {
      b.addEventListener('click', function () {
        const p = zPresets().filter(function (x) { return x.id === b.dataset.zp; })[0];
        Object.assign(st.z, p.set);
        update();
      });
    });
    ui.zOff.addEventListener('change', function () { st.z.RLon = !ui.zOff.checked; update(); });
  }

  /** Clicking the diode or the source on the drawing flips it. */
  function wireCircuit(cv) {
    function hitAt(e) {
      if (!lastHit) return null;
      const r = cv.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const keys = ['D', 'E'];
      for (let k = 0; k < keys.length; k++) {
        const b = lastHit[keys[k]];
        if (b && x >= b.x - 6 && x <= b.x + b.w + 6 && y >= b.y - 6 && y <= b.y + b.h + 6) return keys[k];
      }
      return null;
    }
    cv.addEventListener('click', function (e) {
      const h = hitAt(e);
      if (h === 'D') st.s.diodeReversed = !st.s.diodeReversed;
      else if (h === 'E') st.s.sourceReversed = !st.s.sourceReversed;
      else return;
      update();
    });
    cv.addEventListener('pointermove', function (e) {
      const h = hitAt(e);
      cv.style.cursor = h ? 'pointer' : '';
      if (h !== st.hover) { st.hover = h; drawSeriesCircuit(); }
    });
    cv.addEventListener('pointerleave', function () { if (st.hover) { st.hover = null; drawSeriesCircuit(); } });
  }

  /** Points A and B of the load line can be dragged with a mouse or a finger. */
  function wireGraph(cv) {
    function local(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function hitAt(x, y, touch) {
      if (!lastGraph || !lastGraph.toPx) return null;
      const s = st.s;
      const rad = touch ? 30 : 16;
      const pa = pt(lastGraph.toPx(0, s.E_V / s.R_ohm * 1000));
      const pb = pt(lastGraph.toPx(s.E_V, 0));
      const da = Math.hypot(pa.x - x, pa.y - y), db = Math.hypot(pb.x - x, pb.y - y);
      const ax = axesNow();
      const aIn = s.E_V / s.R_ohm * 1000 <= ax.i * 1.001, bIn = s.E_V <= ax.v * 1.001;
      let best = null, bd = rad;
      if (aIn && da <= bd && s.E_V > 0) { best = 'A'; bd = da; }
      if (bIn && db <= bd) { best = 'B'; bd = db; }
      return best;
    }
    cv.addEventListener('pointerdown', function (e) {
      const p = local(e);
      const h = hitAt(p.x, p.y, e.pointerType === 'touch' || e.pointerType === 'pen');
      if (!h) return;
      e.preventDefault();
      st.drag = { which: h, id: e.pointerId };
      try { cv.setPointerCapture(e.pointerId); } catch (_) { /* nothing */ }
      cv.style.cursor = 'grabbing';
      root.classList.add('lab-dragging');
    });
    cv.addEventListener('pointermove', function (e) {
      const p = local(e);
      if (st.drag && e.pointerId === st.drag.id) { e.preventDefault(); dragTo(p.x, p.y); return; }
      if (e.pointerType === 'mouse') cv.style.cursor = hitAt(p.x, p.y, false) ? 'grab' : '';
    });
    function end(e) {
      if (!st.drag || e.pointerId !== st.drag.id) return;
      st.lastDrag = st.drag.which;
      st.drag = null;
      cv.style.cursor = '';
      root.classList.remove('lab-dragging');
      onSettle();
      update();
    }
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    // a finger on a point must not scroll the page
    cv.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      const r = cv.getBoundingClientRect();
      if (hitAt(e.touches[0].clientX - r.left, e.touches[0].clientY - r.top, true)) e.preventDefault();
    }, { passive: false });
    cv.addEventListener('touchmove', function (e) { if (st.drag) e.preventDefault(); }, { passive: false });
  }

  function dragTo(x, y) {
    if (!lastGraph || !lastGraph.fromPx) return;
    const p = pt(lastGraph.fromPx(x, y));
    const s = st.s;
    const ax = axesNow();
    if (st.drag.which === 'B') {
      if (!Number.isFinite(p.V)) return;
      s.E_V = clamp(Math.round(p.V * 10) / 10, 0, Math.min(E_MAX, Math.floor(ax.v * 10) / 10));
    } else {
      if (!Number.isFinite(p.I) || !(s.E_V > 0)) return;
      const I = clamp(p.I, Math.max(0.001, s.E_V / 1e6 * 1000), ax.i);
      s.R_ohm = clamp(roundSig(s.E_V / I * 1000, 2), 1, 1e6);
    }
    update();
  }

  /** A change is finished: the load line before it becomes the ghost, and the axes may rescale. */
  function onSettle() {
    const cur = { E_V: st.s.E_V, R_ohm: st.s.R_ohm };
    const prev = st.settled;
    if (prev && (Math.abs(prev.E_V - cur.E_V) > 1e-9 || Math.abs(prev.R_ohm - cur.R_ohm) > 1e-9)) st.ghost = prev;
    st.settled = cur;
    ensureAxes(true);
  }

  function applySeries(p) {
    Object.assign(st.s, SERIES_BASE, p.cfg);
    if (p.g) Object.keys(p.g).forEach(function (k) { st.g[k] = p.g[k]; });
    st.ghost = null;
    st.settled = { E_V: st.s.E_V, R_ohm: st.s.R_ohm };
    ensureAxes(true);
    update();
  }

  function setMode(mode) {
    if (['series', 'led', 'zener'].indexOf(mode) < 0) mode = 'series';
    st.mode = mode;
    qa('.lab-modes [data-mode]').forEach(function (b) {
      const on = b.dataset.mode === mode;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    qa('[data-pane]').forEach(function (p) { p.hidden = p.dataset.pane !== mode; });
    update();
    redraw();
  }

  // ---------------------------------------------------------------------------------------------
  // The series mode
  // ---------------------------------------------------------------------------------------------
  function chainCfg(s, model) {
    const n = s.nDiodes || 1;
    return { model: model || s.model, VD_V: s.VD_V * n, VD0_V: s.VD0_V * n, rd_ohm: s.rd_ohm * n };
  }

  function graphNeed() {
    const s = st.s, sol = EN.solveSeries(s);
    const vth = sol.Vth_V * sol.nDiodes;
    const A = s.E_V / s.R_ohm * 1000;
    if (st.g.zoom) {
      const v = Math.max(sol.conducting ? sol.VDchain_V : 0, vth, 0.1) * 1.35;
      const iAtV = Math.max(0, (s.E_V - v) / s.R_ohm * 1000);
      return { v: v, i: Math.max(sol.ID_mA * 1.3, Math.min(A, Math.max(iAtV, sol.ID_mA * 1.3)), 0.5), exact: true };
    }
    let v = Math.max(s.E_V, vth * 1.25 + 0.2, sol.conducting ? sol.VDchain_V : 0, 1);
    let i = Math.max(A, sol.ID_mA, 1);
    if (st.g.others) {
      EN.solveThreeModels(s).forEach(function (o) { v = Math.max(v, o.Vth_V * o.nDiodes * 1.25 + 0.2); });
    }
    return { v: v, i: i };
  }

  /**
   * The graph's ranges stay calm: frozen while a point is dragged (the dragged value is kept inside
   * the view), grown when a value leaves the view, and set to nice ranges when a change is finished.
   * A point left at the edge of the view on release gets room to go further on the next drag.
   */
  function ensureAxes(release) {
    if (st.drag && st.axes) return;
    const need = graphNeed();
    let nv = niceCeil(need.v * (need.exact ? 1 : 1.08)), ni = niceCeil(need.i * (need.exact ? 1 : 1.12));
    if (st.axes && release && st.lastDrag) {
      const s = st.s;
      if (st.lastDrag === 'B' && s.E_V >= st.axes.v * 0.92) nv = Math.max(nv, niceCeil(s.E_V * 1.6));
      if (st.lastDrag === 'A' && s.E_V / s.R_ohm * 1000 >= st.axes.i * 0.92) ni = Math.max(ni, niceCeil(s.E_V / s.R_ohm * 1000 * 1.6));
    }
    st.lastDrag = null;
    if (!st.axes || release) { st.axes = { v: nv, i: ni }; return; }
    if (need.v > st.axes.v * 1.0001 || need.i > st.axes.i * 1.0001) {
      st.axes = { v: Math.max(st.axes.v, niceCeil(need.v * 1.3)), i: Math.max(st.axes.i, niceCeil(need.i * 1.3)) };
    }
  }

  function axesNow() { if (!st.axes) ensureAxes(true); return st.axes; }

  function updateSeries() {
    const s = st.s;
    const sol = EN.solveSeries(s);
    const three = EN.solveThreeModels(s);
    ensureAxes(false);

    // model cards, segmented controls, toggles
    qa('.lab-model-card').forEach(function (b) {
      const on = b.dataset.model === s.model;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    qa('[data-seg="n"] [data-n]').forEach(function (b) { b.classList.toggle('active', Number(b.dataset.n) === s.nDiodes); });
    qa('[data-seg="view"] [data-view]').forEach(function (b) { b.classList.toggle('active', b.dataset.view === st.view); });
    qa('[data-g]').forEach(function (c) { c.checked = !!st.g[c.dataset.g]; });
    ui.slopeWrap.hidden = s.model !== 'sourceR';
    const realBox = q('[data-g="real"]');
    realBox.disabled = s.nDiodes !== 1;
    realBox.parentNode.classList.toggle('lab-disabled', s.nDiodes !== 1);
    ui.fVD.el.hidden = s.model !== 'source';
    ui.fVD0.el.hidden = s.model !== 'sourceR';
    ui.frd.el.hidden = s.model !== 'sourceR';
    ui.paramHint.innerHTML = s.model === 'ideal'
      ? 'בדיודה האידיאלית אין פרמטרים: כשהיא מוליכה היא חוט, ' + L('VD = 0') + '.'
      : (s.model === 'source' ? 'במודל 2 בתוך הדיודה מקור מתח קבוע, שמחובר נגד כיוון הזרם.'
        : 'במודל 3 מקור מתח ועוד נגד פנימי קטן בטור. המתח על הדיודה גדל מעט עם הזרם.');
    q('[data-act="flipD"]').classList.toggle('lab-on', s.diodeReversed);
    q('[data-act="flipE"]').classList.toggle('lab-on', s.sourceReversed);

    renderSeriesState(sol);
    renderKvl(sol);
    renderSeriesReadouts(sol);
    renderCompare(three, s.model);
    renderSolution(ui.sSol, EN.deriveSeries(s).concat(EN.deriveLoadLine(s.E_V, s.R_ohm)));
    renderExploreConclusion();

    drawMiniModels();
    drawSeriesCircuit();
    drawGraph(sol, three);
  }

  function stateLine(kind, badgeHe, textHtml) {
    return '<span class="lab-state-badge" data-kind="' + kind + '">' + badgeHe + '</span><span class="lab-state-text">' + textHtml + '</span>';
  }

  function renderSeriesState(sol) {
    const n = sol.nDiodes;
    const vth = sol.Vth_V * n;
    let html;
    if (sol.state === 'on') {
      html = stateLine('on', 'מוליכה',
        (n === 2 ? 'שתי הדיודות בממתח קדמי' : 'הדיודה בממתח קדמי') +
        (vth > 0 ? ', והמקור ' + L(EN.cV(sol.E_V)) + ' גדול ממתח הסף ' + L(EN.cV(vth)) + '.' : ', ובדיודה אידיאלית אין מתח סף.') +
        ' זורם זרם ' + L('ID = ' + EN.fmtI(sol.ID_mA)) + '.');
    } else if (sol.state === 'reverse') {
      html = stateLine('off', 'אינה מוליכה: ממתח אחורי',
        'האנודה שלילית ביחס לקתודה, והדיודה היא נתק: ' + L('ID = 0') + ', ' + L('VR = 0') +
        '. כל מתח המקור נופל על הדיודה, בכיוון האחורי: ' + L('VD = ' + EN.fmtV(sol.VDchain_V)) + '.');
    } else if (!(sol.E_V > 0)) {
      html = stateLine('off', 'אינה מוליכה: אין מתח במקור', L('E = 0') + ': אין מה שידחוף זרם. ' + L('ID = 0') + ', ' + L('VR = 0') + ', ' + L('VD = 0') + '.');
    } else {
      html = stateLine('off', 'אינה מוליכה: המקור קטן ממתח הסף',
        L(EN.cV(sol.E_V) + ' < ' + EN.cV(vth)) + '. הדיודה היא נתק: ' + L('ID = 0') + ', ' + L('VR = 0') +
        ', וכל מתח המקור נופל על הדיודה: ' + L('VD = ' + EN.fmtV(sol.VDchain_V)) + '.');
    }
    ui.sState.innerHTML = html;
    ui.sState.dataset.state = sol.state;
  }

  function seg(val, total, color, labelTxt, fg, title) {
    const w = total > 0 ? clamp(Math.abs(val) / total * 100, 0, 100) : 0;
    return '<div class="lab-seg" style="width:' + w + '%;background:' + color + ';color:' + (fg || '#fff') + ';" title="' + esc(title || labelTxt) + '">' +
      (w >= 11 ? '<span dir="ltr">' + esc(labelTxt) + '</span>' : '') + '</div>';
  }

  function legendItem(color, html) {
    return '<span class="lab-leg"><i style="background:' + color + '"></i>' + html + '</span>';
  }

  function renderKvl(sol) {
    const n = sol.nDiodes, E = sol.E_V;
    let bar = '', leg = '', eq = '';
    if (!(E > 0)) {
      ui.kvlTrack.innerHTML = '<div class="lab-seg-empty">' + 'אין מתח במקור' + '</div>';
      ui.kvlLegend.innerHTML = '';
      ui.kvlEq.textContent = 'E = 0 V';
      return;
    }
    if (sol.conducting) {
      const vth = sol.Vth_V * n, vrd = sol.ID_mA / 1000 * sol.rd_ohm * n;
      bar += seg(sol.VR_V, E, 'var(--accent)', 'VR = ' + EN.fmtV(sol.VR_V));
      if (sol.model === 'ideal') {
        leg += legendItem('var(--accent)', 'על הנגד: ' + L('VR = ' + EN.fmtV(sol.VR_V)) + ' - כל מתח המקור');
        leg += legendItem('var(--c-wire)', 'על הדיודה (חוט): ' + L('VD = 0 V'));
        eq = EN.fmtV(E) + ' = ' + EN.fmtV(sol.VR_V) + ' + 0 V';
      } else {
        const lbl = sol.model === 'source' ? (n === 2 ? '2·VD' : 'VD') : (n === 2 ? '2·VD0' : 'VD0');
        bar += seg(vth, E, 'var(--c-src)', lbl + ' = ' + EN.fmtV(vth));
        if (sol.model === 'sourceR') bar += seg(vrd, E, 'var(--c-rd)', 'ID·rd = ' + EN.fmtV(vrd));
        leg += legendItem('var(--accent)', 'על הנגד: ' + L('VR = ' + EN.fmtV(sol.VR_V)));
        leg += legendItem('var(--c-src)', 'המקור הפנימי' + (n === 2 ? ' של שתי הדיודות' : '') + ': ' + L(lbl + ' = ' + EN.fmtV(vth)));
        if (sol.model === 'sourceR') leg += legendItem('var(--c-rd)', 'הנגד הפנימי: ' + L('ID·rd' + (n === 2 ? '·2' : '') + ' = ' + EN.fmtV(vrd)));
        eq = EN.fmtV(E) + ' = ' + EN.fmtV(sol.VR_V) + ' + ' + EN.fmtV(sol.VDchain_V);
      }
    } else {
      const rev = sol.state === 'reverse';
      bar += '<div class="lab-seg lab-seg-block" style="width:100%;" title="VD"><span dir="ltr">' +
        esc((rev ? '|VD| = E = ' : 'VD = E = ') + EN.fmtV(E)) + '</span></div>';
      leg += legendItem('var(--accent)', 'על הנגד: ' + L('VR = 0 V') + ' (אין זרם)');
      leg += legendItem('var(--c-b)', 'על הדיודה: ' + L('VD = ' + EN.fmtV(sol.VDchain_V)) + ' - כל מתח המקור');
      eq = rev ? EN.fmtV(E) + ' = 0 V + |' + EN.fmtV(sol.VDchain_V) + '|' : EN.fmtV(E) + ' = 0 V + ' + EN.fmtV(sol.VDchain_V);
    }
    ui.kvlTrack.innerHTML = bar;
    ui.kvlLegend.innerHTML = leg;
    ui.kvlEq.textContent = eq;
  }

  function chip(labelHtml, val, color) {
    return '<div class="stat-chip lab-chip" style="--chip:' + color + ';"><div class="stat-lbl">' + labelHtml + '</div>' +
      '<div class="stat-val" style="color:' + color + ';">' + esc(val) + '</div></div>';
  }

  function renderSeriesReadouts(sol) {
    const n = sol.nDiodes;
    ui.sRead.innerHTML =
      chip('הזרם ' + T('ID'), EN.fmtI(sol.ID_mA), 'var(--c-line)') +
      chip(n === 2 ? 'על כל דיודה ' + T('VD') : 'על הדיודה ' + T('VD'), EN.fmtV(sol.VD_V), 'var(--c-src)') +
      chip('על הנגד ' + T('VR'), EN.fmtV(sol.VR_V), 'var(--accent)') +
      chip((n === 2 ? 'ההספק בשתי הדיודות ' : 'ההספק בדיודה ') + T('PD'), EN.fmtP(n * sol.PD_mW), 'var(--fg)') +
      chip('הנקודה ' + T('A') + ' (קצר)', EN.fmtI(sol.A_mA), 'var(--c-wire)') +
      chip('הנקודה ' + T('B') + ' (נתק)', EN.fmtV(sol.B_V), 'var(--c-b)');
  }

  function renderCompare(three, model) {
    const s = st.s;
    ui.cmpSub.innerHTML = L(EN.cV(s.E_V) + ', ' + EN.cR(s.R_ohm)) + (s.nDiodes === 2 ? ' · שתי דיודות' : '');
    let html = '<thead><tr><th>המודל</th><th>' + T('VD') + '</th><th>' + T('ID') + '</th><th>' + T('VR') + '</th><th>מצב</th></tr></thead><tbody>';
    three.forEach(function (r) {
      const m = EN.MODELS[r.model];
      const par = r.model === 'source' ? '<span class="lab-row-par">' + L('VD = ' + EN.cV(s.VD_V)) + '</span>'
        : (r.model === 'sourceR' ? '<span class="lab-row-par">' + L('VD0 = ' + EN.cV(s.VD0_V) + ', rd = ' + EN.cR(s.rd_ohm)) + '</span>' : '');
      html += '<tr data-model="' + r.model + '" class="' + (r.model === model ? 'lab-row-on' : '') + '" style="--mc:' + MODEL_VAR[r.model] + ';">' +
        '<th scope="row"><span class="lab-row-num" dir="ltr">' + m.num + '</span>' + esc(m.shortHe) + par + '</th>' +
        '<td class="math-cell" dir="ltr">' + esc(EN.fmtV(r.VD_V)) + '</td>' +
        '<td class="math-cell" dir="ltr">' + esc(EN.fmtI(r.ID_mA)) + '</td>' +
        '<td class="math-cell" dir="ltr">' + esc(EN.fmtV(r.VR_V)) + '</td>' +
        '<td>' + (r.conducting ? 'מוליכה' : 'נתק') + '</td></tr>';
    });
    ui.cmp.innerHTML = html + '</tbody>';
  }

  function renderSolution(host, blocks, introHtml) {
    host.innerHTML = (introHtml || '') + '<div class="lab-sol-list">' + blocks.map(function (b) {
      const lines = b.lines.map(function (ln, i) {
        const last = i === b.lines.length - 1 && b.lines.length > 1;
        return '<span class="lab-sol-line' + (last ? ' lab-sol-res' : '') + '">' + esc(ln) + '</span>';
      }).join('');
      return '<div class="lab-sol-block">' +
        (b.titleHe ? '<div class="lab-sol-title">' + esc(b.titleHe) + '</div>' : '') +
        '<div class="lab-sol-lines" dir="ltr">' + lines + '</div>' +
        (b.noteHe ? '<p class="lab-sol-note">' + esc(b.noteHe) + '</p>' : '') +
      '</div>';
    }).join('') + '</div>';
  }

  // ---- explore prompts ----
  function renderExplore() {
    if (!ui.explore) return;
    ui.explore.innerHTML = EXPLORE.map(function (ex, i) {
      const on = st.explore && st.explore.id === ex.id;
      return '<div class="lab-ex' + (on ? ' active' : '') + '" data-exid="' + ex.id + '">' +
        '<div class="lab-ex-q"><span class="lab-ex-num" dir="ltr">' + (i + 1) + '</span>' + ex.qHe + '</div>' +
        (on ? '<p class="lab-ex-task">' + ex.taskHe + '</p>' : '') +
        '<button type="button" class="btn btn-sm ' + (on ? '' : 'btn-primary') + '" data-ex="' + ex.id + '">' + (on ? '↺ מההתחלה' : 'הכינו את הניסוי') + '</button>' +
        '<p class="lab-ex-concl" hidden></p>' +
      '</div>';
    }).join('');
    renderExploreConclusion();
  }

  function renderExploreConclusion() {
    if (!st.explore || !ui.explore) return;
    const ex = EXPLORE.filter(function (x) { return x.id === st.explore.id; })[0];
    const box = ui.explore.querySelector('[data-exid="' + ex.id + '"] .lab-ex-concl');
    if (!box) return;
    if (ex.ready(st.explore.base, st.s)) { box.hidden = false; box.innerHTML = '<strong>מסקנה: </strong>' + ex.concl(st.explore.base, st.s); }
    else { box.hidden = true; box.innerHTML = ''; }
  }

  // ---- drawings of the series mode ----
  function drawMiniModels() {
    const s = st.s;
    qa('.lab-model-card').forEach(function (b) {
      const cv = b.querySelector('canvas');
      draw('drawModelInside', cv, { model: b.dataset.model, VD_V: s.VD_V, VD0_V: s.VD0_V, rd_ohm: s.rd_ohm, conducting: true },
        { showValues: false, name: 'D', compact: true });
    });
  }

  function drawSeriesCircuit(flow) {
    if (st.mode !== 'series' || !ui.cvSeries) return;
    const sol = EN.solveSeries(st.s);
    const res = draw('drawSeriesCircuit', ui.cvSeries, sol, {
      view: st.view, meters: true, showValues: true, led: false,
      flowPhase: sol.conducting ? (flow === undefined ? phase : flow) : undefined,
      highlight: st.hover || null, compact: isPhone()
    });
    lastHit = res && res.hit ? res.hit : null;
  }

  function drawGraph(sol, three) {
    const s = st.s, n = s.nDiodes, pal = palette();
    const ax = axesNow();
    const chosen = chainCfg(s);
    const spec = { vMax_V: ax.v, iMax_mA: ax.i, chars: [], lines: [], points: [], slope: null, threshold: null };
    const inV = function (v) { return v >= -1e-9 && v <= ax.v * 1.0001; };
    const inI = function (i) { return i >= -1e-9 && i <= ax.i * 1.0001; };
    const forward = sol.forward;

    if (st.g.others) {
      EN.MODEL_KEYS.forEach(function (k) {
        if (k === s.model) return;
        spec.chars.push({ cfg: chainCfg(s, k), color: alpha(pal[MODEL_PAL[k]], 0.75), dash: [6, 4], width: 2, label: String(EN.MODELS[k].num) });
      });
    }
    if (st.g.real && n === 1) spec.chars.push({ cfg: chosen, real: true, color: alpha(pal.char, 0.55), dash: [2, 3], width: 2, label: 'אמיתית' });
    spec.chars.push({ cfg: chosen, color: pal.char, width: 3, label: String(EN.MODELS[s.model].num) });

    if (st.g.ghost && st.ghost && (Math.abs(st.ghost.E_V - s.E_V) > 1e-9 || Math.abs(st.ghost.R_ohm - s.R_ohm) > 1e-9)) {
      spec.lines.push({ E_V: st.ghost.E_V, R_ohm: st.ghost.R_ohm, color: alpha(pal.line, 0.5), dash: [7, 5],
        label: 'קודם: ' + EN.cV(st.ghost.E_V) + ', ' + EN.cR(st.ghost.R_ohm) });
    }
    if (s.E_V > 0) spec.lines.push({ E_V: s.E_V, R_ohm: s.R_ohm, color: pal.line, label: 'E = ' + EN.cV(s.E_V) + ', R = ' + EN.cR(s.R_ohm) });

    if (st.g.others && forward) {
      three.forEach(function (o) {
        if (o.model === s.model) return;
        const qv = o.conducting ? o.VDchain_V : o.E_V;
        if (s.E_V > 0 && inV(qv) && inI(o.ID_mA)) spec.points.push({ V_V: qv, I_mA: o.ID_mA, kind: 'dot', color: pal[MODEL_PAL[o.model]], label: 'Q' + o.modelNum });
      });
    }
    if (st.g.real && n === 1 && forward && s.E_V > 0) {
      const r = EN.solveRealDiode(s.E_V, s.R_ohm);
      if (inV(r.VD_V) && inI(r.ID_mA)) spec.points.push({ V_V: r.VD_V, I_mA: r.ID_mA, kind: 'dot', color: pal.char, label: '' });
    }
    if (s.E_V > 0 && inI(sol.A_mA)) spec.points.push({ V_V: 0, I_mA: sol.A_mA, kind: 'A', label: 'A' });
    if (inV(s.E_V)) spec.points.push({ V_V: s.E_V, I_mA: 0, kind: 'B', label: 'B' });
    if (forward && s.E_V > 0) {
      const qv = sol.conducting ? sol.VDchain_V : sol.E_V;
      if (inV(qv) && inI(sol.ID_mA)) {
        spec.points.push({ V_V: qv, I_mA: sol.ID_mA, kind: 'Q', project: true,
          label: 'Q (' + EN.cV(qv) + ', ' + EN.cI(sol.ID_mA) + ')' });
      }
    }

    const vth = sol.Vth_V * n;
    if (s.model !== 'ideal' && inV(vth)) {
      const sym = s.model === 'source' ? 'VD' : 'VD0';
      spec.threshold = { V_V: vth, label: (n === 2 ? '2·' + sym : sym) + ' = ' + EN.cV(vth) };
    }
    if (s.model === 'sourceR' && st.g.slope && s.rd_ohm > 0) {
      const rdc = s.rd_ohm * n;
      // keep the triangle away from Q: above it when Q is low, below it when Q is high
      const qf = sol.conducting ? sol.ID_mA / ax.i : 0;
      let i1, i2;
      if (qf > 0.68) { i1 = roundSig(ax.i * 0.16, 1); i2 = roundSig(Math.min(ax.i * 0.42, sol.ID_mA * 0.75), 1); }
      else { i1 = roundSig(Math.max(ax.i * 0.5, sol.ID_mA * 1.25), 1); i2 = roundSig(ax.i * 0.9, 1); }
      if (i2 <= i1) i2 = i1 * 1.5;
      let v2 = vth + i2 / 1000 * rdc;
      if (v2 > ax.v) { const k = (ax.v * 0.9 - vth) / (v2 - vth); i1 *= k; i2 *= k; i1 = roundSig(i1, 1); i2 = roundSig(i2, 1); v2 = vth + i2 / 1000 * rdc; }
      const v1 = vth + i1 / 1000 * rdc;
      if (i2 > i1 && v2 <= ax.v) {
        spec.slope = { V1_V: v1, I1_mA: i1, V2_V: v2, I2_mA: i2, label: (n === 2 ? '2·rd = ' : 'rd = ΔVD / ΔID = ') + EN.cR(rdc) };
      }
    }

    lastGraph = draw('drawIVGraph', ui.cvGraph, spec, {
      xLabel: n === 2 ? 'VD1 + VD2 [V]' : 'VD [V]', yLabel: 'ID [mA]', compact: isPhone()
    });

    // a note on the graph when there is nothing to read on it
    let note = '';
    if (!forward) note = 'בממתח אחורי הדיודה היא נתק: ' + L('ID = 0') + ', וכל המתח עליה, ' + L('VD = ' + EN.fmtV(sol.VDchain_V)) + '. נקודת העבודה מחוץ לרבע שבגרף.';
    else if (st.g.zoom && !inV(s.E_V)) note = 'זום: הנקודה ' + T('B') + ' ב-' + L(EN.fmtV(s.E_V)) + ' מחוץ לגרף, ולכן קו העבודה נראה כמעט אופקי. כבו את הזום כדי לראות את כולו.';
    ui.graphNote.hidden = !note;
    ui.graphNote.innerHTML = note;
  }

  // ---------------------------------------------------------------------------------------------
  // The LED mode
  // ---------------------------------------------------------------------------------------------
  function ledBranchCfg() {
    const l = st.led;
    const base = { VLED_V: l.VLED_V, Imax_mA: l.Imax_mA };
    if (l.kind === 'switch') return Object.assign(base, { V_V: l.VCC_V, R_ohm: l.R_ohm, nLeds: 1, extraDrop_V: l.VS_V, switchOpen: l.switchOpen });
    if (l.kind === 'loop') return Object.assign(base, { V_V: l.E_V, R_ohm: l.R_ohm, nLeds: l.nLeds });
    if (l.kind === 'pair') {
      const pos = l.Vout_V >= 0;
      return Object.assign(base, { V_V: Math.abs(l.Vout_V), R_ohm: pos ? l.R6_ohm : l.R5_ohm, nLeds: 1, pairLed: pos ? 'LED2' : 'LED1', rKey: pos ? 'R6_ohm' : 'R5_ohm' });
    }
    return Object.assign(base, { V_V: l.Vout_V, R_ohm: l.R_ohm, nLeds: 1, ledReversed: l.ledReversed });
  }

  function ledColourCss() {
    const c = LED_COLOURS.filter(function (x) { return x.key === st.led.colour; })[0] || LED_COLOURS[0];
    return c.css;
  }

  function vName(kind) { return kind === 'switch' ? 'VCC' : (kind === 'loop' ? 'E' : 'Vo'); }

  function updateLed() {
    const l = st.led, k = l.kind;
    const cfg = ledBranchCfg();
    const b = EN.solveLedBranch(cfg);
    const pair = k === 'pair' ? EN.solveLedPair({ Vo_V: l.Vout_V, VLED_V: l.VLED_V, R5_ohm: l.R5_ohm, R6_ohm: l.R6_ohm }) : null;

    qa('.lab-kind').forEach(function (x) { x.classList.toggle('active', x.dataset.kind === k); });
    qa('.lab-colour').forEach(function (x) { x.classList.toggle('active', x.dataset.colour === l.colour); });
    qa('[data-seg="nLeds"] [data-nl]').forEach(function (x) { x.classList.toggle('active', Number(x.dataset.nl) === l.nLeds); });
    ui.lVout.el.hidden = !(k === 'output' || k === 'pair');
    ui.lVCC.el.hidden = k !== 'switch';
    ui.lE.el.hidden = k !== 'loop';
    ui.lR.el.hidden = k === 'pair';
    ui.lR5.el.hidden = ui.lR6.el.hidden = k !== 'pair';
    ui.lVS.el.hidden = k !== 'switch';
    q('[data-act="flipLed"]').hidden = k !== 'output';
    q('[data-act="flipLed"]').classList.toggle('lab-on', l.ledReversed);
    const sw = q('[data-act="toggleSw"]');
    sw.hidden = k !== 'switch';
    sw.textContent = l.switchOpen ? 'סגרו את המתג' : 'פתחו את המתג';
    sw.classList.toggle('lab-on', l.switchOpen);
    q('[data-seg="nLeds"]').hidden = k !== 'loop';
    ui.lExtra.hidden = k === 'pair';

    const titles = { output: 'נורית ונגד במוצא', pair: 'שתי נוריות במוצא, בכיוונים הפוכים', switch: 'נורית בענף של מתג', loop: 'מקור, נגד ונוריות בטור' };
    ui.lTitle.textContent = titles[k];

    // state line
    const V = vName(k);
    let html, on = b.on;
    if (k === 'pair') {
      const pos = l.Vout_V >= 0;
      if (pair.lit) {
        html = stateLine('on', T(pair.lit) + ' דולקת',
          (pos ? 'מתח המוצא חיובי: הזרם זורם מהמוצא אל האדמה, דרך ' + T('R6') + ' ו-' + T('LED2') + '. ' + T('LED1') + ' בממתח אחורי וכבויה.'
               : 'מתח המוצא שלילי: הזרם זורם מהאדמה אל המוצא, דרך ' + T('LED1') + ' ו-' + T('R5') + '. ' + T('LED2') + ' בממתח אחורי וכבויה.') +
          ' ' + L('I = ' + EN.fmtI(pair.I_mA)) + '.');
      } else {
        html = stateLine('off', 'שתיהן כבויות', L('|Vo| = ' + EN.fmtV(Math.abs(l.Vout_V))) + ' קטן ממתח ההולכה ' + L(EN.cV(l.VLED_V)) + ': אף נורית אינה מוליכה, והזרם אפס.');
      }
      on = !!pair.lit;
    } else if (b.state === 'on') {
      html = stateLine('on', 'דולקת', 'הנורית בממתח קדמי, והמתח שמגיע לענף, ' + L(EN.cV(b.V_V)) + ', גדול מ-' +
        L(EN.cV(b.need_V)) + (k === 'switch' ? ', שהם ' + T('VLED') + ' ועוד המתח על המתג' : (b.nLeds === 2 ? ', שהם מתח ההולכה של שתי הנוריות' : '')) + '. ' + L('I = ' + EN.fmtI(b.I_mA)) + '.');
    } else if (b.state === 'open') {
      html = stateLine('off', 'כבויה: המתג פתוח', 'מתג פתוח הוא נתק: אין זרם בענף, והנורית כבויה. ' + L('I = 0'));
    } else if (b.state === 'reverse') {
      html = stateLine('off', 'כבויה: ממתח אחורי', 'המתח שמגיע לענף הפוך לכיוון ההולכה של הנורית. היא נתק, והזרם אפס.');
    } else {
      html = stateLine('off', 'כבויה: המתח קטן ממתח ההולכה', L(V + ' = ' + EN.cV(b.V_V) + ' ≤ ' + EN.cV(b.need_V)) + '. הנורית אינה מוליכה, והזרם אפס.');
    }
    ui.lState.innerHTML = html;
    ui.lState.dataset.state = on ? 'on' : 'off';
    ui.lBadge.className = 'badge ' + (on ? 'badge-done' : '');
    ui.lBadge.textContent = on ? 'דולקת' : 'כבויה';

    // over the maximum current
    const I = k === 'pair' ? pair.I_mA : b.I_mA;
    const over = I > l.Imax_mA + 1e-9;
    if (over) {
      const vmax = EN.ledVmax({ VLED_V: b.need_V, Imax_mA: l.Imax_mA, R_ohm: cfg.R_ohm });
      ui.lWarn.hidden = false;
      ui.lWarn.innerHTML = '<strong>הנורית תיפגע.</strong> הזרם ' + L(EN.fmtI(I)) + ' גדול מהזרם המרבי המותר, ' + L(EN.fmtI(l.Imax_mA)) +
        '. המתח המרבי שמותר להזין לענף: ' + L(V + '(max) = ' + (b.nLeds === 2 ? '2·VLED' : 'VLED') + (k === 'switch' ? ' + VS' : '') + ' + Imax · R = ' + EN.fmtV(vmax)) +
        '. הגדילו את הנגד או הקטינו את המתח.';
    } else { ui.lWarn.hidden = true; ui.lWarn.innerHTML = ''; }

    // read-outs
    const vr = k === 'pair' ? (pair.lit ? pair[pair.lit].VR_V : 0) : b.VR_V;
    const vmaxNow = EN.ledVmax({ VLED_V: b.need_V, Imax_mA: l.Imax_mA, R_ohm: cfg.R_ohm });
    ui.lRead.innerHTML =
      chip('הזרם בנורית ' + T('I'), EN.fmtI(I), 'var(--c-line)') +
      chip('על הנגד ' + T('VR'), EN.fmtV(vr), 'var(--accent)') +
      chip('על ' + (b.nLeds === 2 ? 'כל נורית' : 'הנורית') + ' ' + T('VLED'), on ? EN.fmtV(l.VLED_V) : '-', 'var(--c-src)') +
      chip('ההספק בנורית', EN.fmtP(on ? l.VLED_V * I : 0), 'var(--fg)') +
      chip('המתח המרבי המותר', EN.fmtV(vmaxNow), over ? 'var(--bad)' : 'var(--muted)');

    // which resistor
    renderWant(cfg, b);

    // the worked solution
    let intro = '';
    if (k === 'pair') {
      intro = '<p class="lab-sol-intro">' + (l.Vout_V >= 0
        ? 'מתח המוצא חיובי, ולכן הזרם יכול לזרום רק מהמוצא אל האדמה. ' + T('LED2') + ' פונה בכיוון הזה, ולכן פותרים את הענף שלה, עם ' + T('R6') + '.'
        : 'מתח המוצא שלילי, ולכן הזרם יכול לזרום רק מהאדמה אל המוצא. ' + T('LED1') + ' פונה בכיוון הזה, ולכן פותרים את הענף שלה, עם ' + T('R5') + ' ועם ' + L('|Vo|') + '.') + '</p>';
    }
    let blocks = EN.deriveLedBranch(cfg);
    if (over) {
      blocks = blocks.concat([{ titleHe: 'המתח המרבי המותר', lines: [V + '(max) = ' + (b.nLeds === 2 ? '2 · VLED' : 'VLED') + (k === 'switch' ? ' + VS' : '') + ' + Imax · R',
        '= ' + EN.cV(b.need_V) + ' + ' + EN.cI(l.Imax_mA) + ' · ' + EN.cR(cfg.R_ohm), '= ' + EN.fmtV(EN.ledVmax({ VLED_V: b.need_V, Imax_mA: l.Imax_mA, R_ohm: cfg.R_ohm }))], noteHe: '' }]);
    }
    renderSolution(ui.lSol, blocks, intro);
    drawLed();
  }

  function renderWant(cfg, b) {
    const l = st.led;
    const I = l.wantI_mA;
    const key = cfg.rKey || 'R_ohm';
    if (document.activeElement !== ui.wantI && Number.isFinite(I)) ui.wantI.value = EN.fmtNum(I, 2);
    if (!(I > 0)) { ui.wantOut.innerHTML = '<p class="lab-hint">הקלידו זרם גדול מאפס.</p>'; return; }
    if (l.kind === 'switch' && l.switchOpen) { ui.wantOut.innerHTML = '<p class="lab-hint">המתג פתוח: אין נגד שיעביר זרם בענף פתוח.</p>'; return; }
    const Vf = cfg.ledReversed ? -cfg.V_V : cfg.V_V;
    if (!(Vf > b.need_V)) {
      ui.wantOut.innerHTML = '<p class="lab-hint">המתח שמגיע לענף, ' + L(EN.cV(Vf)) + ', אינו גדול מ-' + L(EN.cV(b.need_V)) + ' בכיוון ההולכה: שום נגד לא ידליק את הנורית.</p>';
      return;
    }
    const rcfg = { V_V: cfg.V_V, VLED_V: l.VLED_V, I_mA: I, nLeds: cfg.nLeds, extraDrop_V: cfg.extraDrop_V || 0 };
    const R = EN.ledResistor(rcfg);
    const host = document.createElement('div');
    renderSolution(host, EN.deriveLedResistor(rcfg));
    const rApply = roundSig(R, 3);
    ui.wantOut.innerHTML = host.innerHTML +
      '<button type="button" class="btn btn-primary btn-sm lab-apply" data-act="applyR" data-key="' + key + '" data-r="' + rApply + '">החילו ' +
      L((key === 'R_ohm' ? 'R' : key.replace('_ohm', '')) + ' = ' + EN.fmtR(rApply)) + '</button>' +
      (I > l.Imax_mA ? '<p class="lab-hint lab-hint-bad">זרם של ' + L(EN.fmtI(I)) + ' גדול מהמותר בנורית.</p>' : '');
  }

  function drawLed(flow) {
    if (st.mode !== 'led' || !ui.cvLed) return;
    const l = st.led, k = l.kind;
    const cfg = ledBranchCfg();
    const b = EN.solveLedBranch(cfg);
    let spec;
    if (k === 'pair') {
      const p = EN.solveLedPair({ Vo_V: l.Vout_V, VLED_V: l.VLED_V, R5_ohm: l.R5_ohm, R6_ohm: l.R6_ohm });
      spec = { kind: 'pair', Vo_V: l.Vout_V, VLED_V: l.VLED_V, R5_ohm: l.R5_ohm, R6_ohm: l.R6_ohm, lit: p.lit, I_mA: p.I_mA, Imax_mA: l.Imax_mA };
    } else if (k === 'switch') {
      spec = { kind: 'switch', V_V: l.VCC_V, VLED_V: l.VLED_V, R_ohm: l.R_ohm, extraDrop_V: l.VS_V, switchOpen: l.switchOpen, I_mA: b.I_mA, on: b.on, Imax_mA: l.Imax_mA };
    } else if (k === 'loop') {
      spec = { kind: 'loop', V_V: l.E_V, VLED_V: l.VLED_V, R_ohm: l.R_ohm, nLeds: l.nLeds, I_mA: b.I_mA, on: b.on, Imax_mA: l.Imax_mA };
    } else {
      spec = { kind: 'output', V_V: l.Vout_V, VLED_V: l.VLED_V, R_ohm: l.R_ohm, ledReversed: l.ledReversed, label: 'Vo', I_mA: b.I_mA, on: b.on, Imax_mA: l.Imax_mA };
    }
    const lit = k === 'pair' ? !!spec.lit : b.on;
    draw('drawLedBranch', ui.cvLed, spec, {
      showValues: true, ledColor: ledColourCss(), flowPhase: lit ? (flow === undefined ? phase : flow) : undefined, compact: isPhone()
    });
  }

  // ---------------------------------------------------------------------------------------------
  // The zener mode
  // ---------------------------------------------------------------------------------------------
  function zCfg() {
    const z = st.z;
    return { E_V: z.E_V, R_ohm: z.R_ohm, VZ_V: z.VZ_V, RL_ohm: z.RLon ? z.RL_ohm : Infinity, IZmax_mA: z.IZmax_mA };
  }

  function updateZener() {
    const z = st.z, cfg = zCfg();
    const s = EN.solveZener(cfg);
    ui.zOff.checked = !z.RLon;
    ui.zRL.el.classList.toggle('lab-disabled', !z.RLon);

    ui.zBadge.className = 'badge ' + (s.regulating ? 'badge-done' : '');
    ui.zBadge.textContent = s.regulating ? 'מייצב' : 'אינו מייצב';
    if (s.regulating) {
      ui.zState.innerHTML = stateLine('on', 'מייצב',
        (z.RLon ? 'בלי הזנר המתח על העומס היה ' + L('Vo(open) = ' + EN.fmtV(s.VoOpen_V)) + ', גדול ממתח הזנר. '
                : 'העומס מנותק: בלי הזנר כל מתח המקור, ' + L(EN.fmtV(s.VoOpen_V)) + ', היה במוצא. ') +
        'הזנר מוליך ומחזיק את המוצא על ' + L('Vo = VZ = ' + EN.fmtV(s.Vo_V)) + '.');
    } else {
      ui.zState.innerHTML = stateLine('off', 'אינו מייצב',
        'בלי הזנר המתח על העומס הוא ' + L('Vo(open) = ' + EN.fmtV(s.VoOpen_V)) + ', לא גדול מ-' + L('VZ = ' + EN.fmtV(z.VZ_V)) +
        '. הזנר אינו מוליך, והמוצא הוא מחלק מתח רגיל: ' + L('Vo = ' + EN.fmtV(s.Vo_V)) + '.');
    }
    ui.zState.dataset.state = s.regulating ? 'on' : 'off';
    if (!s.safe) {
      ui.zWarn.hidden = false;
      ui.zWarn.innerHTML = '<strong>הזנר ייפגע.</strong> ' + L('IZ = ' + EN.fmtI(s.IZ_mA)) + ' גדול מ-' + L('IZmax = ' + EN.fmtI(z.IZmax_mA)) +
        '. הזרם בזנר הכי גדול כשהעומס מנותק: אז כל הזרם של הנגד הטורי עובר בו.';
    } else { ui.zWarn.hidden = true; ui.zWarn.innerHTML = ''; }

    // the current split bar
    const I = s.I_mA;
    if (I > 0) {
      ui.zTrack.innerHTML = seg(s.IL_mA, I, 'var(--accent)', 'IL = ' + EN.fmtI(s.IL_mA)) + seg(s.IZ_mA, I, 'var(--c-src)', 'IZ = ' + EN.fmtI(s.IZ_mA));
    } else ui.zTrack.innerHTML = '<div class="lab-seg-empty">אין זרם</div>';
    ui.zLegend.innerHTML =
      legendItem('var(--accent)', 'בעומס: ' + L('IL = ' + EN.fmtI(s.IL_mA))) +
      legendItem('var(--c-src)', 'בזנר: ' + L('IZ = ' + EN.fmtI(s.IZ_mA)));
    ui.zEq.textContent = EN.fmtI(I) + ' = ' + EN.fmtI(s.IL_mA) + ' + ' + EN.fmtI(s.IZ_mA);
    const g = z.IZmax_mA > 0 ? s.IZ_mA / z.IZmax_mA : 0;
    ui.zGauge.style.width = clamp(g * 100, 0, 100) + '%';
    ui.zGauge.classList.toggle('lab-gauge-bad', !s.safe);
    ui.zGaugeTxt.textContent = EN.fmtI(s.IZ_mA) + ' / ' + EN.fmtI(z.IZmax_mA);

    ui.zRead.innerHTML =
      chip('המתח במוצא ' + T('Vo'), EN.fmtV(s.Vo_V), 'var(--c-q)') +
      chip('בנגד הטורי ' + T('I'), EN.fmtI(s.I_mA), 'var(--c-line)') +
      chip('בעומס ' + T('IL'), EN.fmtI(s.IL_mA), 'var(--accent)') +
      chip('בזנר ' + T('IZ'), EN.fmtI(s.IZ_mA), s.safe ? 'var(--c-src)' : 'var(--bad)') +
      chip('ההספק בזנר ' + T('PZ'), EN.fmtP(s.PZ_mW), 'var(--fg)');

    renderSolution(ui.zSol, EN.deriveZener(cfg));
    drawZener();
  }

  function drawZener(flow) {
    if (st.mode !== 'zener' || !ui.cvZener) return;
    const cfg = zCfg(), s = EN.solveZener(cfg);
    draw('drawZenerCircuit', ui.cvZener, s, { showValues: true, flowPhase: s.I_mA > 0 ? (flow === undefined ? phase : flow) : undefined, compact: isPhone() });
  }

  function drawZenerChar() {
    if (st.mode !== 'zener' || !ui.cvZchar) return;
    const cfg = zCfg(), s = EN.solveZener(cfg);
    draw('drawZenerCharacteristic', ui.cvZchar, { VZ_V: cfg.VZ_V, IZmax_mA: cfg.IZmax_mA, IZ_mA: s.IZ_mA, regulating: s.regulating, Vo_V: s.Vo_V }, { compact: isPhone() });
  }

  // ---------------------------------------------------------------------------------------------
  // Update, redraw, animation
  // ---------------------------------------------------------------------------------------------
  function syncFields() {
    fields.forEach(function (f) { if (f.mode === st.mode) f.sync(false); });
  }

  function update() {
    if (!root) return;
    if (st.mode === 'series') updateSeries();
    else if (st.mode === 'led') updateLed();
    else { updateZener(); drawZenerChar(); }
    syncFields();
    ensureLoop();
  }

  function redraw() {
    if (!root) return;
    if (st.mode === 'series') {
      const sol = EN.solveSeries(st.s);
      drawMiniModels();
      drawSeriesCircuit();
      drawGraph(sol, EN.solveThreeModels(st.s));
    } else if (st.mode === 'led') drawLed();
    else { drawZener(); drawZenerChar(); }
  }

  /** The current that sets the pace of the dots, in mA, or 0 when nothing flows. */
  function flowCurrent() {
    if (st.mode === 'series') { const s = EN.solveSeries(st.s); return s.conducting ? s.ID_mA : 0; }
    if (st.mode === 'led') {
      const l = st.led;
      if (l.kind === 'pair') return EN.solveLedPair({ Vo_V: l.Vout_V, VLED_V: l.VLED_V, R5_ohm: l.R5_ohm, R6_ohm: l.R6_ohm }).I_mA;
      return EN.solveLedBranch(ledBranchCfg()).I_mA;
    }
    return EN.solveZener(zCfg()).I_mA;
  }

  function ensureLoop() {
    if (rafId || !root || !VIS()) return;
    if (!labVisible() || !(flowCurrent() > 0)) return;
    lastT = 0;
    rafId = global.requestAnimationFrame(tick);
  }

  function tick(t) {
    rafId = 0;
    const I = flowCurrent();
    if (!labVisible() || !(I > 0)) { redraw(); return; }
    const dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 0;
    lastT = t;
    // the dots move faster with more current: about one loop in 4 s at 1 mA, in 1 s at 30 mA
    const rate = clamp(0.12 * Math.sqrt(I / 0.5), 0.05, 1.4);
    phase = (phase + rate * dt) % 1;
    if (st.mode === 'series') drawSeriesCircuit(phase);
    else if (st.mode === 'led') drawLed(phase);
    else drawZener(phase);
    rafId = global.requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------------------------------------
  // show(payload): other tabs send students here with a specific circuit
  // ---------------------------------------------------------------------------------------------
  const SERIES_KEYS = ['E_V', 'R_ohm', 'model', 'VD_V', 'VD0_V', 'rd_ohm', 'diodeReversed', 'sourceReversed', 'nDiodes'];

  function num(v) { const n = Number(v); return Number.isFinite(n) ? n : undefined; }

  function show(payload) {
    if (!root) return;
    const p = payload || {};
    const mode = p.mode || (p.cfg && (p.cfg.VZ_V !== undefined ? 'zener' : (p.cfg.VLED_V !== undefined ? 'led' : null))) || st.mode;
    const cfg = p.cfg || {};
    if (mode === 'series') {
      if (p.cfg) {
        const next = Object.assign({}, SERIES_BASE);
        SERIES_KEYS.forEach(function (k) { if (cfg[k] !== undefined) next[k] = cfg[k]; });
        next.E_V = Math.abs(num(next.E_V) !== undefined ? num(next.E_V) : st.s.E_V);
        next.R_ohm = num(next.R_ohm) > 0 ? num(next.R_ohm) : st.s.R_ohm;
        next.nDiodes = num(next.nDiodes) === 2 ? 2 : 1;
        ['VD_V', 'VD0_V', 'rd_ohm'].forEach(function (k) { if (!(num(next[k]) >= 0)) next[k] = SERIES_BASE[k]; else next[k] = num(next[k]); });
        if (!EN.MODELS[next.model]) next.model = st.s.model;
        if (p.model && EN.MODELS[p.model]) next.model = p.model;
        st.explore = null;
        applySeries({ cfg: next, g: { zoom: false } });
        renderExplore();
      } else if (p.model && EN.MODELS[p.model]) {
        if (p.model === 'sourceR') { st.explore = null; applySeries(SERIES_PRESETS[1]); renderExplore(); }
        else { st.s.model = p.model; onSettle(); }
      }
    } else if (mode === 'led') {
      const l = st.led;
      if (cfg.kind && LED_KINDS.some(function (k) { return k.key === cfg.kind; })) l.kind = cfg.kind;
      else if (cfg.Vo_V !== undefined && (cfg.R5_ohm !== undefined || cfg.R6_ohm !== undefined)) l.kind = 'pair';
      else if (cfg.extraDrop_V !== undefined || cfg.switchOpen !== undefined) l.kind = 'switch';
      else if (cfg.nLeds !== undefined && num(cfg.nLeds) > 1) l.kind = 'loop';
      const v = num(cfg.V_V !== undefined ? cfg.V_V : cfg.Vo_V);
      if (v !== undefined) {
        if (l.kind === 'switch') l.VCC_V = Math.abs(v); else if (l.kind === 'loop') l.E_V = Math.abs(v); else l.Vout_V = v;
      }
      if (num(cfg.VCC_V) !== undefined) l.VCC_V = Math.abs(num(cfg.VCC_V));
      if (num(cfg.VLED_V) >= 0) l.VLED_V = num(cfg.VLED_V);
      ['R_ohm', 'R5_ohm', 'R6_ohm', 'Imax_mA'].forEach(function (k) { if (num(cfg[k]) > 0) l[k] = num(cfg[k]); });
      if (num(cfg.extraDrop_V) >= 0) l.VS_V = num(cfg.extraDrop_V);
      if (cfg.switchOpen !== undefined) l.switchOpen = !!cfg.switchOpen;
      if (cfg.ledReversed !== undefined) l.ledReversed = !!cfg.ledReversed;
      if (num(cfg.nLeds) !== undefined) l.nLeds = num(cfg.nLeds) === 2 ? 2 : 1;
    } else if (mode === 'zener') {
      const z = st.z;
      ['E_V', 'R_ohm', 'VZ_V', 'IZmax_mA'].forEach(function (k) { if (num(cfg[k]) > 0 || (k === 'E_V' && num(cfg[k]) === 0)) z[k] = num(cfg[k]); });
      if (cfg.RL_ohm === null || cfg.RL_ohm === Infinity) z.RLon = false;
      else if (num(cfg.RL_ohm) > 0) { z.RL_ohm = num(cfg.RL_ohm); z.RLon = true; }
    }
    setMode(mode);
  }

  global.DiodeLab = { state: st, update: update, graph: function () { return lastGraph; } };   // for checking from tools/

  if (global.DiodeApp && global.DiodeApp.register) {
    global.DiodeApp.register('lab', { mount: mount, show: show, redraw: function () { redraw(); ensureLoop(); } });
  }
})(window);
