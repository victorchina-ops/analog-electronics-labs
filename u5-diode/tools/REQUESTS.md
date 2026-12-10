
## From the lab owner (lab.js / lab.css)

1. **[DONE - visuals owner]** **visuals.js - `drawZenerCharacteristic`**: please accept an optional operating point in `data`
   (`{ IZ_mA, regulating }`, which lab.js already passes) and mark it on the reverse branch at `-VZ`
   with a dot in `--c-q`, so the characteristic beside the regulator shows where the zener works now
   and how close `IZ` is to `-IZmax`. Today the lab shows that only in the IZ / IZmax gauge below it.
2. **Shell (styles.css / app.js) - header on phones**: at 390 px the sticky `.app-header` is about
   360 px tall (brand, three nav buttons, three action buttons on several rows), almost half the
   screen, and it covers the drawings while scrolling. Suggest making it non-sticky below 640 px, or
   collapsing the action buttons into one row.

## From the learn owner (learn.js / learn.css)

1. **visuals.js - a close-up of the symbols** (`drawDiodeSymbol(canvas, { led:false|true }, opts)` or
   one call that draws both): the diode and the LED symbol, large, with the terminals labelled `A` and
   `K`, the Hebrew words אנודה / קתודה under them, and the red current arrow `I` from A to K (the first
   figure of lesson 21). Station 1 of the learn tab draws this itself for now (`drawSymbols` in
   learn.js, same colours from `palette()`); it would be better in the library so the lab and the
   workshop can use it too.
2. **visuals.js - `drawSeriesCircuit` / `drawLedBranch`: an option that hides the current arrow and the
   moving dots** (e.g. `hide.flow: true`). `hide.I` hides the value only; the red arrow `I` is still
   drawn on a conducting circuit, so a question figure ("in which circuits does the diode conduct?")
   gives the answer away. The learn tab works around it by passing a copy of `sol` with
   `conducting:false`, which also draws the right symbols; a real option would be cleaner.

## From the workshop owner (workshop.js / exercises.js)

1. **visuals.js - `drawSeriesCircuit` (and `drawLedBranch` 'loop'): an option that hides the state.**
   In "is it conducting?" questions (meeting 21 exercises 4, 5, 6, ע4, ע7, and the drill) the red current
   arrow `I` and the flow dots are drawn whenever the diode conducts, so the drawing gives the answer
   away. Please honour `opts.hide.state` (as `drawLedBranch` already does for its "כבויה" text) by not
   drawing the arrow, the dots, the glow or any on/off note. Workaround in workshop.js today: the
   solution is passed with `conducting: false` for those figures (figure flag `noState`).
2. **visuals.js - `drawSeriesCircuit` for two diodes in parallel** (homework ב6 of meeting 21: source,
   resistor, D1 and D2 in parallel). There is no drawing for it; the workshop shows only the two
   characteristics for that exercise. A `kind: 'parallel'` (or `nParallel: 2`) would complete it.

## From the guided-activity owner (guided/sim-diode.js)

1. **visuals.js - `drawLedBranch`: an opt-in `opts.lit` override** (`undefined` = as today; `false` = draw every
   LED unlit and without the current arrow and dots, whatever the data; for `kind:'pair'` also `'LED1'` / `'LED2'`).
   The guided activity must show the branch before the student has found whether the LED is lit, and today the
   drawing lights it from the data. The adapter works around it by passing a feed voltage of 0 with the real value
   written in `spec.label`; with the option that hack can go.
2. **visuals.js - `drawIVGraph`: an opt-in `opts.hideGrid`** (default false) that drops the grid lines and minor
   ticks of an axis whose numbers are hidden (`hideTicks`). With the numbers hidden the grid still lets a student
   count lines from a labelled point to the operating point. Default unchanged.
3. **visuals.js - `drawIVGraph`, `hideTicks: { x: 'all' }` / `{ y: 'all' }`**: hide every number of one axis only.
   Today `true` hides both axes, so the adapter passes a long list of every possible tick value instead.
