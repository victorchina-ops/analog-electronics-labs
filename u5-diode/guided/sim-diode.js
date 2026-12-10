/**
 * guided/sim-diode.js - the simulator panel of the guided diode activity (window.GuidedSim).
 * Built on DiodeEngine (engine.js: every number) and DiodeVisuals (visuals.js: every drawing).
 *
 * Two modes, chosen by each step in step.sim.mode:
 *   open     the series circuit with "what is inside the diode", the model buttons, the flip button, the
 *            source slider, the I-V graph and live read-outs. Controls are locked unless the step frees
 *            them; a 'sim' step finishes only on the student's own action. A value that a step asks for
 *            is covered (meter, read-out, graph ticks) until that step is solved.
 *   compute  the drawing with the given data and no answers. Every value the student finds is added:
 *            a chip, a point on the graph, the load line once A and B are known, Q with its projections
 *            once its current and voltage are known, the LED lit once its current is known.
 *
 * step.sim:
 *   { mode: 'open' | 'compute', panel: 'series' | 'led', given: [chip text], ... }
 *   A "reveal" value is true (always covered / always shown, depending on the field), a step id (until
 *   or once that step is solved) or a list of step ids (all of them).
 *   series: cfg (DiodeEngine.solveSeries config), view 'model' | 'symbol', modelView (reveal: switch to
 *     the model view), hide { I, VD, VR, R, E, state } (covered until solved),
 *     graph { vMax, iMax, char, line, A, B, Q, threshold, slope:{after,...}, given:[{V_V,I_mA,label,low}],
 *             hideTicks:[[axis, value | 'all', until, 'line'?]], ghosts:[{after,E_V,R_ohm,label}],
 *             givenAB, keepTicks, after (the whole graph appears once solved) }
 *     open only: free { model, E, flip }, Erange [min, max, step], lineButton, check { kind: 'models' |
 *     'flip' | 'line' | 'E', E_V }
 *   led: branch (DiodeVisuals.drawLedBranch spec), lit (reveal: the LED lights), unknown (reveal: shows
 *     "?" until solved), hide { I, VR, V, R, VY } (covered until solved)
 */
(function () {
  'use strict';

  const D = window.DiodeEngine;
  const V = window.DiodeVisuals;
  const $ = (id) => document.getElementById(id);
  const esc = D.escapeHtml;
  const TOL_REL = 0.024, TOL_ABS = 0.006;          // 0.7 must not pass for 0.75
  const MODEL_BTNS = [['ideal', '1', 'אידיאלית'], ['source', '2', 'מקור מתח'], ['sourceR', '3', 'מקור ונגד']];

  let ctx = null;
  const st = { station: null, step: null, spec: null, done: {}, cfg: null, seen: {}, lineNow: false, raf: 0, phase: 0 };

  // ------------------------------------------------------------------ reveal helpers
  const solved = (r) => (r === true ? true : !r ? false : Array.isArray(r) ? r.every((id) => st.done[id]) : Boolean(st.done[r]));
  const pending = (r) => (r === true ? true : !r ? false : !solved(r));
  const hideMap = (h) => { const o = {}; Object.keys(h || {}).forEach((k) => { if (pending(h[k])) o[k] = true; }); return o; };

  // ------------------------------------------------------------------ panel
  function init(context) {
    ctx = context;
    ctx.panel.innerHTML =
      '<div class="sim-head"><span class="sim-title">הסימולטור</span><span class="sim-mode" id="sim-mode"></span></div>'
      + '<div class="dg-bar" id="dg-bar"><div class="dg-seg" id="dg-models" role="group" aria-label="המודל">'
      + MODEL_BTNS.map((m) => '<button type="button" data-model="' + m[0] + '"><b dir="ltr">' + m[1] + '</b> ' + m[2] + '</button>').join('')
      + '</div><button type="button" class="btn ghost dg-flip" id="dg-flip">⇅ הפיכת הדיודה</button></div>'
      + '<div class="canvas-wrap"><canvas id="dg-circ"></canvas></div>'
      + '<div class="sim-row" id="dg-erow"><label for="dg-e">מקור</label><input id="dg-e" class="sim-slider" type="range" dir="ltr" aria-label="מתח המקור">'
      + '<span class="t-box" dir="ltr"><span id="dg-eval"></span></span></div>'
      + '<div class="dg-linerow" id="dg-linerow"><button type="button" class="btn primary" id="dg-line">שרטטו את קו העבודה</button></div>'
      + '<div class="canvas-wrap" id="dg-graph-wrap"><canvas id="dg-graph"></canvas></div>'
      + '<div class="sim-readouts" id="dg-readouts" dir="ltr"></div>'
      + '<div class="chips" id="dg-chips" dir="ltr"></div>'
      + '<p class="sim-note" id="sim-note"></p>';

    $('dg-models').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-model]');
      if (b) setModel(b.dataset.model, true);
    });
    $('dg-flip').addEventListener('click', () => flip(true));
    $('dg-e').addEventListener('input', (e) => setE(Number(e.target.value), true));
    $('dg-line').addEventListener('click', () => drawLine(true));
    let rz = 0;
    window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(draw, 120); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  }

  // ------------------------------------------------------------------ open mode: the student's actions
  const free = (k) => Boolean(st.spec && st.spec.mode === 'open' && st.spec.free && st.spec.free[k]);
  const check = () => (st.spec && st.spec.check) || null;
  const done = () => { if (st.step && st.step.task) ctx.taskDone(st.step.task); };

  function setModel(m, fromUser) {
    if (!st.spec || st.spec.mode !== 'open') return;
    if (fromUser && !free('model')) { ctx.flash($('dg-models')); return; }
    st.cfg = Object.assign({}, st.cfg, { model: m });
    if (fromUser) st.seen[m] = true;
    draw();
    const c = check();
    if (fromUser && c && c.kind === 'models' && MODEL_BTNS.every((b) => st.seen[b[0]])) done();
  }

  function flip(fromUser) {
    if (!st.spec || st.spec.mode !== 'open') return;
    if (fromUser && !free('flip')) { ctx.flash($('dg-flip')); return; }
    st.cfg = Object.assign({}, st.cfg, { diodeReversed: !st.cfg.diodeReversed });
    draw();
    const c = check();
    if (fromUser && c && c.kind === 'flip' && st.cfg.diodeReversed) done();
  }

  function setE(v, fromUser) {
    if (!st.spec || st.spec.mode !== 'open') return;
    if (fromUser && !free('E')) { draw(); ctx.flash($('dg-erow')); return; }
    const c = check();
    let e = Math.round(v * 10) / 10;
    if (c && c.kind === 'E' && Math.abs(e - c.E_V) < 0.051) e = c.E_V;           // land exactly on the asked value
    st.cfg = Object.assign({}, st.cfg, { E_V: e });
    draw();
    if (fromUser && c && c.kind === 'E' && e === c.E_V) done();
  }

  function drawLine(fromUser) {
    if (!st.spec || !st.spec.lineButton || !fromUser) return;
    st.lineNow = true;
    draw();
    const c = check();
    if (c && c.kind === 'line') done();
  }

  // ------------------------------------------------------------------ runner interface
  function load(station, step, done_) {
    const spec = step.sim;
    if (!spec) return;
    st.station = station; st.step = step; st.spec = spec; st.done = done_ || {};
    st.cfg = spec.cfg ? Object.assign({}, spec.cfg) : null;
    st.seen = {}; st.lineNow = false;
    if (st.cfg && st.cfg.model) st.seen[st.cfg.model] = true;
    const open = spec.mode === 'open';
    $('sim-mode').textContent = open ? 'מדידה חופשית' : 'מצב חישוב';
    $('sim-mode').className = 'sim-mode ' + (open ? 'full' : 'graph');
    draw();
  }

  function stepDone(station, step, done_) {
    st.done = done_ || {};
    draw();
    if (!st.spec) return false;
    return Boolean(step.found) || JSON.stringify(st.spec).indexOf('"' + step.id + '"') >= 0;
  }

  // ------------------------------------------------------------------ drawing
  const show = (id, on) => { $(id).style.display = on ? '' : 'none'; };
  const narrow = () => (ctx.panel.clientWidth || 500) < 470;

  function draw() {
    const spec = st.spec;
    if (!spec || !V) return;
    const open = spec.mode === 'open', series = spec.panel === 'series';
    show('dg-bar', open && !spec.bare);
    show('dg-erow', open && !spec.bare);
    show('dg-linerow', open && Boolean(spec.lineButton));
    show('dg-readouts', open && !spec.bare);
    show('dg-chips', !open);
    if (series) drawSeries(); else drawLed();
    chips();
    animate();
  }

  // the dynamic solution of the circuit as it is now in the panel
  const solve = () => D.solveSeries(st.cfg);

  /** The series circuit as the step wants it: the view, what is covered, and the moving dots. */
  function drawCircuit(sol, hide) {
    const spec = st.spec, open = spec.mode === 'open';
    const view = spec.modelView ? (solved(spec.modelView) ? 'model' : 'symbol') : (spec.view || 'symbol');
    // while the state of conduction is the question, draw a neutral circuit: the reference arrow I, nothing else
    const neutral = hide.state && !sol.conducting;
    const drawn = neutral ? Object.assign({}, sol, { conducting: true, state: 'on', ID_mA: 0 }) : sol;
    V.drawSeriesCircuit($('dg-circ'), drawn, {
      view: neutral ? 'symbol' : view, meters: open && !neutral, showValues: true, hide: hide, height: narrow() ? 190 : 214,
      flowPhase: open && sol.conducting && !hide.I ? st.phase : undefined
    });
  }

  function drawSeries() {
    const spec = st.spec, open = spec.mode === 'open';
    const sol = solve();
    const hide = hideMap(spec.hide);
    drawCircuit(sol, hide);

    // the I-V graph
    const g = spec.graph;
    // the I-V graph is the forward quadrant: a reversed diode has no operating point on it
    const gOn = Boolean(g) && !(g.after && pending(g.after)) && !st.cfg.diodeReversed;
    show('dg-graph-wrap', gOn);
    if (gOn) drawGraph(g, sol, hide);

    if (open) {
      // controls
      $('dg-models').querySelectorAll('button').forEach((b) => {
        const on = b.dataset.model === st.cfg.model;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.disabled = !free('model');
      });
      $('dg-flip').disabled = !free('flip');
      $('dg-flip').classList.toggle('on', Boolean(st.cfg.diodeReversed));
      const r = spec.Erange || [0, Math.max(12, Math.ceil(st.cfg.E_V * 1.2)), 0.1];
      const s = $('dg-e');
      s.min = String(r[0]); s.max = String(r[1]); s.step = String(r[2] || 0.1);
      s.value = String(st.cfg.E_V);
      s.disabled = !free('E');
      $('dg-eval').textContent = hide.E ? 'E = ?' : 'E = ' + D.fmtV(st.cfg.E_V);
      $('dg-line').disabled = st.lineNow || solved(g && g.line);
      // read-outs: a covered value shows "?"
      const row = (n, v, cls) => '<div class="ro ' + (cls || '') + '"><span class="ro-n">' + n + '</span><span class="ro-v">' + esc(v) + '</span></div>';
      const q = (k, txt) => (hide[k] ? row(k === 'state' ? 'D' : k, '?', 'lock') : row(k === 'state' ? 'D' : k, txt));
      const stateTxt = sol.conducting ? 'ON' : 'OFF';
      $('dg-readouts').innerHTML = row('model', String(D.MODELS[sol.model].num)) + (hide.R ? row('R', '?', 'lock') : row('R', D.fmtR(sol.R_ohm)))
        + q('I', D.fmtI(sol.ID_mA)) + q('VD', D.fmtV(sol.VD_V)) + q('VR', D.fmtV(sol.VR_V)) + q('state', stateTxt);
      const locked = !(spec.free && Object.keys(spec.free).length) && !spec.lineButton;
      $('sim-note').innerHTML = Object.keys(hide).length
        ? 'מה שמסומן ב-<b dir="ltr">?</b> מחשבים קודם. הוא יופיע כאן אחרי תשובה נכונה.'
        : locked ? 'הסימולטור נעול על נתוני השאלה.' : 'שנו את מה שפתוח, והביטו במעגל, בגרף ובמדים.';
    } else {
      $('sim-note').innerHTML = 'אפור: נתונים. ירוק: מה שכבר מצאתם. כל תשובה נכונה נוספת לשרטוט.';
    }
  }

  function drawGraph(g, sol, hide) {
    const spec = st.spec, open = spec.mode === 'open';
    const P = V.palette();
    const cfg = st.cfg;
    const lineOn = g.line === true || solved(g.line) || (spec.lineButton && st.lineNow);
    const chars = g.char ? [{ cfg: { model: cfg.model, VD_V: cfg.VD_V, VD0_V: cfg.VD0_V, rd_ohm: cfg.rd_ohm } }] : [];
    const lines = [];
    (g.ghosts || []).forEach((gh) => { if (solved(gh.after)) lines.push({ E_V: gh.E_V, R_ohm: gh.R_ohm, dash: true, color: P.b, label: gh.label }); });
    if (lineOn) lines.push({ E_V: cfg.E_V, R_ohm: cfg.R_ohm });
    const ll = D.loadLine(cfg.E_V, cfg.R_ohm);
    const points = [];
    (g.given || []).forEach((p) => points.push(p.low ? { V_V: p.V_V, I_mA: p.I_mA, kind: 'dot', label: p.label, color: P.char }
      : { V_V: p.V_V, I_mA: p.I_mA, kind: 'Q', project: true, label: p.label, color: P.char }));
    if (g.A && solved(g.A)) points.push({ V_V: 0, I_mA: ll.A.I_mA, kind: 'A', label: g.givenAB ? D.fmtI(ll.A.I_mA) : 'A' });
    if (g.B && solved(g.B)) points.push({ V_V: ll.B.V_V, I_mA: 0, kind: 'B', label: g.givenAB ? D.fmtV(ll.B.V_V) : 'B' });
    // ticks: a value still asked for is never printed on an axis
    let hx = [], hy = [], allX = false, allY = false;
    if (!g.keepTicks && open) { if (hide.I) allY = true; if (hide.VD) allX = true; }
    (g.hideTicks || []).forEach((t) => {
      if (!pending(t[2]) || (t[3] === 'line' && !lineOn)) return;
      if (t[1] === 'all') { if (t[0] === 'x') allX = true; else allY = true; } else (t[0] === 'x' ? hx : hy).push(t[1]);
    });
    // Q: live in open mode (projections only when nothing about it is covered); found in compute mode
    if (g.Q === true && sol.conducting && lineOn) {
      const covered = hide.I || hide.VD;
      if (!covered || (allX && allY)) points.push({ V_V: sol.VD_V, I_mA: sol.ID_mA, kind: 'Q', project: !covered, label: 'Q' });
    } else if (Array.isArray(g.Q) && solved(g.Q)) {
      points.push({ V_V: sol.VD_V, I_mA: sol.ID_mA, kind: 'Q', project: true, label: 'Q' });
    }
    const thr = g.threshold && solved(g.threshold) ? { V_V: cfg.VD0_V, label: 'VD0' } : null;
    const slope = g.slope && solved(g.slope.after) ? { V1_V: g.slope.V1_V, I1_mA: g.slope.I1_mA, V2_V: g.slope.V2_V, I2_mA: g.slope.I2_mA } : null;
    const ticks = allX && allY ? true : { x: allX ? [] : hx, y: allY ? [] : hy };
    // one axis without numbers: hide every value a tick of that axis could have
    if (ticks !== true) { if (allX) ticks.x = niceTicks(g.vMax); if (allY) ticks.y = niceTicks(g.iMax); }
    V.drawIVGraph($('dg-graph'), { vMax_V: g.vMax, iMax_mA: g.iMax, chars: chars, lines: lines, points: points, threshold: thr, slope: slope },
      { hideTicks: ticks, height: narrow() ? 220 : 250, compact: narrow() });
  }

  /** Every multiple of the possible tick steps up to max: what to hide when one whole axis must carry no numbers. */
  function niceTicks(max) {
    const out = [];
    [0.01, 0.02, 0.025, 0.05].forEach((base) => {
      for (let p = 1; p <= 1000; p *= 10) {
        const s = base * p;
        for (let i = 1; i * s <= max * 1.25 + 1e-9 && i < 200; i++) out.push(Math.round(i * s * 1e6) / 1e6);
      }
    });
    return out;
  }

  function drawLed() {
    const spec = st.spec, b = spec.branch;
    const litNow = spec.lit === true || solved(spec.lit);
    const hide = hideMap(spec.hide);
    let data = b, opts = { showValues: true, meters: true, hide: hide };
    if (!litNow && b.kind !== 'collector') {
      // not found yet: drawn unlit whatever its data, with the feed voltage written as text, no meters
      const sgn = (v) => (v > 0 ? '+' : '') + D.fmtV(v);
      if (b.kind === 'pair') data = Object.assign({}, b, { Vo_V: 0, label: 'Vo = ' + sgn(b.Vo_V) });
      else if (b.kind === 'switch') { data = Object.assign({}, b, { V_V: 0, label: '+' + D.cV(b.V_V) }); opts.hide = Object.assign({}, hide, { V: true }); }
      else data = Object.assign({}, b, { V_V: 0, label: hide.V ? 'Vo' : (b.label || 'Vo') + ' = ' + D.fmtV(b.V_V) });
      if (b.kind !== 'switch' && hide.V) opts.hide = Object.assign({}, hide, { V: true });
      opts.meters = false;
    }
    const h = b.kind === 'switch' || b.kind === 'collector' ? (narrow() ? 270 : 290) : b.kind === 'pair' ? (narrow() ? 220 : 236) : (narrow() ? 210 : 226);
    opts.height = h;
    V.drawLedBranch($('dg-circ'), data, opts);
    show('dg-graph-wrap', false);
    const unknown = spec.unknown && pending(spec.unknown);
    $('sim-note').innerHTML = unknown
      ? 'מצב הנורית מוסתר עד שתענו. אפור: נתונים. ירוק: מה שכבר מצאתם.'
      : 'אפור: נתונים. ירוק: מה שכבר מצאתם. הנורית נדלקת כשמוצאים את הזרם שלה.';
  }

  function chips() {
    const spec = st.spec;
    if (spec.mode === 'open') { $('dg-chips').innerHTML = ''; return; }
    let html = (spec.given || []).map((t) => '<span class="chip">' + esc(t) + '</span>').join('');
    // found values of this station (of this part of it, when the station has parts)
    st.station.steps.forEach((sp) => {
      if (sp.found && st.done[sp.id] && (spec.part === undefined || (sp.sim && sp.sim.part === spec.part))) html += '<span class="chip found">' + esc(sp.found) + '</span>';
    });
    if (spec.unknown && pending(spec.unknown)) html += '<span class="chip">LED: ?</span>';
    $('dg-chips').innerHTML = html;
  }

  // the moving dots of the current, in open mode only (and not for people who asked for less motion)
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function animate() {
    const want = !reduced && st.spec && st.spec.mode === 'open' && st.spec.panel === 'series' && st.cfg && solve().conducting && !hideMap(st.spec.hide).I;
    if (want && !st.raf) {
      let last = 0;
      const tick = (t) => {
        if (!(st.spec && st.spec.mode === 'open')) { st.raf = 0; return; }
        if (t - last > 60) {
          last = t;
          st.phase = (st.phase + 0.02) % 1;
          const sol = solve(), hide = hideMap(st.spec.hide);
          if (!sol.conducting || hide.I) { st.raf = 0; return; }
          drawCircuit(sol, hide);
        }
        st.raf = requestAnimationFrame(tick);
      };
      st.raf = requestAnimationFrame(tick);
    }
  }

  // ------------------------------------------------------------------ answers
  function validate(step, value) {
    const traps = (step.traps || []).map((t) => ({ value: t.val, msgHe: t.msgHtml }));
    const r = D.validateAnswer(step.expected, value, { traps: traps, tolRel: TOL_REL, tolAbs: TOL_ABS });
    if (r.status === 'correct') return { status: 'correct', feedbackHe: 'נכון: ' + D.L(D.smart(step.expected) + ' ' + step.unit) + '.' };
    return { status: 'wrong', feedbackHe: r.feedbackHe };
  }

  /** For tools/smoke_test.py: perform the task of a 'sim' step the way a student would. */
  function autoTask(step) {
    const c = step.sim && step.sim.check;
    if (!c) return;
    if (c.kind === 'models') {
      MODEL_BTNS.forEach((m) => { if (!st.seen[m[0]]) $('dg-models').querySelector('[data-model="' + m[0] + '"]').click(); });
    } else if (c.kind === 'flip') $('dg-flip').click();
    else if (c.kind === 'line') $('dg-line').click();
    else if (c.kind === 'E') { const s = $('dg-e'); s.value = String(c.E_V); s.dispatchEvent(new Event('input', { bubbles: true })); }
  }

  window.GuidedSim = { L: D.L, escapeHtml: D.escapeHtml, init, load, stepDone, validate, autoTask };
})();
