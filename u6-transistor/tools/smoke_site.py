"""Browser pass over the whole site (teacher's preview, nothing is sent), at 1280 and 390 px.
Every "check yourselves" question is answered with values worked out by hand from the question, every worked example is
opened to its end, the lab's presets and sliders move, every workshop exercise is solved. usage: python3 tools/smoke_site.py [shots folder]"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
URL = (Path(__file__).resolve().parent.parent / 'index.html').as_uri() + '?preview=1'
SHOTS = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/u6_shots'); SHOTS.mkdir(parents=True, exist_ok=True)
HAND = {'s1': ['ב', 'ב', 'ב'], 's2': [3, 50, 120, 25], 's3': ['ב', 'א', 'ג', 'ב'], 's4': [25, 3, 6, 'א'], 's5': [6, 12, 1.5, 'א'],
        's6': ['ב', 'א', 4, 'ב'], 's7': [20, 100, 26, 'ג'], 's8': ['ב', 50, 20, 65]}
bad = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for w in (1280, 390):
        pg = b.new_page(viewport={'width': w, 'height': 850})
        pg.on('pageerror', lambda e: bad.append(str(e))); pg.on('console', lambda m: m.type == 'error' and 'net::' not in m.text and bad.append(m.text))
        pg.goto(URL); pg.evaluate("document.head.insertAdjacentHTML('beforeend', '<style>*{scroll-behavior:auto!important}</style>')")
        if w < 500: pg.click('#btn-toggle-theme')                       # the phone pass is in the dark theme
        wide = lambda what: pg.evaluate('document.documentElement.scrollWidth > innerWidth') and bad.append(f'{w}: {what} wider than the screen')
        pg.screenshot(path=SHOTS / f'{w}-home.png', full_page=True); wide('home')
        for sid, answers in HAND.items():
            pg.evaluate("id => BjtApp.go('learn', { station: id })", sid)
            res = pg.evaluate("""([sid, ans]) => { const sec = document.querySelector(`[data-station="${sid}"].lrn-station`), out = [];
              sec.querySelectorAll('.lrn-worked-ex').forEach((x, i) => { const n = x.querySelector('.lrn-worked-bar .btn-primary'); let k = 0; while (!n.disabled && k++ < 40) { n.click(); if (/NaN|undefined/.test(x.innerHTML)) out.push('worked ' + i); } if (k > 39) out.push('endless'); });
              sec.querySelectorAll('.lrn-seg .seg-btn, .lrn-steps3 button').forEach(x => x.click());
              sec.querySelectorAll('input[type=range]').forEach(x => { for (const v of [x.min, x.max, (+x.min + +x.max) / 2]) { x.value = v; x.dispatchEvent(new Event('input')); } });
              sec.querySelectorAll('.lrn-q').forEach((q, i) => { const a = ans[i], inp = q.querySelector('.subq-input');
                if (inp) { inp.value = a; q.querySelector('.subq-controls button').click(); } else [...q.querySelectorAll('.mc-option')].filter(o => o.querySelector('.mc-letter').textContent === a)[0].click();
                if (!q.classList.contains('is-solved')) out.push(`question ${i + 1}: ${a} not accepted`); });
              if (/NaN|undefined/.test(sec.innerHTML)) out.push('NaN'); return out; }""", [sid, answers])
            bad += [f'{w} {sid}: {r}' for r in res]; wide(sid)
            if sid in ('s4', 's8'): pg.screenshot(path=SHOTS / f'{w}-{sid}.png', full_page=True)
        for m in ('bias', 'switch', 're'):
            pg.evaluate("m => BjtApp.go('lab', { mode: m })", m)
            r = pg.evaluate("""() => { const q = s => document.querySelector('#lab-root ' + s), out = [], look = t => /NaN|undefined|Infinity/.test(q('.lab-grid').innerHTML) && out.push(t);
              for (let i = 0; document.querySelector(`#lab-root [data-p="${i}"]`); i++) { q(`[data-p="${i}"]`).click(); look('preset ' + i);
                document.querySelectorAll('#lab-root .lab-field input[type=range]').forEach(x => { const v0 = x.value; for (const v of [x.min, x.max, v0]) { x.value = v; x.dispatchEvent(new Event('input')); look('slider ' + v); } }); }
              const h = q('.lab-hide input'); h.click(); look('hidden'); h.click(); q('[data-p="0"]').click(); return out; }""")
            bad += [f'{w} lab {m}: {x}' for x in r]; wide('lab ' + m); pg.screenshot(path=SHOTS / f'{w}-lab-{m}.png', full_page=True)
        r = pg.evaluate("""() => { const out = [], X = BjtExercises; X.EXERCISES.forEach(ex => { BjtApp.go('workshop', { id: ex.id });
            const parts = document.querySelectorAll('[data-panel="curated"] .ws-part');
            ex.parts.forEach((p, i) => { const el = parts[i]; if (p.kind === 'num') { el.querySelector('.subq-input').value = Number(p.expected.toPrecision(4)); el.querySelector('[data-do=check]').click(); } else el.querySelector(`[data-opt="${p.options.findIndex(o => o.correct)}"]`).click();
              if (!el.classList.contains('ws-done')) out.push(ex.id + ' ' + p.id); });
            if (document.documentElement.scrollWidth > innerWidth) out.push(ex.id + ' wide'); }); return out; }""")
        bad += [f'{w} workshop: {x}' for x in r]; pg.screenshot(path=SHOTS / f'{w}-exercise.png', full_page=True)
        for v in ('random', 'custom', 'drill'):
            pg.evaluate("v => BjtApp.go('workshop', { view: v })", v)
            if v == 'random': pg.evaluate("() => { for (let i = 0; i < 40; i++) document.getElementById('ws-gen').click(); }")
            if v == 'custom': pg.evaluate("() => { const s = document.getElementById('ws-cfam'); [...s.options].forEach(o => { s.value = o.value; s.dispatchEvent(new Event('change')); }); }")
            wide(v); pg.screenshot(path=SHOTS / f'{w}-{v}.png', full_page=True)
        pg.click('#btn-open-formulas'); pg.wait_for_timeout(350); pg.screenshot(path=SHOTS / f'{w}-formulas.png')
        pg.close()
    b.close()
print('\n'.join(dict.fromkeys(bad)) or 'all passed'); sys.exit(bool(bad))
