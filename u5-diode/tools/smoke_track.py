"""Browser test of the lab's sign-in, scoring and reporting (track.js) against the real guided/gas/Code.gs.

The lab page is pointed at guided/tools/gas_sim.js (Code.gs under Node behind a local server) instead of
Google by replacing guided/config.js, as guided/tools/smoke_test.py does. Then:
  1. sign in; a learn question answered wrong then right, a workshop part with a hint: the step rows and
     the student's submission row in the sheet
  2. reload: chip, score and the items' final states restored, no duplicate rows
  3. the sheet is down: items queue and the chip says so; back up: they arrive once (also with a second tab)
  4. a guest and the teacher's preview send nothing
  5. "סיימתי" sets the submitted status; signing out and in again with the same name and phone brings the
     same attempt back (its score and final items, the same row in the sheet)
  6. the guided activity (guided.html) then offers the same name and phone
  7. no console errors; the dialog and the panel are used at 390 px; screenshots, light and dark
  8. storage blocked (private mode): the page keeps working and still reports
  9. one device, two students (nothing of the first shows or counts for the second; his unsent work arrives
     under his name; he gets his attempt back), the same wrong answer twice counts once, a half-done
     sign-out, storage full, and the lab without track.js

While the learn and workshop tabs do not call DiodeTrack yet, check 1 drives the API from the page; once
both files contain "DiodeTrack." it uses the real tabs (or force it with TRACK_UI=1 / TRACK_UI=0).

usage, from the unit folder (u5-diode):
        python3 -m http.server 8765 --bind 127.0.0.1 &
        node guided/tools/gas_sim.js 8766 &          (restart it before every run)
        python3 tools/smoke_track.py [screenshots folder]
"""
import json, os, re, sys, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

SITE = os.environ.get("TRACK_SITE", "http://127.0.0.1:8765")
GAS = os.environ.get("TRACK_GAS", "http://127.0.0.1:8766")
LAB = SITE + "/index.html"
SHOTS = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/track_shots"); SHOTS.mkdir(parents=True, exist_ok=True)
HERE = Path(__file__).resolve().parent.parent
CONFIG = "window.GUIDED_CONFIG = { endpoint: '%s/', wrongCost: 1, minSolved: 1, revealAfterWrong: 3, askPhone: true };" % GAS
SFX = " - דיודה מעבדה"
SUB, STEPS = "הגשות" + SFX, "צעדים" + SFX

def has_hooks():
    env = os.environ.get("TRACK_UI")
    if env in ("0", "1"): return env == "1"
    # the tabs call the tracker through a guarded helper: tcall('solved', ...)
    return all(re.search(r"DiodeTrack\.|tcall\('solved'", (HERE / f).read_text(encoding="utf-8")) for f in ("learn.js", "workshop.js"))
UI = has_hooks()

fails = []
current = ["setup"]
def check(cond, msg):
    print(("ok   " if cond else "FAIL ") + msg)
    if not cond: fails.append(msg)
    return cond
def state(): return json.loads(urllib.request.urlopen(GAS + "/__state").read())["sheets"]
def gas(path): urllib.request.urlopen(GAS + path).read()
def table(name):
    rows = state().get(name, [])
    if not rows: return [], {}
    return rows[1:], {h: i for i, h in enumerate(rows[0])}
def wait_until(fn, timeout=15, step=0.3):
    end = time.time() + timeout
    while time.time() < end:
        v = fn()
        if v: return v
        time.sleep(step)
    return fn()

errors = []
gas_requests = []
sheet_down = [False]
def watch(page, label):
    def on_console(m):
        if m.type != "error": return
        url = (m.location or {}).get("url", "")
        # an illustration that is not generated yet removes itself (by design); the sheet being down on purpose (check 3) is not an error
        if m.text.startswith("Failed to load resource") and re.search(r"/(guided/)?img/[^/]+\.(webp|png)$", url): return
        if sheet_down[0] and (GAS in m.text or url.startswith(GAS)): return
        errors.append(f"[{label}] {m.text}")
    page.on("console", on_console)
    page.on("pageerror", lambda e: errors.append(f"[{label}] {e}"))
    page.on("request", lambda r: gas_requests.append((label, r.url)) if r.url.startswith(GAS) else None)

def new_ctx(browser, w=1440, h=900, blocked=False):
    ctx = browser.new_context(viewport={"width": w, "height": h}, locale="he-IL", device_scale_factor=1 if w > 600 else 2)
    ctx.route("**/guided/config.js", lambda r: r.fulfill(body=CONFIG, content_type="application/javascript"))
    if blocked:
        ctx.add_init_script("""(() => { const no = { get() { throw new DOMException('blocked', 'SecurityError'); } };
          Object.defineProperty(window, 'localStorage', no); Object.defineProperty(window, 'sessionStorage', no); })();""")
    return ctx

def dialog_open(page): return page.evaluate("() => { const o = document.querySelector('.trk-overlay'); return !!o && !o.hidden; }")
def chip(page): return " ".join(page.inner_text("#track-chip").split())
def shot(page, name, full=False):
    page.wait_for_timeout(250); page.screenshot(path=str(SHOTS / name), full_page=full)
def dark(page, on=True):
    page.evaluate("(on) => { document.documentElement.setAttribute('data-theme', on ? 'dark' : 'light'); }", on)
def sign_in(page, first, last, phone):
    page.wait_for_selector(".trk-overlay:not([hidden]) #trk-first")
    page.fill("#trk-first", first); page.fill("#trk-last", last); page.fill("#trk-phone", phone)
    page.press("#trk-phone", "Enter")            # Enter submits
    page.wait_for_function("() => window.DiodeTrack.student() !== null", timeout=5000)
def synced(page, timeout=15000):
    page.wait_for_function("() => window.DiodeTrack.pending() === 0 && document.querySelector('#track-chip .trk-sync.trk-ok') !== null", timeout=timeout)

# The items used when the tabs are not wired yet (declared by the test as the tabs would).
API_ITEMS = [
    {"id": "learn.s1.q1", "group": "learn21", "pts": 2, "kind": "mc", "titleHe": "תחנה 1 - שאלה 1", "skillHe": "מוליכה או לא"},
    {"id": "learn.s1.q2", "group": "learn21", "pts": 3, "kind": "num", "titleHe": "תחנה 1 - שאלה 2", "skillHe": "חישוב הזרם"},
    {"id": "learn.s6.q1", "group": "learn22", "pts": 3, "kind": "num", "titleHe": "תחנה 6 - שאלה 1", "skillHe": "נגד הגבלה"},
    {"id": "learn.s8.q1", "group": "learn22", "pts": 3, "kind": "num", "titleHe": "תחנה 8 - זנר", "skillHe": "זנר", "optional": True},
]
WS_ITEMS = [
    {"id": "ws.m21-11.a", "group": "ws21", "pts": 3, "kind": "num", "titleHe": "תרגיל 11 - סעיף א", "skillHe": "חישוב הזרם"},
    {"id": "ws.m21-11.b", "group": "ws21", "pts": 2, "kind": "mc", "titleHe": "תרגיל 11 - סעיף ב", "skillHe": "מוליכה או לא"},
    {"id": "ws.b24-3.a", "group": "ws22", "pts": 4, "kind": "num", "titleHe": "בגרות 2024 - סעיף א", "skillHe": "נגד הגבלה"},
]

def declare_api(page):
    """The tabs declare their items when the page loads; only when they do not yet, the test declares stand-ins."""
    page.wait_for_timeout(100)
    if not page.evaluate("() => ['learn21', 'learn22', 'ws21', 'ws22'].every(g => DiodeTrack.items().some(i => i.group === g))"):
        page.evaluate("([a, b]) => { DiodeTrack.declare(a); DiodeTrack.declare(b); }", [API_ITEMS, WS_ITEMS])

def pick(page, group, kind=None, optional=False, exclude=()):
    it = page.evaluate("""([g, k, o, ex]) => DiodeTrack.items().filter(i => i.group === g && (!k || i.kind === k) && !!i.optional === o && !ex.includes(i.id))[0] || null""",
                       [group, kind, optional, list(exclude)])
    if not it: raise RuntimeError(f"no declared item in {group} ({kind}, optional={optional})")
    return it["id"]
ID = {}
def choose_ids(page):
    declare_api(page)
    ID["learn"] = pick(page, "learn21", "num")
    ID["learn_mc"] = pick(page, "learn21", "mc")
    ID["learn_ui"] = pick(page, "learn21", "mc", exclude=(ID["learn_mc"],))
    if UI:
        ID["ws_ui"] = page.evaluate("""() => { const X = window.DiodeExercises, E = window.DiodeEngine;
            for (const ex of X.EXERCISES) { if (ex.lesson !== 21 || ex.optional) continue;
              const i = ex.parts.findIndex((p) => p.kind === 'num' && p.hints && p.hints.length);
              if (i === 0) return { ex: ex.id, i, id: X.scoring.trackId(ex, ex.parts[i]), answer: E.smart(ex.parts[i].expected) }; }
            return null; }""")
        if not ID["ws_ui"]: raise RuntimeError("no meeting-21 exercise whose first part is numeric with a hint")
        ID["ws"] = ID["ws_ui"]["id"]
    else:
        ID["ws"] = pick(page, "ws21", "num")
    ID["learn22"] = pick(page, "learn22", None)
    ID["ws_more"] = pick(page, "ws21", None, exclude=(ID["ws"],))
    ID["ws22"] = pick(page, "ws22", None)
    ID["optional"] = pick(page, "learn22", None, optional=True)
    print("   items used:", ID)

# ------------------------------------------------------------------------------------------------
# check 1 through the API (the tabs' calls, made from the page)
def learn_wrong_then_right_api(page):
    page.evaluate("(i) => { DiodeTrack.wrong(i, '12.5'); DiodeTrack.solved(i, '9.3', '9.3 mA'); }", ID["learn"])
    return ID["learn"]
def ws_hint_then_right_api(page):
    page.evaluate("(i) => { DiodeTrack.hint(i); DiodeTrack.solved(i, '5', '5 mA'); }", ID["ws"])
    return ID["ws"]

# check 1 through the real tabs (filled in once learn.js and workshop.js call DiodeTrack)
def learn_wrong_then_right_ui(page):
    return ui_learn(page)
def ws_hint_then_right_ui(page):
    return ui_workshop(page)

OK_INDEX = {}
def ok_index(qid):
    """The right option of a learn multiple-choice question, found in the teacher's preview (nothing is recorded
    there): the page itself must not mark the right option in the DOM."""
    if qid in OK_INDEX: return OK_INDEX[qid]
    c = new_ctx(browser); pv = c.new_page()
    pv.goto(LAB + "?preview=1"); pv.evaluate("(s) => DiodeApp.go('learn', { station: s })", qid.split(".")[1])
    row = f".lrn-q[data-qid='{qid}']"
    pv.wait_for_selector(row, state="visible", timeout=8000)
    n = pv.locator(f"{row} .mc-option").count()
    for k in range(n):
        pv.click(f"{row} .mc-option >> nth={k}")
        if pv.locator(f"{row} .mc-option.correct").count(): OK_INDEX[qid] = k; break
    c.close()
    return OK_INDEX[qid]

def ui_learn(page):
    """Learn station 1: a multiple-choice "check yourselves" question, a wrong option and then the right one."""
    qid = ID["learn_ui"]; st = qid.split(".")[1]
    k = ok_index(qid)
    page.evaluate("(s) => DiodeApp.go('learn', { station: s })", st)
    row = f".lrn-q[data-qid='{qid}']"
    page.wait_for_selector(row, state="visible", timeout=8000)
    page.locator(row).scroll_into_view_if_needed()
    check(page.locator(f"{row} [data-ok]").count() == 0, "learn: the options do not carry the right answer in the page")
    page.click(f"{row} .mc-option >> nth={1 if k == 0 else 0}")
    page.wait_for_selector(f"{row} .mc-option.wrong")
    page.click(f"{row} .mc-option >> nth={k}")
    page.wait_for_selector(f"{row}.is-solved")
    shot(page, "ui_learn_question.png")
    return qid
def ui_workshop(page):
    """A curated meeting-21 exercise: open a hint on its first (numeric) part, then answer it right."""
    w = ID["ws_ui"]
    page.evaluate("(id) => DiodeApp.go('workshop', { view: 'curated', id })", w["ex"])
    part = f"[data-panel='curated'] .ws-ex[data-ex='{w['ex']}'] .ws-part[data-i='{w['i']}']"
    page.wait_for_selector(part, state="visible", timeout=8000)
    page.locator(part).scroll_into_view_if_needed()
    page.click(f"{part} [data-do='hint']")
    page.fill(f"{part} .subq-input", str(w["answer"]))
    page.click(f"{part} [data-do='check']")
    page.wait_for_selector(f"{part}.ws-done")
    shot(page, "ui_workshop_part.png")
    return w["id"]
def ui_restored_check(page, learn_id, ws_id):
    ui_learn_open = learn_id.split(".")[1]
    page.evaluate("(s) => DiodeApp.go('learn', { station: s })", ui_learn_open)
    page.wait_for_selector(f".lrn-q[data-qid='{learn_id}']", state="visible", timeout=8000)
    check(page.is_visible(f".lrn-q[data-qid='{learn_id}'].is-solved"), "reload: the learn question is drawn solved")
    w = ID["ws_ui"]
    page.evaluate("(id) => DiodeApp.go('workshop', { view: 'curated', id })", w["ex"])
    part = f"[data-panel='curated'] .ws-ex[data-ex='{w['ex']}'] .ws-part[data-i='{w['i']}']"
    page.wait_for_selector(part, state="visible", timeout=8000)
    check(page.is_visible(f"{part}.ws-done"), "reload: the workshop part is drawn final")
    page.evaluate("() => DiodeApp.go('home')")

def solve_api(page, item_id, text="1", expected="1"):
    page.evaluate("([i, t, e]) => DiodeTrack.solved(i, t, e)", [item_id, text, expected])

# ------------------------------------------------------------------------------------------------
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True, args=["--no-sandbox"])
    print("mode:", "the real learn and workshop tabs" if UI else "API calls from the page (the tabs' hooks are not in yet)")
    sub0, _ = table(SUB); steps0, _ = table(STEPS)
    base_sub, base_steps = len(sub0), len(steps0)

    # ---- 1. sign in, answer, rows in the sheet ------------------------------------------------
    ctx = new_ctx(browser)
    page = ctx.new_page(); watch(page, "student")
    page.goto(LAB); page.wait_for_selector(".trk-overlay:not([hidden])")
    check(dialog_open(page), "first visit: the sign-in dialog is open")
    check(page.evaluate("() => document.activeElement && document.activeElement.id") == "trk-first", "the first field has the focus")
    for _ in range(9): page.keyboard.press("Tab")
    check(page.evaluate("() => document.querySelector('.trk-dialog').contains(document.activeElement)"), "Tab keeps the focus inside the dialog")
    page.keyboard.press("Shift+Tab"); page.keyboard.press("Shift+Tab")
    check(page.evaluate("() => document.querySelector('.trk-dialog').contains(document.activeElement)"), "Shift+Tab keeps the focus inside the dialog")
    check(page.evaluate("() => document.querySelector('main').inert === true"), "the page behind the dialog is inert")
    shot(page, "dialog_1440_light.png")
    page.click(".trk-go")
    check("שם פרטי" in page.inner_text("#trk-err"), "empty name is refused")
    page.fill("#trk-first", "דנה"); page.fill("#trk-last", "לוי"); page.fill("#trk-phone", "12345"); page.press("#trk-phone", "Enter")
    check("טלפון" in page.inner_text("#trk-err"), "a bad phone number is refused")
    shot(page, "dialog_1440_error.png")
    sign_in(page, "דנה", "לוי", "052-765 4321")
    check(not dialog_open(page), "after sign-in the dialog is closed")
    check(page.evaluate("() => document.querySelector('main').inert") is False, "the page is usable again")
    check(page.evaluate("() => DiodeTrack.student()") == {"name": "דנה לוי", "phone": "0527654321"}, "student() = name and normalised phone")
    attempt1 = page.evaluate("() => JSON.parse(localStorage.getItem('u5-diode-lab.state.v1')).attemptId")
    choose_ids(page)
    if UI:
        learn_id = learn_wrong_then_right_ui(page)
        ws_id = ws_hint_then_right_ui(page)
    else:
        learn_id = learn_wrong_then_right_api(page)
        ws_id = ws_hint_then_right_api(page)
    got = page.evaluate("([a, b]) => [DiodeTrack.get(a), DiodeTrack.get(b)]", [learn_id, ws_id])
    print("   items:", learn_id, got[0], "|", ws_id, got[1])
    check(got[0]["state"] == "solved" and got[0]["wrong"] == 1 and got[0]["earned"] == max(1, got[0]["pts"] - 1), f"learn item: wrong 1, earned {got[0]['earned']} of {got[0]['pts']}")
    check(got[1]["state"] == "solved" and got[1]["hints"] >= 1 and got[1]["earned"] == max(1, got[1]["pts"] - got[1]["hints"] - got[1]["wrong"]), f"workshop item: hints {got[1]['hints']}, earned {got[1]['earned']} of {got[1]['pts']}")
    synced(page)
    sm = page.evaluate("() => DiodeTrack.summary()")
    steps, HS = table(STEPS)
    mine = [r for r in steps if r[HS["מזהה ניסיון"]] == attempt1]
    by = {r[HS["מזהה שלב"]]: r for r in mine}
    for iid, g in ((learn_id, got[0]), (ws_id, got[1])):
        r = by.get(iid)
        check(r is not None and r[HS["ניסיונות שגויים"]] == g["wrong"] and r[HS["רמזים שנפתחו"]] == g["hints"] and r[HS["נקודות"]] == g["earned"] and r[HS["מתוך"]] == g["pts"],
              f"step row {iid}: " + (f"wrong={r[HS['ניסיונות שגויים']]} hints={r[HS['רמזים שנפתחו']]} earned={r[HS['נקודות']]} pts={r[HS['מתוך']]} station='{r[HS['תחנה']]}'" if r else "missing"))
    check(len(mine) == len(by), "no duplicate step rows")
    subs, H = table(SUB)
    row = [r for r in subs if r[H["מזהה ניסיון"]] == attempt1]
    check(len(row) == 1, f"one submission row for the attempt ({len(row)})")
    if row:
        r = row[0]
        groups = [r[H[f"תחנה {i}"]] for i in range(1, 6)]
        print("   submission:", r[H["שם"]], r[H["טלפון"]], r[H["ציון"]], "/", r[H["מתוך"]], groups, r[H["מצב"]])
        check(r[H["שם"]] == "דנה לוי" and r[H["טלפון"]] == "'0527654321", "row: name and phone")
        check(r[H["ציון"]] == sm["score"] and r[H["מתוך"]] == sm["max"] and sm["max"] > 0, f"row: score {r[H['ציון']]} / {r[H['מתוך']]} = the page's summary")
        check(r[H["ציון"]] == got[0]["earned"] + got[1]["earned"], "row: score = the two items' points")
        want = []
        for g in ("learn21", "learn22", "ws21", "ws22", "free"):
            x = sm["groups"][g]; want.append(f"{x['earned']} / {x['max']}" if x["max"] else ("בוצע" if x["total"] and x["done"] == x["total"] else ""))
        check(groups == want, f"row: the five group columns {groups}")
        check(r[H["מצב"]] == "בתהליך" and r[H["ניסיון"]] == 1, "row: in progress, attempt 1")
    check("דנה לוי" in chip(page) and f"{sm['score']} נק'" in chip(page) and "נשלח" in chip(page), f"chip: name, score, sent ({chip(page)})")
    page.set_viewport_size({"width": 1440, "height": 900}); shot(page, "chip_student_1440.png")

    # ---- 2. reload -----------------------------------------------------------------------------
    n_steps = len(table(STEPS)[0]); n_sub = len(table(SUB)[0])
    page.reload(); page.wait_for_selector("#track-chip .trk-student")
    check(not dialog_open(page), "reload: no dialog")
    check(page.evaluate("() => DiodeTrack.summary().score") == sm["score"], "reload: the score is restored")
    check(f"{sm['score']} נק'" in chip(page), f"reload: the chip shows the score before any tab is opened ({chip(page)})")
    got2 = page.evaluate("([a, b]) => [DiodeTrack.get(a), DiodeTrack.get(b)]", [learn_id, ws_id])
    check(got2 == got, "reload: the items' final states are restored")
    if UI: ui_restored_check(page, learn_id, ws_id)
    page.wait_for_timeout(2500)
    check(len(table(STEPS)[0]) == n_steps and len(table(SUB)[0]) == n_sub, "reload: no duplicate rows")

    # ---- 3. the sheet is down ---------------------------------------------------------------
    declare_api(page)
    gas("/__up?on=0"); sheet_down[0] = True
    solve_api(page, ID["learn_mc"], "ב", "ב")
    page.evaluate("() => DiodeTrack.free({ id: 'drill.t1', pts: 1, kind: 'mc', titleHe: 'אימון מהיר', skillHe: 'מוליכה או לא' }, { ok: true, wrong: 0, answerText: 'מוליכה', expectedText: 'מוליכה' })")
    page.wait_for_timeout(2500)
    check("ממתין" in chip(page) or "שולח" in chip(page), f"sheet down: the chip says waiting ({chip(page)})")
    check(page.evaluate("() => DiodeTrack.pending()") > 0, "sheet down: the items are queued")
    check(len(table(STEPS)[0]) == n_steps, "sheet down: nothing arrived")
    shot(page, "chip_waiting_1440.png")
    # a second tab of the same student while the sheet is down
    page2 = ctx.new_page(); watch(page2, "second tab"); page2.goto(LAB); page2.wait_for_selector("#track-chip .trk-student")
    declare_api(page2)
    solve_api(page2, ID["learn22"], "300", "300 Ω")
    page2.wait_for_timeout(500)
    check(page.evaluate("(i) => DiodeTrack.get(i).state", ID["learn22"]) == "solved", "a second tab's item is seen by the first (one record)")
    gas("/__up?on=1")
    t0 = time.time()
    ok = wait_until(lambda: page.evaluate("() => DiodeTrack.pending()") == 0 and page2.evaluate("() => DiodeTrack.pending()") == 0, timeout=45, step=0.5)
    check(ok, f"sheet up again: the queue empties by itself ({time.time() - t0:.0f} s)")
    synced(page)
    page.wait_for_timeout(1500); sheet_down[0] = False
    steps, HS = table(STEPS)
    mine = [r[HS["מזהה שלב"]] for r in steps if r[HS["מזהה ניסיון"]] == attempt1]
    check(len(mine) == len(set(mine)), f"each item arrived once ({len(mine)} rows)")
    check({ID["learn_mc"], "drill.t1", ID["learn22"]} <= set(mine), "the queued items arrived")
    drill = [r for r in steps if r[HS["מזהה שלב"]] == "drill.t1"]
    check(bool(drill) and drill[0][HS["תחנה"]] == "אימון מהיר ומחולל" and drill[0][HS["נקודות"]] == 1, "the free practice row is in its own station")
    page2.close()
    subs, H = table(SUB)
    r = [x for x in subs if x[H["מזהה ניסיון"]] == attempt1][0]
    sm = page.evaluate("() => DiodeTrack.summary()")
    check(r[H["ציון"]] == sm["score"] and r[H["תחנה 5"]] == f"{sm['groups']['free']['earned']} / {sm['groups']['free']['max']}", f"row updated: score {r[H['ציון']]}, free column '{r[H['תחנה 5']]}' (not in the score)")

    # ---- 5. finish, then sign out and in again, at phone width ---------------------------------
    page.set_viewport_size({"width": 390, "height": 844})
    page.reload(); page.wait_for_selector("#track-chip .trk-student")
    shot(page, "chip_student_390.png")
    page.click("#track-chip .trk-chip")
    page.wait_for_selector(".trk-panel")
    page.wait_for_timeout(150)      # the panel moves the focus a moment after it opens
    check(page.evaluate("() => document.activeElement && document.activeElement.dataset.trk") == "close", "panel: the focus is on its close button")
    check(page.evaluate("() => { const d = document.querySelector('.trk-dialog').getBoundingClientRect(); return d.left >= 0 && d.right <= innerWidth; }"), "panel fits 390 px")
    shot(page, "panel_390_light.png", full=False)
    dark(page); shot(page, "panel_390_dark.png"); dark(page, False)
    page.click("[data-trk=finish]")
    page.wait_for_selector(".trk-submitted")
    ok = wait_until(lambda: [x for x in table(SUB)[0] if x[H["מזהה ניסיון"]] == attempt1][0][H["מצב"]] == "הוגש", timeout=10)
    check(ok, "סיימתי: the row's status is submitted")
    shot(page, "panel_390_submitted.png")
    page.keyboard.press("Escape")
    check(not dialog_open(page), "Escape closes the panel")
    # keep working after submitting
    before = page.evaluate("() => DiodeTrack.summary().score")
    declare_api(page)
    solve_api(page, ID["ws_more"], "ב", "ב")
    synced(page)
    r = [x for x in table(SUB)[0] if x[H["מזהה ניסיון"]] == attempt1][0]
    check(r[H["מצב"]] == "הוגש" and r[H["ציון"]] == page.evaluate("() => DiodeTrack.summary().score") and r[H["ציון"]] > before, "after submitting, more work updates the score and the row stays submitted")
    n_dana = len([x for x in table(SUB)[0] if x[H["שם"]] == "דנה לוי"])
    page.click("#track-chip .trk-chip"); page.wait_for_selector(".trk-panel")
    page.click("[data-trk=signout]")
    check(dialog_open(page) and page.is_visible(".trk-panel"), "sign-out asks once more")
    page.click("[data-trk=signout]")
    page.wait_for_selector(".trk-signin")
    check(page.evaluate("() => DiodeTrack.student()") is None, "signed out")
    shot(page, "dialog_390_light.png")
    dark(page); shot(page, "dialog_390_dark.png"); dark(page, False)
    check(page.evaluate("() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1"), "dialog: no horizontal overflow at 390 px")
    sign_in(page, "דנה", "לוי", "0527654321")
    attempt2 = page.evaluate("() => JSON.parse(localStorage.getItem('u5-diode-lab.state.v1')).attemptId")
    check(attempt2 == attempt1, "same name and phone again on this device: the same attempt comes back (no fresh start)")
    check(page.evaluate("() => DiodeTrack.summary().score") == r[H["ציון"]] and page.evaluate("(i) => DiodeTrack.get(i).state", ID["ws_more"]) == "solved",
          "same student back: the score and the final items are restored")
    synced(page)
    subs, H = table(SUB)
    check(len([x for x in subs if x[H["שם"]] == "דנה לוי"]) == n_dana and len([x for x in subs if x[H["מזהה ניסיון"]] == attempt1]) == 1,
          "same student back: no new row in the sheet")

    # ---- 6. the guided activity offers the same name and phone ---------------------------------
    g = ctx.new_page(); watch(g, "guided")
    g.goto(SITE + "/guided.html"); g.wait_for_selector("#first")
    vals = [g.input_value("#first"), g.input_value("#last"), g.input_value("#phone")]
    check(vals == ["דנה", "לוי", "0527654321"], f"guided.html offers the lab's name and phone {vals}")
    g.close()

    # ---- 4. guest and teacher's preview send nothing --------------------------------------------
    gctx = new_ctx(browser, 390, 844)
    gp = gctx.new_page(); watch(gp, "guest")
    gp.goto(LAB); gp.wait_for_selector(".trk-overlay:not([hidden])")
    gp.click("[data-trk=guest]")
    check(not dialog_open(gp) and "לא מזוהה" in chip(gp), f"guest: chip says not signed in ({chip(gp)})")
    shot(gp, "chip_guest_390.png")
    dark(gp); shot(gp, "chip_guest_390_dark.png"); dark(gp, False)
    declare_api(gp)
    res = gp.evaluate("""(i) => { DiodeTrack.wrong(i, '1'); const a = DiodeTrack.solved(i, '9.3', '9.3 mA');
        const b = DiodeTrack.free({ id: 'drill.g1', pts: 1 }, { ok: true }); return [a, b, DiodeTrack.get(i).state, DiodeTrack.student(), DiodeTrack.summary().score]; }""", ID["learn"])
    check(res[0]["first"] and res[0]["earned"] == max(1, res[0]["pts"] - 1) and res[2] == "solved" and res[3] is None and res[4] == res[0]["earned"], f"guest: the API answers as usual ({res})")
    if UI:
        ui_learn(gp)                                 # a guest answers through the real tab too
        check(gp.evaluate("(i) => DiodeTrack.get(i).state", ID["learn_ui"]) == "solved", "guest: the learn tab works (kept for this visit only)")
        gp.evaluate("() => DiodeApp.go('home')")
    gp.reload(); gp.wait_for_selector("#track-chip .trk-guest")
    check(not dialog_open(gp), "guest: a reload in the same tab does not ask again")
    gp.wait_for_timeout(2500)
    check(not [u for l, u in gas_requests if l == "guest"], "guest: no request to the sheet")
    gp.set_viewport_size({"width": 1440, "height": 900}); shot(gp, "chip_guest_1440.png")
    gp.click("#track-chip [data-trk=signin]"); gp.wait_for_selector(".trk-overlay:not([hidden]) #trk-first")
    gp.keyboard.press("Escape")
    check(not dialog_open(gp) and "לא מזוהה" in chip(gp), "guest: the sign-in can be closed again")
    pctx = new_ctx(browser)
    pp = pctx.new_page(); watch(pp, "preview")
    pp.goto(LAB + "?preview=1"); pp.wait_for_timeout(800)
    check(not dialog_open(pp), "preview: no dialog")
    check("תצוגת מורה" in chip(pp), f"preview: chip ({chip(pp)})")
    declare_api(pp)
    res = pp.evaluate("(i) => { DiodeTrack.hint(i); return [DiodeTrack.solved(i, '5', '5'), DiodeTrack.preview, DiodeTrack.student()]; }", ID["ws"])
    check(res[0]["first"] and res[0]["earned"] == max(1, res[0]["pts"] - 1) and res[1] is True and res[2] is None, f"preview: the API answers, preview=true, student=null ({res})")
    shot(pp, "chip_preview_1440.png")
    pp.click("#track-chip .trk-chip"); pp.wait_for_selector(".trk-panel"); shot(pp, "panel_preview_1440.png")
    pp.keyboard.press("Escape")
    pp.wait_for_timeout(2000)
    check(not [u for l, u in gas_requests if l == "preview"], "preview: no request to the sheet")

    # ---- 7 (desktop): panel and dialog, light and dark -----------------------------------------
    page.set_viewport_size({"width": 1440, "height": 900})
    declare_api(page)
    page.evaluate("([a, b, c]) => { DiodeTrack.hint(a); DiodeTrack.wrong(a, '3'); DiodeTrack.solved(a, '9.3', '9.3 mA'); DiodeTrack.revealed(b, '450 Ω'); DiodeTrack.solved(c, '5.1', '5.1 V'); }", [ID["learn"], ID["ws22"], ID["optional"]])
    synced(page)
    page.click("#track-chip .trk-chip"); page.wait_for_selector(".trk-panel")
    shot(page, "panel_1440_light.png"); dark(page); shot(page, "panel_1440_dark.png")
    page.keyboard.press("Escape"); shot(page, "chip_student_1440_dark.png"); dark(page, False)
    d2 = new_ctx(browser); dp = d2.new_page(); watch(dp, "dialog dark")
    dp.goto(LAB); dp.wait_for_selector(".trk-overlay:not([hidden])"); dark(dp); shot(dp, "dialog_1440_dark.png")

    # ---- 8. storage blocked ---------------------------------------------------------------------
    bctx = new_ctx(browser, blocked=True)
    bp = bctx.new_page(); watch(bp, "private mode")
    bp.goto(LAB); bp.wait_for_selector(".trk-overlay:not([hidden])")
    sign_in(bp, "נועה", "פרץ", "0541112233")
    declare_api(bp)
    bp.evaluate("(i) => DiodeTrack.solved(i, 'ב', 'ב')", ID["learn_mc"])
    ok = wait_until(lambda: any(r[table(STEPS)[1]["שם"]] == "נועה פרץ" for r in table(STEPS)[0]), timeout=10)
    check(ok, "storage blocked: the page works in memory and still reports")

    # ---- 9. one device, two students; repeated answers; a half-done sign-out; storage full; no track.js -----
    if UI:
        sctx = new_ctx(browser); sp = sctx.new_page(); watch(sp, "shared device")
        sp.goto(LAB); sign_in(sp, "עמית", "אור", "0501112233"); synced(sp)
        amit = sp.evaluate("() => JSON.parse(localStorage.getItem('u5-diode-lab.state.v1')).attemptId")
        w = ID["ws_ui"]
        wrong = sp.evaluate("(id) => { const ex = DiodeExercises.byId(id); return DiodeEngine.smart(ex.parts[0].expected * 3.7); }", w["ex"])
        sp.evaluate("(id) => DiodeApp.go('workshop', { view: 'curated', id })", w["ex"])
        part = f"[data-panel='curated'] .ws-ex[data-ex='{w['ex']}'] .ws-part[data-i='0']"
        sp.wait_for_selector(part, state="visible")
        sp.fill(f"{part} .subq-input", str(wrong)); sp.press(f"{part} .subq-input", "Enter"); sp.press(f"{part} .subq-input", "Enter")
        check(sp.evaluate("(i) => DiodeTrack.get(i).wrong", w["id"]) == 1, "workshop: the same wrong answer checked twice (Enter, Enter) counts once")
        sp.reload(); sp.wait_for_selector("#track-chip .trk-student")
        sp.evaluate("(id) => DiodeApp.go('workshop', { view: 'curated', id })", w["ex"]); sp.wait_for_selector(part, state="visible")
        sp.fill(f"{part} .subq-input", str(wrong)); sp.press(f"{part} .subq-input", "Enter")
        check(sp.evaluate("(i) => DiodeTrack.get(i).wrong", w["id"]) == 1, "workshop: ... and again after a reload, still once")
        lq = ID["learn"]; lrow = f".lrn-q[data-qid='{lq}']"
        sp.evaluate("(s) => DiodeApp.go('learn', { station: s })", lq.split(".")[1]); sp.wait_for_selector(lrow, state="visible")
        if sp.locator(f"{lrow} .subq-input").count():
            sp.fill(f"{lrow} .subq-input", "777"); sp.press(f"{lrow} .subq-input", "Enter")
            sp.reload(); sp.wait_for_selector("#track-chip .trk-student")
            sp.evaluate("(s) => DiodeApp.go('learn', { station: s })", lq.split(".")[1]); sp.wait_for_selector(lrow, state="visible")
            sp.fill(f"{lrow} .subq-input", "777"); sp.press(f"{lrow} .subq-input", "Enter")
            check(sp.evaluate("(i) => DiodeTrack.get(i).wrong", lq) == 1, "learn: the same wrong answer after a reload counts once")
        # the whole exercise solved by Amit; a drill question; a random exercise with a wrong answer
        sp.evaluate("(id) => DiodeApp.go('workshop', { view: 'curated', id })", w["ex"]); sp.wait_for_selector(part, state="visible")
        sp.evaluate("""(exid) => { const X = DiodeExercises, E = DiodeEngine, ex = X.byId(exid);
            document.querySelectorAll(`[data-panel='curated'] .ws-ex[data-ex='${exid}'] .ws-part`).forEach((el, i) => { const p = ex.parts[i];
              if (p.kind === 'num') { el.querySelector('.subq-input').value = E.smart(p.expected); el.querySelector('[data-do=check]').click(); }
              else if (p.kind === 'mc') el.querySelector(`.mc-option[data-opt='${p.options.findIndex((o) => o.correct)}']`).click();
              else el.querySelector('[data-do=reveal]').click(); }); }""", w["ex"])
        sp.evaluate("() => DiodeApp.go('workshop', { view: 'drill' })"); sp.wait_for_selector(".ws-drill-card")
        sp.evaluate("() => { for (let n = 0; n < 6; n++) { const b = document.querySelector('.ws-drill-steps .ws-current .mc-option:not([disabled])'); if (!b) break; b.click(); } }")
        sp.evaluate("() => DiodeApp.go('workshop', { view: 'random' })"); sp.wait_for_selector("[data-panel='random'] .ws-part .subq-input")
        sp.fill("[data-panel='random'] .ws-part .subq-input >> nth=0", "123456"); sp.press("[data-panel='random'] .ws-part .subq-input >> nth=0", "Enter")
        check(sp.locator("[data-panel='random'] .subq-input.wrong").count() == 1, "random: a wrong answer is on the screen")
        # Amit did the guided activity on this device too
        sp.evaluate("() => localStorage.setItem('u5-diode-guided.state.v1', JSON.stringify({ v: 1, name: 'עמית אור', phone: '0501112233', attemptId: 'g1' }))")
        synced(sp)
        gas("/__up?on=0"); sheet_down[0] = True
        sp.evaluate("(i) => DiodeTrack.solved(i, 'ב', 'ב')", ID["learn_mc"])
        amit_score = sp.evaluate("() => DiodeTrack.summary().score")
        sp.click("#track-chip .trk-chip"); sp.wait_for_selector(".trk-panel"); sp.click("[data-trk=signout]")
        check("תישלח" in sp.inner_text("[data-trk=signout]"), "sign-out with unsent work says it will still be sent")
        sp.click("[data-trk=signout]"); sp.wait_for_selector(".trk-signin")
        vals = [sp.input_value("#trk-first"), sp.input_value("#trk-last"), sp.input_value("#trk-phone")]
        check(vals == ["", "", ""], f"after 'זה לא אני' the dialog does not offer the student who left {vals}")
        sp.click("[data-trk=guest]")
        sp.evaluate("() => DiodeApp.go('workshop', { view: 'curated' })"); sp.wait_for_timeout(300)
        check(sp.locator(f"[data-panel='curated'] .ws-item.solved[data-id='{w['ex']}']").count() == 0, "a guest after him does not see his solved exercise")
        sp.evaluate("() => DiodeApp.go('workshop', { view: 'drill' })"); sp.wait_for_timeout(200)
        check("0 / 0" in sp.inner_text(".ws-streak"), f"... nor his drill count ({' '.join(sp.inner_text('.ws-streak').split())})")
        sp.evaluate("() => DiodeApp.go('workshop', { view: 'random' })"); sp.wait_for_timeout(200)
        check(sp.locator("[data-panel='random'] .subq-input.wrong").count() == 0, "... nor his random exercise with its wrong answer")
        sp.click("#track-chip [data-trk=signin]"); sign_in(sp, "בר", "כהן", "0509998877")
        bar_att = sp.evaluate("() => JSON.parse(localStorage.getItem('u5-diode-lab.state.v1')).attemptId")
        check(sp.evaluate("() => DiodeTrack.summary().score") == 0 and sp.evaluate("(i) => DiodeTrack.get(i).state", w["id"]) == "open", "the next student starts from 0")
        sp.evaluate("(i) => DiodeTrack.solved(i, '1', '1')", ID["learn22"])
        gas("/__up?on=1")
        sp.evaluate("() => DiodeTrack.sync()")
        check(wait_until(lambda: sp.evaluate("() => DiodeTrack.pending()") == 0, timeout=40), "sheet back: both students' work is sent from the shared device")
        sheet_down[0] = False
        steps, HS = table(STEPS)
        a_rows = [x for x in steps if x[HS["מזהה ניסיון"]] == amit]
        check(any(x[HS["מזהה שלב"]] == ID["learn_mc"] for x in a_rows) and {x[HS["שם"]] for x in a_rows} == {"עמית אור"}, "the work he left unsent arrived under his name")
        check({x[HS["שם"]] for x in steps if x[HS["מזהה ניסיון"]] == bar_att} == {"בר כהן"}, "the next student's rows carry her name only")
        sp.click("#track-chip .trk-chip"); sp.wait_for_selector(".trk-panel")
        sp.click("[data-trk=signout]"); sp.keyboard.press("Escape")
        sp.click("#track-chip .trk-chip"); sp.wait_for_selector(".trk-panel")
        sp.click("[data-trk=signout]")
        check(sp.evaluate("() => DiodeTrack.student()") is not None, "a sign-out started and closed must be confirmed again (one click does not sign out)")
        sp.evaluate("() => DiodeTrack.sync()"); sp.wait_for_timeout(300)
        check("בטוח" in sp.inner_text("[data-trk=signout]"), "a redraw of the panel keeps the question asked")
        sp.click("[data-trk=signout]"); sp.wait_for_selector(".trk-signin")
        sign_in(sp, "עמית", "אור", "050-111-2233")
        check(sp.evaluate("() => JSON.parse(localStorage.getItem('u5-diode-lab.state.v1')).attemptId") == amit and sp.evaluate("() => DiodeTrack.summary().score") == amit_score,
              "he comes back on the same device: his attempt and score are restored")
        sctx.close()

    # storage full: the item just solved still counts and still reaches the sheet
    fctx = new_ctx(browser); fp = fctx.new_page(); watch(fp, "storage full")
    fp.goto(LAB); sign_in(fp, "מלא", "מקום", "0531231234"); declare_api(fp); synced(fp)
    fp.evaluate("""() => { const big = 'x'.repeat(100000); try { for (let i = 0; i < 1000; i++) localStorage.setItem('fill' + i, big); } catch (e) {}
        try { for (let i = 0; i < 100000; i++) localStorage.setItem('f' + i, 'xxxxxxxxxx'); } catch (e) {} }""")
    res = fp.evaluate("(i) => { DiodeTrack.solved(i, 'ב', 'ב'); return [DiodeTrack.get(i).state, DiodeTrack.summary().score]; }", ID["learn_mc"])
    check(res[0] == "solved" and res[1] > 0, f"storage full: the solved item is kept for this visit ({res})")
    check(wait_until(lambda: any(x[table(STEPS)[1]["מזהה שלב"]] == ID["learn_mc"] and x[table(STEPS)[1]["שם"]] == "מלא מקום" for x in table(STEPS)[0]), timeout=15),
          "storage full: its row still reaches the sheet")
    fp.evaluate("() => localStorage.clear()")
    fctx.close()

    # track.js does not load: the lab works without it
    nctx = new_ctx(browser); nctx.route("**/track.js", lambda r: r.abort()); npg = nctx.new_page()
    nerr = []
    npg.on("pageerror", lambda e: nerr.append(str(e)))
    npg.goto(LAB); npg.wait_for_timeout(500)
    npg.evaluate("() => DiodeApp.go('learn', { station: 's1' })"); npg.wait_for_selector(".lrn-q .mc-option", state="visible")
    npg.click(".lrn-q .mc-option >> nth=0")
    for v in ("curated", "drill", "random"):
        npg.evaluate("(v) => DiodeApp.go('workshop', { view: v })", v); npg.wait_for_timeout(200)
    check(not nerr and npg.locator("[data-panel='random'] .ws-part").count() > 0, "without track.js the learn tab and the workshop still work" + (": " + nerr[0] if nerr else ""))
    nctx.close()

    check(not errors, "no console or page errors" + (": " + " | ".join(errors[:6]) if errors else ""))
    browser.close()

print("\nsmoke_track: all checks passed" if not fails else "\nsmoke_track: FAILED - " + "; ".join(fails))
print("screenshots:", SHOTS)
sys.exit(1 if fails else 0)
