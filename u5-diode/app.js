/**
 * app.js - DiodeApp: the shell of the U5 diode lab.
 * Tabs, theme, the formula drawer with its small calculators, the home cards, and the small API the
 * three tab modules use (see tools/BUILD_NOTES.md, section 8):
 *
 *   DiodeApp.register(name, { mount(root), show(payload), redraw() })
 *   DiodeApp.go(tab, payload)      DiodeApp.theme()      DiodeApp.store.get/set      DiodeApp.setBadge(id, text)
 */
(function (global) {
  'use strict';

  const E = global.DiodeEngine;
  const C = global.DiodeContent;
  const $ = (id) => document.getElementById(id);
  const TABS = ['home', 'learn', 'lab', 'workshop'];
  const PREFIX = 'u5-diode:';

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
    renderHomeRoute();
    renderGreeting();
    if (global.DiodeTrack && typeof global.DiodeTrack.onChange === 'function') {
      global.DiodeTrack.onChange(renderGreeting);
    }
  }

  // The eight learning stations as an illustrated route on the home screen.
  function renderHomeRoute() {
    const host = $('home-route'), track = $('home-route-track');
    const list = C && C.LEARN_STATIONS;
    if (!host || !track || !list || !list.length) return;
    track.innerHTML = list.map(function (st, i) {
      return '<button type="button" class="u5-stop' + (st.optional ? ' is-optional' : '') + '" data-station="' + st.id + '">'
        + '<span class="u5-stop-art"><img src="img/' + st.img + '.webp" alt="" loading="lazy" decoding="async"></span>'
        + '<span class="u5-stop-num" dir="ltr">' + (i + 1) + '</span>'
        + '<span class="u5-stop-name">' + E.escapeHtml(st.shortHe) + '</span>'
        + '<span class="u5-stop-meet">מפגש <bdi dir="ltr">' + st.meeting + '</bdi></span>'
        + '</button>';
    }).join('');
    track.querySelectorAll('img').forEach(function (img) {
      img.addEventListener('error', function () { img.parentNode.classList.add('no-art'); img.remove(); });
    });
    track.querySelectorAll('.u5-stop').forEach(function (b) {
      b.addEventListener('click', function () { go('learn', { station: b.dataset.station }); });
    });
    host.hidden = false;
  }

  // "Hello <name>" and the score so far on the cover, when a student is signed in.
  function renderGreeting() {
    const el = $('home-greet'), T = global.DiodeTrack;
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
  function unitSelect(id, sel) {
    return '<select id="' + id + '" class="select-box" dir="ltr">' + ['Ω', 'kΩ'].map(function (u) {
      return '<option value="' + u + '"' + (u === sel ? ' selected' : '') + '>' + u + '</option>';
    }).join('') + '</select>';
  }
  function numInput(id, value, step) {
    return '<input id="' + id + '" class="input-box ltr-input" type="number" step="' + (step || 'any') + '" value="' + value + '">';
  }
  function row(labelLtr, inner) {
    return '<div class="input-combo" style="margin-bottom:0.35rem;"><span class="ltr-inline u5-calc-label" dir="ltr">' + labelLtr + '</span>' + inner + '</div>';
  }

  function initCalculators() {
    const host = $('aux-calc-host');
    if (!host) return;
    host.innerHTML =
      '<div class="card"><strong style="display:block; margin-bottom:0.45rem;">1. הזרם במעגל טורי, לפי המודל</strong>' +
        row('E [V]', numInput('calc-e', 10)) +
        row('R', numInput('calc-r', 1) + unitSelect('calc-ru', 'kΩ')) +
        '<div class="input-combo" style="margin-bottom:0.35rem;"><select id="calc-model" class="select-box">' +
          E.MODEL_KEYS.map(function (k) { return '<option value="' + k + '"' + (k === 'source' ? ' selected' : '') + '>' + E.MODELS[k].num + '. ' + E.MODELS[k].shortHe + '</option>'; }).join('') +
        '</select></div>' +
        '<div id="calc-vd-row">' + row('VD [V]', numInput('calc-vd', 0.7, 0.1)) + '</div>' +
        '<div id="calc-rd-row">' + row('rd [Ω]', numInput('calc-rd', 10)) + '</div>' +
        '<div id="calc-series-res" class="math-block" dir="ltr"></div></div>' +

      '<div class="card"><strong style="display:block; margin-bottom:0.45rem;">2. נגד הגבלה לנורית</strong>' +
        row('V [V]', numInput('calc-lv', 5)) +
        row('VLED [V]', numInput('calc-lvled', 2, 0.1)) +
        row('I [mA]', numInput('calc-li', 10)) +
        '<div id="calc-led-res" class="math-block" dir="ltr"></div></div>' +

      '<div class="card"><strong style="display:block; margin-bottom:0.45rem;">3. מקו עבודה נתון אל המעגל</strong>' +
        row('B: VD [V]', numInput('calc-b', 6)) +
        row('A: ID [mA]', numInput('calc-a', 12)) +
        '<div id="calc-line-res" class="math-block" dir="ltr"></div></div>';

    const val = function (id) { return Number($(id).value); };
    const update = function () {
      const model = $('calc-model').value;
      $('calc-vd-row').style.display = model === 'ideal' ? 'none' : '';
      $('calc-rd-row').style.display = model === 'sourceR' ? '' : 'none';
      $('calc-vd-row').querySelector('.u5-calc-label').textContent = model === 'sourceR' ? 'VD0 [V]' : 'VD [V]';
      const s = E.solveSeries({
        E_V: val('calc-e'), R_ohm: E.toOhms(val('calc-r'), $('calc-ru').value), model: model,
        VD_V: val('calc-vd'), VD0_V: val('calc-vd'), rd_ohm: val('calc-rd')
      });
      $('calc-series-res').textContent = s.conducting
        ? 'ID = ' + E.fmtI(s.ID_mA) + '\nVD = ' + E.fmtV(s.VD_V) + '   VR = ' + E.fmtV(s.VR_V)
        : 'ID = 0 mA   (E ≤ ' + E.cV(s.Vth_V) + ')\nVD = ' + E.fmtV(s.VD_V) + '   VR = 0 V';

      const v = val('calc-lv'), vled = val('calc-lvled'), i = val('calc-li');
      $('calc-led-res').textContent = (v > vled && i > 0)
        ? 'R = (V - VLED) / I = ' + E.fmtR(E.ledResistor({ V_V: v, VLED_V: vled, I_mA: i }))
        : 'V ≤ VLED : I = 0';

      const b = val('calc-b'), a = val('calc-a');
      $('calc-line-res').textContent = (a > 0 && b > 0)
        ? 'E = ' + E.fmtV(b) + '\nR = E / Imax = ' + E.fmtR(E.circuitFromLoadLine(b, a).R_ohm)
        : '-';
    };
    host.addEventListener('input', update);
    host.addEventListener('change', update);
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

  global.DiodeApp = { register: register, go: go, theme: theme, store: store, setBadge: setBadge };

  // The scripts are deferred: they run in order before DOMContentLoaded, so the tab modules have
  // registered by the time init runs.
  if (document.readyState === 'complete') init();
  else document.addEventListener('DOMContentLoaded', init);
})(window);
