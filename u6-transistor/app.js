/**
 * app.js - BjtApp: the shell of the U6 transistor lab.
 * Tabs, theme, the formula drawer with its small calculators, the home cards, and the small API the
 * three tab modules use (the same shell as the diode site; see ../u5-diode/tools/BUILD_NOTES.md, section 8):
 *
 *   BjtApp.register(name, { mount(root), show(payload), redraw() })
 *   BjtApp.go(tab, payload)      BjtApp.theme()      BjtApp.store.get/set      BjtApp.setBadge(id, text)
 */
(function (global) {
  'use strict';

  const E = global.BjtEngine;
  const C = global.BjtContent;
  const $ = (id) => document.getElementById(id);
  const TABS = ['home', 'learn', 'lab', 'workshop'];
  const PREFIX = 'u6-transistor:';

  const modules = {};        // name -> module
  const mounted = {};        // name -> true once mount() ran
  let activeTab = 'home';
  let ready = false;
  let pending = null;        // a go() that arrived before the page was ready

  // ---- storage that never throws (private mode, file://, blocked cookies) ----
  const store = {
    get: function (key, fallback) {
      try {
        const raw = global.localStorage.getItem(PREFIX + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (_) { return fallback; }
    },
    set: function (key, value) {
      try { global.localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (_) { /* nothing to do */ }
    }
  };

  function theme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  const lastPayload = {};    // tab -> the payload of its latest go(), for a module that registers late

  function register(name, mod) {
    modules[name] = mod;
    if (ready && activeTab === name) showModule(name, lastPayload[name]);
  }

  function showModule(name, payload) {
    const mod = modules[name];
    const root = $(name + '-root');
    if (!mod || !root) return;
    try {
      if (!mounted[name]) { mounted[name] = true; if (mod.mount) mod.mount(root); }
      if (mod.show) mod.show(payload);
    } catch (err) {
      if (global.console) global.console.error('[' + name + ']', err);
    }
  }

  function redrawActive() {
    const mod = modules[activeTab];
    if (mod && mounted[activeTab] && mod.redraw) {
      try { mod.redraw(); } catch (err) { if (global.console) global.console.error(err); }
    }
  }

  function go(tab, payload) {
    if (TABS.indexOf(tab) < 0) tab = 'home';
    if (!ready) { pending = { tab: tab, payload: payload }; return; }
    activeTab = tab;
    document.querySelectorAll('.nav-btn[data-tab]').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    document.querySelectorAll('.tab-panel').forEach(function (p) {
      p.classList.toggle('active', p.id === 'tab-' + tab);
    });
    lastPayload[tab] = payload;
    if (tab !== 'home') showModule(tab, payload);
    try {
      const hash = tab === 'home' ? '' : '#' + tab + (payload && payload.station ? '/' + payload.station : '');
      global.history.replaceState(null, '', global.location.pathname + global.location.search + hash);
    } catch (_) { /* file:// in some browsers */ }
    try { global.scrollTo({ top: 0, behavior: 'smooth' }); } catch (_) { global.scrollTo(0, 0); }
    global.requestAnimationFrame(redrawActive);
    global.setTimeout(redrawActive, 40);
  }

  function setBadge(id, text) {
    const el = $('home-badge-' + id);
    if (el) el.textContent = text;
  }

  // ---------------------------------------------------------------------------------------------
  // Header, theme, drawer
  // ---------------------------------------------------------------------------------------------
  function initHeader() {
    document.querySelectorAll('.nav-btn[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () { go(btn.dataset.tab); });
    });
    const brand = $('brand-home-trigger');
    brand.addEventListener('click', function () { go('home'); });
    brand.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go('home'); }
    });

    const themeBtn = $('btn-toggle-theme');
    const applyTheme = function (next) {
      document.documentElement.setAttribute('data-theme', next);
      themeBtn.innerHTML = next === 'light'
        ? '🌙 <span class="lbl-long">מצב כהה</span><span class="lbl-short">כהה</span>'
        : '☀️ <span class="lbl-long">מצב כיתה</span><span class="lbl-short">בהיר</span>';
    };
    applyTheme(store.get('theme', 'light') === 'dark' ? 'dark' : 'light');
    themeBtn.addEventListener('click', function () {
      const next = theme() === 'light' ? 'dark' : 'light';
      applyTheme(next);
      store.set('theme', next);
      redrawActive();
    });

    const open = function () { $('formula-drawer').classList.add('open'); $('drawer-backdrop').classList.add('open'); };
    const close = function () { $('formula-drawer').classList.remove('open'); $('drawer-backdrop').classList.remove('open'); };
    $('btn-open-formulas').addEventListener('click', open);
    $('btn-close-formulas').addEventListener('click', close);
    $('drawer-backdrop').addEventListener('click', close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });

    let timer = null;
    global.addEventListener('resize', function () {
      global.clearTimeout(timer);
      timer = global.setTimeout(redrawActive, 120);
    });
  }

  function initHome() {
    document.querySelectorAll('.home-card[data-launch-tab]').forEach(function (card) {
      card.addEventListener('click', function () { go(card.dataset.launchTab); });
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(card.dataset.launchTab); }
      });
    });
    document.querySelectorAll('.home-chip[data-home-go]').forEach(function (chip) {
      chip.addEventListener('click', function (e) {
        e.stopPropagation();
        const d = chip.dataset, payload = {};
        if (d.station) payload.station = d.station;
        if (d.mode) payload.mode = d.mode;
        if (d.model) payload.model = d.model;
        if (d.view) payload.view = d.view;
        go(d.homeGo, payload);
      });
    });
    document.querySelectorAll('[data-cover-go]').forEach(function (b) {
      b.addEventListener('click', function () { go(b.dataset.coverGo); });
    });
    // the drawings of the home screen
    const V = global.BjtVisuals, c = { VCC_V: 9, RB_ohm: 166e3, RC_ohm: 1000, beta: 100 };
    const viz = {
      cover: function () { return V.fromCfg(c, { show: ['IB', 'IC', 'VCE'], live: true, loop: 'both' }); },
      learn: function () { return V.inside('active'); },
      lab: function () { return V.graphOf(c, { vMax: 11, iMax: 11 }); },
      workshop: function () { return V.fromCfg({ VCC_V: 9, VLED_V: 2, RC_ohm: 680, Vi_V: 5, RB_ohm: 22e3, beta: 100 }, { vo: true, ask: ['IC'], live: true }); }
    };
    document.querySelectorAll('[data-viz]').forEach(function (el) { el.innerHTML = viz[el.dataset.viz](); });
    homeArt();
    renderHomeRoute();
    renderGreeting();
    if (global.BjtTrack && typeof global.BjtTrack.onChange === 'function') {
      global.BjtTrack.onChange(renderGreeting);
    }
  }

  // The illustrations of the home screen. The drawings stay until an illustration has loaded, so a
  // missing file changes nothing.
  function homeArt() {
    const load = global.BjtVisuals.loadArt;
    load('cover', function (im) {
      const old = document.querySelector('.u6-cover-art'), cover = old.parentNode, scrim = document.createElement('div');
      im.className = 'u5-cover-art';
      scrim.className = 'u5-cover-scrim';
      cover.replaceChild(im, old);
      cover.insertBefore(scrim, im.nextSibling);
      cover.classList.remove('u6-cover');
    });
    const cards = { learn: 'st-tap', lab: 'lab-bench', workshop: 'ws-notebook' };
    Object.keys(cards).forEach(function (k) {
      load(cards[k], function (im) {
        const box = document.querySelector('.u6-card-viz[data-viz="' + k + '"]'), card = box.parentNode, media = document.createElement('div');
        media.className = 'u5-card-media';
        media.appendChild(im);
        box.remove();
        card.insertBefore(media, card.firstChild);
      });
    });
  }

  // The eight learning stations as a route on the home screen.
  function renderHomeRoute() {
    const host = $('home-route'), track = $('home-route-track');
    const list = C && C.LEARN_STATIONS;
    if (!host || !track || !list || !list.length) return;
    track.innerHTML = list.map(function (st, i) {
      return '<button type="button" class="u5-stop' + (st.optional ? ' is-optional' : '') + '" data-station="' + st.id + '">'
        + '<span class="u5-stop-art">' + st.thumb(global.BjtVisuals) + '</span>'
        + '<span class="u5-stop-num" dir="ltr">' + (i + 1) + '</span>'
        + '<span class="u5-stop-name">' + E.escapeHtml(st.shortHe) + '</span>'
        + '<span class="u5-stop-meet">מפגש <bdi dir="ltr">' + st.meeting + '</bdi></span>'
        + '</button>';
    }).join('');
    track.querySelectorAll('.u5-stop').forEach(function (b) {
      b.addEventListener('click', function () { go('learn', { station: b.dataset.station }); });
    });
    track.querySelectorAll('.u5-stop-art').forEach(function (el, i) {
      global.BjtVisuals.loadArt(list[i].img, function (im) { el.replaceChildren(im); });
    });
    host.hidden = false;
  }

  // "Hello <name>" and the score so far on the cover, when a student is signed in.
  function renderGreeting() {
    const el = $('home-greet'), T = global.BjtTrack;
    if (!el) return;
    let st = null, sum = null;
    try { st = T && T.student && T.student(); sum = st && T.summary && T.summary(); } catch (_) { st = null; }
    if (!st || !st.name) { el.hidden = true; el.innerHTML = ''; return; }
    const first = String(st.name).trim().split(/\s+/)[0];
    let html = '<span class="u5-greet-name">שלום, ' + E.escapeHtml(first) + '</span>';
    if (sum && isFinite(sum.score)) {
      html += '<span class="u5-greet-score">' + (sum.score > 0
        ? 'צברתם <b dir="ltr">' + sum.score + '</b> נקודות עד עכשיו'
        : 'העבודה שלכם נשמרת ונשלחת למורה') + '</span>';
    }
    el.innerHTML = html;
    el.hidden = false;
  }

  // ---------------------------------------------------------------------------------------------
  // The formula sheet
  // ---------------------------------------------------------------------------------------------
  function renderFormulaSheet() {
    const host = $('formula-tables-host');
    if (!host || !C) return;
    host.innerHTML = C.FORMULA_SHEET.map(function (sec) {
      let html = '<div class="card" style="margin-bottom:0.85rem;"><h3 style="margin-top:0; font-size:0.98rem; color:var(--accent);">' + sec.titleHe + '</h3>';
      if (sec.compare) {
        html += '<div class="u5-table-scroll"><table class="formula-table u5-compare"><thead><tr>' +
          sec.compare[0].map(function (h, i) { return '<th class="u5-col-' + i + '">' + h + '</th>'; }).join('') + '</tr></thead><tbody>' +
          sec.compare.slice(1).map(function (row) {
            return '<tr>' + row.map(function (cell, i) { return i === 0 ? '<th scope="row">' + cell + '</th>' : '<td>' + cell + '</td>'; }).join('') + '</tr>';
          }).join('') + '</tbody></table></div>';
      }
      if (sec.rows) {
        html += '<div class="u5-table-scroll"><table class="formula-table"><thead><tr><th>הנוסחה</th><th>מה היא אומרת</th><th>מתי משתמשים בה</th></tr></thead><tbody>' +
          sec.rows.map(function (r) {
            return '<tr><td class="math-cell" dir="ltr">' + E.escapeHtml(r.f) + '</td><td>' + r.what + '</td><td>' + r.when + '</td></tr>';
          }).join('') + '</tbody></table></div>';
      }
      if (sec.stepsHe) html += '<ol class="u5-steps">' + sec.stepsHe.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ol>';
      if (sec.bulletsHe) html += '<ul class="u5-bullets">' + sec.bulletsHe.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ul>';
      if (sec.noteHe) html += '<p class="u5-note">' + sec.noteHe + '</p>';
      return html + '</div>';
    }).join('');
  }

  // ---------------------------------------------------------------------------------------------
  // Three small calculators (all numbers from the engine)
  // ---------------------------------------------------------------------------------------------
  function numInput(id, value, step) {
    return '<input id="' + id + '" class="input-box ltr-input" type="number" step="' + (step || 'any') + '" value="' + value + '">';
  }
  function row(labelLtr, inner) {
    return '<div class="input-combo" style="margin-bottom:0.35rem;"><span class="ltr-inline u5-calc-label" dir="ltr">' + labelLtr + '</span>' + inner + '</div>';
  }

  function initCalculators() {
    const host = $('aux-calc-host');
    if (!host) return;
    const card = function (title, rows, res) { return '<div class="card"><strong style="display:block; margin-bottom:0.45rem;">' + title + '</strong>' + rows + '<div id="' + res + '" class="math-block" dir="ltr"></div></div>'; };
    host.innerHTML =
      card('1. נקודת עבודה', row('VCC [V]', numInput('cq-v', 9)) + row('RB [kΩ]', numInput('cq-rb', 166)) + row('RC [kΩ]', numInput('cq-rc', 1)) + row('β', numInput('cq-b', 100)), 'cq-out') +
      card('2. נגדים לנקודה רצויה', row('VCC [V]', numInput('cd-v', 12)) + row('VCE [V]', numInput('cd-vce', 5)) + row('IC [mA]', numInput('cd-i', 2)) + row('β', numInput('cd-b', 100)), 'cd-out') +
      card('3. מתג לנורית', row('VCC [V]', numInput('cs-v', 9)) + row('VLED [V]', numInput('cs-l', 2, 0.1)) + row('R [Ω]', numInput('cs-r', 680)) + row('Vi [V]', numInput('cs-vi', 5)) + row('β', numInput('cs-b', 100)), 'cs-out');
    const val = function (id) { return Number($(id).value); };
    const all = function (ids) { return ids.every(function (id) { return val(id) > 0; }); };
    const update = function () {
      let t = '-';
      if (all(['cq-v', 'cq-rb', 'cq-rc', 'cq-b'])) {
        const s = E.solve({ VCC_V: val('cq-v'), RB_ohm: val('cq-rb') * 1000, RC_ohm: val('cq-rc') * 1000, beta: val('cq-b') });
        t = 'IB = ' + E.fmtI(s.IB_mA) + '\nIC = ' + E.fmtI(s.IC_mA) + '\nVCE = ' + E.fmtV(s.VCE_V) + '   (' + s.stateNum + ')';
      }
      $('cq-out').textContent = t;
      t = '-';
      if (all(['cd-v', 'cd-vce', 'cd-i', 'cd-b']) && val('cd-vce') < val('cd-v') && val('cd-v') > 0.7) {
        const c = { VCC_V: val('cd-v'), VCE_V: val('cd-vce'), IC_mA: val('cd-i'), IB_mA: val('cd-i') / val('cd-b'), RB_ohm: 1, RC_ohm: 1 };
        t = 'RC = ' + E.fmtR(E.designRC(c)) + '\nRB = ' + E.fmtR(E.designRB(c));
      }
      $('cd-out').textContent = t;
      t = '-';
      if (all(['cs-v', 'cs-r', 'cs-vi', 'cs-b']) && val('cs-v') > val('cs-l') + 0.2 && val('cs-vi') > 0.7) {
        const w = E.designSwitch({ VCC_V: val('cs-v'), VLED_V: val('cs-l'), RC_ohm: val('cs-r'), Vi_V: val('cs-vi'), beta: val('cs-b') });
        t = 'IC = ' + E.fmtI(w.IC_mA) + '\nIB(min) = ' + E.fmtI(w.IBmin_mA) + '\nRB(max) = ' + E.fmtR(w.RBmax_ohm);
      }
      $('cs-out').textContent = t;
    };
    host.addEventListener('input', update);
    update();
  }

  // ---------------------------------------------------------------------------------------------
  function parseHash() {
    const h = (global.location.hash || '').replace(/^#/, '');
    if (!h) return null;
    const parts = h.split('/');
    if (TABS.indexOf(parts[0]) < 0) return null;
    const payload = {};
    if (parts[0] === 'learn' && parts[1]) payload.station = parts[1];
    if (parts[0] === 'lab' && parts[1]) payload.mode = parts[1];
    if (parts[0] === 'workshop' && parts[1]) payload.view = parts[1];
    return { tab: parts[0], payload: payload };
  }

  function init() {
    initHeader();
    initHome();
    renderFormulaSheet();
    initCalculators();
    ready = true;
    const first = pending || parseHash();
    if (first && first.tab !== 'home') go(first.tab, first.payload);
  }

  global.BjtApp = { register: register, go: go, theme: theme, store: store, setBadge: setBadge };

  // The scripts are deferred: they run in order before DOMContentLoaded, so the tab modules have
  // registered by the time init runs.
  if (document.readyState === 'complete') init();
  else document.addEventListener('DOMContentLoaded', init);
})(window);
