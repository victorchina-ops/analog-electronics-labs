/**
 * learn.js - the "learn" tab of the U6 transistor lab: a learning route of eight stations.
 *
 * Every station is built from the same kinds of blocks: explain (the teacher's words, with the key
 * formula), try (a live SVG figure from BjtVisuals and one to three controls), a worked example
 * revealed one line at a time, check yourselves (answers computed by BjtEngine and checked with
 * validateAnswer), and where next. All numbers come from the engine and its formatters.
 *
 * BjtApp.register('learn', { mount(root), show({ station }), redraw() }).
 */
(function (global) {
  'use strict';

  const E = global.BjtEngine;
  const C = global.BjtContent;
  if (!E || !C || !global.BjtApp) return;
  const L = E.L, T = E.T;
  const STATIONS = C.LEARN_STATIONS;
  const STORE_KEY = 'learn-progress';

  const LV = function (v) { return L(E.fmtV(v)); };
  const LI = function (i) { return L(E.fmtI(i)); };
  const LR = function (r) { return L(E.fmtR(r)); };
  const esc = E.escapeHtml;

  // ---------------------------------------------------------------------------------------------
  // Small DOM helpers
  // ---------------------------------------------------------------------------------------------
  function mk(tag, cls, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined && html !== null) n.innerHTML = html;
    return n;
  }
  function btn(cls, html, onClick) {
    const b = mk('button', cls, html);
    b.type = 'button';
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }
  function p(html) { return '<p>' + html + '</p>'; }
  function ul(items) { return '<ul class="lrn-list">' + items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>'; }
  function ol(items) { return '<ol class="lrn-list lrn-ol">' + items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>'; }
  function fbox(lines, cls) {
    return '<div class="lrn-formula ' + (cls || '') + '" dir="ltr">' + lines.map(function (l) { return '<div>' + esc(l) + '</div>'; }).join('') + '</div>';
  }
  function note(html, cls) { return '<p class="lrn-note ' + (cls || '') + '">' + html + '</p>'; }

  /** A table whose cells are either Hebrew html or { f: 'formula' } (rendered LTR). */
  function table(rows, opts) {
    const o = opts || {};
    const cell = function (c, tag, extra) {
      if (c && typeof c === 'object') return '<' + tag + ' class="math-cell" dir="ltr">' + esc(c.f) + '</' + tag + '>';
      return '<' + tag + (extra || '') + '>' + c + '</' + tag + '>';
    };
    const head = rows[0], body = rows.slice(1);
    return '<div class="u5-table-scroll"><table class="formula-table lrn-table ' + (o.cls || '') + '"><thead><tr>' +
      head.map(function (h, i) { return cell(h, 'th', o.headCls ? ' class="' + o.headCls(i) + '"' : ''); }).join('') + '</tr></thead><tbody>' +
      body.map(function (r) {
        return '<tr>' + r.map(function (c, i) { return (i === 0 && o.rowHead) ? cell(c, 'th', ' scope="row"') : cell(c, 'td'); }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  /** "Given" strip of a worked example: [['E', '10 V'], ...] - values already formatted by the engine. */
  function given(pairs) {
    return '<div class="lrn-given"><span class="lrn-given-lbl">נתונים</span>' + pairs.map(function (pr) {
      return '<span class="lrn-given-item" dir="ltr"><b>' + esc(pr[0]) + '</b> = ' + esc(pr[1]) + '</span>';
    }).join('') + '</div>';
  }

  function slider(labelHtml, o) {
    const w = mk('div', 'lrn-slider');
    w.innerHTML = '<div class="lrn-slider-top"><span class="lrn-slider-lbl">' + labelHtml + '</span>' +
      '<bdi dir="ltr" class="lrn-slider-val"></bdi></div>' +
      '<input type="range" min="' + o.min + '" max="' + o.max + '" step="' + o.step + '" value="' + o.value + '">' +
      (o.ends ? '<div class="lrn-slider-ends" dir="ltr"><span>' + esc(o.ends[0]) + '</span><span>' + esc(o.ends[1]) + '</span></div>' : '');
    const inp = w.querySelector('input'), out = w.querySelector('.lrn-slider-val');
    w.input = inp;
    w.value = function () { return Number(inp.value); };
    const upd = function () { out.textContent = o.fmt(Number(inp.value)); };
    inp.addEventListener('input', function () { upd(); if (o.onInput) o.onInput(Number(inp.value)); });
    inp.addEventListener('change', function () { if (o.onChange) o.onChange(Number(inp.value)); });
    w.set = function (v) { inp.value = v; upd(); };
    upd();
    return w;
  }

  function segmented(opts, active, onChange) {
    const w = mk('div', 'segmented lrn-seg');
    w.setAttribute('role', 'group');
    opts.forEach(function (o) {
      const b = btn('seg-btn' + (o.key === active ? ' active' : ''), o.html, function () {
        w.setKey(o.key);
        onChange(o.key);
      });
      b.dataset.key = o.key;
      w.appendChild(b);
    });
    w.setKey = function (k) {
      w.querySelectorAll('.seg-btn').forEach(function (x) { x.classList.toggle('active', x.dataset.key === k); });
    };
    return w;
  }

  function checkbox(labelHtml, checked, onChange) {
    const l = mk('label', 'check-label lrn-check');
    l.innerHTML = '<input type="checkbox"' + (checked ? ' checked' : '') + '> <span>' + labelHtml + '</span>';
    const i = l.querySelector('input');
    i.addEventListener('change', function () { onChange(i.checked); });
    l.input = i;
    return l;
  }

  function chips(items) {
    // items: [{ lbl, val, color }] -> the stat chips of the base stylesheet
    return '<div class="lrn-readouts">' + items.map(function (it) {
      return '<div class="stat-chip lrn-chip"' + (it.color ? ' style="border-top-color:var(' + it.color + ')"' : '') + '>' +
        '<div class="stat-lbl">' + it.lbl + '</div><div class="stat-val"' + (it.color ? ' style="color:var(' + it.color + ')"' : '') + '>' + esc(it.val) + '</div></div>';
    }).join('') + '</div>';
  }

  function bars(items) {
    // items: [{ lbl, value, max, color, val }]
    return '<div class="lrn-bars">' + items.map(function (it) {
      const pct = it.max > 0 ? Math.max(0, Math.min(100, it.value / it.max * 100)) : 0;
      return '<div class="lrn-bar-row"><span class="lrn-bar-lbl">' + it.lbl + '</span>' +
        '<div class="lrn-bar-track"><div class="lrn-bar-fill" style="width:' + pct + '%;background:var(' + it.color + ')"></div></div>' +
        '<bdi dir="ltr" class="lrn-bar-val" style="color:var(' + it.color + ')">' + esc(it.val) + '</bdi></div>';
    }).join('') + '</div>';
  }

  function V() { return global.BjtVisuals; }
  const logged = {};
  function logOnce(key, err) {
    if (logged[key]) return;
    logged[key] = true;
    if (global.console) global.console.error('[learn] ' + key, err);
  }

  // ---------------------------------------------------------------------------------------------
  // Progress
  // ---------------------------------------------------------------------------------------------
  function loadProgress() {
    const pr = global.BjtApp.store.get(STORE_KEY, null);
    const out = { passed: {}, solved: {}, last: null };
    if (pr && typeof pr === 'object') {
      if (pr.passed && typeof pr.passed === 'object') out.passed = pr.passed;
      if (pr.solved && typeof pr.solved === 'object') out.solved = pr.solved;
      if (typeof pr.last === 'string') out.last = pr.last;
    }
    return out;
  }
  let progress = null;
  function saveProgress() { global.BjtApp.store.set(STORE_KEY, progress); }
  function passedCount() { return STATIONS.filter(function (s) { return isPassed(s.id); }).length; }
  function reportBadge() {
    global.BjtApp.setBadge('learn', passedCount() + ' מתוך ' + STATIONS.length + ' תחנות');
  }

  // ---------------------------------------------------------------------------------------------
  // Scoring and recording (track.js -> window.BjtTrack, BUILD_NOTES section 10)
  //
  // Every "check yourselves" question is a graded item with a stable id derived from its station and
  // its position: learn.s3.q2 is the second question of station 3. QKINDS lists the kind of each
  // question in order, so all items can be declared at mount without building the stations; each
  // station's checkBlock verifies that its questions match this table. When a student is signed in,
  // the final state of a question (and so whether a station is passed) comes from BjtTrack.get();
  // for a guest the tab keeps its own local progress, as before.
  // ---------------------------------------------------------------------------------------------
  const QKINDS = {
    s1: ['mc', 'mc', 'mc'],
    s2: ['num', 'num', 'num', 'num'],
    s3: ['mc', 'mc', 'mc', 'mc'],
    s4: ['num', 'num', 'num', 'mc'],
    s5: ['num', 'num', 'num', 'mc'],
    s6: ['mc', 'mc', 'num', 'mc'],
    s7: ['num', 'num', 'num', 'mc'],
    s8: ['mc', 'num', 'num', 'num']
  };
  const PTS = { mc: 2, num: 3 };
  function qid(sid, n) { return 'learn.' + sid + '.q' + (n + 1); }
  function qkinds(sid) { return QKINDS[sid] || []; }

  /** The tracking module when it is really there (the placeholder file has no declare). */
  function TR() {
    const t = global.BjtTrack;
    return (t && typeof t.declare === 'function') ? t : null;
  }
  function tcall(fn) {
    const t = TR();
    if (!t || typeof t[fn] !== 'function') return null;
    try { return t[fn].apply(t, Array.prototype.slice.call(arguments, 1)); } catch (err) { logOnce('BjtTrack.' + fn, err); return null; }
  }
  function student() { const s = tcall('student'); return s && typeof s === 'object' ? s : null; }
  function signedIn() { return !!student(); }
  function whoKey() { const s = student(); return s ? String(s.name || '') + '|' + String(s.phone || '') : ''; }
  /** The record of a question for a signed-in student, or null for a guest. */
  function trec(sid, n) {
    if (!signedIn()) return null;
    const r = tcall('get', qid(sid, n));
    return r && typeof r === 'object' ? r : { state: 'open', wrong: 0, hints: 0, earned: 0, pts: PTS[qkinds(sid)[n]] };
  }
  /** Final: it cannot earn any more (solved or revealed for a student; solved here for a guest). */
  function qFinal(sid, n) {
    const r = trec(sid, n);
    if (r) return r.state === 'solved' || r.state === 'revealed';
    return (progress.solved[sid] || []).indexOf(n) >= 0;
  }
  function qSolved(sid, n) {
    const r = trec(sid, n);
    if (r) return r.state === 'solved';
    return (progress.solved[sid] || []).indexOf(n) >= 0;
  }
  function isPassed(sid) {
    if (signedIn()) {
      const k = qkinds(sid);
      return k.length > 0 && k.every(function (_, n) { return qSolved(sid, n); });
    }
    return !!progress.passed[sid];
  }

  let declared = false, subscribed = false, lastWho = null, trackWatch = null;
  function declareAll() {
    if (declared || !TR()) return;
    const items = [];
    STATIONS.forEach(function (s, si) {
      qkinds(s.id).forEach(function (kind, n) {
        const it = {
          id: qid(s.id, n), group: s.meeting <= 27 ? 'learn26' : 'learn28', pts: PTS[kind], kind: kind,
          titleHe: s.shortHe + ' - שאלה ' + (n + 1), skillHe: s.shortHe
        };
        if (s.optional) it.optional = true;
        items.push(it);
      });
    });
    tcall('declare', items);
    declared = true;
  }
  /** After sign-in or sign-out every built station redraws its questions; route and badge always follow. */
  function onTrackChange() {
    if (!progress) return;
    const w = whoKey();
    if (w !== lastWho) {
      lastWho = w;
      Object.keys(built).forEach(function (id) { if (built[id].refreshChecks) built[id].refreshChecks(); });
    }
    Object.keys(built).forEach(function (id) { built[id].onProgress.forEach(function (fn) { fn(); }); });
    updateRoute();
    reportBadge();
  }
  function hookTrack() {
    if (!TR()) return false;
    declareAll();
    if (!subscribed && typeof TR().onChange === 'function') {
      tcall('onChange', onTrackChange);
      subscribed = true;
    }
    onTrackChange();
    return true;
  }
  /** track.js loads before this file; if it is late (or replaced while the page is open), look for it for a while. */
  function watchTrack() {
    if (hookTrack() || trackWatch) return;
    let tries = 0;
    trackWatch = global.setInterval(function () {
      tries++;
      if (hookTrack() || tries > 60) global.clearInterval(trackWatch);
    }, 500);
  }

  /** Strips the html of an option for the record sent to the sheet. */
  function plain(html) {
    const d = document.createElement('div');
    d.innerHTML = html;
    return (d.textContent || '').replace(/\s+/g, ' ').trim();
  }
  function nb(n) { return '<bdi dir="ltr">' + n + '</bdi>'; }
  /** An answer as the tracker keeps it (plain, at most 40 characters), to recognise the same answer again. */
  function wkey(t) { return String(t).replace(/\s+/g, ' ').trim().slice(0, 40); }

  // ---------------------------------------------------------------------------------------------
  // State of the tab
  // ---------------------------------------------------------------------------------------------
  let root = null, routeEl = null, stageEl = null, current = null;
  const built = {};          // station id -> S (its runtime)
  const builders = {};       // station id -> function (S)

  function stationIndex(id) {
    for (let i = 0; i < STATIONS.length; i++) if (STATIONS[i].id === id) return i;
    return -1;
  }

  // ---------------------------------------------------------------------------------------------
  // A station's runtime: its blocks, its figures and its questions
  // ---------------------------------------------------------------------------------------------
  const KIND = { explain: 'הסבר', try: 'נסו בעצמכם', worked: 'דוגמה פתורה', check: 'בדקו את עצמכם', table: 'סיכום בטבלה' };

  function makeS(id, section) {
    const S = { id: id, idx: stationIndex(id), meta: STATIONS[stationIndex(id)], section: section, qTotal: 0, onProgress: [], refreshChecks: null };

    S.block = function (kind, titleHtml) {
      const c = mk('section', 'card lrn-block lrn-k-' + kind);
      c.dataset.kind = kind;
      c.dataset.title = titleHtml;
      c.innerHTML = '<div class="lrn-block-head"><span class="lrn-kind">' + KIND[kind] + '</span><h3 class="lrn-block-title">' + titleHtml + '</h3></div>';
      section.appendChild(c);
      return c;
    };

    /** Text on one side, figure(s) on the other; on a phone the figure goes under the text. */
    S.split = function (parent, textHtml, opts) {
      const g = mk('div', 'lrn-split' + (opts && opts.wideFig ? ' lrn-split-widefig' : ''));
      const t = mk('div', 'lrn-text', textHtml || '');
      const f = mk('div', 'lrn-side');
      g.appendChild(t);
      g.appendChild(f);
      parent.appendChild(g);
      return { grid: g, text: t, side: f };
    };

    /** A figure: draw() returns an SVG string. It is drawn again only when S.redraw(fig) is called. */
    S.fig = function (parent, draw, opts) {
      const wrap = mk('div', 'canvas-wrap lrn-canvas-wrap'), host = mk('div', 'lrn-svg');
      wrap.appendChild(host);
      if (opts && opts.caption) wrap.appendChild(mk('div', 'lrn-caption', opts.caption));
      parent.appendChild(wrap);
      const fig = { host: host, draw: draw };
      S.redraw(fig);
      return fig;
    };
    S.redraw = function (fig) { try { fig.host.innerHTML = fig.draw(); } catch (err) { logOnce('figure of ' + id, err); } };
    return S;
  }

  // ---------------------------------------------------------------------------------------------
  // Worked example: one line at a time
  // ---------------------------------------------------------------------------------------------
  /**
   * examples: [{ key, tabHtml, introHtml, givenPairs, blocks:[{ titleHe, lines, noteHe }], afterHtml,
   *              fig: { draw(shown, total), caption } }]   draw returns an SVG string; every block has three lines
   */
  function workedBlock(S, titleHtml, examples) {
    const card = S.block('worked', titleHtml);
    const lead = mk('p', 'lrn-lead', 'חשבו קודם בעצמכם במחברת. אחר כך חשפו את הפתרון שורה אחרי שורה: נוסחה, הצבה, תוצאה.');
    card.appendChild(lead);
    const views = [];
    let seg = null;
    if (examples.length > 1) {
      seg = segmented(examples.map(function (ex) { return { key: ex.key, html: ex.tabHtml }; }), examples[0].key, function (k) {
        views.forEach(function (v) { v.wrap.style.display = v.key === k ? '' : 'none'; });
        views.forEach(function (v) { if (v.key === k && v.fig) S.redraw(v.fig); });
      });
      seg.classList.add('lrn-worked-tabs');
      card.appendChild(seg);
    }
    examples.forEach(function (ex, n) {
      const wrap = mk('div', 'lrn-worked-ex');
      if (n > 0) wrap.style.display = 'none';
      card.appendChild(wrap);
      const parts = ex.fig ? S.split(wrap, '') : { text: wrap, side: null };
      const t = parts.text;
      if (ex.introHtml) t.appendChild(mk('div', 'lrn-worked-intro', ex.introHtml));
      if (ex.givenPairs) t.appendChild(mk('div', '', given(ex.givenPairs)));
      const deriv = mk('div', 'lrn-deriv');
      t.appendChild(deriv);
      const empty = mk('div', 'lrn-deriv-empty', 'הפתרון מוסתר. לחצו "השלב הבא" כדי לחשוף את השורה הראשונה.');
      deriv.appendChild(empty);
      const lineEls = [], blockEls = [], noteEls = [], firstOf = [], lastOf = [];
      let g = 0;
      ex.blocks.forEach(function (b, bi) {
        const be = mk('div', 'lrn-dblock');
        if (b.titleHe) be.appendChild(mk('div', 'lrn-dtitle', b.titleHe));
        const lines = mk('div', 'lrn-dlines', null);
        lines.setAttribute('dir', 'ltr');
        be.appendChild(lines);
        firstOf[bi] = g;
        b.lines.forEach(function (ln, li) {
          const le = mk('div', 'lrn-line' + (li === b.lines.length - 1 && b.lines.length > 1 ? ' lrn-line-result' : ''));
          le.textContent = ln;
          lines.appendChild(le);
          lineEls.push(le);
          g++;
        });
        lastOf[bi] = g - 1;
        const ne = b.noteHe ? mk('p', 'lrn-dnote', b.noteHe) : null;
        if (ne) be.appendChild(ne);
        noteEls.push(ne);
        blockEls.push(be);
        deriv.appendChild(be);
      });
      const total = g;
      const after = ex.afterHtml ? mk('div', 'lrn-worked-after', ex.afterHtml) : null;
      if (after) t.appendChild(after);
      const bar = mk('div', 'lrn-worked-bar');
      const counter = mk('span', 'lrn-worked-count');
      const meter = mk('div', 'lrn-meter', ex.blocks.map(function () { return '<span><i></i></span>'; }).join(''));
      meter.setAttribute('aria-hidden', 'true');
      t.insertBefore(meter, deriv);
      const bNext = btn('btn btn-primary btn-sm', 'השלב הבא ←');
      const bAll = btn('btn btn-sm', 'הצג הכול');
      const bReset = btn('btn btn-sm', 'מההתחלה');
      bar.appendChild(bNext); bar.appendChild(bAll); bar.appendChild(bReset); bar.appendChild(counter);
      t.appendChild(bar);
      let shown = 0;
      const view = { key: ex.key, wrap: wrap, fig: null };
      function render() {
        empty.style.display = shown === 0 ? '' : 'none';
        lineEls.forEach(function (le, i) {
          le.classList.toggle('is-hidden', i >= shown);
          le.classList.toggle('is-new', i === shown - 1);
        });
        blockEls.forEach(function (be, bi) { be.classList.toggle('is-hidden', shown <= firstOf[bi]); });
        noteEls.forEach(function (ne, bi) { if (ne) ne.classList.toggle('is-hidden', shown <= lastOf[bi]); });
        if (after) after.classList.toggle('is-hidden', shown < total);
        const nb = blockEls.length, at = shown >= total ? nb : firstOf.filter(function (x) { return x < shown; }).length;
        counter.textContent = shown === 0 ? 'בפתרון ' + nb + ' שלבים' : shown >= total ? 'סיימתם: ' + nb + ' שלבים' : 'שלב ' + at + ' מתוך ' + nb;
        meter.querySelectorAll('i').forEach(function (x, i) { x.style.width = Math.max(0, Math.min(1, (shown - firstOf[i]) / (lastOf[i] - firstOf[i] + 1))) * 100 + '%'; });
        bNext.disabled = shown >= total;
        bAll.disabled = shown >= total;
        if (view.fig) S.redraw(view.fig);
      }
      bNext.addEventListener('click', function () { if (shown < total) { shown++; render(); } });
      bAll.addEventListener('click', function () { shown = total; render(); });
      bReset.addEventListener('click', function () { shown = 0; render(); });
      if (ex.fig) {
        view.fig = S.fig(parts.side, function () { return ex.fig.draw(shown, total); }, { caption: ex.fig.caption });
      }
      views.push(view);
      render();
    });
    return card;
  }

  // ---------------------------------------------------------------------------------------------
  // Check yourselves
  // ---------------------------------------------------------------------------------------------
  /**
   * qs: { type:'mc', promptHtml, options:[{ html, ok, whyHe }], fig? }
   *     { type:'num', promptHtml, expected, unit, traps:[{value,msgHe}], okHe, tolRel, acceptAbs }
   */
  function checkBlock(S, qs, introHtml) {
    const card = S.block('check', 'בדקו את עצמכם');
    card.appendChild(mk('p', 'lrn-lead', introHtml || 'ענו על כל השאלות. התחנה מסומנת כעוברת כשכל התשובות נכונות.'));
    const kinds = qkinds(S.id);
    if (kinds.length !== qs.length || qs.some(function (q, i) { return q.type !== kinds[i]; })) {
      logOnce('questions of ' + S.id, new Error('QKINDS.' + S.id + ' does not match the questions of the station'));
    }
    const status = mk('div', 'lrn-check-status');
    S.qTotal = qs.length;
    const letters = ['א', 'ב', 'ג', 'ד', 'ה'];
    const PLAY = ' <span class="lrn-replay">הניקוד של השאלה כבר נקבע, והתשובה הזאת לא משנה אותו.</span>';
    const runs = [];

    /** A guest's correct answer is kept on this device, as before. */
    function markLocal(i) {
      const solved = (progress.solved[S.id] || []).slice();
      if (solved.indexOf(i) < 0) solved.push(i);
      progress.solved[S.id] = solved;
      if (solved.length >= qs.length) progress.passed[S.id] = true;
      saveProgress();
    }
    function changed() {
      renderStatus();
      updateRoute();
      reportBadge();
      S.onProgress.forEach(function (fn) { fn(); });
    }
    function renderStatus() {
      let n = 0, got = 0, max = 0;
      qs.forEach(function (q, i) {
        if (qSolved(S.id, i)) n++;
        const r = trec(S.id, i);
        if (r) { got += Number(r.earned) || 0; max += PTS[q.type] || 0; }
      });
      const pts = signedIn() ? ' צברתם בתחנה ' + nb(got) + ' מתוך ' + nb(max) + ' נק\'.' : '';
      if (n >= qs.length) {
        status.className = 'lrn-check-status is-done';
        status.innerHTML = '<strong>מצוין!</strong> עניתם נכון על כל ' + qs.length + ' השאלות, והתחנה מסומנת כעוברת.' + pts;
      } else {
        status.className = 'lrn-check-status';
        status.innerHTML = 'עניתם נכון על ' + n + ' מתוך ' + qs.length + ' שאלות.' + pts;
      }
    }

    const list = mk('div', 'lrn-qlist');
    card.appendChild(list);
    qs.forEach(function (q, i) {
      const id = qid(S.id, i), pts = PTS[q.type] || 0;
      const row = mk('div', 'subq-row lrn-q');
      row.dataset.qid = id;
      const pill = mk('span', 'lrn-pts');
      const prompt = mk('div', 'subq-prompt', '<span class="lrn-qnum">' + (i + 1) + '</span> ' + q.promptHtml);
      prompt.insertBefore(pill, prompt.firstChild);
      row.appendChild(prompt);
      if (q.figs) {
        const grid = mk('div', 'lrn-qfigs');
        row.appendChild(grid);
        q.figs.forEach(function (fg) {
          const cell = mk('div', 'lrn-qfig');
          grid.appendChild(cell);
          S.fig(cell, fg.draw, { caption: fg.caption });
        });
      }
      const fb = mk('div', 'feedback-msg');
      const run = { lastWrong: null };
      runs.push(run);

      /** The points next to the question: its worth, what it is worth now, or what it earned. */
      run.pill = function () {
        const r = trec(S.id, i);
        let cls = 'lrn-pts', html = nb(pts) + ' נק\'', tip = signedIn() ? '' : 'הניקוד נרשם למי שנכנס בשמו';
        if (r && r.state === 'solved') {
          const e = Number(r.earned) || 0;
          cls += e >= pts ? ' is-full' : ' is-part';
          html = '✓ ' + (e >= pts ? nb(pts) : nb(e) + ' מתוך ' + nb(pts)) + ' נק\'';
        } else if (r && r.state === 'revealed') {
          cls += ' is-zero';
          html = nb(0) + ' מתוך ' + nb(pts) + ' נק\'';
        } else if (r && ((Number(r.wrong) || 0) + (Number(r.hints) || 0)) > 0) {
          cls += ' is-drop';
          html = 'שווה עכשיו ' + nb(Math.max(1, pts - (Number(r.wrong) || 0) - (Number(r.hints) || 0))) + ' מתוך ' + nb(pts) + ' נק\'';
        }
        pill.className = cls;
        pill.innerHTML = html;
        if (tip) pill.title = tip; else pill.removeAttribute('title');
      };

      if (q.type === 'mc') {
        const grid = mk('div', 'mc-options-grid lrn-mc');
        const okIdx = q.options.map(function (o) { return !!o.ok; }).indexOf(true);
        const expectedText = okIdx >= 0 ? letters[okIdx] + ': ' + plain(q.options[okIdx].html) : '';
        q.options.forEach(function (op, k) {
          const b = btn('mc-option', '<span class="mc-letter">' + letters[k] + '</span><span>' + op.html + '</span>', function () {
            const fin = qFinal(S.id, i);
            if (fin && !signedIn()) return;                 // a guest's solved question stays as it is (as before)
            grid.querySelectorAll('.mc-option').forEach(function (x) { x.classList.remove('wrong', 'selected', 'correct'); });
            const ans = letters[k] + ': ' + plain(op.html);
            if (op.ok) {
              b.classList.add('correct');
              fb.className = 'feedback-msg show correct';
              fb.innerHTML = 'נכון. ' + op.whyHe + (fin ? PLAY : '');
              if (!fin) {
                tcall('solved', id, ans, expectedText);
                if (!signedIn()) markLocal(i);
                row.classList.add('is-solved');
                run.pill();
                changed();
              }
            } else {
              b.classList.add('wrong');
              fb.className = 'feedback-msg show wrong';
              fb.innerHTML = op.whyHe + ' נסו שוב.' + (fin ? PLAY : '');
              if (!fin && run.lastWrong !== wkey(ans)) {    // the same wrong answer twice in a row counts once
                run.lastWrong = wkey(ans);
                tcall('wrong', id, ans);
                run.pill();
              }
            }
          });
          grid.appendChild(b);
        });
        row.appendChild(grid);
        run.answered = function () {
          grid.querySelectorAll('.mc-option').forEach(function (x, k) {
            x.classList.remove('wrong', 'selected');
            x.classList.toggle('correct', !!q.options[k].ok);
          });
          row.classList.add('is-solved');
          fb.className = 'feedback-msg show correct';
          fb.innerHTML = 'נכון. ' + (okIdx >= 0 ? q.options[okIdx].whyHe : '');
        };
        run.open = function () {
          grid.querySelectorAll('.mc-option').forEach(function (x) { x.classList.remove('wrong', 'selected', 'correct'); });
          row.classList.remove('is-solved');
          fb.className = 'feedback-msg';
          fb.innerHTML = '';
        };
      } else {
        const ctl = mk('div', 'subq-controls');
        const wrap = mk('span', 'subq-input-wrap');
        const inp = mk('input', 'subq-input');
        inp.type = 'text';
        inp.inputMode = 'decimal';
        inp.setAttribute('dir', 'ltr');
        inp.setAttribute('aria-label', 'תשובה');
        wrap.appendChild(inp);
        wrap.appendChild(mk('span', 'lrn-unit', esc(q.unit)));
        const bCheck = btn('btn btn-sm btn-primary', 'בדיקה');
        ctl.appendChild(wrap);
        ctl.appendChild(bCheck);
        row.appendChild(ctl);
        const check = function () {
          const fin = qFinal(S.id, i);
          const typed = String(inp.value || '').trim();
          let raw = inp.value;
          if (q.acceptAbs) {
            const v = E.parseNumber(raw);
            if (Number.isFinite(v)) raw = String(Math.abs(v));
          }
          const res = E.validateAnswer(q.expected, raw, { traps: q.traps || [], tolRel: q.tolRel, tolAbs: q.tolAbs });
          inp.classList.toggle('correct', res.status === 'correct');
          inp.classList.toggle('wrong', res.status !== 'correct');
          const ans = typed + (q.unit ? ' ' + q.unit : '');
          if (res.status === 'correct') {
            fb.className = 'feedback-msg show correct';
            fb.innerHTML = 'נכון: ' + L(q.resultText) + '. ' + (q.okHe || '') + (fin && signedIn() ? PLAY : '');
            row.classList.add('is-solved');
            if (!fin) {
              tcall('solved', id, ans, q.resultText);
              if (!signedIn()) markLocal(i);
              run.pill();
              changed();
            }
          } else {
            fb.className = 'feedback-msg show ' + (res.status === 'invalid' ? 'hint' : 'wrong');
            fb.innerHTML = res.feedbackHe + (fin && signedIn() ? PLAY : '');
            if (!fin && res.status !== 'invalid' && run.lastWrong !== wkey(ans)) {   // an unreadable answer is not a wrong one
              run.lastWrong = wkey(ans);
              tcall('wrong', id, ans);
              run.pill();
            }
          }
        };
        bCheck.addEventListener('click', check);
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') check(); });
        run.answered = function () {
          inp.value = E.smart(q.expected);
          inp.classList.remove('wrong');
          inp.classList.add('correct');
          row.classList.add('is-solved');
          fb.className = 'feedback-msg show correct';
          fb.innerHTML = 'נכון: ' + L(q.resultText) + '. ' + (q.okHe || '');
        };
        run.open = function () {
          inp.value = '';
          inp.classList.remove('wrong', 'correct');
          row.classList.remove('is-solved');
          fb.className = 'feedback-msg';
          fb.innerHTML = '';
        };
      }
      /** Draws the question from its final state: the student's record, or this device for a guest. */
      run.paint = function () {
        // the last wrong answer of the record (after a reload or a sign-in), so repeating it does not count twice
        const last = trec(S.id, i);
        run.lastWrong = last && last.state === 'open' && last.wrong && last.attempts && last.attempts.length ? wkey(last.attempts[last.attempts.length - 1]) : null;
        if (qFinal(S.id, i)) {
          run.answered();
          const r = trec(S.id, i);
          if (r && r.state === 'revealed') { row.classList.remove('is-solved'); row.classList.add('is-revealed'); }
          else row.classList.remove('is-revealed');
        } else {
          run.open();
          row.classList.remove('is-revealed');
        }
        run.pill();
      };
      row.appendChild(fb);
      list.appendChild(row);
      run.paint();
    });
    card.appendChild(status);
    renderStatus();
    S.refreshChecks = function () { runs.forEach(function (r) { r.paint(); }); renderStatus(); };
    S.onProgress.push(function () { runs.forEach(function (r) { r.pill(); }); renderStatus(); });
    return card;
  }

  /** A numeric question whose expected value and result text come from the engine. */
  function numQ(promptHtml, expected, unit, resultText, okHe, traps, extra) {
    return Object.assign({ type: 'num', promptHtml: promptHtml, expected: expected, unit: unit, resultText: resultText, okHe: okHe, traps: traps || [] }, extra || {});
  }

  // ---------------------------------------------------------------------------------------------
  // Where next
  // ---------------------------------------------------------------------------------------------
  function labButton(labelHtml, payloadFn) {
    return btn('btn btn-sm lrn-lab-btn', '🔬 ' + labelHtml, function () { global.BjtApp.go('lab', payloadFn()); });
  }

  function footer(S) {
    const i = S.idx;
    const f = mk('div', 'intro-flow-footer lrn-footer');
    const ctx = mk('div', 'intro-flow-context');
    ctx.appendChild(mk('span', 'badge badge-accent', 'תחנה ' + (i + 1) + ' מתוך ' + STATIONS.length));
    const reason = mk('span', 'intro-next-reason');
    ctx.appendChild(reason);
    const upd = function () {
      reason.innerHTML = isPassed(S.id)
        ? 'עברתם את התחנה. ' + (i < STATIONS.length - 1 ? 'אפשר להמשיך לתחנה הבאה, או לתרגל עוד בסדנה.' : 'סיימתם את המסלול - עכשיו לתרגול.')
        : 'כדי לסמן את התחנה כעוברת, ענו נכון על כל השאלות של "בדקו את עצמכם".';
    };
    upd();
    S.onProgress.push(upd);
    const act = mk('div', 'intro-flow-actions');
    if (i > 0) act.appendChild(btn('btn btn-sm', '→ התחנה הקודמת', function () { goStation(STATIONS[i - 1].id); }));
    if (i < STATIONS.length - 1) {
      act.appendChild(btn('btn btn-primary', 'לתחנה הבאה: ' + STATIONS[i + 1].shortHe + ' ←', function () { goStation(STATIONS[i + 1].id); }));
    }
    act.appendChild(btn('btn btn-sm' + (i === STATIONS.length - 1 ? ' btn-primary' : ''), '✍️ לתרגול בסדנה', function () {
      global.BjtApp.go('workshop', { view: 'curated' });
    }));
    if (S.lab) act.appendChild(labButton('למעבדה', S.lab));
    f.appendChild(ctx);
    f.appendChild(act);
    S.section.appendChild(f);
  }

  // ---------------------------------------------------------------------------------------------
  // The stations
  // ---------------------------------------------------------------------------------------------
  const D = E.derive, cV = E.cV, cI = E.cI, cR = E.cR;
  const COMPS = { VCC: 1, RB: 1, RC: 1, RE: 1, R2: 1, VD: 1, VLED: 1, Vi: 1 };
  const doP = function (html) { return '<p class="lrn-do">' + html + '</p>'; };
  const derivHtml = function (d) { return d.map(function (b) { return '<div class="lrn-dtitle">' + b.titleHe + '</div>' + fbox(b.lines) + (b.noteHe ? note(b.noteHe) : ''); }).join(''); };
  const statusBox = function (on, html) { return '<div class="lrn-status ' + (on ? 'is-on' : 'is-off') + '">' + html + '</div>'; };
  /**
   * The small coloured circuit beside a worked example. seq: what each derivation block finds, in order; loops: the loop each
   * block works in. What was found is green, what is sought now is orange, what is given is light blue.
   */
  function stepFig(cfg, seq, loops, o) {
    o = o || {};
    return function (shown) {
      const k = Math.min(seq.length, Math.floor(shown / 3)), c = {}, found = seq.slice(0, k), later = seq.slice(k + 1);
      (o.given || []).forEach(function (x) { c[x] = 'given'; });
      Object.keys(COMPS).forEach(function (x) { c[x] = 'given'; });
      found.forEach(function (x) { c[x] = 'found'; });
      return V().fromCfg(cfg, { c: c, show: (o.given || []).concat(found.filter(function (x) { return !COMPS[x]; })), ask: k < seq.length ? [seq[k]] : [], plain: later.filter(function (x) { return COMPS[x]; }).concat(o.plain || []), loop: loops[k] || null, vo: o.vo });
    };
  }
  const stepCap = 'תכלת: נתון. ירוק: כבר מצאנו. כתום: מחפשים עכשיו. החוג הצבוע הוא החוג שעובדים בו.';
  const pairs = function (cfg, keys) { const s = E.circuit(Object.assign({ RB_ohm: 1, RC_ohm: 1 }, cfg)), m = { VCC: cV(s.VCC_V), RB: cR(s.RB_ohm), R1: cR(s.RB_ohm), R2: cR(s.R2_ohm), RC: cR(s.RC_ohm), R: cR(s.RC_ohm), RE: cR(s.RE_ohm), VD: cV(s.VD_V), VLED: cV(s.VLED_V), Vi: cV(s.Vi_V), 'β': String(s.beta), VBE: cV(s.VBE_V), 'VCE(sat)': cV(s.VCEsat_V) }; return keys.map(function (k) { return [k, m[k]]; }); };
  const readout = function (s) { return chips([{ lbl: 'זרם הבסיס', val: 'IB = ' + cI(s.IB_mA), color: '--vz-b' }, { lbl: 'זרם הקולט', val: 'IC = ' + cI(s.IC_mA), color: '--vz-c' }, { lbl: 'המתח על הטרנזיסטור', val: 'VCE = ' + cV(s.VCE_V), color: '--vz-q' }, { lbl: 'המצב', val: E.STATES[s.state].nameHe, color: '--vz-src' }]); };
  const opt = function (html, ok, whyHe) { return { html: html, ok: !!ok, whyHe: whyHe }; };
  const mcq = function (promptHtml, options, figs) { return { type: 'mc', promptHtml: promptHtml, options: options, figs: figs }; };

  // ---- 1: three legs and a tap ----
  builders.s1 = function (S) {
    let card = S.block('explain', 'שלוש רגליים, ולכל אחת תפקיד');
    let sp = S.split(card, p('לטרנזיסטור שלוש רגליים:') + ul([
      '<strong class="c-b">בסיס</strong>, ' + T('B') + ': הידית. נכנס בו זרם קטן מאוד.',
      '<strong class="c-c">קולט</strong>, ' + T('C') + ': הכניסה של הזרם הגדול.',
      '<strong class="c-e">אמיטר</strong>, ' + T('E') + ': היציאה. יוצאים ממנו שני הזרמים יחד.'
    ]) + p('החץ בסמל נמצא תמיד באמיטר, והוא מראה את כיוון הזרם: החוצה. זה טרנזיסטור מסוג ' + T('NPN') + '.') + p('<strong>הרעיון של כל היחידה:</strong> זרם קטן בבסיס שולט בזרם גדול בקולט.'));
    S.fig(sp.side, function () { return V().symbol({ IB: 'IB', IC: 'IC', IE: 'IE' }); });

    card = S.block('try', 'הטרנזיסטור כברז');
    const st = { ib: 20 };
    sp = S.split(card, p('בברז לא דוחפים את המים ביד. מסובבים ידית, והמים זורמים מהצינור. כך גם כאן: הזרם הגדול בא מהספק, והבסיס רק קובע כמה הברז פתוח.') + doP('סגרו את הברז עד הסוף. אחר כך פתחו אותו לאט, ושימו לב מי מהזרמים גדול ומי קטן.'));
    sp.text.appendChild(slider('זרם הבסיס ' + T('IB'), { min: 0, max: 40, step: 5, value: st.ib, fmt: function (v) { return 'IB = ' + v + ' µA'; }, onInput: function (v) { st.ib = v; upd(); } }));
    const out = mk('div', ''); sp.text.appendChild(out);
    const f = S.fig(sp.side, function () { return V().tap(st.ib / 40); });
    function upd() {
      const ic = 100 * st.ib / 1000;
      out.innerHTML = bars([{ lbl: T('IB'), value: st.ib / 1000, max: 4, color: '--vz-b', val: st.ib ? cI(st.ib / 1000) : '0' }, { lbl: T('IC'), value: ic, max: 4, color: '--vz-c', val: cI(ic) }]) +
        statusBox(st.ib > 0, st.ib ? 'הברז פתוח. זרם הקולט גדול פי מאה מזרם הבסיס.' : '<strong>אין זרם בסיס, ולכן אין גם זרם קולט.</strong> הברז סגור.');
      S.redraw(f);
    }
    upd();
    checkBlock(S, [
      mcq('איזו רגל היא הידית, זו ששולטת בזרם הגדול?', [opt('האמיטר', 0, 'מהאמיטר הזרמים רק יוצאים.'), opt('הבסיס', 1, 'הזרם הקטן בבסיס קובע כמה זרם יעבור בקולט.'), opt('הקולט', 0, 'בקולט זורם הזרם הגדול עצמו.')]),
      mcq('מה קורה כשזרם הבסיס הוא אפס?', [opt('זרם הקולט נעשה גדול מאוד', 0, 'להפך: בלי זרם בסיס הברז סגור.'), opt('גם זרם הקולט אפס', 1, 'הברז סגור. זה המצב שנקרא קיטעון.'), opt('זרם הקולט לא משתנה', 0, 'זרם הקולט תלוי בזרם הבסיס.')]),
      mcq('לאן פונה החץ בסמל, ומה הוא מראה?', [opt('הוא בקולט, ומראה את כיוון האלקטרונים', 0, 'החץ נמצא תמיד באמיטר.'), opt('הוא באמיטר, ומראה את כיוון הזרם החוצה', 1, 'כך מזהים את האמיטר בכל שרטוט.')])
    ]);
    S.lab = function () { return { mode: 'bias' }; };
  };

  // ---- 2: the currents ----
  builders.s2 = function (S) {
    let card = S.block('explain', 'שתי נוסחאות לשלושה זרמים');
    let sp = S.split(card, p('ההגבר ' + L('β') + ' (נקרא גם ' + T('hfe') + ') אומר פי כמה זרם הקולט גדול מזרם הבסיס. הוא מספר בלי יחידות, והוא נתון בשאלה.') + fbox(['IC = β · IB', 'IE = IC + IB']) +
      ul(['<strong>מהבסיס אל הקולט כופלים</strong> ב-' + L('β') + '.', '<strong>מהקולט אל הבסיס מחלקים</strong> ב-' + L('β') + '.', 'מה שנכנס יוצא: האמיטר נושא את שני הזרמים.']) + note('מחליפים את ' + L('IC') + ' ב-' + L('β · IB') + ' ומקבלים ' + L('IE = (β + 1) · IB') + '. לכן כשנתון זרם האמיטר מחלקים ב-' + L('β + 1') + '.'));
    S.fig(sp.side, function () { return V().symbol({ IB: 'IB', IC: 'IC = β · IB', IE: 'IE = IC + IB' }); });

    card = S.block('try', 'משנים את הזרם ואת ההגבר');
    const st = { ib: 30, b: 100 };
    sp = S.split(card, doP('הכפילו את ' + L('β') + ' פי שניים. מה קרה ל-' + L('IC') + '? ולמה כמעט לא רואים הבדל בין ' + L('IC') + ' ל-' + L('IE') + '?'));
    sp.text.appendChild(slider('זרם הבסיס', { min: 5, max: 60, step: 5, value: 30, fmt: function (v) { return 'IB = ' + v + ' µA'; }, onInput: function (v) { st.ib = v; upd(); } }));
    sp.text.appendChild(slider('ההגבר', { min: 50, max: 200, step: 10, value: 100, fmt: function (v) { return 'β = ' + v; }, onInput: function (v) { st.b = v; upd(); } }));
    const out = mk('div', ''); sp.text.appendChild(out);
    const f = S.fig(sp.side, function () { const ic = st.b * st.ib / 1000; return V().symbol({ IB: cI(st.ib / 1000), IC: cI(ic), IE: E.fmtNum(ic + st.ib / 1000, 3) + 'mA' }); });
    function upd() { out.innerHTML = fbox(D.IC(st.b, st.ib / 1000).lines); S.redraw(f); }
    upd();

    workedBlock(S, 'מזרם אחד אל כל השאר', [
      { key: 'b', tabHtml: 'נתון זרם הבסיס', introHtml: p('הטרנזיסטור במצב פעיל. מחפשים את זרם הקולט ואת זרם האמיטר. מתחילים מהזרם הנתון.'), givenPairs: [['β', '120'], ['IB', '25µA']], blocks: [D.IC(120, 0.025), Object.assign(D.IE(3, 0.025), { lines: ['IE = IC + IB', '= 3mA + 0.025mA', '= 3.025 mA'], noteHe: 'לפני שמחברים מעבירים ליחידה אחת: ' + L('25µA = 0.025mA') + '.' })], fig: { draw: function (n) { return V().symbol({ IB: { t: 'IB = 25µA', c: 'given' }, IC: n >= 3 ? { t: 'IC = 3mA', c: 'found' } : { t: 'IC = ?', c: 'ask' }, IE: n >= 6 ? { t: 'IE = 3.025mA', c: 'found' } : n >= 3 ? { t: 'IE = ?', c: 'ask' } : 'IE' }); } } },
      { key: 'e', tabHtml: 'נתון זרם האמיטר', introHtml: p('מד הזרם מחובר באמיטר. מתחילים מהזרם הנתון, וחוזרים ממנו אל הבסיס.'), givenPairs: [['β', '80'], ['IE', '3.24mA']], blocks: [D.IBfromIE(3.24, 80), D.IC(80, 0.04)], fig: { draw: function (n) { return V().symbol({ IE: { t: 'IE = 3.24mA', c: 'given' }, IB: n >= 3 ? { t: 'IB = 40µA', c: 'found' } : { t: 'IB = ?', c: 'ask' }, IC: n >= 6 ? { t: 'IC = 3.2mA', c: 'found' } : n >= 3 ? { t: 'IC = ?', c: 'ask' } : 'IC' }); } } }
    ]);
    checkBlock(S, [
      numQ('נתון ' + L('β = 150') + ' ו-' + L('IB = 20µA') + '. חשבו את ' + L('IC') + '.', 150 * 0.02, 'mA', 'IC = 3 mA', '', [{ value: 3000, msgHe: 'זה ב-' + L('µA') + '. התשובה ב-' + L('mA') + '.' }]),
      numQ('נתון ' + L('β = 80') + ' ו-' + L('IC = 4mA') + '. חשבו את ' + L('IB') + '.', 4 / 80 * 1000, 'µA', 'IB = 50 µA', '', [{ value: 0.05, msgHe: 'זה ב-' + L('mA') + '. התשובה ב-' + L('µA') + '.' }, { value: 320, msgHe: 'מהקולט אל הבסיס מחלקים, לא כופלים.' }]),
      numQ('נמדדו ' + L('IC = 2.4mA') + ' ו-' + L('IB = 20µA') + '. חשבו את ' + L('β') + '.', 2.4 / 0.02, '', 'β = 120', '', [{ value: 0.12, msgHe: 'היחידות שונות. קודם מעבירים את שני הזרמים לאותה יחידה.' }]),
      numQ('נתון ' + L('β = 99') + ' ו-' + L('IE = 2.5mA') + '. חשבו את ' + L('IB') + '.', 2.5 / 100 * 1000, 'µA', 'IB = 25 µA', '', [{ value: 2.5 / 99 * 1000, msgHe: 'חילקתם ב-' + L('β') + '. מזרם האמיטר מחלקים ב-' + L('β + 1') + '.' }], { tolRel: 0.005 })
    ]);
  };

  // ---- 3: three states ----
  builders.s3 = function (S) {
    let card = S.block('explain', 'שלושה מצבים, כמו בברז');
    card.appendChild(mk('div', '', p('הטרנזיסטור יכול להיות באחד משלושה מצבים. לכל מצב יש מודל: מה רואים אם "פותחים" את הטרנזיסטור ומחליפים אותו ברכיבים פשוטים.') +
      table([['המצב', 'הברז', 'בין קולט לאמיטר', 'מה ידוע'], ['1. קיטעון', 'סגור', 'נתק', { f: 'IC = 0' }], ['2. פעיל', 'פתוח חלקית', 'מקור זרם', { f: 'IC = β · IB' }], ['3. רוויה', 'פתוח עד הסוף', 'כמעט קצר', { f: 'VCE = 0.2V' }]], { rowHead: true })));
    card = S.block('try', 'מה יש בפנים בכל מצב');
    let k = 'active';
    const TXT = {
      off: 'המתח בבסיס קטן מ-' + L('0.7V') + ', ואין זרם בסיס. בין הקולט לאמיטר נתק, ולכן אין זרם, וכל מתח הספק נופל על הטרנזיסטור.',
      active: 'בבסיס נופלים ' + L('0.7V') + ', כמו על דיודה. בין הקולט לאמיטר מקור זרם, שהבסיס קובע את ערכו. רק במצב הזה מותר לכתוב ' + L('IC = β · IB') + '.',
      sat: 'הברז פתוח עד הסוף. הטרנזיסטור כמעט קצר, ונשארים עליו רק ' + L('0.2V') + '. את הזרם קובע עכשיו המעגל שמסביב, ולא הבסיס.'
    };
    let sp = S.split(card, doP('עברו בין שלושת המצבים. מה משתנה בבסיס? מה משתנה בין הקולט לאמיטר?'));
    sp.text.appendChild(segmented(['off', 'active', 'sat'].map(function (x) { return { key: x, html: E.STATES[x].num + '. ' + E.STATES[x].nameHe }; }), k, function (x) { k = x; upd(); }));
    const out = mk('div', ''); sp.text.appendChild(out);
    const f1 = S.fig(sp.side, function () { return V().inside(k); });
    function upd() { out.innerHTML = statusBox(k !== 'off', TXT[k]) + p('כמתג: <strong>' + E.STATES[k].switchHe + '</strong>.'); S.redraw(f1); }
    upd();
    card.appendChild(mk('div', '', note('מגבר עובד במצב 2. מתג עובר בין מצב 1 למצב 3, ולא עוצר באמצע.')));
    const Q = function (vbe, vce, VCC, ok, why) { return mcq('ספק של ' + L(cV(VCC)) + '. נמדדו ' + L('VBE = ' + cV(vbe)) + ' ו-' + L('VCE = ' + cV(vce)) + '. באיזה מצב הטרנזיסטור?', ['off', 'active', 'sat'].map(function (x) { return opt(E.STATES[x].nameHe, x === ok, why); })); };
    checkBlock(S, [
      Q(0.7, 4, 9, 'active', 'יש ' + L('0.7V') + ' בבסיס, ו-' + L('VCE') + ' נמצא בין ' + L('0.2V') + ' למתח הספק: מצב פעיל.'),
      Q(0.2, 9, 9, 'off', L('0.2V') + ' בבסיס לא מספיקים. אין זרם, וכל מתח הספק על הטרנזיסטור: קיטעון.'),
      Q(0.7, 0.2, 15, 'sat', 'על הטרנזיסטור נשארים רק ' + L('0.2V') + ': רוויה.'),
      mcq('באיזה מצב מותר לכתוב ' + L('IC = β · IB') + '?', [opt('בכל המצבים', 0, 'ברוויה הזרם קטן מזה, ובקיטעון אין זרם.'), opt('רק במצב פעיל', 1, 'לכן בודקים בסוף כל פתרון שהטרנזיסטור באמת במצב פעיל.'), opt('רק ברוויה', 0, 'ברוויה הענף של הקולט קובע את הזרם.')])
    ]);
  };

  // ---- 4: two loops, four steps ----
  builders.s4 = function (S) {
    const c0 = { VCC_V: 9, RB_ohm: 332e3, RC_ohm: 1500, beta: 100 };
    let card = S.block('explain', 'שני חוגים במעגל אחד');
    let side = 'b';
    let sp = S.split(card, p('מהספק יוצאים שני מסלולים אל האדמה. כל מסלול הוא חוג, ובכל חוג כותבים משוואת מתחים אחת:'));
    const loopTxt = { b: '<strong class="c-b">חוג הבסיס:</strong> ספק, ' + T('RB') + ', בסיס, אמיטר, אדמה.' + fbox(['VCC = IB · RB + VBE']), c: '<strong class="c-c">חוג הקולט:</strong> ספק, ' + T('RC') + ', קולט, אמיטר, אדמה.' + fbox(['VCC = IC · RC + VCE']) };
    sp.text.appendChild(segmented([{ key: 'b', html: 'חוג הבסיס' }, { key: 'c', html: 'חוג הקולט' }], side, function (x) { side = x; updL(); }));
    const lo = mk('div', ''); sp.text.appendChild(lo);
    const fl = S.fig(sp.side, function () { return V().fromCfg(c0, { plain: ['VCC', 'RB', 'RC'], loop: side }); });
    function updL() { lo.innerHTML = loopTxt[side] + note(side === 'b' ? 'כאן יש רק נעלם אחד, ' + L('IB') + ', כי ' + L('VBE = 0.7V') + ' ידוע. לכן מתחילים בחוג הזה.' : 'כאן שני נעלמים, ' + L('IC') + ' ו-' + L('VCE') + '. לכן קודם מוצאים את ' + L('IC') + ' מהבסיס.'); S.redraw(fl); }
    updL();
    card.appendChild(mk('div', '', '<h4>ארבעה צעדים לנקודת העבודה</h4>' + ol(['חוג הבסיס נותן את ' + L('IB') + '.', 'כופלים ב-' + L('β') + ', ומקבלים את ' + L('IC') + '.', 'חוג הקולט נותן את ' + L('VCE') + '.', 'מבחן ' + L('VCE') + ': אם התוצאה גדולה מ-' + L('0.2V') + ', המצב באמת פעיל.']) + p('נקודת העבודה ' + T('Q') + ' היא שני מספרים: המתח ' + L('VCE') + ' והזרם ' + L('IC') + '.')));

    const c2 = { VCC_V: 15, RC_ohm: 2000, RB_ohm: 357500, beta: 100 };
    workedBlock(S, 'מהמעגל אל הנקודה, ובחזרה', [
      { key: 'q', tabHtml: 'מוצאים את הנקודה', introHtml: p('<strong>מה יש בתרשים:</strong> ספק אחד, נגד בבסיס ונגד בקולט. האמיטר על האדמה.') + p('<strong>מחפשים:</strong> את ' + L('IC') + ' ואת ' + L('VCE') + '. <strong>מתחילים</strong> בחוג הבסיס, כי יש בו נעלם אחד.'), givenPairs: pairs(c0, ['VCC', 'RB', 'RC', 'β', 'VBE']), blocks: E.deriveAll(c0), fig: { draw: stepFig(c0, ['IB', 'IC', 'VCE'], ['b', 'c', 'c']), caption: stepCap } },
      { key: 'd', tabHtml: 'מוצאים את הנגדים', introHtml: p('הפעם הנקודה ידועה, והנגדים חסרים. <strong>מתחילים</strong> בחוג הקולט, כי שם ידועים גם ' + L('IC') + ' וגם ' + L('VCE') + '.'), givenPairs: pairs(c2, ['VCC', 'β', 'VBE']).concat([['VCE', '7V'], ['IC', '4mA']]), blocks: [D.RC(c2, 7, 4), D.IBfromIC(4, 100), D.RB(c2, 0.04)], fig: { draw: stepFig(c2, ['RC', 'IB', 'RB'], ['c', 'b', 'b'], { given: ['IC', 'VCE'] }), caption: stepCap } }
    ]);

    card = S.block('try', 'משנים את נגד הבסיס');
    const st = { rb: 332 };
    sp = S.split(card, doP('הקטינו את ' + T('RB') + ' לאט. מה קורה ל-' + L('IB') + ', ל-' + L('IC') + ' ול-' + L('VCE') + '? מתי הנקודה מפסיקה להיות במצב פעיל?'));
    const cfg = function () { return Object.assign({}, c0, { RB_ohm: st.rb * 1000 }); };
    sp.text.appendChild(slider('נגד הבסיס', { min: 83, max: 830, step: 1, value: 332, fmt: function (v) { return 'RB = ' + v + ' kΩ'; }, onInput: function (v) { st.rb = v; upd(); } }));
    const out = mk('div', ''); sp.text.appendChild(out);
    const f = S.fig(sp.side, function () { return V().fromCfg(cfg(), { show: ['IB', 'IC', 'VCE'], live: true }); });
    const ft = S.fig(sp.text, function () { return V().vceTest(E.solve(cfg()).VCEassumed_V, 9); }, { caption: 'מבחן VCE: הנקודה צריכה ליפול בתחום הירוק'.replace('VCE', T('VCE')) });
    function upd() { out.innerHTML = readout(E.solve(cfg())); S.redraw(f); S.redraw(ft); }
    upd();
    S.lab = function () { return { mode: 'bias', cfg: cfg() }; };

    const q = { VCC_V: 12, RB_ohm: 452e3, RC_ohm: 2000, beta: 120 }, s = E.solve(q);
    const qf = [{ draw: function () { return V().fromCfg(q, { loop: 'both' }); } }];
    checkBlock(S, [
      Object.assign(numQ('במעגל הזה ' + L('β = 120') + '. חשבו את ' + L('IB') + '.', s.IB_mA * 1000, 'µA', 'IB = ' + E.fmtI(s.IB_mA), '', [{ value: 12 / 452 * 1000, msgHe: 'שכחתם להחסיר את ' + L('VBE = 0.7V') + '.' }, { value: s.IB_mA, msgHe: 'זה ב-' + L('mA') + '. התשובה ב-' + L('µA') + '.' }]), { figs: qf }),
      numQ('באותו מעגל: חשבו את ' + L('IC') + '.', s.IC_mA, 'mA', 'IC = ' + E.fmtI(s.IC_mA), ''),
      numQ('באותו מעגל: חשבו את ' + L('VCE') + '.', s.VCE_V, 'V', 'VCE = ' + E.fmtV(s.VCE_V), '', [{ value: s.VRC_V - 1e-9 === s.VCE_V ? NaN : s.VCE_V - 0.7, msgHe: L('VBE') + ' שייך לחוג הבסיס, ולא לחוג הקולט.' }]),
      mcq('מה אומר מבחן ' + L('VCE') + ' על התוצאה?', [opt('המצב פעיל, וההנחה נכונה', 1, L('VCE = 6V') + ' נמצא בין ' + L('0.2V') + ' ל-' + L('12V') + '.'), opt('הטרנזיסטור ברוויה', 0, 'ברוויה ' + L('VCE = 0.2V') + '. כאן קיבלנו ' + L('6V') + '.'), opt('הטרנזיסטור בקיטעון', 0, 'בקיטעון אין זרם, וכאן יש.')])
    ]);
  };

  // ---- 5: the load line ----
  builders.s5 = function (S) {
    const c0 = { VCC_V: 15, RB_ohm: 357500, RC_ohm: 3000, beta: 60 }, ll = E.loadLine(c0), s0 = E.solve(c0);
    let card = S.block('explain', 'אותו קו כמו בדיודה, עם שמות חדשים');
    let sp = S.split(card, p('חוג הקולט נותן משוואה של קו ישר. הקו הזה הוא <strong class="c-c">קו העבודה</strong>: כל הזוגות של מתח וזרם שהספק והנגד מרשים.') + table([['בדיודה', 'בטרנזיסטור'], [{ f: 'E' }, { f: 'VCC' }], [{ f: 'R' }, { f: 'RC' }], [{ f: 'VD , ID' }, { f: 'VCE , IC' }], [{ f: 'A: E / R' }, { f: 'A: VCC / RC' }], [{ f: 'B: E' }, { f: 'B: VCC' }]]) + p('לטרנזיסטור אין אופיין אחד אלא משפחה: קו לכל זרם בסיס. זרם הבסיס בוחר את האופיין, ונקודת המפגש עם קו העבודה היא <strong class="c-qq">' + T('Q') + '</strong>.'));
    S.fig(sp.side, function () { return V().graphOf(c0, {}); });

    card = S.block('try', 'בונים את הקו ואת הנקודה בארבע לחיצות');
    const b = { step: 0 };
    sp = S.split(card, p('המעגל: ' + L('VCC = 15V') + ', ' + L('RC = 3kΩ') + ', ' + L('RB = 357.5kΩ') + ', ' + L('β = 60') + '.'));
    const steps = mk('div', 'lrn-steps3');
    ['מדמיינים קצר: הקצה ' + T('A'), 'מדמיינים נתק: הקצה ' + T('B'), 'מחברים את הקצוות בסרגל', 'בוחרים את האופיין של ' + L('IB')].forEach(function (h, i) { steps.appendChild(btn('btn', '<span class="lrn-stepn">' + (i + 1) + '</span> ' + h, function () { b.step = i + 1; updB(); })); });
    steps.appendChild(btn('btn btn-sm', 'מההתחלה', function () { b.step = 0; updB(); }));
    sp.text.appendChild(steps);
    const bt = mk('div', 'lrn-steptext'); sp.text.appendChild(bt);
    const fb = S.fig(sp.side, function () {
      const cs = [0.02, 0.04, 0.06, 0.08];
      return V().graph({ vMax: 17, iMax: 6, beta: 60, curves: b.step >= 4 ? cs : [], on: 0.04, line: b.step >= 3 ? { V: 15, I: 5 } : null, A: b.step >= 1, B: b.step >= 2,
        pts: b.step >= 3 ? [] : [].concat(b.step >= 1 ? [{ V: 0, I: 5, label: 'A', c: 'var(--vz-c)' }] : [], b.step >= 2 ? [{ V: 15, I: 0, label: 'B', c: 'var(--vz-c)' }] : []), Q: b.step >= 4 ? { V: s0.VCE_V, I: s0.IC_mA, proj: true } : null });
    });
    function updB() {
      bt.innerHTML = [p('הגרף ריק. לחצו על השלב הראשון.'), p('הקולט והאמיטר מקוצרים, ולכן ' + L('VCE = 0') + ', וכל מתח הספק על ' + T('RC') + '.') + fbox(D.A(c0).lines), p('אין זרם, ולכן אין מפל על ' + T('RC') + '. כל מתח הספק על הטרנזיסטור.') + fbox(['VCE(B) = VCC', '= 15 V']), p('זה קו העבודה. הוא תלוי רק ב-' + L('VCC') + ' וב-' + L('RC') + '. הבסיס לא מופיע בו.'),
        p('זרם הבסיס בוחר אופיין, והמפגש הוא ' + T('Q') + '.') + fbox(D.IB(c0, s0.IB_mA).lines) + fbox(['Q = (' + cV(s0.VCE_V) + ' , ' + cI(s0.IC_mA) + ')'])][b.step];
      S.redraw(fb);
    }
    updB();
    S.lab = function () { return { mode: 'bias', cfg: c0 }; };

    const g = { VCC_V: 9, RC_ohm: 1500, beta: 100, RB_ohm: 8.3 / 0.04 * 1000 };
    workedBlock(S, 'מהגרף אל המעגל', [{ key: 'g', tabHtml: '', introHtml: p('<strong>מה יש בגרף:</strong> משפחת אופיינים, קו עבודה והנקודה ' + T('Q') + '.') + p('<strong>מחפשים:</strong> את ' + L('VCC') + ', ' + L('RC') + ', ' + L('β') + ' ו-' + L('RB') + '. <strong>מתחילים</strong> בקצוות של הקו, כי הם תלויים רק בספק וב-' + T('RC') + '.'), givenPairs: [['VBE', '0.7V']],
      blocks: [{ titleHe: 'הקצה ' + T('B'), lines: ['VCC = VCE(B)', '= 9 V'] }, D.RCfromA(9, 6), Object.assign(D.beta(4, 0.04), { noteHe: 'בנקודה ' + T('Q') + ' קוראים ' + L('IC = 4mA') + ' ואת האופיין ' + L('IB = 40µA') + '.' }), D.RB(g, 0.04)],
      fig: { draw: function (n) { return V().graph({ vMax: 10, iMax: 7, beta: 100, curves: [0.01, 0.02, 0.03, 0.04, 0.05, 0.06], on: n >= 5 ? 0.04 : undefined, line: { V: 9, I: 6 }, B: true, A: n >= 2, Q: { V: 3, I: 4, proj: n >= 5 } }); }, caption: 'קוראים קודם את הקצוות, ורק אחר כך את ' + T('Q') } }]);

    const qg = [{ draw: function () { return V().graph({ vMax: 14, iMax: 9, beta: 100, curves: [0.02, 0.04, 0.06, 0.08], line: { V: 12, I: 8 }, Q: { V: 3, I: 6 } }); } }];
    checkBlock(S, [
      numQ('נתון ' + L('VCC = 18V') + ' ו-' + L('RC = 3kΩ') + '. מהו הזרם בקצה ' + T('A') + '?', 6, 'mA', 'IC(A) = 6 mA', ''),
      Object.assign(numQ('בגרף: מהו ' + L('VCC') + '?', 12, 'V', 'VCC = 12 V', 'זה הקצה ' + T('B') + '.', [{ value: 3, msgHe: 'זה המתח של ' + T('Q') + '. מתח הספק הוא הקצה של הקו.' }], { tolRel: 0.02 }), { figs: qg }),
      numQ('באותו גרף: חשבו את ' + L('RC') + '.', 1.5, 'kΩ', 'RC = 1.5 kΩ', '', [{ value: 2, msgHe: 'חילקתם בזרם של ' + T('Q') + '. מחלקים בזרם של הקצה ' + T('A') + '.' }]),
      mcq('מה קובע את קו העבודה?', [opt(L('VCC') + ' ו-' + L('RC') + ' בלבד', 1, 'הקו הוא חוג הקולט. זרם הבסיס רק בוחר איפה על הקו נמצאת ' + T('Q') + '.'), opt(L('RB') + ' ו-' + L('β'), 0, 'הם קובעים את הנקודה על הקו, לא את הקו.'), opt('כל הרכיבים יחד', 0, L('RB') + ' לא נמצא בחוג הקולט.')])
    ]);
  };

  // ---- 6: what moves Q, and saturation ----
  builders.s6 = function (S) {
    const c0 = { VCC_V: 12, RB_ohm: 452e3, RC_ohm: 2000, beta: 100 };
    let card = S.block('try', 'מה מזיז את הנקודה');
    const st = Object.assign({}, c0);
    let sp = S.split(card, p('לפני שגוררים, נחשו: מי מזיז את הקו, ומי מזיז רק את הנקודה?') + doP('שנו רכיב אחד בכל פעם, וחזרו להתחלה. הקו המקווקו מראה איפה היה הקו בהתחלה.'));
    const sl = [['RB_ohm', 'נגד הבסיס', 90, 900, 2, 'RB', 'kΩ', 1000], ['RC_ohm', 'נגד הקולט', 1, 6, 0.5, 'RC', 'kΩ', 1000], ['VCC_V', 'מתח הספק', 6, 15, 1, 'VCC', 'V', 1]].map(function (r) {
      const w = slider(r[1], { min: r[2], max: r[3], step: r[4], value: c0[r[0]] / r[7], fmt: function (v) { return r[5] + ' = ' + v + ' ' + r[6]; }, onInput: function (v) { st[r[0]] = v * r[7]; upd(); } });
      w.key = r; sp.text.appendChild(w); return w;
    });
    sp.text.appendChild(btn('btn btn-sm', 'מההתחלה', function () { Object.assign(st, c0); sl.forEach(function (w) { w.set(c0[w.key[0]] / w.key[7]); }); upd(); }));
    const out = mk('div', ''); sp.text.appendChild(out);
    const f = S.fig(sp.side, function () { return V().graphOf(st, { vMax: 16, iMax: 12, step: 0.02, zones: true, ghosts: [{ V: 12, I: 6 }] }); }, { caption: 'כתום: רוויה. ירוק: מצב פעיל. אפור: קיטעון.' });
    function upd() { const s = E.solve(st); out.innerHTML = readout(s) + (s.state === 'sat' ? statusBox(true, 'הנקודה הגיעה לקצה העליון של הקו. זרם הבסיס כבר לא משפיע: <strong>רוויה</strong>.') : ''); S.redraw(f); }
    upd();
    card.appendChild(mk('div', '', table([['מה משנים', 'מה קורה לקו', 'מה קורה ל-' + T('Q')], [T('RB') + ' קטן יותר', 'לא זז', 'עולה על הקו, אל הרוויה'], [T('RC') + ' גדול יותר', 'נעשה שטוח יותר, ' + T('B') + ' במקום', 'זזה שמאלה, באותו אופיין'], [T('VCC') + ' גדול יותר', 'זז במקביל', 'זזה ימינה, וגם קצת למעלה']], { rowHead: true })));
    S.lab = function () { return { mode: 'bias', cfg: Object.assign({}, st) }; };

    const c1 = { VCC_V: 9, RB_ohm: 83e3, RC_ohm: 1500, beta: 100 };
    card = S.block('explain', 'רוויה: מה שהבסיס מבקש מול מה שהענף מאפשר');
    sp = S.split(card, p('הבסיס <strong>מבקש</strong> זרם של ' + L('β · IB') + '. אבל הזרם בא מהספק דרך ' + T('RC') + ', והענף <strong>מאפשר</strong> לכל היותר:') + fbox(['ICmax = (VCC - 0.2V) / RC']) + p('אם הבסיס מבקש יותר ממה שהענף מאפשר, הטרנזיסטור ברוויה, והזרם האמיתי הוא ' + L('ICmax') + '.') + p('<strong>שתי דרכים לבדוק:</strong> להשוות בין שני הזרמים, או להניח מצב פעיל ולראות אם ' + L('VCE') + ' יוצא אפשרי.'));
    sp.side.appendChild(mk('div', '', bars([{ lbl: 'הבסיס מבקש', value: 10, max: 10, color: '--vz-b', val: '10mA' }, { lbl: 'הענף מאפשר', value: 5.87, max: 10, color: '--vz-c', val: cI(E.solve(c1).ICmax_mA) }])));
    S.fig(sp.side, function () { return V().vceTest(E.solve(c1).VCEassumed_V, 9); }, { caption: 'התוצאה מחוץ לתחום הירוק: ההנחה נופלת' });

    workedBlock(S, 'מוכיחים רוויה בדרך של סתירה', [{ key: 's', tabHtml: '', introHtml: p('<strong>הדרך:</strong> מניחים מצב פעיל, מחשבים, ומגלים ש-' + L('VCE') + ' יוצא בלתי אפשרי. אז חוזרים ומחשבים עם ' + L('0.2V') + '.'), givenPairs: pairs(c1, ['VCC', 'RB', 'RC', 'β', 'VBE', 'VCE(sat)']), blocks: E.deriveAll(c1),
      fig: { draw: function (n) { return n < 9 ? V().fromCfg(c1, { c: { VCC: 'given', RB: 'given', RC: 'given' }, show: [], loop: n < 3 ? 'b' : 'c', names: {} }) : V().fromCfg(c1, { show: ['VCE', 'IC'].slice(0, n >= 12 ? 2 : 1), c: { VCE: 'found', IC: 'found' }, loop: 'c', state: true }); }, caption: 'המספר ליד הטרנזיסטור הוא המצב: 3 הוא רוויה' } }]);
    checkBlock(S, [
      mcq('מקטינים את ' + T('RB') + '. מה קורה?', [opt('הקו זז, והנקודה נשארת', 0, 'הקו תלוי רק ב-' + L('VCC') + ' וב-' + L('RC') + '.'), opt('הנקודה עולה על אותו קו', 1, 'זרם הבסיס גדל, והנקודה עולה לכיוון הרוויה.'), opt('הנקודה יורדת על אותו קו', 0, 'נגד קטן יותר נותן זרם בסיס גדול יותר.')]),
      mcq('מגדילים את ' + T('RC') + '. איזה קצה של הקו זז?', [opt('הקצה ' + T('A') + ', על ציר הזרם', 1, L('IC(A) = VCC / RC') + ' קטן, והקצה ' + T('B') + ' נשאר ב-' + L('VCC') + '.'), opt('הקצה ' + T('B') + ', על ציר המתח', 0, 'הקצה ' + T('B') + ' הוא ' + L('VCC') + ', והוא לא תלוי בנגד.')]),
      numQ('נתון ' + L('VCC = 6V') + ', ' + L('RC = 1.45kΩ') + ', ' + L('VCE(sat) = 0.2V') + '. כמה זרם הענף מאפשר?', 4, 'mA', 'ICmax = 4 mA', '', [{ value: 6 / 1.45, msgHe: 'שכחתם להחסיר את ' + L('VCE(sat) = 0.2V') + '.' }], { tolRel: 0.012 }),
      mcq('באותו מעגל ' + L('IB = 50µA') + ' ו-' + L('β = 120') + '. מה המצב?', [opt('מצב פעיל', 0, 'הבסיס מבקש ' + L('6mA') + ', והענף מאפשר רק ' + L('4mA') + '.'), opt('רוויה', 1, 'הבסיס מבקש ' + L('6mA') + ', יותר ממה שהענף מאפשר. הזרם האמיתי ' + L('4mA') + '.')])
    ]);
  };

  // ---- 7: the switch ----
  builders.s7 = function (S) {
    const c0 = { VCC_V: 9, VLED_V: 2, RC_ohm: 680, beta: 100, Vi_V: 5, RB_ohm: 22e3 };
    let card = S.block('explain', 'מתג בלי חלקים נעים');
    let sp = S.split(card, p('בקר נותן ביציאה זרם קטן מאוד. הטרנזיסטור מדליק בעזרתו רכיב שצריך זרם גדול, למשל נורית.') + table([['הכניסה', 'המצב', 'המתג', 'הנורית'], [{ f: 'Vi = 0' }, 'קיטעון', 'פתוח', 'כבויה'], [{ f: 'Vi = 5V' }, 'רוויה', 'סגור', 'דולקת']]) + p('חוג הבסיס מחובר לכניסה ' + L('Vi') + ', ולא לספק. חוג הקולט מחובר לספק ' + L('VCC') + '. אלה שני מקורות שונים.'));
    S.fig(sp.side, function () { return V().fromCfg(c0, { plain: ['VCC', 'RB', 'RC', 'Vi', 'VLED'], loop: 'both', vo: true }); });

    card = S.block('try', 'מדליקים ומכבים');
    const st = { on: true, rb: 22 };
    const cfg = function () { return Object.assign({}, c0, { Vi_V: st.on ? 5 : 0, RB_ohm: st.rb * 1000 }); };
    sp = S.split(card, doP('כבו והדליקו. אחר כך, כשהכניסה גבוהה, הגדילו את ' + T('RB') + ' עד שהטרנזיסטור יוצא מהרוויה. מה קורה לנורית?'));
    sp.text.appendChild(segmented([{ key: '1', html: 'כניסה גבוהה, ' + L('5V') }, { key: '0', html: 'כניסה נמוכה, ' + L('0V') }], '1', function (k) { st.on = k === '1'; upd(); }));
    sp.text.appendChild(slider('נגד הבסיס', { min: 10, max: 200, step: 1, value: 22, fmt: function (v) { return 'RB = ' + v + ' kΩ'; }, onInput: function (v) { st.rb = v; upd(); } }));
    const out = mk('div', ''); sp.text.appendChild(out);
    const f = S.fig(sp.side, function () { return V().fromCfg(cfg(), { vo: true, show: st.on ? ['IB', 'IC', 'Vo'] : ['Vo'], live: true }); });
    function upd() { const s = E.solve(cfg()); out.innerHTML = readout(s) + statusBox(s.state === 'sat', s.state === 'off' ? 'אין זרם בסיס. המתג פתוח, והנורית כבויה.' : s.state === 'sat' ? '<strong>רוויה:</strong> המתג סגור, והנורית מקבלת את כל הזרם שהענף מאפשר.' : '<strong>לא מספיק.</strong> הבסיס חלש מדי, הטרנזיסטור לא ברוויה, והנורית חלשה יותר.'); S.redraw(f); }
    upd();
    S.lab = function () { return { mode: 'switch', cfg: cfg() }; };

    const w = E.designSwitch(c0);
    workedBlock(S, 'איזה נגד בסיס מתאים', [{ key: 'r', tabHtml: '', introHtml: p('<strong>מחפשים</strong> את הנגד הגדול ביותר שעדיין משאיר את הטרנזיסטור ברוויה.') + p('<strong>מתחילים</strong> מהנורית: ברוויה כל המתחים בחוג הקולט ידועים.'), givenPairs: pairs(c0, ['VCC', 'VLED', 'R', 'Vi', 'β', 'VBE', 'VCE(sat)']),
      blocks: [Object.assign(D.ICmax(c0, 'IC'), { noteHe: 'כאן לא כופלים ב-' + L('β') + ': ברוויה הענף קובע את הזרם.' }), Object.assign(D.IBmin(w.IC_mA, 100), { noteHe: 'זה הזרם הקטן ביותר שמספיק.' }), Object.assign(D.RB(c0, w.IBmin_mA, 0, true), { noteHe: 'זרם מזערי מתאים לנגד מרבי. בוחרים נגד קטן יותר, למשל ' + L('22kΩ') + ', כדי להיות בטוחים.' })],
      fig: { draw: stepFig(Object.assign({}, c0, { RB_ohm: w.RBmax_ohm * 0.99999 }), ['IC', 'IB', 'RB'], ['c', 'b', 'b'], { vo: true }), caption: stepCap } }]);

    card = S.block('explain', 'דופק בכניסה: המוצא מתהפך');
    sp = S.split(card, p('המוצא ' + L('Vo') + ' נמדד בין הקולט לאדמה, ולכן הוא שווה ל-' + L('VCE') + '. במעגל בלי נורית:') + ul(['כניסה נמוכה: אין זרם, אין מפל על הנגד, ו-' + L('Vo = VCC') + '.', 'כניסה גבוהה: רוויה, ו-' + L('Vo = 0.2V') + '.']) + p('כשהכניסה למעלה המוצא למטה. זה <strong>מהפך</strong>. בבחינה מציירים את שני הגרפים זה מתחת לזה, עם אותו ציר זמן.'));
    S.fig(sp.side, function () { return V().pulse({ Vi: 5, VCC: 9, T: 10, vo: true }); });

    const q = { VCC_V: 6, VLED_V: 1.8, RC_ohm: 200, beta: 200, Vi_V: 3.3, RB_ohm: 20e3 }, d = E.designSwitch(q);
    checkBlock(S, [
      Object.assign(numQ('הטרנזיסטור ברוויה. חשבו את זרם הנורית.', d.IC_mA, 'mA', 'IC = ' + E.fmtI(d.IC_mA), '', [{ value: 21, msgHe: 'שכחתם להחסיר את ' + L('VCE(sat) = 0.2V') + '.' }, { value: 29, msgHe: 'שכחתם להחסיר את המתח על הנורית.' }], { tolRel: 0.012 }), { figs: [{ draw: function () { return V().fromCfg(q, { vo: true, plain: ['RB'] }); } }] }),
      numQ('באותו מעגל ' + L('β = 200') + '. מהו זרם הבסיס המזערי?', d.IBmin_mA * 1000, 'µA', 'IB(min) = ' + E.fmtI(d.IBmin_mA), ''),
      numQ('באותו מעגל: מהו ' + L('RB(max)') + '?', d.RBmax_ohm / 1000, 'kΩ', 'RB(max) = ' + E.fmtR(d.RBmax_ohm), '', [{ value: 33, msgHe: 'שכחתם להחסיר את ' + L('VBE = 0.7V') + '.' }, { value: 53, msgHe: 'המקור של חוג הבסיס הוא ' + L('Vi') + ', לא ' + L('VCC') + '.' }]),
      mcq('מתג בלי נורית, עם נגד בקולט. הכניסה נמוכה. מהו ' + L('Vo') + '?', [opt(L('0V'), 0, 'הטרנזיסטור בקיטעון. אין זרם, ולכן אין מפל על הנגד.'), opt(L('0.2V'), 0, 'זה המוצא ברוויה, כשהכניסה גבוהה.'), opt(L('VCC'), 1, 'אין זרם, אין מפל על הנגד, וכל מתח הספק במוצא.')])
    ]);
  };

  // ---- 8: the three additions of the exam ----
  builders.s8 = function (S) {
    const A = {
      diode: { c: { VCC_V: 9, VD_V: 0.7, RB_ohm: 152e3, RC_ohm: 1500, beta: 50 }, he: 'דיודה אחרי הספק', keys: ['VCC', 'VD', 'RB', 'RC', 'β', 'VBE'], start: 'הדיודה נמצאת לפני הפיצול, ולכן שני הזרמים עוברים בה. מחסירים ' + L('0.7V') + ' פעם אחת בכל חוג.', f: 'IB = (VCC - VD - VBE) / RB', seq: ['IB', 'IC', 'VCE'], loops: ['b', 'c', 'c'] },
      re: { c: { VCC_V: 12, RB_ohm: 515e3, RC_ohm: 2500, RE_ohm: 500, beta: 99 }, he: 'נגד באמיטר', keys: ['VCC', 'RB', 'RC', 'RE', 'β', 'VBE'], start: 'חוג הבסיס עובר גם דרך ' + T('RE') + ', ושם זורם ' + L('IE') + '. כותבים ' + L('IE = (β + 1) · IB') + ', ונשאר נעלם אחד.', f: 'IB = (VCC - VBE) / (RB + (β + 1) · RE)', seq: ['IB', 'IC', 'IE', 'VE', 'VCE'], loops: ['b', 'c', 'c', 'c', 'c'] },
      two: { c: { VCC_V: 9, RB_ohm: 83e3, R2_ohm: 14e3, RC_ohm: 1500, beta: 60 }, he: 'שני נגדים בבסיס', keys: ['VCC', 'R1', 'R2', 'RC', 'β', 'VBE'], start: 'האמיטר על האדמה, ולכן המתח בבסיס ידוע: ' + L('0.7V') + '. כל נגד נפתר לבד, וחוק הזרמים בצומת נותן את ' + L('IB') + '.', f: 'IB = I1 - I2', seq: [], loops: [] }
    };
    const KEYS = Object.keys(A);
    let card = S.block('explain', 'שלוש תוספות שחוזרות בבגרות'), k = 'diode';
    let sp = S.split(card, p('חוג הקולט, ההגבר ומבחן ' + L('VCE') + ' לא משתנים. בכל תוספת צריך לשאול רק שאלה אחת: <strong>איך מתחילים?</strong>'));
    sp.text.appendChild(segmented(KEYS.map(function (x) { return { key: x, html: A[x].he }; }), k, function (x) { k = x; upd(); }));
    const out = mk('div', ''); sp.text.appendChild(out);
    const f = S.fig(sp.side, function () { return V().fromCfg(A[k].c, { plain: ['VCC', 'RB', 'RC', 'RE', 'R2', 'VD'].filter(function (x) { const c = A[k].c; return !(x === 'RE' && !c.RE_ohm || x === 'R2' && !c.R2_ohm || x === 'VD' && !c.VD_V); }), loop: k === 'two' ? null : 'b' }); });
    function upd() { out.innerHTML = p(A[k].start) + fbox([A[k].f]); S.redraw(f); }
    upd();
    card.appendChild(mk('div', '', note('בציור של מגבר יש גם קבלים. בזרם ישר קבל הוא נתק, ולכן מוחקים אותו ואת כל מה שמחובר רק דרכו. נגד שמחובר במקביל לקבל נשאר.')));

    workedBlock(S, 'פתרון מלא לכל תוספת', KEYS.map(function (x) {
      const a = A[x], s = E.solve(a.c);
      return { key: x, tabHtml: a.he, introHtml: p('<strong>מחפשים</strong> את נקודת העבודה. <strong>איך מתחילים:</strong> ' + a.start), givenPairs: pairs(a.c, a.keys), blocks: E.deriveAll(a.c),
        fig: { caption: stepCap, draw: x !== 'two' ? stepFig(a.c, a.seq, a.loops) : function (n) {
          const g = Math.floor(n / 3), names = ['I1', 'I2', 'IB', 'IC', 'VCE'], i1 = 8.3 / 83e3 * 1e3, i2 = 0.7 / 14e3 * 1e3, val = { I1: i1, I2: i2 };
          const sp = V().spec(a.c, { show: ['VBE'].concat(names.slice(2, Math.max(2, g))), ask: g > 1 && g < 5 ? [names[g]] : [], c: { VCC: 'given', RB: 'given', R2: 'given', RC: 'given', IB: 'found', IC: 'found', VCE: 'found' }, loop: g > 2 ? 'c' : null });
          ['I1', 'I2'].forEach(function (nm, i) { sp.txt[nm] = g > i ? { t: nm + ' = ' + cI(val[nm]), c: 'found' } : g === i ? { t: nm + ' = ?', c: 'ask' } : nm; });
          return V().circuit(sp); } } };
    }));
    S.lab = function () { return { mode: k === 'diode' ? 'bias' : 're', cfg: A[k].c }; };

    const q1 = { VCC_V: 10, VD_V: 0.7, RB_ohm: 172e3, RC_ohm: 1000, beta: 80 }, s1 = E.solve(q1);
    const q2 = { VCC_V: 15, RB_ohm: 615e3, RC_ohm: 2000, RE_ohm: 1000, beta: 99 }, s2 = E.solve(q2);
    const q3 = { VCC_V: 15, RB_ohm: 143e3, R2_ohm: 20e3, RC_ohm: 1000, beta: 50 }, s3 = E.solve(q3);
    const qf = function (c) { return [{ draw: function () { return V().fromCfg(c, {}); } }]; };
    checkBlock(S, [
      mcq('מוחקים את הקבלים. יש קבל במקביל ל-' + T('RE') + '. מה קורה לנגד?', [opt('מוחקים גם אותו', 0, 'הנגד מחובר בעצמו בין האמיטר לאדמה, ולכן הוא נשאר.'), opt('הוא נשאר במעגל', 1, 'רק הקבל הוא נתק. הזרם הישר עובר דרך הנגד.')]),
      Object.assign(numQ('דיודה אחרי הספק. חשבו את ' + L('IB') + '.', s1.IB_mA * 1000, 'µA', 'IB = ' + E.fmtI(s1.IB_mA), '', [{ value: 9.3 / 172 * 1000, msgHe: 'מחסירים פעמיים ' + L('0.7V') + ': גם על הדיודה וגם על ' + L('VBE') + '.' }]), { figs: qf(q1) }),
      Object.assign(numQ('נגד באמיטר, ' + L('β = 99') + '. חשבו את ' + L('IB') + '.', s2.IB_mA * 1000, 'µA', 'IB = ' + E.fmtI(s2.IB_mA), '', [{ value: 14.3 / 615 * 1000, msgHe: 'שכחתם את המתח על ' + T('RE') + '.' }, { value: 14.3 / 616 * 1000, msgHe: 'דרך ' + T('RE') + ' זורם ' + L('IE') + ', שגדול פי ' + L('β + 1') + ' מזרם הבסיס.' }]), { figs: qf(q2) }),
      Object.assign(numQ('שני נגדים בבסיס. חשבו את ' + L('IB') + '.', s3.IB_mA * 1000, 'µA', 'IB = ' + E.fmtI(s3.IB_mA), '', [{ value: 14.3 / 143 * 1000, msgHe: 'זה הזרם דרך ' + T('R1') + '. חלק ממנו יורד דרך ' + T('R2') + ', ולא נכנס לבסיס.' }]), { figs: qf(q3) })
    ]);
  };

  // ---------------------------------------------------------------------------------------------
  // The route strip and opening a station
  // (ART_CAPTIONS: one line that ties each station's illustration to its idea)
  // ---------------------------------------------------------------------------------------------
  const ART_CAPTIONS = {
    s1: 'זרם מים דק בצד פותח ברז גדול: כך זרם הבסיס פותח את הדרך לזרם הקולט.',
    s2: 'נחל דק ונהר רחב מתאחדים: זרם האמיטר הוא הסכום של זרם הבסיס וזרם הקולט.',
    s3: 'שלושה שערים: סגור, פתוח חלקית ופתוח עד הסוף. כך נראים קיטעון, פעיל ורוויה.',
    s4: 'שני מסלולים נפרדים עם קטע אחד משותף: חוג הבסיס, חוג הקולט, והאמיטר ששייך לשניהם.',
    s5: 'הסיכה נעוצה בנקודת העבודה: המקום שבו קו העבודה פוגש את האופיין.',
    s6: 'ממשיכים לפתוח את הברז, אבל הזרם כבר במקסימום: זו רוויה.',
    s7: 'הטרנזיסטור במקום מתג קיר: זרם קטן בבסיס מדליק את הנורית.',
    s8: 'שלושה תאים בארגז: דיודה, נגד באמיטר, ושני נגדים בבסיס.'
  };
  function buildRoute() {
    routeEl = mk('div', 'journey-shell lrn-route');
    routeEl.innerHTML =
      '<div class="journey-header">' +
        '<div class="journey-title-group">' +
          '<span class="journey-kicker">מסלול הלימוד של היחידה · ' + STATIONS.length + ' תחנות</span>' +
          '<span class="journey-sub">אפשר לפתוח כל תחנה בכל סדר. בכל תחנה: הסבר, ניסוי חי, דוגמה פתורה ושאלות. תחנה עוברת כשעונים נכון על כל השאלות שבסופה.</span>' +
        '</div>' +
        '<div class="journey-progress-box">' +
          '<span class="badge badge-accent lrn-count"></span>' +
          '<div class="journey-seg-bar lrn-segbar" aria-hidden="true">' + STATIONS.map(function () { return '<span class="j-seg"></span>'; }).join('') + '</div>' +
        '</div>' +
      '</div>';
    const track = mk('div', 'lrn-track');
    track.setAttribute('role', 'tablist');
    track.setAttribute('aria-label', 'תחנות הלימוד');
    STATIONS.forEach(function (s, i) {
      const b = btn('journey-step-card lrn-stop' + (s.optional ? ' is-optional' : ''),
        '<div class="lrn-stop-top"><span class="lrn-stop-meta"><span class="j-step-num">תחנה ' + (i + 1) + '</span>' +
          '<span class="j-step-status"></span></span></div>' +
        '<div class="j-step-title">' + s.shortHe + '</div>' +
        '<div class="j-step-formula" dir="ltr">' + esc(s.formula) + '</div>' +
        (s.optional ? '<div class="lrn-opt-tag">רשות - לא בבוחן</div>' : ''),
        function () { goStation(s.id); });
      b.dataset.st = s.id;
      b.setAttribute('role', 'tab');
      const th = mk('span', 'lrn-thumb', s.thumb(V()));      // the stop's picture: a small drawing
      th.setAttribute('aria-hidden', 'true');
      V().loadArt(s.img, function (im) { im.className = 'lrn-thumb-img'; th.replaceChildren(im); });
      b.classList.add('has-thumb');
      b.querySelector('.lrn-stop-top').insertBefore(th, b.querySelector('.lrn-stop-meta'));
      track.appendChild(b);
    });
    routeEl.appendChild(track);
    return routeEl;
  }

  function updateRoute() {
    if (!routeEl) return;
    const n = passedCount();
    routeEl.querySelector('.lrn-count').textContent = 'עברתם ' + n + ' מתוך ' + STATIONS.length;
    const segs = routeEl.querySelectorAll('.j-seg');
    STATIONS.forEach(function (s, i) {
      segs[i].className = 'j-seg' + (isPassed(s.id) ? ' done' : '') + (s.id === current ? ' active' : '');
    });
    routeEl.querySelectorAll('.lrn-stop').forEach(function (b) {
      const id = b.dataset.st, now = id === current, passed = isPassed(id);
      b.classList.toggle('active', now);
      b.classList.toggle('visited', passed);
      b.setAttribute('aria-selected', now ? 'true' : 'false');
      b.querySelector('.j-step-status').textContent = now ? (passed ? '● עכשיו · ✓' : '● עכשיו') : (passed ? '✓ עברתם' : '○ ממתינה');
    });
  }

  function buildStation(id) {
    const i = stationIndex(id), meta = STATIONS[i];
    const section = mk('div', 'lrn-station');
    section.dataset.station = id;
    stageEl.appendChild(section);
    const head = mk('div', 'card lrn-head' + (meta.optional ? ' is-optional' : ''));
    head.innerHTML =
      '<div class="lrn-head-text">' +
        '<div class="lrn-head-top"><span class="badge badge-accent">תחנה ' + (i + 1) + ' מתוך ' + STATIONS.length + '</span>' +
        '<span class="badge">מפגש ' + meta.meeting + '</span>' +
        (meta.optional ? '<span class="badge lrn-opt-badge">רשות - לא בבוחן</span>' : '') + '</div>' +
        '<h2 class="lrn-title">' + meta.titleHe + '</h2>' +
        (meta.optional ? '<p class="lrn-opt-note"><strong>חומר רשות:</strong> הנושא הזה לא נכלל בבוחן היחידה, ולא נשאל בשאלון <bdi dir="ltr" class="ltr-term">815381</bdi> בשנים האחרונות. אפשר לדלג עליו, או ללמוד אותו כהעשרה.</p>' : '') +
        '<nav class="lrn-toc" aria-label="חלקי התחנה"></nav>' +
      '</div>';
    V().loadArt(meta.img, function (im) {             // the station's illustration; without the file the head stays as it is
      const fig = mk('div', 'lrn-art');
      fig.setAttribute('aria-hidden', 'true');
      im.className = 'lrn-art-img';
      fig.appendChild(im);
      head.appendChild(fig);
      head.classList.add('has-art');
      head.querySelector('.lrn-title').insertAdjacentElement('afterend', mk('p', 'lrn-art-cap', ART_CAPTIONS[id]));
    });
    section.appendChild(head);
    const S = makeS(id, section);
    built[id] = S;
    try {
      builders[id](S);
    } catch (err) {
      logOnce('station ' + id, err);
      section.appendChild(mk('div', 'card', 'שגיאה בבניית התחנה.'));
    }
    footer(S);
    // table of contents: one chip per block
    const toc = head.querySelector('.lrn-toc');
    section.querySelectorAll('.lrn-block').forEach(function (bl) {
      const chip = btn('lrn-toc-chip lrn-k-' + bl.dataset.kind, '<span class="lrn-toc-kind">' + KIND[bl.dataset.kind] + '</span> ' + bl.dataset.title, function () {
        try { bl.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) { bl.scrollIntoView(); }
      });
      toc.appendChild(chip);
    });
    return S;
  }

  function openStation(id) {
    if (stationIndex(id) < 0) id = STATIONS[0].id;
    if (!built[id]) buildStation(id);
    current = id;
    stageEl.querySelectorAll('.lrn-station').forEach(function (sec) { sec.style.display = sec.dataset.station === id ? '' : 'none'; });
    progress.last = id;
    saveProgress();
    updateRoute();
  }

  /** Opening a station from inside the tab goes through the shell, so the address bar follows. */
  function goStation(id) { global.BjtApp.go('learn', { station: id }); }

  // ---------------------------------------------------------------------------------------------
  // Module
  // ---------------------------------------------------------------------------------------------
  global.BjtApp.register('learn', {
    mount: function (r) {
      root = r;
      progress = loadProgress();
      root.classList.add('lrn-root');
      root.appendChild(buildRoute());
      stageEl = mk('div', 'lrn-stage');
      root.appendChild(stageEl);
      reportBadge();
      watchTrack();
    },
    show: function (payload) {
      const want = payload && payload.station ? payload.station : (current || progress.last || STATIONS[0].id);
      openStation(want);
    },
    redraw: function () {}        // the figures are SVG: they follow the width and the theme by themselves
  });

  // the home badge is right even before the tab is opened
  try {
    progress = loadProgress();
    watchTrack();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', reportBadge);
    else reportBadge();
  } catch (_) { /* storage blocked */ }
})(window);
