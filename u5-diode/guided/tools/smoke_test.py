"""End-to-end test of a guided activity in a real browser, against tools/gas_sim.js (the real Code.gs).

It needs no knowledge of the subject: it reads the steps from the page, plays the whole activity as one
student (some answers wrong first, with hints, and one "show solution"), and compares the score on the
page with its own count and with what reached the sheet. Then: reload without duplicates, a second
student on a phone-sized screen while the sheet is unreachable, resume, personal values, teacher preview,
the help sheet, and screenshots for the visual review.

'sim' steps are done through the panel adapter's autoTask(step). An adapter without it fails the test
with a clear message.

usage (three terminals, or background the first two), from the folder that holds guided.html:
        python3 -m http.server 8765 --bind 127.0.0.1
        node guided/tools/gas_sim.js 8766
        python3 guided/tools/smoke_test.py [screenshots folder]
Restart gas_sim.js before every run: it keeps the rows of the previous one.
Needs: pip install playwright, and Google Chrome (or change channel="chrome" below to use Chromium).
"""
import json, os, re, sys, urllib.parse, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

SITE = os.environ.get("GUIDED_SITE", "http://127.0.0.1:8765")
GAS = os.environ.get("GUIDED_GAS", "http://127.0.0.1:8766")
BASE = SITE + "/guided.html"
SHOTS = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/guided_shots"); SHOTS.mkdir(parents=True, exist_ok=True)
real_config = urllib.request.urlopen(SITE + "/guided/config.js").read().decode("utf-8")
ASK_PHONE = not re.search(r"askPhone:\s*false", real_config)
CONFIG = "window.GUIDED_CONFIG = { endpoint: '%s/', wrongCost: 1, minSolved: 1, revealAfterWrong: 3, askPhone: %s };" % (GAS, "true" if ASK_PHONE else "false")
fails = []
def check(cond, msg):
    print(("ok   " if cond else "FAIL ") + msg)
    if not cond: fails.append(msg)
def state(): return json.loads(urllib.request.urlopen(GAS + "/__state").read())
def gas(path): urllib.request.urlopen(GAS + path).read()

def steps_of(page, name):
    return page.evaluate("""(name) => { const C = window.GuidedContent; const A = C.build(C.makePersonal(name));
      const plain = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent.replace(/\\s+/g, ' ').trim(); };
      return { id: C.ACTIVITY_ID, titles: A.stations.map(st => plain(st.title)),
        steps: A.stations.flatMap((st, i) => st.steps.map(sp => ({ id: sp.id, type: sp.type, pts: sp.pts, station: st.id, stationIndex: i,
          personal: !!(st.question && st.question.personal), expected: sp.expected,
          correct: sp.options ? sp.options.findIndex(o => o.correct) : -1, hints: (sp.hints || []).map(h => h.cost), nopts: sp.options ? sp.options.length : 0 }))) }; }""", name)

def do_task(page, name, sp):
    ok = page.evaluate("""([name, id]) => { const C = window.GuidedContent; const A = C.build(C.makePersonal(name));
      let step = null; A.stations.forEach(st => st.steps.forEach(x => { if (x.id === id) step = x; }));
      if (!window.GuidedSim.autoTask) return false; window.GuidedSim.autoTask(step); return true; }""", [name, sp["id"]])
    if not ok: raise RuntimeError("the panel adapter has no autoTask(step): add one so 'sim' steps can be tested (" + sp["id"] + ")")

def make_plan(steps):
    """Spread a few typical student behaviours over the steps that can carry them."""
    plan, used = {}, set()
    def take(pred):
        for sp in steps:
            if sp["id"] not in used and sp["pts"] and pred(sp): used.add(sp["id"]); return sp
        return None
    a = take(lambda s: s["type"] == "num" and len(s["hints"]) >= 1)
    if a: plan[a["id"]] = {"hints": len(a["hints"]), "wrong": 3, "reveal": True}
    b = take(lambda s: s["type"] == "num" and len(s["hints"]) >= 2) or take(lambda s: s["type"] == "num" and len(s["hints"]) >= 1)
    if b: plan[b["id"]] = {"hints": min(2, len(b["hints"])), "wrong": 1}
    c = take(lambda s: s["type"] == "num")
    if c: plan[c["id"]] = {"wrong": 1}
    d = take(lambda s: s["type"] == "mc" and s["nopts"] >= 3)
    if d: plan[d["id"]] = {"wrong": 2}
    e = take(lambda s: s["type"] == "mc")
    if e: plan[e["id"]] = {"wrong": 1}
    return plan, (a or {}).get("id")

def sign_in(page, name, phone):
    first, last = name.split(" ", 1)
    page.fill("#first", first); page.fill("#last", last)
    if ASK_PHONE: page.fill("#phone", phone)
    page.click("[data-act=start]")

def play_student(page, name, steps, plan, shots=False, only=None):
    """plan: {step id: {'wrong': n, 'hints': n, 'reveal': bool}}. Returns the score this plan should get."""
    want, seen_station, shot_station = 0, None, set()
    todo = steps if only is None else steps[:only]
    for i, sp in enumerate(todo):
        page.wait_for_selector("#step-current[data-step='%s']" % sp["id"], timeout=8000)
        if shots and sp["station"] != seen_station:
            seen_station = sp["station"]; page.wait_for_timeout(500); page.screenshot(path=str(SHOTS / f"station_{sp['station']}_start.png"))
        do = plan.get(sp["id"], {})
        if sp["type"] == "info":
            page.click("[data-act=info-ok]")
        elif sp["type"] == "sim":
            if page.query_selector("#step-current.solved"): raise RuntimeError("a 'sim' step was done before the student did anything: " + sp["id"])
            do_task(page, name, sp); page.wait_for_selector("#step-current.solved", timeout=9000)
            if shots: page.screenshot(path=str(SHOTS / f"{sp['id']}_task_done.png"))
            page.click("[data-act=continue]")
        else:
            hints, wrong = do.get("hints", 0), do.get("wrong", 0)
            for _ in range(hints): page.click("[data-act=hint]")
            if sp["type"] == "num":
                for k in range(wrong):
                    page.fill("#ans", str(round(sp["expected"] * 3 + 7 + k, 2))); page.click("[data-act=check]")
                    page.wait_for_selector(".feedback.bad")
                if shots and (hints or wrong): page.screenshot(path=str(SHOTS / f"{sp['id']}_hints_wrong.png"))
                if do.get("reveal"):
                    page.click("[data-act=reveal]"); page.click("[data-act=reveal]")
                    earned = 0
                else:
                    page.fill("#ans", f"{sp['expected']:.2f}"); page.press("#ans", "Enter")
                    earned = max(1, sp["pts"] - sum(sp["hints"][:hints]) - wrong) if sp["pts"] else 0
            else:
                wrong_opts = [j for j in range(sp["nopts"]) if j != sp["correct"]][:wrong]
                for j in wrong_opts: page.click(f".opt[data-opt='{j}']")
                page.click(f".opt[data-opt='{sp['correct']}']")
                earned = max(1, sp["pts"] - len(wrong_opts)) if sp["pts"] else 0
            try:
                page.wait_for_selector("#step-current.solved", timeout=5000)
            except Exception:
                page.screenshot(path=str(SHOTS / "stuck.png")); print("STUCK at", sp, "| feedback:", page.inner_text("#feedback")); raise
            want += earned
            page.wait_for_timeout(700)   # the answer was sent with Enter: the card must still be there, not skipped
            if not page.query_selector("#step-current.solved"): raise RuntimeError("feedback was skipped at " + sp["id"])
            if shots and sp["station"] not in shot_station and sp["type"] == "num":
                shot_station.add(sp["station"]); page.screenshot(path=str(SHOTS / f"{sp['id']}_solved.png"))
            page.click("[data-act=continue]")
        if i + 1 < len(steps) and steps[i + 1]["station"] != sp["station"] and (only is None or i + 1 < only):
            page.wait_for_selector("[data-act=next-station]"); page.click("[data-act=next-station]")
    return want

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=True)
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="he-IL")
    ctx.route("**/guided/config.js", lambda r: r.fulfill(body=CONFIG, content_type="application/javascript"))
    page = ctx.new_page()
    errors = []
    missing_images = set()
    def on_console(m):
        # an illustration that is not generated yet removes itself from the page (by design): note it, do not fail
        url = (m.location or {}).get("url", "")
        if m.type == "error" and m.text.startswith("Failed to load resource") and re.search(r"/guided/img/[^/]+\.webp$", url):
            missing_images.add(url.rsplit("/", 1)[-1]); return
        if m.type == "error": errors.append(m.text)
    page.on("console", on_console)
    page.on("pageerror", lambda e: errors.append(str(e)))

    page.goto(BASE); page.wait_for_selector("#first")
    page.wait_for_timeout(700); page.screenshot(path=str(SHOTS / "welcome.png"))
    page.click("[data-act=start]")
    check(page.inner_text("#name-err") != "", "empty name is refused")
    name = "דנה לוי"
    if ASK_PHONE:
        sign_in(page, name, "12345")
        check("טלפון" in page.inner_text("#name-err"), "a bad phone number is refused")
    sign_in(page, name, "052-765 4321")
    info = steps_of(page, name); steps = info["steps"]
    sfx = state()["apps"].get(info["id"])
    check(sfx is not None, f"the activity id '{info['id']}' is listed in APPS of gas/Code.gs")
    if sfx is None: print("\nstopped: add the activity to APPS first"); sys.exit(1)
    SUB, STEPS, ANALYSIS, SKILLS = "הגשות" + sfx, "צעדים" + sfx, "ניתוח שלבים" + sfx, "מיומנויות" + sfx

    plan, revealed = make_plan(steps)
    print("   plan:", plan)
    want = play_student(page, name, steps, plan, shots=True)
    total = sum(s["pts"] for s in steps)
    page.click("[data-act=finish]"); page.wait_for_selector(".final-score")
    shown = int(page.inner_text(".final-score b"))
    check(shown == want, f"score on the page {shown} = independent count {want} (of {total})")
    page.wait_for_function("document.getElementById('submit-state').textContent.includes('התקבלה')", timeout=15000)
    page.wait_for_timeout(400); page.screenshot(path=str(SHOTS / "final.png"), full_page=True)

    st = state()["sheets"]
    sub, rows = st[SUB], st[STEPS]
    H = {h: i for i, h in enumerate(sub[0])}; HS = {h: i for i, h in enumerate(rows[0])}
    check(len(sub) == 2, f"one submission row ({len(sub) - 1})")
    r = sub[1]
    check(r[H["שם"]] == name and r[H["מצב"]] == "הוגש" and r[H["ציון"]] == want and r[H["מתוך"]] == total, f"submission row: {r[H['שם']]}, {r[H['מצב']]}, {r[H['ציון']]}/{r[H['מתוך']]}")
    if ASK_PHONE: check(r[H["טלפון"]] == "'0527654321", f"phone stored as text digits: {r[H['טלפון']]}")
    scored = [x for x in steps if x["type"] != "info"]
    check(len(rows) - 1 == len(scored), f"step rows {len(rows) - 1} = non-reading steps {len(scored)}")
    check(sum(x[HS["נקודות"]] for x in rows[1:]) == want, "points in the step rows add up to the score")
    if revealed:
        rv = [x for x in rows[1:] if x[HS["מזהה שלב"]] == revealed][0]
        check(rv[HS["נחשף פתרון (1/0)"]] == 1 and rv[HS["נקודות"]] == 0 and rv[HS["ניסיונות שגויים"]] == 3, f"revealed step recorded: wrong={rv[HS['ניסיונות שגויים']]} hints={rv[HS['רמזים שנפתחו']]} points={rv[HS['נקודות']]}")
    check(len(st[ANALYSIS]) - 1 == len(scored), "analysis sheet has a row per step")
    check(len(st[SKILLS]) > 1, f"skills sheet built ({len(st[SKILLS]) - 1} rows)")
    print("   skills:", [(x[1], x[4]) for x in st[SKILLS][1:]])
    print("   stations:", [r[H[h]] for h in sub[0] if h.startswith("תחנה ")], "| weak:", r[H["לחזק"]], "| personal:", r[H["נתונים אישיים"]])
    check("undefined" not in str(r[H["נתונים אישיים"]]) and "NaN" not in str(r[H["נתונים אישיים"]]), "the personal values line is complete")

    # reload: the finished attempt is still there, nothing is sent twice
    page.reload(); page.wait_for_selector("[data-act=resume]"); page.click("[data-act=resume]"); page.wait_for_selector(".final-score")
    page.wait_for_timeout(1500)
    check(len(state()["sheets"][STEPS]) == len(rows), "reload does not duplicate step rows")

    # second student on a phone, sheet unreachable at first: the queue is kept and sent later
    ctx2 = browser.new_context(viewport={"width": 390, "height": 844}, locale="he-IL", device_scale_factor=2)
    ctx2.route("**/guided/config.js", lambda r: r.fulfill(body=CONFIG, content_type="application/javascript"))
    p2 = ctx2.new_page(); p2.on("pageerror", lambda e: errors.append(str(e)))
    gas("/__up?on=0")
    name2 = "יואב כהן"
    p2.goto(BASE + "?n=" + urllib.parse.quote(name2)); p2.wait_for_selector("#first")
    check(p2.input_value("#first") == "יואב" and p2.input_value("#last") == "כהן", "?n= fills the name")
    sign_in(p2, name2, "+972 54 111 2233")
    s2 = steps_of(p2, name2)["steps"]
    part = min(len(s2) - 1, len([x for x in s2 if x["stationIndex"] == 0]) + 1)     # the first station and one step more
    play_student(p2, name2, s2, {}, only=part)
    p2.wait_for_timeout(600); p2.screenshot(path=str(SHOTS / "mobile_station.png"), full_page=True)
    check(len(state()["sheets"][SUB]) == 2, "sheet offline: nothing arrived yet")
    p2.wait_for_timeout(500)
    gas("/__up?on=1")
    p2.reload(); p2.wait_for_selector("[data-act=resume]")
    p2.wait_for_timeout(2500)
    st = state()["sheets"]
    ok_row = len(st[SUB]) == 3 and st[SUB][2][H["מצב"]] == "בתהליך" and (not ASK_PHONE or st[SUB][2][H["טלפון"]] == "'0541112233")
    check(ok_row, "after reconnect: the second student's row arrived, in progress" + (", +972 phone normalised" if ASK_PHONE else ""))
    got2 = [x for x in st[STEPS][1:] if x[HS["שם"]] == name2]
    check(len(got2) == len([x for x in s2[:part] if x["type"] != "info"]), f"after reconnect: queued steps arrived ({len(got2)})")
    p2.click("[data-act=resume]"); p2.wait_for_selector("#step-current")
    check(p2.get_attribute("#step-current", "data-step") == s2[part]["id"], "resume continues at the next step")
    nums = lambda L, personal: [x["expected"] for x in L if x["type"] == "num" and x["personal"] == personal]
    if any(x["personal"] for x in steps):
        check(nums(steps, True) != nums(s2, True), "two students get different personal values")
    check(nums(steps, False) == nums(s2, False), "the guided stations are identical for everyone")

    # teacher preview: stations open, nothing is sent
    last = len(info["titles"])
    p3 = ctx.new_page(); p3.goto(BASE + f"?preview=1&s={last}"); p3.wait_for_selector("#step-current")
    check(" ".join(p3.inner_text(".st-head h2").split()) == info["titles"][-1], "preview opens the requested station")
    p3.click("[data-act=skip]"); p3.wait_for_timeout(300)
    p3.screenshot(path=str(SHOTS / "preview_last_station.png"))
    before = len(state()["sheets"][STEPS])
    p3.wait_for_timeout(1200)
    check(len(state()["sheets"][STEPS]) == before, "preview sends nothing")
    # the help sheet
    page.click("[data-act=formulas]"); page.wait_for_selector(".sheet.open"); page.wait_for_timeout(300); page.screenshot(path=str(SHOTS / "formulas.png"))
    check(not errors, "no console or page errors" + (": " + " | ".join(errors[:5]) if errors else ""))
    if missing_images: print("   illustrations not generated yet (they remove themselves):", ", ".join(sorted(missing_images)))
    browser.close()

print("\n%d failed" % len(fails) if fails else "\nall checks passed")
print("screenshots:", SHOTS)
sys.exit(1 if fails else 0)
