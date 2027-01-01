/**
 * visuals.js - BjtVisuals: every drawing of unit U6, as an SVG string.
 *
 * SVG and not canvas: one string works in every tab, scales to any width without redrawing, follows the
 * theme through the CSS variables of visuals.css, and the moving current is a CSS animation.
 * No Hebrew inside a drawing. A label is a string, or { t: 'RB = ?', c: 'given' | 'found' | 'ask' | any CSS colour }.
 *
 *   circuit(spec)   any circuit of the unit          graph(spec)   output characteristics, load line, Q
 *   symbol(spec)    the transistor and its currents  inside(state) what is inside in each state
 *   tap(open)       the water tap                    pulse(spec)   Vi and Vo against time
 *   loopB() / loopC()   one loop drawn alone         vceTest(v)    the VCE test as a number line
 */
(function (global) {
  'use strict';
  const E = global.BjtEngine || (typeof require === 'function' ? require('./engine.js') : null);
  const esc = E.escapeHtml;
  const COL = { given: 'var(--vz-given)', found: 'var(--vz-found)', ask: 'var(--vz-ask)' };
  const B = 'var(--vz-b)', C = 'var(--vz-c)', EM = 'var(--vz-e)', SRC = 'var(--vz-src)', INK = 'var(--vz-ink)';

  const svg = function (w, h, body, label) { return '<svg class="vz" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(label || '') + '">' + body + '</svg>'; };
  const line = function (x1, y1, x2, y2, c, extra) { return '<line class="w" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"' + (c ? ' style="stroke:' + c + '"' : '') + (extra || '') + '/>'; };
  const path = function (d, c, cls, extra) { return '<path class="' + (cls || 'w') + '" d="' + d + '"' + (c ? ' style="stroke:' + c + '"' : '') + (extra || '') + '/>'; };
  const dot = function (x, y, c, r) { return '<circle cx="' + x + '" cy="' + y + '" r="' + (r || 4) + '" style="fill:' + (c || INK) + '"/>'; };
  const ring = function (x, y) { return '<circle cx="' + x + '" cy="' + y + '" r="5" style="fill:var(--vz-halo);stroke:' + INK + ';stroke-width:2.2"/>'; };
  /** text; anchor s | m | e */
  const txt = function (x, y, t, a, c, size) {
    if (t === undefined || t === null || t === '') return '';
    const o = typeof t === 'object' ? t : { t: t };
    const col = (o.c && (COL[o.c] || o.c)) || c || INK;
    return '<text x="' + x + '" y="' + y + '" text-anchor="' + ({ s: 'start', m: 'middle', e: 'end' }[a || 's']) + '" style="fill:' + col + (size ? ';font-size:' + size + 'px' : '') + '">' + esc(o.t) + '</text>';
  };
  function arrow(x1, y1, x2, y2, c, w) {
    const a = Math.atan2(y2 - y1, x2 - x1), s = 6 + (w || 2.4) * 1.6, p = function (d) { return (x2 - s * Math.cos(a + d)).toFixed(1) + ' ' + (y2 - s * Math.sin(a + d)).toFixed(1); };
    const bx = x2 - s * 0.7 * Math.cos(a), by = y2 - s * 0.7 * Math.sin(a);
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + bx.toFixed(1) + '" y2="' + by.toFixed(1) + '" style="stroke:' + c + ';stroke-width:' + (w || 2.4) + '"/><path d="M' + x2 + ' ' + y2 + 'L' + p(0.45) + 'L' + p(-0.45) + 'Z" style="fill:' + c + '"/>';
  }
  /** A zigzag resistor between two points on a vertical or horizontal wire. */
  function resistor(x1, y1, x2, y2, c) {
    const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, body = Math.min(46, L - 10), s = (L - body) / 2, n = 6, h = 8;
    const P = function (d, o) { return (x1 + ux * d - uy * o).toFixed(1) + ' ' + (y1 + uy * d + ux * o).toFixed(1); };
    let d = 'M' + P(0, 0) + 'L' + P(s, 0);
    for (let i = 0; i < n; i++) d += 'L' + P(s + body * (i + 0.5) / n, i % 2 ? h : -h);
    return path(d + 'L' + P(s + body, 0) + 'L' + P(L, 0), c);
  }
  function ground(x, y) { return line(x - 13, y, x + 13, y) + line(x - 8, y + 6, x + 8, y + 6) + line(x - 3, y + 12, x + 3, y + 12); }
  /** A diode pointing down between (x, y1) and (x, y2); led: two small arrows, lit 0..1 */
  function diode(x, y1, y2, o) {
    o = o || {};
    const m = (y1 + y2) / 2, lit = o.lit || 0, c = o.led ? (lit ? '#ef4444' : INK) : SRC;
    let s = '';
    if (lit) s += '<circle cx="' + x + '" cy="' + m + '" r="' + (18 + 12 * lit) + '" style="fill:#ef4444;opacity:' + (0.14 + 0.3 * lit).toFixed(2) + '"/>';
    s += line(x, y1, x, m - 9) + line(x, m + 9, x, y2);
    s += '<path d="M' + (x - 10) + ' ' + (m - 9) + 'L' + (x + 10) + ' ' + (m - 9) + 'L' + x + ' ' + (m + 8) + 'Z" style="fill:' + (lit ? '#ef4444' : 'var(--vz-halo)') + ';stroke:' + c + ';stroke-width:2.2"/>' + line(x - 10, m + 9, x + 10, m + 9, c);
    if (o.led) s += arrow(x - 14, m - 2, x - 26, m - 12, c, 1.6) + arrow(x - 14, m + 7, x - 26, m - 3, c, 1.6);
    return s;
  }
  /** The NPN symbol: collector and emitter on the vertical x, base on the left at (x - 30, y). */
  function npn(x, y, colours) {
    const k = colours || {};
    return '<circle cx="' + (x - 13) + '" cy="' + y + '" r="33" style="fill:none;stroke:' + INK + ';stroke-width:1.4;opacity:.45"/>'
      + line(x - 30, y - 19, x - 30, y + 19, k.b || INK, ' stroke-width="4"') + line(x - 30, y - 7, x, y - 27, k.c || INK) + line(x, y - 27, x, y - 40, k.c || INK)
      + arrow(x - 30, y + 7, x, y + 27, k.e || INK, 2.2) + line(x, y + 27, x, y + 40, k.e || INK);
  }
  function badge(x, y, n) { return '<circle cx="' + x + '" cy="' + y + '" r="12" style="fill:' + INK + '"/><text x="' + x + '" y="' + (y + 5) + '" text-anchor="middle" style="fill:var(--vz-halo);stroke:none;font-size:14px">' + n + '</text>'; }
  const dur = function (mA, ref) { return Math.max(0.35, Math.min(2.4, 1.1 / Math.sqrt(Math.max(0.05, mA / ref)))).toFixed(2); };
  const flow = function (d, c, t) { return '<path class="flow" d="' + d + '" style="stroke:' + c + ';animation-duration:' + t + 's"/>'; };

  /**
   * circuit(spec): { vi, led, diode, re, r2, vo, meter: bool, txt: { VCC, RB, RC, RE, R2, VD, VLED, Vi, IB, IC, IE, I1, I2, VCE, VBE, VE, Vo },
   *   loop: 'b' | 'c' | 'both', flow: { b: duration s, c: duration s }, state: 1 | 2 | 3, lit: 0..1, caps: bool }
   */
  function circuit(s) {
    const t = s.txt || {}, x = 292, W = 470;
    let y = 34;                                   // supply terminal
    const yS = s.diode ? y + 60 : y + 10;         // the split
    let yy = yS;
    const yLed = yy; if (s.led) yy += 58;
    const yR = yy; yy += 66;
    const yc = yy + 4, yB = yc + 40, ye = yB + 40, yG = ye + (s.re ? 66 : 26), H = yG + 24;
    const xb = s.vi ? 46 : 128;
    let o = '', w = '';
    // the two loops
    const cD = 'M' + x + ' ' + y + 'L' + x + ' ' + yc + 'L' + x + ' ' + (yB - 27) + 'L' + (x - 22) + ' ' + (yB - 10) + 'L' + (x - 22) + ' ' + (yB + 10) + 'L' + x + ' ' + (yB + 27) + 'L' + x + ' ' + yG;
    const bD = (s.vi ? 'M' + xb + ' ' + yB : 'M' + x + ' ' + y + 'L' + x + ' ' + yS + 'L' + xb + ' ' + yS + 'L' + xb + ' ' + yB) + 'L' + (x - 30) + ' ' + yB + 'L' + (x - 24) + ' ' + (yB + 12) + 'L' + x + ' ' + (yB + 27) + 'L' + x + ' ' + yG;
    if (s.loop === 'c' || s.loop === 'both') o += path(cD, C, 'hl');
    if (s.loop === 'b' || s.loop === 'both') o += path(bD, B, 'hl');
    // the supply and the collector branch
    w += txt(x, y - 12, t.VCC || 'VCC', 'm') + ring(x, y - 2);
    w += s.diode ? diode(x, y + 3, yS) : line(x, y + 3, x, yS);
    if (s.diode) w += txt(x + 22, (y + yS) / 2 + 5, t.VD || 'VD', 's', SRC);
    if (s.led) w += diode(x, yLed, yLed + 58, { led: true, lit: s.lit }) + txt(x + 34, yLed + 34, t.VLED || 'LED', 's', SRC);
    w += resistor(x, yR, x, yc) + txt(x + 18, (yR + yc) / 2 + 5, t.RC || 'RC', 's');
    // the base branch
    if (s.vi) {
      w += ring(xb, yB) + txt(xb - 24, yB - 16, t.Vi || 'Vi', 's') + line(xb + 5, yB, 78, yB) + resistor(78, yB, 168, yB) + line(168, yB, x - 30, yB) + txt(122, yB + 32, t.RB || 'RB', 'm');
    } else {
      w += line(x, yS, xb, yS) + dot(x, yS) + resistor(xb, yS, xb, yB) + line(xb, yB, x - 30, yB) + txt(xb - 18, (yS + yB) / 2 + (t.I1 ? -4 : 5), t.RB || 'RB', 'e');
      if (s.r2) w += dot(xb, yB, B) + resistor(xb, yB, xb, yG) + ground(xb, yG) + txt(xb - 18, (yB + yG) / 2 + (t.I2 ? 14 : 5), t.R2 || 'R2', 'e');
    }
    w += npn(x, yB) + (s.state ? badge(x + 34, yB, s.state) : '');
    // the emitter branch
    w += s.re ? resistor(x, ye, x, yG) + txt(x + 18, (ye + yG) / 2 + 5, t.RE || 'RE', 's') : line(x, ye, x, yG);
    w += ground(x, yG);
    if (s.caps) w += '';
    // flowing currents
    if (s.flow) { if (s.flow.c) w += flow(cD, C, s.flow.c); if (s.flow.b) w += flow(bD, B, s.flow.b); }
    // arrows and values of the currents
    const xi = s.vi ? 214 : 196;
    if (t.IB) w += arrow(xi - 18, yB, xi + 20, yB, B, 3) + txt(s.vi ? 200 : xi, yB - 14, t.IB, 'm', B);
    if (t.IC) w += arrow(x, yc - 4, x, yc + 16, C, 3) + txt(x - 16, yc + 2, t.IC, 'e', C);
    if (t.IE) w += arrow(x, ye - 6, x, ye + 14, EM, 3) + txt(x - 16, ye + 14, t.IE, 'e', EM);
    if (t.I1) w += arrow(xb, yB - 26, xb, yB - 8, B, 2.6) + txt(xb - 18, yB - 12, t.I1, 'e', B);
    if (t.I2) w += arrow(xb, yB + 8, xb, yB + 26, B, 2.6) + txt(xb - 18, yB + 16, t.I2, 'e', B);
    if (t.VBE && !s.vi) w += txt(x - 50, yB + 26, t.VBE, 'e', SRC, 14);
    if (t.VBE && s.vi) w += txt(x - 40, yB + 52, t.VBE, 'e', SRC, 14);
    if (s.vo) {
      w += dot(x, yc) + line(x, yc, 372, yc) + ring(372, yc) + ring(372, yG) + arrow(372, yG - 9, 372, yc + 9, INK, 1.8) + txt(384, (yc + yG) / 2 + 5, t.Vo || 'Vo', 's');
    } else if (t.VCE) {
      const xv = s.state ? x + 62 : x + 34;
      w += arrow(xv, yB, xv, yc + 2, INK, 1.8) + arrow(xv, yB, xv, ye - 2, INK, 1.8) + txt(xv + 9, yB + 5, t.VCE, 's');
    }
    if (t.VE) w += txt(x + 18, yG - 2, t.VE, 's', EM, 14);
    return svg(W, H, o + w, s.label || 'circuit');
  }

  /** The labels of a circuit from its engine config: every key in `show` with its value; `ask` keys as "?". */
  function spec(cfg, o) {
    o = o || {};
    const s = E.solve(cfg), t = {}, hide = o.ask || [], c = o.c || {}, names = o.names || {};
    const put = function (k, name, val) { const q = hide.indexOf(k) >= 0; t[k] = { t: (names[k] || name) + ' = ' + (q ? '?' : val), c: q ? 'ask' : c[k] }; };
    put('VCC', 'VCC', E.cV(s.VCC_V)); put('RB', s.R2_ohm ? 'R1' : 'RB', E.cR(s.RB_ohm)); put('RC', s.VLED_V || s.hasVi ? 'R' : 'RC', E.cR(s.RC_ohm));
    if (s.RE_ohm) put('RE', 'RE', E.cR(s.RE_ohm));
    if (s.R2_ohm) put('R2', 'R2', E.cR(s.R2_ohm));
    if (s.VD_V) put('VD', 'VD', E.cV(s.VD_V));
    if (s.VLED_V) put('VLED', 'VLED', E.cV(s.VLED_V));
    if (s.hasVi) put('Vi', 'Vi', E.cV(s.Vi_V));
    const val = { IB: E.cI(s.IB_mA), IC: E.cI(s.IC_mA), IE: E.cI(s.IE_mA), VCE: E.cV(s.VCE_V), VBE: E.cV(s.VBE_V), VE: E.cV(s.VE_V), Vo: E.cV(s.VC_node_V) };
    (o.show || []).concat(hide.filter(function (k) { return val[k]; })).forEach(function (k) { if (val[k]) put(k, k, val[k]); });
    (o.plain || []).forEach(function (k) { t[k] = names[k] || (k === 'RB' && s.R2_ohm ? 'R1' : k === 'RC' && s.hasVi ? 'R' : k); });
    const out = { vi: s.hasVi, led: !!s.VLED_V, diode: !!s.VD_V, re: !!s.RE_ohm, r2: !!s.R2_ohm, vo: !!o.vo, txt: t, loop: o.loop };
    if (o.live) {
      out.state = s.stateNum;
      if (s.IC_mA > 0) out.flow = { b: dur(s.IB_mA, 0.05), c: dur(s.IC_mA, 4) };
      if (s.VLED_V) out.lit = Math.max(0, Math.min(1, s.IC_mA / 15));
    }
    if (o.state) out.state = o.state === true ? s.stateNum : o.state;
    return out;
  }
  function fromCfg(cfg, o) { return circuit(spec(cfg, o)); }

  // ------------------------------------------------------------------ output characteristics
  function niceStep(max, n) { const r = max / n, p = Math.pow(10, Math.floor(Math.log10(r))), k = r / p; return (k <= 1 ? 1 : k <= 2 ? 2 : k <= 2.5 ? 2.5 : k <= 5 ? 5 : 10) * p; }
  /**
   * graph(spec): { vMax, iMax, beta, curves: [IB in mA], on: IB in mA (the highlighted one), labels: bool (IB values, default true),
   *   line: { V, I } (the two ends), lineColour, ghosts: [{ V, I, label }], A, B: bool (mark the ends),
   *   Q: { V, I, label, proj }, pts: [{ V, I, label, c }], zones: bool, noX, noY: bool (no numbers), vTicks, iTicks: step }
   */
  let clips = 0;              // a clip path needs an id of its own in the page
  function graph(s) {
    const clip = 'vzc' + (++clips);
    const W = 470, H = 300, l = 50, r = s.labels === false ? 20 : 78, tp = 26, b = 42, pw = W - l - r, ph = H - tp - b;
    const X = function (v) { return l + pw * v / s.vMax; }, Y = function (i) { return tp + ph * (1 - i / s.iMax); };
    let o = '<defs><clipPath id="' + clip + '"><rect x="' + l + '" y="' + (tp - 4) + '" width="' + pw + '" height="' + (ph + 4) + '"/></clipPath></defs>';
    if (s.zones) {
      o += '<rect x="' + l + '" y="' + tp + '" width="' + Math.max(9, X(0.45) - l) + '" height="' + ph + '" style="fill:var(--vz-zone3)"/>';
      o += '<rect x="' + X(0.45) + '" y="' + tp + '" width="' + (l + pw - X(0.45)) + '" height="' + (ph - 9) + '" style="fill:var(--vz-zone2)"/>';
      o += '<rect x="' + l + '" y="' + (tp + ph - 9) + '" width="' + pw + '" height="9" style="fill:var(--vz-zone1)"/>';
    }
    const sv = s.vTicks || niceStep(s.vMax, 7), si = s.iTicks || niceStep(s.iMax, 6);
    for (let v = sv; v <= s.vMax + 1e-9; v += sv) { o += line(X(v), tp, X(v), tp + ph, 'var(--vz-grid)', ' stroke-width="1"'); if (!s.noX) o += txt(X(v), tp + ph + 18, E.fmtNum(v, 2), 'm', 'var(--vz-axis)', 13); }
    for (let i = si; i <= s.iMax + 1e-9; i += si) { o += line(l, Y(i), l + pw, Y(i), 'var(--vz-grid)', ' stroke-width="1"'); if (!s.noY) o += txt(l - 7, Y(i) + 4, E.fmtNum(i, 2), 'e', 'var(--vz-axis)', 13); }
    o += arrow(l, tp + ph, l + pw + 12, tp + ph, 'var(--vz-axis)', 1.8) + arrow(l, tp + ph, l, tp - 14, 'var(--vz-axis)', 1.8);
    o += txt(l + 8, tp - 10, 'IC [mA]', 's', 'var(--vz-axis)', 13) + txt(l + pw + 8, tp + ph + 36, 'VCE [V]', 'e', 'var(--vz-axis)', 13);
    let g = '';
    (s.curves || []).forEach(function (ib) {
      const on = s.on !== undefined && Math.abs(ib - s.on) < 1e-9, pts = [];
      for (let k = 0; k <= 12; k++) { const v = 0.6 * k / 12; pts.push(X(v).toFixed(1) + ' ' + Y(E.characteristicI_mA(v, ib, s.beta)).toFixed(1)); }
      pts.push((l + pw).toFixed(1) + ' ' + Y(s.beta * ib).toFixed(1));
      const top = s.beta * ib <= s.iMax * 1.02;
      g += path('M' + pts.join('L'), B, 'w', ' stroke-width="' + (on ? 3.6 : 1.8) + '" opacity="' + (on || s.on === undefined ? 1 : 0.5) + '"');
      if (s.labels !== false && top) o += txt(l + pw + 6, Y(s.beta * ib) + 4, E.cI(ib), 's', B, 13);
    });
    (s.ghosts || []).forEach(function (h) { g += line(X(0), Y(h.I), X(h.V), Y(0), 'var(--vz-muted)', ' stroke-dasharray="6 6"'); });
    if (s.line) g += line(X(0), Y(s.line.I), X(s.line.V), Y(0), C, ' stroke-width="3.2"');
    o += '<g clip-path="url(#' + clip + ')">' + g + '</g>';
    if (s.line && s.A) o += dot(X(0), Y(s.line.I), C, 5.5) + txt(X(0) + 10, Y(s.line.I) - 7, typeof s.A === 'string' ? s.A : 'A', 's', C);
    if (s.line && s.B) o += dot(X(s.line.V), Y(0), C, 5.5) + txt(X(s.line.V) + 4, Y(0) - 10, typeof s.B === 'string' ? s.B : 'B', 's', C);
    (s.pts || []).forEach(function (p) { o += dot(X(p.V), Y(p.I), p.c || INK, 5.5) + txt(X(p.V) + 9, Y(p.I) - 8, p.label || '', 's', p.c || INK); });
    if (s.Q) {
      const q = s.Q, x = X(q.V), y = Y(q.I);
      if (q.proj) o += line(x, y, x, tp + ph, 'var(--vz-q)', ' stroke-dasharray="5 5"') + line(x, y, l, y, 'var(--vz-q)', ' stroke-dasharray="5 5"');
      o += dot(x, y, 'var(--vz-q)', 7) + txt(x + 10, y + (q.V < s.vMax * 0.06 ? 24 : -10), q.label || 'Q', 's', 'var(--vz-q)', 17);
    }
    return svg(W, H, o, s.label || 'IC-VCE graph');
  }
  /** The graph of a circuit: the family of curves around its base current, its load line and its Q. */
  function graphOf(cfg, o) {
    o = o || {};
    const s = E.solve(cfg), L = E.loadLine(cfg), A = L.A.I_mA, V = L.B.V_V;
    const iMax = o.iMax || A * 1.25, vMax = o.vMax || V * 1.15;
    const step = o.step || niceStep(iMax / s.beta * 1000, 5) / 1000;       // IB step in mA
    const curves = []; for (let i = 1; i * step * s.beta <= iMax * 1.001 && i < 9; i++) curves.push(i * step);
    const ib = s.IB_mA;
    if (!o.noOwn && ib > 0 && !curves.some(function (c) { return Math.abs(c - ib) < step * 0.02; })) {
      for (let i = curves.length - 1; i >= 0; i--) if (Math.abs(curves[i] - ib) < step * 0.45) curves.splice(i, 1);
      curves.push(ib);
    }
    const near = curves.filter(function (c) { return Math.abs(c - ib) < step * 0.02; })[0];
    return graph(Object.assign({ vMax: vMax, iMax: iMax, beta: s.beta, curves: curves, on: near, line: { V: V, I: A }, A: true, B: true,
      Q: { V: s.VCE_V, I: s.IC_mA, proj: true } }, o));
  }

  // ------------------------------------------------------------------ the transistor itself
  /** symbol({ IB, IC, IE, VBE, VCE: labels, only: 'b' | 'c' | 'e' }) */
  function symbol(s) {
    s = s || {};
    const x = 210, y = 130, on = function (k) { return !s.only || s.only === k; };
    const col = { b: on('b') ? B : 'var(--vz-muted)', c: on('c') ? C : 'var(--vz-muted)', e: on('e') ? EM : 'var(--vz-muted)' };
    let o = '<g transform="translate(' + x + ' ' + y + ') scale(1.5) translate(' + (-x) + ' ' + (-y) + ')">' + npn(x, y, col) + '</g>';
    o += line(x, 72, x, 30, col.c) + line(70, y, x - 45, y, col.b) + line(x, 188, x, 232, col.e);
    o += txt(x, 20, 'C', 'm', col.c, 18) + txt(54, y + 6, 'B', 'm', col.b, 18) + txt(x, 252, 'E', 'm', col.e, 18);
    if (s.IB) o += arrow(86, y, 140, y, B, 3) + txt(60, y - 16, s.IB, 's', B);
    if (s.IC) o += arrow(x, 34, x, 68, C, 5) + txt(x + 16, 54, s.IC, 's', C);
    if (s.IE) o += arrow(x, 192, x, 228, EM, 5) + txt(x + 16, 220, s.IE, 's', EM);
    if (s.VCE) o += arrow(286, y, 286, 76, INK, 1.8) + arrow(286, y, 286, 184, INK, 1.8) + txt(296, y + 5, s.VCE, 's');
    if (s.VBE) o += txt(x - 52, y + 48, s.VBE, 'e', SRC);
    return svg(430, 262, o, 'transistor');
  }
  /** What is inside in each state: the 0.7 V source in the base, and between C and E an open gap / a current source / 0.2 V. */
  function inside(state) {
    const x = 230, yB = 150;
    let o = txt(x, 18, 'C', 'm', C, 17) + txt(40, yB + 6, 'B', 'm', B, 17) + txt(x, 274, 'E', 'm', EM, 17);
    o += line(x, 28, x, 78, C) + line(x, 200, x, 254, EM);
    o += line(58, yB, 90, yB, B) + line(120, yB, 150, yB) + path('M150 ' + yB + 'L150 228L' + x + ' 228') + dot(x, 228);
    const off = state === 'off';
    if (off) o += ring(95, yB) + ring(118, yB);
    else o += line(98, yB - 15, 98, yB + 15, SRC) + line(110, yB - 8, 110, yB + 8, SRC) + line(90, yB, 98, yB) + line(110, yB, 120, yB) + txt(104, yB - 24, '0.7V', 'm', SRC);
    if (off) o += ring(x, 84) + ring(x, 194) + txt(x + 20, 144, 'IC = 0', 's', C);
    else if (state === 'active') o += line(x, 78, x, 112) + '<circle cx="' + x + '" cy="139" r="27" style="fill:var(--vz-halo);stroke:' + C + ';stroke-width:2.4"/>' + arrow(x, 122, x, 157, C, 3) + line(x, 166, x, 200) + txt(x + 38, 144, 'IC = β · IB', 's', C);
    else o += line(x, 78, x, 130) + line(x - 15, 130, x + 15, 130, SRC) + line(x - 8, 142, x + 8, 142, SRC) + line(x, 142, x, 200) + txt(x + 24, 142, '0.2V', 's', SRC) + txt(x + 24, 92, 'IC = ICmax', 's', C);
    return svg(430, 284, o + badge(395, 22, E.STATES[state].num), 'inside: ' + state);
  }
  /** The tap: open 0..1 */
  function tap(open) {
    const k = Math.max(0, Math.min(1, open)), a = -90 * k;
    let o = '';
    const pipe = 'style="fill:none;stroke:' + INK + ';stroke-width:2.4"';
    if (k > 0) o += '<rect x="' + (200 - 24 * k) + '" y="20" width="' + (48 * k) + '" height="230" style="fill:#38bdf8;opacity:.55"/>' + flow('M200 22L200 250', '#0284c7', (1.8 - 1.4 * k).toFixed(2));
    else o += '<rect x="176" y="20" width="48" height="96" style="fill:#38bdf8;opacity:.55"/>';
    o += '<path d="M174 20V112M174 158V250M226 20V112M226 158V250" ' + pipe + '/><circle cx="200" cy="135" r="33" style="fill:var(--vz-halo);stroke:' + INK + ';stroke-width:2.4"/>';
    if (k > 0) o += '<rect x="' + (200 - 24 * k) + '" y="104" width="' + (48 * k) + '" height="62" style="fill:#38bdf8;opacity:.55"/>';
    o += '<g transform="rotate(' + a + ' 200 135)"><rect x="196" y="110" width="8" height="50" rx="3" style="fill:' + B + ';display:none"/><line x1="200" y1="135" x2="96" y2="135" style="stroke:' + B + ';stroke-width:9;stroke-linecap:round" transform="rotate(' + (90 * k) + ' 200 135) rotate(' + (-38 * k) + ' 200 135)"/></g>';
    o += '<circle cx="200" cy="135" r="7" style="fill:' + B + '"/>' + txt(240, 44, 'C', 's', C, 18) + txt(66, 112 + 58 * k, 'B', 'm', B, 18) + txt(240, 244, 'E', 's', EM, 18);
    return svg(400, 262, o, 'tap');
  }

  // ------------------------------------------------------------------ time and the VCE test
  /** pulse({ Vi, VCC, sat, T (ms), vo: bool, options: [levels] }) - two graphs, one under the other, on the same time axis. */
  function pulse(s) {
    const W = 440, x0 = 70, x1 = 150, x2 = 290, xE = 400;
    const ax = function (y0, top, name) { return arrow(x0, y0, xE + 14, y0, 'var(--vz-axis)', 1.8) + arrow(x0, y0, x0, top, 'var(--vz-axis)', 1.8) + txt(x0 - 8, top + 8, name, 'e', 'var(--vz-axis)', 14) + txt(xE + 16, y0 + 18, 't', 'e', 'var(--vz-axis)', 14); };
    const only = s.only, h = 78;
    let o = '', H = 0;
    if (only !== 'vo') {
      o += ax(120, 20, 'Vi') + path('M' + x0 + ' 120H' + x1 + 'V' + (120 - h) + 'H' + x2 + 'V120H' + xE, B, 'w', ' stroke-width="3.4"') + txt(x0 - 8, 120 - h + 5, E.cV(s.Vi), 'e', B, 14);
      o += txt((x1 + x2) / 2, 140, E.smart(s.T || 20) + ' ms', 'm', 'var(--vz-axis)', 13); H = 150;
    }
    if (s.vo) {
      const y0 = H + 120, hi = y0 - h, lo = y0 - Math.max(4, h * (s.sat === undefined ? 0.2 : s.sat) / s.VCC);
      if (only !== 'vo') o += line(x1, 120, x1, y0, 'var(--vz-muted)', ' stroke-dasharray="4 6"') + line(x2, 120, x2, y0, 'var(--vz-muted)', ' stroke-dasharray="4 6"');
      o += ax(y0, H + 20, 'Vo');
      const lev = s.levels || [s.VCC, s.sat === undefined ? 0.2 : s.sat, s.VCC], yv = function (v) { return (y0 - h * v / s.VCC).toFixed(1); };
      o += path('M' + x0 + ' ' + yv(lev[0]) + 'H' + x1 + 'V' + yv(lev[1]) + 'H' + x2 + 'V' + yv(lev[2]) + 'H' + xE, C, 'w', ' stroke-width="3.4"');
      if (!s.noValues) o += txt(x0 - 8, hi + 5, E.cV(s.VCC), 'e', C, 14) + txt((x1 + x2) / 2, lo - 10, E.cV(lev[1]), 'm', C, 14);
      H += 146;
    } else if (s.emptyVo) { o += ax(H + 120, H + 20, 'Vo') + txt(235, H + 74, '?', 'm', COL.ask, 30); H += 146; }
    return svg(W, H, o, 'pulse');
  }
  /** A number line of VCE: the possible range in green, and the computed value. */
  function vceTest(v, VCC) {
    const lo = Math.min(-VCC * 0.5, v - 1), hi = VCC * 1.15, X = function (z) { return 30 + 400 * (z - lo) / (hi - lo); }, ok = v > 0.2 - 1e-9 && v <= VCC + 1e-9;
    let o = '<rect x="' + X(0.2) + '" y="48" width="' + (X(VCC) - X(0.2)) + '" height="18" rx="5" style="fill:#22c55e;opacity:.4"/>' + arrow(24, 57, 444, 57, 'var(--vz-axis)', 2);
    o += line(X(0.2), 44, X(0.2), 70) + txt(X(0.2), 90, '0.2V', 'm') + line(X(VCC), 44, X(VCC), 70) + txt(X(VCC), 90, E.cV(VCC), 'm');
    o += dot(X(v), 57, ok ? 'var(--vz-q)' : C, 8) + txt(Math.max(60, Math.min(400, X(v))), 32, 'VCE = ' + E.cV(v), 'm', ok ? 'var(--vz-q)' : C);
    return svg(460, 100, o, 'VCE test');
  }

  /** Loads the illustration img/<name>.webp and hands the <img> to use(im). A missing file is ignored. */
  function loadArt(name, use) {
    const im = document.createElement('img');
    im.alt = '';
    im.decoding = 'async';
    im.addEventListener('load', function () { use(im); }, { once: true });
    im.src = 'img/' + name + '.webp';
  }

  const api = { loadArt: loadArt, circuit: circuit, spec: spec, fromCfg: fromCfg, graph: graph, graphOf: graphOf, symbol: symbol, inside: inside, tap: tap, pulse: pulse, vceTest: vceTest };
  global.BjtVisuals = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
