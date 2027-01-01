/**
 * guided/lib.js - small helpers shared by the content file and the panel adapters (window.GuidedLib).
 * Loaded first. An activity built on a simulator engine that already has these can use its own.
 *
 *   L(str)  a formula, a number with a unit or a Latin term inside Hebrew text: isolated left-to-right
 *   T(str)  the same for a short Latin term (a name such as RC or CPU)
 *   validateNumber(raw, expected, unit, traps)  the tolerant numeric check with "trap" messages
 *   hashSeed / rng / normName / pick            deterministic personal values from the student's name
 */
(function (global) {
  'use strict';

  function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  const L = (str) => '<bdi dir="ltr" class="ltr-inline">' + escapeHtml(str) + '</bdi>';
  const T = (str) => '<bdi dir="ltr" class="ltr-term">' + escapeHtml(str) + '</bdi>';

  /** 12.50 -> "12.5", 3 -> "3": a number as a student would write it, at most `digits` decimals. */
  const num = (x, digits) => String(Number(Number(x).toFixed(digits === undefined ? 2 : digits)));

  /**
   * Numeric answers are accepted within 2.4 percent or 0.05, whichever is larger: a rounded
   * intermediate result must not fail a student who worked correctly.
   * traps: [{ val, msgHtml }] - typical wrong results and what to say about each.
   * opts.signMsgHtml - said when only the sign is wrong (omit to treat it as any wrong answer).
   */
  function validateNumber(raw, expected, unit, traps, opts) {
    const cleaned = String(raw === undefined || raw === null ? '' : raw).trim().replace(/−/g, '-').replace(/,/g, '.');
    const val = Number(cleaned);
    if (!cleaned || !Number.isFinite(val)) return { status: 'wrong', feedbackHe: 'הקלידו מספר.' };
    const tol = Math.max(0.05, Math.abs(expected) * 0.024);
    if (Math.abs(val - expected) <= tol) {
      return { status: 'correct', feedbackHe: 'מצוין! התשובה נכונה (' + L(num(expected) + (unit ? ' ' + unit : '')) + ').' };
    }
    if (opts && opts.signMsgHtml && Math.abs(expected) > 0.5 && Math.abs(val + expected) <= tol) {
      return { status: 'wrong', feedbackHe: opts.signMsgHtml };
    }
    const list = traps || [];
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (Number.isFinite(t.val) && Math.abs(val - t.val) <= Math.max(0.06, Math.abs(t.val) * 0.03)) return { status: 'wrong', feedbackHe: t.msgHtml };
    }
    return { status: 'wrong', feedbackHe: '' };          // the runner says "not exact, check the calculation"
  }

  // ---- personal values: the same name always gets the same numbers, on every device ----
  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const normName = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
  /** A picker bound to one student: personalPicker('my-activity-v1', name)(array) -> one item of the array. */
  function personalPicker(salt, fullName) {
    const seed = hashSeed(salt + '|' + normName(fullName));
    const r = rng(seed);
    const pick = (arr) => arr[Math.floor(r() * arr.length)];
    pick.seed = seed;
    return pick;
  }

  global.GuidedLib = { escapeHtml, L, T, num, validateNumber, hashSeed, rng, normName, personalPicker };
})(typeof window !== 'undefined' ? window : globalThis);
