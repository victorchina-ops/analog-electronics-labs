/**
 * track.js - BjtTrack: the student's sign-in, the scoring of the graded items of the learn tab and the
 * workshop, and the report to the teacher's Google Sheet (tools/BUILD_NOTES.md, section 10).
 *
 * Two layers in one file:
 *   1. a pure core (no DOM, no storage): the scoring rule, the records of the items, the summary and the
 *      rows sent to the sheet. It loads under Node (tools/test_track.js), as engine.js does.
 *   2. the page: storage, the send queue, the sign-in dialog, the header chip and the student panel.
 *
 * The wire format and the queue discipline are the guided runner's (guided/core.js), unchanged:
 * every final item is saved in the browser first, then queued, then posted (text/plain, small batches);
 * it leaves the queue only after the sheet answered ok. The sheet also drops a step it already has
 * (attempt id + item id), so a second tab or a re-send never doubles a row.
 *
 *   BjtTrack.declare(items)  get(id)  wrong(id, text)  hint(id)  solved(id, text, expected)
 *   BjtTrack.revealed(id, expected)  free(item, result)  student()  preview  onChange(fn)  summary()
 * and, beyond the contract: mode(), sync(), openPanel(), openSignIn(), GROUPS, core.
 */
(function (global) {
  'use strict';

  // =============================================================================================
  // 1. The pure core
  // =============================================================================================
  const APP = 'u6-transistor-lab';
  const VERSION = 1;
  /** The five "stations" of the sheet, in their fixed order. `free` is reported in its own column only. */
  const GROUPS = [
    { id: 'learn26', titleHe: 'לימוד - מפגשים 26 ו-27' },
    { id: 'learn28', titleHe: 'לימוד - מפגשים 28 ו-29' },
    { id: 'ws26', titleHe: 'סדנה - מפגשים 26 ו-27' },
    { id: 'ws28', titleHe: 'סדנה - מפגשים 28 ו-29 ובגרות' },
    { id: 'free', titleHe: 'אימון מהיר ומחולל' }
  ];
  const GROUP_IDS = GROUPS.map(function (g) { return g.id; });
  const FIXED = ['learn26', 'learn28', 'ws26', 'ws28'];
  const WEAK_BELOW = 0.6;                 // the runner's threshold
  const MAX_ATTEMPT_TEXTS = 20;
  const DEFAULT_CFG = { wrongCost: 1, hintCost: 1, minSolved: 1 };

  const isFinal = function (r) { return !!r && (r.s === 'solved' || r.s === 'revealed'); };
  const num = function (x) { const n = Number(x); return isFinite(n) ? n : 0; };

  /** HTML of a title -> plain text for the sheet. */
  function plainText(html) {
    return String(html === undefined || html === null ? '' : html)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ').trim();
  }

  /** An item as the tabs declare it, cleaned. */
  function normItem(it) {
    if (!it || it.id === undefined || it.id === null || it.id === '') return null;
    return {
      id: String(it.id),
      group: String(it.group || ''),
      pts: Math.max(0, num(it.pts)),
      optional: !!it.optional,
      titleHe: plainText(it.titleHe || it.id).slice(0, 200),
      skillHe: plainText(it.skillHe || '').slice(0, 120),
      kind: it.kind === 'mc' ? 'mc' : 'num'
    };
  }

  /** The guided runner's rule: full points at the first try without hints; every wrong answer and every
   *  hint costs one; a solved item is worth at least one; shown before solving: 0. */
  function worth(pts, rec, cfg) {
    const c = cfg || DEFAULT_CFG;
    pts = num(pts);
    if (!pts) return 0;
    if (rec.s === 'revealed' || rec.revealed) return 0;
    const lost = num(rec.hints) * num(c.hintCost === undefined ? 1 : c.hintCost) + num(rec.wrong) * num(c.wrongCost === undefined ? 1 : c.wrongCost);
    return Math.max(Math.min(num(c.minSolved === undefined ? 1 : c.minSolved), pts), pts - lost);
  }

  /** Israeli mobile number -> ten digits (05XXXXXXXX), or '' (the runner's normPhone). */
  function normPhone(raw) {
    let d = String(raw || '').replace(/[^\d+]/g, '');
    if (d.indexOf('+972') === 0) d = '0' + d.slice(4);
    else if (d.indexOf('972') === 0 && d.length >= 12) d = '0' + d.slice(3);
    d = d.replace(/\D/g, '');
    return /^05\d{8}$/.test(d) ? d : '';
  }
  const cleanName = function (s) { return String(s || '').trim().replace(/\s+/g, ' '); };
  const normName = function (s) { return cleanName(s).toLowerCase(); };

  /** Sign-in fields -> { name, phone } or { error }. Same rules and messages as the runner. */
  function validateSignIn(first, last, phoneRaw, askPhone) {
    // a name never starts with = + - @: the sheet would read it as a formula (Code.gs guards the rows it
    // writes, but not the analysis sheets it rebuilds from them)
    const unformula = function (s) { return cleanName(s).replace(/^[=+\-@\s]+/, ''); };
    const f = unformula(first), l = unformula(last);
    if (f.length < 2 || l.length < 2) return { error: 'צריך שם פרטי ושם משפחה.', field: f.length < 2 ? 'first' : 'last' };
    const phone = askPhone ? normPhone(phoneRaw) : '';
    if (askPhone && !phone) return { error: 'צריך מספר טלפון נייד תקין, למשל 050-1234567.', field: 'phone' };
    return { name: (f + ' ' + l).slice(0, 60), phone: phone };
  }

  /**
   * The items that count, by group. Items declared during this page load replace, group by group, the
   * catalogue saved by earlier visits (so an item removed from the content stops counting once its tab
   * declares again); a group whose tab has not mounted yet keeps the saved catalogue, so the maximum is
   * right on the home page too.
   */
  function effectiveItems(sessionDecl, saved) {
    const out = {};
    const touched = {};
    Object.keys(sessionDecl || {}).forEach(function (id) { touched[sessionDecl[id].group] = true; });
    Object.keys(saved || {}).forEach(function (id) { const it = saved[id]; if (it && !touched[it.group]) out[id] = it; });
    Object.keys(sessionDecl || {}).forEach(function (id) { out[id] = sessionDecl[id]; });
    return out;
  }

  function emptyGroups() {
    const g = {};
    GROUP_IDS.forEach(function (id) { g[id] = { earned: 0, max: 0, done: 0, total: 0, optionalEarned: 0 }; });
    return g;
  }

  /**
   * The summary. score = earned in the four fixed groups (optional items included); max = points of the
   * declared non-optional items of those groups; done / total = declared items (optional included) of
   * those groups. The free group: earned out of the points of the practice items answered; done = total =
   * the number answered; it is not in score or max. A saved record whose item is no longer declared keeps
   * its points in its group (the sheet already has its row) but adds nothing to max, done or total.
   */
  function summarize(S, items, opts) {
    const o = opts || {};
    const recs = (S && S.items) || {};
    const groups = emptyGroups();
    const out = { score: 0, max: 0, pct: 0, done: 0, total: 0, hints: 0, wrong: 0, revealed: 0, groups: groups, skills: {}, weak: [],
      durationSec: Math.round(num(S && S.activeSec)), finished: !!(S && S.finishedAt) };
    Object.keys(items || {}).forEach(function (id) {
      const it = items[id];
      const G = groups[it.group];
      if (!G || it.group === 'free') return;
      G.total++;
      if (!it.optional) G.max += it.pts;
      if (isFinal(recs[id])) G.done++;
    });
    Object.keys(recs).forEach(function (id) {
      const r = recs[id];
      const it = items && items[id];
      const g = (it && it.group) || r.g;
      const G = groups[g];
      if (!G) return;
      out.hints += num(r.hints);
      out.wrong += num(r.wrong);
      if (!isFinal(r)) return;
      if (r.s === 'revealed' && r.shown) out.revealed++;
      G.earned += num(r.earned);
      if (g === 'free') { G.max += num(r.pts); G.done++; G.total++; }
      else if (it ? it.optional : r.opt) G.optionalEarned += num(r.earned);
      const skill = (it && it.skillHe) || r.skill;
      const pts = num(r.pts);
      if (skill && pts) {
        const k = out.skills[skill] || (out.skills[skill] = { earned: 0, max: 0 });
        k.earned += num(r.earned);
        k.max += pts;
      }
    });
    FIXED.forEach(function (g) { out.score += groups[g].earned; out.max += groups[g].max; out.done += groups[g].done; out.total += groups[g].total; });
    out.free = groups.free;
    out.pct = out.max ? Math.min(100, Math.round(100 * out.score / out.max)) : 0;
    out.weak = Object.keys(out.skills)
      .map(function (k) { return { k: k, share: out.skills[k].earned / out.skills[k].max }; })
      .filter(function (x) { return x.share < WEAK_BELOW; })
      .sort(function (a, b) { return a.share - b.share; })
      .map(function (x) { return x.k; });
    out.stations = groups;              // the sheet reads `stations`
    return out;
  }

  /** The summary as the sheet gets it: a group with nothing in it is left out, so its column stays empty. */
  function wireSummary(sm) {
    const st = {};
    GROUP_IDS.forEach(function (g) {
      const x = sm.groups[g];
      if (x.max || x.total) st[g] = { earned: x.earned, max: x.max, done: x.done, total: x.total };
    });
    return { score: sm.score, max: sm.max, pct: sm.pct, done: sm.done, total: sm.total, hints: sm.hints, wrong: sm.wrong,
      revealed: sm.revealed, stations: st, skills: sm.skills, weak: sm.weak, durationSec: sm.durationSec, finished: sm.finished,
      free: { earned: sm.free.earned, max: sm.free.max, done: sm.free.done } };
  }
  /** What decides whether the sheet's row must be refreshed (the time is left out: it moves all the time). */
  function summaryKey(sm) { const w = wireSummary(sm); delete w.durationSec; return JSON.stringify(w); }

  /** One row of "צעדים", in the runner's event shape. */
  function makeEvent(S, id, r) {
    return {
      key: S.attemptId + '|' + id, stepId: id, station: r.g || '', title: r.title || id, skill: r.skill || '', kind: r.kind || 'num',
      attempts: (r.attempts || []).join(' ; '), expected: r.expected || '', unit: '', wrong: num(r.wrong), hints: num(r.hints),
      revealed: r.s === 'revealed' && r.shown ? 1 : 0, earned: num(r.earned), pts: num(r.pts), sec: num(r.sec), at: num(r.at)
    };
  }

  function head(S, deviceId) {
    return {
      attemptId: S.attemptId, attemptNo: S.attemptNo || 1, student: S.name, phone: S.phone || '', startedAt: S.startedAt, device: deviceId || '',
      params: '', stationTitles: GROUPS.map(function (g) { return [g.id, g.titleHe]; })
    };
  }

  function newState(name, phone, attemptNo, now, uid) {
    return { v: 1, app: APP, name: name || '', phone: phone || '', attemptId: uid || '', attemptNo: attemptNo || 1,
      startedAt: now || 0, finishedAt: 0, activeSec: 0, items: {} };
  }

  /**
   * The API on top of a state. hooks:
   *   load()  -> the current state (read fresh: another tab may have written)     save(S)
   *   final(S, id, rec)  an item became final (queue it)                         changed(type, id)
   *   now()   items()  -> the effective declared items                           cfg
   */
  function createTracker(hooks) {
    const cfg = Object.assign({}, DEFAULT_CFG, hooks.cfg || {});
    const now = hooks.now || function () { return Date.now(); };
    const itemOf = function (id) { const all = hooks.items(); return all[id] || null; };
    const blank = function (id) { const it = itemOf(id); return { state: 'open', wrong: 0, hints: 0, earned: 0, pts: it ? it.pts : 0, attempts: [] }; };
    const rec = function (S, id) { return S.items[id] || (S.items[id] = { s: 'open', wrong: 0, hints: 0, earned: 0, pts: 0, attempts: [] }); };
    const clip = function (t) { return plainText(t).slice(0, 40); };

    function stamp(r, it) {
      if (!it) return;
      r.g = it.group; r.pts = it.pts; r.title = it.titleHe; r.skill = it.skillHe; r.kind = it.kind; r.opt = it.optional;
    }
    function finish(S, id, r, how, expected) {
      const it = itemOf(id);
      stamp(r, it);
      r.s = how === 'solved' ? 'solved' : 'revealed';
      r.shown = how === 'revealed';
      r.earned = how === 'solved' ? worth(r.pts, r, cfg) : 0;
      r.expected = clip(expected || '');
      r.at = now();
      r.sec = r.t0 ? Math.min(3600, Math.max(0, Math.round((r.at - r.t0) / 1000))) : 0;
      hooks.save(S);
      hooks.final(S, id, r);
      hooks.changed('score', id);
    }

    return {
      cfg: cfg,
      get: function (id) {
        id = String(id);
        const r = hooks.load().items[id];
        if (!r) return blank(id);
        const it = itemOf(id);
        return { state: r.s === 'solved' ? 'solved' : r.s === 'revealed' ? 'revealed' : 'open', wrong: num(r.wrong), hints: num(r.hints),
          earned: num(r.earned), pts: isFinal(r) ? num(r.pts) : (it ? it.pts : num(r.pts)), attempts: (r.attempts || []).slice() };
      },
      wrong: function (id, text) {
        id = String(id);
        const S = hooks.load(); const r = rec(S, id);
        if (isFinal(r)) return;
        r.wrong++;
        if (!r.t0) r.t0 = now();
        if (r.attempts.length < MAX_ATTEMPT_TEXTS && text !== undefined && text !== null && String(text).trim() !== '') r.attempts.push(clip(text));
        hooks.save(S);
      },
      hint: function (id) {
        id = String(id);
        const S = hooks.load(); const r = rec(S, id);
        if (isFinal(r)) return;
        r.hints++;
        if (!r.t0) r.t0 = now();
        hooks.save(S);
      },
      solved: function (id, text, expected) {
        id = String(id);
        const S = hooks.load(); const r = rec(S, id);
        if (isFinal(r)) return { earned: num(r.earned), pts: num(r.pts), first: false };
        if (r.attempts.length < MAX_ATTEMPT_TEXTS && text !== undefined && text !== null && String(text).trim() !== '') r.attempts.push(clip(text));
        finish(S, id, r, 'solved', expected);
        return { earned: r.earned, pts: r.pts, first: true };
      },
      revealed: function (id, expected) {
        id = String(id);
        const S = hooks.load(); const r = rec(S, id);
        if (isFinal(r)) return { earned: num(r.earned), pts: num(r.pts), first: false };
        finish(S, id, r, 'revealed', expected);
        return { earned: 0, pts: r.pts, first: true };
      },
      free: function (item, result) {
        const it = normItem(Object.assign({ group: 'free' }, item || {}));
        if (!it) return { earned: 0, pts: 0, first: false };
        it.group = 'free';
        const res = result || {};
        const S = hooks.load();
        const old = S.items[it.id];
        if (isFinal(old)) return { earned: num(old.earned), pts: num(old.pts), first: false };
        const r = { s: res.ok && !res.revealed ? 'solved' : 'revealed', shown: !!res.revealed, ok: !!res.ok, wrong: Math.max(0, num(res.wrong)),
          hints: Math.max(0, num(res.hints)), attempts: [], free: true, g: 'free', pts: it.pts, title: it.titleHe, skill: it.skillHe, kind: it.kind, opt: false };
        if (res.answerText !== undefined && res.answerText !== null && String(res.answerText).trim() !== '') r.attempts.push(clip(res.answerText));
        r.earned = r.s === 'solved' ? worth(it.pts, r, cfg) : 0;
        r.expected = clip(res.expectedText || '');
        r.at = now();
        r.sec = 0;
        S.items[it.id] = r;
        hooks.save(S);
        hooks.final(S, it.id, r);
        hooks.changed('score', it.id);
        return { earned: r.earned, pts: r.pts, first: true };
      }
    };
  }

  const core = {
    APP: APP, VERSION: VERSION, GROUPS: GROUPS, GROUP_IDS: GROUP_IDS, FIXED: FIXED, DEFAULT_CFG: DEFAULT_CFG,
    plainText: plainText, normItem: normItem, worth: worth, normPhone: normPhone, normName: normName, cleanName: cleanName,
    validateSignIn: validateSignIn, effectiveItems: effectiveItems, summarize: summarize, wireSummary: wireSummary,
    summaryKey: summaryKey, makeEvent: makeEvent, head: head, newState: newState, createTracker: createTracker, isFinal: isFinal
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  if (typeof document === 'undefined' || !global.document) return;

  // =============================================================================================
  // 2. The page
  // =============================================================================================
  const CFG = Object.assign({ endpoint: '', wrongCost: 1, minSolved: 1, askPhone: true }, global.GUIDED_CONFIG || {});
  const SCORE_CFG = { wrongCost: num(CFG.wrongCost === undefined ? 1 : CFG.wrongCost), hintCost: 1, minSolved: num(CFG.minSolved === undefined ? 1 : CFG.minSolved) };
  let QS;
  try { QS = new URLSearchParams(global.location.search); } catch (e) { QS = { has: function () { return false; }, get: function () { return null; } }; }
  const PREVIEW = QS.has('preview');
  const KEY = { state: APP + '.state.v1', queue: APP + '.queue.v1', catalog: APP + '.catalog.v1', attempts: APP + '.attempts.v1', device: 'guided.device', guest: APP + '.guest', shelf: APP + '.shelf.v1' };
  const BATCH = 20;                       // events per request (the sheet refuses more than 80)
  const E = global.BjtEngine || {};
  const esc = E.escapeHtml || function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  const T = E.T || function (s) { return '<bdi dir="ltr" class="ltr-term">' + esc(s) + '</bdi>'; };

  // ---- storage that never throws; in private mode everything is kept in memory for this visit ----
  // When a write fails (storage full, or blocked) the copy in memory is the true one for the rest of the
  // visit: reading the older stored copy back would silently drop the item just solved, and its row.
  const mem = {};
  const memOnly = {};
  const store = {
    get: function (k, d) {
      if (memOnly[k]) return clone(mem[k]);
      try { const v = global.localStorage.getItem(k); return v === null ? (k in mem ? clone(mem[k]) : d) : JSON.parse(v); } catch (e) { return k in mem ? clone(mem[k]) : d; }
    },
    set: function (k, v) {
      mem[k] = clone(v);
      try { global.localStorage.setItem(k, JSON.stringify(v)); delete memOnly[k]; } catch (e) { memOnly[k] = true; /* full or private mode */ }
    }
  };
  const sess = {
    get: function (k) { try { return global.sessionStorage.getItem(k); } catch (e) { return mem['s:' + k] || null; } },
    set: function (k, v) { mem['s:' + k] = v; try { if (v === null) global.sessionStorage.removeItem(k); else global.sessionStorage.setItem(k, v); } catch (e) { /* blocked */ } }
  };
  function clone(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }
  const uid = function () { return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); };
  const deviceId = function () { let d = store.get(KEY.device, ''); if (!d) { d = uid(); store.set(KEY.device, d); } return d; };

  // ---- who is here ----
  // mode: 'student' (signed in, recorded) | 'guest' (chose to continue without) | 'ask' (dialog open, nothing
  // chosen yet: behaves as a guest) | 'preview' (the teacher's ?preview=1)
  let mode = 'ask';
  let memState = newState('', '', 1, Date.now(), 'local');     // a guest's or the preview's work: this visit only
  let myAttempt = '';                                            // the attempt this tab works on
  const sessionDecl = {};
  let savedCatalog = store.get(KEY.catalog, {}) || {};
  const listeners = [];

  function loadState() {
    if (mode !== 'student') return memState;
    const s = store.get(KEY.state, null);
    if (s && s.name && s.attemptId === myAttempt) { if (!s.items) s.items = {}; return s; }
    return memState;                                             // another tab changed the student; the storage event follows
  }
  function saveState(S) {
    if (mode === 'student' && S !== memState) store.set(KEY.state, S);
  }
  const items = function () { return effectiveItems(sessionDecl, savedCatalog); };

  function emit(type, id) {
    listeners.slice().forEach(function (fn) {
      try { fn({ type: type, id: id }); } catch (err) { if (global.console) global.console.error('[BjtTrack] onChange listener', err); }
    });
    renderChip();
    if (panelOpen) renderPanel();
  }
  let declareTimer = 0;

  const tracker = createTracker({
    cfg: SCORE_CFG,
    load: loadState,
    save: saveState,
    items: items,
    final: function (S, id, r) { if (mode === 'student' && S !== memState) enqueue(makeEvent(S, id, r)); },
    changed: function (type, id) { emit(type, id); }
  });

  function summary() { return summarize(loadState(), items(), {}); }

  // ---------------------------------------------------------------- the send queue (the runner's)
  // queue = { [attemptId]: { head, summary, events: [ {key, ...} ], dirty, lastSent } }
  let sending = false;
  let flushTimer = 0;
  let failures = 0;
  const queue = function () { return store.get(KEY.queue, {}) || {}; };
  const pending = function () {
    const q = queue();
    return Object.keys(q).reduce(function (a, k) { return a + (q[k].events || []).length + (q[k].dirty ? 1 : 0); }, 0);
  };

  function enqueue(event, soon) {
    if (mode !== 'student' || PREVIEW) return;
    const S = loadState();
    if (S === memState) return;
    const q = queue();
    const mine = q[S.attemptId] || (q[S.attemptId] = { head: head(S, deviceId()), summary: null, events: [], dirty: false, lastSent: '' });
    mine.head = head(S, deviceId());
    if (event && !mine.events.some(function (e) { return e.key === event.key; })) mine.events.push(event);
    mine.dirty = true;
    mine.summary = wireSummary(summary());
    store.set(KEY.queue, q);
    renderChip();
    schedule(event && !soon ? 4000 : 60);     // the runner's pace: a class of 30 shares one Apps Script lock
  }
  function schedule(ms) { global.clearTimeout(flushTimer); flushTimer = global.setTimeout(function () { flush(); }, ms); }

  async function post(payload, keepalive) {
    // text/plain keeps this a "simple" request: no CORS preflight, which Apps Script cannot answer
    const res = await global.fetch(CFG.endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), keepalive: !!keepalive });
    if (!res.ok) throw new Error('http ' + res.status);
    return res.json();
  }

  function withLock(fn) {
    // one tab sends at a time; without the Web Locks API the sheet's own de-duplication still holds
    if (global.navigator && global.navigator.locks && global.navigator.locks.request) {
      return global.navigator.locks.request(APP + '-send', { ifAvailable: true }, function (lock) { return lock ? fn() : 'busy'; });
    }
    return fn();
  }

  async function flush(keepalive) {
    if (PREVIEW || sending || !CFG.endpoint) { renderChip(); return; }
    if (!pending()) { renderChip(); return; }
    sending = true;
    renderChip();
    let ok = true;
    try {
      const r = await withLock(async function () {
        const ids = Object.keys(queue());
        for (let n = 0; n < ids.length; n++) {
          const id = ids[n];
          let item = queue()[id];
          let rounds = 0;
          while (item && (item.events.length || item.dirty) && rounds++ < 50) {
            if (id === myAttempt && mode === 'student') {
              // send the row as it is now (the time spent moves on); the stored copy must match what is sent
              const q0 = queue();
              if (q0[id]) { q0[id].summary = wireSummary(summary()); store.set(KEY.queue, q0); item = q0[id]; }
            }
            const batch = item.events.slice(0, BATCH);
            const sentKeys = batch.map(function (e) { return e.key; });
            const sentSum = item.summary ? JSON.stringify(item.summary) : '';
            const ans = await post({ type: 'batch', app: APP, v: VERSION, head: item.head, summary: item.summary, events: batch }, keepalive);
            if (!ans || !ans.ok) throw new Error((ans && ans.error) || 'not ok');
            const q = queue();                      // items may have been added while the request was in the air
            const cur = q[id];
            if (cur) {
              cur.events = cur.events.filter(function (e) { return sentKeys.indexOf(e.key) < 0; });
              if (!cur.events.length && (cur.summary ? JSON.stringify(cur.summary) : '') === sentSum) cur.dirty = false;
              if (item.summary) { const k = Object.assign({}, item.summary); delete k.durationSec; cur.lastSent = JSON.stringify(k); }
              if (!cur.events.length && !cur.dirty && id !== myAttempt) delete q[id];
              store.set(KEY.queue, q);
            }
            markSent(id, sentKeys);
            item = q[id];
          }
        }
      });
      if (r === 'busy') ok = false;
    } catch (e) {
      ok = false;                               // offline or the sheet is down: everything stays queued
    } finally {
      sending = false;
    }
    failures = ok ? 0 : failures + 1;
    renderChip();
    if (panelOpen) renderPanel();
    if (pending()) schedule(Math.min(30000, 4000 * Math.pow(1.6, Math.max(0, failures - 1))));
  }

  function markSent(attemptId, keys) {
    if (attemptId !== myAttempt || mode !== 'student') return;
    const S = loadState();
    if (S === memState) return;
    let changed = false;
    keys.forEach(function (k) { const id = k.slice(attemptId.length + 1); const r = S.items[id]; if (r && !r.sent) { r.sent = true; changed = true; } });
    if (changed) saveState(S);
  }

  /** A final item that is neither confirmed by the sheet nor in the queue (the page closed between the two
   *  writes) is queued again. */
  function reconcile() {
    if (mode !== 'student') return;
    const S = loadState();
    if (S === memState) return;
    const q = queue();
    const mine = q[S.attemptId];
    const queued = {};
    if (mine) mine.events.forEach(function (e) { queued[e.key] = true; });
    let again = 0;
    Object.keys(S.items).forEach(function (id) {
      const r = S.items[id];
      if (isFinal(r) && !r.sent && !queued[S.attemptId + '|' + id]) { enqueueQuiet(S, id, r); again++; }
    });
    if (again) enqueue(null);
  }
  function enqueueQuiet(S, id, r) {
    const q = queue();
    const mine = q[S.attemptId] || (q[S.attemptId] = { head: head(S, deviceId()), summary: null, events: [], dirty: true, lastSent: '' });
    const ev = makeEvent(S, id, r);
    if (!mine.events.some(function (e) { return e.key === ev.key; })) mine.events.push(ev);
    store.set(KEY.queue, q);
  }

  /** After a tab declared its items: refresh the sheet's row when its maximum changed. */
  function refreshRowIfChanged() {
    if (mode !== 'student') return;
    const q = queue();
    const mine = q[myAttempt];
    const k = summaryKey(summary());
    if (!mine || mine.lastSent !== k) enqueue(null);
  }

  // ---------------------------------------------------------------- sign-in, sign-out, finish
  function attemptNoFor(name) {
    const map = store.get(KEY.attempts, {}) || {};
    return (map[normName(name)] || 0) + 1;
  }
  // The shelf: the state of every student who signed out on this device ("זה לא אני"), by name and phone.
  // When the same student signs in again here, the same attempt comes back (same row in the sheet, the
  // items that are final stay final): signing out and in again is not a way to start over with full points.
  const SHELF_MAX = 15;                   // a full record is ~60 000 characters; the site shares the storage quota
  const whoOf = function (name, phone) { return normName(name) + '|' + String(phone || ''); };
  function shelve(S) {
    if (!S || !S.name || !S.attemptId) return;
    const sh = store.get(KEY.shelf, {}) || {};
    const copy = clone(S);
    copy.shelvedAt = Date.now();
    sh[whoOf(S.name, S.phone)] = copy;
    Object.keys(sh).sort(function (a, b) { return num(sh[b].shelvedAt) - num(sh[a].shelvedAt); })
      .slice(SHELF_MAX).forEach(function (k) { delete sh[k]; });
    store.set(KEY.shelf, sh);
  }
  function unshelve(name, phone) {
    const sh = store.get(KEY.shelf, {}) || {};
    const k = whoOf(name, phone);
    const S = sh[k];
    if (!S || !S.attemptId || S.app !== APP) return null;
    delete sh[k];
    store.set(KEY.shelf, sh);
    delete S.shelvedAt;
    if (!S.items) S.items = {};
    return S;
  }
  const shelvedNames = function () {
    const sh = store.get(KEY.shelf, {}) || {};
    return Object.keys(sh).map(function (k) { return k.split('|')[0]; });
  };

  function signIn(name, phone) {
    let S = unshelve(name, phone);
    if (S) S.name = name;
    else {
      const no = attemptNoFor(name);
      const map = store.get(KEY.attempts, {}) || {};
      map[normName(name)] = no;
      store.set(KEY.attempts, map);
      S = newState(name, phone, no, Date.now(), uid());
    }
    store.set(KEY.state, S);
    myAttempt = S.attemptId;
    mode = 'student';
    memState = newState('', '', 1, Date.now(), 'local');      // work done as a guest is not credited
    sess.set(KEY.guest, null);
    reconcile();
    enqueue(null);                                              // the row appears in the sheet right away
    emit('signin');
  }
  function signOut() {
    if (mode === 'student') { enqueue(null); const S = loadState(); if (S !== memState) shelve(S); flush(); }
    store.set(KEY.state, { v: 1, app: APP, name: '', signedOutAt: Date.now() });
    myAttempt = '';
    mode = 'ask';
    memState = newState('', '', 1, Date.now(), 'local');
    sess.set(KEY.guest, null);
    emit('signout');
  }
  function asGuest() {
    mode = 'guest';
    sess.set(KEY.guest, '1');
    emit('guest');
  }
  function finishAttempt() {
    if (mode !== 'student') return;
    const S = loadState();
    if (S === memState) return;
    if (!S.finishedAt) { S.finishedAt = Date.now(); saveState(S); }
    enqueue(null, true);
    emit('finish');
  }

  // active time: counted in 15-second steps while the page is visible and the student did something lately
  let lastInput = Date.now();
  function tick() {
    if (mode !== 'student' || document.hidden || Date.now() - lastInput > 120000) return;
    const S = loadState();
    if (S === memState) return;
    S.activeSec = num(S.activeSec) + 15;
    saveState(S);
  }

  // ---------------------------------------------------------------- UI helpers
  const $ = function (id) { return document.getElementById(id); };
  const ltr = function (s) { return '<bdi dir="ltr">' + esc(String(s)) + '</bdi>'; };
  function syncInfo() {
    if (PREVIEW) return { cls: 'off', text: 'לא נשלח' };
    if (mode !== 'student') return { cls: 'off', text: '' };
    if (!CFG.endpoint) return { cls: 'wait', text: 'נשמר במכשיר', title: 'הגיליון עדיין לא חובר. העבודה שמורה במכשיר ותישלח כשיחובר.' };
    const n = pending();
    if (sending && n) return { cls: 'wait', text: 'שולח...' };
    if (n) return { cls: 'wait', text: 'ממתין לשליחה', title: 'העבודה שמורה במכשיר ותישלח כשיהיה חיבור.' };
    return { cls: 'ok', text: 'נשמר ונשלח ✓' };
  }

  // ---------------------------------------------------------------- the header chip
  function renderChip() {
    const host = $('track-chip');
    if (!host) return;
    host.classList.add('trk-host');
    if (PREVIEW) {
      host.innerHTML = '<button type="button" class="trk-chip trk-preview" data-trk="panel" title="שום דבר לא נשלח בתצוגה הזאת">👁 תצוגת מורה</button>';
      return;
    }
    if (mode !== 'student') {
      host.innerHTML = '<div class="trk-chip trk-guest" role="status"><span class="trk-guest-t">⚠ לא מזוהה - העבודה לא מתועדת</span>'
        + '<button type="button" class="trk-guest-btn" data-trk="signin">הזדהות</button></div>';
      return;
    }
    const S = loadState();
    const sm = summary();
    const sy = syncInfo();
    host.innerHTML = '<button type="button" class="trk-chip trk-student' + (S.finishedAt ? ' trk-done' : '') + '" data-trk="panel" aria-haspopup="dialog" title="ההתקדמות שלי והגשה למורה">'
      + '<span class="trk-avatar" aria-hidden="true">' + esc((S.name || '?').charAt(0)) + '</span>'
      + '<span class="trk-who"><span class="trk-name">' + esc(S.name) + '</span>'
      + '<span class="trk-line"><span class="trk-score">' + ltr(sm.score) + ' נק\'</span>'
      + '<span class="trk-sync trk-' + sy.cls + '"' + (sy.title ? ' title="' + esc(sy.title) + '"' : '') + '><i aria-hidden="true"></i>' + esc(sy.text) + '</span></span></span></button>';
  }

  // ---------------------------------------------------------------- dialogs (sign-in and panel)
  let overlay = null, box = null, lastFocus = null, panelOpen = false, dialogKind = '';
  function ensureOverlay() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.className = 'trk-overlay';
    overlay.hidden = true;
    overlay.innerHTML = '<div class="trk-dialog" role="dialog" aria-modal="true" aria-labelledby="trk-title" tabindex="-1"></div>';
    document.body.appendChild(overlay);
    box = overlay.firstChild;
    overlay.addEventListener('mousedown', function (e) { if (e.target === overlay && dialogKind === 'panel') closeDialog(); });
    // Escape and Tab are handled on the document: the focused button may have been redrawn away
    document.addEventListener('keydown', function (e) { if (overlay && !overlay.hidden) onDialogKey(e); }, true);
    overlay.addEventListener('click', onDialogClick);
    overlay.addEventListener('submit', function (e) { e.preventDefault(); submitSignIn(); });
  }
  function setInert(on) {
    Array.prototype.forEach.call(document.body.children, function (el) {
      if (el === overlay || el.tagName === 'SCRIPT') return;
      if (on) { if (!el.hasAttribute('inert')) { el.setAttribute('inert', ''); el.dataset.trkInert = '1'; } }
      else if (el.dataset.trkInert) { el.removeAttribute('inert'); delete el.dataset.trkInert; }
    });
    document.documentElement.classList.toggle('trk-locked', on);
  }
  function openDialog(kind) {
    ensureOverlay();
    if (overlay.hidden) lastFocus = document.activeElement;
    dialogKind = kind;
    panelOpen = kind === 'panel';
    box.className = 'trk-dialog trk-' + kind;
    overlay.hidden = false;
    setInert(true);
  }
  function closeDialog() {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    panelOpen = false;
    armedSignOut = false;                 // closing the panel cancels a half-done sign-out
    dialogKind = '';
    setInert(false);
    const back = lastFocus && document.body.contains(lastFocus) ? lastFocus : document.querySelector('#track-chip button');
    if (back && back.focus) { try { back.focus({ preventScroll: true }); } catch (e) { back.focus(); } }
  }
  function focusables() {
    return Array.prototype.filter.call(box.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'),
      function (el) { return el.offsetParent !== null || el === document.activeElement; });
  }
  function onDialogKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      if (dialogKind === 'signin' && mode === 'ask') asGuest();
      closeDialog();
      return;
    }
    if (e.key !== 'Tab') return;
    const f = focusables();
    if (!f.length) { e.preventDefault(); return; }
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !box.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !box.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
  }
  // keep the focus inside while the dialog is open (a click on the page behind cannot move it: it is inert)
  document.addEventListener('focusin', function (e) {
    if (overlay && !overlay.hidden && !box.contains(e.target)) { const f = focusables(); (f[0] || box).focus(); }
  });

  // ---- sign-in ----
  function prefill() {
    let name = cleanName(QS.get('n') || ''), phone = '';
    let keys = [];
    try { keys = Object.keys(global.localStorage).filter(function (k) { return /\.state\.v1$/.test(k) && k !== KEY.state; }); } catch (e) { /* storage blocked */ }
    // a student who signed out here ("זה לא אני") is not offered to the next one: not the name, not the phone
    const gone = shelvedNames();
    keys.forEach(function (k) {
      const o = store.get(k, null);
      if (!o || !o.name || gone.indexOf(normName(o.name)) >= 0) return;
      if (!name) { name = cleanName(o.name); if (!phone && o.phone) phone = String(o.phone); }
    });
    return { name: name, phone: phone };
  }
  function prettyPhone(p) { return /^05\d{8}$/.test(p) ? p.slice(0, 3) + '-' + p.slice(3) : p; }

  function openSignIn() {
    if (PREVIEW) return;
    const pre = prefill();
    const first = pre.name.split(' ')[0] || '', last = pre.name.split(' ').slice(1).join(' ');
    openDialog('signin');
    box.innerHTML = '<form class="trk-form" novalidate>'
      + '<div class="trk-head"><span class="trk-badge" aria-hidden="true">👋</span><div><h2 id="trk-title">לפני שמתחילים - מי אתם?</h2>'
      + '<p class="trk-lead">השאלות שתפתרו בלימוד ובסדנה נשמרות ונשלחות למורה בשם הזה.</p></div></div>'
      + (pre.name ? '<p class="trk-pre">מילאנו את הפרטים מפעילות קודמת במכשיר הזה. בדקו שזה אתם.</p>' : '')
      + '<div class="trk-fields">'
      + '<label class="trk-field"><span>שם פרטי</span><input id="trk-first" class="input-box" type="text" autocomplete="given-name" maxlength="30" value="' + esc(first) + '"></label>'
      + '<label class="trk-field"><span>שם משפחה</span><input id="trk-last" class="input-box" type="text" autocomplete="family-name" maxlength="30" value="' + esc(last) + '"></label>'
      + (CFG.askPhone ? '<label class="trk-field trk-wide"><span>טלפון נייד</span><input id="trk-phone" class="input-box" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" placeholder="050-0000000" maxlength="20" value="' + esc(prettyPhone(pre.phone)) + '"></label>' : '')
      + '</div>'
      + '<p class="trk-err" id="trk-err" role="alert"></p>'
      + '<button type="submit" class="btn btn-primary trk-go">כניסה ושמירת העבודה</button>'
      + (CFG.askPhone ? '<p class="trk-small">הטלפון נשלח למורה בלבד.</p>' : '')
      + '<div class="trk-guest-row"><button type="button" class="trk-link" data-trk="guest">המשך בלי הזדהות</button>'
      + '<span class="trk-small">העבודה לא תתועד, וגם לא תיזקף אם תזדהו אחר כך.</span></div>'
      + '</form>';
    const target = [$('trk-first'), $('trk-last'), $('trk-phone')].filter(function (el) { return el && !el.value; })[0] || box.querySelector('.trk-go');
    global.setTimeout(function () { if (target && !overlay.hidden) target.focus(); }, 30);
  }
  function submitSignIn() {
    const res = validateSignIn($('trk-first').value, $('trk-last').value, $('trk-phone') ? $('trk-phone').value : '', !!CFG.askPhone);
    const err = $('trk-err');
    box.querySelectorAll('.trk-field input').forEach(function (el) { el.removeAttribute('aria-invalid'); });
    if (res.error) {
      err.textContent = res.error;
      const bad = $('trk-' + res.field);
      if (bad) { bad.setAttribute('aria-invalid', 'true'); bad.focus(); }
      return;
    }
    signIn(res.name, res.phone);
    closeDialog();
  }

  // ---- the student panel ----
  function openPanel() {
    if (mode !== 'student' && !PREVIEW) { openSignIn(); return; }
    armedSignOut = false;
    openDialog('panel');
    renderPanel();
    global.setTimeout(function () { const c = box.querySelector('[data-trk="close"]'); if (c && !overlay.hidden) c.focus(); }, 30);
  }
  function bar(earned, max) {
    const p = max ? Math.max(0, Math.min(100, Math.round(100 * earned / max))) : 0;
    return '<span class="trk-bar" aria-hidden="true"><i style="width:' + p + '%"></i></span>';
  }
  function renderPanel() {
    if (!box || !panelOpen) return;
    const S = loadState();
    const sm = summary();
    const sy = syncInfo();
    const active = document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute('data-trk') : null;
    const rows = GROUPS.map(function (g) {
      const x = sm.groups[g.id];
      const free = g.id === 'free';
      const pts = free ? (x.done ? ltr(x.earned + ' / ' + x.max) + ' נק\'' : '-') : ltr(x.earned + ' / ' + x.max) + ' נק\'';
      const unit = g.id.indexOf('learn') === 0 ? ' שאלות' : ' סעיפים';
      const cnt = free ? (x.done ? ltr(x.done) + ' שאלות' : 'עוד לא תרגלתם') : ltr(x.done + ' / ' + x.total) + unit;
      return '<li class="trk-g' + (free ? ' trk-free' : '') + '"><div class="trk-g-top"><span class="trk-g-name">' + esc(g.titleHe) + '</span>'
        + '<span class="trk-g-pts">' + pts + '</span></div>'
        + bar(x.earned, x.max)
        + '<div class="trk-g-sub"><span>' + cnt + '</span>'
        + (x.optionalEarned ? '<span>כולל ' + ltr(x.optionalEarned) + ' נק\' רשות</span>' : '')
        + (free ? '<span>לא נכלל בציון</span>' : '') + '</div></li>';
    }).join('');
    let foot = '';
    if (PREVIEW) {
      foot = '<p class="trk-note">תצוגת מורה: אין הזדהות ושום דבר לא נשלח. כך נראה הפאנל של תלמיד.</p>';
    } else {
      foot = '<div class="trk-sync-line trk-' + sy.cls + '"><i aria-hidden="true"></i><span>' + esc(sy.text) + '</span>'
        + (sy.cls === 'wait' && CFG.endpoint ? '<button type="button" class="trk-link" data-trk="resend">שליחה עכשיו</button>' : '') + '</div>'
        + (sy.cls === 'wait' && CFG.endpoint && failures >= 3
          ? '<p class="trk-note trk-offline">אין כרגע חיבור לגיליון של המורה. העבודה שמורה בדפדפן הזה ותישלח לבד כשהחיבור יחזור. עד אז אל תמחקו את נתוני הגלישה.</p>' : '')
        + (S.finishedAt
          ? '<p class="trk-submitted">✓ סימנתם שסיימתם, והמורה רואה "הוגש". אפשר להמשיך לעבוד: הציון יתעדכן גם אצלו.</p>'
          : '<button type="button" class="btn btn-primary trk-finish" data-trk="finish">סיימתי - שליחה למורה</button>')
        + '<p class="trk-small trk-code">קוד הגשה: ' + ltr(String(S.attemptId).slice(-6).toUpperCase()) + ' · ניסיון מספר ' + ltr(S.attemptNo || 1) + '</p>'
        + '<button type="button" class="trk-link trk-other" data-trk="signout">זה לא אני - החלפת תלמיד</button>';
    }
    box.innerHTML = '<div class="trk-head trk-panel-head"><div><h2 id="trk-title">' + (PREVIEW ? 'תצוגת מורה' : esc(S.name)) + '</h2>'
      + '<div class="trk-total"><b>' + ltr(sm.score) + '</b> נקודות עד עכשיו</div>'
      + '<div class="trk-total-note">הנקודות נצברות. באתר יש יותר תרגילים ממה שצריך לפתור, ולכן אין כאן ציון באחוזים: רואים כמה עשיתם בכל חלק.</div></div>'
      + '<button type="button" class="btn btn-sm trk-close" data-trk="close" aria-label="סגירה">✕</button></div>'
      + '<ul class="trk-groups">' + rows + '</ul>'
      + '<p class="trk-counts">תשובות שגויות: ' + ltr(sm.wrong) + ' · רמזים שנפתחו: ' + ltr(sm.hints) + (sm.revealed ? ' · פתרונות שנחשפו: ' + ltr(sm.revealed) : '') + '</p>'
      + (sm.weak.length ? '<p class="trk-weak">כדאי לחזק: ' + sm.weak.map(esc).join(', ') + '</p>' : '')
      + '<div class="trk-rule"><b>איך נקבע הניקוד</b><span>תשובה נכונה בניסיון הראשון ובלי רמז: כל הנקודות.</span>'
      + '<span>כל תשובה שגויה וכל רמז מורידים נקודה, ופריט שנפתר שווה לפחות נקודה; הצגת הפתרון לפני שפתרתם: 0.</span></div>'
      + foot;
    if (armedSignOut) armSignOut(box.querySelector('[data-trk="signout"]'));     // a redraw keeps the question that was asked
    if (active) { const el = box.querySelector('[data-trk="' + active + '"]') || box.querySelector('[data-trk="close"]'); if (el) el.focus(); }
  }

  let armedSignOut = false;
  /** The sign-out button after its first click: it asks once more (and says what happens to unsent work). */
  function armSignOut(el) {
    if (!el) return;
    const n = pending();
    el.textContent = 'בטוח? לחיצה נוספת תנתק את ' + loadState().name + ' מהמכשיר הזה'
      + (n && CFG.endpoint ? ' (העבודה שעוד לא נשלחה תישלח מהמכשיר הזה בשמכם כשיהיה חיבור)' : '');
    el.classList.add('trk-armed');
  }
  function onDialogClick(e) {
    const el = e.target.closest('[data-trk]');
    if (!el) return;
    const act = el.getAttribute('data-trk');
    if (act === 'guest') { asGuest(); closeDialog(); }
    else if (act === 'close') closeDialog();
    else if (act === 'finish') { finishAttempt(); flush(); }
    else if (act === 'resend') { failures = 0; flush(); }
    else if (act === 'signout') {
      if (!armedSignOut) { armedSignOut = true; armSignOut(el); return; }
      armedSignOut = false;
      signOut();
      openSignIn();
    }
  }

  // ---------------------------------------------------------------- other tabs, page life
  global.addEventListener('storage', function (e) {
    if (e.key === KEY.state) {
      const s = store.get(KEY.state, null);
      if (PREVIEW) return;
      if (s && s.name) {
        if (s.attemptId !== myAttempt) { myAttempt = s.attemptId; mode = 'student'; memState = newState('', '', 1, Date.now(), 'local'); if (overlay && !overlay.hidden && dialogKind === 'signin') closeDialog(); emit('signin'); }
        else emit('score');
      } else if (mode === 'student') {
        myAttempt = ''; mode = 'ask'; memState = newState('', '', 1, Date.now(), 'local'); emit('signout'); openSignIn();
      }
    } else if (e.key === KEY.queue) renderChip();
    else if (e.key === KEY.catalog) { savedCatalog = store.get(KEY.catalog, {}) || {}; }
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden' && pending()) flush(true);
    else if (document.visibilityState === 'visible' && pending()) flush();
  });
  global.addEventListener('pagehide', function () { if (pending()) flush(true); });
  global.addEventListener('online', function () { failures = 0; flush(); });
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (t) { document.addEventListener(t, function () { lastInput = Date.now(); }, { passive: true, capture: true }); });
  global.setInterval(tick, 15000);
  document.addEventListener('click', function (e) {
    const el = e.target.closest && e.target.closest('#track-chip [data-trk]');
    if (!el) return;
    const act = el.getAttribute('data-trk');
    if (act === 'panel') openPanel();
    else if (act === 'signin') openSignIn();
  });

  // ---------------------------------------------------------------- the API
  const api = {
    declare: function (list) {
      (Array.isArray(list) ? list : [list]).forEach(function (raw) { const it = normItem(raw); if (it && it.group !== 'free') sessionDecl[it.id] = it; });
      // the saved catalogue: groups declared in this visit replace what an earlier visit saved
      const fresh = store.get(KEY.catalog, {}) || {};
      savedCatalog = effectiveItems(sessionDecl, fresh);
      store.set(KEY.catalog, savedCatalog);
      global.clearTimeout(declareTimer);
      declareTimer = global.setTimeout(function () { refreshRowIfChanged(); emit('declare'); }, 0);
    },
    get: tracker.get,
    wrong: tracker.wrong,
    hint: tracker.hint,
    solved: tracker.solved,
    revealed: tracker.revealed,
    free: tracker.free,
    student: function () { if (mode !== 'student') return null; const S = loadState(); return S === memState ? null : { name: S.name, phone: S.phone || '' }; },
    preview: PREVIEW,
    onChange: function (fn) {
      if (typeof fn !== 'function') return function () {};
      listeners.push(fn);
      return function () { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
    },
    summary: summary,
    // beyond the contract
    mode: function () { return mode === 'ask' ? 'guest' : mode; },
    sync: function () { failures = 0; return flush(); },
    pending: pending,
    items: function () { const all = items(); return Object.keys(all).map(function (id) { return Object.assign({}, all[id]); }); },
    openPanel: openPanel,
    openSignIn: openSignIn,
    GROUPS: GROUPS,
    core: core
  };
  global.BjtTrack = api;

  // ---------------------------------------------------------------- start
  function start() {
    if (PREVIEW) { mode = 'preview'; renderChip(); return; }
    const S = store.get(KEY.state, null);
    if (S && S.v === 1 && S.name && S.attemptId) {
      mode = 'student';
      myAttempt = S.attemptId;
      reconcile();
      renderChip();
      if (pending()) schedule(300);
      return;
    }
    if (sess.get(KEY.guest) === '1') { mode = 'guest'; renderChip(); return; }
    mode = 'ask';
    renderChip();
    openSignIn();
  }
  // deferred script: the header exists already; the state is ready before the tabs mount and declare
  start();
})(typeof window !== 'undefined' ? window : globalThis);
