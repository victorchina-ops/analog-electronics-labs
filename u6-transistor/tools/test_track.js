/**
 * test_track.js - the pure part of track.js: the scoring rule, the item records, the summary and the
 * rows sent to the sheet. No browser, no storage.
 *
 *   node u6-transistor/tools/test_track.js
 */
'use strict';
const path = require('path');
const C = require(path.join(__dirname, '..', 'track.js'));

let passed = 0, failed = 0;
function eq(name, got, want) {
  const a = JSON.stringify(got), b = JSON.stringify(want);
  if (a === b) { passed++; return; }
  failed++;
  console.log('FAIL  ' + name + ': got ' + a + ', want ' + b);
}

// ---- a tracker on a plain in-memory state ---------------------------------------------------
function rig(declared, saved) {
  let t = 1000;
  const S = C.newState('דנה לוי', '0527654321', 1, t, 'A1');
  const session = {};
  const finals = [], changes = [];
  const items = () => C.effectiveItems(session, saved || {});
  const tr = C.createTracker({
    load: () => S, save: () => {}, items, now: () => (t += 1000),
    final: (st, id, r) => finals.push(C.makeEvent(st, id, r)), changed: (type, id) => changes.push(type + ':' + id)
  });
  const declare = (list) => list.forEach((x) => { const it = C.normItem(x); session[it.id] = it; });
  if (declared) declare(declared);
  return { S, tr, finals, changes, items, declare, sum: () => C.summarize(S, items()) };
}

const LEARN = [
  { id: 'learn.s1.q1', group: 'learn26', pts: 2, kind: 'mc', titleHe: 'שאלה <b>1</b>', skillHe: 'מוליכה או לא' },
  { id: 'learn.s1.q2', group: 'learn26', pts: 3, kind: 'num', titleHe: 'שאלה 2', skillHe: 'חישוב זרם' },
  { id: 'learn.s6.q1', group: 'learn28', pts: 3, kind: 'num', titleHe: 'נורית', skillHe: 'נגד הגבלה' },
  { id: 'learn.s8.q1', group: 'learn28', pts: 3, kind: 'num', titleHe: 'זנר', skillHe: 'זנר', optional: true }
];
const WS = [
  { id: 'ws.m21-11.a', group: 'ws26', pts: 3, kind: 'num', titleHe: 'סעיף א', skillHe: 'חישוב זרם' },
  { id: 'ws.m21-11.b', group: 'ws26', pts: 2, kind: 'mc', titleHe: 'סעיף ב', skillHe: 'מוליכה או לא' },
  { id: 'ws.b24-3.a', group: 'ws28', pts: 4, kind: 'num', titleHe: 'בגרות', skillHe: 'נגד הגבלה' }
];

// ---- the scoring rule (the guided runner's) ---------------------------------------------------
eq('worth: clean', C.worth(3, { wrong: 0, hints: 0 }), 3);
eq('worth: one wrong', C.worth(3, { wrong: 1, hints: 0 }), 2);
eq('worth: wrong and hint', C.worth(3, { wrong: 1, hints: 1 }), 1);
eq('worth: floor of one', C.worth(3, { wrong: 5, hints: 2 }), 1);
eq('worth: revealed', C.worth(4, { s: 'revealed', wrong: 0, hints: 0 }), 0);
eq('worth: no points', C.worth(0, { wrong: 0, hints: 0 }), 0);
eq('worth: drill item of 1', C.worth(1, { wrong: 0, hints: 0 }), 1);

// ---- records: wrong then right, hints, first result counts ---------------------------------
{
  const R = rig(LEARN.concat(WS));
  eq('get: unknown item is open with its points', R.tr.get('learn.s1.q2'), { state: 'open', wrong: 0, hints: 0, earned: 0, pts: 3, attempts: [] });
  R.tr.wrong('learn.s1.q2', '12.5');
  R.tr.wrong('learn.s1.q2', ' ');
  eq('wrong: counted, the blank answer text is not kept', [R.tr.get('learn.s1.q2').wrong, R.tr.get('learn.s1.q2').attempts], [2, ['12.5']]);
  const a = R.tr.solved('learn.s1.q2', '9.3', '9.3 mA');
  eq('solved after two wrong: 3 - 2 = 1, first', a, { earned: 1, pts: 3, first: true });
  const b = R.tr.solved('learn.s1.q2', '9.3', '9.3 mA');
  eq('solved again: same result, not first', b, { earned: 1, pts: 3, first: false });
  R.tr.wrong('learn.s1.q2', '1'); R.tr.hint('learn.s1.q2');
  eq('after final: wrong and hint change nothing', [R.tr.get('learn.s1.q2').wrong, R.tr.get('learn.s1.q2').hints, R.tr.get('learn.s1.q2').state], [2, 0, 'solved']);
  eq('one event per final item', R.finals.length, 1);
  const ev = R.finals[0];
  eq('event shape', [ev.key, ev.stepId, ev.station, ev.kind, ev.attempts, ev.expected, ev.wrong, ev.hints, ev.revealed, ev.earned, ev.pts, ev.unit],
    ['A1|learn.s1.q2', 'learn.s1.q2', 'learn26', 'num', '12.5 ; 9.3', '9.3 mA', 2, 0, 0, 1, 3, '']);
  eq('event sec: from the first wrong answer to the solution (clock ticks 1 s per call)', ev.sec, 1);

  R.tr.hint('ws.m21-11.a');
  eq('hint then right: 3 - 1', R.tr.solved('ws.m21-11.a', '5', '5 mA').earned, 2);
  eq('mc clean: full', R.tr.solved('learn.s1.q1', 'ב', 'ב').earned, 2);
  R.tr.hint('ws.b24-3.a');
  eq('revealed: 0', R.tr.revealed('ws.b24-3.a', '450 Ω'), { earned: 0, pts: 4, first: true });
  eq('revealed: state', R.tr.get('ws.b24-3.a').state, 'revealed');
  eq('solved after revealed: stays 0, not first', R.tr.solved('ws.b24-3.a', '450', '450').first, false);
  eq('revealed event flag', R.finals[R.finals.length - 1].revealed, 1);
  eq('title is plain text', R.finals.filter((e) => e.stepId === 'learn.s1.q1')[0].title, 'שאלה 1');
  R.tr.solved('learn.s8.q1', '5.1', '5.1 V');      // optional: earns, not in max

  const sm = R.sum();
  // fixed groups: learn26 2+1, learn28 0 + optional 3, ws26 2, ws28 0
  eq('score = earned in the four groups, optional included', sm.score, 2 + 1 + 3 + 2 + 0);
  eq('max = declared non-optional points', sm.max, 2 + 3 + 3 + 3 + 2 + 4);
  eq('pct', sm.pct, Math.round(100 * 8 / 17));
  eq('learn28 group', sm.groups.learn28, { earned: 3, max: 3, done: 1, total: 2, optionalEarned: 3 });
  eq('ws28 group', sm.groups.ws28, { earned: 0, max: 4, done: 1, total: 1, optionalEarned: 0 });
  eq('done / total count declared items', [sm.done, sm.total], [5, 7]);
  eq('totals of wrong and hints', [sm.wrong, sm.hints, sm.revealed], [2, 2, 1]);
  eq('change events fired for every final item', R.changes.length, 5);
  // skills: "נגד הגבלה" 0/4, "חישוב זרם" 3/6 = 0.5, "מוליכה או לא" 2/2, "זנר" 3/3
  eq('weak: below 60%, weakest first', sm.weak, ['נגד הגבלה', 'חישוב זרם']);
}

// ---- the free group ------------------------------------------------------------------------------
{
  const R = rig(LEARN);
  eq('drill right: 1', R.tr.free({ id: 'drill.1', pts: 1, kind: 'mc', titleHe: 'אימון', skillHe: 'מוליכה או לא' }, { ok: true, wrong: 0 }).earned, 1);
  eq('drill wrong: 0', R.tr.free({ id: 'drill.2', pts: 1, kind: 'mc', titleHe: 'אימון' }, { ok: false, wrong: 1, answerText: 'א', expectedText: 'ב' }).earned, 0);
  eq('random part with a wrong and a hint: floor 1', R.tr.free({ id: 'rand.series.1.a', pts: 2, titleHe: 'מחולל' }, { ok: true, wrong: 1, hints: 1 }).earned, 1);
  eq('random part revealed: 0', R.tr.free({ id: 'rand.series.1.b', pts: 2, titleHe: 'מחולל' }, { ok: false, revealed: true }).earned, 0);
  eq('the same free id twice: not first', R.tr.free({ id: 'drill.1', pts: 1 }, { ok: true }).first, false);
  eq('a free item cannot pretend to be another group', R.S.items['drill.1'].g, 'free');
  const sm = R.sum();
  eq('free: earned out of the points answered', [sm.groups.free.earned, sm.groups.free.max, sm.groups.free.done, sm.groups.free.total], [2, 6, 4, 4]);
  eq('free does not enter score or max', [sm.score, sm.max], [0, 2 + 3 + 3]);
  const w = C.wireSummary(sm);
  eq('wire: free column present when answered', w.stations.free, { earned: 2, max: 6, done: 4, total: 4 });
  eq('wire: empty groups are left out (the sheet column stays empty)', Object.keys(w.stations), ['learn26', 'learn28', 'free']);
  eq('wire: revealed counts only shown solutions', w.revealed, 1);
  const free0 = C.wireSummary(rig(LEARN).sum());
  eq('wire: no free column before any practice', 'free' in free0.stations, false);
}

// ---- declared later, never declared, catalogue per group ----------------------------------
{
  const saved = {};
  WS.forEach((x) => { const it = C.normItem(x); saved[it.id] = it; });
  saved['ws.old-1.a'] = C.normItem({ id: 'ws.old-1.a', group: 'ws26', pts: 3, titleHe: 'ישן' });
  const R = rig(null, saved);
  // a record restored before any tab declared
  R.S.items['learn.s1.q2'] = { s: 'solved', wrong: 0, hints: 0, earned: 3, pts: 3, attempts: ['9.3'], g: 'learn26', title: 'שאלה 2', skill: 'חישוב זרם', kind: 'num' };
  R.S.items['ws.gone.a'] = { s: 'solved', wrong: 0, hints: 0, earned: 2, pts: 2, attempts: [], g: 'ws28', title: 'הוסר', kind: 'num' };
  eq('restored record is found before declare', R.tr.get('learn.s1.q2').state, 'solved');
  let sm = R.sum();
  eq('before the learn tab mounts: the saved workshop catalogue gives the workshop max (stale item included)', sm.max, 3 + 2 + 4 + 3);
  eq('a record restored before declare counts in its group', sm.groups.learn26.earned, 3);
  R.declare(LEARN);
  eq('declared later: still found', R.tr.get('learn.s1.q2'), { state: 'solved', wrong: 0, hints: 0, earned: 3, pts: 3, attempts: ['9.3'] });
  R.declare(WS);
  sm = R.sum();
  eq('after the workshop declares: its groups replace the saved catalogue (stale item out of max)', sm.max, 2 + 3 + 3 + 3 + 2 + 4);
  eq('a record never declared is kept, counts its earned, adds nothing to max / total', [sm.groups.ws28.earned, sm.groups.ws28.max, sm.groups.ws28.total, sm.groups.ws28.done], [2, 4, 1, 0]);
  eq('the record itself is kept', !!R.S.items['ws.gone.a'], true);
}

// ---- head, sign-in validation, phone --------------------------------------------------------
{
  const S = C.newState('דנה לוי', '0527654321', 2, 5, 'X9');
  const h = C.head(S, 'dev');
  eq('head', [h.attemptId, h.attemptNo, h.student, h.phone, h.device], ['X9', 2, 'דנה לוי', '0527654321', 'dev']);
  eq('stationTitles: the five groups in the fixed order', h.stationTitles.map((t) => t[0]), ['learn26', 'learn28', 'ws26', 'ws28', 'free']);
  eq('phone: hyphens and spaces', C.normPhone('052-765 4321'), '0527654321');
  eq('phone: +972', C.normPhone('+972 54 111 2233'), '0541112233');
  eq('phone: too short', C.normPhone('12345'), '');
  eq('phone: landline refused', C.normPhone('02-6543210'), '');
  eq('sign-in: ok', C.validateSignIn('  דנה ', 'לוי  כהן', '0527654321', true), { name: 'דנה לוי כהן', phone: '0527654321' });
  eq('sign-in: short name', C.validateSignIn('ד', 'לוי', '0527654321', true).field, 'first');
  eq('sign-in: bad phone', C.validateSignIn('דנה', 'לוי', '123', true).field, 'phone');
  eq('sign-in: a name cannot start a formula', C.validateSignIn('=HYPERLINK("x")', '+לוי', '0527654321', true).name, 'HYPERLINK("x") לוי');
  eq('sign-in: only formula signs is no name', C.validateSignIn('==', 'לוי', '0527654321', true).field, 'first');
  eq('sign-in: no phone asked', C.validateSignIn('דנה', 'לוי', '', false), { name: 'דנה לוי', phone: '' });
  eq('summaryKey ignores the time', C.summaryKey(Object.assign(C.summarize(Object.assign({}, S, { activeSec: 10 }), {}), {})) === C.summaryKey(C.summarize(Object.assign({}, S, { activeSec: 99 }), {})), true);
}

console.log((failed ? failed + ' failed, ' : '') + passed + ' passed');
console.log(failed ? 'test_track: FAILED' : 'test_track: all passed');
process.exit(failed ? 1 : 0);
