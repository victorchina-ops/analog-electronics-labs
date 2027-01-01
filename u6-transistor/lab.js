/**
 * lab.js - the live lab of the U6 transistor site: BjtApp.register('lab', { mount, show({ mode, cfg }), redraw }).
 *
 * One table (MODES) describes the three circuits: their sliders, options, presets and missions. Everything else is shared:
 * any change solves the circuit again with BjtEngine and redraws the circuit, the graph, the readouts and the solution.
 */
(function (global) {
  'use strict';
  const E = global.BjtEngine, L = E.L, T = E.T, esc = E.escapeHtml;
  const V = function () { return global.BjtVisuals; };
  const KO = 1000;
  // a slider: [cfg key, symbol, unit, factor to the cfg unit, min, max, step]
  const VCC = ['VCC_V', 'VCC', 'V', 1, 3, 18, 0.5], BETA = ['beta', 'β', '', 1, 20, 300, 10], RC = ['RC_ohm', 'RC', 'kΩ', KO, 0.5, 12, 0.1];
  const near = function (a, b, t) { return Math.abs(a - b) <= t; };
  const MODES = {
    bias: {
      he: 'נקודת עבודה', lead: 'משנים רכיב ורואים לאן הנקודה ' + T('Q') + ' זזה.',
      fields: [VCC, ['RB_ohm', 'RB', 'kΩ', KO, 40, 1000, 1], RC, BETA],
      options: [{ key: 'VD_V', he: 'דיודה אחרי הספק', on: 0.7 }],
      start: { VCC_V: 12, RB_ohm: 452e3, RC_ohm: 2000, beta: 100 },
      presets: [['מצב פעיל', { VCC_V: 12, RB_ohm: 452e3, RC_ohm: 2000, beta: 100 }], ['רוויה', { VCC_V: 12, RB_ohm: 113e3, RC_ohm: 2000, beta: 100 }], ['קרוב לקיטעון', { VCC_V: 12, RB_ohm: 1000e3, RC_ohm: 2000, beta: 50 }], ['עם דיודה', { VCC_V: 9, VD_V: 0.7, RB_ohm: 190e3, RC_ohm: 1000, beta: 100 }]],
      missions: [
        ['הביאו את ' + T('Q') + ' לאמצע הקו: ' + L('VCE') + ' שווה לחצי ממתח הספק.', function (s) { return s.state === 'active' && near(s.VCE_V, (s.VCC_V - s.VD_V) / 2, 0.15); }],
        ['שנו רק את ' + T('RC') + ', והכניסו את הטרנזיסטור לרוויה.', function (s, st) { return s.state === 'sat' && s.RB_ohm === st.RB_ohm && s.beta === st.beta && s.VCC_V === st.VCC_V; }],
        ['קבעו ' + L('IC = 4mA') + ' ו-' + L('VCE = 7V') + '. חשבו קודם את הנגדים במחברת.', function (s) { return s.state === 'active' && near(s.IC_mA, 4, 0.06) && near(s.VCE_V, 7, 0.15); }]
      ]
    },
    switch: {
      he: 'מתג ונורית', lead: 'הכניסה סוגרת ופותחת את המתג. הנורית מאירה לפי הזרם.',
      fields: [['Vi_V', 'Vi', 'V', 1, 0, 5, 0.1], ['RB_ohm', 'RB', 'kΩ', KO, 2, 300, 1], ['RC_ohm', 'R', 'Ω', 1, 100, 2000, 10], ['VCC_V', 'VCC', 'V', 1, 3, 15, 0.5], BETA],
      options: [{ key: 'VLED_V', he: 'נורית בענף הקולט, ' + L('2V'), on: 2 }],
      start: { VCC_V: 9, VLED_V: 2, RC_ohm: 680, Vi_V: 5, RB_ohm: 22e3, beta: 100 }, vo: true,
      presets: [['דולקת', { VCC_V: 9, VLED_V: 2, RC_ohm: 680, Vi_V: 5, RB_ohm: 22e3, beta: 100 }], ['כבויה', { VCC_V: 9, VLED_V: 2, RC_ohm: 680, Vi_V: 0, RB_ohm: 22e3, beta: 100 }], ['בסיס חלש מדי', { VCC_V: 9, VLED_V: 2, RC_ohm: 680, Vi_V: 5, RB_ohm: 120e3, beta: 100 }], ['מהפך בלי נורית', { VCC_V: 6, RC_ohm: 580, Vi_V: 5, RB_ohm: 43e3, beta: 150 }]],
      missions: [
        ['כבו את הנורית. מאיזה מתח כניסה ומטה אין זרם?', function (s) { return s.state === 'off'; }],
        ['מצאו את ' + T('RB') + ' הגדול ביותר שעדיין משאיר רוויה.', function (s) { return s.state === 'sat' && s.demand_mA < 1.04 * s.ICmax_mA; }],
        ['תכננו נורית עם זרם של ' + L('20mA') + ' ברוויה.', function (s) { return s.VLED_V > 0 && s.state === 'sat' && near(s.IC_mA, 20, 0.3); }]
      ]
    },
    re: {
      he: 'נגד באמיטר ושני נגדים בבסיס', lead: 'שתי תוספות שחוזרות בשאלות של מגבר. מסמנים איזו מהן נמצאת במעגל.',
      fields: [VCC, ['RB_ohm', 'RB', 'kΩ', KO, 40, 1200, 1], ['R2_ohm', 'R2', 'kΩ', KO, 5, 400, 1], RC, ['RE_ohm', 'RE', 'Ω', 1, 100, 2000, 50], BETA],
      options: [{ key: 'RE_ohm', he: 'נגד באמיטר, ' + T('RE'), on: 1000 }, { key: 'R2_ohm', he: 'נגד שני בבסיס, ' + T('R2'), on: 100e3 }],
      start: { VCC_V: 12, RB_ohm: 465e3, RC_ohm: 2000, RE_ohm: 1000, beta: 100 },
      presets: [['נגד באמיטר', { VCC_V: 12, RB_ohm: 465e3, RC_ohm: 2000, RE_ohm: 1000, beta: 100 }], ['שני נגדים בבסיס', { VCC_V: 9, RB_ohm: 83e3, R2_ohm: 14e3, RC_ohm: 1500, beta: 60 }], ['שתי התוספות יחד', { VCC_V: 12, RB_ohm: 90e3, R2_ohm: 20e3, RC_ohm: 3000, RE_ohm: 1000, beta: 100 }]],
      missions: [
        ['עם נגד באמיטר: הגדילו את ' + L('β') + ' פי שניים. זרם הקולט לא מוכפל. נסו להסביר למה.', function (s, st) { return s.RE_ohm > 0 && s.beta >= 2 * st.beta; }],
        ['בשני נגדים, בלי ' + T('RE') + ': הקטינו את ' + T('R2') + ' עד שהטרנזיסטור בקיטעון.', function (s) { return s.R2_ohm > 0 && !s.RE_ohm && s.state === 'off'; }]
      ]
    }
  };
  const KEYS = Object.keys(MODES);

  let root = null, mode = 'bias', hide = false;
  const st = {}, done = {};
  KEYS.forEach(function (k) { st[k] = Object.assign({}, MODES[k].start); done[k] = {}; });
  const $ = function (s) { return root.querySelector(s); };
  const IMAX = [3, 6, 12, 20, 30, 50, 100, 200];

  function mount(el) {
    root = el;
    root.classList.add('lab-root');
    root.innerHTML =
      '<div class="card lab-top"><div class="lab-top-text"><h2>מעבדת הטרנזיסטור</h2><p class="lab-lead"></p></div>' +
        '<div class="segmented lab-modes">' + KEYS.map(function (k) { return '<button type="button" class="seg-btn" data-mode="' + k + '">' + MODES[k].he + '</button>'; }).join('') + '</div></div>' +
      '<div class="lab-presets"></div>' +
      '<div class="lab-grid"><div class="card lab-ctl"><div class="lab-fields"></div><div class="lab-toggles"></div>' +
        '<label class="check-label lab-hide"><input type="checkbox"> <span>הסתירו את התוצאות, וחשבו קודם במחברת</span></label></div>' +
      '<div class="lab-main"><div class="lab-live"><div class="card lab-panel"><strong>המעגל</strong><div class="lab-circuit"></div></div><div class="card lab-panel"><strong>קו העבודה והנקודה ' + T('Q') + '</strong><div class="lab-graph"></div><p class="lab-tip">כתום: רוויה. ירוק: מצב פעיל. אפור: קיטעון.</p></div></div>' +
        '<div class="lab-readouts" aria-live="polite"></div><div class="card lab-missions"></div><details class="card lab-sol"><summary>הפתרון המלא של המעגל, שלב אחרי שלב</summary><div class="lab-steps"></div></details></div></div>';
    root.querySelectorAll('[data-mode]').forEach(function (b) { b.addEventListener('click', function () { setMode(b.dataset.mode); }); });
    $('.lab-hide input').addEventListener('change', function (e) { hide = e.target.checked; update(); });
    setMode(mode);
  }

  function setMode(k) {
    if (!MODES[k]) k = 'bias';
    mode = k;
    const M = MODES[k];
    root.querySelectorAll('[data-mode]').forEach(function (b) { b.classList.toggle('active', b.dataset.mode === k); });
    $('.lab-lead').innerHTML = M.lead;
    const pr = $('.lab-presets');
    pr.innerHTML = '<span class="lab-presets-lbl">התחילו מ:</span>' + M.presets.map(function (p, i) { return '<button type="button" class="btn btn-sm" data-p="' + i + '">' + p[0] + '</button>'; }).join('');
    pr.querySelectorAll('[data-p]').forEach(function (b) { b.addEventListener('click', function () { st[mode] = Object.assign({}, M.presets[b.dataset.p][1]); controls(); update(); }); });
    controls();
    update();
  }

  /** The sliders and options of the current mode, from its state. A slider's value can also be typed. */
  function controls() {
    const M = MODES[mode], c = st[mode], host = $('.lab-fields'), opts = $('.lab-toggles');
    const optional = M.options.map(function (o) { return o.key; });
    host.innerHTML = M.fields.filter(function (f) { return optional.indexOf(f[0]) < 0 || c[f[0]]; }).map(function (f) {
      const v = E.fmtNum(c[f[0]] / f[3], 2), sym = f[0] === 'RB_ohm' && c.R2_ohm ? 'R1' : f[1];
      return '<div class="lab-field" data-key="' + f[0] + '"><div class="lab-field-top"><bdi dir="ltr" class="lab-sym">' + sym + '</bdi><span dir="ltr"><input type="number" class="input-box lab-num" step="any" value="' + v + '" aria-label="' + sym + '"> <b>' + esc(f[2]) + '</b></span></div>' +
        '<input type="range" min="' + f[4] + '" max="' + f[5] + '" step="' + f[6] + '" value="' + v + '" aria-label="' + sym + '"></div>';
    }).join('');
    host.querySelectorAll('.lab-field').forEach(function (w) {
      const f = M.fields.filter(function (x) { return x[0] === w.dataset.key; })[0], n = w.querySelector('.lab-num'), r = w.querySelector('[type=range]');
      r.addEventListener('input', function () { n.value = r.value; st[mode][f[0]] = Number(r.value) * f[3]; update(); });
      n.addEventListener('change', function () {
        const v = E.parseNumber(n.value), low = f[0] === 'Vi_V' ? 0 : f[4] / 10;
        if (!Number.isFinite(v) || v < low || v > f[5] * 10) { n.value = E.fmtNum(st[mode][f[0]] / f[3], 2); return; }
        r.value = v; st[mode][f[0]] = v * f[3]; update();
      });
    });
    opts.innerHTML = M.options.map(function (o, i) { return '<label class="check-label"><input type="checkbox" data-o="' + i + '"' + (c[o.key] ? ' checked' : '') + '> <span>' + o.he + '</span></label>'; }).join('');
    opts.querySelectorAll('[data-o]').forEach(function (b) {
      b.addEventListener('change', function () { const o = M.options[b.dataset.o]; if (b.checked) st[mode][o.key] = o.on; else delete st[mode][o.key]; controls(); update(); });
    });
  }

  function update() {
    const M = MODES[mode], c = st[mode], s = E.solve(c), ll = E.loadLine(c);
    const keys = ['IB', 'IC'].concat(c.RE_ohm ? ['VE'] : [], M.vo ? ['Vo'] : ['VCE']);
    const o = { live: true, vo: M.vo, show: keys };
    if (hide) { o.show = []; o.ask = keys.filter(function (k) { return k !== 'Vo'; }); o.live = false; }
    $('.lab-circuit').innerHTML = V().fromCfg(c, o);
    const A = ll.A.I_mA, iMax = IMAX.filter(function (x) { return x >= A * 1.08; })[0] || A * 1.2, vMax = s.VCC_V <= 6 ? 7 : s.VCC_V <= 12 ? 14 : 20;
    $('.lab-graph').innerHTML = ll.B.V_V > 0 ? V().graphOf(c, Object.assign({ vMax: vMax, iMax: iMax, zones: true }, hide ? { Q: null, on: undefined, noOwn: true } : s.state === 'off' ? { Q: { V: ll.B.V_V, I: 0 } } : {})) : '';
    const R = [['IB', E.cI(s.IB_mA), '--vz-b'], ['β · IB', E.cI(s.demand_mA), '--vz-b'], ['ICmax', E.cI(s.ICmax_mA), '--vz-src'], ['IC', E.cI(s.IC_mA), '--vz-c'], ['VCE', E.cV(s.VCE_V), '--vz-q']].concat(c.RE_ohm ? [['IE', E.cI(s.IE_mA), '--vz-e'], ['VE', E.cV(s.VE_V), '--vz-e']] : []);
    $('.lab-readouts').innerHTML = R.map(function (r) { return '<div class="stat-chip" style="border-top-color:var(' + r[2] + ')"><div class="stat-lbl"><bdi dir="ltr">' + esc(r[0]) + '</bdi></div><div class="stat-val" dir="ltr" style="color:var(' + r[2] + ')">' + (hide ? '?' : esc(r[1])) + '</div></div>'; }).join('') +
      '<div class="stat-chip lab-state"><div class="stat-lbl">המצב</div><div class="stat-val" dir="rtl">' + (hide ? '?' : E.STATES[s.state].nameHe) + '</div></div>';
    M.missions.forEach(function (m, i) { if (m[1](s, M.start)) done[mode][i] = true; });
    $('.lab-missions').innerHTML = '<strong>משימות</strong><ol>' + M.missions.map(function (m, i) { return '<li class="' + (done[mode][i] ? 'is-done' : '') + '">' + m[0] + (done[mode][i] ? ' <b>✓ הצלחתם</b>' : '') + '</li>'; }).join('') + '</ol>';
    $('.lab-steps').innerHTML = hide ? '<p>התוצאות מוסתרות. בטלו את הסימון כדי לראות את הפתרון.</p>' : solution(c, s).map(function (b, i) {
      return '<div class="lab-step"><div class="lab-step-title"><span>' + (i + 1) + '</span> ' + b.titleHe + '</div><div class="math-block" dir="ltr">' + b.lines.map(esc).join('<br>') + '</div>' + (b.noteHe ? '<p>' + b.noteHe + '</p>' : '') + '</div>';
    }).join('');
  }
  /** The written solution. With both additions together the base is first replaced by one source and one resistor. */
  function solution(c, s) {
    if (!(c.R2_ohm && c.RE_ohm) || s.state === 'off') return E.deriveAll(c);
    const k = c.R2_ohm / (c.RB_ohm + c.R2_ohm), Vt = c.VCC_V * k, Rt = c.RB_ohm * k, eq = Object.assign({}, c, { Vi_V: Vt, RB_ohm: Rt });
    delete eq.R2_ohm;
    const d = E.deriveAll(eq);
    d[0].lines[0] = 'IB = (Vt - VBE) / (Rt + (β + 1) · RE)';
    return [{ titleHe: 'משפט תבנין בבסיס', lines: ['Vt = VCC · R2 / (R1 + R2) = ' + E.fmtV(Vt), 'Rt = R1 · R2 / (R1 + R2) = ' + E.fmtR(Rt)], noteHe: 'שני הנגדים והספק מוחלפים במקור אחד ובנגד אחד. את הדרך הזאת לומדים במפגש על תבנין.' }].concat(d);
  }

  global.BjtApp.register('lab', {
    mount: mount,
    show: function (p) {
      if (!p || !p.mode) return;
      if (p.cfg && MODES[p.mode]) { const c = {}; Object.keys(p.cfg).forEach(function (k) { if (p.cfg[k] !== undefined) c[k] = p.cfg[k]; }); st[p.mode] = c; }
      setMode(p.mode);
    },
    redraw: function () {}
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { MODES: MODES };
})(typeof window !== 'undefined' ? window : globalThis);
