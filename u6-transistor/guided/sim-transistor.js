/**
 * guided/sim-transistor.js - the panel of the guided transistor activity (window.GuidedSim).
 * Built on BjtEngine (every number) and BjtVisuals (every drawing, as SVG strings).
 *
 * step.sim:
 *   { mode: 'open' | 'compute', fig: 'circuit' (default) | 'tap' | 'symbol' | 'inside' | 'pulse', given: [chip text], note: html,
 *     cfg      an engine circuit
 *     vals     { IB: reveal, RB: reveal, ... } what is written on the drawing. true: always; a step id (or a list): "?" until
 *              it is solved and its value after that. A component that is not listed is written as given
 *     plain    [keys] only the name, without a value      loop: 'b' | 'c' | 'both'      vo: bool
 *     live     moving current, lit LED, the number of the state (a reveal)
 *     graph    { after, line, A, B, Q: reveals; vMax, iMax, step, noX, noY: hide the axis numbers until this reveal }
 *     free     { RB: [min, max, step], ... } sliders (open mode); check: function (solution, cfg) -> true when the task is done
 *     auto     { RB: value } what tools/smoke_test.py sets to perform the task }
 */
(function () {
  'use strict';
  const E = window.BjtEngine, V = window.BjtVisuals;
  const $ = (id) => document.getElementById(id);
  const TOL_REL = 0.024, TOL_ABS = 0.006;
  const KEYS = { RB: ['RB_ohm', (v) => E.cR(v)], RC: ['RC_ohm', (v) => E.cR(v)], VCC: ['VCC_V', (v) => E.cV(v)], Vi: ['Vi_V', (v) => E.cV(v)], IB: ['tap', (v) => E.cI(v)] };
  let ctx = null;
  const st = { station: null, step: null, spec: null, done: {}, cfg: null, finished: false };

  const solved = (r) => (r === true ? true : !r ? false : Array.isArray(r) ? r.every((id) => st.done[id]) : Boolean(st.done[r]));

  function init(context) {
    ctx = context;
    ctx.panel.innerHTML = '<div class="sim-head"><span class="sim-title">הסימולטור</span><span class="sim-mode" id="sim-mode"></span></div>'
      + '<div class="tg-fig" id="tg-fig"></div><div class="tg-state" id="tg-state"></div><div class="tg-sliders" id="tg-sliders"></div><div class="tg-fig" id="tg-graph"></div>'
      + '<div class="chips" id="tg-chips" dir="ltr"></div><p class="sim-note" id="sim-note"></p>';
    $('tg-sliders').addEventListener('input', (e) => {
      const k = e.target.dataset.k; if (!k) return;
      st.cfg = Object.assign({}, st.cfg, { [KEYS[k][0]]: Number(e.target.value) });
      draw(true);
      test();
    });
  }
  function test() {
    const sp = st.spec;
    if (!sp || !sp.check || st.finished) return;
    if (sp.check(sp.fig === 'tap' ? null : E.solve(st.cfg), st.cfg)) { st.finished = true; ctx.taskDone(st.step.task); }
  }
  function load(station, step, done) {
    if (!step.sim) return;
    Object.assign(st, { station, step, spec: step.sim, done: done || {}, cfg: Object.assign({}, step.sim.cfg), finished: false });
    const open = st.spec.mode === 'open';
    $('sim-mode').textContent = open ? 'ניסוי חופשי' : 'מצב חישוב';
    $('sim-mode').className = 'sim-mode ' + (open ? 'full' : 'graph');
    const free = (open && st.spec.free) || {};
    $('tg-sliders').innerHTML = Object.keys(free).map((k) => '<label class="tg-row"><b>' + k + '</b><input type="range" data-k="' + k + '" aria-label="' + k + '" min="' + free[k][0] + '" max="' + free[k][1] + '" step="' + free[k][2] + '" value="' + st.cfg[KEYS[k][0]] + '"><output data-o="' + k + '"></output></label>').join('');
    draw();
  }
  function stepDone(station, step, done) {
    st.done = done || {};
    draw();
    return Boolean(step.found) || JSON.stringify(st.spec || {}).indexOf('"' + step.id + '"') >= 0;
  }

  function circuitHtml(sp, cfg) {
    const vals = sp.vals || {}, show = [], ask = [], c = {};
    Object.keys(vals).forEach((k) => { if (vals[k] === true) { show.push(k); c[k] = 'given'; } else if (solved(vals[k])) { show.push(k); c[k] = 'found'; } else ask.push(k); });
    return V.fromCfg(cfg, { show, ask, c, plain: sp.plain, loop: sp.loop, vo: sp.vo, live: solved(sp.live) });
  }
  function draw() {
    const sp = st.spec; if (!sp) return;
    const cfg = st.cfg, open = sp.mode === 'open';
    let fig = '', state = '', graph = '';
    if (sp.fig === 'tap') {
      const k = Math.min(1, cfg.tap / 0.06), key = cfg.tap <= 0 ? 'off' : k >= 1 ? 'sat' : 'active';
      fig = V.tap(k); state = '(' + E.STATES[key].num + ') ' + E.STATES[key].nameHe;
    } else if (sp.fig === 'symbol') {
      const o = {}; Object.keys(sp.sym).forEach((k) => { const v = sp.sym[k]; o[k] = Array.isArray(v) ? { t: k + ' = ' + (solved(v[1]) ? v[0] : '?'), c: solved(v[1]) ? 'found' : 'ask' } : k + ' = ' + v; });
      fig = V.symbol(o);
    } else if (sp.fig === 'inside') fig = V.inside(sp.inside);
    else if (sp.fig === 'pulse') fig = V.pulse(Object.assign({}, sp.pulse, solved(sp.pulse.after) ? { vo: true } : { emptyVo: true }));
    else {
      fig = circuitHtml(sp, cfg);
      const s = E.solve(cfg);
      if (solved(sp.live)) state = '(' + s.stateNum + ') ' + E.STATES[s.state].nameHe;
      const g = sp.graph;
      if (g && (g.after === undefined || solved(g.after))) {
        const ll = E.loadLine(cfg);
        graph = V.graphOf(cfg, { vMax: g.vMax, iMax: g.iMax, step: g.step, noOwn: !solved(g.Q), on: solved(g.Q) ? undefined : -1,
          line: solved(g.line) ? { V: ll.B.V_V, I: ll.A.I_mA } : null, A: solved(g.A), B: solved(g.B), zones: g.zones,
          Q: solved(g.Q) ? { V: s.VCE_V, I: s.IC_mA, proj: true } : null,
          ghosts: (g.ghosts || []).map((c) => { const z = E.loadLine(c); return { V: z.B.V_V, I: z.A.I_mA }; }) });
        if (solved(g.Q)) graph = V.graphOf(cfg, { vMax: g.vMax, iMax: g.iMax, step: g.step, zones: g.zones, line: solved(g.line) ? { V: ll.B.V_V, I: ll.A.I_mA } : null, A: solved(g.A), B: solved(g.B),
          ghosts: (g.ghosts || []).map((c) => { const z = E.loadLine(c); return { V: z.B.V_V, I: z.A.I_mA }; }) });
      }
    }
    $('tg-fig').innerHTML = fig; $('tg-graph').innerHTML = graph; $('tg-state').textContent = state;
    ctx.panel.querySelectorAll('output[data-o]').forEach((o) => { o.textContent = KEYS[o.dataset.o][1](cfg[KEYS[o.dataset.o][0]]); });
    let chips = (sp.given || []).map((t) => '<span class="chip">' + E.escapeHtml(t) + '</span>').join('');
    if (!open) st.station.steps.forEach((x) => { if (x.found && st.done[x.id] && (sp.part === undefined || x.part === sp.part)) chips += '<span class="chip found">' + E.escapeHtml(x.found) + '</span>'; });
    $('tg-chips').innerHTML = chips;
    $('sim-note').innerHTML = sp.note || (open ? 'הזיזו את מה שפתוח, והביטו במעגל ובגרף.' : 'תכלת: חוג הבסיס. אדום: חוג הקולט. ירוק: מה שכבר מצאתם. כתום: מה שמחפשים.');
  }

  function validate(step, value) {
    const r = E.validateAnswer(step.expected, value, { traps: (step.traps || []).map((t) => ({ value: t.val, msgHe: t.msgHtml })), tolRel: step.tolRel || TOL_REL, tolAbs: TOL_ABS });
    if (r.status === 'correct') return { status: 'correct', feedbackHe: 'נכון: ' + E.L(E.smart(step.expected) + (step.unit ? ' ' + step.unit : '')) + '.' };
    return { status: 'wrong', feedbackHe: r.feedbackHe };
  }
  /** For tools/smoke_test.py: perform the task of a 'sim' step the way a student would. */
  function autoTask(step) {
    const a = (step.sim && step.sim.auto) || {};
    Object.keys(a).forEach((k) => { const i = ctx.panel.querySelector('input[data-k="' + k + '"]'); i.value = String(a[k]); i.dispatchEvent(new Event('input', { bubbles: true })); });
  }
  window.GuidedSim = { L: E.L, escapeHtml: E.escapeHtml, init, load, stepDone, validate, autoTask };
})();
