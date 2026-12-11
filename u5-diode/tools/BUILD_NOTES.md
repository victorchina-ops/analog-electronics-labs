# U5 diode lab - build notes (the contract between the people building it)

Read this whole file before writing anything. It is the single source of truth for names, colours and
interfaces. If something you need is missing from another owner's file, do not edit their file: write
what you need at the end of `tools/REQUESTS.md` (create it if missing) and work around it.

## 1. What this is

A lab site for unit U5 of an 11th-grade analog electronics course in Israel (exam paper 815381):
**the diode, the three models, the load line and the operating point, the LED inside a circuit, and
(optional topic) the zener regulator.** Hebrew, right to left. It joins two published labs in the same
repository (`../u3-rlc`, `../u4-rc`) and must look like the same site.

The teacher's request, in his words: the site must **teach** the material, not only drill it. A
student who missed the lesson should be able to learn the unit from the "learn" tab, try it in the
live lab, and then practise. The students have **not** learned transistors or op-amps yet: when an
exam question contains one, only the LED/diode branch is solved and the output voltage or the switch
state is given.

Deadline: Sunday 13.12. Quality bar: classroom projector on Sunday, students' phones and laptops on
Wednesday. "Visually compelling" is an explicit goal.

## 2. Sources (read the ones your part needs)

| What | Where |
|---|---|
| Lesson 21, teacher version (diode, 3 models, load line, operating point; all exercises with solutions) | `/home/claude/work/txt/מפגש 21 - למורה.clean.txt` |
| Lesson 22, teacher version (LED, exam sections, summary, zener; all exercises with solutions) | `/home/claude/work/txt/מפגש 22 - למורה.clean.txt` |
| Unit plan (why the unit is built this way, where the diode appears in the exam) | `/home/claude/work/txt/תוכנית יחידה U5 - הדיודה, נקודת עבודה ו-LED.clean.txt` |
| The unit's one-page formula sheet | `/home/claude/work/txt/דף נוסחאות - U5 הדיודה, נקודת עבודה ו-LED - עמוד אחד.clean.txt` |
| The lesson's own figures (the visual language to match) - contact sheets | `/home/claude/work/media21_sheet0..5.png`, `/home/claude/work/media22_sheet0..2.png`; single figures in `/home/claude/work/media21/`, `/home/claude/work/media22/` |
| The two existing labs (patterns, CSS classes, tone) | `/home/claude/analog-electronics-labs/u4-rc/`, `/home/claude/analog-electronics-labs/u3-rlc/` |
| Screenshots of the existing RC lab | `/home/claude/work/shots/u4-home.png`, `u4-intro.png`, `u4-lab.png`, `u4-work.png`, `u4-guided.png` |
| The guided-activity skill (template, references) | `/home/claude/skill_extract/guided-lesson-activity/` |

`[IMG]` in the lesson texts marks a figure; the caption is on the next line.

**Reserved - must never appear anywhere, including random generators and personal values:** the two
questions of the U5 quiz. Question 1: source 4 V, resistor 100 Ω, characteristic through
(0.6 V, 0) and (1 V, 20 mA), i.e. VD0 = 0.6 V with rd = 20 Ω (that diode is reserved with any circuit). Question 2: an LED of 2 V at a
comparator output of 6 V with 250 Ω (and the 10 mA / 400 Ω variant). Use
`DiodeEngine.isReservedSeries(cfg)` and `DiodeEngine.isReservedLed(cfg)` to filter generated values.
No rectification (half-wave, bridge) anywhere: it is not taught.

## 3. Files and owners

```
u5-diode/
  index.html        shell: header, tabs, home, mount points, formula drawer        (coordinator)
  styles.css        the u4-rc stylesheet as the base + U5 variables                (coordinator)
  engine.js         window.DiodeEngine  - all physics and number formatting; no DOM (coordinator, done)
  app.js            window.DiodeApp     - tabs, theme, formula drawer, home         (coordinator)
  content.js        window.DiodeContent - formula sheet, shared texts               (coordinator)
  visuals.js        window.DiodeVisuals - canvas drawings; no state                 (visuals owner)
  learn.js  learn.css         the "learn" tab                                      (learn owner)
  lab.js    lab.css           the live lab tab                                     (lab owner)
  exercises.js                window.DiodeExercises - curated exercises + generator (workshop owner)
  workshop.js workshop.css    the workshop tab                                     (workshop owner)
  guided.html guided/         the graded guided activity                           (guided owner)
  tools/                      tests, demo pages, these notes
```

Edit only the files you own. Plain scripts, no modules, no build step, no libraries, no network
requests (the Google Fonts import in the stylesheet is the only one). Every file attaches one object
to `window`. The page must work when opened from `file://`.

## 4. Conventions

- **Hebrew, RTL.** Every formula, number with a unit and Latin term inside Hebrew text goes through
  `DiodeEngine.L('ID = 9.3 mA')` (mono chip) or `DiodeEngine.T('LED')` (plain isolated term). Blocks of
  pure left-to-right content (solution lines, read-outs, value tables) are `dir="ltr"` containers.
  Canvas text: Hebrew right-aligned in the Heebo stack, values left-to-right in the mono stack.
- **Typography in text:** a plain hyphen `-`, never a long dash. The multiplication dot `·`. No emoji
  inside teaching text (the existing labs use an emoji in tab names and buttons only - same here).
  No exclamation marks except one "מצוין!".
- **Voice:** plural imperative, short and direct: "חשבו", "גררו", "הפכו את הדיודה". A correct-answer
  message adds a reason; a wrong-answer message says what probably happened.
- **Notation is the exam's notation:** `E`, `R`, `ID`, `VD` (the voltage on the diode / the given
  conduction voltage), `VD0` (threshold of model 3), `rd` (dynamic resistance), `VR`, `PD`, `VLED`,
  `Vo`, `VCC`, `VCE(sat)`, `VZ`, `IZ`, `IL`, `RL`. Currents in mA.
- **Hebrew terms (use exactly these):** דיודה, אנודה, קתודה, ממתח קדמי, ממתח אחורי, מוליכה / אינה
  מוליכה, נתק, קצר, מתח הסף, מתח ההולכה, התנגדות דינמית, מעגל התמורה, אופיין, קו העבודה, נקודת העבודה,
  נורית LED, נגד הגבלה, דולקת / כבויה, מפל מתח, מייצב זנר, מתח הזנר, עומס.
- **The three models are always named and numbered the same way:**
  1 = דיודה אידיאלית (inside: a wire); 2 = מודל מקור המתח (inside: an internal source opposing the
  current); 3 = מודל מקור המתח והנגד (the internal source plus a small internal resistor).
  Engine keys: `'ideal'`, `'source'`, `'sourceR'`.
- **Numbers on screen** come from `DiodeEngine.fmtV / fmtI / fmtR / fmtP / smart` - never `toFixed`
  in your own code. Expected answers come from the engine - never typed.
- Light theme is the default (classroom projector); dark must also look right
  (`document.documentElement.dataset.theme` is `'light'` or `'dark'`).
- Phones: everything must work at 390 px wide. Canvases size themselves from their CSS width and
  `devicePixelRatio`, and redraw on resize.

## 5. Colours - one meaning each, everywhere (drawings, chips, read-outs, text)

These are the fixed colours of the lesson's own figures. CSS variables are defined in `styles.css`:

| Variable | Light | Dark | Meaning |
|---|---|---|---|
| `--c-ink` | `#1f3a5f` | `#dbe7fb` | circuit wires, symbols, axes |
| `--c-char` | `#1e3a8a` | `#93c5fd` | the diode's characteristic |
| `--c-wire` | `#0d9488` | `#2dd4bf` | model 1: the wire inside the ideal diode; also point A |
| `--c-src` | `#ea580c` | `#fb923c` | the internal source (VD, VD0, VLED) and the threshold |
| `--c-rd` | `#7e22ce` | `#c084fc` | the internal resistor rd and the slope triangle |
| `--c-line` | `#dc2626` | `#f87171` | the load line, and the current arrow `I` |
| `--c-q` | `#16a34a` | `#4ade80` | the operating point Q |
| `--c-b` | `#6b7280` | `#9ca3af` | point B |
| `--u5-color` | `#d97706` | `#fbbf24` | the unit's accent (brand square, hub card) |

The base stylesheet also has `--accent` (blue), `--good`, `--bad`, `--warn`, `--muted`, `--card`,
`--card-soft`, `--border`, `--border-strong`, `--fg`, `--font-mono`, `--font-sans`.

## 6. The engine (`engine.js`, finished and tested: `node tools/test_engine.js`)

Read the file; it is short and documented. Summary:

```
solveSeries({E_V, R_ohm, model, VD_V, VD0_V, rd_ohm, diodeReversed, sourceReversed, nDiodes})
  -> { model, modelNum, conducting, state:'on'|'below'|'reverse', forward, ID_mA, VD_V, VR_V,
       PD_mW, PR_mW, Vth_V, rd_ohm, A_mA, B_V, Q:{V_V,I_mA}, ... }
solveThreeModels(cfg)                      -> [ideal, source, sourceR]
loadLine(E_V, R_ohm)                       -> { A:{V_V:0,I_mA}, B:{V_V,I_mA:0}, I_mA_at(v), V_V_at(i) }
circuitFromLoadLine(B_V, A_mA)             -> { E_V, R_ohm }
modelFromTwoPoints(V1,I1_mA,V2,I2_mA)      -> { rd_ohm, VD0_V }
characteristicPolyline(cfg, Vmax, Imax_mA) -> [{V_V,I_mA}...]      characteristicI_mA(cfg, v)
realDiodeI_mA(v), solveRealDiode(E_V,R_ohm)  a smooth "real" silicon diode for comparison
resistorForCurrent(E_V, drops_V, I_mA)
solveLedBranch({V_V, VLED_V, R_ohm, nLeds, extraDrop_V, ledReversed, switchOpen, Imax_mA})
  -> { on, state:'on'|'below'|'reverse'|'open', I_mA, VR_V, over }
ledResistor({V_V, VLED_V, I_mA, nLeds, extraDrop_V})    ledVmax({VLED_V, Imax_mA, R_ohm})
solveLedPair({Vo_V, VLED_V, R5_ohm, R6_ohm}) -> { lit:'LED1'|'LED2'|null, I_mA, LED1, LED2 }
nodeBelowDiode({VCC_V, VD_V, I_mA, RC_ohm}) -> VY
solveZener({E_V, R_ohm, RL_ohm, VZ_V, IZmax_mA}) -> { regulating, VoOpen_V, Vo_V, I_mA, IL_mA, IZ_mA, safe }
zenerLoadForIz({E_V,R_ohm,VZ_V,IZ_mA})      solveParallelPair({E_V,R_ohm,d1,d2})
deriveSeries / deriveLoadLine / deriveModelFromPoints / deriveCircuitFromLoadLine /
deriveLedBranch / deriveLedResistor / deriveZener
  -> [{ titleHe, lines:[formula, substitution, result], noteHe }]   (lines are LTR)
validateAnswer(expected, raw, {traps:[{value,msgHe}], tolRel, tolAbs}) -> { status, feedbackHe, trap }
fmtV, fmtI (takes mA), fmtR, fmtP (takes mW), smart, fmtNum, cV, cI, cR, L, T, escapeHtml
MODELS[key] = { num, nameHe, shortHe, insideHe, whenHe, formulaI, formulaV }, MODEL_KEYS, DEFAULTS
isReservedSeries(cfg), isReservedLed(cfg)
```

Physics that must be shown correctly everywhere:
- A diode that does not conduct is an open circuit: `ID = 0`, `VR = 0`, and **the whole source voltage
  is on the diode** (not "0 V"). `solveSeries` returns `VD_V = +E` below the threshold and `-E` in reverse.
- The load line depends only on `E` and `R`. It is the same line for all three models; only the
  characteristic changes. Larger `E`: the line moves parallel to itself. Larger `R`: point A drops,
  point B stays.
- Point A = "short the diode" = `(0, E/R)` on the current axis. Point B = "disconnect the diode" =
  `(E, 0)` on the voltage axis. `Q` = where the load line meets the characteristic.
- Two slopes, two resistors: the slope of the characteristic gives `rd`; the slope of the load line
  gives the external `R = E / Imax`.

## 7. The drawings (`visuals.js` -> `window.DiodeVisuals`) - the contract

Pure functions `draw...(canvas, data, opts)`; no state between calls; every call clears and redraws.
All match the lesson's figures: thin navy line work, zig-zag resistors, battery symbol with a long and
a short plate, a red current arrow labelled `I`, the diode as a triangle with a bar, the LED with two
small arrows, a dashed rounded box labelled `D` (or `LED`) with the model inside.

```
palette(el?) -> { ink, muted, grid, gridStrong, card, char, wire, src, rd, line, q, a, b, good, bad,
                  fontMono, fontSans }      reads the CSS variables of section 5 (with these fallbacks)
setupCanvas(canvas, cssHeight?) -> { ctx, w, h }   sizes the backing store from clientWidth x cssHeight
                                                   (or clientHeight) and devicePixelRatio

drawSeriesCircuit(canvas, sol, opts) -> { hit: { E:{x,y,w,h}, R:{...}, D:{...} } }
  sol  = result of DiodeEngine.solveSeries(cfg)
  opts = { view: 'symbol' | 'model',     'model' draws the dashed box with what is inside the diode:
                                          wire (teal) / source with + and - (orange) / source + zig-zag
                                          resistor (orange + purple); when not conducting: an open gap
                                          with "I = 0" in grey
           led: false | { color, name }, draws the LED symbol instead of the diode, with a glow whose
                                          strength follows the current (0 when off)
           showValues: true,             component values "E = 10 V", "R = 1 kΩ"; false = letters only
           meters: true,                 live read-outs on the drawing: VR, VD and the current
           hide: { I, VD, VR, E, R },    never print these (the guided activity's compute mode)
           flowPhase: number|undefined,  0..1; draws moving dots along the loop when the diode conducts
           highlight: 'E'|'R'|'D'|null,
           labels: { E, R, D },          text overrides
           title: string|null }
  Respects sol.diodeReversed / sol.sourceReversed (draw the symbol and the battery flipped) and
  sol.nDiodes (1 or 2 in series). hit regions are in CSS pixels.

drawIVGraph(canvas, spec, opts) -> { toPx(V_V, I_mA), fromPx(x, y), plot:{x,y,w,h} }
  spec = { vMax_V, iMax_mA,              optional; otherwise nice automatic ranges that show everything
           chars:  [{ cfg:{model,VD_V,VD0_V,rd_ohm}, real?:bool, color?, dash?, width?, label? }],
           lines:  [{ E_V, R_ohm, color?, dash?, label? }],
           points: [{ V_V, I_mA, kind:'Q'|'A'|'B'|'dot', label?, project?:bool, color? }],
           slope:  { V1_V, I1_mA, V2_V, I2_mA, label? } | null,     the purple triangle with ΔVD, ΔID
           threshold: { V_V, label? } | null }                      the orange dot on the voltage axis
  opts = { xLabel:'VD [V]', yLabel:'ID [mA]', hideTicks:false|true|{x:[..],y:[..]}, title, compact }
  The characteristic of model 1 is a vertical line on the current axis; of model 2 a vertical line at
  VD; of model 3 a sloped line from VD0. real:true draws the smooth silicon curve (realDiodeI_mA).
  Leave room at the end of each axis so the axis title does not sit on the last tick.

drawModelInside(canvas, cfg, opts)       A o--[ dashed box ]--o K with the red arrow I, as in the
  cfg  = { model, VD_V, VD0_V, rd_ohm, conducting:true|false }     lesson's "what is inside the diode"
  opts = { showValues:true, name:'D'|'LED' }

drawLedBranch(canvas, spec, opts)
  spec.kind = 'output'     Vo o--R--LED--ground              { V_V, VLED_V, R_ohm, ledReversed, label:'Vo' }
              'pair'       Vo -- R5 + LED1 (facing the output) and R6 + LED2 (facing ground) -- ground
                                                             { Vo_V, VLED_V, R5_ohm, R6_ohm }
              'switch'     +VCC -- LED -- R -- switch -- ground   { V_V, VLED_V, R_ohm, extraDrop_V, switchOpen }
              'collector'  +VCC -- D -- RC -- node Y -- box T -- ground   { VCC_V, VD_V, RC_ohm, I_mA }
              'loop'       source, R and one or two LEDs in a loop      { V_V, VLED_V, R_ohm, nLeds }
  opts = { showValues:true, hide:{...}, flowPhase, ledColor:'#ef4444', view:'symbol'|'model' }
  A lit LED glows in its colour; an unlit one is drawn in outline only.

drawZenerCircuit(canvas, sol, opts)      sol = DiodeEngine.solveZener(cfg); source, series R, zener
                                         across the load RL, arrows I, IZ, IL; opts as above
drawZenerCharacteristic(canvas, { VZ_V, IZmax_mA }, opts)
```

Options that hide information must default to "show", and every hidden value must really be absent
from the canvas (the guided activity relies on this to avoid giving answers away).

## 8. The shell (`app.js` -> `window.DiodeApp`)

`index.html` has four panels: `#tab-home` (written in the shell), and three empty mount points
`#learn-root`, `#lab-root`, `#workshop-root`. Scripts load with `defer` in this order:
`engine.js, visuals.js, content.js, exercises.js, app.js, learn.js, lab.js, workshop.js`.

```
DiodeApp.register(name, module)      name: 'learn' | 'lab' | 'workshop'
   module = { mount(root),           called once, the first time the tab is shown: build your HTML
              show(payload),         called every time the tab is opened (payload may be undefined)
              redraw() }             called on theme change and on window resize (debounced)
DiodeApp.go(tab, payload)            switch tab from code, e.g. from the learn tab:
                                     DiodeApp.go('lab', { mode:'series', cfg:{E_V:10,R_ohm:1000,model:'source'} })
                                     DiodeApp.go('learn', { station:'s4' })
                                     DiodeApp.go('workshop', { view:'curated', id:'m21-11' })
DiodeApp.theme()                     'light' | 'dark'
DiodeApp.store.get(key, fallback) / DiodeApp.store.set(key, value)     localStorage under one prefix, safe when storage is blocked
DiodeApp.setBadge(id, text)          home badges: 'learn' ("3 מתוך 8 תחנות"), 'workshop' ("פתרת 4/30")
```

Payloads each module must accept in `show(payload)`:
- learn: `{ station: 's1'..'s8' }`
- lab: `{ mode: 'series' | 'led' | 'zener', cfg: {...engine cfg...}, model: 'ideal'|'source'|'sourceR' }`
- workshop: `{ view: 'drill' | 'curated' | 'random' | 'custom', id: '<exercise id>' }`

Use the base stylesheet's classes wherever one fits, so the tabs look like the other labs:
`.card`, `.btn`, `.btn-primary`, `.btn-sm`, `.badge`, `.badge-accent`, `.badge-done`, `.math-block`,
`.ltr-inline`, `.ltr-term`, `.input-box`, `.select-box`, `.input-combo`, `.segmented`, `.step-card`,
`.formula-table`, `.mc-option` ... (read `styles.css` for the full list). New rules go in your own CSS
file, prefixed (`.lrn-`, `.lab-`, `.ws-`).

## 9. Checking your work

```
cd /home/claude/analog-electronics-labs && python3 -m http.server 8775 --bind 127.0.0.1 &     (if not already running)
python3 /home/claude/work/scripts/shot.py "http://127.0.0.1:8775/u5-diode/|/home/claude/work/shots/u5-x.png|1440|900|<optional JS to run first>"
```

`shot.py` takes any number of `url|output.png|width|height|js` jobs and prints page errors. Look at
your screenshots with the Read tool at 1440 px and at 390 px, in light and in dark
(`document.documentElement.dataset.theme='dark'` then call your redraw). Fix what you see: clipped
labels, overlapping text, wrong text direction, empty states. Zero page errors.

## 10. Student sign-in, scoring and the results sheet in the lab (`track.js` -> `window.DiodeTrack`)

Added on 11.12 at the teacher's request: the lab itself (not only `guided.html`) identifies the student,
scores the graded items "like the guided activity" and reports to the same Google Sheet, so the teacher
has a record of what each student did and can grade it.

**What is graded.** The "check yourselves" questions of the learn tab, the parts of the curated
workshop exercises, and (as free practice) the drill and the random generator. The live lab tab is not graded.

**The scoring rule (the guided activity's rule).** An item has points (`pts`). Solved at the first try
without hints: full points. Every wrong answer costs 1 and every opened hint costs 1, but an item that
is finally solved is worth at least 1. "Show the solution" before solving: 0. The first final result
of an item counts; solving it again later changes nothing. Points per item:
learn question - multiple choice 2, numeric 3; workshop part - by the exercise's level: א 2, ב 3, ג 4,
and a multiple-choice part 2; drill question 1 (one shot: right 1, wrong 0); random-generator part 2.
Revealed model answers and the homework checker are not graded.

**Groups** (these are the five "stations" the sheet has columns for - ids are fixed):
`learn21` לימוד - מפגש 21 (learn stations 1-5) · `learn22` לימוד - מפגש 22 (learn stations 6-8) ·
`ws21` סדנה - תרגילי מפגש 21 · `ws22` סדנה - תרגילי מפגש 22 ובגרות · `free` אימון מהיר ומחולל.
Optional material (learn station 8, the zener exercises) is `optional: true`: it earns points but is
not part of the maximum.

**The API the tabs call** (all calls are safe when nobody is signed in: they keep working and return
the same shapes, they just record nothing):

```
DiodeTrack.declare(items)                 once at mount: every fixed graded item of your tab
    items = [{ id, group, pts, optional?, titleHe, skillHe, kind: 'num' | 'mc' }]
DiodeTrack.get(id) -> { state: 'open' | 'solved' | 'revealed', wrong, hints, earned, pts, attempts: [text] }
DiodeTrack.wrong(id, answerText)          a wrong answer was checked
DiodeTrack.hint(id)                       a hint was opened (call once per hint opened)
DiodeTrack.solved(id, answerText, expectedText) -> { earned, pts, first: bool }   first=false: it was already final
DiodeTrack.revealed(id, expectedText)     the solution was shown before the item was solved
DiodeTrack.free(item, result)             one-off practice items (drill, random): item as in declare (id unique
                                          per generated question, group 'free'), result = { ok: bool, wrong, hints,
                                          revealed, answerText, expectedText }
DiodeTrack.student() -> { name, phone } | null        DiodeTrack.preview -> true in the teacher's ?preview=1
DiodeTrack.onChange(fn)                   called after sign-in, sign-out and every score change
DiodeTrack.summary() -> { score, max, groups: { learn21: { earned, max, done, total }, ... } }
```

Item ids are stable strings: `learn.s3.q2`, `ws.m21-11.b`, `drill.<n>`, `rand.<family>.<n>`.
A tab shows the points of each graded item next to it (`3 נק'`), shows what was earned once it is final,
and restores the final state of items from `DiodeTrack.get(id)` when it draws them (a signed-in
student who returns sees the same solved items the sheet has). When `DiodeTrack.student()` is null the
points are still shown, with no score.

**Sign-in** is a dialog on the first visit: first name, last name, mobile phone - the same fields and
validation as the guided activity (`guided/core.js`), pre-filled from another activity on the site if
one was signed in on this device. A small "continue without signing in" link lets a visitor in as a
guest; the header chip then says so and offers to sign in. `?preview=1` is the teacher's view: no
dialog, nothing is sent.

**Reporting** uses the guided runner's wire format unchanged (`type: 'batch'`, `head`, `events`,
`summary` - read `guided/core.js` and `guided/gas/Code.gs`), with `app: 'u5-diode-lab'`. The sheet script
only needs that id in `APPS` (tab suffix ` - דיודה מעבדה`). Same queue discipline as the runner: every
final item is saved in the browser first, queued, sent in small batches, and leaves the queue only
when the sheet answered; reloading must not create duplicates. The address is `guided/config.js`'s
endpoint (the lab loads that file).

## 11. Illustrations in the lab (11.12: "the pictures are small - integrate them better")

Ten house-style illustrations exist in `img/` at 520 px (`st-valve`, `st-boxes`, `st-bridge`, `st-lines`,
`st-crossroads`, `st-curve`, `st-lamp`, `st-exam`, `st-tank`) and `img/cover.webp` (1536 x 660, the
workbench). They are watercolour drawings on pure white. Rules:
- Show them large: 160 px and up on a desktop, never as a thumbnail-sized decoration in a corner.
- On a light card they sit directly on the card (white on white disappears; `mix-blend-mode: multiply`
  on tinted backgrounds). In the dark theme they sit on a rounded cream "paper" tile (`#fffdf8`).
- An illustration is tied to its idea with one short caption in the teacher's terms (the one-way valve:
  current passes in one direction only; the raised bridge: an open circuit; the three boxes: what is
  inside the diode in each model; the crossing lines and the crossroads: the operating point is where
  the two lines meet; the tank with the overflow pipe: the zener holds the level).
- Every `<img>` has `alt=""`, `loading="lazy"`, a fixed aspect box so the page does not jump, and removes
  itself (and its frame) on error.

### After the independent review (11.12)

- Signing out ("זה לא אני") keeps the student's state on the device, by name and phone (`u5-diode-lab.shelf.v1`,
  at most 15 students). Signing in again with the same name and phone resumes the same attempt: the same row in
  the sheet, the final items stay final. A new attempt number is given only to the same name with another phone.
- The same wrong answer submitted twice in a row counts once, in the learn tab and in the workshop, also across a reload.
- Multiple-choice options do not carry the right answer in the page (no `data-ok`); tests find it in the teacher's preview.
- When a write to storage fails (storage full), the copy in memory is used for the rest of the visit and is still sent.
- A change of student resets the workshop's drill counters and random exercise; device-level "solved" marks are written for guests only.
- The student's panel shows the points collected and the progress per group, never a percentage of the whole site
  (the maximum is 608 points: 70 in the learn tab, 538 in the workshop).
- The sheet script: text read back from the sheet is guarded again before it is written to the analysis sheets
  (`write_`), a submitted row of the lab is coloured light blue and not by percent (`OPEN_ENDED`), and the one-off
  practice questions (`drill.*`, `rand.*`) are left out of the per-step analysis (`ONE_OFF`).
