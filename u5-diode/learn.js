/**
 * learn.js - the "learn" tab of the U5 diode lab: a learning route of eight stations.
 *
 * Every station is built from the same kinds of blocks: explain (the teacher's words, with the key
 * formula), try (a live figure drawn with DiodeVisuals and one to three controls), a worked example
 * revealed one line at a time, check yourselves (answers computed by DiodeEngine and checked with
 * validateAnswer), and where next. All numbers come from the engine and its formatters.
 *
 * DiodeApp.register('learn', { mount(root), show({ station }), redraw() }).
 */
(function (global) {
  'use strict';

  const E = global.DiodeEngine;
  const C = global.DiodeContent;
  if (!E || !C || !global.DiodeApp) return;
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

  // ---------------------------------------------------------------------------------------------
  // Canvases: the drawing library when it is there, a quiet placeholder when it is not
  // ---------------------------------------------------------------------------------------------
  function V() { return global.DiodeVisuals || null; }
  function has(fn) { const v = V(); return !!(v && typeof v[fn] === 'function'); }
  const logged = {};
  function logOnce(key, err) {
    if (logged[key]) return;
    logged[key] = true;
    if (global.console) global.console.error('[learn] ' + key, err);
  }

  function canvasHeight(c) {
    const small = global.innerWidth < 700;
    return Number(small ? (c.dataset.hm || c.dataset.h) : c.dataset.h) || 240;
  }

  function setup(c) {
    const h = canvasHeight(c);
    if (has('setupCanvas')) return V().setupCanvas(c, h);
    const dpr = global.devicePixelRatio || 1;
    const w = c.clientWidth;
    c.width = Math.max(1, Math.round(w * dpr));
    c.height = Math.max(1, Math.round(h * dpr));
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx: ctx, w: w, h: h };
  }

  function pal(c) {
    if (has('palette')) return V().palette(c);
    const cs = global.getComputedStyle(document.documentElement);
    const g = function (n, f) { return (cs.getPropertyValue(n) || '').trim() || f; };
    return {
      ink: g('--c-ink', '#1f3a5f'), muted: g('--muted', '#475569'), grid: g('--border', '#cbd5e1'), card: g('--card', '#fff'),
      char: g('--c-char', '#1e3a8a'), wire: g('--c-wire', '#0d9488'), src: g('--c-src', '#ea580c'), rd: g('--c-rd', '#7e22ce'),
      line: g('--c-line', '#dc2626'), q: g('--c-q', '#16a34a'), b: g('--c-b', '#6b7280'),
      fontMono: "'JetBrains Mono', Consolas, monospace", fontSans: "'Heebo', 'Segoe UI', Arial, sans-serif"
    };
  }

  function placeholder(c) {
    const s = setup(c), ctx = s.ctx, P = pal(c);
    ctx.strokeStyle = P.grid;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(8.5, 8.5, s.w - 17, s.h - 17);
    ctx.setLineDash([]);
    ctx.fillStyle = P.muted;
    ctx.font = '600 14px ' + P.fontSans;
    ctx.textAlign = 'center';
    ctx.direction = 'rtl';
    ctx.fillText('האיור נטען...', s.w / 2, s.h / 2);
  }

  /** Calls DiodeVisuals[fn](canvas, ...args); draws a placeholder when the library or the function is missing. */
  function vdraw(c, fn) {
    const args = Array.prototype.slice.call(arguments, 2);
    if (has(fn)) {
      try {
        c.style.height = canvasHeight(c) + 'px';
        return V()[fn].apply(null, [c].concat(args));
      } catch (err) { logOnce(fn, err); }
    }
    placeholder(c);
    return null;
  }

  // ---------------------------------------------------------------------------------------------
  // Progress
  // ---------------------------------------------------------------------------------------------
  function loadProgress() {
    const pr = global.DiodeApp.store.get(STORE_KEY, null);
    const out = { passed: {}, solved: {}, last: null };
    if (pr && typeof pr === 'object') {
      if (pr.passed && typeof pr.passed === 'object') out.passed = pr.passed;
      if (pr.solved && typeof pr.solved === 'object') out.solved = pr.solved;
      if (typeof pr.last === 'string') out.last = pr.last;
    }
    return out;
  }
  let progress = null;
  function saveProgress() { global.DiodeApp.store.set(STORE_KEY, progress); }
  function passedCount() { return STATIONS.filter(function (s) { return isPassed(s.id); }).length; }
  function reportBadge() {
    global.DiodeApp.setBadge('learn', passedCount() + ' מתוך ' + STATIONS.length + ' תחנות');
  }

  // ---------------------------------------------------------------------------------------------
  // Scoring and recording (track.js -> window.DiodeTrack, BUILD_NOTES section 10)
  //
  // Every "check yourselves" question is a graded item with a stable id derived from its station and
  // its position: learn.s3.q2 is the second question of station 3. QKINDS lists the kind of each
  // question in order, so all items can be declared at mount without building the stations; each
  // station's checkBlock verifies that its questions match this table. When a student is signed in,
  // the final state of a question (and so whether a station is passed) comes from DiodeTrack.get();
  // for a guest the tab keeps its own local progress, as before.
  // ---------------------------------------------------------------------------------------------
  const QKINDS = {
    s1: ['mc', 'mc', 'num'],
    s2: ['num', 'num', 'num', 'mc'],
    s3: ['mc', 'mc', 'num', 'num'],
    s4: ['num', 'num', 'mc', 'mc'],
    s5: ['mc', 'num', 'mc', 'num'],
    s6: ['num', 'num', 'num', 'mc'],
    s7: ['num', 'num', 'mc', 'num'],
    s8: ['mc', 'num', 'num']
  };
  const PTS = { mc: 2, num: 3 };
  function qid(sid, n) { return 'learn.' + sid + '.q' + (n + 1); }
  function qkinds(sid) { return QKINDS[sid] || []; }

  /** The tracking module when it is really there (the placeholder file has no declare). */
  function TR() {
    const t = global.DiodeTrack;
    return (t && typeof t.declare === 'function') ? t : null;
  }
  function tcall(fn) {
    const t = TR();
    if (!t || typeof t[fn] !== 'function') return null;
    try { return t[fn].apply(t, Array.prototype.slice.call(arguments, 1)); } catch (err) { logOnce('DiodeTrack.' + fn, err); return null; }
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
          id: qid(s.id, n), group: si < 5 ? 'learn21' : 'learn22', pts: PTS[kind], kind: kind,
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
  // The illustrations: one per station, a line that ties it to the station's idea
  // ---------------------------------------------------------------------------------------------
  const ART_CAPTIONS = {
    s1: 'שסתום חד-כיווני: הזרם עובר רק בכיוון אחד, מהאנודה אל הקתודה.',
    s2: 'שלוש קופסאות, שלושה מודלים: בפנים חוט, מקור מתח, או מקור מתח ונגד קטן.',
    s3: 'גשר מורם הוא נתק: שום דבר לא עובר, וכל מתח המקור נופל על הדיודה.',
    s4: 'קו העבודה נמתח בסרגל בין שתי נקודות: ' + T('A') + ' על ציר הזרם <span class="lrn-nowrap">ו-' + T('B') + '</span> על ציר המתח.',
    s5: 'נקודת העבודה היא הצומת: המקום שבו קו העבודה פוגש את האופיין.',
    s6: 'הנורית לא עובדת לבד: נגד ההגבלה קובע כמה זרם יעבור בה.',
    s7: 'בשאלת בגרות פותרים רק את ענף הנורית: מתח המוצא או מצב המתג נתונים.',
    s8: 'המפלס נשאר בגובה צינור הגלישה, כמה שלא יזרום פנימה: כך הזנר מחזיק את המתח <span class="lrn-nowrap">על ' + T('VZ') + '.</span>'
  };
  function artSrc(name) { return 'img/' + name + '.webp'; }
  /** <img> that removes `frame` (or itself) when the file is missing, and calls onGone. */
  function artImg(name, cls, frame, onGone) {
    const im = document.createElement('img');
    im.className = cls;
    im.alt = '';
    im.loading = 'lazy';
    im.decoding = 'async';
    im.width = 520;
    im.height = 520;
    im.addEventListener('error', function () { (frame || im).remove(); if (onGone) onGone(); });
    im.src = artSrc(name);
    if (frame) frame.appendChild(im);
    return im;
  }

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
    const S = { id: id, idx: stationIndex(id), meta: STATIONS[stationIndex(id)], section: section, figs: [], qTotal: 0, onProgress: [], refreshChecks: null };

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

    /** A canvas registered with the station: draw(canvas, phase) is called on redraw and by the animation loop. */
    S.canvas = function (parent, h, hm, draw, opts) {
      const o = opts || {};
      const wrap = mk('div', 'canvas-wrap lrn-canvas-wrap');
      const c = mk('canvas', 'lrn-canvas');
      c.dataset.h = h;
      c.dataset.hm = hm || h;
      c.style.height = h + 'px';
      if (o.label) c.setAttribute('aria-label', o.label);
      c.setAttribute('role', 'img');
      wrap.appendChild(c);
      if (o.caption) wrap.appendChild(mk('div', 'lrn-caption', o.caption));
      parent.appendChild(wrap);
      const fig = { canvas: c, draw: draw, animated: !!o.animated, speed: o.speed || null, phase: 0 };
      c._fig = fig;
      S.figs.push(fig);
      return c;
    };

    S.redraw = function (c) { if (c && c._fig) drawFig(c._fig); };
    S.redrawAll = function () { S.figs.forEach(drawFig); };
    return S;
  }

  function drawFig(f) {
    const c = f.canvas;
    if (!c.isConnected || c.offsetParent === null || c.clientWidth === 0) return;
    c.style.height = canvasHeight(c) + 'px';
    try { f.draw(c, f.phase); } catch (err) { logOnce('figure', err); }
  }

  // ---------------------------------------------------------------------------------------------
  // The animation loop: only the current station, only while the tab is visible
  // ---------------------------------------------------------------------------------------------
  let running = false, lastTs = 0;
  function tabVisible() { return !!(root && root.offsetParent !== null && !document.hidden); }
  function inViewport(c) {
    const r = c.getBoundingClientRect();
    return r.bottom > 0 && r.top < (global.innerHeight || 800) && r.width > 0;
  }
  function loop(ts) {
    if (!running) return;
    if (!tabVisible() || !current || !built[current]) { running = false; return; }
    const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0;
    lastTs = ts;
    built[current].figs.forEach(function (f) {
      if (!f.animated) return;
      const sp = f.speed ? f.speed() : 0;
      if (!(sp > 0)) return;
      f.phase = (f.phase + dt * sp) % 1;
      if (inViewport(f.canvas)) drawFig(f);
    });
    global.requestAnimationFrame(loop);
  }
  function startLoop() {
    if (running) return;
    running = true;
    lastTs = 0;
    global.requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && tabVisible()) startLoop(); });

  /** Dots speed: faster with more current, so the student sees the current grow. */
  function flowSpeed(I_mA, Iref) {
    if (!(I_mA > 1e-9)) return 0;
    return Math.max(0.18, Math.min(1.3, 0.25 + I_mA / (Iref || 20)));
  }

  // ---------------------------------------------------------------------------------------------
  // Worked example: one line at a time
  // ---------------------------------------------------------------------------------------------
  /**
   * examples: [{ key, tabHtml, introHtml, givenPairs, blocks:[{ titleHe, lines, noteHe }], afterHtml,
   *              fig: { h, hm, draw(canvas, shown, total) } }]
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
        views.forEach(function (v) { if (v.key === k && v.canvas) S.redraw(v.canvas); });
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
      const bNext = btn('btn btn-primary btn-sm', 'השלב הבא ←');
      const bAll = btn('btn btn-sm', 'הצג הכול');
      const bReset = btn('btn btn-sm', 'מההתחלה');
      bar.appendChild(bNext); bar.appendChild(bAll); bar.appendChild(bReset); bar.appendChild(counter);
      t.appendChild(bar);
      let shown = 0;
      const view = { key: ex.key, wrap: wrap, canvas: null };
      function render() {
        empty.style.display = shown === 0 ? '' : 'none';
        lineEls.forEach(function (le, i) {
          le.classList.toggle('is-hidden', i >= shown);
          le.classList.toggle('is-new', i === shown - 1);
        });
        blockEls.forEach(function (be, bi) { be.classList.toggle('is-hidden', shown <= firstOf[bi]); });
        noteEls.forEach(function (ne, bi) { if (ne) ne.classList.toggle('is-hidden', shown <= lastOf[bi]); });
        if (after) after.classList.toggle('is-hidden', shown < total);
        counter.textContent = 'שורה ' + shown + ' מתוך ' + total;
        bNext.disabled = shown >= total;
        bAll.disabled = shown >= total;
        if (view.canvas) S.redraw(view.canvas);
      }
      bNext.addEventListener('click', function () { if (shown < total) { shown++; render(); } });
      bAll.addEventListener('click', function () { shown = total; render(); });
      bReset.addEventListener('click', function () { shown = 0; render(); });
      if (ex.fig) {
        view.canvas = S.canvas(parts.side, ex.fig.h, ex.fig.hm, function (c) { ex.fig.draw(c, shown, total); }, { caption: ex.fig.caption });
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
          S.canvas(cell, fg.h, fg.hm, fg.draw, { caption: fg.caption });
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
    return btn('btn btn-sm lrn-lab-btn', '🔬 ' + labelHtml, function () { global.DiodeApp.go('lab', payloadFn()); });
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
      global.DiodeApp.go('workshop', { view: 'curated' });
    }));
    if (S.lab) act.appendChild(labButton('למעבדה', S.lab));
    f.appendChild(ctx);
    f.appendChild(act);
    S.section.appendChild(f);
  }

  // ---------------------------------------------------------------------------------------------
  // Shared drawings
  // ---------------------------------------------------------------------------------------------
  /** The diode and the LED symbols with A, K and the current arrow (drawn here: see tools/REQUESTS.md). */
  function drawSymbols(c) {
    const s = setup(c), ctx = s.ctx, P = pal(c);
    const w = s.w, h = s.h, narrow = w < 520;
    const one = function (cx, cy, led, nameHe) {
      const half = Math.min(78, (narrow ? w / 2 : w / 4) - 14);
      const tri = 17;
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = P.ink;
      ctx.fillStyle = P.ink;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - half, cy); ctx.lineTo(cx - tri, cy);
      ctx.moveTo(cx + tri, cy); ctx.lineTo(cx + half, cy);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - tri, cy - tri); ctx.lineTo(cx - tri, cy + tri); ctx.lineTo(cx + tri, cy); ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + tri, cy - tri); ctx.lineTo(cx + tri, cy + tri);
      ctx.stroke();
      [cx - half, cx + half].forEach(function (x) {
        ctx.beginPath(); ctx.arc(x, cy, 3.6, 0, Math.PI * 2); ctx.fillStyle = P.card; ctx.fill(); ctx.stroke();
      });
      if (led) {
        ctx.strokeStyle = P.src;
        ctx.lineWidth = 1.8;
        [[-2, -16], [9, -11]].forEach(function (o) {
          const x0 = cx + o[0], y0 = cy + o[1], x1 = x0 + 10, y1 = y0 - 10;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
          ctx.moveTo(x1 - 5, y1); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 + 5);
          ctx.stroke();
        });
      }
      // the current arrow, red, from A to K
      ctx.strokeStyle = P.line; ctx.fillStyle = P.line; ctx.lineWidth = 2;
      const ay = cy - 50;
      ctx.beginPath(); ctx.moveTo(cx - 26, ay); ctx.lineTo(cx + 20, ay); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 28, ay); ctx.lineTo(cx + 18, ay - 5); ctx.lineTo(cx + 18, ay + 5); ctx.closePath(); ctx.fill();
      ctx.font = '700 15px ' + P.fontMono;
      ctx.textAlign = 'center';
      ctx.fillText('I', cx, ay - 8);
      // A and K
      ctx.fillStyle = P.ink;
      ctx.font = '700 17px ' + P.fontMono;
      ctx.fillText('A', cx - half, cy - 14);
      ctx.fillText('K', cx + half, cy - 14);
      ctx.font = '600 13px ' + P.fontSans;
      ctx.fillStyle = P.muted;
      ctx.direction = 'rtl';
      ctx.fillText('אנודה', cx - half, cy + 26);
      ctx.fillText('קתודה', cx + half, cy + 26);
      ctx.font = '700 14px ' + P.fontSans;
      ctx.fillStyle = P.ink;
      ctx.fillText(nameHe, cx, cy + 58);
      ctx.direction = 'ltr';
    };
    if (narrow) {
      one(w / 2, Math.round(h * 0.25), false, 'דיודה');
      one(w / 2, Math.round(h * 0.73), true, 'נורית LED');
    } else {
      const cy = Math.round(h * 0.47);
      one(w * 0.75, cy, false, 'דיודה');
      one(w * 0.25, cy, true, 'נורית LED');
    }
  }

  /** The diode of the load-line stations (lesson 21, part b): VD0 = 0.6 V, rd = 10 Ω. */
  const D5 = { model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 };

  // =============================================================================================
  // Station 1 - the diode conducts in one direction
  // =============================================================================================
  builders.s1 = function (S) {
    const cfg0 = { E_V: 6, R_ohm: 2000, model: 'ideal' };

    let card = S.block('explain', 'הסמל: המשולש הוא חץ');
    let sp = S.split(card,
      p('דיודה היא רכיב חד-כיווני: היא מעבירה זרם מהאנודה אל הקתודה, וחוסמת אותו בכיוון ההפוך. המשולש שבסמל הוא חץ שמצביע על הכיוון שבו הזרם יכול לעבור.') +
      p('האות ' + T('A') + ' היא האנודה - הצד הרחב של המשולש. האות ' + T('K') + ' היא הקתודה - הצד של הקו. החץ <span class="c-line">האדום</span> ' + T('I') + ' מראה את כיוון הזרם.') +
      p('נורית ' + T('LED') + ' היא דיודה שפולטת אור, ולכן בסמל שלה יש עוד שני חיצים קטנים. נפגוש אותה בתחנה 6.') +
      fbox(['A → K']));
    S.canvas(sp.side, 190, 330, drawSymbols, { label: 'הסמל של דיודה ושל נורית LED', caption: 'הסמל של דיודה ושל ' + T('LED') + '. האות ' + T('A') + ' היא האנודה, האות ' + T('K') + ' היא הקתודה, והחץ מראה את כיוון הזרם.' });

    card = S.block('explain', 'ממתח קדמי וממתח אחורי');
    card.appendChild(mk('div', 'lrn-text',
      ul([
        '<strong>ממתח קדמי:</strong> האנודה חיובית ביחס לקתודה. הדיודה מוליכה, אם המתח עליה מגיע למתח הסף.',
        '<strong>ממתח אחורי:</strong> האנודה שלילית ביחס לקתודה. הדיודה חוסמת, והזרם אפס.'
      ]) +
      p('איך רואים את זה במעגל? יוצאים מההדק החיובי של המקור והולכים לאורך החוט. אם מגיעים קודם לאנודה - ממתח קדמי. אם מגיעים קודם לקתודה - ממתח אחורי. בתחנה הזאת הדיודה אידיאלית, ולכן ממתח קדמי מספיק כדי שתוליך.')));

    // ---- try: flip the diode, flip the source ----
    card = S.block('try', 'הופכים את הדיודה, הופכים את המקור');
    const st = { d: false, s: false };
    const seen = {};
    sp = S.split(card, p('לפניכם מקור של ' + LV(cfg0.E_V) + ', נגד של ' + LR(cfg0.R_ohm) + ' ודיודה אידיאלית. לחצו על שני הכפתורים ונסו את <strong>כל ארבעת הצירופים</strong>. מתי זורם זרם (הנקודות זזות לאורך החוט), ומתי הוא נעצר?'));
    const ctl = mk('div', 'lrn-controls');
    const bD = btn('btn', '⇄ הפכו את הדיודה', function () { st.d = !st.d; upd1(); });
    const bS = btn('btn', '⇅ הפכו את המקור', function () { st.s = !st.s; upd1(); });
    ctl.appendChild(bD); ctl.appendChild(bS);
    sp.text.appendChild(ctl);
    const status1 = mk('div', 'lrn-status');
    sp.text.appendChild(status1);
    const combos = mk('div', 'lrn-combos');
    sp.text.appendChild(combos);
    const sol1 = function () { return E.solveSeries(Object.assign({}, cfg0, { diodeReversed: st.d, sourceReversed: st.s })); };
    const cv1 = S.canvas(sp.side, 240, 220, function (c, ph) {
      const s = sol1();
      vdraw(c, 'drawSeriesCircuit', s, { view: 'symbol', showValues: true, meters: true, flowPhase: s.conducting ? ph : undefined });
    }, { animated: true, speed: function () { return flowSpeed(sol1().ID_mA, 3); }, label: 'מעגל: מקור, נגד ודיודה' });
    const labRow = mk('div', 'lrn-controls');
    labRow.appendChild(labButton('פתחו את המעגל הזה במעבדה', function () {
      return { mode: 'series', model: 'ideal', cfg: Object.assign({}, cfg0, { diodeReversed: st.d, sourceReversed: st.s }) };
    }));
    sp.text.appendChild(labRow);
    const comboName = function (d, s) { return (d ? 'דיודה הפוכה' : 'דיודה רגילה') + ', ' + (s ? 'מקור הפוך' : 'מקור רגיל'); };
    function upd1() {
      const s = sol1();
      seen[(st.d ? 1 : 0) + '' + (st.s ? 1 : 0)] = s.conducting;
      bD.classList.toggle('lrn-on', st.d);
      bS.classList.toggle('lrn-on', st.s);
      status1.className = 'lrn-status ' + (s.conducting ? 'is-on' : 'is-off');
      status1.innerHTML = s.conducting
        ? '<strong>ממתח קדמי - הדיודה מוליכה.</strong> יוצאים מההדק החיובי ומגיעים קודם לאנודה. זורם זרם של ' + LI(s.ID_mA) + '.'
        : '<strong>ממתח אחורי - הדיודה חוסמת.</strong> יוצאים מההדק החיובי ומגיעים קודם לקתודה. הדיודה היא נתק, והזרם ' + LI(0) + '.';
      const keys = ['00', '10', '01', '11'];
      const found = keys.filter(function (k) { return k in seen; }).length;
      combos.innerHTML = '<div class="lrn-combos-head">ניסיתם ' + found + ' מתוך 4 צירופים</div>' + keys.map(function (k) {
        const d = k[0] === '1', s2 = k[1] === '1';
        const now = d === st.d && s2 === st.s;
        const res = !(k in seen) ? '<span class="lrn-tag">?</span>' : (seen[k] ? '<span class="lrn-tag is-on">מוליכה</span>' : '<span class="lrn-tag is-off">חוסמת</span>');
        return '<div class="lrn-combo' + (now ? ' is-now' : '') + '"><span>' + comboName(d, s2) + '</span>' + res + '</div>';
      }).join('') + (found === 4 ? note('שני צירופים מוליכים: כשלא הופכים כלום, וכשהופכים את שניהם. שני היפוכים מבטלים זה את זה - האנודה שוב פונה להדק החיובי.') : '');
      S.redraw(cv1);
    }
    upd1();

    // ---- worked: circuit 1 of exercise 6 ----
    const c1 = { E_V: 6, R_ohm: 2000, model: 'ideal' };
    const s1 = E.solveSeries(c1);
    workedBlock(S, 'ארבעה מעגלים: פותרים את הראשון', [{
      key: 'c1',
      introHtml: p('בתרגיל 6 של המפגש ארבעה מעגלים עם דיודות אידיאליות. שואלים באילו מעגלים הדיודה מוליכה, ומחשבים את הזרם בכל מעגל. הנה מעגל 1, ואת שלושת האחרים תפתרו בעצמכם למטה.'),
      givenPairs: [['E', E.fmtV(s1.E_V)], ['R', E.fmtR(s1.R_ohm)]],
      blocks: [
        { titleHe: 'מעגל 1: האנודה לכיוון ההדק החיובי של המקור - מוליכה', lines: ['I1 = E / R', '= ' + E.cV(s1.E_V) + ' / ' + E.cR(s1.R_ohm), '= ' + E.fmtI(s1.ID_mA)], noteHe: 'הדיודה אידיאלית, כלומר חוט: אין עליה מתח, וכל מתח המקור נופל על הנגד.' }
      ],
      fig: { h: 220, hm: 200, draw: function (c) { vdraw(c, 'drawSeriesCircuit', s1, { view: 'symbol', showValues: true, meters: false, title: '(1)' }); } }
    }]);

    // ---- check: the other three circuits ----
    const four = [
      { E_V: 6, R_ohm: 2000, model: 'ideal' },
      { E_V: 9, R_ohm: 3000, model: 'ideal', diodeReversed: true },
      { E_V: 5, R_ohm: 1000, model: 'ideal', sourceReversed: true },
      { E_V: 8, R_ohm: 4000, model: 'ideal', diodeReversed: true, sourceReversed: true }
    ].map(E.solveSeries);
    const fourFigs = four.map(function (s, k) {
      return {
        h: 170, hm: 160, caption: 'מעגל ' + (k + 1),
        draw: function (c) {
          // drawn as if no current flowed, so the figure does not give the answer away (see tools/REQUESTS.md)
          const blank = Object.assign({}, s, { conducting: false, ID_mA: 0, VR_V: 0, state: s.forward ? 'below' : 'reverse' });
          vdraw(c, 'drawSeriesCircuit', blank, { view: 'symbol', showValues: true, meters: false, hide: { I: true, VD: true, VR: true }, title: '(' + (k + 1) + ')' });
        }
      };
    });
    const conductIdx = four.map(function (s, k) { return s.conducting ? k + 1 : 0; }).filter(Boolean);
    const s3 = four[2], s4 = four[3];
    checkBlock(S, [
      {
        type: 'mc', figs: fourFigs,
        promptHtml: 'בארבעת המעגלים הדיודות אידיאליות. באילו מעגלים הדיודה מוליכה?',
        options: [
          { html: 'רק במעגל 1', ok: false, whyHe: 'שכחתם את מעגל 4: שם גם המקור וגם הדיודה הפוכים, ושני היפוכים מבטלים זה את זה.' },
          { html: 'במעגלים ' + conductIdx.join(' ו-'), ok: true, whyHe: 'במעגל 1 האנודה לכיוון ההדק החיובי. במעגל 4 גם המקור וגם הדיודה הפוכים, ולכן האנודה שוב לכיוון ההדק החיובי.' },
          { html: 'במעגלים 1 ו-3', ok: false, whyHe: 'במעגל 3 המקור הפוך והדיודה לא: האנודה פונה להדק השלילי, וזה ממתח אחורי.' },
          { html: 'בכל ארבעת המעגלים', ok: false, whyHe: 'דיודה אינה נגד: בכיוון ההפוך היא חוסמת את הזרם.' }
        ]
      },
      {
        type: 'mc',
        promptHtml: 'מה הזרם במעגל 3?',
        options: [
          { html: L('I3 = ' + E.fmtI(s3.E_V / s3.R_ohm * 1000)), ok: false, whyHe: 'זה היה הזרם אילו הדיודה הייתה מוליכה. כאן המקור הפוך - הדיודה בממתח אחורי.' },
          { html: L('I3 = ' + E.fmtI(-s3.E_V / s3.R_ohm * 1000)) + ' (זרם בכיוון ההפוך)', ok: false, whyHe: 'דיודה לא מעבירה זרם בכיוון ההפוך - בשביל זה היא שם.' },
          { html: L('I3 = ' + E.fmtI(s3.ID_mA)), ok: true, whyHe: 'המקור הפוך והדיודה לא: ממתח אחורי. הדיודה היא נתק, והזרם אפס.' }
        ]
      },
      numQ('חשבו את הזרם במעגל 4, ' + T('I4') + '.', s4.ID_mA, 'mA', 'I4 = ' + E.fmtI(s4.ID_mA),
        'שני ההיפוכים מבטלים זה את זה, והדיודה האידיאלית היא חוט: ' + L('I4 = E / R') + '.',
        [{ value: 0, msgHe: 'מעגל 4 דווקא מוליך: גם המקור וגם הדיודה הפוכים, ולכן האנודה שוב פונה להדק החיובי.' }])
    ]);

    S.lab = function () { return { mode: 'series', model: 'ideal', cfg: Object.assign({}, cfg0, { diodeReversed: st.d, sourceReversed: st.s }) }; };
  };

  // =============================================================================================
  // Station 2 - the characteristic and the three models
  // =============================================================================================
  builders.s2 = function (S) {
    const D2 = { VD_V: 0.7, VD0_V: 0.7, rd_ohm: 20 };      // the lesson's example diode
    const ex = { E_V: 10, R_ohm: 1000 };

    // ---- the real characteristic ----
    let card = S.block('explain', 'האופיין של דיודה אמיתית');
    let sp = S.split(card,
      p('האופיין מראה כמה זרם עובר בדיודה בכל מתח. בדיודת סיליקון, עד קרוב ל-' + LV(0.7) + ' כמעט אין זרם, ומשם הוא עולה בתלילות. בממתח אחורי הזרם זניח.') +
      p('האופיין עקום, ואי אפשר לחשב איתו ביד. לכן מחליפים את הדיודה המוליכה ברכיבים שאנחנו כבר מכירים - <span class="c-wire">חוט</span>, <span class="c-src">מקור מתח</span> ו<span class="c-rd">נגד</span>. לכל החלפה כזאת קוראים <strong>מודל</strong>.'));
    const vReal = { v: 0.5 };
    const realReadout = mk('div', '');
    const sl0 = slider('המתח על הדיודה ' + T('VD'), {
      min: 0, max: 0.8, step: 0.01, value: vReal.v, fmt: function (v) { return 'VD = ' + E.fmtV(v); },
      onInput: function (v) { vReal.v = v; updReal(); }
    });
    sp.text.appendChild(mk('p', 'lrn-do', 'גררו את המתח מ-' + LV(0) + ' עד ' + LV(0.8) + '. עד איזה מתח כמעט אין זרם? מה קורה לזרם בעשירית הוולט האחרונה?'));
    sp.text.appendChild(sl0);
    sp.text.appendChild(realReadout);
    const cvReal = S.canvas(sp.side, 260, 230, function (c) {
      const i = E.realDiodeI_mA(vReal.v);
      vdraw(c, 'drawIVGraph', {
        vMax_V: 0.9, iMax_mA: 30, chars: [{ cfg: {}, real: true, label: 'דיודת סיליקון' }],
        points: i <= 30 ? [{ V_V: vReal.v, I_mA: i, kind: 'dot', project: true }] : []
      }, { xLabel: 'VD [V]', yLabel: 'ID [mA]' });
    }, { label: 'האופיין של דיודת סיליקון' });
    function updReal() {
      const i = E.realDiodeI_mA(vReal.v);
      realReadout.innerHTML = chips([{ lbl: 'המתח', val: 'VD = ' + E.fmtV(vReal.v) }, { lbl: 'הזרם', val: 'ID = ' + (i > 30 ? '> ' + E.fmtI(30) : E.fmtI(i)), color: '--c-char' }]);
      S.redraw(cvReal);
    }
    updReal();

    // ---- what is inside: three models ----
    card = S.block('explain', 'מה יש בתוך הדיודה: שלושה מודלים');
    card.appendChild(mk('div', 'lrn-text', ul([
      '<span class="c-wire">מודל 1, דיודה אידיאלית:</span> חוט. אין עליה מתח בכלל.',
      '<span class="c-src">מודל 2, מקור מתח:</span> סוללה קטנה שמחוברת נגד כיוון הזרם, ועליה מתח קבוע.',
      '<span class="c-rd">מודל 3, מקור מתח ונגד:</span> אותה סוללה, ועוד נגד פנימי קטן בטור אליה.',
      'בכל האיורים הצבעים קבועים: החוט של הדיודה האידיאלית <span class="c-wire">בטורקיז</span>, מקור המתח הפנימי <span class="c-src">בכתום</span>, הנגד הפנימי <span class="c-rd">בסגול</span>, וקו העבודה <span class="c-line">באדום</span>.'
    ])));

    card = S.block('try', 'בוחרים מודל: מבפנים, מעגל התמורה והאופיין');
    card.appendChild(mk('p', 'lrn-do', 'בחרו מודל, והסתכלו על שלושת האיורים יחד: מה יש בתוך הקופסה המקווקות, איך נראה מעגל התמורה, ואיך נראה האופיין. מה משותף לשלושה, ומה משתנה?'));
    let model = 'source';
    const segM = segmented(E.MODEL_KEYS.map(function (k) {
      return { key: k, html: '<span class="lrn-mnum lrn-m-' + k + '">' + E.MODELS[k].num + '</span> ' + E.MODELS[k].nameHe };
    }), model, function (k) { model = k; updM(); });
    card.appendChild(segM);
    const tri = mk('div', 'lrn-tri');
    card.appendChild(tri);
    const cells = [mk('div', 'lrn-tri-cell'), mk('div', 'lrn-tri-cell'), mk('div', 'lrn-tri-cell')];
    cells.forEach(function (x) { tri.appendChild(x); });
    cells[0].appendChild(mk('div', 'lrn-tri-h', 'מה יש בתוך הדיודה'));
    cells[1].appendChild(mk('div', 'lrn-tri-h', 'מעגל התמורה'));
    cells[2].appendChild(mk('div', 'lrn-tri-h', 'האופיין של המודל'));
    const mcfg = function () { return Object.assign({ model: model }, D2); };
    const msol = function () { return E.solveSeries(Object.assign({}, ex, mcfg())); };
    const cvIn = S.canvas(cells[0], 170, 150, function (c) {
      vdraw(c, 'drawModelInside', Object.assign({ conducting: true }, mcfg()), { showValues: true, name: 'D' });
    });
    const cvEq = S.canvas(cells[1], 200, 190, function (c) {
      vdraw(c, 'drawSeriesCircuit', msol(), { view: 'model', showValues: true, meters: false });
    });
    const cvCh = S.canvas(cells[2], 200, 220, function (c) {
      vdraw(c, 'drawIVGraph', {
        vMax_V: 1.2, iMax_mA: 12,
        chars: [{ cfg: {}, real: true, color: 'muted', dash: [4, 4], width: 1.5, label: 'אמיתית' }, { cfg: mcfg() }],
        threshold: model === 'ideal' ? null : (model === 'source' ? { V_V: D2.VD_V, label: 'VD = ' + E.fmtV(D2.VD_V) } : { V_V: D2.VD0_V, label: 'VD0 = ' + E.fmtV(D2.VD0_V) })
      }, { xLabel: 'VD [V]', yLabel: 'ID [mA]', compact: true });
    });
    const mText = mk('div', 'lrn-model-text');
    card.appendChild(mText);
    const MODEL_WORDS = {
      ideal: 'מחליפים את הדיודה ב<span class="c-wire">חוט</span>. על חוט לא נופל מתח, ולכן כל מתח המקור נופל על הנגד. האופיין הוא קו אנכי על ציר הזרם.',
      source: 'מחליפים את הדיודה ב<span class="c-src">סוללה קטנה שמחוברת נגד המקור</span>. היא לוקחת מהמקור מתח קבוע, בדיודת סיליקון כ-' + LV(0.7) + '. רק מה שנשאר נופל על הנגד, והוא שקובע את הזרם. הפלוס שלה בצד שממנו הזרם נכנס. האופיין הוא קו אנכי ב-' + T('VD') + '.',
      sourceR: 'כמו במודל 2, ועוד <span class="c-rd">נגד קטן בתוך הדיודה - ההתנגדות הדינמית</span>. הנגד הפנימי מצטרף בטור לנגד של המעגל, והמתח על הדיודה גדל מעט כשהזרם גדל. האופיין משופע, ומתחיל ב-' + T('VD0') + '.'
    };
    function updM() {
      const m = E.MODELS[model];
      mText.innerHTML = '<div class="lrn-model-card lrn-m-' + model + '"><div class="lrn-model-name">מודל ' + m.num + ': ' + m.nameHe + '</div>' +
        p(MODEL_WORDS[model]) + fbox(model === 'sourceR' ? [m.formulaI, m.formulaV] : [m.formulaV, m.formulaI]) +
        '<div class="lrn-when"><strong>מתי משתמשים:</strong> ' + m.whenHe.replace('VD0', T('VD0')).replace('rd', T('rd')).replace(/VD(?!0)/, T('VD')) + '</div></div>';
      [cvIn, cvEq, cvCh].forEach(S.redraw);
    }
    updM();
    const lr = mk('div', 'lrn-controls');
    lr.appendChild(labButton('פתחו את המודל הזה במעבדה', function () { return { mode: 'series', model: model, cfg: Object.assign({}, ex, mcfg()) }; }));
    card.appendChild(lr);

    // ---- model 3 inside the characteristic: rd from the slope ----
    card = S.block('explain', 'מודל 3 בתוך האופיין: השיפוע נותן את הנגד הפנימי');
    const rdState = { rd: 20 };
    sp = S.split(card, ul([
      'המקום שבו האופיין מתחיל לעלות הוא <span class="c-src">מתח הסף</span>. זו הסוללה הפנימית.',
      'השיפוע של הקטע המוליך נותן את <span class="c-rd">הנגד הפנימי</span>: בוחרים שתי נקודות על הקטע, ומחלקים את שינוי המתח בשינוי הזרם.',
      'קטע תלול - נגד פנימי קטן. קטע אנכי לגמרי - אין נגד פנימי בכלל, וזה מודל 2.'
    ]) + fbox(['rd = ΔVD / ΔID']));
    sp.text.appendChild(mk('p', 'lrn-do', 'גררו את ' + T('rd') + ' ושימו לב למשולש הסגול: אותו שינוי זרם, שינוי מתח אחר. הביאו את ' + T('rd') + ' עד ' + LR(0) + ' - מה קרה לקו?'));
    const rdOut = mk('div', '');
    sp.text.appendChild(slider('ההתנגדות הדינמית ' + T('rd'), {
      min: 0, max: 50, step: 1, value: rdState.rd, fmt: function (v) { return 'rd = ' + E.fmtR(v); },
      onInput: function (v) { rdState.rd = v; updRd(); }
    }));
    sp.text.appendChild(rdOut);
    const I1 = 5, I2 = 25;
    const cvRd = S.canvas(sp.side, 270, 240, function (c) {
      const rd = rdState.rd;
      const cfg = rd > 0 ? { model: 'sourceR', VD0_V: D2.VD0_V, rd_ohm: rd } : { model: 'source', VD_V: D2.VD0_V };
      const v1 = D2.VD0_V + I1 / 1000 * rd, v2 = D2.VD0_V + I2 / 1000 * rd;
      vdraw(c, 'drawIVGraph', {
        vMax_V: 2, iMax_mA: 30, chars: [{ cfg: cfg }],
        slope: rd > 0 ? { V1_V: v1, I1_mA: I1, V2_V: v2, I2_mA: I2, label: 'rd = ' + E.fmtR(rd) } : null,
        threshold: { V_V: D2.VD0_V, label: 'VD0 = ' + E.fmtV(D2.VD0_V) }
      }, { xLabel: 'VD [V]', yLabel: 'ID [mA]' });
    });
    function updRd() {
      const rd = rdState.rd;
      const dV = (I2 - I1) / 1000 * rd;
      rdOut.innerHTML = rd > 0
        ? fbox(['rd = ΔVD / ΔID', '= ' + E.cV(dV) + ' / ' + E.cI(I2 - I1), '= ' + E.fmtR(rd)], 'lrn-formula-rd')
        : note('הקטע אנכי לגמרי: אין נגד פנימי, וזה בדיוק מודל 2.');
      S.redraw(cvRd);
    }
    updRd();

    // ---- worked: the same circuit in the three models ----
    const three = E.solveThreeModels(Object.assign({}, ex, D2));
    const titles = ['הדוגמה במודל 1: חוט', 'הדוגמה במודל 2: סוללה הפוכה', 'הדוגמה במודל 3: סוללה ונגד פנימי'];
    const words = [
      'במקום הדיודה חוט. כל ' + E.cV(ex.E_V) + ' נופלים על הנגד.',
      'הסוללה הפנימית מחוברת נגד המקור, ולכן המתחים מתחסרים. על הנגד נשארים ' + E.cV(three[1].VR_V) + '.',
      'שני הנגדים בטור, ולכן הזרם קטן מעט. המתח על הדיודה הוא המתח של הסוללה הפנימית ועוד המפל על הנגד הפנימי.'
    ];
    const wBlocks = [];
    const blockModel = [];
    three.forEach(function (s, k) {
      const d = E.deriveSeries(Object.assign({}, ex, D2, { model: E.MODEL_KEYS[k] }));
      d.forEach(function (b, j) {
        let lines = b.lines;
        if (k === 0 && j === 1) lines = ['VD = 0 V'];
        if (k === 1 && j === 1) return;            // the lesson stops at the current in model 2
        wBlocks.push({ titleHe: j === 0 ? titles[k] : '', lines: lines, noteHe: j === d.length - 1 || (k === 1) ? words[k] : '' });
        blockModel.push({ k: k, n: lines.length });
      });
    });
    const cmpRows = [['המודל', { f: 'VD' }, { f: 'ID' }]].concat(three.map(function (s) {
      return [E.MODELS[s.model].shortHe, { f: E.fmtV(s.VD_V) }, { f: E.fmtI(s.ID_mA) }];
    }));
    workedBlock(S, 'אותו מעגל בשלושת המודלים', [{
      key: 'w',
      introHtml: p('במעגל מקור מתח, נגד ודיודה בממתח קדמי. חשבו את הזרם במעגל ואת המתח על הדיודה בכל אחד משלושת המודלים. בכל מודל מציירים קודם את מעגל התמורה, ורק אז מחשבים.'),
      givenPairs: [['E', E.fmtV(ex.E_V)], ['R', E.fmtR(ex.R_ohm)], ['VD', E.fmtV(D2.VD_V)], ['VD0', E.fmtV(D2.VD0_V)], ['rd', E.fmtR(D2.rd_ohm)]],
      blocks: wBlocks,
      afterHtml: '<div class="lrn-dtitle">סיכום הדוגמה</div>' + table(cmpRows, { cls: 'lrn-cmp' }) +
        note('כשמתח המקור גדול בהרבה ממתח הדיודה, שלושת המודלים נותנים כמעט אותו זרם. כשהמקור קטן, ההבדל גדול - ואז המודל שנבחר קובע את התשובה.'),
      fig: {
        h: 220, hm: 200, caption: 'מעגל התמורה של המודל שבשורה האחרונה שנחשפה',
        draw: function (c, shown) {
          let g = 0, k = 0;
          const end = [0, 0, 0];
          for (let b = 0; b < blockModel.length; b++) { if (shown > g) k = blockModel[b].k; g += blockModel[b].n; end[blockModel[b].k] = g; }
          vdraw(c, 'drawSeriesCircuit', three[k], { view: 'model', showValues: true, meters: shown >= end[k] });
        }
      }
    }]);

    // ---- try: large source or small source ----
    card = S.block('try', 'מקור גדול או מקור קטן: מתי הבחירה משנה?');
    const big = { E: 10 };
    sp = S.split(card, p('אותו נגד של ' + LR(ex.R_ohm) + ' ואותה דיודה, בשלושת המודלים. גררו את המקור מ-' + LV(20) + ' עד ' + LV(1) + ', והשוו את שלושת הזרמים.'));
    const bigOut = mk('div', '');
    sp.text.appendChild(slider('מתח המקור ' + T('E'), {
      min: 0.5, max: 20, step: 0.1, value: big.E, fmt: function (v) { return 'E = ' + E.fmtV(v); },
      onInput: function (v) { big.E = v; updBig(); }
    }));
    sp.side.appendChild(bigOut);
    function updBig() {
      const t = E.solveThreeModels(Object.assign({ E_V: big.E, R_ohm: ex.R_ohm }, D2));
      const max = Math.max(t[0].ID_mA, 1e-9);
      const diff = t[0].ID_mA > 0 ? (t[0].ID_mA - t[2].ID_mA) / t[0].ID_mA * 100 : 0;
      const cols = ['--c-wire', '--c-src', '--c-rd'];
      bigOut.innerHTML = bars(t.map(function (s, k) {
        return { lbl: 'מודל ' + s.modelNum + ' - ' + E.MODELS[s.model].shortHe, value: s.ID_mA, max: max, color: cols[k], val: 'ID = ' + E.fmtI(s.ID_mA) };
      })) + '<div class="lrn-status ' + (diff < 10 ? 'is-on' : 'is-warn') + '">' +
        'ההפרש בין מודל 1 למודל 3: ' + L(E.fmtNum(diff, 1) + '%') + '. ' +
        (diff < 10 ? 'המקור גדול בהרבה ממתח הדיודה - כמעט אותו זרם בשלושת המודלים.' : 'המקור קטן - ההבדל גדול, והמודל שנבחר קובע את התשובה.') + '</div>';
    }
    updBig();

    // ---- the three models in one table ----
    card = S.block('table', 'שלושת המודלים בטבלה אחת');
    const cmp = C.FORMULA_SHEET[0];
    card.appendChild(mk('div', '', table(cmp.compare, { rowHead: true, cls: 'u5-compare', headCls: function (i) { return 'u5-col-' + i; } }) + note(cmp.noteHe)));

    // ---- check: exercises 1 to 3 ----
    const q = { E_V: 12, R_ohm: 1200 };
    const e1 = E.solveSeries(Object.assign({ model: 'ideal' }, q));
    const e2 = E.solveSeries(Object.assign({ model: 'source', VD_V: 0.6 }, q));
    const e3 = E.solveSeries(Object.assign({ model: 'sourceR', VD0_V: 0.6, rd_ohm: 100 }, q));
    checkBlock(S, [
      numQ('דיודה אידיאלית, ' + L('E = ' + E.fmtV(q.E_V)) + ', ' + L('R = ' + E.fmtR(q.R_ohm)) + '. מה הזרם במעגל?', e1.ID_mA, 'mA', 'ID = ' + E.fmtI(e1.ID_mA),
        'דיודה אידיאלית היא חוט: ' + L('ID = E / R') + '.'),
      numQ('אותו מעגל, אבל עכשיו על הדיודה המוליכה נופל מתח קבוע ' + L('VD = ' + E.fmtV(0.6)) + '. מה הזרם?', e2.ID_mA, 'mA', 'ID = ' + E.fmtI(e2.ID_mA),
        'במודל 2 מחסירים את מתח הדיודה לפני שמחלקים: ' + L('ID = (E - VD) / R') + '.',
        [{ value: e1.ID_mA, msgHe: 'שכחתם להחסיר את ' + T('VD') + ': הסוללה הפנימית לוקחת מהמקור ' + LV(0.6) + ' לפני הנגד.' }]),
      numQ('אותו מעגל במודל 3: ' + L('VD0 = ' + E.fmtV(0.6)) + ', ' + L('rd = ' + E.fmtR(100)) + '. מה המתח על הדיודה ' + T('VD') + '?', e3.VD_V, 'V', 'VD = ' + E.fmtV(e3.VD_V),
        'קודם הזרם ' + L('ID = (E - VD0) / (R + rd) = ' + E.fmtI(e3.ID_mA)) + ', ואז ' + L('VD = VD0 + ID · rd') + '.',
        [{ value: 0.6, msgHe: 'זה רק מתח הסף. במודל 3 מוסיפים לו את המפל על הנגד הפנימי, ' + L('ID · rd') + '.' },
          { value: e3.VR_V, msgHe: 'זה המתח על הנגד החיצוני ' + T('R') + ', לא על הדיודה.' }]),
      {
        type: 'mc', promptHtml: 'בשאלה נתונים ' + T('VD0') + ' ו-' + T('rd') + '. באיזה מודל משתמשים?',
        options: [
          { html: 'מודל 1 - דיודה אידיאלית', ok: false, whyHe: 'מודל 1 משתמשים רק כשכתוב שהדיודה אידיאלית.' },
          { html: 'מודל 2 - מקור מתח', ok: false, whyHe: 'מודל 2 מתעלם מ-' + T('rd') + '. אם הוא נתון, הוא חלק מהתשובה.' },
          { html: 'מודל 3 - מקור מתח ונגד', ok: true, whyHe: 'מתח הסף הוא הסוללה הפנימית, ו-' + T('rd') + ' הוא הנגד הפנימי שבטור אליה.' }
        ]
      }
    ]);

    S.lab = function () { return { mode: 'series', model: model, cfg: Object.assign({}, ex, mcfg()) }; };
  };

  // =============================================================================================
  // Station 3 - conducting or not
  // =============================================================================================
  builders.s3 = function (S) {
    const VD = 0.7, R = 150;
    let card = S.block('explain', 'השיטה: מוציאים את הדיודה בדמיון');
    card.appendChild(mk('div', 'lrn-text', ul([
      'מוציאים את הדיודה מהמעגל בדמיון, ומחשבים את המתח בין נקודת האנודה לנקודת הקתודה.',
      'אם המתח הזה גדול ממתח הסף של המודל, הדיודה מוליכה - ומחליפים אותה במעגל התמורה שלה.',
      'אם הוא קטן ממתח הסף או שלילי, הדיודה היא <strong>נתק</strong>: הזרם אפס, ואין מפל מתח על הנגד שבטור לה.'
    ]) + '<div class="lrn-callout"><strong>הטעות הקלאסית:</strong> דיודה שאינה מוליכה אינה "אפס וולט". היא נתק, ולכן <strong>כל מתח המקור נופל עליה</strong>.</div>' +
      p('בתוך הנוסחאות: מוליכה בשורה הראשונה, נתק בשנייה.') + fbox(['E > VD  →  ID = (E - VD) / R', 'E ≤ VD  →  ID = 0 ,  VR = 0 ,  VD = E'])));

    card = S.block('try', 'מדי מתח על הנגד ועל הדיודה');
    const st = { E: 0.3, rev: false, inside: false };
    const sp = S.split(card, p('בדיודה הזאת מתח ההולכה ' + LV(VD) + ', והנגד ' + LR(R) + '. על הנגד ועל הדיודה מחוברים מדי מתח.') +
      '<p class="lrn-do">גררו את המקור מ-' + LV(0) + ' עד ' + LV(2) + '. מתי מתחיל לזרום זרם? כל עוד הדיודה אינה מוליכה - מה מראה המד שעל הנגד, ומה מראה המד שעל הדיודה? אחר כך הפכו את הדיודה.</p>');
    sp.text.appendChild(slider('מתח המקור ' + T('E'), {
      min: 0, max: 2, step: 0.05, value: st.E, fmt: function (v) { return 'E = ' + E.fmtV(v); },
      onInput: function (v) { st.E = v; upd3(); }
    }));
    const ctl = mk('div', 'lrn-controls');
    const bRev = btn('btn', '⇄ הפכו את הדיודה', function () { st.rev = !st.rev; upd3(); });
    ctl.appendChild(bRev);
    ctl.appendChild(checkbox('הראו מה יש בתוך הדיודה', false, function (v) { st.inside = v; upd3(); }));
    sp.text.appendChild(ctl);
    const meters = mk('div', '');
    const status = mk('div', 'lrn-status');
    sp.text.appendChild(meters);
    sp.text.appendChild(status);
    const sol3 = function () { return E.solveSeries({ E_V: st.E, R_ohm: R, model: 'source', VD_V: VD, diodeReversed: st.rev }); };
    const cv = S.canvas(sp.side, 250, 230, function (c, ph) {
      const s = sol3();
      vdraw(c, 'drawSeriesCircuit', s, { view: st.inside ? 'model' : 'symbol', showValues: true, meters: true, flowPhase: s.conducting ? ph : undefined });
    }, { animated: true, speed: function () { return flowSpeed(sol3().ID_mA, 6); } });
    const lr = mk('div', 'lrn-controls');
    lr.appendChild(labButton('פתחו את המעגל הזה במעבדה', function () { return { mode: 'series', model: 'source', cfg: { E_V: st.E, R_ohm: R, model: 'source', VD_V: VD, diodeReversed: st.rev } }; }));
    sp.text.appendChild(lr);
    function upd3() {
      const s = sol3();
      bRev.classList.toggle('lrn-on', st.rev);
      meters.innerHTML = chips([
        { lbl: 'הזרם', val: 'ID = ' + E.fmtI(s.ID_mA), color: '--c-line' },
        { lbl: 'מד המתח על הנגד', val: 'VR = ' + E.fmtV(s.VR_V) },
        { lbl: 'מד המתח על הדיודה', val: 'VD = ' + E.fmtV(s.VD_V), color: '--c-src' }
      ]);
      let html, cls;
      if (s.state === 'on') {
        cls = 'is-on';
        html = '<strong>מוליכה.</strong> ' + L(E.fmtV(s.E_V) + ' > ' + E.fmtV(VD)) + ': על הדיודה נשאר ' + LV(s.VD_V) + ', וכל השאר, ' + LV(s.VR_V) + ', נופל על הנגד.';
      } else if (s.state === 'below') {
        cls = 'is-off';
        html = '<strong>אינה מוליכה - נתק.</strong> ' + L(E.fmtV(s.E_V) + ' ≤ ' + E.fmtV(VD)) + ': המקור אינו גדול ממתח הסף. אין זרם, ולכן על הנגד ' + LV(0) + ' - ו<strong>כל ' + LV(s.E_V) + ' של המקור נופלים על הדיודה</strong>.';
      } else {
        cls = 'is-off';
        html = '<strong>ממתח אחורי - נתק.</strong> אין זרם ואין מפל על הנגד. על הדיודה נופל כל מתח המקור, בכיוון האחורי: ' + LV(s.VD_V) + '.';
      }
      status.className = 'lrn-status ' + cls;
      status.innerHTML = html;
      S.redraw(cv);
    }
    upd3();

    // ---- worked: exercises 5 and 4 ----
    const w5 = { E_V: 0.5, R_ohm: 1000, model: 'source', VD_V: 0.7 };
    const w4 = { E_V: 12, R_ohm: 1200, model: 'source', VD_V: 0.6, diodeReversed: true };
    const s5 = E.solveSeries(w5), s4 = E.solveSeries(w4);
    workedBlock(S, 'מוליכה או לא - שתי דוגמאות', [
      {
        key: 'e5', tabHtml: 'מקור קטן ממתח הסף',
        introHtml: p('הדיודה בממתח קדמי, ומתח ההולכה שלה ' + LV(w5.VD_V) + '. האם הדיודה מוליכה? מה הזרם במעגל?'),
        givenPairs: [['E', E.fmtV(w5.E_V)], ['VD', E.fmtV(w5.VD_V)]],
        blocks: E.deriveSeries(w5),
        afterHtml: note('מוציאים את הדיודה: בין האנודה לקתודה יש ' + LV(w5.E_V) + ' בלבד, פחות ממתח הסף ' + LV(w5.VD_V) + '. הדיודה אינה מוליכה, וכל ' + LV(s5.VD_V) + ' נמצאים עליה.'),
        fig: { h: 220, hm: 200, draw: function (c, shown, total) { vdraw(c, 'drawSeriesCircuit', s5, { view: shown >= total ? 'model' : 'symbol', showValues: true, meters: shown >= total }); } }
      },
      {
        key: 'e4', tabHtml: 'הופכים את הדיודה',
        introHtml: p('הופכים את הדיודה במעגל של ' + LV(w4.E_V) + ' ו-' + LR(w4.R_ohm) + '. מה הזרם במעגל? מה המתח על הנגד, ומה המתח על הדיודה?'),
        givenPairs: [['E', E.fmtV(w4.E_V)], ['R', E.fmtR(w4.R_ohm)]],
        blocks: E.deriveSeries(w4),
        afterHtml: note('הדיודה בממתח אחורי - היא נתק. אין זרם, ולכן אין מפל מתח על הנגד, וכל ' + LV(w4.E_V) + ' נופלים על הדיודה בכיוון האחורי.'),
        fig: { h: 220, hm: 200, draw: function (c, shown, total) { vdraw(c, 'drawSeriesCircuit', s4, { view: shown >= total ? 'model' : 'symbol', showValues: true, meters: shown >= total }); } }
      }
    ]);

    // ---- check ----
    const q7 = E.solveSeries({ E_V: 9, R_ohm: 1000, model: 'source', VD_V: 0.7, diodeReversed: true });
    const q5 = E.solveSeries({ E_V: 0.5, R_ohm: 1000, model: 'source', VD_V: 0.7 });
    checkBlock(S, [
      {
        type: 'mc', promptHtml: 'הופכים את הדיודה במעגל של ' + LV(s4.E_V) + '. מה המתח על הדיודה?',
        options: [
          { html: LV(0), ok: false, whyHe: 'זו הטעות הקלאסית: דיודה שאינה מוליכה אינה "אפס וולט". היא נתק, וכל המתח נופל עליה.' },
          { html: LV(Math.abs(s4.VD_V)) + ' (בכיוון האחורי)', ok: true, whyHe: 'אין זרם, ולכן אין מפל על הנגד - כל מתח המקור על הדיודה.' },
          { html: LV(0.6), ok: false, whyHe: 'מתח ההולכה נופל על דיודה רק כשהיא מוליכה. בממתח אחורי היא נתק.' },
          { html: LV(s4.E_V - 0.6), ok: false, whyHe: 'החסרתם את מתח ההולכה, כאילו הדיודה מוליכה. היא בממתח אחורי - אין זרם בכלל.' }
        ]
      },
      {
        type: 'mc', promptHtml: 'דיודה בממתח קדמי עם מתח הולכה ' + LV(0.7) + ', ומקור של ' + LV(q5.E_V) + '. מה הזרם?',
        options: [
          { html: LI(q5.ID_mA) + ' - הדיודה אינה מוליכה', ok: true, whyHe: 'המתח שמגיע לדיודה, ' + LV(q5.E_V) + ', קטן ממתח הסף.' },
          { html: 'זרם קטן, כי הדיודה בממתח קדמי', ok: false, whyHe: 'ממתח קדמי לא מספיק: צריך גם שהמתח יגיע למתח הסף.' },
          { html: 'זרם בכיוון ההפוך', ok: false, whyHe: 'אין שום דבר שידחוף זרם בכיוון ההפוך - המקור מחובר בכיוון ההולכה.' }
        ]
      },
      numQ('בתרגיל ע7 הדיודה הפוכה, והמקור ' + LV(q7.E_V) + '. מה יראה מד המתח שעל <strong>הנגד</strong>?', q7.VR_V, 'V', 'VR = ' + E.fmtV(q7.VR_V),
        'אין זרם, ולכן אין מפל מתח על הנגד.', [{ value: q7.E_V, msgHe: 'כל המתח אכן נופל על רכיב אחד - אבל על הדיודה, לא על הנגד. בלי זרם ' + L('VR = ID · R = 0') + '.' }]),
      numQ('ובאותו מעגל: מה יראה מד המתח שעל <strong>הדיודה</strong>? (גודל המתח)', Math.abs(q7.VD_V), 'V', '|VD| = ' + E.fmtV(Math.abs(q7.VD_V)),
        'כל מתח המקור נופל על הדיודה, כי היא נתק.', [{ value: 0, msgHe: 'זו הטעות הקלאסית: דיודה שאינה מוליכה אינה "אפס וולט" - היא נתק, וכל מתח המקור עליה.' }], { acceptAbs: true })
    ]);

    S.lab = function () { return { mode: 'series', model: 'source', cfg: { E_V: st.E, R_ohm: R, model: 'source', VD_V: VD, diodeReversed: st.rev } }; };
  };

  // =============================================================================================
  // Station 4 - the load line: points A and B
  // =============================================================================================
  builders.s4 = function (S) {
    const base = { E_V: 1.5, R_ohm: 50 };
    const AX = { vMax_V: 3.2, iMax_mA: 64 };

    let card = S.block('explain', 'שני קווים על אותו גרף');
    let sp = S.split(card, ul([
      'הקו <span class="c-char">הכחול</span> הוא האופיין: כל הצירופים של מתח וזרם <strong>שהדיודה מרשה</strong>.',
      'הקו <span class="c-line">האדום</span> הוא קו העבודה: כל הצירופים של מתח וזרם <strong>שהמקור והנגד מרשים</strong>.',
      'הדיודה מחוברת למעגל, ולכן המתח והזרם חייבים להיות על שני הקווים. יש רק נקודה אחת כזאת: נקודת המפגש <span class="c-q">' + T('Q') + '</span>.'
    ]) + p('בתחנה הזאת בונים את הקו האדום. נקודת המפגש היא התחנה הבאה.'));
    S.canvas(sp.side, 260, 230, function (c) {
      const s = E.solveSeries(Object.assign({}, base, D5));
      vdraw(c, 'drawIVGraph', {
        vMax_V: 1.7, iMax_mA: 34, chars: [{ cfg: D5 }], lines: [{ E_V: base.E_V, R_ohm: base.R_ohm }],
        points: [{ V_V: s.Q.V_V, I_mA: s.Q.I_mA, kind: 'Q', label: 'Q', project: true }]
      }, { xLabel: 'VD [V]', yLabel: 'ID [mA]' });
    });

    // ---- try: build the line in three clicks ----
    card = S.block('try', 'בונים את קו העבודה בשלוש לחיצות');
    const b = { step: 0 };
    sp = S.split(card, p('המעגל: מקור של ' + LV(base.E_V) + ' ונגד של ' + LR(base.R_ohm) + '. קו העבודה נבנה משתי שאלות: מה הזרם אם מקצרים את הדיודה, ומה המתח אם מנתקים אותה.'));
    const steps = mk('div', 'lrn-steps3');
    const bA = btn('btn', '<span class="lrn-stepn">1</span> מקצרים את הדיודה: הנקודה ' + T('A'), function () { b.step = Math.max(b.step, 1); updB(); });
    const bB = btn('btn', '<span class="lrn-stepn">2</span> מנתקים את הדיודה: הנקודה ' + T('B'), function () { b.step = Math.max(b.step, 2); updB(); });
    const bJ = btn('btn', '<span class="lrn-stepn">3</span> מחברים את ' + T('A') + ' ואת ' + T('B'), function () { b.step = 3; updB(); });
    const bR = btn('btn btn-sm', 'מההתחלה', function () { b.step = 0; updB(); });
    [bA, bB, bJ, bR].forEach(function (x) { steps.appendChild(x); });
    sp.text.appendChild(steps);
    const stepText = mk('div', 'lrn-steptext');
    sp.text.appendChild(stepText);
    const ll0 = E.loadLine(base.E_V, base.R_ohm);
    const sideRow = mk('div', 'lrn-side-pair');
    sp.side.appendChild(sideRow);
    const cA = mk('div', ''), cG = mk('div', '');
    sideRow.appendChild(cG); sideRow.appendChild(cA);
    const cvMini = S.canvas(cA, 200, 190, function (c) {
      if (b.step === 1) {
        vdraw(c, 'drawSeriesCircuit', E.solveSeries(Object.assign({ model: 'ideal' }, base)), { view: 'model', showValues: true, meters: true, labels: { D: 'קצר' } });
      } else if (b.step === 2) {
        vdraw(c, 'drawSeriesCircuit', E.solveSeries(Object.assign({ model: 'source', VD_V: 1e6 }, base)), { view: 'model', showValues: true, meters: true, labels: { D: 'נתק' } });
      } else {
        vdraw(c, 'drawSeriesCircuit', E.solveSeries(Object.assign({}, base, D5)), { view: 'symbol', showValues: true, meters: false });
      }
    }, { caption: 'המעגל, כפי שמדמיינים אותו בשלב הזה' });
    const cvBuild = S.canvas(cG, 250, 230, function (c) {
      const pts = [];
      if (b.step >= 1) pts.push({ V_V: 0, I_mA: ll0.A.I_mA, kind: 'A', label: 'A (' + E.fmtI(ll0.A.I_mA) + ')' });
      if (b.step >= 2) pts.push({ V_V: ll0.B.V_V, I_mA: 0, kind: 'B', label: 'B (' + E.fmtV(ll0.B.V_V) + ')' });
      vdraw(c, 'drawIVGraph', {
        vMax_V: 1.7, iMax_mA: 34, chars: [{ cfg: D5 }],
        lines: b.step >= 3 ? [{ E_V: base.E_V, R_ohm: base.R_ohm }] : [], points: pts
      }, { xLabel: 'VD [V]', yLabel: 'ID [mA]' });
    });
    const dA = E.deriveLoadLine(base.E_V, base.R_ohm);
    function updB() {
      bA.classList.toggle('lrn-done', b.step >= 1);
      bB.classList.toggle('lrn-done', b.step >= 2);
      bJ.classList.toggle('lrn-done', b.step >= 3);
      bB.disabled = b.step < 1;
      bJ.disabled = b.step < 2;
      let html = '';
      if (b.step === 0) html = p('לחצו על שלב 1.');
      if (b.step >= 1) html += '<div class="lrn-stepblk"><strong class="c-wire">הנקודה A:</strong> שואלים: מה היה הזרם אילו לא היה נופל על הדיודה מתח בכלל? אז כל מתח המקור היה על הנגד. זו הנקודה ' + T('A') + ', והיא יושבת על ציר הזרם.' + fbox(dA[0].lines) + '</div>';
      if (b.step >= 2) html += '<div class="lrn-stepblk"><strong class="c-b">הנקודה B:</strong> שואלים: מה היה המתח על הדיודה אילו לא זרם זרם בכלל? בלי זרם אין מפל מתח על הנגד, ולכן כל מתח המקור מגיע אל הדיודה. זו הנקודה ' + T('B') + ', והיא יושבת על ציר המתח.' + fbox(dA[1].lines) + '</div>';
      if (b.step >= 3) html += '<div class="lrn-stepblk"><strong class="c-line">קו העבודה:</strong> קו ישר בין שתי הנקודות. כל נקודה עליו מקיימת את חוק המתחים של המעגל, וזו גם המשוואה של הקו.' + fbox(['E = ID · R + VD', 'ID = (E - VD) / R', 'ID = (' + E.cV(base.E_V) + ' - VD) / ' + E.cR(base.R_ohm)]) + '</div>';
      stepText.innerHTML = html;
      S.redraw(cvMini);
      S.redraw(cvBuild);
    }
    updB();

    // ---- explain: the slope of the load line ----
    card = S.block('explain', 'גם לקו העבודה יש שיפוע: הנגד החיצוני');
    card.appendChild(mk('div', 'lrn-text', ul([
      'שני שיפועים, שני נגדים: השיפוע של <span class="c-char">האופיין</span> נותן את <span class="c-rd">הנגד הפנימי</span> של הדיודה, והשיפוע של <span class="c-line">קו העבודה</span> נותן את הנגד החיצוני ' + T('R') + '.',
      'לאורך קו העבודה המתח משתנה ב-' + T('E') + ', והזרם משתנה ב-' + T('E') + ' חלקי ' + T('R') + '. היחס בין שני השינויים הוא הנגד החיצוני.',
      'לכן מקו נתון אפשר למצוא את המעגל: המקור הוא המתח של הנקודה ' + T('B') + ', והנגד הוא המתח הזה חלקי הזרם של הנקודה ' + T('A') + '.',
      'בדיודה זה פחות חשוב. בשאלת הטרנזיסטור בבגרות זה בדיוק מה שמבקשים: למצוא מקו העבודה את מתח הספק ואת נגד הקולט.'
    ]) + fbox(['R = ΔV / ΔI = E / Imax'])));

    // ---- try: move the line ----
    card = S.block('try', 'מזיזים את הקו: מקור גדול יותר, נגד גדול יותר');
    const mv = { E: base.E_V, R: base.R_ohm, ghost: { E: base.E_V, R: base.R_ohm }, dragging: false };
    sp = S.split(card, p('הקו המקווקו הוא הקו שלפני השינוי האחרון. גררו כל פעם מחוון אחד, ושימו לב לשתי הנקודות.') +
      '<p class="lrn-do">הגדילו את המקור: לאן זזות ' + T('A') + ' ו-' + T('B') + '? האם השיפוע השתנה? אחר כך הגדילו את הנגד: איזו נקודה זזה, ואיזו נשארת?</p>');
    const beginGesture = function () { if (!mv.dragging) { mv.ghost = { E: mv.E, R: mv.R }; mv.dragging = true; } };
    const endGesture = function () { mv.dragging = false; };
    const slE = slider('מתח המקור ' + T('E'), {
      min: 0.5, max: 3, step: 0.1, value: mv.E, fmt: function (v) { return 'E = ' + E.fmtV(v); },
      onInput: function (v) { beginGesture(); mv.E = v; updMv(); }, onChange: endGesture
    });
    const slR = slider('הנגד ' + T('R'), {
      min: 50, max: 200, step: 5, value: mv.R, fmt: function (v) { return 'R = ' + E.fmtR(v); },
      onInput: function (v) { beginGesture(); mv.R = v; updMv(); }, onChange: endGesture
    });
    sp.text.appendChild(slE);
    sp.text.appendChild(slR);
    const mvOut = mk('div', '');
    const mvMsg = mk('div', 'lrn-status');
    sp.text.appendChild(mvOut);
    sp.text.appendChild(mvMsg);
    const cvMv = S.canvas(sp.side, 280, 240, function (c) {
      const ll = E.loadLine(mv.E, mv.R), g = mv.ghost;
      const lines = [];
      if (g.E !== mv.E || g.R !== mv.R) lines.push({ E_V: g.E, R_ohm: g.R, dash: [6, 5], label: 'לפני' });
      lines.push({ E_V: mv.E, R_ohm: mv.R, label: 'E = ' + E.fmtV(mv.E) + ', R = ' + E.fmtR(mv.R) });
      vdraw(c, 'drawIVGraph', {
        vMax_V: AX.vMax_V, iMax_mA: AX.iMax_mA, lines: lines,
        points: [{ V_V: 0, I_mA: ll.A.I_mA, kind: 'A', label: 'A' }, { V_V: ll.B.V_V, I_mA: 0, kind: 'B', label: 'B' }]
      }, { xLabel: 'VD [V]', yLabel: 'ID [mA]' });
    });
    const lr = mk('div', 'lrn-controls');
    lr.appendChild(labButton('גררו את הקו במעבדה', function () { return { mode: 'series', model: 'sourceR', cfg: Object.assign({ E_V: mv.E, R_ohm: mv.R }, D5) }; }));
    sp.text.appendChild(lr);
    function updMv() {
      const ll = E.loadLine(mv.E, mv.R), g = mv.ghost, lg = E.loadLine(g.E, g.R);
      mvOut.innerHTML = chips([
        { lbl: 'הנקודה A', val: E.fmtI(ll.A.I_mA), color: '--c-wire' },
        { lbl: 'הנקודה B', val: E.fmtV(ll.B.V_V), color: '--c-b' },
        { lbl: 'הנגד מהשיפוע', val: 'R = E / Imax = ' + E.fmtR(E.circuitFromLoadLine(ll.B.V_V, ll.A.I_mA).R_ohm), color: '--c-line' }
      ]);
      let msg = '';
      if (mv.E !== g.E && mv.R === g.R) msg = 'המקור ' + (mv.E > g.E ? 'גדל' : 'קטן') + ': שתי הנקודות ' + (mv.E > g.E ? 'מתרחקות מהראשית' : 'מתקרבות לראשית') + ', והשיפוע לא משתנה כי הנגד לא השתנה. הקו זז במקביל לעצמו.';
      else if (mv.R !== g.R && mv.E === g.E) msg = 'הנגד ' + (mv.R > g.R ? 'גדל: הנקודה ' + T('A') + ' יורדת מ-' + LI(lg.A.I_mA) + ' ל-' + LI(ll.A.I_mA) + ', והנקודה ' + T('B') + ' נשארת במקומה. הקו נעשה שטוח יותר.' : 'קטן: הנקודה ' + T('A') + ' עולה מ-' + LI(lg.A.I_mA) + ' ל-' + LI(ll.A.I_mA) + ', והנקודה ' + T('B') + ' נשארת במקומה. הקו נעשה תלול יותר.');
      else if (mv.R !== g.R && mv.E !== g.E) msg = 'שיניתם את שניהם. כדי לראות כל השפעה לחוד, גררו כל פעם מחוון אחד.';
      else msg = 'גררו אחד המחוונים.';
      mvMsg.innerHTML = msg;
      S.redraw(cvMv);
    }
    updMv();

    // ---- worked: exercises 9 and 10 ----
    const w9 = { E_V: 3, R_ohm: 150 };
    const d9 = E.deriveLoadLine(w9.E_V, w9.R_ohm);
    const l10 = { B_V: 6, A_mA: 12 };
    const c10 = E.circuitFromLoadLine(l10.B_V, l10.A_mA);
    workedBlock(S, 'מהמעגל אל הקו, ומהקו אל המעגל', [
      {
        key: 'w9', tabHtml: 'שתי הנקודות של הקו',
        introHtml: p('למעגל של מקור ' + LV(w9.E_V) + ' ונגד ' + LR(w9.R_ohm) + ': א. כתבו את משוואת קו העבודה. ב. מצאו את נקודות החיתוך של הקו עם ציר הזרם ועם ציר המתח.'),
        givenPairs: [['E', E.fmtV(w9.E_V)], ['R', E.fmtR(w9.R_ohm)]],
        blocks: [{ titleHe: 'משוואת קו העבודה', lines: ['ID = (E - VD) / R', 'ID = (' + E.cV(w9.E_V) + ' - VD) / ' + E.cR(w9.R_ohm)] }].concat(d9),
        fig: {
          h: 240, hm: 220, draw: function (c, shown, total) {
            const ll = E.loadLine(w9.E_V, w9.R_ohm);
            const pts = [];
            if (shown >= 5) pts.push({ V_V: 0, I_mA: ll.A.I_mA, kind: 'A', label: 'A (' + E.fmtI(ll.A.I_mA) + ')' });
            if (shown >= 6) pts.push({ V_V: ll.B.V_V, I_mA: 0, kind: 'B', label: 'B (' + E.fmtV(ll.B.V_V) + ')' });
            vdraw(c, 'drawIVGraph', { vMax_V: 3.4, iMax_mA: 24, lines: shown >= total ? [{ E_V: w9.E_V, R_ohm: w9.R_ohm }] : [], points: pts }, { xLabel: 'VD [V]', yLabel: 'ID [mA]' });
          }
        }
      },
      {
        key: 'w10', tabHtml: 'מהקו אל המעגל',
        introHtml: p('באיור משורטט קו העבודה של מעגל טורי: מקור, נגד ודיודה. מצאו מהקו את מתח המקור ואת התנגדות הנגד.') +
          note('זה בדיוק הסעיף של בגרות 2021 שאלה 3, שם קוראים מקו העבודה של הטרנזיסטור את מתח הספק ואת נגד הקולט.'),
        blocks: E.deriveCircuitFromLoadLine(l10.B_V, l10.A_mA),
        afterHtml: p('הקו חותך את ציר המתח במתח המקור, ' + LV(c10.E_V) + ', ואת ציר הזרם בזרם המרבי. היחס ביניהם הוא הנגד, ' + LR(c10.R_ohm) + '.'),
        fig: {
          h: 240, hm: 220, draw: function (c) {
            vdraw(c, 'drawIVGraph', {
              vMax_V: 7, iMax_mA: 14, lines: [{ E_V: c10.E_V, R_ohm: c10.R_ohm }],
              points: [{ V_V: 0, I_mA: l10.A_mA, kind: 'A' }, { V_V: l10.B_V, I_mA: 0, kind: 'B' }]
            }, { xLabel: 'VD [V]', yLabel: 'ID [mA]' });
          }
        }
      }
    ]);

    // ---- check ----
    const q1 = E.loadLine(2.4, 120);
    const q2 = E.circuitFromLoadLine(4, 20);
    checkBlock(S, [
      numQ('מקור של ' + LV(2.4) + ' ונגד של ' + LR(120) + '. באיזה זרם קו העבודה חותך את ציר הזרם (הנקודה ' + T('A') + ')?', q1.A.I_mA, 'mA', 'ID(A) = ' + E.fmtI(q1.A.I_mA),
        'מקצרים את הדיודה: ' + L('ID(A) = E / R') + '.',
        [{ value: (2.4 - 0.7) / 120 * 1000, msgHe: 'בנקודה ' + T('A') + ' מקצרים את הדיודה - לא מחסירים את מתח ההולכה. זו הנקודה שבה ' + L('VD = 0') + '.' }]),
      numQ('קו עבודה חותך את ציר המתח ב-' + LV(4) + ' ואת ציר הזרם ב-' + LI(20) + '. מה הנגד במעגל, באוהם?', q2.R_ohm, 'Ω', 'R = ' + E.fmtR(q2.R_ohm),
        'המתח של ' + T('B') + ' חלקי הזרם של ' + T('A') + ': ' + L('R = E / Imax') + '.',
        [{ value: 4 * 20, msgHe: 'כפלתם במקום לחלק. ' + L('R = E / Imax') + '.' }]),
      {
        type: 'mc', promptHtml: 'מגדילים את הנגד ומשאירים את המקור. מה קורה לקו העבודה?',
        options: [
          { html: 'הקו זז במקביל לעצמו', ok: false, whyHe: 'זה מה שקורה כשמשנים את המקור. השיפוע תלוי בנגד, ולכן כאן הוא משתנה.' },
          { html: 'הנקודה ' + T('A') + ' יורדת, והנקודה ' + T('B') + ' נשארת', ok: true, whyHe: T('A') + ' היא ' + L('E / R') + ' ולכן יורדת; ' + T('B') + ' היא ' + T('E') + ' ולא תלויה בנגד. הקו נעשה שטוח יותר.' },
          { html: 'הנקודה ' + T('B') + ' זזה ימינה, והנקודה ' + T('A') + ' נשארת', ok: false, whyHe: T('B') + ' היא מתח המקור, והוא לא השתנה.' }
        ]
      },
      {
        type: 'mc', promptHtml: 'מגדילים את המקור ומשאירים את הנגד. מה קורה לקו העבודה?',
        options: [
          { html: 'הקו זז במקביל לעצמו, הרחק מהראשית', ok: true, whyHe: 'שתי הנקודות מתרחקות מהראשית, והשיפוע לא משתנה כי הנגד לא השתנה.' },
          { html: 'הקו נעשה תלול יותר', ok: false, whyHe: 'השיפוע נקבע רק על ידי הנגד, ' + L('R = ΔV / ΔI') + '. הנגד לא השתנה.' },
          { html: 'הקו לא זז - הוא תלוי רק בדיודה', ok: false, whyHe: 'הפוך: קו העבודה תלוי רק במקור ובנגד. הדיודה קובעת את האופיין, לא את הקו.' }
        ]
      }
    ]);

    S.lab = function () { return { mode: 'series', model: 'sourceR', cfg: Object.assign({ E_V: mv.E, R_ohm: mv.R }, D5) }; };
  };

  // =============================================================================================
  // Station 5 - the operating point Q
  // =============================================================================================
  builders.s5 = function (S) {
    const base = { E_V: 1.5, R_ohm: 50 };
    const models5 = {
      ideal: { model: 'ideal' },
      source: { model: 'source', VD_V: 0.7 },
      sourceR: D5
    };

    let card = S.block('explain', 'נקודת העבודה: איפה שני הקווים נפגשים');
    const st = { model: 'sourceR' };
    let sp = S.split(card,
      p('הדיודה מחוברת למעגל, ולכן המתח והזרם שלה חייבים להיות גם על <span class="c-char">האופיין</span> וגם על <span class="c-line">קו העבודה</span>. יש רק נקודה אחת כזאת: <span class="c-q">נקודת העבודה ' + T('Q') + '</span>.') +
      ul([
        '<strong>בשרטוט:</strong> מציירים את האופיין ואת קו העבודה על אותו גרף, וקוראים את המתח ואת הזרם של נקודת המפגש.',
        '<strong>בחישוב:</strong> בנקודת המפגש הזרם של קו העבודה שווה לזרם של האופיין. משווים בין שני הביטויים, ופותרים.'
      ]) +
      p('קו העבודה <span class="c-line">האדום</span> זהה בשלושת המודלים, כי הוא תלוי רק במקור ובנגד. רק האופיין משתנה.'));
    sp.text.appendChild(mk('p', 'lrn-do', 'בחרו מודל. שימו לב שהקו האדום לא זז - רק האופיין, ואיתו הנקודה הירוקה.'));
    const segQ = segmented(E.MODEL_KEYS.map(function (k) {
      return { key: k, html: '<span class="lrn-mnum lrn-m-' + k + '">' + E.MODELS[k].num + '</span> ' + E.MODELS[k].shortHe };
    }), st.model, function (k) { st.model = k; updQ(); });
    sp.text.appendChild(segQ);
    const qText = mk('div', '');
    sp.text.appendChild(qText);
    const cvQ = S.canvas(sp.side, 290, 250, function (c) {
      const s = E.solveSeries(Object.assign({}, base, models5[st.model]));
      vdraw(c, 'drawIVGraph', {
        vMax_V: 1.7, iMax_mA: 34, chars: [{ cfg: models5[st.model] }], lines: [{ E_V: base.E_V, R_ohm: base.R_ohm }],
        points: [{ V_V: s.Q.V_V, I_mA: s.Q.I_mA, kind: 'Q', label: 'Q (' + E.fmtV(s.Q.V_V) + ', ' + E.fmtI(s.Q.I_mA) + ')', project: true }]
      }, { xLabel: 'VD [V]', yLabel: 'ID [mA]' });
    });
    function updQ() {
      const m = models5[st.model];
      const s = E.solveSeries(Object.assign({}, base, m));
      let html;
      if (st.model === 'ideal') {
        html = p('<strong>מודל 1:</strong> האופיין הוא ציר הזרם, ולכן נקודת המפגש היא <span class="c-wire">הנקודה ' + T('A') + ' עצמה</span>.') + fbox(['VD = 0', 'ID = E / R = ' + E.fmtI(s.ID_mA)]);
      } else if (st.model === 'source') {
        html = p('<strong>מודל 2:</strong> האופיין הוא קו אנכי במתח הדיודה. מציבים את המתח הזה במשוואת קו העבודה, ומקבלים את הזרם.') +
          fbox(['ID = (E - VD) / R', '= (' + E.cV(base.E_V) + ' - ' + E.cV(m.VD_V) + ') / ' + E.cR(base.R_ohm), '= ' + E.fmtI(s.ID_mA)]);
      } else {
        html = p('<strong>מודל 3:</strong> האופיין משופע. משווים בין שני הקווים, ומקבלים בדיוק את הנוסחה של המודל.') +
          fbox(['(E - VD) / R = (VD - VD0) / rd', 'ID = (E - VD0) / (R + rd)', '= ' + E.fmtI(s.ID_mA) + ' ,  VD = ' + E.fmtV(s.VD_V)]);
      }
      qText.innerHTML = html;
      S.redraw(cvQ);
    }
    updQ();

    // ---- worked: the operating point from the characteristic ----
    const P1 = { V: 0.6, I: 0 }, P2 = { V: 0.8, I: 20 };
    const dm = E.deriveModelFromPoints(P1.V, P1.I, P2.V, P2.I);
    const fm = E.modelFromTwoPoints(P1.V, P1.I, P2.V, P2.I);
    const cfgW = { model: 'sourceR', VD0_V: fm.VD0_V, rd_ohm: fm.rd_ohm };
    const dl = E.deriveLoadLine(base.E_V, base.R_ohm);
    const ds = E.deriveSeries(Object.assign({}, base, cfgW));
    const sW = E.solveSeries(Object.assign({}, base, cfgW));
    const llW = E.loadLine(base.E_V, base.R_ohm);
    const nA = dm[0].lines.length + dm[1].lines.length;
    const nB = nA + dl[0].lines.length + dl[1].lines.length;
    dm[0].titleHe = 'סעיף א\' - המודל מתוך האופיין: ' + dm[0].titleHe;
    dl[0].titleHe = 'סעיף ב\' - שתי הנקודות של הקו: ' + dl[0].titleHe;
    ds[0].titleHe = 'סעיף ד\' - בדיקה בחישוב';
    ds[ds.length - 1].noteHe = 'הקריאה מהגרף והחישוב נותנים אותה נקודה. בבחינה מספיקה דרך אחת, אבל השנייה היא בדיקה מהירה.';
    workedBlock(S, 'נקודת העבודה מהאופיין', [{
      key: 'w',
      introHtml: p('באיור מעגל טורי ולצידו האופיין של הדיודה. א. מצאו מהאופיין את מתח הסף ואת ההתנגדות הדינמית. ב. מצאו את שתי הנקודות של קו העבודה. ג. שרטטו את קו העבודה על האופיין וקראו את נקודת העבודה. ד. בדקו את הקריאה בחישוב.'),
      givenPairs: [['E', E.fmtV(base.E_V)], ['R', E.fmtR(base.R_ohm)]],
      blocks: dm.concat(dl).concat(ds),
      afterHtml: note('סעיף ג\': מחברים את ' + LI(llW.A.I_mA) + ' שעל ציר הזרם עם ' + LV(llW.B.V_V) + ' שעל ציר המתח. הקו האדום חותך את האופיין בנקודת העבודה ' + L('Q = (' + E.fmtV(sW.Q.V_V) + ' , ' + E.fmtI(sW.Q.I_mA) + ')') + '.'),
      fig: {
        h: 290, hm: 250, caption: 'האיור מתעדכן עם כל שורה שנחשפת',
        draw: function (c, shown, total) {
          const spec = {
            vMax_V: 1.7, iMax_mA: 34, chars: [{ cfg: cfgW }], lines: [], points: [
              { V_V: P1.V, I_mA: P1.I, kind: 'dot' }, { V_V: P2.V, I_mA: P2.I, kind: 'dot', label: '(' + E.fmtV(P2.V) + ', ' + E.fmtI(P2.I) + ')' }
            ]
          };
          if (shown >= 3 && shown < nA) spec.slope = { V1_V: P1.V, I1_mA: P1.I, V2_V: P2.V, I2_mA: P2.I, label: 'rd = ' + E.fmtR(fm.rd_ohm) };
          if (shown >= nA) spec.threshold = { V_V: fm.VD0_V, label: 'VD0' };
          if (shown >= nA + 3) spec.points.push({ V_V: 0, I_mA: llW.A.I_mA, kind: 'A', label: 'A' });
          if (shown >= nB) {
            spec.points.push({ V_V: llW.B.V_V, I_mA: 0, kind: 'B', label: 'B' });
            spec.lines.push({ E_V: base.E_V, R_ohm: base.R_ohm });
            spec.points.push({ V_V: sW.Q.V_V, I_mA: sW.Q.I_mA, kind: 'Q', label: 'Q', project: true });
          }
          vdraw(c, 'drawIVGraph', spec, { xLabel: 'VD [V]', yLabel: 'ID [mA]' });
        }
      }
    }]);

    // ---- try: move the line (exercises 13 and 14) ----
    card = S.block('try', 'מזיזים את הקו: מה קורה לנקודת העבודה?');
    const exps = {
      base: { E_V: 1.5, R_ohm: 50 },
      e13: { E_V: 3, R_ohm: 50 },
      e14: { E_V: 1.5, R_ohm: 100 }
    };
    const mv = { k: 'e13' };
    sp = S.split(card, p('בדוגמה המקור היה ' + LV(1.5) + ' והנגד ' + LR(50) + '. הקו המקווקו ונקודת העבודה שלו נשארים על הגרף להשוואה.') +
      '<p class="lrn-do">בחרו ניסוי: מכפילים את המקור, או מכפילים את הנגד. האם הזרם גדל או קטן פי שניים בדיוק?</p>');
    sp.text.appendChild(segmented([
      { key: 'e13', html: 'מכפילים את המקור: ' + L(E.fmtV(exps.e13.E_V)) },
      { key: 'e14', html: 'מכפילים את הנגד: ' + L(E.fmtR(exps.e14.R_ohm)) }
    ], mv.k, function (k) { mv.k = k; updMv(); }));
    const mvOut = mk('div', '');
    sp.text.appendChild(mvOut);
    const cvMv = S.canvas(sp.side, 290, 250, function (c) {
      const a = E.solveSeries(Object.assign({}, exps.base, D5)), b = E.solveSeries(Object.assign({}, exps[mv.k], D5));
      vdraw(c, 'drawIVGraph', {
        vMax_V: 3.2, iMax_mA: 64, chars: [{ cfg: D5 }],
        lines: [{ E_V: exps.base.E_V, R_ohm: exps.base.R_ohm, dash: [6, 5], label: 'לפני' }, { E_V: exps[mv.k].E_V, R_ohm: exps[mv.k].R_ohm, label: 'אחרי' }],
        points: [{ V_V: a.Q.V_V, I_mA: a.Q.I_mA, kind: 'Q', label: 'Q1', project: true }, { V_V: b.Q.V_V, I_mA: b.Q.I_mA, kind: 'Q', label: 'Q2', project: true }]
      }, { xLabel: 'VD [V]', yLabel: 'ID [mA]' });
    });
    function updMv() {
      const a = E.solveSeries(Object.assign({}, exps.base, D5)), b = E.solveSeries(Object.assign({}, exps[mv.k], D5));
      const ratio = b.ID_mA / a.ID_mA;
      const la = E.loadLine(exps.base.E_V, exps.base.R_ohm), lb = E.loadLine(exps[mv.k].E_V, exps[mv.k].R_ohm);
      const rows = [['', 'לפני', 'אחרי'],
        ['הנקודה ' + T('A'), { f: E.fmtI(la.A.I_mA) }, { f: E.fmtI(lb.A.I_mA) }],
        ['הנקודה ' + T('B'), { f: E.fmtV(la.B.V_V) }, { f: E.fmtV(lb.B.V_V) }],
        ['הזרם ' + T('ID'), { f: E.fmtI(a.ID_mA) }, { f: E.fmtI(b.ID_mA) }],
        ['המתח ' + T('VD'), { f: E.fmtV(a.VD_V) }, { f: E.fmtV(b.VD_V) }]];
      const msg = mv.k === 'e13'
        ? 'המקור הוכפל, והזרם גדל פי ' + L(E.fmtNum(ratio, 2)) + ' - <strong>יותר מפי שניים</strong>: מתח הסף נשאר ' + LV(D5.VD0_V) + ', ולכן המתח שנשאר לנגד גדל ביותר מפי שניים. הקו זז במקביל, ונקודת העבודה עולה לאורך האופיין.'
        : 'הנגד הוכפל: הנקודה ' + T('A') + ' ירדה, והנקודה ' + T('B') + ' נשארה. הזרם קטן פי ' + L(E.fmtNum(1 / ratio, 2)) + ' - <strong>כמעט פי שניים</strong>. נקודת העבודה יורדת לאורך האופיין.';
      mvOut.innerHTML = table(rows, { rowHead: true, cls: 'lrn-cmp' }) + '<div class="lrn-status is-on">' + msg + '</div>';
      S.redraw(cvMv);
    }
    updMv();
    const lr = mk('div', 'lrn-controls');
    lr.appendChild(labButton('נסו עוד ערכים במעבדה', function () { return { mode: 'series', model: 'sourceR', cfg: Object.assign({}, exps[mv.k], D5) }; }));
    sp.text.appendChild(lr);

    // ---- from the diode to the transistor ----
    card = S.block('table', 'מהדיודה אל הטרנזיסטור');
    card.appendChild(mk('div', 'lrn-text',
      p('<strong>למה לומדים את זה עכשיו?</strong> אותו שרטוט בדיוק חוזר בשאלת הטרנזיסטור בבגרות: שם מבקשים לשרטט קו עבודה, לסמן עליו את נקודת העבודה, ולפעמים למצוא ממנו את מתח הספק ואת הנגד. רק השמות מתחלפים.') +
      table(C.TRANSISTOR_BRIDGE.map(function (r, i) {
        return i === 0 ? r : [r[0], { f: r[1] }, { f: r[2] }];
      }), { rowHead: true, cls: 'lrn-bridge' })));

    // ---- check ----
    const q11 = E.solveSeries({ E_V: 2, R_ohm: 60, model: 'sourceR', VD0_V: 0.6, rd_ohm: 10 });
    const q14 = E.solveSeries(Object.assign({}, exps.e14, D5));
    const q13a = E.solveSeries(Object.assign({}, exps.base, D5)), q13b = E.solveSeries(Object.assign({}, exps.e13, D5));
    checkBlock(S, [
      {
        type: 'mc', promptHtml: 'הדיודה אידיאלית (מודל 1). איפה נמצאת נקודת העבודה?',
        options: [
          { html: 'בנקודה ' + T('B') + ', על ציר המתח', ok: false, whyHe: 'בנקודה ' + T('B') + ' הזרם אפס - זה מצב של דיודה שאינה מוליכה.' },
          { html: 'בנקודה ' + T('A') + ', על ציר הזרם', ok: true, whyHe: 'האופיין של דיודה אידיאלית הוא ציר הזרם, וקו העבודה פוגש אותו בדיוק ב-' + T('A') + '.' },
          { html: 'באמצע קו העבודה', ok: false, whyHe: 'נקודת העבודה היא המפגש עם האופיין, לא אמצע הקו.' }
        ]
      },
      numQ('דיודה עם ' + L('VD0 = ' + E.fmtV(0.6)) + ' ו-' + L('rd = ' + E.fmtR(10)) + ', מקור של ' + LV(2) + ' ונגד של ' + LR(60) + '. מה הזרם בנקודת העבודה?', q11.ID_mA, 'mA', 'ID = ' + E.fmtI(q11.ID_mA),
        'שני הנגדים בטור: ' + L('ID = (E - VD0) / (R + rd)') + '. ואז ' + L('VD = ' + E.fmtV(q11.VD_V)) + '.',
        [{ value: (2 - 0.6) / 60 * 1000, msgHe: 'שכחתם את ' + T('rd') + ': במודל 3 הנגד הפנימי מצטרף בטור לנגד של המעגל.' },
          { value: 2 / 60 * 1000, msgHe: 'זו הנקודה ' + T('A') + ' של קו העבודה, לא נקודת העבודה. צריך להחסיר את מתח הסף ולהוסיף את ' + T('rd') + '.' }]),
      {
        type: 'mc', promptHtml: 'מכפילים את המקור מ-' + LV(1.5) + ' ל-' + LV(3) + ' (הנגד ' + LR(50) + ', אותה דיודה). מה קורה לזרם?',
        options: [
          { html: 'גדל בדיוק פי שניים', ok: false, whyHe: 'זה היה נכון בלי מתח סף. כאן ' + LV(D5.VD0_V) + ' נשארים על הדיודה, ולכן המתח שנשאר לנגד גדל ביותר מפי שניים.' },
          { html: 'גדל ביותר מפי שניים: מ-' + LI(q13a.ID_mA) + ' ל-' + LI(q13b.ID_mA), ok: true, whyHe: 'מתח הסף לא גדל עם המקור, ולכן החלק שנשאר לנגד גדל ביותר מפי שניים.' },
          { html: 'לא משתנה, כי הדיודה קובעת את הזרם', ok: false, whyHe: 'הזרם נקבע בנקודת המפגש, וקו העבודה זז כשהמקור משתנה.' }
        ]
      },
      numQ('חוזרים למקור של ' + LV(1.5) + ' ומחליפים את הנגד בנגד של ' + LR(100) + '. מה הזרם בנקודת העבודה החדשה?', q14.ID_mA, 'mA', 'ID = ' + E.fmtI(q14.ID_mA),
        L('ID = (E - VD0) / (R + rd)') + ' עם הנגד החדש.',
        [{ value: 15, msgHe: 'זה הזרם של הנקודה ' + T('A') + ' החדשה, ' + L('E / R') + '. נקודת העבודה נמצאת על האופיין, נמוך יותר.' },
          { value: (1.5 - 0.6) / 100 * 1000, msgHe: 'שכחתם את ' + T('rd') + ' במכנה.' }])
    ]);

    S.lab = function () { return { mode: 'series', model: 'sourceR', cfg: Object.assign({}, exps[mv.k], D5) }; };
  };

  // =============================================================================================
  // Station 6 - the LED and its limiting resistor
  // =============================================================================================
  builders.s6 = function (S) {
    const IMAX = 20;
    let card = S.block('explain', 'נורית LED: דיודה שפולטת אור');
    let sp = S.split(card,
      p('נורית ' + T('LED') + ' היא דיודה שפולטת אור כשהיא מוליכה. היא מתנהגת כמו דיודה ב<span class="c-src">מודל מקור המתח</span>, רק שמתח ההולכה שלה גבוה יותר: בערך בין ' + LV(1.5) + ' ל-' + LV(3.5) + ', לפי צבע הנורית. בבגרות המתח הזה תמיד נתון, ומסומן ' + T('VLED') + '.') +
      ul([
        'הנורית דולקת רק בממתח קדמי, ורק כשהמתח שמגיע אליה גדול ממתח ההולכה שלה.',
        'נורית בלי נגד בטור נשרפת: מעל מתח ההולכה הזרם עולה בתלילות. <strong>הנגד הוא שקובע את הזרם</strong> - לכן קוראים לו נגד הגבלה.',
        'זרם עבודה אופייני של נורית הוא בין מיליאמפרים בודדים לכ-' + LI(IMAX) + '.'
      ]));
    const vModel = { inside: true };
    const exL = { V_V: 6, VLED_V: 1.8, R_ohm: 420 };      // not the worked example's own circuit (4 V, 1.2 V, 280 Ω)
    const cvIn = S.canvas(sp.side, 220, 200, function (c) {
      vdraw(c, 'drawLedBranch', Object.assign({ kind: 'loop', nLeds: 1 }, exL), { showValues: true, view: vModel.inside ? 'model' : 'symbol', ledColor: C.LED_COLOURS[0].css });
    }, { caption: 'מבט פנימה: במקום הנורית <span class="c-src">מקור מתח פנימי</span>, כמו במודל 2 של הדיודה. הורידו את הסימון כדי לראות את הסמל.' });
    sp.side.appendChild(checkbox('הראו מה יש בתוך הנורית', true, function (v) { vModel.inside = v; S.redraw(cvIn); }));

    card = S.block('table', 'שלוש הנוסחאות של הנורית');
    card.appendChild(mk('div', '', table([['הנוסחה', 'מה היא אומרת', 'מתי משתמשים בה'],
      [{ f: 'I = (V - VLED) / R' }, 'הזרם בנורית: המתח שנשאר על הנגד חלקי הנגד', 'כשהמתח ' + T('V') + ' גדול מ-' + T('VLED') + ' והנורית בכיוון ההולכה'],
      [{ f: 'R = (V - VLED) / I' }, 'נגד ההגבלה לזרם רצוי', 'כשבוחרים נגד לנורית'],
      [{ f: 'V > VLED' }, 'התנאי שהנורית דולקת, כשהיא בכיוון ההולכה', 'כשמבקשים תחום מתחים שבו הנורית דולקת']], { cls: 'lrn-ftable' })));

    // ---- try ----
    card = S.block('try', 'מדליקים נורית');
    const st = { col: 'red', V: 5, R: 330 };
    const colour = function () { return C.LED_COLOURS.filter(function (c) { return c.key === st.col; })[0]; };
    sp = S.split(card, '<p class="lrn-do">בחרו צבע, וגררו את המקור מ-' + LV(0) + ' למעלה: באיזה מתח הנורית נדלקת? אחר כך הקטינו את הנגד - מה קורה לזרם, ומתי מופיעה אזהרה?</p>');
    sp.text.appendChild(segmented(C.LED_COLOURS.map(function (c) {
      return { key: c.key, html: '<i class="lrn-led-dot" style="background:' + c.css + '"></i>' + c.nameHe + ' ' + L(E.fmtV(c.VLED_V)) };
    }), st.col, function (k) { st.col = k; upd6(); }));
    const slV = slider('מתח המקור ' + T('V'), { min: 0, max: 12, step: 0.1, value: st.V, fmt: function (v) { return 'V = ' + E.fmtV(v); }, onInput: function (v) { st.V = v; upd6(); } });
    const slR = slider('נגד ההגבלה ' + T('R'), { min: 50, max: 1000, step: 10, value: st.R, fmt: function (v) { return 'R = ' + E.fmtR(v); }, onInput: function (v) { st.R = v; upd6(); } });
    sp.text.appendChild(slV);
    sp.text.appendChild(slR);
    const out6 = mk('div', '');
    sp.text.appendChild(out6);
    const cfg6 = function () {
      // a free playground: the student's own slider values are shown as they are
      return { V_V: st.V, VLED_V: colour().VLED_V, R_ohm: st.R, Imax_mA: IMAX };
    };
    const cv6 = S.canvas(sp.side, 250, 230, function (c, ph) {
      const cf = cfg6(), s = E.solveLedBranch(cf);
      vdraw(c, 'drawLedBranch', Object.assign({ kind: 'loop', nLeds: 1 }, cf), { showValues: true, ledColor: colour().css, flowPhase: s.on ? ph : undefined });
    }, { animated: true, speed: function () { return flowSpeed(E.solveLedBranch(cfg6()).I_mA, 15); } });
    function upd6() {
      const cf = cfg6(), s = E.solveLedBranch(cf);
      let msg, cls;
      if (!s.on) { cls = 'is-off'; msg = '<strong>כבויה.</strong> ' + L(E.fmtV(cf.V_V) + ' ≤ ' + E.fmtV(cf.VLED_V)) + ': המתח לא מגיע למתח ההולכה של הנורית ה' + colour().nameHe + '. הזרם אפס.'; }
      else if (s.over) { cls = 'is-bad'; msg = '<strong>זהירות: ' + LI(s.I_mA) + ' - מעל ' + LI(IMAX) + '.</strong> הנורית תישרף. הגדילו את הנגד, או הקטינו את המקור.'; }
      else { cls = 'is-on'; msg = '<strong>דולקת.</strong> על הנורית ' + LV(cf.VLED_V) + ', ועל הנגד נשאר ' + LV(s.VR_V) + '. הזרם בתחום הבטוח.'; }
      out6.innerHTML = chips([
        { lbl: 'הזרם', val: 'I = ' + E.fmtI(s.I_mA), color: s.over ? '--bad' : '--c-line' },
        { lbl: 'המתח על הנגד', val: 'VR = ' + E.fmtV(s.VR_V) },
        { lbl: 'המתח על הנורית', val: 'VLED = ' + E.fmtV(s.on ? cf.VLED_V : cf.V_V), color: '--c-src' }
      ]) + fbox(s.on ? ['I = (V - VLED) / R', '= (' + E.cV(cf.V_V) + ' - ' + E.cV(cf.VLED_V) + ') / ' + E.cR(cf.R_ohm), '= ' + E.fmtI(s.I_mA)] : ['V ≤ VLED  →  I = 0']) +
        '<div class="lrn-status ' + cls + '">' + msg + '</div>';
      S.redraw(cv6);
    }
    upd6();
    const lr = mk('div', 'lrn-controls');
    lr.appendChild(labButton('פתחו את הנורית במעבדה', function () { return { mode: 'led', cfg: cfg6() }; }));
    sp.text.appendChild(lr);

    // ---- worked ----
    const w1 = { V_V: 4, VLED_V: 1.2, I_mA: 10 };
    const w2 = { V_V: 9, VLED_V: 2, I_mA: 10, nLeds: 2 };
    const w3r = { V_V: 5, VLED_V: 1.8, R_ohm: 160 }, w3b = { V_V: 5, VLED_V: 3, R_ohm: 160 };
    const R1 = E.ledResistor(w1), R2 = E.ledResistor(w2);
    const s3r = E.solveLedBranch(w3r), s3b = E.solveLedBranch(w3b);
    const ren = function (blocks, from, to) { return blocks.map(function (b) { return Object.assign({}, b, { lines: b.lines.map(function (l) { return l.split(from).join(to); }) }); }); };
    workedBlock(S, 'נגד הגבלה וזרם בנורית', [
      {
        key: 'r1', tabHtml: 'נגד הגבלה',
        introHtml: p('רוצים שבנורית יזרום זרם של ' + LI(w1.I_mA) + '. חשבו את התנגדות הנגד.'),
        givenPairs: [['E', E.fmtV(w1.V_V)], ['VLED', E.fmtV(w1.VLED_V)], ['I', E.fmtI(w1.I_mA)]],
        blocks: ren(E.deriveLedResistor(w1), '(V -', '(E -'),
        fig: { h: 220, hm: 200, draw: function (c, shown, total) { const done = shown >= total;
            vdraw(c, 'drawLedBranch', { kind: 'loop', V_V: w1.V_V, VLED_V: w1.VLED_V, R_ohm: R1, nLeds: 1 }, { showValues: true, view: 'model', ledColor: C.LED_COLOURS[0].css, hide: done ? {} : { VR: true }, labels: done ? {} : { R: 'R = ?' } }); } }
      },
      {
        key: 'r2', tabHtml: 'שתי נוריות בטור',
        introHtml: p('שתי נוריות זהות בטור. מתח ההולכה של כל נורית ' + LV(w2.VLED_V) + ', ורוצים זרם של ' + LI(w2.I_mA) + '. חשבו את התנגדות הנגד.'),
        givenPairs: [['E', E.fmtV(w2.V_V)], ['VLED', E.fmtV(w2.VLED_V)], ['I', E.fmtI(w2.I_mA)]],
        blocks: ren(E.deriveLedResistor(w2), '(V -', '(E -'),
        afterHtml: note('שני מפלי המתח מתחברים: כל מפל מתח קבוע בענף יורד מהמתח שמגיע אליו, ומה שנשאר נופל על הנגד.'),
        fig: { h: 220, hm: 200, draw: function (c, shown, total) { const done = shown >= total; vdraw(c, 'drawLedBranch', { kind: 'loop', V_V: w2.V_V, VLED_V: w2.VLED_V, R_ohm: R2, nLeds: 2 }, { showValues: true, ledColor: C.LED_COLOURS[2].css, hide: done ? {} : { VR: true }, labels: done ? {} : { R: 'R = ?' } }); } }
      },
      {
        key: 'r3', tabHtml: 'מחליפים נורית',
        introHtml: p('במעגל נורית אדומה, שמתח ההולכה שלה ' + LV(w3r.VLED_V) + '. מחליפים אותה בנורית כחולה, שמתח ההולכה שלה ' + LV(w3b.VLED_V) + ', בלי להחליף את הנגד. חשבו את הזרם לפני ההחלפה ואחריה. האם הנורית הכחולה תאיר חזק יותר או חלש יותר?'),
        givenPairs: [['E', E.fmtV(w3r.V_V)], ['R', E.fmtR(w3r.R_ohm)]],
        blocks: [
          { titleHe: 'הנורית האדומה', lines: ['I1 = (E - VLED) / R', '= (' + E.cV(w3r.V_V) + ' - ' + E.cV(w3r.VLED_V) + ') / ' + E.cR(w3r.R_ohm), '= ' + E.fmtI(s3r.I_mA)] },
          { titleHe: 'הנורית הכחולה', lines: ['I2 = (E - VLED) / R', '= (' + E.cV(w3b.V_V) + ' - ' + E.cV(w3b.VLED_V) + ') / ' + E.cR(w3b.R_ohm), '= ' + E.fmtI(s3b.I_mA)] }
        ],
        afterHtml: note('הזרם קטן, ולכן בקירוב הנורית הכחולה תאיר חלש יותר: מתח ההולכה שלה גבוה יותר, ונשאר פחות מתח לנגד.'),
        fig: {
          h: 220, hm: 200, draw: function (c, shown) {
            const blue = shown > 3;
            const known = blue ? shown >= 6 : shown >= 3;
            vdraw(c, 'drawLedBranch', { kind: 'loop', V_V: 5, VLED_V: blue ? w3b.VLED_V : w3r.VLED_V, R_ohm: 160, nLeds: 1 }, { showValues: true, ledColor: blue ? C.LED_COLOURS[3].css : C.LED_COLOURS[0].css, hide: known ? {} : { I: true, VR: true } });
          }
        }
      }
    ]);

    // ---- check ----
    const qa = { V_V: 12, VLED_V: 2, I_mA: 20 };
    const qb = E.solveLedBranch({ V_V: 5, VLED_V: 2, R_ohm: 150 });
    const green = C.LED_COLOURS.filter(function (c) { return c.key === 'green'; })[0];
    const qc = { V_V: 5, VLED_V: green.VLED_V, I_mA: 10 };
    checkBlock(S, [
      numQ('רוצים שבנורית יזרום זרם של ' + LI(qa.I_mA) + '. המקור ' + LV(qa.V_V) + ' ומתח ההולכה של הנורית ' + LV(qa.VLED_V) + '. מה נגד ההגבלה, באוהם?', E.ledResistor(qa), 'Ω', 'R = ' + E.fmtR(E.ledResistor(qa)),
        L('R = (E - VLED) / I') + ': על הנגד נשאר ' + LV(qa.V_V - qa.VLED_V) + '.',
        [{ value: qa.V_V / qa.I_mA * 1000, msgHe: 'שכחתם להחסיר את ' + T('VLED') + ': על הנגד נשאר רק מה שהנורית לא לקחה.' }]),
      numQ('מקור של ' + LV(5) + ', נורית עם ' + L('VLED = ' + E.fmtV(2)) + ' ונגד של ' + LR(150) + '. מה הזרם בנורית?', qb.I_mA, 'mA', 'I = ' + E.fmtI(qb.I_mA),
        L('I = (E - VLED) / R') + '. על הנגד ' + LV(qb.VR_V) + '.',
        [{ value: 5 / 150 * 1000, msgHe: 'שכחתם להחסיר את מתח ההולכה של הנורית.' }]),
      numQ('מקור של ' + LV(5) + ' מזין נורית ירוקה (' + L('VLED = ' + E.fmtV(green.VLED_V)) + ') ורוצים ' + LI(qc.I_mA) + '. מה הנגד הדרוש, באוהם?', E.ledResistor(qc), 'Ω', 'R = ' + E.fmtR(E.ledResistor(qc)),
        'המתח על הנגד ' + LV(qc.V_V - qc.VLED_V) + ', חלקי הזרם.',
        [{ value: qc.V_V / qc.I_mA * 1000, msgHe: 'שכחתם להחסיר את ' + T('VLED') + '.' }]),
      {
        type: 'mc', promptHtml: 'מחליפים נורית אדומה בנורית כחולה, עם אותו מקור ואותו נגד. מה קורה לזרם?',
        options: [
          { html: 'גדל, כי לנורית הכחולה מתח הולכה גבוה יותר', ok: false, whyHe: 'מתח הולכה גבוה יותר לוקח יותר מהמקור - ונשאר פחות לנגד.' },
          { html: 'קטן, ולכן הנורית הכחולה תאיר חלש יותר', ok: true, whyHe: 'נשאר פחות מתח לנגד, ולכן הזרם קטן: ' + L(E.fmtI(s3r.I_mA) + ' → ' + E.fmtI(s3b.I_mA)) + ' בדוגמה.' },
          { html: 'לא משתנה, כי הנגד לא השתנה', ok: false, whyHe: 'הזרם תלוי במה שנשאר לנגד, ' + L('V - VLED') + ', וזה כן השתנה.' }
        ]
      }
    ]);

    S.lab = function () { return { mode: 'led', cfg: cfg6() }; };
  };

  // =============================================================================================
  // Station 7 - the LED inside an exam question
  // =============================================================================================
  builders.s7 = function (S) {
    let card = S.block('explain', 'אין שאלה שכולה דיודות');
    card.appendChild(mk('div', 'lrn-text',
      p('בשאלון אין שאלה שכולה דיודות. הנורית מופיעה כ<strong>סעיף בתוך שאלות אחרות</strong>: במוצא של משווה או של מגבר שרת, ובענף של מתג טרנזיסטורי. בכל המקרים החישוב זהה: מוצאים איזה מתח מגיע לענף של הנורית, מחסירים את מתח ההולכה, ומחלקים בנגד.') +
      '<div class="lrn-callout">את מגבר השרת ואת הטרנזיסטור נלמד בהמשך השנה. לכן כאן <strong>מתח המוצא או מצב המתג נתונים</strong>, ופותרים רק את הענף של הנורית. השאלות המלאות יחזרו ביחידות האלה.</div>' +
      table([['שאלון', 'איפה הנורית', 'מה שואלים']].concat(C.EXAM_MAP.map(function (r) {
        return [T(String(r.year)) + ' שאלה ' + r.q, r.whereHe, r.askedHe];
      })), { cls: 'lrn-exam' })));

    card = S.block('explain', 'סדר הפתרון של סעיף עם נורית');
    card.appendChild(mk('div', 'lrn-text',
      ol([
        'מוצאים את המתח בשני הקצוות של הענף שבו הנורית.',
        'בודקים שהנורית בכיוון ההולכה, ושהמתח על הענף גדול ממתח ההולכה שלה. אם לא - היא כבויה והזרם אפס.',
        'אם היא דולקת: מחסירים ממתח הענף את מתח ההולכה ואת כל מפל מתח קבוע אחר שבענף, ומחלקים בנגד.'
      ]) +
      '<div class="lrn-callout">' + C.FORMULA_SHEET[2].noteHe + '</div>' +
      fbox(['I = (V - VLED - VS) / R'])));

    // ---- worked: the exam sections, as on the board ----
    const e243 = { V_V: 5, VLED_V: 1.5, R_ohm: 200, extraDrop_V: 0.2 };
    const s243 = E.solveLedBranch(e243);
    const pB = E.solveLedPair({ Vo_V: 5, VLED_V: 2, R5_ohm: 200, R6_ohm: 100 });
    const pC = E.solveLedPair({ Vo_V: -4, VLED_V: 2, R5_ohm: 200, R6_ohm: 100 });
    const e234 = { V_V: 6, VLED_V: 1.5, R_ohm: 500 };
    const s234 = E.solveLedBranch(e234);
    const nd = { VCC_V: 10, VD_V: 0.7, RC_ohm: 1000, I_mA: 5 };
    const VY = E.nodeBelowDiode(nd);
    const rg = { VLED_V: 1.5, Imax_mA: 20, R_ohm: 500 };
    const vmax = E.ledVmax(rg);
    workedBlock(S, 'סעיפי בגרות, כמו על הלוח בכיתה', [
      {
        key: 'x243', tabHtml: T('2024') + ' שאלה 3',
        introHtml: p('<strong>בגרות 2024, שאלה 3, סעיף א\'.</strong> מעגל של מתג טרנזיסטורי. את הטרנזיסטור נלמד ביחידה הבאה; כאן מספיק לדעת שבמצב רוויה הוא מתנהג כמו מתג סגור, שנשאר עליו מתח קטן של ' + LV(e243.extraDrop_V) + '. חשבו את הזרם העובר בנורית.'),
        givenPairs: [['VCC', E.fmtV(e243.V_V)], ['VLED', E.fmtV(e243.VLED_V)], ['R', E.fmtR(e243.R_ohm)], ['VCE(sat)', E.fmtV(e243.extraDrop_V)]],
        blocks: [{ titleHe: 'הזרם בנורית', lines: ['ILED = (VCC - VLED - VCE(sat)) / R', '= (' + E.cV(e243.V_V) + ' - ' + E.cV(e243.VLED_V) + ' - ' + E.cV(e243.extraDrop_V) + ') / ' + E.cR(e243.R_ohm), '= ' + E.fmtI(s243.I_mA)] }],
        afterHtml: note('בענף שלושה רכיבים בטור: הנורית, הנגד והמתג הסגור. שני מפלי המתח הקבועים יורדים ממתח הספק, ומה שנשאר נופל על הנגד.'),
        fig: { h: 250, hm: 230, draw: function (c, shown, total) { vdraw(c, 'drawLedBranch', { kind: 'switch', V_V: e243.V_V, VLED_V: e243.VLED_V, R_ohm: e243.R_ohm, extraDrop_V: e243.extraDrop_V, switchOpen: false }, { showValues: true, ledColor: C.LED_COLOURS[0].css, hide: shown >= total ? {} : { I: true } }); } }
      },
      {
        key: 'x244', tabHtml: T('2024') + ' שאלה 4',
        introHtml: p('<strong>בגרות 2024, שאלה 4, סעיפים ב\' ו-ג\'.</strong> מגבר שרת, ובמוצא שלו שתי נוריות. את מגבר השרת נלמד בסוף השנה; מהחישוב שלו מתקבל שמתח המוצא הוא ' + LV(pB.Vo_V) + '. קבעו איזו משתי הנוריות דולקת, וחשבו את הזרם שזורם דרכה.'),
        givenPairs: [['Vo', E.fmtV(pB.Vo_V)], ['VLED1 = VLED2', E.fmtV(2)], ['R5', E.fmtR(200)], ['R6', E.fmtR(100)]],
        blocks: [
          { titleHe: 'סעיף ב\' - מוצא חיובי: הזרם בנורית שדולקת', lines: ['ILED2 = (Vo - VLED) / R6', '= (' + E.cV(pB.Vo_V) + ' - ' + E.cV(2) + ') / ' + E.cR(100), '= ' + E.fmtI(pB.LED2.I_mA)],
            noteHe: 'מתח המוצא חיובי, ולכן הזרם יכול לזרום רק מהמוצא אל האדמה. הנורית LED2 פונה בכיוון הזה: היא בממתח קדמי ודולקת. LED1 בממתח אחורי וכבויה.' },
          { titleHe: 'סעיף ג\' - מקצרים נגד, ומתח המוצא הופך ל-' + LV(pC.Vo_V), lines: ['ILED1 = (|Vo| - VLED) / R5', '= (' + E.cV(Math.abs(pC.Vo_V)) + ' - ' + E.cV(2) + ') / ' + E.cR(200), '= ' + E.fmtI(pC.LED1.I_mA)],
            noteHe: 'התמונה מתהפכת: הנורית LED1 דולקת, והנורית LED2 כבויה.' }
        ],
        fig: { h: 250, hm: 230, draw: function (c, shown) {
          // before the first line nothing is decided: the output is drawn without a value and both LEDs dark
          if (shown === 0) { vdraw(c, 'drawLedBranch', { kind: 'pair', Vo_V: 0, VLED_V: 2, R5_ohm: 200, R6_ohm: 100 }, { showValues: true, hide: { Vo: true, I: true, state: true }, ledColor: C.LED_COLOURS[2].css }); return; }
          const neg = shown > 3, known = neg ? shown >= 6 : shown >= 3;
          vdraw(c, 'drawLedBranch', { kind: 'pair', Vo_V: neg ? pC.Vo_V : pB.Vo_V, VLED_V: 2, R5_ohm: 200, R6_ohm: 100 }, { showValues: true, ledColor: C.LED_COLOURS[2].css, hide: known ? {} : { I: true } });
        } }
      },
      {
        key: 'x234', tabHtml: T('2023') + ' שאלה 4',
        introHtml: p('<strong>בגרות 2023, שאלה 4, סעיף ג\'.</strong> במוצא של מגבר השרת מחוברים נורית ונגד בטור. כשהנורית דולקת, מתח המוצא של מגבר השרת שווה למתח הספק, ' + LV(e234.V_V) + ' (המגבר עובד כמשווה; זה יוסבר ביחידת המשווים). חשבו את זרם המוצא של מגבר השרת.'),
        givenPairs: [['VCC', E.fmtV(e234.V_V)], ['VLED', E.fmtV(e234.VLED_V)], ['R3', E.fmtR(e234.R_ohm)]],
        blocks: [{ titleHe: 'זרם המוצא', lines: ['Io = (VCC - VLED) / R3', '= (' + E.cV(e234.V_V) + ' - ' + E.cV(e234.VLED_V) + ') / ' + E.cR(e234.R_ohm), '= ' + E.fmtI(s234.I_mA)] }],
        fig: { h: 250, hm: 230, draw: function (c, shown, total) { vdraw(c, 'drawLedBranch', { kind: 'output', V_V: e234.V_V, VLED_V: e234.VLED_V, R_ohm: e234.R_ohm, label: 'Vo' }, { showValues: true, ledColor: C.LED_COLOURS[0].css, hide: shown >= total ? {} : { I: true, VR: true } }); } }
      },
      {
        key: 'xnode', tabHtml: 'מתח מתחת לדיודה',
        introHtml: p('<strong>המבנה של בגרות 2025, שאלה 3.</strong> בענף זורם זרם של ' + LI(nd.I_mA) + ', ומתח ההולכה של הדיודה ' + LV(nd.VD_V) + '. חשבו את המתח בנקודה ' + T('Y') + ' ביחס לאדמה. יורדים ממתח הספק אל הנקודה ' + T('Y') + ' דרך הדיודה ודרך הנגד.'),
        givenPairs: [['VCC', E.fmtV(nd.VCC_V)], ['VD', E.fmtV(nd.VD_V)], ['RC', E.fmtR(nd.RC_ohm)], ['I', E.fmtI(nd.I_mA)]],
        blocks: [{ titleHe: 'המתח בנקודה Y', lines: ['VY = VCC - VD - I · RC', '= ' + E.cV(nd.VCC_V) + ' - ' + E.cV(nd.VD_V) + ' - ' + E.cI(nd.I_mA) + ' · ' + E.cR(nd.RC_ohm), '= ' + E.fmtV(VY)] }],
        afterHtml: note('זה החלק של הדיודה בשאלת הטרנזיסטור של 2025: בחישוב נקודת העבודה מחסירים ' + LV(nd.VD_V) + ' ממתח הספק.'),
        fig: { h: 260, hm: 240, draw: function (c, shown, total) { vdraw(c, 'drawLedBranch', { kind: 'collector', VCC_V: nd.VCC_V, VD_V: nd.VD_V, RC_ohm: nd.RC_ohm, I_mA: nd.I_mA }, { showValues: true, hide: shown >= total ? {} : { VY: true } }); } }
      },
      {
        key: 'xrange', tabHtml: 'תחום המתחים',
        introHtml: p('<strong>תרגיל 6 של המפגש</strong> (הסעיף של בגרות 2018 ושל בגרות 2023). מתח ההולכה של הנורית ' + LV(rg.VLED_V) + ', והזרם המרבי המותר בה ' + LI(rg.Imax_mA) + '. א. לאילו ערכים של מתח המוצא הנורית דולקת? ב. מה המתח המרבי שמותר במוצא בלי לפגוע בנורית?'),
        givenPairs: [['VLED', E.fmtV(rg.VLED_V)], ['Imax', E.fmtI(rg.Imax_mA)], ['R', E.fmtR(rg.R_ohm)]],
        blocks: [
          { titleHe: 'סעיף א\' - מתי דולקת', lines: ['Vo > VLED', 'Vo > ' + E.fmtV(rg.VLED_V)], noteHe: 'הנורית דולקת כשמתח המוצא גדול ממתח ההולכה שלה.' },
          { titleHe: 'סעיף ב\' - המתח המרבי', lines: ['Vo(max) = VLED + Imax · R', '= ' + E.cV(rg.VLED_V) + ' + ' + E.cI(rg.Imax_mA) + ' · ' + E.cR(rg.R_ohm), '= ' + E.fmtV(vmax)] }
        ],
        fig: { h: 250, hm: 230, draw: function (c, shown, total) { vdraw(c, 'drawLedBranch', { kind: 'output', V_V: shown >= total ? vmax : 6, VLED_V: rg.VLED_V, R_ohm: rg.R_ohm, label: 'Vo' }, { showValues: true, ledColor: C.LED_COLOURS[1].css }); } }
      }
    ]);

    // ---- try: two LEDs at an output, and the switch branch ----
    card = S.block('try', 'שתי נוריות במוצא, ונורית בענף של מתג');
    const pr = { Vo: 8, R5: 500, R6: 300, VLED: 2 };
    let sp = S.split(card, p('שתי נוריות במוצא, כל אחת עם הנגד שלה ופונה לכיוון אחר (המבנה של בגרות 2024 שאלה 4). ' + L('VLED = ' + E.fmtV(pr.VLED)) + ', ' + L('R5 = ' + E.fmtR(pr.R5)) + ', ' + L('R6 = ' + E.fmtR(pr.R6)) + '.') +
      '<p class="lrn-do">גררו את מתח המוצא מ-' + LV(-8) + ' עד ' + LV(8) + '. איזו נורית דולקת במוצא חיובי, ואיזו בשלילי? באיזה תחום שתיהן כבויות?</p>');
    sp.text.appendChild(slider('מתח המוצא ' + T('Vo'), { min: -8, max: 8, step: 0.1, value: pr.Vo, fmt: function (v) { return 'Vo = ' + E.fmtV(v); }, onInput: function (v) { pr.Vo = v; updP(); } }));
    const outP = mk('div', '');
    sp.text.appendChild(outP);
    const pairSol = function () { return E.solveLedPair({ Vo_V: pr.Vo, VLED_V: pr.VLED, R5_ohm: pr.R5, R6_ohm: pr.R6 }); };
    const cvP = S.canvas(sp.side, 260, 240, function (c, ph) {
      vdraw(c, 'drawLedBranch', { kind: 'pair', Vo_V: pr.Vo, VLED_V: pr.VLED, R5_ohm: pr.R5, R6_ohm: pr.R6 }, { showValues: true, ledColor: C.LED_COLOURS[2].css, flowPhase: pairSol().lit ? ph : undefined });
    }, { animated: true, speed: function () { return flowSpeed(pairSol().I_mA, 12); } });
    function updP() {
      const s = pairSol();
      let msg;
      if (s.lit === 'LED2') msg = '<strong>מוצא חיובי: LED2 דולקת.</strong> הזרם זורם מהמוצא אל האדמה דרך ' + T('R6') + '.' + fbox(['ILED2 = (Vo - VLED) / R6', '= (' + E.cV(pr.Vo) + ' - ' + E.cV(pr.VLED) + ') / ' + E.cR(pr.R6), '= ' + E.fmtI(s.I_mA)]);
      else if (s.lit === 'LED1') msg = '<strong>מוצא שלילי: LED1 דולקת.</strong> הזרם זורם מהאדמה אל המוצא דרך ' + T('R5') + '.' + fbox(['ILED1 = (|Vo| - VLED) / R5', '= (' + E.cV(Math.abs(pr.Vo)) + ' - ' + E.cV(pr.VLED) + ') / ' + E.cR(pr.R5), '= ' + E.fmtI(s.I_mA)]);
      else msg = '<strong>שתי הנוריות כבויות.</strong> ' + L('|Vo| = ' + E.fmtV(Math.abs(pr.Vo))) + ' קטן ממתח ההולכה ' + LV(pr.VLED) + ', לכל כיוון.';
      outP.innerHTML = '<div class="lrn-status ' + (s.lit ? 'is-on' : 'is-off') + '">' + msg + '</div>';
      S.redraw(cvP);
    }
    updP();

    const sw = { open: false, V: 9, VLED: 2, R: 500, VS: 0.2 };
    sp = S.split(card, p('ענף של מתג (המבנה של בגרות 2024 שאלה 3): ' + L('VCC = ' + E.fmtV(sw.V)) + ', נורית של ' + LV(sw.VLED) + ', נגד של ' + LR(sw.R) + ', ועל המתג הסגור נשאר ' + LV(sw.VS) + '.') +
      '<p class="lrn-do">פתחו וסגרו את המתג. מה קורה לזרם כשהמתג פתוח?</p>');
    const swCfg = function () { return { V_V: sw.V, VLED_V: sw.VLED, R_ohm: sw.R, extraDrop_V: sw.VS, switchOpen: sw.open }; };
    sp.text.appendChild(segmented([{ key: 'closed', html: 'מתג סגור' }, { key: 'open', html: 'מתג פתוח' }], 'closed', function (k) { sw.open = k === 'open'; updS(); }));
    const outS = mk('div', '');
    sp.text.appendChild(outS);
    const cvS = S.canvas(sp.side, 260, 240, function (c, ph) {
      const s = E.solveLedBranch(swCfg());
      vdraw(c, 'drawLedBranch', Object.assign({ kind: 'switch' }, swCfg()), { showValues: true, ledColor: C.LED_COLOURS[0].css, flowPhase: s.on ? ph : undefined });
    }, { animated: true, speed: function () { return flowSpeed(E.solveLedBranch(swCfg()).I_mA, 12); } });
    function updS() {
      const d = E.deriveLedBranch(swCfg());
      outS.innerHTML = d.map(function (b) {
        return '<div class="lrn-dtitle">' + b.titleHe + '</div>' + fbox(b.lines) + (b.noteHe ? note(b.noteHe) : '');
      }).join('');
      S.redraw(cvS);
    }
    updS();
    const lr = mk('div', 'lrn-controls');
    lr.appendChild(labButton('פתחו את הענף במעבדה', function () { return { mode: 'led', cfg: swCfg() }; }));
    card.appendChild(lr);

    // ---- the unit in one table ----
    card = S.block('table', 'כל היחידה בטבלה אחת');
    card.appendChild(mk('div', '', table(C.UNIT_TABLE.map(function (r, i) { return i === 0 ? r : [r[0], r[1], { f: r[2] }]; }), { rowHead: true, cls: 'lrn-unittable' })));

    // ---- check ----
    const q4 = E.solveLedBranch({ V_V: 6, VLED_V: 1.5, R_ohm: 1000 });
    const q5 = E.solveLedBranch({ V_V: 12, VLED_V: 2, R_ohm: 1000, extraDrop_V: 0.2 });
    const q3 = E.solveLedBranch({ V_V: -5, VLED_V: 2, R_ohm: 400 });
    const qY = E.nodeBelowDiode({ VCC_V: 12, VD_V: 0.7, I_mA: 3, RC_ohm: 2000 });
    checkBlock(S, [
      numQ('המוצא של משווה מחובר לנורית דרך נגד של ' + LR(1000) + '. מתח ההולכה של הנורית ' + LV(1.5) + '. מה הזרם בנורית כשמתח המוצא ' + LV(6) + '?', q4.I_mA, 'mA', 'I = ' + E.fmtI(q4.I_mA),
        'המקור של הענף הוא מתח המוצא: ' + L('I = (Vo - VLED) / R') + '.', [{ value: 6, msgHe: 'שכחתם להחסיר את מתח ההולכה של הנורית.' }]),
      numQ('בענף נורית של ' + LV(2) + ', נגד של ' + LR(1000) + ' ומתג סגור שנשאר עליו ' + LV(0.2) + '. ' + L('VCC = ' + E.fmtV(12)) + '. מה הזרם בנורית?', q5.I_mA, 'mA', 'I = ' + E.fmtI(q5.I_mA),
        'שני מפלי המתח הקבועים יורדים מ-' + T('VCC') + ': ' + L('I = (VCC - VLED - VS) / R') + '.',
        [{ value: (12 - 2) / 1000 * 1000, msgHe: 'שכחתם את המפל על המתג הסגור, ' + LV(0.2) + '. כל מפל מתח קבוע בענף יורד מהמתח שמגיע אליו.' }], { tolRel: 0.01 }),
      {
        type: 'mc', promptHtml: 'נורית ונגד של ' + LR(400) + ' במוצא של משווה, ' + L('VLED = ' + E.fmtV(2)) + '. מתח המוצא ' + LV(-5) + '. מה מצב הנורית?',
        options: [
          { html: 'דולקת, והזרם ' + LI((5 - 2) / 400 * 1000), ok: false, whyHe: 'הגודל של המתח מספיק, אבל הכיוון הפוך: הנורית בממתח אחורי.' },
          { html: 'כבויה, והזרם ' + LI(q3.I_mA), ok: true, whyHe: 'מוצא שלילי - הנורית בממתח אחורי, נתק.' },
          { html: 'דולקת חלש, כי המתח שלילי', ok: false, whyHe: 'אין "חלש" בכיוון ההפוך: נורית בממתח אחורי חוסמת.' }
        ]
      },
      numQ('בענף זורם זרם של ' + LI(3) + ', ' + L('VCC = ' + E.fmtV(12)) + ', ' + L('VD = ' + E.fmtV(0.7)) + ', ' + L('RC = ' + E.fmtR(2000)) + '. מה המתח בנקודה ' + T('Y') + ' שמתחת לדיודה ולנגד?', qY, 'V', 'VY = ' + E.fmtV(qY),
        L('VY = VCC - VD - I · RC') + ': יורדים ממתח הספק דרך הדיודה ודרך הנגד.',
        [{ value: 12 - 3 * 2, msgHe: 'שכחתם להחסיר את ' + LV(0.7) + ' של הדיודה (או שחישבתם רק את המפל על הנגד, ' + L('I · RC') + '). ' + T('VY') + ' הוא מתח הספק פחות שני המפלים.' }, { value: 12 - 0.7, msgHe: 'שכחתם את המפל על הנגד, ' + L('I · RC') + '.' }])
    ]);

    S.lab = function () { return { mode: 'led', cfg: swCfg() }; };
  };

  // =============================================================================================
  // Station 8 (optional) - the zener regulator
  // =============================================================================================
  builders.s8 = function (S) {
    const Z = { E_V: 10, R_ohm: 5, VZ_V: 5, IZmax_mA: 1500 };
    let card = S.block('explain', 'דיודת זנר מייצבת מתח');
    let sp = S.split(card,
      p('דיודת זנר מיועדת לעבוד <strong>דווקא בממתח אחורי</strong>. כשהמתח האחורי עליה מגיע למתח הזנר ' + T('VZ') + ', היא מתחילה להוליך ושומרת על מתח קבוע, כמעט בלי תלות בזרם. לכן משתמשים בה לייצוב מתח.') +
      p('מעגל הייצוב: <strong>נגד בטור</strong> מהמקור, ו<strong>הזנר במקביל לעומס</strong> ' + T('RL') + '. כל עוד הזנר מוליך, על העומס יש בדיוק ' + T('VZ') + '.') +
      '<div class="lrn-callout"><strong>קודם בודקים שהוא מייצב:</strong> הזנר מייצב רק אם בלעדיו המתח על העומס היה גדול ממתח הזנר.</div>');
    S.canvas(sp.side, 230, 210, function (c) {
      vdraw(c, 'drawZenerCharacteristic', { VZ_V: Z.VZ_V, IZmax_mA: Z.IZmax_mA }, {});
    }, { caption: 'האופיין האידיאלי של דיודת זנר: בממתח אחורי, במתח ' + T('VZ') + ', הזרם יכול להיות כל זרם' });
    card = S.block('table', 'שלוש הנוסחאות של המייצב');
    card.appendChild(mk('div', '', table([['הנוסחה', 'מה היא אומרת', 'מתי משתמשים בה']].concat(C.FORMULA_SHEET[4].rows.map(function (r) {
      return [{ f: r.f }, r.what.replace('VZ', T('VZ')), r.when.replace('VZ', T('VZ'))];
    })), { cls: 'lrn-ftable' })));

    // ---- try ----
    card = S.block('try', 'משנים את העומס');
    const st = { RL: 8, off: false };
    sp = S.split(card, p('המעגל של בגרות 2013: ' + L('E = ' + E.fmtV(Z.E_V)) + ', ' + L('R = ' + E.fmtR(Z.R_ohm)) + ', ' + L('VZ = ' + E.fmtV(Z.VZ_V)) + '.') +
      '<p class="lrn-do">גררו את העומס. מה קורה לזרם בעומס ולזרם בזנר? מה קורה לסכום שלהם? נתקו את העומס. אחר כך הקטינו את העומס עד שהייצוב אובד.</p>');
    const slRL = slider('העומס ' + T('RL'), { min: 2, max: 40, step: 0.5, value: st.RL, fmt: function (v) { return 'RL = ' + E.fmtR(v); }, onInput: function (v) { st.RL = v; upd8(); } });
    sp.text.appendChild(slRL);
    sp.text.appendChild(checkbox('נתקו את העומס', false, function (v) { st.off = v; slRL.input.disabled = v; upd8(); }));
    const out8 = mk('div', '');
    sp.text.appendChild(out8);
    const zcfg = function () { return Object.assign({}, Z, { RL_ohm: st.off ? Infinity : st.RL }); };
    const cv8 = S.canvas(sp.side, 260, 240, function (c, ph) {
      const z = E.solveZener(zcfg());
      vdraw(c, 'drawZenerCircuit', z, { showValues: true, flowPhase: z.I_mA > 0 ? ph : undefined });
    }, { animated: true, speed: function () { return flowSpeed(E.solveZener(zcfg()).I_mA, 800); } });
    function upd8() {
      const z = E.solveZener(zcfg());
      const max = Math.max(z.I_mA, z.IL_mA, 1e-9);
      let msg, cls;
      if (!z.regulating) { cls = 'is-bad'; msg = '<strong>הייצוב אבד.</strong> בלי הזנר המתח על העומס היה ' + LV(z.VoOpen_V) + ', פחות מ-' + LV(Z.VZ_V) + '. הזנר אינו מוליך, והמתח על העומס יורד ל-' + LV(z.Vo_V) + '.'; }
      else if (!Number.isFinite(z.RL_ohm)) { cls = 'is-on'; msg = '<strong>העומס מנותק:</strong> כל הזרם של הנגד הטורי עובר בזנר. ' + L(E.fmtI(z.IZ_mA) + ' < ' + E.fmtI(Z.IZmax_mA)) + ', ולכן לא ייגרם נזק.'; }
      else { cls = 'is-on'; msg = '<strong>מייצב.</strong> בלי הזנר על העומס היו ' + LV(z.VoOpen_V) + ' - יותר מ-' + LV(Z.VZ_V) + '. הזנר מחזיק את המוצא על ' + LV(z.Vo_V) + '. מה שלא עובר בעומס עובר בזנר.'; }
      out8.innerHTML = bars([
        { lbl: 'הזרם בנגד הטורי ' + T('I'), value: z.I_mA, max: max, color: '--c-line', val: E.fmtI(z.I_mA) },
        { lbl: 'הזרם בעומס ' + T('IL'), value: z.IL_mA, max: max, color: '--c-char', val: E.fmtI(z.IL_mA) },
        { lbl: 'הזרם בזנר ' + T('IZ'), value: z.IZ_mA, max: max, color: '--c-src', val: E.fmtI(z.IZ_mA) }
      ]) + chips([{ lbl: 'המתח על העומס', val: 'Vo = ' + E.fmtV(z.Vo_V), color: '--c-q' }]) + '<div class="lrn-status ' + cls + '">' + msg + '</div>';
      S.redraw(cv8);
    }
    upd8();
    const lr = mk('div', 'lrn-controls');
    lr.appendChild(labButton('פתחו את המייצב במעבדה', function () { return { mode: 'zener', cfg: zcfg() }; }));
    sp.text.appendChild(lr);

    // ---- worked: exam 2013 question 3 ----
    const dz = E.deriveZener(Object.assign({}, Z, { RL_ohm: 8 }));
    const lz = E.zenerLoadForIz(Object.assign({}, Z, { IZ_mA: 750 }));
    const zOff = E.solveZener(Object.assign({}, Z, { RL_ohm: Infinity }));
    dz[0].titleHe = 'סעיף א\' - ' + dz[0].titleHe;
    workedBlock(S, 'בגרות 2013, שאלה 3', [{
      key: 'z',
      introHtml: p('מעגל לייצוב המתח על נגד עומס משתנה, ואופיין אידיאלי של דיודת הזנר. א. מה המתח המיוצב על העומס? ב. חשבו את הזרם בנגד הטורי ואת הזרם בזנר, כשהעומס ' + LR(8) + '. ג. מה התנגדות העומס כשהזרם בזנר ' + LI(750) + '? ד. מנתקים את העומס. מה הזרם בזנר, והאם ייגרם לו נזק?'),
      givenPairs: [['E', E.fmtV(Z.E_V)], ['R', E.fmtR(Z.R_ohm)], ['VZ', E.fmtV(Z.VZ_V)], ['IZ max', E.fmtI(Z.IZmax_mA)]],
      blocks: dz.concat([
        { titleHe: 'סעיף ג\' - העומס כשהזרם בזנר ' + LI(750), lines: ['IL = I - IZ', '= ' + E.cI(lz.I_mA) + ' - ' + E.cI(750), '= ' + E.fmtI(lz.IL_mA), 'RL = VZ / IL', '= ' + E.cV(Z.VZ_V) + ' / ' + E.cI(lz.IL_mA), '= ' + E.fmtR(lz.RL_ohm)] },
        { titleHe: 'סעיף ד\' - העומס מנותק', lines: ['IZ = I = ' + E.fmtI(zOff.IZ_mA)], noteHe: 'כשהעומס מנותק כל הזרם של הנגד הטורי עובר בזנר. ' + LI(zOff.IZ_mA) + ' קטן מהזרם המרבי המותר, ' + LI(Z.IZmax_mA) + ', ולכן לא ייגרם נזק.' }
      ]),
      fig: { h: 250, hm: 230, draw: function (c, shown, total) {
        const nAB = dz.reduce(function (a, b) { return a + b.lines.length; }, 0);
        const phase = shown <= nAB ? 0 : (shown < total ? 1 : 2);
        const known = phase === 0 ? shown >= nAB : (phase === 1 ? shown >= nAB + 6 : true);
        const rl = [8, lz.RL_ohm, Infinity][phase];
        vdraw(c, 'drawZenerCircuit', E.solveZener(Object.assign({}, Z, { RL_ohm: rl })), { showValues: true, hide: known ? {} : { I: true, IZ: true, IL: true, RL: phase === 1 } });
      } }
    }]);

    // ---- check: exercise 13 ----
    const q = { E_V: 12, R_ohm: 100, VZ_V: 6, RL_ohm: 300 };
    const zq = E.solveZener(q);
    checkBlock(S, [
      {
        type: 'mc', promptHtml: 'במייצב: ' + L('E = ' + E.fmtV(q.E_V)) + ', ' + L('R = ' + E.fmtR(q.R_ohm)) + ', ' + L('VZ = ' + E.fmtV(q.VZ_V)) + ', ' + L('RL = ' + E.fmtR(q.RL_ohm)) + '. האם הזנר מוליך?',
        options: [
          { html: 'כן: בלי הזנר על העומס היו ' + LV(zq.VoOpen_V), ok: zq.regulating, whyHe: 'המתח על העומס בלי הזנר גדול ממתח הזנר, ולכן הזנר מוליך ומחזיק ' + LV(q.VZ_V) + '.' },
          { html: 'לא: ' + LV(q.E_V) + ' גדול מדי לזנר', ok: false, whyHe: 'מקור גדול ממתח הזנר הוא בדיוק המצב שבו הזנר מייצב. הנגד הטורי לוקח את ההפרש.' },
          { html: 'אי אפשר לדעת בלי ' + T('IZ'), ok: false, whyHe: 'הבדיקה היא על המתח: מחשבים את המתח על העומס בלי הזנר ומשווים ל-' + T('VZ') + '.' }
        ]
      },
      numQ('באותו מעגל: מה הזרם בנגד הטורי ' + T('I') + '?', zq.I_mA, 'mA', 'I = ' + E.fmtI(zq.I_mA),
        L('I = (E - VZ) / R') + ': על הנגד הטורי נופל ההפרש בין המקור למתח הזנר.', [{ value: q.E_V / q.R_ohm * 1000, msgHe: 'שכחתם להחסיר את ' + T('VZ') + ': על הנגד הטורי נופל רק ' + L('E - VZ') + '.' }]),
      numQ('ומה הזרם בזנר ' + T('IZ') + '?', zq.IZ_mA, 'mA', 'IZ = ' + E.fmtI(zq.IZ_mA),
        'הזרם בעומס ' + L('IL = VZ / RL = ' + E.fmtI(zq.IL_mA)) + ', ומה שלא עובר בעומס עובר בזנר.', [{ value: zq.IL_mA, msgHe: 'זה הזרם בעומס. הזרם בזנר הוא ' + L('IZ = I - IL') + '.' }, { value: zq.I_mA, msgHe: 'זה הזרם בנגד הטורי. חלק ממנו עובר בעומס.' }])
    ], 'רשות: השאלות האלה לא נכנסות לבוחן, אבל הן מסמנות את התחנה כעוברת כמו בשאר התחנות.');

    S.lab = function () { return { mode: 'zener', cfg: zcfg() }; };
  };

  // ---------------------------------------------------------------------------------------------
  // The route strip and opening a station
  // ---------------------------------------------------------------------------------------------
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
      if (s.img) {                                    // the stop's picture: a small round tile
        const th = mk('span', 'lrn-thumb');
        th.setAttribute('aria-hidden', 'true');
        artImg(s.img, 'lrn-thumb-img', th, function () { b.classList.remove('has-thumb'); });
        b.classList.add('has-thumb');
        b.querySelector('.lrn-stop-top').insertBefore(th, b.querySelector('.lrn-stop-meta'));
      }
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
    const cap = ART_CAPTIONS[id] || '';
    head.innerHTML =
      '<div class="lrn-head-text">' +
        '<div class="lrn-head-top"><span class="badge badge-accent">תחנה ' + (i + 1) + ' מתוך ' + STATIONS.length + '</span>' +
        '<span class="badge">מפגש ' + meta.meeting + '</span>' +
        (meta.optional ? '<span class="badge lrn-opt-badge">רשות - לא בבוחן</span>' : '') + '</div>' +
        '<h2 class="lrn-title">' + meta.titleHe + '</h2>' +
        (meta.img && cap ? '<p class="lrn-art-cap">' + cap + '</p>' : '') +
        (meta.optional ? '<p class="lrn-opt-note"><strong>חומר רשות:</strong> הנושא הזה לא נכלל בבוחן היחידה, ולא נשאל בשאלון <bdi dir="ltr" class="ltr-term">815381</bdi> בשנים האחרונות. אפשר לדלג עליו, או ללמוד אותו כהעשרה.</p>' : '') +
        '<nav class="lrn-toc" aria-label="חלקי התחנה"></nav>' +
      '</div>';
    if (meta.img) {                                   // the station's illustration, large; a missing file removes itself
      const fig = mk('div', 'lrn-art');
      fig.setAttribute('aria-hidden', 'true');
      artImg(meta.img, 'lrn-art-img', fig, function () {
        head.classList.remove('has-art');
        const c = head.querySelector('.lrn-art-cap');
        if (c) c.remove();
      });
      head.classList.add('has-art');
      head.appendChild(fig);
    }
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
    global.requestAnimationFrame(function () { if (built[id]) built[id].redrawAll(); });
    startLoop();
  }

  /** Opening a station from inside the tab goes through the shell, so the address bar follows. */
  function goStation(id) { global.DiodeApp.go('learn', { station: id }); }

  // ---------------------------------------------------------------------------------------------
  // Module
  // ---------------------------------------------------------------------------------------------
  let visualsWatch = null;
  function watchVisuals() {
    // visuals.js may arrive after this file (it is loaded first, but a page can be opened while it is
    // being replaced): redraw once when the library shows up.
    if (V() || visualsWatch) return;
    let tries = 0;
    visualsWatch = global.setInterval(function () {
      tries++;
      if (V() || tries > 40) {
        global.clearInterval(visualsWatch);
        if (V() && current && built[current]) built[current].redrawAll();
      }
    }, 250);
  }

  global.DiodeApp.register('learn', {
    mount: function (r) {
      root = r;
      progress = loadProgress();
      root.classList.add('lrn-root');
      root.appendChild(buildRoute());
      stageEl = mk('div', 'lrn-stage');
      root.appendChild(stageEl);
      reportBadge();
      watchVisuals();
      watchTrack();
    },
    show: function (payload) {
      const want = payload && payload.station ? payload.station : (current || progress.last || STATIONS[0].id);
      openStation(want);
    },
    redraw: function () {
      if (current && built[current]) built[current].redrawAll();
    }
  });

  // the home badge is right even before the tab is opened
  try {
    progress = loadProgress();
    watchTrack();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', reportBadge);
    else reportBadge();
  } catch (_) { /* storage blocked */ }
})(window);
