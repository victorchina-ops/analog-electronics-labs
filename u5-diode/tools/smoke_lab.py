"""Opens every tab, station, mode and view of the U5 diode lab in a real browser and fails on any error.

  cd <repository root> && python3 -m http.server 8775 --bind 127.0.0.1 &
  python3 u5-diode/tools/smoke_lab.py <screenshots folder> [base url]

For each state it waits for the page to settle, records console errors and uncaught exceptions,
checks that the tab drew something (non-empty root, canvases with ink on them), and saves a
screenshot at desktop width; the main states are repeated at phone width and in the dark theme.
A station illustration that has not been generated yet (guided/img/st-*.webp) is not an error.
The page is opened as the teacher's preview (?preview=1), so the sign-in dialog does not cover it;
sign-in, scoring and reporting have their own test: tools/smoke_track.py.
Needs: Python with Playwright, and Chrome.
"""
import asyncio
import sys
from pathlib import Path

from playwright.async_api import async_playwright

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "shots")
BASE = (sys.argv[2] if len(sys.argv) > 2 else "http://127.0.0.1:8775/u5-diode/").rstrip("/") + "/"
CHROME = "/usr/bin/google-chrome"

STATES = [("home", "DiodeApp.go('home')")]
STATES += [(f"learn-s{i}", f"DiodeApp.go('learn', {{station: 's{i}'}})") for i in range(1, 9)]
STATES += [
    ("lab-series", "DiodeApp.go('lab', {mode: 'series', cfg: {E_V: 1.5, R_ohm: 50, model: 'sourceR', VD0_V: 0.6, rd_ohm: 10}})"),
    ("lab-series-ideal", "DiodeApp.go('lab', {mode: 'series', cfg: {E_V: 10, R_ohm: 1000, model: 'ideal'}})"),
    ("lab-series-reverse", "DiodeApp.go('lab', {mode: 'series', cfg: {E_V: 12, R_ohm: 1200, model: 'source', VD_V: 0.6, diodeReversed: true}})"),
    ("lab-led", "DiodeApp.go('lab', {mode: 'led'})"),
    ("lab-zener", "DiodeApp.go('lab', {mode: 'zener'})"),
    ("workshop-drill", "DiodeApp.go('workshop', {view: 'drill'})"),
    ("workshop-curated", "DiodeApp.go('workshop', {view: 'curated'})"),
    ("workshop-random", "DiodeApp.go('workshop', {view: 'random'})"),
    ("workshop-custom", "DiodeApp.go('workshop', {view: 'custom'})"),
]
PHONE = {"home", "learn-s2", "learn-s5", "learn-s7", "lab-series", "lab-led", "lab-zener", "workshop-curated", "workshop-drill"}
DARK = {"home", "learn-s2", "learn-s5", "lab-series", "lab-led", "lab-zener", "workshop-curated"}

# canvases that are visible and at least 80 px wide must have something drawn on them
INK = """() => Array.from(document.querySelectorAll('.tab-panel.active canvas')).filter(c => c.offsetParent !== null && c.clientWidth >= 80).map(c => {
  try {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 0) n++;
    return { id: c.id || c.className || 'canvas', w: c.clientWidth, h: c.clientHeight, ink: n };
  } catch (e) { return { id: c.id || 'canvas', w: c.clientWidth, h: c.clientHeight, ink: -1 }; }
})"""

OVERFLOW = "() => document.documentElement.scrollWidth - document.documentElement.clientWidth"


async def run():
    OUT.mkdir(parents=True, exist_ok=True)
    problems = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])

        async def visit(name, js, width, height, dark):
            page = await browser.new_page(viewport={"width": width, "height": height})
            errs = []
            page.on("pageerror", lambda e: errs.append("exception: " + str(e)))
            # A missing illustration (guided/img/st-*.webp) is allowed: the page drops it. Any other missing file fails.
            page.on("console", lambda m: errs.append("console: " + m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)
            page.on("response", lambda r: errs.append(f"missing file: {r.url}") if r.status >= 400 and "/guided/img/" not in r.url else None)
            # the teacher's preview: no sign-in dialog over the page, nothing is sent to the sheet
            await page.goto(BASE + "?preview=1", wait_until="load")
            await page.wait_for_timeout(400)
            if dark:
                await page.click("#btn-toggle-theme")
            await page.evaluate(js)
            await page.wait_for_timeout(900)
            tag = name + ("-m" if width < 600 else "") + ("-dark" if dark else "")
            tab = name.split("-")[0]
            if tab != "home":
                filled = await page.evaluate("(id) => { const r = document.getElementById(id); return r ? r.innerText.trim().length : -1; }", tab + "-root")
                if filled < 40:
                    problems.append(f"{tag}: the tab is empty ({filled} characters)")
                for c in await page.evaluate(INK):
                    if c["ink"] == 0:
                        problems.append(f"{tag}: blank canvas {c['id']} ({c['w']}x{c['h']})")
            over = await page.evaluate(OVERFLOW)
            if over > 2:
                problems.append(f"{tag}: the page is {over} px wider than the screen")
            for e in errs:
                problems.append(f"{tag}: {e}")
            await page.screenshot(path=str(OUT / f"{tag}.png"), full_page=True)
            await page.close()

        for name, js in STATES:
            await visit(name, js, 1440, 900, False)
            if name in PHONE:
                await visit(name, js, 390, 844, False)
            if name in DARK:
                await visit(name, js, 1440, 900, True)
        await browser.close()

    total = len(STATES) + len(PHONE) + len(DARK)
    if problems:
        print("\n".join(problems))
        print(f"FAILED: {len(problems)} problems in {total} states")
        sys.exit(1)
    print(f"OK: {total} states, no errors, no blank canvases, no horizontal overflow")


asyncio.run(run())
