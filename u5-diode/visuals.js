/**
 * visuals.js - DiodeVisuals: canvas drawings of unit U5 (the diode).
 *
 * Pure functions draw...(canvas, data, opts): no state between calls, every call clears and redraws.
 * The drawings follow the lesson's own figures: thin navy line work, zig-zag resistors, a battery with
 * a long and a short plate, a red current arrow I, the diode as an outlined triangle with a bar, the
 * LED with two small arrows, and "what is inside the diode" as a dashed box with the model inside.
 *
 * Colours have one meaning each (BUILD_NOTES section 5) and come from the CSS variables.
 * Text: values and Latin symbols left-to-right in the mono stack, Hebrew right-to-left in the sans
 * stack, never mixed in one fillText call. Every label is kept inside the canvas.
 */
(function (global) {
  'use strict';

  // -------------------------------------------------------------------------------------------
  // Small helpers
  // -------------------------------------------------------------------------------------------
  function eng() { return global.DiodeEngine || null; }
  function num(v, d) { const x = Number(v); return (v === null || v === undefined || v === '' || !Number.isFinite(x)) ? d : x; }
  function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function arr(v) { return Array.isArray(v) ? v.filter(Boolean) : (v ? [v] : []); }
  function hasHebrew(s) { return /[֐-׿]/.test(String(s)); }

  // Numbers on screen come from the engine's formatters (fallbacks only keep the drawing alive).
  function fmtNum(v, d) {
    const E = eng();
    if (E && E.fmtNum) return E.fmtNum(v, d === undefined ? 3 : d);
    if (!Number.isFinite(v)) return '—';
    const p = Math.pow(10, d === undefined ? 3 : d);
    return String(Math.round(v * p) / p);
  }
  function smart(v) { const E = eng(); return E && E.smart ? E.smart(v) : fmtNum(v, Math.abs(v) >= 1 ? 2 : 3); }
  function fV(v) { const E = eng(); return E && E.fmtV ? E.fmtV(v) : smart(v) + ' V'; }
  function fI(v) {
    const E = eng();
    if (E && E.fmtI) return E.fmtI(v);
    return smart(v) + ' mA';
  }
  function fR(v) {
    const E = eng();
    if (E && E.fmtR) return E.fmtR(v);
    if (!Number.isFinite(v)) return '∞';
    return Math.abs(v) >= 1000 ? fmtNum(v / 1000, 2) + ' kΩ' : fmtNum(v, 1) + ' Ω';
  }
  function cV(v) { return fV(v).replace(' ', ''); }
  function cI(v) { return fI(v).replace(' ', ''); }
  function cR(v) { return fR(v).replace(' ', ''); }
  function signedV(v) { return (v > 0 ? '+' : '') + fV(v); }

  function diodeParams(cfg) {
    const c = cfg || {};
    const E = eng();
    if (E && E.diodeParams) {
      try { const p = E.diodeParams(c); return { model: p.model, Vth: num(p.Vth_V, 0), rd: num(p.rd_ohm, 0) }; } catch (e) { /* fall through */ }
    }
    const m = c.model === 'ideal' || c.model === 'sourceR' ? c.model : 'source';
    if (m === 'ideal') return { model: m, Vth: 0, rd: 0 };
    if (m === 'source') return { model: m, Vth: num(c.VD_V, 0.7), rd: 0 };
    return { model: m, Vth: num(c.VD0_V, 0.6), rd: num(c.rd_ohm, 10) };
  }

  function realI(v) {
    const E = eng();
    if (E && E.realDiodeI_mA) return E.realDiodeI_mA(v);
    return 8.3e-6 * (Math.exp(v / 0.05) - 1);
  }

  // colour parsing: '#abc', '#aabbcc', 'rgb(...)', 'rgba(...)'
  function parseColor(c) {
    if (typeof c !== 'string') return null;
    const s = c.trim();
    let m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (m) {
      let h = m[1];
      if (h.length === 3) h = h.split('').map(function (ch) { return ch + ch; }).join('');
      const n = parseInt(h, 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    m = s.match(/^rgba?\(([^)]+)\)$/i);
    if (m) {
      const p = m[1].split(/[\s,\/]+/).filter(Boolean).slice(0, 3).map(Number);
      if (p.length === 3 && p.every(Number.isFinite)) return p;
    }
    return null;
  }
  function luminance(c) {
    const p = parseColor(c);
    if (!p) return 1;
    return (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]) / 255;
  }

  // -------------------------------------------------------------------------------------------
  // Palette and canvas
  // -------------------------------------------------------------------------------------------
  const LIGHT = {
    ink: '#1f3a5f', char: '#1e3a8a', wire: '#0d9488', src: '#ea580c', rd: '#7e22ce', line: '#dc2626',
    q: '#16a34a', b: '#6b7280', muted: '#475569', card: '#ffffff', good: '#16a34a', bad: '#dc2626',
    accent: '#0284c7', fg: '#0f172a', u5: '#d97706'
  };
  const FONT_MONO = "'JetBrains Mono', 'Cascadia Code', 'Consolas', 'Courier New', monospace";
  const FONT_SANS = "'Heebo', 'Segoe UI', 'Rubik', Arial, sans-serif";

  /** The drawing colours, read from the CSS variables of section 5 (light values as fallbacks). */
  function palette(el) {
    let cs = null;
    try { cs = global.getComputedStyle((el && el.nodeType === 1) ? el : document.documentElement); } catch (e) { cs = null; }
    function v(name, fb) {
      const s = cs ? cs.getPropertyValue(name) : '';
      return s && s.trim() ? s.trim() : fb;
    }
    const card = v('--card', LIGHT.card);
    const dark = luminance(card) < 0.45;
    const p = {
      ink: v('--c-ink', LIGHT.ink),
      char: v('--c-char', LIGHT.char),
      wire: v('--c-wire', LIGHT.wire),
      src: v('--c-src', LIGHT.src),
      rd: v('--c-rd', LIGHT.rd),
      line: v('--c-line', LIGHT.line),
      q: v('--c-q', LIGHT.q),
      b: v('--c-b', LIGHT.b),
      muted: v('--muted', LIGHT.muted),
      card: card,
      good: v('--good', LIGHT.good),
      bad: v('--bad', LIGHT.bad),
      accent: v('--accent', LIGHT.accent),
      fg: v('--fg', LIGHT.fg),
      u5: v('--u5-color', LIGHT.u5),
      fontMono: v('--font-mono', FONT_MONO),
      fontSans: v('--font-sans', FONT_SANS),
      dark: dark
    };
    p.a = p.wire;
    p.grid = dark ? 'rgba(148, 163, 184, 0.10)' : 'rgba(100, 116, 139, 0.13)';
    p.gridStrong = dark ? 'rgba(148, 163, 184, 0.26)' : 'rgba(100, 116, 139, 0.33)';
    p.box = dark ? 'rgba(203, 213, 225, 0.55)' : '#6b7280';          // the dashed "inside the diode" box
    p.off = dark ? 'rgba(203, 213, 225, 0.45)' : 'rgba(31, 58, 95, 0.42)'; // a part that carries no current
    p.ring = dark ? '#0b1120' : '#ffffff';
    p.chip = dark ? 'rgba(21, 33, 56, 0.88)' : 'rgba(255, 255, 255, 0.88)';
    return p;
  }

  /** Sizes the backing store from the CSS width and height and devicePixelRatio. Returns CSS-pixel sizes. */
  function setupCanvas(canvas, cssHeight) {
    if (!canvas.style.width) canvas.style.width = '100%';
    if (!canvas.style.display) canvas.style.display = 'block';
    let w = canvas.clientWidth;
    if (!w) w = (canvas.parentElement && canvas.parentElement.clientWidth) || 600;
    let h;
    if (cssHeight) { h = Math.round(cssHeight); canvas.style.height = h + 'px'; }
    else h = canvas.clientHeight || 260;
    const dpr = clamp(global.devicePixelRatio || 1, 1, 3);
    const bw = Math.max(1, Math.round(w * dpr)), bh = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx: ctx, w: w, h: h, dpr: dpr };
  }

  /** Height: opts.height, then data-height, then a height set by the page's CSS, then a default from the width. */
  function pickHeight(canvas, opts, defFn) {
    if (!canvas.style.width) canvas.style.width = '100%';
    if (!canvas.style.display) canvas.style.display = 'block';
    const w = canvas.clientWidth || (canvas.parentElement && canvas.parentElement.clientWidth) || 600;
    if (opts && num(opts.height, 0) > 0) return Number(opts.height);
    if (canvas.dataset && num(canvas.dataset.height, 0) > 0) return Number(canvas.dataset.height);
    if (canvas.dataset.dvAuto !== '1') {
      if (canvas.style.height) return canvas.clientHeight || defFn(w);
      // an unsized canvas keeps the aspect ratio of its backing store; anything else is a stylesheet height
      const ch = canvas.clientHeight, cw = canvas.clientWidth;
      const auto = canvas.width > 0 ? cw * canvas.height / canvas.width : 0;
      if (ch && Math.abs(ch - auto) > 1.5) return ch;
    }
    canvas.dataset.dvAuto = '1';
    return Math.round(defFn(w));
  }

  // -------------------------------------------------------------------------------------------
  // The drawing kit: one per call
  // -------------------------------------------------------------------------------------------
  function makeKit(canvas, opts, defFn) {
    const h0 = pickHeight(canvas, opts, defFn);
    const s = setupCanvas(canvas, h0);
    const pal = palette();
    const ctx = s.ctx;
    const K = { ctx: ctx, w: s.w, h: s.h, pal: pal, k0: 1, k: 1 };
    K.k0 = clamp(Math.min(s.w / 430, s.h / 235), 0.9, 1.36);
    if (opts && opts.compact) K.k0 *= 0.88;
    K.setScale = function (sc) { K.k = K.k0 * sc; K.lw = 1.9 * clamp(K.k, 0.9, 1.2); };
    K.setScale(1);
    K.fs = function (base) { return Math.max(9, Math.round(base * K.k * 10) / 10); };
    K.font = function (size, weight, sans) { return (weight || 500) + ' ' + size + 'px ' + (sans ? pal.fontSans : pal.fontMono); };
    K.tw = function (s, size, weight, sans) {
      ctx.save();
      ctx.font = K.font(size || K.fs(13), weight, sans);
      const w = ctx.measureText(String(s)).width;
      ctx.restore();
      return w;
    };
    function txt(s, x, y, o, dir) {
      o = o || {};
      s = String(s);
      const size = o.size || K.fs(13);
      ctx.save();
      ctx.font = K.font(size, o.weight || 500, o.sans);
      const tw = ctx.measureText(s).width;
      const th = size * 1.2;
      const align = o.align || 'center', base = o.base || 'middle';
      let left = align === 'left' ? x : (align === 'right' ? x - tw : x - tw / 2);
      let top = base === 'top' ? y : (base === 'bottom' ? y - th : y - th / 2);
      if (o.clamp !== false) {
        left = clamp(left, 2, Math.max(2, K.w - 2 - tw));
        top = clamp(top, 1, Math.max(1, K.h - 1 - th));
      }
      if (o.bg) {
        ctx.fillStyle = o.bg;
        roundRect(ctx, left - 3, top, tw + 6, th, 4);
        ctx.fill();
      }
      ctx.direction = dir;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = o.color || pal.ink;
      if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
      ctx.fillText(s, dir === 'rtl' ? left + tw : left, top + th / 2 + size * 0.03);
      ctx.restore();
      return { x: left, y: top, w: tw, h: th };
    }
    // with direction rtl and textAlign 'left' some engines anchor at the right; anchor explicitly
    K.text = function (s, x, y, o) { return txt(s, x, y, o, 'ltr'); };
    K.heb = function (s, x, y, o) {
      return txtRtl(s, x, y, Object.assign({ sans: true, align: 'right', weight: 500 }, o || {}));
    };
    function txtRtl(s, x, y, o) {
      s = String(s);
      const size = o.size || K.fs(13);
      ctx.save();
      ctx.font = K.font(size, o.weight, true);
      const tw = ctx.measureText(s).width;
      const th = size * 1.25;
      const align = o.align || 'right', base = o.base || 'middle';
      let left = align === 'left' ? x : (align === 'right' ? x - tw : x - tw / 2);
      let top = base === 'top' ? y : (base === 'bottom' ? y - th : y - th / 2);
      if (o.clamp !== false) {
        left = clamp(left, 2, Math.max(2, K.w - 2 - tw));
        top = clamp(top, 1, Math.max(1, K.h - 1 - th));
      }
      if (o.bg) { ctx.fillStyle = o.bg; roundRect(ctx, left - 3, top, tw + 6, th, 4); ctx.fill(); }
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = o.color || pal.ink;
      ctx.fillText(s, left + tw, top + th / 2);
      ctx.restore();
      return { x: left, y: top, w: tw, h: th };
    }
    /** Any label: Hebrew goes through the RTL helper, everything else LTR mono. */
    K.label = function (s, x, y, o) { return hasHebrew(s) ? K.heb(s, x, y, o) : K.text(s, x, y, o); };
    K.labelW = function (s, size) { return hasHebrew(s) ? K.tw(s, size, 500, true) : K.tw(s, size); };
    K.clear = function () { ctx.clearRect(0, 0, K.w, K.h); };
    return K;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.arcTo(x + w, y, x + w, y + rr, rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
    ctx.lineTo(x + rr, y + h);
    ctx.arcTo(x, y + h, x, y + h - rr, rr);
    ctx.lineTo(x, y + rr);
    ctx.arcTo(x, y, x + rr, y, rr);
    ctx.closePath();
  }

  function rgba(K, color, a) {
    let p = parseColor(color);
    if (!p) {
      // let the canvas normalise named colours
      const c = K.ctx;
      c.save(); c.fillStyle = '#000'; c.fillStyle = color; const n = c.fillStyle; c.restore();
      p = parseColor(n);
    }
    if (!p) return color;
    return 'rgba(' + p[0] + ',' + p[1] + ',' + p[2] + ',' + a + ')';
  }

  // -------------------------------------------------------------------------------------------
  // Symbols
  // -------------------------------------------------------------------------------------------
  function stroke(K, color, lw, dash) {
    const c = K.ctx;
    c.strokeStyle = color || K.pal.ink;
    c.lineWidth = lw || K.lw;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.setLineDash(dash || []);
  }

  function wire(K, pts, color, lw, dash) {
    if (!pts || pts.length < 2) return;
    const c = K.ctx;
    c.save();
    stroke(K, color, lw, dash);
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.stroke();
    c.restore();
  }

  /** Zig-zag resistor from (x1,y1) to (x2,y2): leads plus a body of six half-waves. */
  function resistor(K, x1, y1, x2, y2, o) {
    o = o || {};
    const c = K.ctx;
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
    const ux = dx / L, uy = dy / L, px = -uy, py = ux;
    const body = Math.min(o.body || 40 * K.k, L * 0.92);
    const amp = o.amp || 6.5 * K.k;
    const s0 = (L - body) / 2;
    c.save();
    stroke(K, o.color, o.lw);
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x1 + ux * s0, y1 + uy * s0);
    for (let i = 0; i < 6; i++) {
      const s = s0 + body * (2 * i + 1) / 12;
      const side = i % 2 === 0 ? 1 : -1;
      c.lineTo(x1 + ux * s + px * amp * side, y1 + uy * s + py * amp * side);
    }
    c.lineTo(x1 + ux * (s0 + body), y1 + uy * (s0 + body));
    c.lineTo(x2, y2);
    c.stroke();
    c.restore();
    return { body: body, amp: amp };
  }

  /**
   * A battery on a wire that runs along angle ang (radians) through (cx,cy). The plates are
   * perpendicular to the wire, gap g apart. longFirst: the long (+) plate is on the side the
   * wire comes from (the -ang side).
   */
  function battery(K, cx, cy, ang, o) {
    o = o || {};
    const c = K.ctx;
    const g = o.gap || 7 * K.k;
    const longH = o.long || 14 * K.k, shortH = o.short || 7.5 * K.k;
    c.save();
    c.translate(cx, cy);
    c.rotate(ang);
    stroke(K, o.color, K.lw);
    const xa = -g / 2, xb = g / 2;
    const longX = o.longFirst === false ? xb : xa;
    const shortX = o.longFirst === false ? xa : xb;
    c.beginPath();
    c.moveTo(longX, -longH); c.lineTo(longX, longH);
    c.stroke();
    c.lineWidth = K.lw * 1.75;
    c.lineCap = 'butt';
    c.beginPath();
    c.moveTo(shortX, -shortH); c.lineTo(shortX, shortH);
    c.stroke();
    c.restore();
    return { g: g, longH: longH };
  }

  /**
   * Diode symbol centred on (cx,cy), pointing along angle ang (anode -> cathode).
   * o: { size, color, fill, led, lit, ledColor, zener, arrowSide:{x,y} (world direction for the LED arrows) }
   * Returns half the length along the wire (where the leads must reach).
   */
  function diode(K, cx, cy, ang, o) {
    o = o || {};
    const c = K.ctx;
    const s = o.size || 22 * K.k;
    const tl = 0.78 * s, hw = 0.5 * s;
    const color = o.color || K.pal.ink;
    c.save();
    c.translate(cx, cy);
    c.rotate(ang);
    // triangle
    c.beginPath();
    c.moveTo(-tl / 2, -hw);
    c.lineTo(-tl / 2, hw);
    c.lineTo(tl / 2, 0);
    c.closePath();
    if (o.fill) { c.fillStyle = o.fill; c.fill(); }
    stroke(K, color, K.lw);
    c.stroke();
    // bar
    c.beginPath();
    if (o.zener) {
      const wing = 0.24 * s;
      c.moveTo(tl / 2 - wing, -hw - wing * 0.35);
      c.lineTo(tl / 2, -hw);
      c.lineTo(tl / 2, hw);
      c.lineTo(tl / 2 + wing, hw + wing * 0.35);
    } else {
      c.moveTo(tl / 2, -hw);
      c.lineTo(tl / 2, hw);
    }
    c.stroke();
    // LED arrows: two small arrows leaving the symbol
    let arrowsBox = null;
    if (o.led) {
      let side = 1;
      if (o.arrowSide) {
        // local (0,-1) rotated to world
        const wx = Math.sin(ang), wy = -Math.cos(ang);
        side = (wx * o.arrowSide.x + wy * o.arrowSide.y) >= 0 ? 1 : -1;
      }
      const ac = o.lit ? (o.ledColor || color) : color;
      c.strokeStyle = ac; c.fillStyle = ac;
      c.lineWidth = Math.max(1.4, K.lw * 0.85);
      const len = 0.62 * s, head = 0.2 * s;
      const dirx = 0.5, diry = -0.866 * side;
      for (let i = 0; i < 2; i++) {
        const sx = -0.12 * s + i * 0.36 * s, sy = -side * (hw + 0.14 * s);
        const ex = sx + dirx * len, ey = sy + diry * len;
        c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
        const a = Math.atan2(diry, dirx);
        c.beginPath();
        c.moveTo(ex + Math.cos(a) * head * 0.35, ey + Math.sin(a) * head * 0.35);
        c.lineTo(ex - Math.cos(a - 0.45) * head, ey - Math.sin(a - 0.45) * head);
        c.lineTo(ex - Math.cos(a + 0.45) * head, ey - Math.sin(a + 0.45) * head);
        c.closePath(); c.fill();
      }
      arrowsBox = true;
    }
    c.restore();
    return { half: tl / 2, hw: hw, size: s, arrows: arrowsBox };
  }

  function ground(K, x, y, o) {
    o = o || {};
    const c = K.ctx;
    const a = 11 * K.k, gap = 4.6 * K.k;
    c.save();
    stroke(K, o.color, K.lw);
    c.beginPath();
    c.moveTo(x - a, y); c.lineTo(x + a, y);
    c.moveTo(x - a * 0.62, y + gap); c.lineTo(x + a * 0.62, y + gap);
    c.moveTo(x - a * 0.26, y + 2 * gap); c.lineTo(x + a * 0.26, y + 2 * gap);
    c.stroke();
    c.restore();
    return { bottom: y + 2 * gap };
  }

  function terminal(K, x, y, o) {
    o = o || {};
    const c = K.ctx;
    c.save();
    c.beginPath();
    c.arc(x, y, (o.r || 3.6) * clamp(K.k, 0.9, 1.25), 0, Math.PI * 2);
    c.fillStyle = K.pal.card;
    c.fill();
    stroke(K, o.color, Math.max(1.5, K.lw * 0.85));
    c.stroke();
    c.restore();
  }

  function dot(K, x, y, r, color, ring) {
    const c = K.ctx;
    c.save();
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
    if (ring) { c.lineWidth = ring; c.strokeStyle = K.pal.ring; c.stroke(); }
    c.restore();
  }

  /** Filled arrowhead centred on (x,y) pointing along ang - the lesson's red triangle on the wire. */
  function arrowHead(K, x, y, ang, size, color) {
    const c = K.ctx;
    const s = size || 11 * K.k;
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    c.beginPath();
    c.moveTo(s * 0.55, 0);
    c.lineTo(-s * 0.45, -s * 0.45);
    c.lineTo(-s * 0.45, s * 0.45);
    c.closePath();
    c.fillStyle = color || K.pal.line;
    c.fill();
    c.restore();
  }

  /** A stand-alone arrow (stem + head) from (x1,y1) to (x2,y2). */
  function arrowLine(K, x1, y1, x2, y2, color, lw) {
    const c = K.ctx;
    const a = Math.atan2(y2 - y1, x2 - x1);
    const head = 8 * K.k;
    c.save();
    stroke(K, color || K.pal.line, lw || K.lw * 1.1);
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2 - Math.cos(a) * head * 0.6, y2 - Math.sin(a) * head * 0.6);
    c.stroke();
    c.fillStyle = color || K.pal.line;
    c.beginPath();
    c.moveTo(x2, y2);
    c.lineTo(x2 - Math.cos(a - 0.42) * head, y2 - Math.sin(a - 0.42) * head);
    c.lineTo(x2 - Math.cos(a + 0.42) * head, y2 - Math.sin(a + 0.42) * head);
    c.closePath();
    c.fill();
    c.restore();
  }

  function dashedBox(K, x, y, w, h, color) {
    const c = K.ctx;
    c.save();
    stroke(K, color || K.pal.box, Math.max(1.1, 1.25 * K.k), [5 * K.k, 4 * K.k]);
    c.lineCap = 'butt';
    roundRect(c, x, y, w, h, 7 * K.k);
    c.stroke();
    c.restore();
  }

  /** The soft glow of a lit LED: radius and opacity grow with the current up to about 20 mA. */
  function glow(K, x, y, color, I_mA, size) {
    const f = clamp(num(I_mA, 0) / 20, 0, 1);
    if (f <= 0) return;
    const c = K.ctx;
    const s = size || 22 * K.k;
    const r = s * (0.95 + 1.35 * Math.sqrt(f));
    const a0 = 0.25 + 0.45 * f;
    const g = c.createRadialGradient(x, y, s * 0.15, x, y, r);
    g.addColorStop(0, rgba(K, color, a0));
    g.addColorStop(0.45, rgba(K, color, a0 * 0.45));
    g.addColorStop(1, rgba(K, color, 0));
    c.save();
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function highlightBox(K, r) {
    if (!r) return;
    const c = K.ctx;
    c.save();
    c.fillStyle = rgba(K, K.pal.accent, 0.12);
    c.strokeStyle = rgba(K, K.pal.accent, 0.75);
    c.lineWidth = 1.5;
    c.setLineDash([]);
    roundRect(c, r.x, r.y, r.w, r.h, 8);
    c.fill();
    c.stroke();
    c.restore();
  }

  // ----- moving current dots -----------------------------------------------------------------
  function pathLength(pts) {
    let L = 0;
    for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return L;
  }
  function pointAt(pts, s) {
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (s <= l || i === pts.length - 1) {
        const t = l > 0 ? clamp(s / l, 0, 1) : 0;
        return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
      }
      s -= l;
    }
    return pts[pts.length - 1];
  }
  /**
   * Dots moving along a path in the direction of the conventional current. The pattern shifts by a
   * whole number of spacings per phase cycle, so phase 0 -> 1 loops seamlessly.
   * closed: the path is a loop (spacing divides its length).
   */
  function flowDots(K, pts, phase, I_mA, o) {
    o = o || {};
    if (!isNum(phase) || !(I_mA > 1e-9) || pts.length < 2) return;
    const f = clamp(I_mA / (o.Iref || 20), 0.05, 1);
    const L = pathLength(o.closed ? pts.concat([pts[0]]) : pts);
    const path = o.closed ? pts.concat([pts[0]]) : pts;
    let sp = (40 - 16 * f) * K.k * (o.spacingScale || 1);
    if (o.closed) { const n = Math.max(3, Math.round(L / sp)); sp = L / n; }
    const speed = 1 + Math.round(f * 2);              // whole spacings per cycle: faster for more current
    const off = (((phase % 1) + 1) % 1) * sp * speed;
    const c = K.ctx;
    const r = (1.9 + 1.2 * f) * clamp(K.k, 0.85, 1.25);
    c.save();
    c.fillStyle = rgba(K, o.color || K.pal.line, 0.45 + 0.5 * f);
    const skip = o.skip || [];
    for (let s = off % sp; s < L; s += sp) {
      const p = pointAt(path, s);
      if (skip.some(function (r) { return r && p[0] >= r.x && p[0] <= r.x + r.w && p[1] >= r.y && p[1] <= r.y + r.h; })) continue;
      c.beginPath();
      c.arc(p[0], p[1], r, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  // -------------------------------------------------------------------------------------------
  // "Inside the diode": the model in its dashed box
  // -------------------------------------------------------------------------------------------
  /**
   * The texts of a model box. m = { model, conducting, V_V (VD of model 2), VD0_V, rd_ohm, sv, hideVD, isLed }
   */
  function modelTexts(m) {
    const vName = m.isLed ? 'VLED' : 'VD';
    if (!m.conducting) return { kind: 'open', main: 'I = 0' };
    if (m.model === 'ideal') return { kind: 'ideal', main: m.hideVD ? vName : vName + ' = 0' };
    if (m.model === 'sourceR') {
      return {
        kind: 'sourceR',
        main: m.sv ? vName + '0 = ' + cV(m.VD0_V) : vName + '0',
        rd: m.sv ? 'rd = ' + cR(m.rd_ohm) : 'rd'
      };
    }
    return { kind: 'source', main: (m.sv && !m.hideVD) ? vName + ' = ' + cV(m.V_V) : vName };
  }

  /** Width the vertical box needs right of the wire (labels) and left of it (+ and - marks). */
  function modelSpecV(K, m, size) {
    const t = modelTexts(m);
    const fz = size || K.fs(12.5);
    let lw = K.tw(t.main, fz);
    if (t.rd) lw = Math.max(lw, K.tw(t.rd, fz));
    const name = m.name || 'D';
    const nameW = K.tw(name, K.fs(12));
    return { t: t, fz: fz, padL: 24 * K.k, padR: Math.max(19 * K.k + lw + 9 * K.k, nameW + 6), name: name };
  }

  /** Draws a vertical model box over the wire x from yTop to yBot. anodeTop: the current enters at the top. */
  function drawModelV(K, spec, m, x, yTop, yBot, anodeTop) {
    const P = K.pal, t = spec.t, k = K.k;
    const H = yBot - yTop, yc = (yTop + yBot) / 2;
    const bx = x - spec.padL, bw = spec.padL + spec.padR;
    dashedBox(K, bx, yTop, bw, H);
    K.text(spec.name, bx + bw, yTop - 2, { align: 'right', base: 'bottom', color: P.box, size: K.fs(12), weight: 500 });
    const lx = x + 18 * k;
    if (t.kind === 'open') {
      const g = Math.min(9 * k, H * 0.18);
      wire(K, [[x, yTop], [x, yc - g]]);
      wire(K, [[x, yc + g], [x, yBot]]);
      terminal(K, x, yc - g, { r: 3 });
      terminal(K, x, yc + g, { r: 3 });
      K.text(t.main, lx, yc, { align: 'left', color: P.b, size: spec.fz });
    } else if (t.kind === 'ideal') {
      wire(K, [[x, yTop], [x, yBot]], P.wire, K.lw * 1.6);
      K.text(t.main, lx, yc, { align: 'left', color: P.wire, size: spec.fz });
    } else if (t.kind === 'source') {
      const lead = Math.min(H * 0.28, 22 * k);
      wire(K, [[x, yTop], [x, yc - lead]]);
      wire(K, [[x, yc + lead], [x, yBot]]);
      wire(K, [[x, yc - lead], [x, yc - 3.5 * k]], P.src);
      wire(K, [[x, yc + 3.5 * k], [x, yc + lead]], P.src);
      battery(K, x, yc, Math.PI / 2, { color: P.src, longFirst: anodeTop, gap: 7 * k, long: 11 * k, short: 6 * k });
      const yPlus = anodeTop ? yc - 3.5 * k : yc + 3.5 * k, yMinus = anodeTop ? yc + 3.5 * k : yc - 3.5 * k;
      const fsS = K.fs(12);
      K.text('+', x - 16 * k, yPlus - (anodeTop ? 4 : -4) * k, { color: P.src, size: fsS, weight: 700, clamp: false });
      K.text('-', x - 16 * k, yMinus + (anodeTop ? 4 : -4) * k, { color: P.src, size: fsS, weight: 700, clamp: false });
      K.text(t.main, lx, yc, { align: 'left', color: P.src, size: spec.fz });
    } else {
      // battery near the anode, the internal resistor near the cathode
      const yBat = anodeTop ? yTop + H * 0.3 : yBot - H * 0.3;
      const r1 = anodeTop ? yTop + H * 0.5 : yBot - H * 0.5;
      const r2 = anodeTop ? yTop + H * 0.88 : yBot - H * 0.88;
      const lead = Math.min(H * 0.12, 9 * k);
      const ends = anodeTop ? [yTop, yBot] : [yBot, yTop];
      wire(K, [[x, ends[0]], [x, yBat - (anodeTop ? 1 : -1) * (3.5 * k + lead)]]);
      wire(K, [[x, yBat - (anodeTop ? 1 : -1) * (3.5 * k + lead)], [x, yBat - (anodeTop ? 1 : -1) * 3.5 * k]], P.src);
      wire(K, [[x, yBat + (anodeTop ? 1 : -1) * 3.5 * k], [x, r1]], P.src);
      resistor(K, x, r1, x, r2, { color: P.rd, body: Math.abs(r2 - r1) * 0.8, amp: 5.5 * k });
      wire(K, [[x, r2], [x, ends[1]]]);
      battery(K, x, yBat, Math.PI / 2, { color: P.src, longFirst: anodeTop, gap: 7 * k, long: 11 * k, short: 6 * k });
      const fsS = K.fs(12);
      const yPlus = yBat - (anodeTop ? 1 : -1) * 8.5 * k, yMinus = yBat + (anodeTop ? 1 : -1) * 8.5 * k;
      K.text('+', x - 16 * k, yPlus, { color: P.src, size: fsS, weight: 700, clamp: false });
      K.text('-', x - 16 * k, yMinus, { color: P.src, size: fsS, weight: 700, clamp: false });
      K.text(t.main, lx, yBat, { align: 'left', color: P.src, size: spec.fz });
      K.text(t.rd, lx, (r1 + r2) / 2, { align: 'left', color: P.rd, size: spec.fz });
    }
    return { x: bx, y: yTop, w: bw, h: H };
  }

  /** Horizontal model element (A on the left, current to the right) between x1 and x2 on wire y. */
  function drawModelH(K, m, x1, x2, y, fz) {
    const P = K.pal, k = K.k, t = modelTexts(m);
    const W = x2 - x1, xc = (x1 + x2) / 2;
    const below = y + 20 * k, above = y - 20 * k;
    if (t.kind === 'open') {
      const g = 11 * k;
      wire(K, [[x1, y], [xc - g, y]]);
      wire(K, [[xc + g, y], [x2, y]]);
      terminal(K, xc - g, y, { r: 3.2 });
      terminal(K, xc + g, y, { r: 3.2 });
      K.text(t.main, xc, below + 2 * k, { color: P.b, size: fz });
    } else if (t.kind === 'ideal') {
      wire(K, [[x1, y], [x1 + W * 0.08, y]]);
      wire(K, [[x1 + W * 0.08, y], [x2 - W * 0.08, y]], P.wire, K.lw * 1.6);
      wire(K, [[x2 - W * 0.08, y], [x2, y]]);
      K.text(t.main, xc, below + 2 * k, { color: P.wire, size: fz });
    } else if (t.kind === 'source') {
      const lead = W * 0.24;
      wire(K, [[x1, y], [xc - lead, y]]);
      wire(K, [[xc - lead, y], [xc - 4 * k, y]], P.src);
      wire(K, [[xc + 4 * k, y], [xc + lead, y]], P.src);
      wire(K, [[xc + lead, y], [x2, y]]);
      battery(K, xc, y, 0, { color: P.src, longFirst: true, gap: 8 * k, long: 15 * k, short: 8 * k });
      K.text('+', xc - 13 * k, above, { color: P.src, size: fz });
      K.text('-', xc + 13 * k, above, { color: P.src, size: fz });
      K.text(t.main, xc, below + 4 * k, { color: P.src, size: fz });
    } else {
      const xb = x1 + W * 0.3, r1 = x1 + W * 0.5, r2 = x1 + W * 0.86;
      wire(K, [[x1, y], [x1 + W * 0.1, y]]);
      wire(K, [[x1 + W * 0.1, y], [xb - 4 * k, y]], P.src);
      wire(K, [[xb + 4 * k, y], [r1, y]], P.src);
      resistor(K, r1, y, r2, y, { color: P.rd, body: (r2 - r1) * 0.72, amp: 6.5 * k });
      wire(K, [[r2, y], [x2, y]]);
      battery(K, xb, y, 0, { color: P.src, longFirst: true, gap: 8 * k, long: 15 * k, short: 8 * k });
      K.text('+', xb - 13 * k, above, { color: P.src, size: fz });
      K.text('-', xb + 13 * k, above, { color: P.src, size: fz });
      K.text(t.rd, (r1 + r2) / 2, above - 2 * k, { color: P.rd, size: fz });
      K.text(t.main, xb + 6 * k, below + 4 * k, { color: P.src, size: fz });
    }
  }

  // -------------------------------------------------------------------------------------------
  // The series loop (source on the left, resistor on top, diode(s) / LED(s) on the right)
  // -------------------------------------------------------------------------------------------
  function normSeries(sol) {
    const s = sol || {};
    const E = Math.abs(num(s.E_V, 0));
    const conducting = Boolean(s.conducting);
    const forward = s.forward === undefined ? !(Boolean(s.diodeReversed) !== Boolean(s.sourceReversed)) : Boolean(s.forward);
    const p = diodeParams(s);
    const Vth = num(s.Vth_V, p.Vth);
    return {
      E_V: E, R_ohm: num(s.R_ohm, 0),
      conducting: conducting, forward: forward,
      state: s.state || (conducting ? 'on' : (forward ? 'below' : 'reverse')),
      I_mA: conducting ? Math.max(0, num(s.ID_mA, 0)) : 0,
      VD_V: num(s.VD_V, conducting ? Vth : (forward ? E : -E)),
      VR_V: num(s.VR_V, 0),
      nDiodes: clamp(Math.round(num(s.nDiodes, 1)), 1, 3),
      model: p.model === 'ideal' || p.model === 'sourceR' ? p.model : (s.model === 'ideal' || s.model === 'sourceR' ? s.model : 'source'),
      Vth_V: Vth, rd_ohm: num(s.rd_ohm, p.rd),
      diodeReversed: Boolean(s.diodeReversed), sourceReversed: Boolean(s.sourceReversed)
    };
  }

  function drawLoop(K, s, o) {
    const P = K.pal, c = K.ctx, w = K.w, h = K.h;
    const hide = o.hide || {}, labels = o.labels || {};
    const sv = o.showValues !== false, meters = o.meters !== false;
    const led = o.led ? (typeof o.led === 'object' ? o.led : {}) : null;
    const ledColor = (led && led.color) || o.ledColor || '#ef4444';
    const n = s.nDiodes;
    const view = o.view === 'model' ? 'model' : 'symbol';
    const baseName = labels.D != null ? String(labels.D) : (led ? (led.name || 'LED') : 'D');
    const names = n === 1 ? [baseName] : Array.from({ length: n }, function (_, i) { return baseName + (i + 1); });
    const cw = !s.sourceReversed;                           // conventional current runs clockwise
    const anodeTop = !s.diodeReversed;

    const eText = labels.E != null ? String(labels.E) : (sv && !hide.E ? 'E = ' + fV(s.E_V) : 'E');
    const rText = labels.R != null ? String(labels.R) : (sv && !hide.R ? 'R = ' + fR(s.R_ohm) : 'R');
    const vName = led ? 'VLED' : 'VD';
    const mI = meters && !hide.I ? 'I = ' + fI(s.I_mA) : null;
    const mVR = meters && !hide.VR ? 'VR = ' + fV(s.VR_V) : null;
    const mVD = meters && !hide.VD && !(o._vdOnlyOn && !s.conducting) ? vName + ' = ' + fV(s.VD_V) : null;
    const note = mVD && !s.conducting ? (s.state === 'reverse' ? 'ממתח אחורי' : 'מתחת למתח הסף') : null;
    const mSpec = { model: s.model, conducting: s.conducting, V_V: s.Vth_V, VD0_V: s.Vth_V, rd_ohm: s.rd_ohm, sv: sv, hideVD: !!hide.VD, isLed: !!led };

    // ---- layout, shrinking the type until everything fits ----
    let L = null;
    const scales = [1, 0.92, 0.84, 0.76, 0.7];
    for (let si = 0; si < scales.length; si++) {
      K.setScale(scales[si]);
      const k = K.k;
      const fsL = K.fs(13.5), fsM = K.fs(12);
      const a = 13 * k;
      const eW = K.labelW(eText, fsL);
      const xL = 5 + eW + 8 * k + a;
      const ds = 24 * k;
      let rightExt, specs = null;
      if (view === 'model') {
        specs = names.map(function (nm) { return modelSpecV(K, Object.assign({ name: nm }, mSpec)); });
        rightExt = Math.max.apply(null, specs.map(function (sp) { return sp.padR; })) + 4;
      } else {
        const nameW = Math.max.apply(null, names.map(function (nm) { return K.labelW(nm, fsL); }));
        rightExt = ds * 0.5 + (led ? 17 * k : 5 * k) + 6 * k + nameW + 4;
      }
      const xR = w - rightExt;
      const inner = xR - xL;
      const leftFree = (view === 'model' ? Math.max.apply(null, specs.map(function (sp) { return sp.padL; })) : ds * 0.55) + 8;
      const iW = mI ? K.tw(mI, fsM) : 0, vdW = mVD ? K.tw(mVD, fsM) : 0, vrW = mVR ? K.tw(mVR, fsM) : 0;
      const rW = K.labelW(rText, fsL);
      const ok = inner >= Math.max(96 * k, iW + 12, vdW + leftFree + 10, vrW, rW * 0.95);
      L = { k: k, fsL: fsL, fsM: fsM, a: a, xL: xL, xR: xR, inner: inner, ds: ds, specs: specs, leftFree: leftFree };
      if (ok) break;
    }
    const k = L.k, xL = L.xL, xR = L.xR, a = L.a, ds = L.ds;
    const titleH = o.title ? K.fs(13) * 1.3 + 6 : 0;
    const yT = 6 + titleH + L.fsL * 1.25 + 9 * k;
    const yB = h - 8 - 2 * k;
    const H = yB - yT, yM = (yT + yB) / 2;

    // ---- parts' geometry ----
    const rLen = clamp(L.inner * 0.42, 40 * k, 92 * k);
    const rC = xL + L.inner * 0.55;
    const r1 = rC - rLen / 2, r2 = rC + rLen / 2;
    const arrowX = xL + Math.min(L.inner * 0.17, (r1 - xL) * 0.5);

    // slots of the diodes on the right side
    const slots = [];
    if (view === 'model') {
      const m = clamp(H * 0.09, 6, 16 * k);
      const gapBetween = 20 * k;
      const each = (H - 2 * m - gapBetween * (n - 1)) / n;
      for (let i = 0; i < n; i++) {
        const top = yT + m + i * (each + gapBetween);
        slots.push({ top: top, bot: top + each, yc: top + each / 2 });
      }
    } else {
      for (let i = 0; i < n; i++) {
        const yc = yT + H * (i + 1) / (n + 1);
        slots.push({ top: yc - ds * 0.39, bot: yc + ds * 0.39, yc: yc });
      }
    }

    // hit regions
    const eW = K.labelW(eText, L.fsL);
    const hit = {
      E: { x: Math.max(0, xL - a - 8 * k - eW - 4), y: yM - 26 * k, w: eW + 8 * k + 2 * a + 8, h: 52 * k },
      R: { x: r1 - 6, y: yT - L.fsL * 1.25 - 10 * k, w: rLen + 12, h: L.fsL * 1.25 + 22 * k },
      D: null
    };
    if (view === 'model') {
      const sp = L.specs[0];
      hit.D = { x: xR - sp.padL - 4, y: slots[0].top - 4, w: sp.padL + sp.padR + 8, h: slots[n - 1].bot - slots[0].top + 8 };
    } else {
      hit.D = { x: xR - ds * 0.7, y: slots[0].top - 8, w: w - (xR - ds * 0.7) - 2, h: slots[n - 1].bot - slots[0].top + 16 };
    }
    if (o.highlight && hit[o.highlight]) highlightBox(K, hit[o.highlight]);

    // ---- glow behind lit LEDs ----
    if (led && view === 'symbol' && s.conducting) {
      slots.forEach(function (sl) { glow(K, xR, sl.yc, ledColor, s.I_mA, ds); });
    }

    // ---- wires ----
    const g = 7 * k;
    wire(K, [[xL, yM - g / 2], [xL, yT], [r1, yT]]);
    wire(K, [[r2, yT], [xR, yT], [xR, slots[0].top]]);
    for (let i = 1; i < n; i++) wire(K, [[xR, slots[i - 1].bot], [xR, slots[i].top]]);
    wire(K, [[xR, slots[n - 1].bot], [xR, yB], [xL, yB], [xL, yM + g / 2]]);
    resistor(K, r1, yT, r2, yT, { body: Math.min(rLen * 0.86, 46 * k), amp: 6.5 * k });
    battery(K, xL, yM, Math.PI / 2, { longFirst: !s.sourceReversed, gap: g, long: a, short: a * 0.54 });
    // + beside the long plate
    const plusY = s.sourceReversed ? yM + g / 2 + 8 * k : yM - g / 2 - 8 * k;
    K.text('+', xL + a * 0.55 + 6 * k, plusY, { size: K.fs(11.5), color: P.ink, weight: 600 });

    // ---- the diode(s) ----
    const lit = !!(led && s.conducting);
    slots.forEach(function (sl, i) {
      if (view === 'model') {
        drawModelV(K, L.specs[i], mSpec, xR, sl.top, sl.bot, anodeTop);
      } else {
        diode(K, xR, sl.yc, anodeTop ? Math.PI / 2 : -Math.PI / 2, {
          size: ds, fill: lit ? rgba(K, ledColor, 0.9) : P.card, led: !!led, lit: lit, ledColor: ledColor,
          arrowSide: { x: 1, y: 0 }, color: P.ink
        });
        const nx = xR + ds * 0.5 + (led ? 17 * k : 5 * k) + 6 * k;
        K.label(names[i], nx, sl.yc + (led ? 2 * k : 0), { align: 'left', size: L.fsL });
      }
    });

    // ---- current: arrow and moving dots ----
    if (s.conducting) {
      const skip = [{ x: r1 - 2, y: yT - 10 * k, w: rLen + 4, h: 20 * k }, { x: xL - a - 2, y: yM - g, w: 2 * a + 4, h: 2 * g }];
      slots.forEach(function (sl) { skip.push({ x: xR - 16 * k, y: sl.top - 3, w: 32 * k, h: sl.bot - sl.top + 6 }); });
      flowDots(K, cw ? [[xL, yB], [xL, yT], [xR, yT], [xR, yB]] : [[xL, yT], [xL, yB], [xR, yB], [xR, yT]],
        o.flowPhase, s.I_mA, { closed: true, skip: skip });
      arrowHead(K, arrowX, yT, cw ? 0 : Math.PI, 12 * k, P.line);
      K.text('I', arrowX, yT - 13 * k, { color: P.line, size: L.fsL, weight: 600 });
    }

    // ---- labels ----
    K.label(eText, xL - a - 7 * k, yM, { align: 'right', size: L.fsL });
    K.label(rText, rC, yT - 9 * k, { base: 'bottom', size: L.fsL });

    // ---- meters ----
    if (mVR) K.text(mVR, rC, yT + 10 * k, { base: 'top', size: L.fsM, color: P.muted, weight: 600 });
    if (mI) K.text(mI, xL + 9 * k, yT + H * 0.3, { align: 'left', size: L.fsM, color: s.conducting ? P.line : P.b, weight: 700 });
    if (mVD) {
      const vx = xR - L.leftFree;
      const vy = view === 'model' && n === 1 ? yM + H * 0.24 : (n === 1 ? yM + H * 0.22 : yM);
      const color = s.conducting ? (view === 'model' && s.model !== 'ideal' ? P.src : P.ink) : P.ink;
      const r = K.text(mVD, vx, vy, { align: 'right', size: L.fsM, color: color, weight: 700 });
      if (note) K.heb(note, r.x + r.w, r.y + r.h + K.fs(11) * 0.7, { align: 'right', size: K.fs(11.5), color: P.muted });
    }

    // ---- title ----
    if (o.title) K.label(o.title, hasHebrew(o.title) ? w - 6 : 6, 6 + K.fs(13) * 0.65, { align: hasHebrew(o.title) ? 'right' : 'left', size: K.fs(13), color: P.muted });

    K.setScale(1);
    return { hit: hit };
  }

  /** The series circuit of the unit. sol = DiodeEngine.solveSeries(cfg). */
  function drawSeriesCircuit(canvas, sol, opts) {
    const o = Object.assign({ view: 'symbol', led: false, showValues: true, meters: true, hide: {}, highlight: null, labels: {}, title: null }, opts || {});
    const K = makeKit(canvas, o, function (w) { return clamp(w * 0.58, 220, 380); });
    return drawLoop(K, normSeries(sol), o);
  }

  // -------------------------------------------------------------------------------------------
  // drawModelInside: A o--[ dashed box ]--o K
  // -------------------------------------------------------------------------------------------
  function drawModelInside(canvas, cfg, opts) {
    const o = Object.assign({ showValues: true, name: 'D' }, opts || {});
    const c0 = cfg || {};
    const K = makeKit(canvas, o, function (w) { return clamp(w * 0.46, 165, 250); });
    const P = K.pal, w = K.w, h = K.h;
    const p = diodeParams(c0);
    const target = clamp(Math.min(w / 330, h / 165), 0.85, 1.6);
    const isLed = String(o.name).toUpperCase().indexOf('LED') === 0;
    const m = {
      model: c0.model === 'ideal' || c0.model === 'sourceR' ? c0.model : 'source',
      conducting: c0.conducting !== false,
      V_V: num(c0.VD_V, p.Vth), VD0_V: num(c0.VD0_V, p.Vth), rd_ohm: num(c0.rd_ohm, p.rd),
      sv: o.showValues !== false, hideVD: !!(o.hide && o.hide.VD), isLed: isLed
    };
    for (const sc of [1, 0.9, 0.8, 0.72]) {
      K.setScale(sc * target / K.k0);
      const t = modelTexts(m);
      const fz = K.fs(16);
      const need = Math.max(K.tw(t.main, fz) + 20, t.rd ? K.tw(t.rd, fz) * 2.2 : 0, 130 * K.k);
      if (w - 2 * (34 * K.k) - 0.2 * w >= need || sc === 0.72) break;
    }
    const k = K.k, fz = K.fs(16), fsT = K.fs(18);
    const y = Math.min(h * 0.6, h - 6 - 38 * k);
    const xa = 8 + 8 * k, xk = w - 8 - 8 * k;
    const span = xk - xa;
    const bx1 = xa + span * 0.15, bx2 = xk - span * 0.11;
    const bTop = y - 36 * k, bBot = Math.min(h - 6, y + 38 * k);
    wire(K, [[xa, y], [bx1, y]]);
    wire(K, [[bx2, y], [xk, y]]);
    drawModelH(K, m, bx1, bx2, y, fz);
    dashedBox(K, bx1, bTop, bx2 - bx1, bBot - bTop);
    terminal(K, xa, y);
    terminal(K, xk, y);
    K.text('A', xa, y - 17 * k, { base: 'bottom', size: fsT, weight: 500 });
    K.text('K', xk, y - 17 * k, { base: 'bottom', size: fsT, weight: 500 });
    K.text(String(o.name), bx2, bTop - 2, { align: 'right', base: 'bottom', size: K.fs(16), color: P.box, weight: 500 });
    if (m.conducting) {
      const ay = bTop - 8 * k;
      const ax1 = xa + 14 * k, ax2 = Math.min(bx1 - 4 * k, ax1 + 34 * k);
      arrowLine(K, ax1, ay, Math.max(ax2, ax1 + 18 * k), ay, P.line);
      K.text('I', (ax1 + ax2) / 2, ay - 9 * k, { base: 'bottom', color: P.line, size: fsT });
    }
    K.setScale(1);
    return { box: { x: bx1, y: bTop, w: bx2 - bx1, h: bBot - bTop } };
  }

  // -------------------------------------------------------------------------------------------
  // drawIVGraph
  // -------------------------------------------------------------------------------------------
  function niceStep(raw) {
    if (!(raw > 0)) return 1;
    const e = Math.floor(Math.log10(raw));
    const b = Math.pow(10, e);
    const ms = [1, 2, 2.5, 5, 10];
    for (let i = 0; i < ms.length; i++) if (ms[i] * b >= raw * 0.999) return ms[i] * b;
    return 10 * b;
  }
  function niceAxis(d, fixed) {
    if (fixed > 0) {
      const step = niceStep(fixed / 4.5);
      return { max: fixed, step: step, tickMax: Math.floor(fixed / step + 1e-9) * step };
    }
    const dd = d > 0 ? d : 1;
    const step = niceStep(dd / 4.2);
    const tickMax = Math.ceil(dd / step - 1e-9) * step;
    return { max: tickMax + 0.34 * step, step: step, tickMax: tickMax };
  }
  function minorDiv(step) {
    const m = Math.round(step / Math.pow(10, Math.floor(Math.log10(step))) * 10) / 10;
    return m === 2 ? 4 : 5;
  }

  /** Liang-Barsky: does segment (x1,y1)-(x2,y2) cross rect r? */
  function segHitsRect(x1, y1, x2, y2, r) {
    let t0 = 0, t1 = 1;
    const dx = x2 - x1, dy = y2 - y1;
    const p = [-dx, dx, -dy, dy], q = [x1 - r.x, r.x + r.w - x1, y1 - r.y, r.y + r.h - y1];
    for (let i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < 1e-12) { if (q[i] < 0) return false; }
      else {
        const t = q[i] / p[i];
        if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
        else { if (t < t0) return false; if (t < t1) t1 = t; }
      }
    }
    return true;
  }
  function overlap(a, b) {
    const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
    const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    return x * y;
  }

  /** Places labels so they avoid the drawn lines, the dots and each other. */
  function Placer(K, bounds, soft) {
    this.K = K; this.b = bounds; this.soft = soft || null; this.rects = []; this.segs = [];
  }
  Placer.prototype.addPolyline = function (pts, weight) {
    for (let i = 1; i < pts.length; i++) this.segs.push([pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], weight || 900]);
  };
  Placer.prototype.addRect = function (r) { this.rects.push(r); };
  Placer.prototype.rectFor = function (text, size, c) {
    const tw = this.K.labelW(text, size) + (c.pad || 0) * 2, th = size * 1.2 + (c.pad || 0) * 2;
    const x = c.align === 'left' ? c.x : (c.align === 'right' ? c.x - tw : c.x - tw / 2);
    const y = c.base === 'top' ? c.y : (c.base === 'bottom' ? c.y - th : c.y - th / 2);
    return { x: x, y: y, w: tw, h: th };
  };
  Placer.prototype.score = function (r) {
    const inf = { x: r.x - 2, y: r.y - 1, w: r.w + 4, h: r.h + 2 };
    let s = 0;
    for (let i = 0; i < this.rects.length; i++) s += overlap(inf, this.rects[i]) * 6;
    for (let i = 0; i < this.segs.length; i++) {
      const g = this.segs[i];
      if (segHitsRect(g[0], g[1], g[2], g[3], inf)) s += g[4];
    }
    const b = this.b;
    const out = Math.max(0, b.x - r.x) + Math.max(0, r.x + r.w - (b.x + b.w)) + Math.max(0, b.y - r.y) + Math.max(0, r.y + r.h - (b.y + b.h));
    s += out * 400;
    const f = this.soft;
    if (f) s += (Math.max(0, f.x - r.x) + Math.max(0, r.x + r.w - (f.x + f.w)) + Math.max(0, f.y - r.y) + Math.max(0, r.y + r.h - (f.y + f.h))) * 8;
    return s;
  };
  /** cands: [{x,y,align,base}] in order of preference. Returns the chosen candidate with its rect. */
  Placer.prototype.place = function (text, size, cands, pad) {
    let best = null, bestS = Infinity;
    for (let i = 0; i < cands.length; i++) {
      const cnd = Object.assign({ pad: pad || 0 }, cands[i]);
      const r = this.rectFor(text, size, cnd);
      const s = this.score(r) + i * 0.5;
      if (s < bestS) { bestS = s; best = { c: cnd, r: r }; }
      if (s < 1) break;
    }
    this.rects.push(best.r);
    return best;
  };

  function resolveColor(P, color, fb) {
    if (!color) return fb;
    if (typeof color === 'string' && Object.prototype.hasOwnProperty.call(P, color) && typeof P[color] === 'string') return P[color];
    return color;
  }
  function dashOf(K, d) {
    if (!d) return [];
    if (Array.isArray(d)) return d;
    return [7 * K.k, 5 * K.k];
  }

  function drawIVGraph(canvas, spec, opts) {
    spec = spec || {};
    const o = Object.assign({ xLabel: 'VD [V]', yLabel: 'ID [mA]', hideTicks: false, title: null, compact: false }, opts || {});
    const K = makeKit(canvas, o, function (w) { return clamp(w * 0.64, 220, 440); });
    const P = K.pal, c = K.ctx, w = K.w, h = K.h, k = K.k;
    const chars = arr(spec.chars), lines = arr(spec.lines), points = arr(spec.points);
    const slope = spec.slope || null, thr = spec.threshold || null;
    const noNumbers = o.hideTicks === true;
    const hideX = (o.hideTicks && typeof o.hideTicks === 'object') ? arr(o.hideTicks.x).map(Number) : [];
    const hideY = (o.hideTicks && typeof o.hideTicks === 'object') ? arr(o.hideTicks.y).map(Number) : [];

    // ---- ranges ----
    const vs = [], is = [];
    lines.forEach(function (l) {
      const E = num(l.E_V, 0), R = num(l.R_ohm, 0);
      if (E > 0) vs.push(E);
      if (E > 0 && R > 0) is.push(E / R * 1000);
    });
    points.forEach(function (p) { if (isNum(p.V_V)) vs.push(p.V_V); if (isNum(p.I_mA)) is.push(p.I_mA); });
    if (slope) { [slope.V1_V, slope.V2_V].forEach(function (v) { if (isNum(v)) vs.push(v); }); [slope.I1_mA, slope.I2_mA].forEach(function (i) { if (isNum(i)) is.push(i); }); }
    if (thr && isNum(thr.V_V)) vs.push(thr.V_V * 1.2);
    const cinfo = chars.map(function (ch) { return diodeParams(ch.cfg || {}); });
    let iData = is.length ? Math.max.apply(null, is) : 0;
    if (!(iData > 0)) iData = 20;
    const ay = niceAxis(iData, num(spec.iMax_mA, 0));
    chars.forEach(function (ch, i) {
      const p = cinfo[i];
      vs.push(ch.real ? 0.5 : Math.max(p.Vth * 1.2, 0.2));
      if (!lines.length) {
        if (ch.real) vs.push(0.8);
        else if (p.rd > 0) vs.push(Math.min(p.Vth + ay.tickMax * p.rd / 1000, p.Vth * 4 + 1));
        else vs.push(p.Vth * 1.4 + 0.2);
      }
    });
    const vData = vs.length ? Math.max.apply(null, vs) : 1;
    const ax = niceAxis(vData, num(spec.vMax_V, 0));
    const vMax = ax.max, iMax = ay.max;

    // ---- margins ----
    const fsT = K.fs(o.compact ? 11 : 12), fsA = K.fs(o.compact ? 11.5 : 12.5), fsL = K.fs(o.compact ? 11.5 : 12.5);
    const ticksX = [], ticksY = [];
    for (let i = 0; i <= Math.round(ax.tickMax / ax.step); i++) ticksX.push(i * ax.step);
    for (let i = 0; i <= Math.round(ay.tickMax / ay.step); i++) ticksY.push(i * ay.step);
    const tickLab = function (v) { return fmtNum(v, 3); };
    const yTickW = noNumbers ? 0 : Math.max.apply(null, ticksY.map(function (v) { return K.tw(tickLab(v), fsT, 500); }));
    const titleH = o.title ? K.fs(13) * 1.3 + 4 : 0;
    const plot = {
      x: Math.round(8 + (noNumbers ? 6 : yTickW + 8 * k)),
      y: Math.round(6 + titleH + fsA * 1.35 + 6 * k),
      w: 0, h: 0
    };
    const bottom = 6 + (noNumbers ? 4 : fsT * 1.25 + 4) + fsA * 1.3 + 4;
    plot.w = Math.max(40, w - plot.x - 12 * k);
    plot.h = Math.max(40, h - plot.y - bottom);
    const toPx = function (V, I) { return { x: plot.x + V / vMax * plot.w, y: plot.y + plot.h - I / iMax * plot.h }; };
    const fromPx = function (x, y) { return { V_V: (x - plot.x) / plot.w * vMax, I_mA: (plot.y + plot.h - y) / plot.h * iMax }; };
    const X = function (V) { return plot.x + V / vMax * plot.w; };
    const Y = function (I) { return plot.y + plot.h - I / iMax * plot.h; };

    // ---- grid ----
    c.save();
    c.lineWidth = 1;
    c.strokeStyle = P.grid;
    c.setLineDash([2, 3]);
    const mx = ax.step / minorDiv(ax.step), my = ay.step / minorDiv(ay.step);
    c.beginPath();
    for (let v = mx; v <= vMax + 1e-9; v += mx) { const x = Math.round(X(v)) + 0.5; c.moveTo(x, plot.y); c.lineTo(x, plot.y + plot.h); }
    for (let i = my; i <= iMax + 1e-9; i += my) { const y = Math.round(Y(i)) + 0.5; c.moveTo(plot.x, y); c.lineTo(plot.x + plot.w, y); }
    c.stroke();
    c.setLineDash([]);
    c.strokeStyle = P.gridStrong;
    c.beginPath();
    ticksX.forEach(function (v) { if (v > 0) { const x = Math.round(X(v)) + 0.5; c.moveTo(x, plot.y); c.lineTo(x, plot.y + plot.h); } });
    ticksY.forEach(function (i) { if (i > 0) { const y = Math.round(Y(i)) + 0.5; c.moveTo(plot.x, y); c.lineTo(plot.x + plot.w, y); } });
    c.stroke();
    c.restore();

    // ---- axes ----
    wire(K, [[plot.x, plot.y - 4], [plot.x, plot.y + plot.h], [plot.x + plot.w + 4, plot.y + plot.h]], P.ink, 1.5);
    c.save();
    stroke(K, P.ink, 1.2);
    c.beginPath();
    for (let v = 0; v <= vMax + 1e-9; v += mx) { const x = X(v); const big = Math.abs(v / ax.step - Math.round(v / ax.step)) < 1e-6; c.moveTo(x, plot.y + plot.h); c.lineTo(x, plot.y + plot.h + (big ? 5 : 3)); }
    for (let i = 0; i <= iMax + 1e-9; i += my) { const y = Y(i); const big = Math.abs(i / ay.step - Math.round(i / ay.step)) < 1e-6; c.moveTo(plot.x, y); c.lineTo(plot.x - (big ? 5 : 3), y); }
    c.stroke();
    c.restore();
    const isHidden = function (list, v, step) { return list.some(function (x) { return Math.abs(x - v) < step * 1e-3; }); };
    const tickRects = [];
    if (!noNumbers) {
      ticksX.forEach(function (v) {
        if (isHidden(hideX, v, ax.step)) return;
        tickRects[tickRects.length] = K.text(tickLab(v), X(v), plot.y + plot.h + 7, { base: 'top', size: fsT, weight: 500, color: P.fg });
      });
      ticksY.forEach(function (i) {
        if (isHidden(hideY, i, ay.step)) return;
        tickRects[tickRects.length] = K.text(tickLab(i), plot.x - 7, Y(i), { align: 'right', size: fsT, weight: 500, color: P.fg });
      });
    }
    K.label(o.xLabel, plot.x + plot.w, h - 4, { align: 'right', base: 'bottom', size: fsA, weight: 500, color: P.ink });
    const yTitleRect = K.label(o.yLabel, Math.max(4, plot.x - (noNumbers ? 4 : yTickW * 0.6)), plot.y - 6 * k, { align: 'left', base: 'bottom', size: fsA, weight: 500, color: P.ink });
    if (o.title) K.label(o.title, hasHebrew(o.title) ? w - 6 : 6, 5 + K.fs(13) * 0.65, { align: hasHebrew(o.title) ? 'right' : 'left', size: K.fs(13), color: P.muted });

    const placer = new Placer(K, { x: 2, y: 2, w: w - 4, h: plot.y + plot.h - 2 }, { x: plot.x + 2, y: plot.y - 2, w: plot.w - 2, h: plot.h });
    placer.addPolyline([[plot.x, plot.y], [plot.x, plot.y + plot.h], [plot.x + plot.w, plot.y + plot.h]]);
    placer.addRect(yTitleRect);
    tickRects.forEach(function (r) { placer.addRect(r); });

    // ---- curves (clipped to the plot) ----
    c.save();
    c.beginPath();
    c.rect(plot.x - 4, plot.y - 1, plot.w + 5, plot.h + 5);
    c.clip();
    const clipPts = function (pts) {
      // keep the visible part for the placer
      return pts.map(function (p) { return [clamp(p[0], plot.x, plot.x + plot.w), clamp(p[1], plot.y, plot.y + plot.h)]; });
    };
    const charDrawn = [];
    chars.forEach(function (ch, idx) {
      const color = resolveColor(P, ch.color, P.char);
      const lw = num(ch.width, 3) * clamp(k, 0.9, 1.2);
      let pts;
      if (ch.real) {
        pts = [];
        const N = 220;
        let last = null;
        for (let j = 0; j <= N; j++) {
          const v = vMax * j / N;
          const i = realI(v);
          if (i > iMax * 1.05) {
            // finish exactly at the top edge
            if (last) {
              let lo = last.v, hi = v;
              for (let q = 0; q < 30; q++) { const mid = (lo + hi) / 2; if (realI(mid) > iMax) hi = mid; else lo = mid; }
              pts.push([X(lo), Y(iMax)]);
            }
            break;
          }
          pts.push([X(v), Y(Math.max(0, i))]);
          last = { v: v };
        }
      } else {
        const p = cinfo[idx];
        const poly = [{ V_V: 0, I_mA: 0 }, { V_V: p.Vth, I_mA: 0 }];
        if (p.rd > 0) {
          const vTop = p.Vth + iMax / 1000 * p.rd;
          if (vTop <= vMax) poly.push({ V_V: vTop, I_mA: iMax });
          else poly.push({ V_V: vMax, I_mA: (vMax - p.Vth) / p.rd * 1000 });
        } else poly.push({ V_V: p.Vth, I_mA: iMax });
        pts = poly.map(function (q) { return [X(q.V_V), Y(q.I_mA)]; });
      }
      wire(K, pts, color, lw, dashOf(K, ch.dash));
      const vis = clipPts(pts);
      placer.addPolyline(vis);
      charDrawn.push({ ch: ch, pts: vis, color: color });
    });

    const lineDrawn = [];
    lines.forEach(function (l) {
      const E = num(l.E_V, 0), R = num(l.R_ohm, 0);
      if (!(E > 0) || !(R > 0)) return;
      const A = E / R * 1000;
      const color = resolveColor(P, l.color, P.line);
      // the visible segment
      let v0 = 0, i0 = A, v1 = E, i1 = 0;
      if (A > iMax) { v0 = E - iMax / 1000 * R; i0 = iMax; }
      if (E > vMax) { v1 = vMax; i1 = (E - vMax) / R * 1000; }
      const pts = [[X(v0), Y(i0)], [X(v1), Y(i1)]];
      wire(K, [[X(0), Y(A)], [X(E), Y(0)]], color, 2 * clamp(k, 0.9, 1.2), dashOf(K, l.dash));
      placer.addPolyline(pts);
      lineDrawn.push({ l: l, pts: pts, color: color });
    });

    // slope triangle
    let slopeGeo = null;
    if (slope && [slope.V1_V, slope.I1_mA, slope.V2_V, slope.I2_mA].every(isNum)) {
      const p1 = toPx(slope.V1_V, slope.I1_mA), p2 = toPx(slope.V2_V, slope.I2_mA);
      const corner = { x: p2.x, y: p1.y };
      wire(K, [[p1.x, p1.y], [corner.x, corner.y], [p2.x, p2.y]], P.rd, 1.7, [5 * k, 3.5 * k]);
      wire(K, [[p1.x, p1.y], [p2.x, p2.y]], P.rd, 3.6 * clamp(k, 0.9, 1.2));
      placer.addPolyline([[p1.x, p1.y], [corner.x, corner.y], [p2.x, p2.y]]);
      slopeGeo = { p1: p1, p2: p2, corner: corner };
    }

    // projections of Q points
    points.forEach(function (p) {
      if (!(p.kind === 'Q' && p.project) || !isNum(p.V_V) || !isNum(p.I_mA)) return;
      const q = toPx(p.V_V, p.I_mA);
      const color = resolveColor(P, p.color, P.q);
      wire(K, [[plot.x, q.y], [q.x, q.y], [q.x, plot.y + plot.h]], color, 1.3, [1.5, 3]);
      placer.addPolyline([[plot.x, q.y], [q.x, q.y], [q.x, plot.y + plot.h]], 160);
    });
    c.restore();

    // ---- dots ----
    const R0 = 5.2 * clamp(k, 0.9, 1.2);
    if (slopeGeo) {
      dot(K, slopeGeo.p1.x, slopeGeo.p1.y, R0 * 0.85, P.rd, 1.5);
      dot(K, slopeGeo.p2.x, slopeGeo.p2.y, R0 * 0.85, P.rd, 1.5);
    }
    if (thr && isNum(thr.V_V)) {
      const t = toPx(thr.V_V, 0);
      dot(K, t.x, t.y, R0 * 1.15, P.src, 2);
      placer.addRect({ x: t.x - R0 - 2, y: t.y - R0 - 2, w: 2 * R0 + 4, h: 2 * R0 + 4 });
    }
    const pointGeo = [];
    points.forEach(function (p) {
      if (!isNum(p.V_V) || !isNum(p.I_mA)) return;
      const kind = p.kind || 'dot';
      const q = toPx(p.V_V, p.I_mA);
      if (q.x < plot.x - 6 || q.x > plot.x + plot.w + 6 || q.y < plot.y - 6 || q.y > plot.y + plot.h + 6) return;
      const color = resolveColor(P, p.color, kind === 'Q' ? P.q : kind === 'A' ? P.wire : kind === 'B' ? P.b : P.ink);
      dot(K, q.x, q.y, kind === 'Q' ? R0 : R0 * 1.05, color, kind === 'Q' ? 2.2 : 1.6);
      placer.addRect({ x: q.x - R0 - 2, y: q.y - R0 - 2, w: 2 * R0 + 4, h: 2 * R0 + 4 });
      pointGeo.push({ p: p, q: q, kind: kind, color: color });
    });

    // ---- labels (placed to avoid lines, dots and each other) ----
    const d1 = 8 * k, d2 = 15 * k;
    pointGeo.forEach(function (g) {
      const text = g.p.label != null ? String(g.p.label) : g.kind === 'dot' ? '' : g.kind;
      if (!text) return;
      const x = g.q.x, y = g.q.y;
      let cands;
      if (g.kind === 'A') cands = [{ x: x + d1, y: y - 2, align: 'left', base: 'bottom' }, { x: x + d1, y: y + 2, align: 'left', base: 'top' }, { x: x + d2, y: y, align: 'left' }];
      else if (g.kind === 'B') cands = [{ x: x + 3, y: y - d1, align: 'left', base: 'bottom' }, { x: x - 3, y: y - d1, align: 'right', base: 'bottom' }, { x: x, y: y - d2, base: 'bottom' }];
      else {
        cands = [];
        [d1, d2, d2 * 1.8].forEach(function (d) {
          cands.push({ x: x + d, y: y, align: 'left' });
          cands.push({ x: x + d, y: y - d * 0.6, align: 'left', base: 'bottom' });
          cands.push({ x: x + d * 0.7, y: y + d * 0.6, align: 'left', base: 'top' });
          cands.push({ x: x - d, y: y - d * 0.6, align: 'right', base: 'bottom' });
          cands.push({ x: x - d, y: y + d * 0.6, align: 'right', base: 'top' });
          cands.push({ x: x - d, y: y, align: 'right' });
        });
      }
      const best = placer.place(text, fsL, cands);
      drawPlaced(K, text, best, fsL, g.color);
    });
    if (thr && isNum(thr.V_V)) {
      const t = toPx(thr.V_V, 0);
      const text = thr.label != null ? String(thr.label) : (noNumbers ? 'VD0' : 'VD0 = ' + cV(thr.V_V));
      const best = placer.place(text, fsL, [
        { x: t.x - 6 * k, y: t.y - 9 * k, align: 'right', base: 'bottom' },
        { x: t.x + 6 * k, y: t.y - 9 * k, align: 'left', base: 'bottom' },
        { x: t.x, y: t.y - 16 * k, base: 'bottom' },
        { x: t.x - 6 * k, y: t.y - 26 * k, align: 'right', base: 'bottom' }
      ]);
      drawPlaced(K, text, best, fsL, P.src);
    }
    if (slopeGeo) {
      const g = slopeGeo;
      const dv = slope.V2_V - slope.V1_V, di = slope.I2_mA - slope.I1_mA;
      const tv = 'ΔVD' + (noNumbers ? '' : ' = ' + cV(Math.abs(dv)));
      const ti = 'ΔID' + (noNumbers ? '' : ' = ' + cI(Math.abs(di)));
      const bv = placer.place(tv, fsL, [
        { x: (g.p1.x + g.corner.x) / 2, y: g.corner.y + 6 * k, base: 'top' },
        { x: g.corner.x, y: g.corner.y + 6 * k, align: 'left', base: 'top' },
        { x: (g.p1.x + g.corner.x) / 2, y: g.corner.y - 6 * k, base: 'bottom' }
      ]);
      drawPlaced(K, tv, bv, fsL, P.rd);
      const bi = placer.place(ti, fsL, [
        { x: g.corner.x + 7 * k, y: (g.corner.y + g.p2.y) / 2, align: 'left' },
        { x: g.corner.x - 7 * k, y: (g.corner.y + g.p2.y) / 2, align: 'right' }
      ]);
      drawPlaced(K, ti, bi, fsL, P.rd);
    }
    const labelled = charDrawn.filter(function (cd) { return cd.ch.label != null && cd.ch.label !== ''; });
    if (labelled.length >= 2 || o.legend === true) {
      // a small legend: a line sample and the label of each characteristic
      const sw = 22 * k, pad = 6 * k, lh = fsL * 1.45;
      const lw = Math.max.apply(null, labelled.map(function (cd) { return K.labelW(String(cd.ch.label), fsL); }));
      const bw = pad * 3 + sw + lw, bh = pad * 2 + lh * labelled.length;
      const cands = [
        { x: plot.x + plot.w - 6 * k - bw, y: plot.y + 6 * k }, { x: plot.x + plot.w - 6 * k - bw, y: plot.y + plot.h * 0.35 },
        { x: plot.x + 8 * k, y: plot.y + 6 * k }, { x: plot.x + plot.w * 0.45, y: plot.y + 6 * k },
        { x: plot.x + plot.w - 6 * k - bw, y: plot.y + plot.h - bh - 8 * k }
      ];
      let best = null, bs = Infinity;
      cands.forEach(function (cnd, i) { const r = { x: cnd.x, y: cnd.y, w: bw, h: bh }; const sc = placer.score(r) + i; if (sc < bs) { bs = sc; best = r; } });
      placer.addRect(best);
      c.save();
      c.fillStyle = P.chip; c.strokeStyle = P.gridStrong; c.lineWidth = 1;
      roundRect(c, best.x, best.y, best.w, best.h, 6); c.fill(); c.stroke();
      c.restore();
      const rtlLegend = labelled.some(function (cd) { return hasHebrew(cd.ch.label); });
      labelled.forEach(function (cd, i) {
        const yy = best.y + pad + lh * (i + 0.5);
        const sx = rtlLegend ? best.x + best.w - pad - sw : best.x + pad;
        wire(K, [[sx, yy], [sx + sw, yy]], cd.color, num(cd.ch.width, 3) * clamp(k, 0.9, 1.2), dashOf(K, cd.ch.dash));
        if (rtlLegend) K.label(String(cd.ch.label), sx - pad, yy, { align: 'right', size: fsL, color: P.ink, weight: 600 });
        else K.label(String(cd.ch.label), sx + sw + pad, yy, { align: 'left', size: fsL, color: P.ink, weight: 600 });
      });
    } else {
    charDrawn.forEach(function (cd) {
        if (cd.ch.label == null || cd.ch.label === '') return;
        const text = String(cd.ch.label);
        const end = cd.pts[cd.pts.length - 1];
        const mid = cd.pts.length > 3 ? cd.pts[Math.floor(cd.pts.length * 0.8)] : end;
        const cands = [
          { x: end[0] + 6 * k, y: end[1] + 2, align: 'left', base: 'top' },
          { x: end[0] - 6 * k, y: end[1] + 2, align: 'right', base: 'top' },
          { x: end[0] + 6 * k, y: end[1] + 16 * k, align: 'left', base: 'top' },
          { x: mid[0] + 7 * k, y: mid[1], align: 'left' },
          { x: mid[0] - 7 * k, y: mid[1], align: 'right' },
          { x: end[0] - 6 * k, y: end[1] + 20 * k, align: 'right', base: 'top' },
          { x: end[0] + 6 * k, y: end[1] + 34 * k, align: 'left', base: 'top' },
          { x: end[0] - 6 * k, y: end[1] + 38 * k, align: 'right', base: 'top' }
        ];
        const best = placer.place(text, fsL, cands, 1);
        drawPlaced(K, text, best, fsL, cd.color, true);
      });
    }
    lineDrawn.forEach(function (ld) {
      if (ld.l.label == null || ld.l.label === '') return;
      const text = String(ld.l.label);
      const p = ld.pts;
      const cands = [];
      [0.42, 0.3, 0.55, 0.22, 0.66, 0.15, 0.75].forEach(function (t) {
        const x = p[0][0] + (p[1][0] - p[0][0]) * t, y = p[0][1] + (p[1][1] - p[0][1]) * t;
        cands.push({ x: x + 5 * k, y: y - 6 * k, align: 'left', base: 'bottom' });
        cands.push({ x: x - 5 * k, y: y + 6 * k, align: 'right', base: 'top' });
      });
      const best = placer.place(text, fsL, cands, 1);
      drawPlaced(K, text, best, fsL, ld.color, true);
    });
    if (slopeGeo && slope.label) {
      const text = String(slope.label);
      const pad = 5 * k;
      const cands = [
        { x: plot.x + 12 * k, y: plot.y + 10 * k, align: 'left', base: 'top' },
        { x: plot.x + plot.w * 0.3, y: plot.y + 10 * k, align: 'left', base: 'top' },
        { x: plot.x + plot.w - 8 * k, y: plot.y + 10 * k, align: 'right', base: 'top' },
        { x: plot.x + 12 * k, y: plot.y + plot.h * 0.3, align: 'left', base: 'top' },
        { x: plot.x + plot.w - 8 * k, y: plot.y + plot.h * 0.45, align: 'right', base: 'top' }
      ];
      const best = placer.place(text, fsL, cands, pad);
      const r = best.r;
      c.save();
      c.fillStyle = P.card;
      c.strokeStyle = P.rd;
      c.lineWidth = 1.5;
      roundRect(c, r.x, r.y, r.w, r.h, 3);
      c.fill(); c.stroke();
      c.restore();
      K.text(text, r.x + r.w / 2, r.y + r.h / 2, { size: fsL, color: P.rd, weight: 600 });
    }

    K.setScale(1);
    return {
      toPx: toPx, fromPx: fromPx,
      plot: { x: plot.x, y: plot.y, w: plot.w, h: plot.h },
      vMax_V: vMax, iMax_mA: iMax
    };
  }

  function drawPlaced(K, text, best, size, color, halo) {
    const r = best.r, pad = best.c.pad || 0;
    const o = { align: 'left', size: size, color: color, weight: 600, bg: halo ? K.pal.chip : null };
    K.label(text, r.x + pad, r.y + r.h / 2, o);
  }

  // -------------------------------------------------------------------------------------------
  // LED branches
  // -------------------------------------------------------------------------------------------
  function ledBranch(cfg) {
    const E = eng();
    if (E && E.solveLedBranch) { try { return E.solveLedBranch(cfg); } catch (e) { /* below */ } }
    const V = num(cfg.V_V, 0), VLED = num(cfg.VLED_V, 2), R = Math.max(num(cfg.R_ohm, 1), 1e-9);
    const n = Math.max(1, Math.round(num(cfg.nLeds, 1))), extra = num(cfg.extraDrop_V, 0);
    const Vf = cfg.ledReversed ? -V : V, need = n * VLED + extra;
    let state = 'on';
    if (cfg.switchOpen) state = 'open'; else if (Vf < 0) state = 'reverse'; else if (Vf <= need) state = 'below';
    const on = state === 'on', I = on ? (Vf - need) / R * 1000 : 0;
    return { on: on, state: state, I_mA: I, VR_V: I / 1000 * R, nLeds: n };
  }

  function drawLedBranch(canvas, spec, opts) {
    spec = spec || {};
    const o = Object.assign({ showValues: true, hide: {}, ledColor: '#ef4444', view: 'symbol', meters: true }, opts || {});
    const kind = spec.kind || 'output';
    const defH = { output: function (w) { return clamp(w * 0.58, 230, 330); },
      pair: function (w) { return clamp(w * 0.52, 215, 300); },
      'switch': function (w) { return clamp(w * 0.7, 280, 380); },
      collector: function (w) { return clamp(w * 0.72, 290, 390); },
      loop: function (w) { return clamp(w * 0.58, 220, 360); } };
    const K = makeKit(canvas, o, defH[kind] || defH.output);
    const color = spec.color || o.ledColor || '#ef4444';
    if (kind === 'pair') return ledPair(K, spec, o, color);
    if (kind === 'switch') return ledSwitch(K, spec, o, color);
    if (kind === 'collector') return ledCollector(K, spec, o, color);
    if (kind === 'loop') return ledLoop(K, spec, o, color);
    return ledOutput(K, spec, o, color);
  }

  function ledLoop(K, spec, o, color) {
    const V = num(spec.V_V, 0), VLED = num(spec.VLED_V, 2), n = clamp(Math.round(num(spec.nLeds, 1)), 1, 3);
    const b = ledBranch({ V_V: Math.abs(V), VLED_V: VLED, R_ohm: spec.R_ohm, nLeds: n, ledReversed: !!spec.ledReversed });
    const s = {
      E_V: Math.abs(V), R_ohm: num(spec.R_ohm, 0), conducting: !!b.on, forward: !spec.ledReversed,
      state: b.state, I_mA: b.on ? b.I_mA : 0, VD_V: b.on ? VLED : (spec.ledReversed ? -Math.abs(V) : Math.abs(V)) / n,
      VR_V: num(b.VR_V, 0), nDiodes: n, model: 'source', Vth_V: VLED, rd_ohm: 0,
      diodeReversed: !!spec.ledReversed, sourceReversed: false
    };
    const hide = Object.assign({}, o.hide || {});
    if (hide.V) hide.E = true;
    const labels = Object.assign({}, o.labels || {});
    if (labels.E == null && spec.label) labels.E = spec.label;
    return drawLoop(K, s, Object.assign({}, o, {
      hide: hide, labels: labels, led: { color: color, name: spec.name || 'LED' }, _vdOnlyOn: true,
      meters: o.meters !== false
    }));
  }

  /** Text of a feeding voltage: "Vo = 5 V" or just the label. */
  function feedText(label, V, sv, hidden, signed) {
    if (hidden && /\d/.test(label)) return 'Vo';
    if (!sv || hidden || !isNum(V) || /\d/.test(label)) return label;   // a label that is already a value ("12V") stays as it is
    return label + ' = ' + (signed ? signedV(V) : fV(V));
  }

  function ledOutput(K, spec, o, color) {
    const P = K.pal, w = K.w, h = K.h;
    const hide = o.hide || {}, sv = o.showValues !== false, meters = o.meters !== false;
    const V = num(spec.V_V, 0), VLED = num(spec.VLED_V, 2), R = num(spec.R_ohm, 0);
    const rev = !!spec.ledReversed;
    const b = ledBranch({ V_V: V, VLED_V: VLED, R_ohm: R, ledReversed: rev });
    const label = spec.label || 'Vo';
    const tText = feedText(label, V, sv, hide.V || hide.Vo, V < 0);
    const rName = spec.rName || 'R';
    const rText = sv && !hide.R ? rName + ' = ' + fR(R) : rName;
    const name = spec.name || 'LED';
    const iText = meters && !hide.I ? 'I = ' + fI(b.on ? b.I_mA : 0) : null;
    const view = o.view === 'model' ? 'model' : 'symbol';
    const mSpec = { model: 'source', conducting: b.on, V_V: VLED, VD0_V: VLED, rd_ohm: 0, sv: sv, hideVD: !!hide.VLED, isLed: true, name: name };
    let L;
    for (const sc of [1, 0.9, 0.8, 0.72]) {
      K.setScale(sc);
      const k = K.k, fsL = K.fs(14), fsM = K.fs(12);
      const tW = K.labelW(tText, fsL);
      const xT = 5 + tW + 8 * k + 4 * k;
      const ds = 26 * k;
      let rightExt, spec2 = null;
      if (view === 'model') { spec2 = modelSpecV(K, mSpec); rightExt = spec2.padR + 4; }
      else rightExt = ds * 0.5 + 18 * k + 6 * k + K.tw(name, fsL) + 4;
      const xc = w - rightExt;
      const ok = xc - xT >= Math.max(90 * k, K.labelW(rText, fsL) + 10);
      L = { k: k, fsL: fsL, fsM: fsM, xT: xT, xc: xc, ds: ds, spec2: spec2 };
      if (ok) break;
    }
    const k = L.k, xT = L.xT, xc = L.xc, ds = L.ds;
    const yT = 8 + L.fsL * 1.3 + 12 * k;
    const yG = h - 4 - 9.2 * k - 2;
    const yM = yT + (yG - yT) * 0.5;
    const rC = xT + (xc - xT) * 0.5, rLen = clamp((xc - xT) * 0.45, 40 * k, 90 * k);
    const lit = b.on;
    let top = yM - ds * 0.39, bot = yM + ds * 0.39;
    if (view === 'model') { top = yT + (yG - yT) * 0.16; bot = yG - (yG - yT) * 0.16; }
    if (lit && view === 'symbol') glow(K, xc, yM, color, b.I_mA, ds);
    wire(K, [[xT, yT], [rC - rLen / 2, yT]]);
    resistor(K, rC - rLen / 2, yT, rC + rLen / 2, yT, { body: Math.min(rLen * 0.86, 48 * k), amp: 7 * k });
    wire(K, [[rC + rLen / 2, yT], [xc, yT], [xc, top]]);
    wire(K, [[xc, bot], [xc, yG]]);
    ground(K, xc, yG);
    terminal(K, xT, yT);
    if (view === 'model') drawModelV(K, L.spec2, mSpec, xc, top, bot, !rev);
    else {
      diode(K, xc, yM, rev ? -Math.PI / 2 : Math.PI / 2, { size: ds, fill: lit ? rgba(K, color, 0.9) : P.card, led: true, lit: lit, ledColor: color, arrowSide: { x: 1, y: 0 } });
      K.label(name, xc + ds * 0.5 + 18 * k + 6 * k, yM + 2 * k, { align: 'left', size: L.fsL });
    }
    // current: from the terminal into the branch when V > 0 (out of it when reversed and V < 0)
    const into = V >= 0;
    if (lit) {
      flowDots(K, into ? [[xT, yT], [xc, yT], [xc, yG]] : [[xc, yG], [xc, yT], [xT, yT]], o.flowPhase, b.I_mA, {});
      const ax = xT + Math.min((rC - rLen / 2 - xT) * 0.5, 30 * k);
      arrowHead(K, ax, yT, into ? 0 : Math.PI, 12 * k, P.line);
      K.text('I', ax, yT - 12 * k, { color: P.line, size: L.fsL });
    }
    K.label(tText, xT - 8 * k, yT, { align: 'right', size: L.fsL });
    K.label(rText, rC, yT - 11 * k, { base: 'bottom', size: L.fsL });
    if (iText) {
      const leftOf = xc - (view === 'model' ? L.spec2.padL : ds * 0.6) - 10 * k;
      const r = K.text(iText, leftOf, yM, { align: 'right', size: L.fsM, color: lit ? P.line : P.b, weight: 700 });
      if (!lit && !hide.state) K.heb(b.state === 'reverse' ? 'כבויה - ממתח אחורי' : 'כבויה', r.x + r.w, r.y + r.h + K.fs(11) * 0.7, { size: K.fs(11.5), color: P.muted });
    }
    if (meters && !hide.VR && lit) K.text('VR = ' + fV(b.VR_V), rC, yT + 11 * k, { base: 'top', size: L.fsM, color: P.muted });
    K.setScale(1);
    return { lit: lit, I_mA: b.on ? b.I_mA : 0 };
  }

  function ledPair(K, spec, o, color) {
    const P = K.pal, w = K.w, h = K.h;
    const hide = o.hide || {}, sv = o.showValues !== false, meters = o.meters !== false;
    const Vo = num(spec.Vo_V, 0), VLED = num(spec.VLED_V, 2);
    const R5 = num(spec.R5_ohm, 500), R6 = num(spec.R6_ohm, 300);
    const E = eng();
    let pair;
    if (E && E.solveLedPair) pair = E.solveLedPair({ Vo_V: Vo, VLED_V: VLED, R5_ohm: R5, R6_ohm: R6 });
    else {
      const b2 = ledBranch({ V_V: Vo, VLED_V: VLED, R_ohm: R6 }), b1 = ledBranch({ V_V: -Vo, VLED_V: VLED, R_ohm: R5 });
      pair = { lit: b2.on ? 'LED2' : (b1.on ? 'LED1' : null), I_mA: b2.on ? b2.I_mA : (b1.on ? b1.I_mA : 0) };
    }
    const label = spec.label || 'Vo';
    const tText = feedText(label, Vo, sv, hide.V || hide.Vo, true);
    const r5Text = sv && !hide.R ? 'R5 = ' + fR(R5) : 'R5';
    const r6Text = sv && !hide.R ? 'R6 = ' + fR(R6) : 'R6';
    let L;
    for (const sc of [1, 0.9, 0.8, 0.72]) {
      K.setScale(sc);
      const k = K.k, fsL = K.fs(13.5);
      const tW = K.labelW(tText, fsL);
      const xT = 5 + tW + 12 * k;
      const x0 = xT + 20 * k;
      const x1 = w - 6 - 30 * k;
      const ok = (x1 - x0) >= Math.max(150 * k, K.tw(r5Text, fsL) * 1.9 + 20);
      L = { k: k, fsL: fsL, fsM: K.fs(12), xT: xT, x0: x0, x1: x1 };
      if (ok) break;
    }
    const k = L.k, xT = L.xT, x0 = L.x0, x1 = L.x1, ds = 24 * k;
    const yMid = h * 0.5;
    const yTop = Math.max(L.fsL * 1.3 + 34 * k, h * 0.27), yBot = Math.min(h - L.fsL * 1.3 - 16 * k, h * 0.73);
    const span = x1 - x0;
    const rC = x0 + span * 0.34, rLen = clamp(span * 0.34, 40 * k, 86 * k);
    const dX = x0 + span * 0.76;
    const xg = x1 + 18 * k;
    const lit1 = pair.lit === 'LED1', lit2 = pair.lit === 'LED2';
    if (lit1) glow(K, dX, yTop, color, pair.I_mA, ds);
    if (lit2) glow(K, dX, yBot, color, pair.I_mA, ds);
    // wires
    wire(K, [[xT, yMid], [x0, yMid]]);
    wire(K, [[x0, yTop], [x0, yBot]]);
    [[yTop, lit1], [yBot, lit2]].forEach(function (row) {
      const y = row[0];
      wire(K, [[x0, y], [rC - rLen / 2, y]]);
      resistor(K, rC - rLen / 2, y, rC + rLen / 2, y, { body: Math.min(rLen * 0.86, 46 * k), amp: 6.5 * k });
      wire(K, [[rC + rLen / 2, y], [dX - ds * 0.39, y]]);
      wire(K, [[dX + ds * 0.39, y], [x1, y]]);
    });
    wire(K, [[x1, yTop], [x1, yBot]]);
    wire(K, [[x1, yMid], [xg, yMid], [xg, yMid + 8 * k]]);
    ground(K, xg, yMid + 8 * k);
    dot(K, x0, yMid, 3.6 * clamp(k, 0.9, 1.2), P.ink);
    dot(K, x1, yMid, 3.6 * clamp(k, 0.9, 1.2), P.ink);
    terminal(K, xT, yMid);
    diode(K, dX, yTop, Math.PI, { size: ds, fill: lit1 ? rgba(K, color, 0.9) : P.card, led: true, lit: lit1, ledColor: color, arrowSide: { x: 0, y: -1 } });
    diode(K, dX, yBot, 0, { size: ds, fill: lit2 ? rgba(K, color, 0.9) : P.card, led: true, lit: lit2, ledColor: color, arrowSide: { x: 0, y: -1 } });
    // current
    if (pair.lit) {
      const y = lit2 ? yBot : yTop;
      const path = lit2 ? [[xT, yMid], [x0, yMid], [x0, yBot], [x1, yBot], [x1, yMid], [xg, yMid]]
        : [[xg, yMid], [x1, yMid], [x1, yTop], [x0, yTop], [x0, yMid], [xT, yMid]];
      flowDots(K, path, o.flowPhase, pair.I_mA, {});
      const ax = x0 + Math.min((rC - rLen / 2 - x0) * 0.5, 26 * k);
      arrowHead(K, ax, y, lit2 ? 0 : Math.PI, 12 * k, P.line);
      K.text('I', ax, lit2 ? y - 12 * k : y + 12 * k, { color: P.line, size: L.fsL, weight: 600 });
    }
    // labels
    const fsL = L.fsL;
    K.label(tText, xT - 8 * k, yMid, { align: 'right', size: fsL });
    K.label(r5Text, rC, yTop - 11 * k, { base: 'bottom', size: fsL });
    K.label(r6Text, rC, yBot + 11 * k, { base: 'top', size: fsL });
    K.text('LED1', dX - 2 * k, yTop - ds * 0.5 - 18 * k, { base: 'bottom', size: fsL, color: lit1 ? P.ink : P.ink });
    K.text('LED2', dX, yBot + ds * 0.5 + 6 * k, { base: 'top', size: fsL });
    if (meters && !hide.I) {
      const t = 'I = ' + fI(pair.I_mA);
      const r = K.text(t, x0 + span * 0.5, yMid, { size: L.fsM, color: pair.lit ? P.line : P.b, weight: 700 });
      if (!pair.lit && !hide.state) K.heb('שתי הנוריות כבויות', r.x + r.w / 2, r.y + r.h + K.fs(11) * 0.7, { align: 'center', size: K.fs(11.5), color: P.muted });
    }
    K.setScale(1);
    return { lit: pair.lit, I_mA: pair.I_mA };
  }

  /** Vertical column helper: top label, then parts from top to bottom. */
  function ledSwitch(K, spec, o, color) {
    const P = K.pal, w = K.w, h = K.h;
    const hide = o.hide || {}, sv = o.showValues !== false, meters = o.meters !== false;
    const V = num(spec.V_V, 9), VLED = num(spec.VLED_V, 2), R = num(spec.R_ohm, 500), VS = num(spec.extraDrop_V, 0.2);
    const open = !!spec.switchOpen;
    const b = ledBranch({ V_V: V, VLED_V: VLED, R_ohm: R, extraDrop_V: VS, switchOpen: open });
    const lit = b.on;
    const topText = sv && !hide.V ? (V >= 0 ? '+' : '') + cV(V) : (spec.label || '+VCC');
    const rText = sv && !hide.R ? 'R = ' + fR(R) : 'R';
    const sText = open ? 'S' : (sv && !hide.VS ? 'VS = ' + cV(VS) : 'VS');
    const name = spec.name || 'LED';
    const view = o.view === 'model' ? 'model' : 'symbol';
    const mSpec = { model: 'source', conducting: lit, V_V: VLED, VD0_V: VLED, rd_ohm: 0, sv: sv, hideVD: !!hide.VLED, isLed: true, name: name };
    K.setScale(1);
    let k = K.k;
    const widest = Math.max(K.tw(rText, K.fs(14)), K.tw(sText, K.fs(14)), K.tw(name, K.fs(14)) + 26 * k);
    let x0 = clamp(w * 0.4, 70 * k, w - widest - 40 * k);
    if (w - x0 - 30 * k < widest) { K.setScale(0.8); k = K.k; x0 = Math.max(w * 0.36, 60); }
    const fsL = K.fs(14), fsM = K.fs(12), ds = 26 * k;
    const yTop = 8 + fsL * 1.35;
    const yG = h - 4 - 9.2 * k - 2;
    const H = yG - yTop;
    const yLed = yTop + H * 0.25, yR = yTop + H * 0.5, yS = yTop + H * 0.75;
    const sGap = 10 * k;
    let ledTop = yLed - ds * 0.39, ledBot = yLed + ds * 0.39;
    let spec2 = null;
    if (view === 'model') { spec2 = modelSpecV(K, mSpec); ledTop = yTop + H * 0.06; ledBot = yTop + H * 0.34; }
    if (lit && view === 'symbol') glow(K, x0, yLed, color, b.I_mA, ds);
    wire(K, [[x0, yTop], [x0, ledTop]]);
    wire(K, [[x0, ledBot], [x0, yR - 20 * k]]);
    resistor(K, x0, yR - 20 * k, x0, yR + 20 * k, { body: 34 * k, amp: 6.5 * k });
    wire(K, [[x0, yR + 20 * k], [x0, yS - sGap]]);
    wire(K, [[x0, yS + sGap], [x0, yG]]);
    ground(K, x0, yG);
    if (view === 'model') drawModelV(K, spec2, mSpec, x0, ledTop, ledBot, true);
    else {
      diode(K, x0, yLed, Math.PI / 2, { size: ds, fill: lit ? rgba(K, color, 0.9) : P.card, led: true, lit: lit, ledColor: color, arrowSide: { x: 1, y: 0 } });
      K.label(name, x0 + ds * 0.5 + 18 * k + 6 * k, yLed + 2 * k, { align: 'left', size: fsL });
    }
    // the switch
    const rr = 3.4 * clamp(k, 0.9, 1.2);
    if (open) {
      dot(K, x0, yS - sGap, rr, P.ink);
      dot(K, x0, yS + sGap, rr, P.ink);
      wire(K, [[x0, yS + sGap], [x0 + 15 * k, yS - sGap - 4 * k]], P.ink, K.lw * 1.3);
    } else {
      wire(K, [[x0, yS - sGap], [x0, yS + sGap]], P.ink, K.lw * 2.3);
      dot(K, x0, yS - sGap, rr, P.ink);
      dot(K, x0, yS + sGap, rr, P.ink);
    }
    K.text(topText, x0, 6, { base: 'top', size: fsL });
    K.label(rText, x0 + 15 * k, yR, { align: 'left', size: fsL });
    const sr = K.label(sText, x0 + 22 * k, yS, { align: 'left', size: fsL });
    if (open) K.heb('מתג פתוח', sr.x + sr.w + 8 * k + K.tw('מתג פתוח', K.fs(12.5), 500, true), yS, { size: K.fs(12.5), color: P.muted });
    if (lit) {
      flowDots(K, [[x0, yTop], [x0, yG]], o.flowPhase, b.I_mA, {});
      const ay1 = yTop + 4 * k, ay2 = Math.min(ledTop - 4 * k, ay1 + 26 * k);
      arrowLine(K, x0 - 13 * k, ay1, x0 - 13 * k, Math.max(ay2, ay1 + 14 * k), P.line);
      K.text('I', x0 - 22 * k, (ay1 + ay2) / 2, { align: 'right', color: P.line, size: fsL });
    }
    if (meters && !hide.I) {
      const r = K.text('I = ' + fI(lit ? b.I_mA : 0), x0 - (view === 'model' ? spec2.padL : ds * 0.6) - 10 * k, yLed + (view === 'model' ? 0 : 30 * k), { align: 'right', size: fsM, color: lit ? P.line : P.b, weight: 700 });
      if (!lit && !hide.state) K.heb('כבויה', r.x + r.w, r.y + r.h + K.fs(11) * 0.7, { size: K.fs(11.5), color: P.muted });
    }
    K.setScale(1);
    return { lit: lit, I_mA: lit ? b.I_mA : 0 };
  }

  function ledCollector(K, spec, o, color) {
    const P = K.pal, w = K.w, h = K.h;
    const hide = o.hide || {}, sv = o.showValues !== false, meters = o.meters !== false;
    const VCC = num(spec.VCC_V, 10), VD = num(spec.VD_V, 0.7), RC = num(spec.RC_ohm, 1000), I = Math.max(0, num(spec.I_mA, 0));
    const E = eng();
    const VY = E && E.nodeBelowDiode ? E.nodeBelowDiode({ VCC_V: VCC, VD_V: VD, I_mA: I, RC_ohm: RC }) : VCC - VD - I / 1000 * RC;
    const on = I > 0;
    const topText = sv && !hide.VCC && !hide.V ? '+' + cV(VCC) : '+VCC';
    const rText = sv && !hide.R && !hide.RC ? 'RC = ' + fR(RC) : 'RC';
    const dName = spec.name || 'D';
    const isLed = !!spec.led;
    K.setScale(1);
    let k = K.k;
    const vyText = meters && sv && !hide.VY ? 'VY = ' + fV(VY) : null;
    const widest = Math.max(K.tw(rText, K.fs(14)), vyText ? K.tw(vyText, K.fs(12)) + 12 * k : 0, K.tw(dName, K.fs(14)) + (isLed ? 26 * k : 0));
    let x0 = clamp(w * 0.42, 80 * k, w - widest - 34 * k);
    if (w - x0 - 28 * k < widest) { K.setScale(0.8); k = K.k; x0 = Math.max(w * 0.38, 70); }
    const fsL = K.fs(14), fsM = K.fs(12), ds = 24 * k;
    const yTop = 8 + fsL * 1.35;
    const yG = h - 4 - 9.2 * k - 2;
    const H = yG - yTop;
    const yD = yTop + H * 0.22, yR = yTop + H * 0.45, yY = yTop + H * 0.62, yT1 = yTop + H * 0.7, yT2 = yTop + H * 0.88;
    if (on && isLed) glow(K, x0, yD, color, I, ds);
    wire(K, [[x0, yTop], [x0, yD - ds * 0.39]]);
    wire(K, [[x0, yD + ds * 0.39], [x0, yR - 20 * k]]);
    resistor(K, x0, yR - 20 * k, x0, yR + 20 * k, { body: 34 * k, amp: 6.5 * k });
    wire(K, [[x0, yR + 20 * k], [x0, yT1]]);
    const bw = 13 * k;
    K.ctx.save(); stroke(K, P.ink, K.lw); K.ctx.strokeRect(x0 - bw / 2, yT1, bw, yT2 - yT1); K.ctx.restore();
    wire(K, [[x0, yT2], [x0, yG]]);
    ground(K, x0, yG);
    dot(K, x0, yY, 3.8 * clamp(k, 0.9, 1.2), P.ink);
    diode(K, x0, yD, Math.PI / 2, { size: ds, fill: (on && isLed) ? rgba(K, color, 0.9) : P.card, led: isLed, lit: on && isLed, ledColor: color, arrowSide: { x: 1, y: 0 } });
    if (on) flowDots(K, [[x0, yTop], [x0, yG]], o.flowPhase, I, {});
    K.text(topText, x0, 6, { base: 'top', size: fsL });
    K.label(dName, x0 + ds * 0.5 + (isLed ? 24 * k : 10 * k), yD, { align: 'left', size: fsL });
    K.label(rText, x0 + 15 * k, yR, { align: 'left', size: fsL });
    K.text('Y', x0 - 12 * k, yY, { align: 'right', size: fsL, color: P.line });
    if (vyText) K.text(vyText, x0 + 12 * k, yY, { align: 'left', size: fsM, color: P.ink, weight: 700 });
    K.text('T', x0 + bw / 2 + 10 * k, (yT1 + yT2) / 2, { align: 'left', size: fsL });
    if (on) {
      const ay1 = yD - 14 * k, ay2 = yD + 12 * k;
      arrowLine(K, x0 - 18 * k, ay1, x0 - 18 * k, ay2, P.line);
      const it = meters && !hide.I ? 'I = ' + fI(I) : 'I';
      K.text(it, x0 - 26 * k, (ay1 + ay2) / 2, { align: 'right', color: P.line, size: meters && !hide.I ? fsM : fsL, weight: 700 });
    }
    K.setScale(1);
    return { VY_V: VY, I_mA: I };
  }

  // -------------------------------------------------------------------------------------------
  // The zener regulator
  // -------------------------------------------------------------------------------------------
  /** A row (wrapping) of small read-outs at the bottom of a drawing. items: [{ text, color }]. Returns its height. */
  function readoutLayout(K, items, size) {
    const gap = 14 * K.k, rows = [[]];
    let x = 0;
    items.forEach(function (it) {
      const tw = K.tw(it.text, size, 700);
      if (x > 0 && x + tw > K.w - 12) { rows.push([]); x = 0; }
      rows[rows.length - 1].push({ it: it, w: tw });
      x += tw + gap;
    });
    return { rows: rows, gap: gap, lh: size * 1.45, h: rows.length * size * 1.45 };
  }
  function readoutDraw(K, lay, yTop, size) {
    lay.rows.forEach(function (row, ri) {
      const total = row.reduce(function (s, r) { return s + r.w; }, 0) + lay.gap * (row.length - 1);
      let x = (K.w - total) / 2;
      row.forEach(function (r) {
        K.text(r.it.text, x, yTop + ri * lay.lh + lay.lh / 2, { align: 'left', size: size, weight: 700, color: r.it.color });
        x += r.w + lay.gap;
      });
    });
  }

  function drawZenerCircuit(canvas, sol, opts) {
    const o = Object.assign({ showValues: true, hide: {}, meters: true }, opts || {});
    const s = sol || {};
    const K = makeKit(canvas, o, function (w) { return clamp(w * 0.6, 250, 380); });
    const P = K.pal, w = K.w, h = K.h;
    const hide = o.hide || {}, sv = o.showValues !== false, meters = o.meters !== false;
    const E = num(s.E_V, 0), R = num(s.R_ohm, 0), VZ = num(s.VZ_V, 0);
    const RL = s.RL_ohm === undefined || s.RL_ohm === null ? Infinity : Number(s.RL_ohm);
    const open = !Number.isFinite(RL);
    const reg = !!s.regulating;
    const I = Math.max(0, num(s.I_mA, 0)), IZ = reg ? Math.max(0, num(s.IZ_mA, 0)) : 0, IL = open ? 0 : Math.max(0, num(s.IL_mA, 0));
    const Vo = num(s.Vo_V, reg ? VZ : 0);
    const val = function (name, v, hid) { return sv && !hid ? name + ' = ' + v : name; };
    const tE = val('E', fV(E), hide.E), tR = val('R', fR(R), hide.R), tZ = val('VZ', fV(VZ), hide.VZ);
    const tRL = open ? 'RL' : val('RL', fR(RL), hide.RL);
    const items = [];
    if (meters) {
      if (!hide.I) items.push({ text: 'I = ' + fI(I), color: I > 0 ? P.line : P.b });
      if (!hide.IZ) items.push({ text: 'IZ = ' + fI(IZ), color: IZ > 0 ? P.line : P.b });
      if (!hide.IL) items.push({ text: 'IL = ' + fI(IL), color: IL > 0 ? P.line : P.b });
      if (!hide.Vo) items.push({ text: 'Vo = ' + fV(Vo), color: P.ink });
    }
    function split(t) { const i = t.indexOf(' = '); return i < 0 ? [t] : [t.slice(0, i), t.slice(i + 3)]; }
    let L = null;
    const tries = [[1, false], [0.92, false], [1, true], [0.9, true], [0.8, true], [0.72, true]];
    for (let ti = 0; ti < tries.length; ti++) {
      K.setScale(tries[ti][0]);
      const two = tries[ti][1];
      const k = K.k, fsL = K.fs(13.5), fsM = K.fs(12.5);
      const wOf = function (t) { return two ? Math.max.apply(null, split(t).map(function (p) { return K.tw(p, fsL); })) : K.tw(t, fsL); };
      const a = 13 * k, ds = 24 * k;
      const xL = 5 + wOf(tE) + 8 * k + a;
      const rightW = Math.max(wOf(tRL), open ? K.tw('מנותק', K.fs(12), 500, true) : 0, K.tw('IL', fsL) - 10 * k);
      const xRL = w - 5 - rightW - 12 * k;
      const xN = xRL - Math.max(ds * 0.55 + 8 * k + wOf(tZ) + 8 * k + K.tw('IL', fsL) + 6 * k, 56 * k);
      const ok = xN - xL >= Math.max(104 * k, K.tw(tR, fsL) + 8, 50 * k + K.tw('IZ', fsL) + 18 * k);
      L = { k: k, two: two, fsL: fsL, fsM: fsM, a: a, ds: ds, xL: xL, xRL: xRL, xN: xN };
      if (ok) break;
    }
    const k = L.k, a = L.a, ds = L.ds, xL = L.xL, xRL = L.xRL, xN = L.xN, fsL = L.fsL, fsM = L.fsM;
    const strip = items.length ? readoutLayout(K, items, fsM) : null;
    const yT = 8 + fsL * 1.3 + 12 * k;
    const yB = h - 10 - (strip ? strip.h + 6 * k : 0);
    const H = yB - yT, yM = (yT + yB) / 2;
    const rLen = clamp((xN - xL) * 0.42, 40 * k, 80 * k);
    const rC = xL + (xN - xL) * 0.58;
    const arrowX = xL + Math.min((xN - xL) * 0.16, (rC - rLen / 2 - xL) * 0.5);
    const g = 7 * k;
    const zColor = reg ? P.ink : P.b;
    // wires
    wire(K, [[xL, yM - g / 2], [xL, yT], [rC - rLen / 2, yT]]);
    resistor(K, rC - rLen / 2, yT, rC + rLen / 2, yT, { body: Math.min(rLen * 0.86, 46 * k), amp: 6.5 * k });
    wire(K, [[rC + rLen / 2, yT], [xRL, yT]]);
    wire(K, [[xN, yT], [xN, yM - ds * 0.39]], zColor);
    wire(K, [[xN, yM + ds * 0.39], [xN, yB]], zColor);
    wire(K, [[xRL, yB], [xL, yB], [xL, yM + g / 2]]);
    battery(K, xL, yM, Math.PI / 2, { longFirst: true, gap: g, long: a, short: a * 0.54 });
    K.text('+', xL + a * 0.55 + 6 * k, yM - g / 2 - 8 * k, { size: K.fs(11.5), weight: 600 });
    diode(K, xN, yM, -Math.PI / 2, { size: ds, fill: P.card, zener: true, color: zColor });
    // the load
    const rl1 = yT + H * 0.4, rl2 = yT + H * 0.8;
    const gy = yT + H * 0.2;
    if (open) {
      wire(K, [[xRL, yT], [xRL, gy - 7 * k]]);
      terminal(K, xRL, gy - 7 * k, { r: 3 });
      terminal(K, xRL, gy + 7 * k, { r: 3 });
      wire(K, [[xRL, gy + 7 * k], [xRL, rl1]], P.off);
      resistor(K, xRL, rl1, xRL, rl2, { body: Math.min(36 * k, (rl2 - rl1) * 0.8), amp: 6.5 * k, color: P.off });
      wire(K, [[xRL, rl2], [xRL, yB]], P.off);
    } else {
      wire(K, [[xRL, yT], [xRL, rl1]]);
      resistor(K, xRL, rl1, xRL, rl2, { body: Math.min(36 * k, (rl2 - rl1) * 0.8), amp: 6.5 * k });
      wire(K, [[xRL, rl2], [xRL, yB]]);
    }
    dot(K, xN, yT, 3.6 * clamp(k, 0.9, 1.2), P.ink);
    dot(K, xN, yB, 3.6 * clamp(k, 0.9, 1.2), P.ink);
    // moving dots: the series current splits at the node into IZ and IL
    if (isNum(o.flowPhase) && I > 0) {
      const sk = [{ x: rC - rLen / 2, y: yT - 9 * k, w: rLen, h: 18 * k }, { x: xL - a, y: yM - g, w: 2 * a, h: 2 * g },
        { x: xN - ds * 0.6, y: yM - ds * 0.5, w: ds * 1.2, h: ds }, { x: xRL - 9 * k, y: rl1, w: 18 * k, h: rl2 - rl1 }];
      flowDots(K, [[xL, yM], [xL, yT], [xN, yT]], o.flowPhase, I, { skip: sk });
      if (IZ > 0) flowDots(K, [[xN, yT], [xN, yB]], o.flowPhase, IZ, { skip: sk });
      if (IL > 0) flowDots(K, [[xN, yT], [xRL, yT], [xRL, yB], [xN, yB]], o.flowPhase, IL, { skip: sk });
      flowDots(K, [[xN, yB], [xL, yB], [xL, yM]], o.flowPhase, I, { skip: sk });
    }
    const drawLab = function (t, x, y, o2) {
      if (!L.two) return K.label(t, x, y, o2);
      const parts = split(t);
      if (parts.length === 1) return K.label(t, x, y, o2);
      const lh = (o2.size || fsL) * 1.15;
      K.label(parts[0], x, y - lh / 2, o2);
      return K.label(parts[1], x, y + lh / 2, o2);
    };
    // current arrows, labelled with letters as in the lesson (the values are in the read-out row)
    const yArr = yT + Math.min(H * 0.17, 26 * k);
    if (I > 0) {
      arrowHead(K, arrowX, yT, 0, 12 * k, P.line);
      K.text('I', arrowX, yT - 12 * k, { color: P.line, size: fsL, weight: 600 });
    }
    if (IZ > 0) arrowHead(K, xN, yArr, Math.PI / 2, 11 * k, P.line);
    K.text('IZ', xN - 9 * k, yArr, { align: 'right', size: fsL, color: IZ > 0 ? P.line : P.b, weight: 600 });
    if (IL > 0) arrowHead(K, xRL, yArr, Math.PI / 2, 11 * k, P.line);
    K.text('IL', xRL - 9 * k, open ? gy : yArr, { align: 'right', size: fsL, color: IL > 0 ? P.line : P.b, weight: 600 });
    // values beside the parts
    drawLab(tE, xL - a - 7 * k, yM, { align: 'right', size: fsL });
    K.label(tR, rC, yT - 9 * k, { base: 'bottom', size: fsL });
    drawLab(tZ, xN + ds * 0.55 + 7 * k, yM, { align: 'left', size: fsL, color: zColor });
    const rlr = drawLab(tRL, xRL + 11 * k, (rl1 + rl2) / 2, { align: 'left', size: fsL, color: open ? P.b : P.ink });
    if (open) K.heb('מנותק', xRL + 11 * k + K.tw('מנותק', K.fs(12), 500, true), rlr.y + rlr.h + K.fs(12) * 0.7, { size: K.fs(12), color: P.muted });
    if (!reg && !hide.state) K.heb('אינו מוליך', xN - ds * 0.55 - 6 * k, yM, { align: 'right', size: K.fs(12), color: P.muted });
    if (strip) readoutDraw(K, strip, h - 6 - strip.h, fsM);
    K.setScale(1);
    return { hit: {} };
  }

  /**
   * The ideal zener: no current until the reverse voltage reaches VZ, then vertical.
   * data = { VZ_V, IZmax_mA, IZ_mA?, regulating?, Vo_V? }. With a finite IZ_mA the present operating
   * point is marked: on the vertical branch at -VZ (Q colour) when regulating, otherwise in grey on the
   * zero-current part (at -Vo_V when given). opts.hide.IZ suppresses its label.
   */
  function drawZenerCharacteristic(canvas, data, opts) {
    const o = Object.assign({ showValues: true, xLabel: 'V', yLabel: 'I', hide: {} }, opts || {});
    const d = data || {};
    const hide = o.hide || {};
    const K = makeKit(canvas, o, function (w) { return clamp(w * 0.6, 200, 340); });
    const P = K.pal, w = K.w, h = K.h, k = K.k;
    const VZ = Math.abs(num(d.VZ_V, 5));
    const IZmax = isNum(Number(d.IZmax_mA)) && Number(d.IZmax_mA) > 0 ? Number(d.IZmax_mA) : null;
    const hasOp = isNum(d.IZ_mA);
    const reg = hasOp && d.regulating !== false;
    const IZ = hasOp ? Math.max(0, d.IZ_mA) : 0;
    const fsL = K.fs(13), fsA = K.fs(13);
    const x0 = Math.round(w * 0.74), y0 = Math.round(Math.max(h * 0.3, 8 + fsA * 1.5 + 22 * k));
    const xLeft = 14 * k, xRight = w - 10 - K.tw(o.xLabel, fsA);
    const yTop = 8 + fsA * 1.4, yBot = h - 10;
    const pxPerV = (x0 - xLeft - 16 * k) / (VZ * 1.12);
    const xZ = x0 - VZ * pxPerV;
    const yEnd = IZmax ? yBot - 26 * k : yBot - 4;
    // current scale of the vertical branch (only used when an operating point is given)
    let Iscale = IZmax;
    if (hasOp && reg && IZ > 0) {
      if (!IZmax) Iscale = IZ / 0.72;
      else if (IZ > IZmax) Iscale = IZ * 1.06;
    }
    const yOfI = function (i) { return y0 + (i / Iscale) * (yEnd - y0); };
    const yMax = (IZmax && Iscale) ? yOfI(IZmax) : yEnd;
    // axes
    wire(K, [[xLeft, y0], [xRight, y0]], P.ink, 1.5);
    wire(K, [[x0, yBot], [x0, yTop + 6]], P.ink, 1.5);
    arrowLine(K, xRight - 1, y0, xRight + 6, y0, P.ink, 1.5);
    arrowLine(K, x0, yTop + 7, x0, yTop, P.ink, 1.5);
    K.label(o.xLabel, xRight + 9, y0, { align: 'left', size: fsA, weight: 500 });
    K.label(o.yLabel, x0 + 8, yTop, { align: 'left', size: fsA, weight: 500 });
    // the characteristic: forward at a small voltage, zero current between, vertical at -VZ
    const lw = 3 * clamp(k, 0.9, 1.2);
    const xF = x0 + Math.min(0.7 * pxPerV, 14 * k);
    wire(K, [[xZ, yEnd], [xZ, y0], [xF, y0], [xF, yTop + 10]], P.char, lw);
    // VZ mark
    const taken = [];
    const tZ = o.showValues !== false ? '-' + cV(VZ) : '-VZ';
    taken.push(K.text(tZ, xZ, y0 - 9 * k, { base: 'bottom', size: fsL, color: P.ink }));
    if (o.showValues !== false) taken.push(K.text('VZ = ' + cV(VZ), xZ + 10 * k, y0 + 12 * k, { align: 'left', base: 'top', size: K.fs(12), color: P.muted }));
    if (IZmax) {
      wire(K, [[xZ - 8 * k, yMax], [x0, yMax]], P.muted, 1.2, [3, 3]);
      dot(K, xZ, yMax, 4 * clamp(k, 0.9, 1.2), P.char);
      const t = o.showValues !== false ? '-IZmax = -' + cI(IZmax) : '-IZmax';
      taken.push(K.text(t, xZ + 10 * k, yMax + 4 * k, { align: 'left', base: 'top', size: K.fs(12), color: P.ink }));
    }
    // the present operating point
    let op = null;
    if (hasOp) {
      let px, py, color;
      if (reg) { px = xZ; py = IZ > 0 ? yOfI(IZ) : y0; color = P.q; }
      else {
        const vo = isNum(d.Vo_V) ? clamp(Math.abs(d.Vo_V), 0, VZ * 0.97) : VZ * 0.5;
        px = x0 - vo * pxPerV; py = y0; color = P.b;
      }
      const R0 = 5.4 * clamp(k, 0.9, 1.2);
      dot(K, px, py, R0, color, 2.2);
      op = { x: px, y: py };
      if (!hide.IZ) {
        const text = 'IZ = ' + fI(reg ? IZ : 0);
        const size = K.fs(12.5), tw = K.tw(text, size, 700), th = size * 1.2;
        const lx = reg ? px + 10 * k : clamp(px - tw / 2, 4, w - tw - 4);
        const base = reg ? py - th / 2 : py - 12 * k - th;
        const steps = reg ? [0, -1.3, 1.3, -2.6, 2.6, -3.9, 3.9] : [0, 2.2 + (y0 - base) / th, -1.2];
        let ly = base;
        for (let i = 0; i < steps.length; i++) {
          const yy = clamp(base + steps[i] * th, 2, h - th - 2);
          const r = { x: lx, y: yy, w: tw, h: th };
          const hit = taken.some(function (t) { return overlap({ x: r.x - 2, y: r.y - 1, w: r.w + 4, h: r.h + 2 }, t) > 0; });
          if (!hit) { ly = yy; break; }
        }
        K.text(text, lx, ly + th / 2, { align: 'left', size: size, weight: 700, color: color, bg: P.chip });
      }
    }
    return { x0: x0, y0: y0, xZ: xZ, op: op };
  }

  global.DiodeVisuals = {
    palette: palette,
    setupCanvas: setupCanvas,
    drawSeriesCircuit: drawSeriesCircuit,
    drawIVGraph: drawIVGraph,
    drawModelInside: drawModelInside,
    drawLedBranch: drawLedBranch,
    drawZenerCircuit: drawZenerCircuit,
    drawZenerCharacteristic: drawZenerCharacteristic
  };
})(typeof window !== 'undefined' ? window : globalThis);
