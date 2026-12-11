/**
 * workshop.js - the exercise workshop tab of the U5 diode lab.
 *
 * Four views (DiodeApp payload { view, id }):
 *   drill    - rapid multiple choice: which model / formula, and is it conducting
 *   curated  - every exercise of meetings 21 and 22 (DiodeExercises.EXERCISES) with step-by-step checking
 *   random   - a fresh exercise of a chosen family, in the same player
 *   custom   - the homework checker: the student's own values, the full worked solution and the figure
 * A side column with units, the "V / kΩ = mA" shortcut, a tiny converter and the solving order.
 *
 * All numbers come from DiodeEngine through DiodeExercises; drawings from DiodeVisuals (guarded).
 */
(function (global) {
  'use strict';

  const E = global.DiodeEngine;
  const X = global.DiodeExercises;
  const C = global.DiodeContent;
  const L = E.L, T = E.T, esc = E.escapeHtml;

  const VIEWS = [
    { key: 'drill', icon: '🎯', he: 'אימון מהיר' },
    { key: 'curated', icon: '📋', he: 'תרגילי היחידה' },
    { key: 'random', icon: '🎲', he: 'מחולל אקראי' },
    { key: 'custom', icon: '🔍', he: 'בודק שיעורי בית' }
  ];
  const LEVELS = ['א', 'ב', 'ג'];

  let root = null;
  const st = {
    view: 'curated',
    currentId: null,
    filters: { lesson: 'all', topic: 'all', level: 'all' },
    solved: {},
    randomFam: 'surprise',
    randomEx: null,
    customFam: 'models',
    drill: { mode: 'mix', streak: 0, best: 0, right: 0, total: 0, item: null, step: 0, clean: true }
  };
  const figures = [];          // [{ canvas, fig }]

  function app() { return global.DiodeApp; }
  function store() { return app() && app().store ? app().store : { get: function (k, d) { return d; }, set: function () {} }; }
  function $(sel, el) { return (el || root).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || root).querySelectorAll(sel)); }
  function para(html) { return String(html).split('\n').map(function (p) { return '<p>' + p + '</p>'; }).join(''); }

  // -----------------------------------------------------------------------------------------------
  // Figures
  // -----------------------------------------------------------------------------------------------
  function figHtml(fig, cls) {
    return '<div class="ws-fig ' + (cls || '') + (fig.small ? ' ws-fig-small' : '') + '"><canvas></canvas><div class="ws-fig-fallback" hidden>השרטוט נטען...</div></div>';
  }

  /** Registers every canvas inside host with the figure specs in order, then draws them. */
  function bindFigures(host, figs) {
    const canvases = $$('.ws-fig canvas', host);
    canvases.forEach(function (c, i) { if (figs[i]) figures.push({ canvas: c, fig: figs[i] }); });
    global.requestAnimationFrame(function () { canvases.forEach(drawCanvas); });
  }

  function drawCanvas(canvas) {
    const rec = figures.filter(function (r) { return r.canvas === canvas; })[0];
    if (!rec || !canvas.isConnected || canvas.offsetParent === null) return;
    const V = global.DiodeVisuals, f = rec.fig;
    const fb = canvas.parentElement.querySelector('.ws-fig-fallback');
    if (!V || typeof V[f.fn] !== 'function') { canvas.hidden = true; if (fb) fb.hidden = false; return; }
    canvas.hidden = false; if (fb) fb.hidden = true;
    try {
      if (f.fn === 'drawSeriesCircuit') {
        // "is it conducting?" is the question: draw no current arrow (see tools/REQUESTS.md)
        const sol = E.solveSeries(f.cfg);
        V.drawSeriesCircuit(canvas, f.noState ? Object.assign({}, sol, { conducting: false, I_mA: 0, ID_mA: 0 }) : sol, f.opts);
      }
      else if (f.fn === 'drawZenerCircuit') V.drawZenerCircuit(canvas, E.solveZener(f.cfg), f.opts);
      else if (f.fn === 'drawModelInside') V.drawModelInside(canvas, f.cfg, f.opts);
      else V[f.fn](canvas, f.spec, f.opts);
    } catch (err) {
      if (global.console) global.console.error('[workshop figure]', f.fn, err);
    }
  }

  function redrawAll() {
    for (let i = figures.length - 1; i >= 0; i--) if (!figures[i].canvas.isConnected) figures.splice(i, 1);
    figures.forEach(function (r) { drawCanvas(r.canvas); });
  }

  // -----------------------------------------------------------------------------------------------
  // Solutions
  // -----------------------------------------------------------------------------------------------
  function blocksHtml(blocks) {
    return (blocks || []).map(function (b) {
      return '<div class="ws-sol-block">' + (b.titleHe ? '<div class="ws-sol-title">' + esc(b.titleHe) + '</div>' : '') +
        '<div class="math-block ws-math" dir="ltr">' + b.lines.map(esc).join('<br>') + '</div>' +
        (b.noteHe ? '<div class="ws-sol-note">' + b.noteHe + '</div>' : '') + '</div>';
    }).join('');
  }

  function answerText(part) {
    if (part.kind === 'num') return L(E.smart(part.expected) + ' ' + part.unit);
    if (part.kind === 'mc') return part.options.filter(function (o) { return o.correct; })[0].textHe;
    return '';
  }

  /** Sends the exercise's circuit to the live lab; an LED branch takes the kind of its own figure. */
  function goLab(ex) {
    if (!ex.lab || !app()) return;
    const payload = { mode: ex.lab.mode, cfg: Object.assign({}, ex.lab.cfg) };
    if (ex.lab.model) payload.model = ex.lab.model;
    if (payload.mode === 'led' && !payload.cfg.kind) {
      const f = (ex.figures || []).filter(function (g) { return g.fn === 'drawLedBranch'; })[0];
      if (f && ['output', 'pair', 'switch', 'loop'].indexOf(f.spec.kind) >= 0) payload.cfg.kind = f.spec.kind;
    }
    app().go('lab', payload);
  }

  // -----------------------------------------------------------------------------------------------
  // Scoring and recording (BUILD_NOTES section 10). Every call is guarded: the tab works without track.js.
  // -----------------------------------------------------------------------------------------------
  const S = X.scoring;
  function TR() { const t = global.DiodeTrack; return t && typeof t.declare === 'function' ? t : null; }
  function tcall(name, args) {
    const t = TR();
    if (!t || typeof t[name] !== 'function') return undefined;
    try { return t[name].apply(t, args || []); } catch (err) { if (global.console) global.console.error('[workshop track] ' + name, err); return undefined; }
  }
  function student() { const s = tcall('student'); return s && typeof s === 'object' ? s : null; }
  function signedIn() { return Boolean(student()); }
  function studentKey() { const s = student(); return s ? String(s.phone || s.name || 'student') : ''; }
  function trackGet(id) { const g = tcall('get', [id]); return g && typeof g === 'object' ? g : null; }
  function plain(html) { return String(html == null ? '' : html).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim(); }
  function expectedPlain(p) { return p.kind === 'num' ? E.smart(p.expected) + ' ' + p.unit : plain(answerText(p)); }
  function ptsWord(n) { return n + " נק'"; }

  let declared = false;
  function declareAll() {
    if (declared || !TR()) return;
    declared = true;
    tcall('declare', [S.trackItems()]);
  }

  /** The drill's best streak is kept per person on a shared device (a guest's under the old key). */
  function bestKey() { const k = studentKey(); return 'ws-drill-best' + (k ? ':' + k : ''); }

  /** A running number per student (and per kind), so practice ids never repeat for that student. */
  function nextRun(kind, idOf) {
    const key = 'ws-run-' + kind + ':' + (studentKey() || 'guest');
    let n = Number(store().get(key, 0)) || 0;
    for (let guard = 0; guard < 1000; guard++) {
      n++;
      const g = trackGet(idOf(n));
      if (!g || !g.state || g.state === 'open') break;
    }
    store().set(key, n);
    return n;
  }

  /** The final state of a curated part, from the tracker, when a student is signed in. */
  function savedPart(ex, p) {
    if (!signedIn() || !S.pointsFor(ex, p)) return null;
    return trackGet(S.trackId(ex, p));
  }

  /** Earned / maximum of one curated exercise for the signed-in student, and whether every graded part is final. */
  function exerciseScore(ex) {
    let earned = 0, max = 0, graded = 0, final = 0;
    ex.parts.forEach(function (p) {
      const pts = S.pointsFor(ex, p);
      if (!pts) return;
      graded++; max += pts;
      const g = trackGet(S.trackId(ex, p));
      if (g && (g.state === 'solved' || g.state === 'revealed')) { final++; earned += Number(g.earned) || 0; }
    });
    return { earned: earned, max: max, done: graded > 0 && final === graded, graded: graded };
  }
  function exerciseDone(ex) {
    if (!signedIn()) return Boolean(st.solved[ex.id]);
    const sc = exerciseScore(ex);
    return sc.graded ? sc.done : Boolean(st.solved[ex.id]);
  }

  // -----------------------------------------------------------------------------------------------
  // The player: one exercise, its parts one after another
  // -----------------------------------------------------------------------------------------------
  function badgeRow(ex) {
    const b = [];
    b.push('<span class="badge ws-badge-src">' + esc(ex.sourceHe) + '</span>');
    b.push('<span class="badge badge-accent">רמה ' + ex.level + '</span>');
    b.push('<span class="badge ws-badge-topic">' + topicHe(ex.topic) + '</span>');
    if (ex.optional) b.push('<span class="badge ws-badge-opt">רשות</span>');
    return b.join('');
  }
  function topicHe(k) { return (X.TOPICS[k] || '').replace('LED', T('LED')); }

  function givenHtml(given) {
    if (!given || !given.length) return '';
    const heb = /[\u0590-\u05FF]/;
    return '<div class="ws-given"><span class="ws-given-title">נתונים</span>' + given.map(function (g) {
      const item = heb.test(g.sym) || heb.test(g.val) ? X.H(g.sym) + ': ' + X.H(g.val) : L(g.sym + ' = ' + g.val);
      return '<span class="ws-given-item">' + item + '</span>';
    }).join('') + '</div>';
  }

  /**
   * Renders ex into host. o: { onChange(ex, states), extraActions: html, onAction(name),
   *   score: 'curated' (declared items, restored from the tracker) | 'random' (free items) | undefined (not graded) }
   */
  function renderPlayer(host, ex, o) {
    o = o || {};
    const states = ex.parts.map(function (p) {
      const s = { status: 'open', tries: 0, hints: 0, pts: 0, earned: null, id: null };
      if (o.score === 'curated') {
        s.pts = S.pointsFor(ex, p);
        s.id = s.pts ? S.trackId(ex, p) : null;
        const g = savedPart(ex, p);
        if (g) {
          if (g.state === 'solved') { s.status = 'solved'; s.earned = Number(g.earned) || 0; s.restored = true; }
          else if (g.state === 'revealed') { s.status = 'shown'; s.earned = 0; s.restored = true; }
          else { s.tries = Number(g.wrong) || 0; s.hints = Math.min(Number(g.hints) || 0, p.hints.length); }
          s.attempts = g.attempts || [];
        }
      } else if (o.score === 'random' && p.kind !== 'reveal') {
        s.pts = S.RANDOM_PTS;
      }
      return s;
    });
    const figs = ex.figures || [];
    const smallGrid = figs.length > 2 || figs.some(function (f) { return f.small; });
    host.innerHTML =
      '<article class="exercise-card ws-ex" data-ex="' + esc(ex.id) + '">' +
        '<div class="ex-top"><h3 class="ex-title">' + esc(ex.titleHe) + '</h3><div class="ws-badges">' + badgeRow(ex) + '</div></div>' +
        '<div class="ws-ex-grid' + (figs.length ? '' : ' ws-no-fig') + '">' +
          '<div class="ws-ex-text">' + para(ex.textHe) + givenHtml(ex.given) + '</div>' +
          (figs.length ? '<div class="ws-figs' + (smallGrid ? ' ws-figs-grid' : '') + '">' + figs.map(function (f) { return figHtml(f); }).join('') + '</div>' : '') +
        '</div>' +
        '<div class="ws-progress"><div class="ws-progress-bar"><span></span></div><span class="ws-progress-text"></span></div>' +
        '<div class="subq-list ws-parts">' + ex.parts.map(function (p, i) { return partHtml(p, i, states[i]); }).join('') + '</div>' +
        '<div class="ex-actions ws-actions">' +
          (ex.lab ? '<button type="button" class="btn btn-sm" data-act="lab">🔬 פתחו במעבדה</button>' : '') +
          (o.extraActions || '') +
        '</div>' +
      '</article>';
    if (figs.length) bindFigures($('.ws-figs', host), figs);

    const parts = $$('.ws-part', host);
    function refresh() {
      const done = states.filter(function (s) { return s.status !== 'open'; }).length;
      const good = states.filter(function (s) { return s.status === 'solved'; }).length;
      const scored = states.filter(function (s) { return s.pts; });
      const earned = scored.reduce(function (a, s) { return a + (s.status !== 'open' ? (s.earned || 0) : 0); }, 0);
      const max = scored.reduce(function (a, s) { return a + s.pts; }, 0);
      $('.ws-progress-bar span', host).style.width = (100 * done / states.length) + '%';
      $('.ws-progress-text', host).innerHTML = 'סעיפים: ' + L(done + ' / ' + states.length) +
        (max ? ' · ניקוד: ' + L(earned + ' / ' + max) : '') +
        (done === states.length ? (good === states.length ? ' · <strong class="ws-good">כל הסעיפים נפתרו</strong>' : ' · נפתר בעזרת פתרון') : '');
      // the next open part gets the focus ring
      let first = -1;
      states.forEach(function (s, i) { if (first < 0 && s.status === 'open') first = i; });
      parts.forEach(function (el, i) { el.classList.toggle('ws-current', i === first); });
      if (o.onChange) o.onChange(ex, states);
    }

    // the record of a random-generator part that became final (one free item per part)
    const runFor = function () {
      if (!ex._run) ex._run = nextRun('rand.' + ex.family, function (n) { return 'rand.' + ex.family + '.' + n + '.' + ex.parts[0].id; });
      return ex._run;
    };
    function record(p, s, what, raw) {
      if (!s.pts) return;
      if (o.score === 'curated') {
        if (what === 'wrong') tcall('wrong', [s.id, String(raw)]);
        else if (what === 'hint') tcall('hint', [s.id]);
        else if (what === 'revealed') tcall('revealed', [s.id, expectedPlain(p)]);
        else if (what === 'solved') {
          const r = tcall('solved', [s.id, String(raw), expectedPlain(p)]);
          if (signedIn() && r && Number.isFinite(Number(r.earned))) s.earned = Number(r.earned);
        }
      } else if (o.score === 'random' && (what === 'solved' || what === 'revealed')) {
        const fam = X.family(ex.family);
        const famName = fam ? fam.nameHe : ex.titleHe;
        tcall('free', [{ id: 'rand.' + ex.family + '.' + runFor() + '.' + p.id, group: 'free', pts: s.pts, kind: p.kind,
          titleHe: 'מחולל אקראי · ' + plain(famName) + ' · ' + S.partTitle(ex, p).split(' · ').pop(), skillHe: plain(X.TOPICS[ex.topic] || famName) },
        { ok: what === 'solved', wrong: s.tries, hints: s.hints, revealed: what === 'revealed', answerText: what === 'solved' ? String(raw) : '', expectedText: expectedPlain(p) }]);
      }
    }

    parts.forEach(function (el, i) { wirePart(el, ex.parts[i], states[i], refresh, record); });
    host.querySelectorAll('[data-act]').forEach(function (b) {
      b.addEventListener('click', function () {
        const a = b.getAttribute('data-act');
        if (a === 'lab') goLab(ex);
        else if (o.onAction) o.onAction(a);
      });
    });
    refresh();
    return { states: states };
  }

  /** The points chip of a part: before answering, while answering (what is still possible) and when final. */
  function ptsHtml(s) {
    if (!s.pts) return '';
    if (s.status === 'shown') return "0 נק' - הפתרון הוצג";
    if (s.status === 'solved') return s.earned === s.pts ? ptsWord(s.pts) : s.earned + ' מתוך ' + ptsWord(s.pts);
    const can = S.earnedFor(s.pts, s.tries, s.hints, false);
    return can < s.pts ? 'עד ' + can + ' מתוך ' + ptsWord(s.pts) : ptsWord(s.pts);
  }
  function updatePts(el, s) {
    const chip = el.querySelector('.ws-pts');
    if (!chip) return;
    chip.textContent = ptsHtml(s);
    chip.className = 'ws-pts' + (s.status === 'solved' ? (s.earned === s.pts ? ' is-full' : ' is-part') : s.status === 'shown' ? ' is-zero' : '');
  }
  function hintLabel(s, more) { return '💡 ' + (more ? 'רמז נוסף' : 'רמז') + (s.pts ? " · 1- נק'" : ''); }

  function partHtml(p, i, s) {
    let body = '';
    if (p.kind === 'num') {
      body = '<div class="subq-controls">' +
        '<div class="subq-input-wrap"><input class="subq-input" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="התשובה"><span class="ws-unit">' + esc(p.unit) + '</span></div>' +
        '<button type="button" class="btn btn-primary btn-sm" data-do="check">בדקו</button>' +
        (p.hints.length ? '<button type="button" class="btn btn-sm" data-do="hint">' + hintLabel(s, false) + '</button>' : '') +
        '<button type="button" class="btn btn-sm ws-show-btn" data-do="show" hidden>הציגו פתרון' + (s.pts ? " · 0 נק'" : '') + '</button>' +
        '</div>';
    } else if (p.kind === 'mc') {
      body = '<div class="mc-options-grid">' + p.options.map(function (op, k) {
        return '<button type="button" class="mc-option" data-opt="' + k + '"><span class="mc-letter">' + 'אבגדה'[k] + '</span><span>' + op.textHe + '</span></button>';
      }).join('') + '</div>' + (p.hints.length ? '<div class="mc-actions-row"><button type="button" class="btn btn-sm" data-do="hint">' + hintLabel(s, false) + '</button></div>' : '');
    } else {
      body = '<div class="subq-controls"><button type="button" class="btn btn-sm btn-primary" data-do="reveal">הציגו תשובה לדוגמה</button></div>' +
        '<div class="ws-reveal" hidden><div class="ws-model-answer">' + p.answerHe + '</div>' + (p.figure ? figHtml(p.figure, 'ws-fig-reveal') : '') + '</div>';
    }
    return '<div class="subq-row ws-part" data-i="' + i + '">' +
      '<div class="subq-prompt">' + (s.pts ? '<span class="ws-pts"></span>' : '') + '<span class="ws-plabel">' + p.label + '</span> ' + p.askHe + '</div>' + body +
      '<div class="feedback-msg"></div><div class="ws-hints"></div><div class="ws-sol" hidden></div></div>';
  }

  function setFeedback(el, cls, html) {
    const fb = el.querySelector('.feedback-msg');
    fb.className = 'feedback-msg show ' + cls;
    fb.innerHTML = html;
  }

  function openSolution(el, p, withAnswer) {
    const sol = el.querySelector('.ws-sol');
    sol.hidden = false;
    sol.innerHTML = '<div class="ws-sol-head">' + (withAnswer ? 'התשובה: ' + answerText(p) : 'הפתרון המלא') + '</div>' + blocksHtml(p.solution);
  }

  function addHint(el, p, k) {
    el.querySelector('.ws-hints').insertAdjacentHTML('beforeend', '<div class="feedback-msg show hint">' + (p.hints.length > 1 ? '<strong>רמז ' + (k + 1) + ':</strong> ' : '') + p.hints[k] + '</div>');
  }

  /** Draws a part that is already final (solved, or its solution shown): nothing can be earned any more. */
  function drawFinal(el, p, s, fresh) {
    el.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
    el.classList.add('ws-done');
    if (s.status === 'shown') el.classList.add('ws-shown');
    if (p.kind === 'num') {
      const input = el.querySelector('.subq-input');
      input.readOnly = true;
      input.classList.remove('wrong');
      if (s.status === 'solved') input.classList.add('correct');
      if (!fresh) input.value = E.smart(p.expected);
      el.querySelector('[data-do="show"]').hidden = true;
    } else if (p.kind === 'mc' && !fresh) {
      const k = p.options.findIndex(function (o) { return o.correct; });
      const b = el.querySelector('.mc-option[data-opt="' + k + '"]');
      if (b) b.classList.add(s.status === 'solved' ? 'correct' : 'ws-was-shown');
    }
    if (!fresh) {
      setFeedback(el, s.status === 'solved' ? 'correct' : 'hint', s.status === 'solved'
        ? '<strong>כבר פתרתם את הסעיף.</strong> הניקוד נשמר' + (s.pts ? ' (' + ptsHtml(s) + ')' : '') + '. הפתרון כאן לעיון.'
        : 'הפתרון של הסעיף כבר הוצג, ולכן אין עליו ניקוד. הפתרון כאן לעיון.');
      openSolution(el, p, s.status !== 'solved' || p.kind === 'mc');
    }
    updatePts(el, s);
  }

  function wirePart(el, p, s, refresh, record) {
    const hintBtn = el.querySelector('[data-do="hint"]');
    // hints already opened in an earlier visit (the tracker counted them) are shown again
    for (let k = 0; k < s.hints; k++) addHint(el, p, k);
    if (hintBtn && s.hints) { if (s.hints >= p.hints.length) hintBtn.disabled = true; else hintBtn.textContent = hintLabel(s, true); }
    if (hintBtn) hintBtn.addEventListener('click', function () {
      if (s.status !== 'open' || s.hints >= p.hints.length) return;
      addHint(el, p, s.hints);
      s.hints++;
      record(p, s, 'hint');
      if (s.hints >= p.hints.length) { hintBtn.disabled = true; }
      else hintBtn.textContent = hintLabel(s, true);
      updatePts(el, s);
    });

    const finish = function (status, raw) {
      s.status = status;
      s.earned = status === 'solved' ? S.earnedFor(s.pts, s.tries, s.hints, false) : 0;
      record(p, s, status === 'solved' ? 'solved' : 'revealed', raw);
    };

    if (p.kind === 'num') {
      const input = el.querySelector('.subq-input');
      const showBtn = el.querySelector('[data-do="show"]');
      if (s.tries >= 2 && s.status === 'open') showBtn.hidden = false;
      // the same wrong answer checked twice in a row (Enter pressed twice, or again after a reload) counts once,
      // as in the learn tab
      const wrongKey = function (t) { return String(t).replace(/\s+/g, ' ').trim().slice(0, 40); };
      let lastWrong = s.tries && s.attempts && s.attempts.length ? wrongKey(s.attempts[s.attempts.length - 1]) : null;
      const doCheck = function () {
        if (s.status !== 'open') return;
        const raw = input.value;
        if (!String(raw).trim()) { setFeedback(el, 'hint', 'הקלידו מספר, ואז לחצו "בדקו".'); return; }
        const r = X.check(p, raw);
        input.classList.remove('correct', 'wrong');
        if (r.status === 'invalid') { setFeedback(el, 'hint', r.feedbackHe); return; }
        if (r.status !== 'correct' && wrongKey(String(raw).trim() + ' ' + p.unit) === lastWrong) {
          input.classList.add('wrong');
          setFeedback(el, 'wrong', r.feedbackHe + ' <span class="ws-muted">זו אותה תשובה כמו קודם, והיא לא נספרה שוב.</span>');
          return;
        }
        if (r.status === 'correct') {
          finish('solved', String(raw).trim() + ' ' + p.unit);
          drawFinal(el, p, s, true);
          setFeedback(el, 'correct', '<strong>נכון.</strong> ' + p.whyHe);
          openSolution(el, p, false);
          refresh();
          return;
        }
        s.tries++;
        lastWrong = wrongKey(String(raw).trim() + ' ' + p.unit);
        record(p, s, 'wrong', String(raw).trim() + ' ' + p.unit);
        input.classList.add('wrong');
        setFeedback(el, 'wrong', r.feedbackHe + (s.tries >= 2 ? ' <span class="ws-muted">אפשר לבקש רמז, או להציג את הפתרון.</span>' : ''));
        if (s.tries >= 2) showBtn.hidden = false;
        updatePts(el, s);
      };
      el.querySelector('[data-do="check"]').addEventListener('click', doCheck);
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); doCheck(); } });
      showBtn.addEventListener('click', function () {
        if (s.status !== 'open') return;
        finish('shown');
        input.value = E.smart(p.expected);
        drawFinal(el, p, s, true);
        setFeedback(el, 'hint', 'הנה הדרך המלאה. נסו לכתוב אותה במחברת בלי להסתכל.');
        openSolution(el, p, true);
        refresh();
      });
    } else if (p.kind === 'mc') {
      el.querySelectorAll('.mc-option').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (s.status !== 'open') return;
          const op = p.options[Number(btn.getAttribute('data-opt'))];
          if (op.correct) {
            finish('solved', plain(op.textHe));
            btn.classList.add('correct');
            drawFinal(el, p, s, true);
            setFeedback(el, 'correct', '<strong>נכון.</strong> ' + op.fbHe);
            refresh();
          } else {
            s.tries++;
            record(p, s, 'wrong', plain(op.textHe));
            btn.classList.add('wrong');
            btn.disabled = true;
            setFeedback(el, 'wrong', op.fbHe);
            updatePts(el, s);
          }
        });
      });
    } else {
      el.querySelector('[data-do="reveal"]').addEventListener('click', function () {
        if (s.status !== 'open') return;
        s.status = 'solved';
        const box = el.querySelector('.ws-reveal');
        box.hidden = false;
        if (p.figure) bindFigures(box, [p.figure]);
        el.querySelector('[data-do="reveal"]').disabled = true;
        el.classList.add('ws-done');
        setFeedback(el, 'correct', 'השוו את מה שכתבתם לתשובה לדוגמה.');
        refresh();
      });
    }
    if (s.status !== 'open') drawFinal(el, p, s, false);
    else updatePts(el, s);
  }

  // -----------------------------------------------------------------------------------------------
  // Shell of the tab
  // -----------------------------------------------------------------------------------------------
  function mount(el) {
    root = el;
    st.solved = store().get('ws-solved', {}) || {};
    st.drill.best = Number(store().get(bestKey(), 0)) || 0;
    const n = X.EXERCISES.length;
    root.innerHTML =
      '<header class="card ws-hero has-art">' +
        '<div class="ws-hero-text">' +
          '<h2 class="ws-hero-title">סדנת תרגול ואימות</h2>' +
          '<p class="ws-hero-lead">כל תרגילי מפגשים 21 ו-22 עם בדיקה צעד אחר צעד, אימון מהיר, מחולל תרגילים ובודק לשיעורי הבית.</p>' +
        '</div>' +
        '<div class="ws-hero-score" id="ws-hero-score" aria-live="polite"></div>' +
        artHtml('img/st-exam.webp', 'ws-hero-art') +
        '<div class="segmented ws-views" role="tablist">' + VIEWS.map(function (v) {
          return '<button type="button" class="seg-btn" data-view="' + v.key + '">' + v.icon + ' ' + v.he + (v.key === 'curated' ? ' <span class="ws-count">(' + n + ')</span>' : '') + '</button>';
        }).join('') + '</div>' +
      '</header>' +
      '<div class="workshop-layout ws-layout">' +
        '<div class="workshop-main-col">' +
          '<section class="ws-panel" data-panel="drill" hidden></section>' +
          '<section class="ws-panel" data-panel="curated" hidden></section>' +
          '<section class="ws-panel" data-panel="random" hidden></section>' +
          '<section class="ws-panel" data-panel="custom" hidden></section>' +
        '</div>' +
        '<aside class="unit-sidebar ws-side" aria-label="יחידות, קיצורים וסדר הפתרון"></aside>' +
      '</div>';
    $$('.ws-views .seg-btn').forEach(function (b) { b.addEventListener('click', function () { setView(b.getAttribute('data-view')); }); });
    buildDrill($('[data-panel="drill"]'));
    buildCurated($('[data-panel="curated"]'));
    buildRandom($('[data-panel="random"]'));
    buildCustom($('[data-panel="custom"]'));
    buildSide($('.ws-side'));
    wireArt(root);
    declareAll();
    lastStudent = studentKey();
    if (!subscribed) { subscribed = true; tcall('onChange', [onTrackChange]); }
    updateBadges();
  }

  // ---- the house-style illustrations (BUILD_NOTES section 11) ----
  function artHtml(src, cls) {
    return '<div class="ws-art ' + cls + '"><img src="' + src + '" alt="" loading="lazy" decoding="async" width="520" height="520"></div>';
  }
  /** An illustration that fails to load removes itself, its frame, and the layout room kept for it. */
  function wireArt(host) {
    $$('.ws-art img', host).forEach(function (img) {
      const drop = function () {
        const frame = img.closest('.ws-art');
        const owner = frame && frame.parentElement;
        if (frame) frame.remove();
        if (owner) owner.classList.remove('has-art');
      };
      img.addEventListener('error', drop);
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) drop();
    });
  }

  // ---- the tracker: redraw on sign-in / sign-out, refresh the numbers on every score change ----
  let lastStudent = '', subscribed = false, lightPending = false;
  function onTrackChange() {
    if (!root) { updateBadges(); return; }
    const k = studentKey();
    if (k !== lastStudent) {
      lastStudent = k;
      if (st.currentId) openExercise(st.currentId, false); else renderList();
      // nothing of the previous person's practice carries over: the drill's counters, and the random exercise
      // (its wrong answers and hints, and its running number, belong to them)
      st.drill.streak = 0; st.drill.right = 0; st.drill.total = 0;
      st.drill.best = Number(store().get(bestKey(), 0)) || 0;
      if (st.drill.item) nextDrill();
      if (st.randomEx) newRandom();
      updateBadges();
      return;
    }
    if (lightPending) return;
    lightPending = true;
    global.setTimeout(function () { lightPending = false; renderList(); updateBadges(); }, 0);
  }

  function setView(v) {
    if (!VIEWS.some(function (x) { return x.key === v; })) v = 'curated';
    st.view = v;
    $$('.ws-views .seg-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-view') === v); });
    $$('.ws-panel').forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== v; });
    if (v === 'random' && !st.randomEx) newRandom();
    if (v === 'drill' && !st.drill.item) nextDrill();
    if (v === 'curated' && !st.currentId) openExercise(X.EXERCISES[0].id, true);
    try { const h = '#workshop/' + v; if (global.location.hash !== h) global.history.replaceState(null, '', global.location.pathname + global.location.search + h); } catch (_) { /* file:// */ }
    global.requestAnimationFrame(redrawAll);
  }

  function show(payload) {
    const p = payload || {};
    if (p.id && X.byId(p.id)) { setView('curated'); openExercise(p.id); return; }
    setView(p.view || st.view);
  }

  function redraw() { redrawAll(); }

  function solvedCount() { return X.EXERCISES.filter(exerciseDone).length; }

  /** The workshop's score of the signed-in student (groups ws21 + ws22, and the free practice). */
  function workshopScore() {
    const sum = tcall('summary');
    const g = (sum && sum.groups) || {};
    const a = g.ws21 || {}, b = g.ws22 || {}, f = g.free || {};
    const n = function (v) { return Number(v) || 0; };
    return { earned: n(a.earned) + n(b.earned), max: n(a.max) + n(b.max), free: n(f.earned) };
  }

  function updateBadges() {
    const n = X.EXERCISES.length, k = solvedCount();
    const t = 'פתרתם ' + k + ' מתוך ' + n;
    const box = document.getElementById('ws-hero-score');
    const who = student();
    let badge = k ? t : 'תרגול עם בדיקה';
    if (who) {
      const sc = workshopScore();
      if (box) {
        box.innerHTML = '<span class="ws-score-main"><span class="ws-score-lbl">הניקוד שלכם בסדנה:</span> <strong class="ws-score-num">' + sc.earned + '</strong> מתוך ' + ptsWord(sc.max) + '</span>' +
          '<span class="ws-score-sub">' + t + ' תרגילים' + (sc.free ? ' · אימון ומחולל: ' + ptsWord(sc.free) : '') + '</span>';
      }
      if (sc.max) badge = t + ' · ' + sc.earned + ' / ' + sc.max + " נק'";
    } else if (box && !(TR() && !TR().preview)) {
      box.innerHTML = k ? '<span class="ws-score-sub">' + t + ' תרגילים</span>' : '';
    } else if (box) {
      box.innerHTML = (k ? '<span class="ws-score-sub">' + t + ' תרגילים</span>' : '') +
        '<span class="ws-score-sub ws-score-guest">ליד כל סעיף כתוב כמה נקודות הוא שווה. כדי שהניקוד יישמר ויגיע למורה, היכנסו בשם.' +
          (typeof TR().openSignIn === 'function' ? ' <button type="button" class="ws-link" data-ws="signin">הזדהות</button>' : '') + '</span>';
      const btn = box.querySelector('[data-ws="signin"]');
      if (btn) btn.addEventListener('click', function () { tcall('openSignIn'); });
    }
    if (app() && app().setBadge) app().setBadge('workshop', badge);
  }

  // -----------------------------------------------------------------------------------------------
  // View: curated exercises
  // -----------------------------------------------------------------------------------------------
  function buildCurated(panel) {
    const topics = Object.keys(X.TOPICS);
    panel.innerHTML =
      '<div class="card ws-filters">' +
        '<div class="ws-filter-group"><span class="ws-filter-label">מפגש</span><div class="segmented ws-seg-sm" data-filter="lesson">' +
          [['all', 'הכול'], ['21', 'מפגש 21'], ['22', 'מפגש 22']].map(function (x) {
            return '<button type="button" class="seg-btn" data-val="' + x[0] + '">' + X.H(x[1]) + '</button>';
          }).join('') + '</div></div>' +
        '<div class="ws-filter-group"><label class="ws-filter-label" for="ws-topic">נושא</label><select id="ws-topic" class="select-box ws-select"><option value="all">כל הנושאים</option>' +
          topics.map(function (k) { return '<option value="' + k + '">' + esc(X.TOPICS[k]) + '</option>'; }).join('') + '</select></div>' +
        '<div class="ws-filter-group"><span class="ws-filter-label">רמה</span><div class="segmented ws-seg-sm" data-filter="level">' +
          ['all'].concat(LEVELS).map(function (l) { return '<button type="button" class="seg-btn" data-val="' + l + '">' + (l === 'all' ? 'הכול' : l) + '</button>'; }).join('') + '</div></div>' +
      '</div>' +
      '<div class="ws-cur-layout">' +
        '<details class="ws-list-wrap" open><summary class="ws-list-summary">רשימת התרגילים <span class="ws-list-count"></span></summary><div class="ws-list" role="list"></div></details>' +
        '<div class="ws-player"></div>' +
      '</div>';
    $$('[data-filter] .seg-btn', panel).forEach(function (b) {
      b.addEventListener('click', function () {
        st.filters[b.parentElement.getAttribute('data-filter')] = b.getAttribute('data-val');
        renderList();
      });
    });
    $('#ws-topic', panel).addEventListener('change', function (e) { st.filters.topic = e.target.value; renderList(); });
    if (global.matchMedia && global.matchMedia('(max-width: 1100px)').matches) $('.ws-list-wrap', panel).open = false;
    renderList();
  }

  function filtered() {
    const f = st.filters;
    return X.EXERCISES.filter(function (e) {
      return (f.lesson === 'all' || String(e.lesson) === f.lesson) && (f.topic === 'all' || e.topic === f.topic) && (f.level === 'all' || e.level === f.level);
    });
  }

  function renderList() {
    const panel = $('[data-panel="curated"]');
    $$('[data-filter]', panel).forEach(function (g) {
      const key = g.getAttribute('data-filter');
      $$('.seg-btn', g).forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-val') === st.filters[key]); });
    });
    const list = filtered();
    const host = $('.ws-list', panel);
    $('.ws-list-count', panel).textContent = '(' + list.length + ')';
    if (!list.length) { host.innerHTML = '<p class="ws-muted ws-empty">אין תרגילים בצירוף הזה. נסו נושא או רמה אחרים.</p>'; return; }
    let lastGroup = '';
    const who = signedIn();
    host.innerHTML = list.map(function (e) {
      const done = exerciseDone(e);
      const sc = who ? exerciseScore(e) : null;
      const group = 'מפגש ' + e.lesson;
      let head = '';
      if (group !== lastGroup) { head = '<div class="ws-list-group">' + group + '</div>'; lastGroup = group; }
      return head + '<button type="button" role="listitem" class="ws-item' + (e.id === st.currentId ? ' active' : '') + (done ? ' solved' : '') + '" data-id="' + e.id + '">' +
        '<span class="ws-item-mark" aria-hidden="true">' + (done ? '✓' : '') + '</span>' +
        '<span class="ws-item-title">' + esc(e.titleHe) + '</span>' +
        '<span class="ws-item-meta">' + (e.optional ? '<span class="ws-opt-dot">רשות</span>' : '') +
          (sc && sc.max ? '<span class="ws-item-pts' + (sc.earned ? ' has-pts' : '') + '" dir="ltr" title="' + sc.earned + ' מתוך ' + sc.max + ' נקודות">' + sc.earned + '/' + sc.max + '</span>' : '') +
          '<span class="ws-lvl">' + e.level + '</span></span></button>';
    }).join('');
    $$('.ws-item', host).forEach(function (b) { b.addEventListener('click', function () { openExercise(b.getAttribute('data-id')); }); });
  }

  function openExercise(id, quiet) {
    const ex = X.byId(id);
    if (!ex) return;
    st.currentId = id;
    const panel = $('[data-panel="curated"]');
    const all = X.EXERCISES, idx = all.indexOf(ex);
    const nav = '<button type="button" class="btn btn-sm" data-act="prev"' + (idx <= 0 ? ' disabled' : '') + '>→ הקודם</button>' +
      '<button type="button" class="btn btn-sm" data-act="next"' + (idx >= all.length - 1 ? ' disabled' : '') + '>הבא ←</button>';
    renderPlayer($('.ws-player', panel), ex, {
      score: 'curated',
      extraActions: nav,
      onAction: function (a) {
        const j = a === 'prev' ? idx - 1 : idx + 1;
        if (all[j]) { openExercise(all[j].id); scrollToPlayer(); }
      },
      onChange: function (e, states) {
        // the device's own "solved" marks are a guest's: a signed-in student's come from the tracker, and
        // must not show for the next one on this device
        if (!signedIn() && states.every(function (s) { return s.status === 'solved'; }) && !st.solved[e.id]) {
          st.solved[e.id] = true;
          store().set('ws-solved', st.solved);
        }
        updateBadges();
        renderList();
      }
    });
    renderList();
    if (global.matchMedia && global.matchMedia('(max-width: 1100px)').matches) { const d = $('.ws-list-wrap', panel); if (d) d.open = false; }
    if (!quiet) global.requestAnimationFrame(redrawAll);
  }

  function scrollToPlayer() {
    const p = $('[data-panel="curated"] .ws-player');
    if (p && p.getBoundingClientRect().top < 0) p.scrollIntoView({ block: 'start' });
  }

  // -----------------------------------------------------------------------------------------------
  // View: random generator
  // -----------------------------------------------------------------------------------------------
  function familyOptions(sel, withSurprise) {
    return (withSurprise ? '<option value="surprise"' + (sel === 'surprise' ? ' selected' : '') + '>הפתיעו אותי</option>' : '') +
      X.FAMILIES.map(function (f) { return '<option value="' + f.key + '"' + (f.key === sel ? ' selected' : '') + '>' + esc(f.nameHe) + '</option>'; }).join('');
  }

  function buildRandom(panel) {
    panel.innerHTML =
      '<div class="card ws-gen-bar">' +
        '<div class="ws-filter-group"><label class="ws-filter-label" for="ws-fam">סוג התרגיל</label>' +
        '<select id="ws-fam" class="select-box ws-select">' + familyOptions(st.randomFam, true) + '</select></div>' +
        '<button type="button" class="btn btn-primary" id="ws-gen">🎲 תרגיל חדש</button>' +
        '<p class="ws-muted ws-gen-note">ערכים עגולים, תשובות שמחושבות במנוע, ובדיקה צעד אחר צעד. שאלות הבוחן לא מופיעות כאן.</p>' +
      '</div><div class="ws-player"></div>';
    $('#ws-fam', panel).addEventListener('change', function (e) { st.randomFam = e.target.value; newRandom(); });
    $('#ws-gen', panel).addEventListener('click', newRandom);
  }

  function newRandom() {
    const panel = $('[data-panel="random"]');
    st.randomEx = X.generate(st.randomFam);
    renderPlayer($('.ws-player', panel), st.randomEx, {
      score: 'random',
      extraActions: '<button type="button" class="btn btn-sm btn-primary" data-act="again">🎲 עוד אחד</button>',
      onAction: function (a) { if (a === 'again') newRandom(); }
    });
    global.requestAnimationFrame(redrawAll);
  }

  // -----------------------------------------------------------------------------------------------
  // View: the homework checker
  // -----------------------------------------------------------------------------------------------
  function buildCustom(panel) {
    panel.innerHTML =
      '<div class="card ws-custom-card">' +
        '<div class="ws-custom-head has-art"><div class="ws-custom-intro">' +
        '<h3 class="ws-h3">בודקים תרגיל מהמחברת</h3>' +
        '<p class="ws-lead">בחרו את סוג התרגיל והקלידו את הנתונים מדף העבודה או מהספר. תקבלו את הפתרון המלא - נוסחה, הצבה ותוצאה - ואת השרטוט, ותוכלו להשוות לתשובה שלכם.</p>' +
        '<p class="ws-lead ws-custom-note">הבודק לא נותן ניקוד: הוא לבדיקה עצמית של מה שכבר כתבתם במחברת.</p></div>' +
        artHtml('img/st-lines.webp', 'ws-custom-art') + '</div>' +
        '<div class="ws-filter-group"><label class="ws-filter-label" for="ws-cfam">סוג התרגיל</label><select id="ws-cfam" class="select-box ws-select">' + familyOptions(st.customFam, false) + '</select></div>' +
        '<div class="ws-fields"></div>' +
        '<div class="ws-custom-actions"><button type="button" class="btn btn-primary" id="ws-solve">פתרו</button>' +
        '<button type="button" class="btn btn-sm" id="ws-cpractice">✍️ תרגלו עם הערכים האלה</button></div>' +
        '<div class="feedback-msg ws-cfb"></div>' +
      '</div><div class="ws-custom-out"></div>';
    $('#ws-cfam', panel).addEventListener('change', function (e) { st.customFam = e.target.value; renderFields(); solveCustom(); });
    $('#ws-solve', panel).addEventListener('click', solveCustom);
    $('#ws-cpractice', panel).addEventListener('click', function () {
      const r = readCustom();
      if (!r.ex) return;
      const out = $('.ws-custom-out', panel);
      renderPlayer(out, r.ex, {});
      global.requestAnimationFrame(redrawAll);
    });
    renderFields();
    solveCustom();
  }

  function renderFields() {
    const panel = $('[data-panel="custom"]');
    const f = X.family(st.customFam);
    const d = f.defaults;
    $('.ws-fields', panel).innerHTML = f.fields.map(function (fd) {
      const key = fd[0], label = fd[1], unit = fd[2];
      const id = 'ws-c-' + key;
      const lab = '<label class="field-label" for="' + id + '">' + X.H(label) + '</label>';
      if (unit === 'bool') {
        return '<div class="ws-field ws-field-bool"><label class="ws-check"><input type="checkbox" id="' + id + '" data-key="' + key + '"' + (d[key] ? ' checked' : '') + '> ' + X.H(label) + '</label></div>';
      }
      if (Array.isArray(unit)) {
        return '<div class="ws-field">' + lab + '<select id="' + id + '" class="select-box" data-key="' + key + '">' + unit.map(function (u) {
          return '<option value="' + u + '"' + (d[key] === u ? ' selected' : '') + '>' + (u === 'R' ? 'את הנגד' : 'את הזרם') + '</option>';
        }).join('') + '</select></div>';
      }
      const isR = unit === 'Ω';
      let val = d[key], u = unit;
      if (isR && val >= 1000) { val = val / 1000; u = 'kΩ'; }
      return '<div class="ws-field">' + lab + '<div class="input-combo"><input id="' + id + '" class="input-box ltr-input" type="number" step="any" data-key="' + key + '" value="' + val + '">' +
        (isR ? '<select class="select-box ws-unit-sel" dir="ltr" data-unit-for="' + key + '"><option value="Ω"' + (u === 'Ω' ? ' selected' : '') + '>Ω</option><option value="kΩ"' + (u === 'kΩ' ? ' selected' : '') + '>kΩ</option></select>'
          : '<span class="ltr-inline ws-unit-tag" dir="ltr">' + esc(unit) + '</span>') + '</div></div>';
    }).join('');
    $$('.ws-fields input, .ws-fields select', panel).forEach(function (inp) {
      inp.addEventListener('change', solveCustom);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') solveCustom(); });
    });
  }

  function readCustom() {
    const panel = $('[data-panel="custom"]');
    const f = X.family(st.customFam);
    const p = {};
    f.fields.forEach(function (fd) {
      const key = fd[0], unit = fd[2];
      const el = $('[data-key="' + key + '"]', panel);
      if (!el) return;
      if (unit === 'bool') { p[key] = el.checked; return; }
      if (Array.isArray(unit)) { p[key] = el.value; return; }
      const raw = String(el.value).trim();
      let v = raw === '' ? NaN : Number(raw.replace(',', '.'));
      if (unit === 'Ω') { const us = $('[data-unit-for="' + key + '"]', panel); v = E.toOhms(v, us ? us.value : 'Ω'); }
      p[key] = v;
    });
    // a field the chosen mode does not use gets its default, so it cannot block the check
    if (st.customFam === 'led') { if (p.mode === 'R') p.R_ohm = f.defaults.R_ohm; else p.I_mA = f.defaults.I_mA; }
    return X.buildCustom(st.customFam, p);
  }

  function solveCustom() {
    const panel = $('[data-panel="custom"]');
    const fb = $('.ws-cfb', panel), out = $('.ws-custom-out', panel);
    const r = readCustom();
    $('#ws-cpractice', panel).disabled = !r.ex;
    if (r.errorHe) {
      fb.className = 'feedback-msg show wrong ws-cfb';
      fb.innerHTML = r.errorHe;
      out.innerHTML = '';
      return;
    }
    if (r.noteHe) { fb.className = 'feedback-msg show hint ws-cfb'; fb.innerHTML = r.noteHe; }
    else { fb.className = 'feedback-msg ws-cfb'; fb.innerHTML = ''; }
    const ex = r.ex;
    const figs = ex.figures || [];
    out.innerHTML =
      '<article class="exercise-card ws-ex ws-solution-card">' +
        '<div class="ex-top"><h3 class="ex-title">הפתרון המלא - ' + esc(X.family(st.customFam).nameHe) + '</h3></div>' +
        '<div class="ws-ex-grid' + (figs.length ? '' : ' ws-no-fig') + '"><div class="ws-ex-text">' + para(ex.textHe) + givenHtml(ex.given) + '</div>' +
        (figs.length ? '<div class="ws-figs' + (figs.length > 2 ? ' ws-figs-grid' : '') + '">' + figs.map(function (f) { return figHtml(f); }).join('') + '</div>' : '') + '</div>' +
        '<div class="subq-list">' + ex.parts.map(function (p) {
          let body = '';
          if (p.kind === 'num') body = '<div class="ws-answer">התשובה: ' + answerText(p) + '</div>' + blocksHtml(p.solution);
          else if (p.kind === 'mc') body = '<div class="ws-answer">' + answerText(p) + '</div><div class="ws-sol-note">' + p.whyHe + '</div>' + blocksHtml(p.solution);
          else body = '<div class="ws-model-answer">' + p.answerHe + '</div>';
          return '<div class="subq-row ws-part ws-done"><div class="subq-prompt"><span class="ws-plabel">' + p.label + '</span> ' + p.askHe + '</div>' + body + '</div>';
        }).join('') + '</div>' +
        '<div class="ex-actions">' + (ex.lab ? '<button type="button" class="btn btn-sm" data-act="lab">🔬 פתחו במעבדה</button>' : '') + '</div>' +
      '</article>';
    if (figs.length) bindFigures($('.ws-figs', out), figs);
    const lab = $('[data-act="lab"]', out);
    if (lab) lab.addEventListener('click', function () { goLab(ex); });
  }

  // -----------------------------------------------------------------------------------------------
  // View: the quick drill
  // -----------------------------------------------------------------------------------------------
  function buildDrill(panel) {
    panel.innerHTML =
      '<div class="card ws-drill-bar">' +
        '<div class="ws-drill-intro"><h3 class="ws-h3">אימון מהיר: שתי ההחלטות שלפני כל חישוב</h3>' +
        '<p class="ws-lead">איזה מודל השאלה מבקשת, ואיזו נוסחה? והאם הדיודה בכלל מוליכה? שאלה אחת בכל מסך, הסבר אחרי כל תשובה.</p></div>' +
        '<div class="ws-drill-controls"><div class="segmented ws-seg-sm" id="ws-drill-mode">' +
          [['mix', 'מעורב'], ['model', 'איזה מודל'], ['state', 'מוליכה או לא']].map(function (m) { return '<button type="button" class="seg-btn" data-mode="' + m[0] + '">' + m[1] + '</button>'; }).join('') +
        '</div><div class="ws-streak" aria-live="polite"></div></div>' +
      '</div><div class="ws-drill-host"></div>';
    $$('#ws-drill-mode .seg-btn', panel).forEach(function (b) {
      b.addEventListener('click', function () { st.drill.mode = b.getAttribute('data-mode'); nextDrill(); });
    });
  }

  function streakHtml() {
    const d = st.drill;
    return '<span class="ws-streak-num" title="רצף">🔥 ' + L(String(d.streak)) + '</span><span>רצף</span><span class="ws-sep">·</span><span>שיא ' + L(String(d.best)) + '</span><span class="ws-sep">·</span><span>נכון ' + L(d.right + ' / ' + d.total) + '</span>';
  }

  function nextDrill() {
    const d = st.drill, panel = $('[data-panel="drill"]');
    $$('#ws-drill-mode .seg-btn', panel).forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-mode') === d.mode); });
    const kind = d.mode === 'mix' ? (Math.random() < 0.5 ? 'model' : 'state') : d.mode;
    d.item = kind === 'model' ? X.drill.model() : X.drill.state();
    d.step = 0; d.clean = true; d.kind = kind; d.wrong = 0; d.picked = []; d.expected = [];
    $('.ws-streak', panel).innerHTML = streakHtml();
    const it = d.item;
    const host = $('.ws-drill-host', panel);
    host.innerHTML =
      '<article class="exercise-card ws-drill-card">' +
        '<div class="ws-drill-kind"><span>' + (kind === 'model' ? 'איזה מודל, ואיזו נוסחה?' : 'מוליכה או לא?') + '</span>' +
          '<span class="ws-pts" id="ws-drill-pts" title="ניסיון אחד: תשובה נכונה מיד שווה נקודה">' + (kind === 'model' ? "1 נק' · ניסיון אחד" : "1 נק' · שני השלבים בניסיון אחד") + '</span></div>' +
        '<div class="ws-ex-grid' + (it.figure ? '' : ' ws-no-fig') + '"><div class="ws-ex-text ws-drill-text">' + para(it.textHe) +
          (kind === 'model' ? '<p class="ws-drill-q">באיזה מודל פותרים, ובאיזו נוסחה?</p>' : '') + '</div>' +
          (it.figure ? '<div class="ws-figs">' + figHtml(it.figure) + '</div>' : '') + '</div>' +
        '<div class="ws-drill-steps"></div>' +
        '<div class="ex-actions"><button type="button" class="btn btn-primary" id="ws-drill-next" hidden>השאלה הבאה ←</button></div>' +
      '</article>';
    if (it.figure) bindFigures($('.ws-figs', host), [it.figure]);
    $('#ws-drill-next', host).addEventListener('click', nextDrill);
    const steps = kind === 'model' ? [{ askHe: 'בחרו מודל ונוסחה:', options: it.options }] : it.steps;
    renderDrillStep(host, steps, 0);
  }

  function renderDrillStep(host, steps, i) {
    const d = st.drill;
    const step = steps[i];
    const box = $('.ws-drill-steps', host);
    box.insertAdjacentHTML('beforeend', '<div class="subq-row ws-part ws-current" data-step="' + i + '"><div class="subq-prompt">' + step.askHe + '</div><div class="mc-options-grid">' +
      step.options.map(function (o, k) { return '<button type="button" class="mc-option" data-opt="' + k + '"><span class="mc-letter">' + 'אבגדה'[k] + '</span><span>' + o.textHe + '</span></button>'; }).join('') +
      '</div><div class="feedback-msg"></div></div>');
    const row = box.lastElementChild;
    $$('.mc-option', row).forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (row.classList.contains('ws-done')) return;
        const op = step.options[Number(btn.getAttribute('data-opt'))];
        if (!d.picked[i]) d.picked[i] = plain(op.textHe);
        if (!op.correct) {
          d.clean = false; d.wrong++;
          btn.classList.add('wrong'); btn.disabled = true;
          setFeedback(row, 'wrong', op.fbHe);
          return;
        }
        btn.classList.add('correct');
        d.expected[i] = plain(op.textHe);
        row.classList.add('ws-done'); row.classList.remove('ws-current');
        $$('.mc-option', row).forEach(function (b) { b.disabled = true; });
        setFeedback(row, 'correct', '<strong>' + (d.clean ? 'נכון.' : 'עכשיו נכון.') + '</strong> ' + op.fbHe);
        if (i + 1 < steps.length) { renderDrillStep(host, steps, i + 1); return; }
        d.total++;
        if (d.clean) { d.right++; d.streak++; if (d.streak > d.best) { d.best = d.streak; store().set(bestKey(), d.best); } }
        else d.streak = 0;
        recordDrill(d);
        const chip = $('#ws-drill-pts', host);
        if (chip) { chip.textContent = d.clean ? "1 נק'" : "0 נק'"; chip.className = 'ws-pts ' + (d.clean ? 'is-full' : 'is-zero'); }
        $('[data-panel="drill"] .ws-streak').innerHTML = streakHtml();
        const nx = $('#ws-drill-next', host);
        nx.hidden = false;
        nx.focus({ preventScroll: true });
      });
    });
  }

  /** One answered drill question is one free item: right at once 1, otherwise 0. */
  function recordDrill(d) {
    if (!TR()) return;
    const n = nextRun('drill', function (k) { return 'drill.' + k; });
    tcall('free', [{ id: 'drill.' + n, group: 'free', pts: S.DRILL_PTS, kind: 'mc',
      titleHe: 'אימון מהיר · ' + (d.kind === 'model' ? 'איזה מודל ואיזו נוסחה' : 'מוליכה או לא'),
      skillHe: d.kind === 'model' ? 'בחירת מודל ונוסחה' : 'מוליכה או לא' },
    { ok: d.clean, wrong: d.wrong, hints: 0, revealed: false, answerText: d.picked.join(' / '), expectedText: d.expected.join(' / ') }]);
  }

  // -----------------------------------------------------------------------------------------------
  // The side column: units, the shortcut, a converter, the solving order
  // -----------------------------------------------------------------------------------------------
  const CONV = {
    A: { q: 'I', to: [['mA', 1000], ['µA', 1e6]] }, mA: { q: 'I', to: [['A', 1e-3], ['µA', 1000]] },
    'Ω': { q: 'R', to: [['kΩ', 1e-3]] }, 'kΩ': { q: 'R', to: [['Ω', 1000], ['MΩ', 1e-3]] },
    W: { q: 'P', to: [['mW', 1000]] }, mW: { q: 'P', to: [['W', 1e-3]] }, V: { q: 'V', to: [['mV', 1000]] }
  };

  function buildSide(side) {
    const order = (C && C.FORMULA_SHEET || []).filter(function (s) { return s.stepsHe; })[0];
    const row = function (sym, he, pow, ex) {
      return '<tr><td class="sym-cell">' + sym + '</td><td>' + he + '</td><td class="pow-cell">' + pow + '</td><td class="ex-cell">' + ex + '</td></tr>';
    };
    side.innerHTML =
      '<div class="unit-ref-card">' +
        '<h3 class="ws-side-title">יחידות שחוזרות ביחידה הזאת</h3>' +
        '<table class="unit-ref-table"><thead><tr><th>סמל</th><th>קידומת</th><th>חזקה</th><th>דוגמה</th></tr></thead><tbody>' +
          row('m', 'מילי', '10⁻³', '9.3 mA = 0.0093 A') +
          row('k', 'קילו', '10³', '1.2 kΩ = 1200 Ω') +
          row('m', 'מילי', '10⁻³', '18.49 mW = 0.01849 W') +
          row('µ', 'מיקרו', '10⁻⁶', '663 µA = 0.663 mA') +
        '</tbody></table>' +
        '<div class="unit-warn-box ws-shortcut"><strong>הקיצור של היחידה</strong>' +
          '<div class="ws-short-grid" dir="ltr"><span>V / kΩ = mA</span><span>mA · kΩ = V</span><span>V / mA = kΩ</span><span>V · mA = mW</span></div>' +
          '<div>מציבים וולט, קילו-אום ומיליאמפר כמו שהם, והתשובה יוצאת ישר ביחידה הנכונה. למשל ' + L('9.3V / 1kΩ = 9.3mA') + '.</div></div>' +
        '<div class="uconv-box"><div class="ws-conv-title">ממיר קטן</div><div class="input-combo"><input id="ws-conv-v" class="input-box ltr-input" type="number" step="any" value="9.3" aria-label="ערך להמרה">' +
          '<select id="ws-conv-u" class="select-box" dir="ltr">' + Object.keys(CONV).map(function (u) { return '<option' + (u === 'mA' ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></div>' +
          '<div id="ws-conv-out" class="uconv-result" dir="ltr"></div></div>' +
      '</div>' +
      (order ? '<div class="unit-ref-card"><h3 class="ws-side-title">' + esc(order.titleHe) + '</h3><ol class="ws-order">' + order.stepsHe.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ol></div>' : '');
    const conv = function () {
      const v = Number(String($('#ws-conv-v', side).value).replace(',', '.'));
      const u = $('#ws-conv-u', side).value;
      const out = $('#ws-conv-out', side);
      if (!Number.isFinite(v)) { out.textContent = '-'; return; }
      out.innerHTML = CONV[u].to.map(function (t) { return esc(E.fmtNum(v, 3) + ' ' + u + ' = ' + E.fmtNum(v * t[1], 6) + ' ' + t[0]); }).join('<br>');
    };
    $('#ws-conv-v', side).addEventListener('input', conv);
    $('#ws-conv-u', side).addEventListener('change', conv);
    conv();
  }

  // -----------------------------------------------------------------------------------------------
  function register() {
    if (global.DiodeApp && global.DiodeApp.register) global.DiodeApp.register('workshop', { mount: mount, show: show, redraw: redraw });
  }
  register();

  // Before the tab is first opened: declare the graded items and keep the home badge in step with the tracker.
  function init() {
    st.solved = store().get('ws-solved', {}) || {};
    declareAll();
    if (!subscribed && TR()) { subscribed = true; lastStudent = studentKey(); tcall('onChange', [onTrackChange]); }
    if (signedIn() || solvedCount()) updateBadges();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { global.setTimeout(init, 0); });
  else global.setTimeout(init, 0);

})(window);
