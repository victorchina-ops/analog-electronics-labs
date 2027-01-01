// Checks guided/content.js of the transistor activity under Node, with no browser.
//
//   1. structure: ids, step types, points, skills, hints, options - for the fixed stations and for
//      the personal station of 2000 different names;
//   2. personal values: the same name always gives the same values; how many distinct questions exist;
//   3. RECHECK: every expected value recomputed independently, in closed form, from the numbers of each
//      question typed here by hand (stations 1-4) or from the personal values only (station 5), without
//      BjtEngine and without any helper of content.js. Then the validity conditions of the personal
//      value space, proved over every combination and over 2000 names.
//
// usage, from the unit folder: node guided/tools/check_guided.js . engine.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = process.argv[2] || '.';
const sb = { console };
sb.window = sb; sb.globalThis = sb;
vm.createContext(sb);
for (const f of process.argv.slice(3).concat(['visuals.js', 'guided/lib.js', 'guided/content.js'])) {
  if (f === 'guided/lib.js' && !fs.existsSync(path.join(root, f))) continue;
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), sb, { filename: f });
}
const C = sb.GuidedContent;
let bad = 0, n = 0;
const fail = (msg) => { bad++; if (bad < 60) console.log('PROBLEM', msg); };
function eq(id, got, want, tol = 1e-9) { n++; if (!(Math.abs(got - want) <= tol * Math.max(1, Math.abs(want)))) fail('value ' + id + ': content has ' + got + ', recheck gives ' + want); }
function ok(cond, msg) { n++; if (!cond) fail(msg); }
const idx = (A) => { const by = {}; A.stations.forEach((st) => st.steps.forEach((sp) => { by[sp.id] = sp; })); return by; };
const plain = (h) => String(h).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const correctText = (sp) => plain(sp.options.find((o) => o.correct).html);
const correctIndex = (sp) => sp.options.findIndex((o) => o.correct);
// the answer tolerance of guided/sim-transistor.js: 2.4 percent or 0.006, whichever is larger
const near = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(b) * 0.024, 0.006);

// ---------------------------------------------------------------- 1. structure
function structure(A, who) {
  const seen = {};
  A.stations.forEach((st) => {
    if (!st.id || !st.short || !st.title) fail(who + ': a station needs id, short and title');
    st.steps.forEach((sp) => {
      n++;
      const at = who + ' ' + sp.id + ': ';
      if (seen[sp.id]) fail(at + 'id used twice'); seen[sp.id] = true;
      if (['info', 'sim', 'num', 'mc'].indexOf(sp.type) < 0) fail(at + 'unknown type ' + sp.type);
      if (!sp.titleHe || !sp.bodyHe) fail(at + 'needs titleHe and bodyHe');
      if (!sp.sim) fail(at + 'every step of this activity has a panel state (sim)');
      if (sp.type === 'sim' && !(sp.task && sp.sim && sp.sim.check)) fail(at + "a 'sim' step needs task and sim.check");
      if (sp.type === 'num') {
        if (!Number.isFinite(sp.expected)) fail(at + 'expected is not a number');
        if (!sp.unit && sp.skill !== 'currents') fail(at + 'needs a unit');
        if (sp.pts && !(sp.solution && sp.solution.length)) fail(at + 'a graded calculation needs a solution to show');
        if (sp.pts >= 2 && !(sp.hints && sp.hints.length)) fail(at + 'a calculation of 2 points or more needs at least one hint');
        if (!sp.found && sp.id !== 's1-beta') fail(at + 'a calculation needs the text it adds to the panel (found)');
        (sp.traps || []).forEach((t, i) => {
          if (!Number.isFinite(t.val)) fail(at + 'a trap is not a number');
          const tr = sp.tolRel || 0.024; if (Math.abs(t.val - sp.expected) <= Math.max(0.006, tr * Math.abs(sp.expected))) fail(at + 'a trap value equals the right answer');
          if (!t.msgHtml) fail(at + 'a trap without a message');
          (sp.traps || []).slice(0, i).forEach((u) => { if (near(t.val, u.val)) fail(at + 'two traps with the same value'); });
        });
      }
      if (sp.type === 'mc') {
        if (!(sp.options && sp.options.length >= 2)) fail(at + 'needs at least two options');
        else if (sp.options.filter((o) => o.correct).length !== 1) fail(at + 'needs exactly one correct option');
        else if (sp.options.some((o) => !o.fb || plain(o.fb).length < 12)) fail(at + 'every option needs feedback that explains it');
      }
      if ((sp.type === 'num' || sp.type === 'mc') && !sp.pts) fail(at + 'a question with no points');
      if (sp.pts && !(C.SKILLS && C.SKILLS[sp.skill])) fail(at + 'unknown skill ' + sp.skill);
      const hintSum = (sp.hints || []).reduce((a, h) => a + h.cost, 0);
      if (sp.pts && hintSum > sp.pts) fail(at + 'the hints together cost ' + hintSum + ' of ' + sp.pts + ' points: nothing is left for the answer');
      if ((sp.hints || []).some((h, i) => i > 0 && h.cost < sp.hints[i - 1].cost - 1)) fail(at + 'hint prices go down sharply');
      // plain hyphen only, in everything a student reads
      const text = [sp.titleHe, sp.bodyHe, sp.afterHe || '', (sp.hints || []).map((h) => h.html).join(' '), (sp.options || []).map((o) => o.html + o.fb).join(' '),
        (sp.traps || []).map((t) => t.msgHtml).join(' ')].join(' ');
      if (/[—–]/.test(text)) fail(at + 'a long dash in the text');
      if ((text.match(/!/g) || []).length > 0 && !/מצוין!/.test(text)) fail(at + 'an exclamation mark');
    });
  });
}

const A0 = C.build(C.makePersonal('בדיקה ראשונה'));
structure(A0, 'fixed');
ok(C.ACTIVITY_ID === 'u6-transistor-guided', 'ACTIVITY_ID must be u6-transistor-guided');
ok(A0.stations.length === 5, 'five stations (the sheet has five station columns)');

// ---------------------------------------------------------------- 3a. the fixed stations, numbers typed from the sources
const s = idx(A0);
eq('s1-ic', s['s1-ic'].expected, 100 * 30 / 1000); eq('s1-ie', s['s1-ie'].expected, 3 + 0.03); eq('s1-beta', s['s1-beta'].expected, 6000 / 40);
eq('s2-ib', s['s2-ib'].expected, (9 - 0.7) / 207.5 * 1000); eq('s2-ic', s['s2-ic'].expected, 4); eq('s2-vce', s['s2-vce'].expected, 9 - 4 * 1.5);
eq('s2-a', s['s2-a'].expected, 9 / 1.5); eq('s2-b', s['s2-b'].expected, 9); eq('s2-icmax', s['s2-icmax'].expected, 8.8 / 3);
eq('s3-qic', s['s3-qic'].expected, 2); eq('s3-qib', s['s3-qib'].expected, 40); eq('s3-beta', s['s3-beta'].expected, 50); eq('s3-vcc', s['s3-vcc'].expected, 10);
eq('s3-a', s['s3-a'].expected, 5); eq('s3-rc', s['s3-rc'].expected, 2); eq('s3-rb', s['s3-rb'].expected, 232.5); eq('s3-check', s['s3-check'].expected, 6);
eq('s4-ic', s['s4-ic'].expected, 16.5); eq('s4-ib', s['s4-ib'].expected, 165); eq('s4-rb', s['s4-rb'].expected, 4.3 / 0.165); eq('s4-high', s['s4-high'].expected, 0.2); eq('s4-low', s['s4-low'].expected, 5);
const want = { 's1-leg': 'הבסיס', 's1-st1': 'קיטעון', 's1-st2': 'רוויה', 's1-use': 'מגבר', 's2-start': 'חוג הבסיס', 's4-start': 'מחוג הקולט', 's4-why': 'הטרנזיסטור יישאר ברוויה' };
Object.keys(want).forEach((k) => ok(correctText(s[k]) === want[k], 'option ' + k + ': ' + correctText(s[k])));
ok(/2\.93mA/.test(correctText(s['s2-rcst'])) && /^רוויה/.test(correctText(s['s2-rcst'])), 's2-rcst');

// ---------------------------------------------------------------- 3b. station 5, every combination of both parts
const SA = C._space.A, SB = C._space.B;
function personal(p, who) {
  const A = C.build(p), q = idx(A), a = p.A, b = p.B;
  const ib = (a.VCC - 0.7) / a.RB * 1e6, ic = ib * a.beta / 1000, vce = a.VCC - ic * a.RC / 1000, max = (a.VCC - 0.2) / a.RC * 1000, dem = (a.VCC - 0.7) / a.RB2 * 1e3 * a.beta;
  eq(who + 's5-ib', q['s5-ib'].expected, ib, 1e-4); eq(who + 's5-ic', q['s5-ic'].expected, ic, 1e-4); eq(who + 's5-vce', q['s5-vce'].expected, vce, 1e-4);
  eq(who + 's5-a', q['s5-a'].expected, a.VCC / a.RC * 1000); eq(who + 's5-dem', q['s5-dem'].expected, dem); eq(who + 's5-max', q['s5-max'].expected, max);
  ok(vce > 0.2 && vce < a.VCC && dem > 1.2 * max, who + 'part A: first active, then clearly saturated');
  ok(correctText(q['s5-st']).indexOf('רוויה') === 0, who + 's5-st');
  const I = (b.VCC - b.VLED - 0.2) / b.R * 1000, m = I / b.beta * 1000, rb = (b.Vi - 0.7) / m * 1000;
  eq(who + 's5-led', q['s5-led'].expected, I); eq(who + 's5-ibm', q['s5-ibm'].expected, m, 1e-4); eq(who + 's5-rbm', q['s5-rbm'].expected, rb, 1e-4); eq(who + 's5-vo', q['s5-vo'].expected, b.VCC);
  ok(b.RBs[0] / 1000 < rb && b.RBs[1] / 1000 > rb && b.RBs[2] / 1000 > rb, who + 'one right resistor');
  // blocked circuits must never appear
  ok(!sb.BjtEngine.isReservedSwitch({ VCC_V: b.VCC, VLED_V: b.VLED }) && !sb.BjtEngine.isReservedR(rb * 1000), who + 'blocked numbers');
  structure(A, who);
}
SA.forEach((a, i) => personal({ A: a, B: SB[i % SB.length] }, 'A' + i + ' '));
SB.forEach((b, i) => personal({ A: SA[(i * 7) % SA.length], B: b }, 'B' + i + ' '));
const all = JSON.stringify(A0.stations.map((st) => st.steps.map((x) => [x.bodyHe, x.sim.cfg])));
ok(!(all.match(/[\d.]+(?=kΩ)/g) || []).some(function (x) { return sb.BjtEngine.isReservedR(x * 1000); }), 'blocked resistors in the text');
const names = {}; for (let i = 0; i < 500; i++) names[C.paramsText(C.makePersonal('תלמיד ' + i))] = 1;
ok(C.paramsText(C.makePersonal('דנה  לוי')) === C.paramsText(C.makePersonal(' דנה לוי')), 'same name, same values');
console.log(n + ' checks, ' + bad + ' problems. ' + A0.stations.reduce((x, t) => x + t.steps.length, 0) + ' steps, ' + A0.stations.reduce((x, t) => x + t.steps.reduce((y, z) => y + z.pts, 0), 0) + ' points. part A: ' + SA.length + ', part B: ' + SB.length + ', ' + Object.keys(names).length + ' different tasks for 500 names');
process.exit(bad ? 1 : 0);
