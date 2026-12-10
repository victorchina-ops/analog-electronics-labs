# Guided diode activity - the outline agreed with the teacher

`ACTIVITY_ID = 'u5-diode-guided'` (already in `guided/gas/Code.gs`, tab suffix ` - דיודה`). Five stations
(the shared results sheet has five station columns - do not add a sixth). About 45 steps, about 145
points, 45 to 70 minutes. Stations 1 to 4 are identical for everyone; station 5 has personal values.
Sign-in, scoring and hint prices as in the two earlier activities (the defaults of `config.js`).

The quiz that closes the unit has two questions (a characteristic with a load line and an operating
point; an LED at a comparator output). Station 5 has the same two shapes with other numbers, so the
activity is the rehearsal for it. The quiz's own numbers are reserved and must not appear
(BUILD_NOTES section 2; `DiodeEngine.isReservedSeries`, `isReservedLed`). The zener is optional
material and is **not** in the guided activity (it is taught and practised in the lab site).

Skills (keys are free, names in Hebrew):
`models` חישוב בשלושת המודלים · `conduct` מוליכה או לא · `loadline` קו העבודה: הנקודות A ו-B ·
`fromline` מהקו אל המעגל · `fromchar` המודל מתוך האופיין · `qpoint` נקודת העבודה ·
`ledcurrent` הזרם בנורית ונגד ההגבלה · `ledstate` דולקת או כבויה · `branch` מפלי מתח קבועים בענף

Numbers are in the units the exam uses: currents in mA, voltages in V, resistors in Ω (say the unit in
the question and show it beside the input).

## Station 1 - חימום: מה יש בתוך הדיודה (simulator open, about 12 points)
The lesson's first example: `E = 10 V`, `R = 1 kΩ`, forward bias. Panel: the circuit with the "inside the
diode" view and its meters; the student switches models.
1. info - the idea: a conducting diode is replaced by what is inside it; three models (wire / internal source / internal source and resistor). Vignette.
2. sim - switch between the three models in the simulator and watch what appears inside the diode (task done when all three were chosen).
3. num `models` 1 pt - model 1: the current (10 mA). The panel shows model 1 but with the current hidden: calculate first.
4. num `models` 2 pt - model 2, `VD = 0.7 V`: the current (9.3 mA). Trap: 10 (did not subtract VD).
5. num `models` 2 pt - model 3, `VD0 = 0.7 V`, `rd = 20 Ω`: the current (9.12 mA). Traps: 9.3 (forgot rd), 10.
6. num `models` 2 pt - model 3: the voltage on the diode (0.88 V). Traps: 0.7 (the threshold only).
7. mc `models` 1 pt - the three currents are close because the source is much larger than the diode's voltage; with a small source the model decides the answer.
8. sim - flip the diode in the simulator (task done on the flip).
9. mc `conduct` 2 pt - the diode is reversed: what does a voltmeter on the diode show? (the whole 10 V; options: 0 V - "a blocked diode is not zero volts, it is an open circuit"; 0.7 V; 9.3 V).
10. mc `conduct` 2 pt - back to forward bias with a 0.5 V source and `VD = 0.7 V`: conducting? (no: below the threshold, current 0, and 0.5 V on the diode).

## Station 2 - קו העבודה ונקודת העבודה (simulator open, about 16 points)
The lesson's second example: `E = 1.5 V`, `R = 50 Ω`, the diode `VD0 = 0.6 V`, `rd = 10 Ω`. Panel: circuit plus the
I-V graph. The characteristic is on the graph from the start; the load line and Q are added as the
student finds them (calculation before the simulator shows it).
1. info - two lines on one graph: the characteristic is everything the diode allows, the load line everything the source and the resistor allow; the circuit sits where they meet.
2. num `loadline` 2 pt - point A: short the diode. The current (30 mA). Trap: 0.03 (amperes).
3. num `loadline` 1 pt - point B: disconnect the diode. The voltage (1.5 V).
4. sim - press "שרטטו את קו העבודה" in the panel: the red line from A to B appears and meets the characteristic (task done on the press).
5. num `qpoint` 2 pt - calculate the current at the meeting point (15 mA). Traps: 18 (forgot rd), 30 (point A), 25 (forgot VD0).
6. num `qpoint` 2 pt - the voltage on the diode there (0.75 V). Trap: 0.6. After this step Q is marked on the graph with its projections.
7. mc `qpoint` 2 pt - prediction: the source is doubled to 3 V. Does the current double? (more than double, because the threshold stays 0.6 V).
8. sim - set the source to 3 V with the slider and watch the line move parallel to itself (task done when E is 3 V).
9. num `qpoint` 2 pt - the new current (40 mA).
10. mc `loadline` 2 pt - back at 1.5 V the resistor is doubled to 100 Ω: which point moves? (A drops to 15 mA, B stays at 1.5 V).
11. num `fromline` 3 pt - the other direction, as in the 2021 exam with a transistor: a load line meets the voltage axis at 6 V and the current axis at 12 mA. The resistor (500 Ω). Traps: 0.5 (kΩ), 72 (multiplied). The panel shows that line alone.

## Station 3 - שאלת אופיין ונקודת עבודה (compute mode, about 30 points)
Question card: "לפי שאלת בגרות ישנה" - a source of 2 V, a resistor of 60 Ω and a diode whose characteristic
is drawn (figure `guided/img/char-question.png`, the lesson's own figure: the circuit and the
characteristic through (0.6 V, 0) and (0.7 V, 10 mA)). Sub-questions as in lesson 21 exercise 11 plus
the power. Panel: the circuit with the given data, and the characteristic; found values are added.
1. num `fromchar` 2 pt - read the graph: at which voltage does the characteristic start to rise? (0.6 V).
2. num `fromchar` 4 pt - the dynamic resistance from the slope (10 Ω). Traps: 0.01 (did not convert mA), 70 (V/I at one point), 100.
3. mc `models` 2 pt - which model is this diode? (model 3: internal source 0.6 V and internal resistor 10 Ω).
4. num `loadline` 3 pt - point A (33.33 mA). Traps: 0.0333, 23.33.
5. num `loadline` 2 pt - point B (2 V).
6. mc `qpoint` 2 pt - prediction: will the diode's voltage at the operating point be 0.6 V, more, or less? (more: the internal resistor adds a drop).
7. num `qpoint` 5 pt - the current at the operating point (20 mA). Traps: 23.33 (forgot rd), 33.33 (point A), 28.57 (forgot VD0).
8. num `qpoint` 4 pt - the voltage on the diode (0.8 V). Traps: 0.6, 0.7.
9. num `models` 2 pt - the voltage on the resistor (1.2 V). The check: 1.2 + 0.8 = 2.
10. num `qpoint` 3 pt - the power in the diode, in mW (16 mW). Traps: 0.016, 12 (used 0.6 V), 40 (used the source).
11. mc `loadline` 2 pt - tagged "הכנה לטרנזיסטור": the resistor is replaced by a larger one. What happens to the operating point? (it moves down along the characteristic: A drops, B stays).

## Station 4 - הנורית בשאלות הבגרות (compute mode, about 34 points)
Three original exam sections and one more exam structure. The op-amp and the transistor are not
learned yet, so the output voltage or the switch state is given - say so on the card. Original
figures: `bagrut-2024-q3.png`, `bagrut-2024-q4.png`, `bagrut-2023-q4.png` (in `guided/img/`). State each
source exactly: "שאלון 815381, קיץ 2024, שאלה 3, סעיף א" and so on. Panel: the branch alone, drawn with
`DiodeVisuals.drawLedBranch`, values given, current hidden; when the current is found the LED lights.

Part 1 - 2024 question 3 section a. `VCC = 5 V`, `VLED = 1.5 V`, `R = 0.2 kΩ`; the transistor is saturated: a closed switch with `VCE(sat) = 0.2 V` left on it.
1. mc `branch` 2 pt - what is in series in the LED's branch? (LED, resistor, closed switch: two fixed drops come off VCC).
2. num `branch` 3 pt - the voltage left for the resistor (3.3 V). Traps: 3.5 (forgot the switch), 5.
3. num `ledcurrent` 4 pt - the LED current (16.5 mA). Traps: 17.5, 25, 0.0165.

Part 2 - 2024 question 4 sections b and c. Two LEDs at the op-amp output, `VLED = 2 V` each, `R5 = 0.2 kΩ` with LED1, `R6 = 0.1 kΩ` with LED2. In the original drawing LED1 points toward the output node and LED2 toward ground.
4. mc `ledstate` 3 pt - the output is +5 V: which LED is lit? (LED2).
5. num `ledcurrent` 4 pt - its current (30 mA). Traps: 15 (used R5), 50 (did not subtract VLED).
6. mc `ledstate` 2 pt - after a resistor is shorted the output becomes -4 V: which LED now? (LED1).
7. num `ledcurrent` 4 pt - its current (10 mA). Traps: 20 (used R6), 30 (added instead of subtracting).

Part 3 - 2023 question 4 section c. When the LED is lit the op-amp output equals the supply, 6 V. `VLED = 1.5 V`, `R3 = 500 Ω`.
8. num `ledcurrent` 4 pt - the output current (9 mA). Trap: 12.
9. mc `ledstate` 2 pt - for which output voltages is this LED lit? (above 1.5 V, in its conducting direction).

Part 4 - the structure of 2025 question 3 (a diode in the collector branch; lesson 22 exercise 8). `VCC = 10 V`, `VD = 0.7 V`, `RC = 1 kΩ`, a current of 5 mA flows in the branch. Figure `collector-branch.png`.
10. num `branch` 4 pt - the voltage at point Y to ground (4.3 V). Traps: 5 (forgot the diode), 9.3 (forgot the resistor), 5.7.

## Station 5 - משימה אישית (compute mode, personal values, about 55 points; hints cost 2 and 3)
Worded like an exam question, with the student's numbers inside the sentences, in two parts.

Part A - a series circuit with a source `E`, a resistor `R` and a diode whose characteristic is drawn in the panel and also described in words: it rises from `(VD0, 0)` and passes through `(V2, I2)`.
1. num `fromchar` 5 pt - the threshold voltage.
2. num `fromchar` 6 pt - the dynamic resistance.
3. num `loadline` 5 pt - the load line's point on the current axis.
4. num `loadline` 3 pt - its point on the voltage axis.
5. num `qpoint` 7 pt - the current at the operating point.
6. num `qpoint` 6 pt - the voltage on the diode at the operating point.
7. num `qpoint` 4 pt - the power in the diode, in mW.

Part B - an LED with conduction voltage `VLED` and a resistor `R` at a comparator output.
8. num `ledcurrent` 6 pt - the LED current when the output is `Vhigh`.
9. mc `ledstate` 4 pt - the output drops to `Vlow` (below `VLED`): the LED's state and current (off, zero; a wrong option offers the negative "calculated" current).
10. num `ledcurrent` 6 pt - the output is `Vhigh` again: the resistor that gives a current of `I2`.
11. num `ledcurrent` 5 pt - the LED's maximum current is `Imax`: the largest output voltage allowed with the original resistor.

Value space (short lists of round numbers; derive, do not pick, what must fit; enumerate the valid
combinations once and pick from that list):
- Part A: `VD0` in {0.5, 0.6, 0.7}; `rd` in {5, 10, 20, 25, 40}; `R` in {40, 50, 60, 75, 80, 100, 120, 150, 160, 200};
  the operating current `IQ` in {10, 12, 15, 16, 20, 24, 25, 30, 40} mA; `E = VD0 + IQ · (R + rd)` must be a
  multiple of 0.1 V between 1 and 6 V, and `E / R` in mA must have at most one decimal; the second point of
  the characteristic uses `I2` in {10, 20, 30} mA with `I2` different from `IQ`, `V2 = VD0 + I2 · rd`.
  Excluded: anything reserved, the circuits of stations 2 and 3, and the lesson's quiz-like cases with
  `E = 4 V` or the pair (`VD0 = 0.6 V`, `rd = 20 Ω`).
- Part B: `Vhigh` in {5, 8, 9, 10, 12}; `VLED` in {1.5, 1.8, 2, 2.2, 2.5, 3}; `R` in {100, 150, 200, 250, 300, 400, 500, 600, 800, 1000}
  such that the current is between 4 and 25 mA with at most one decimal; `Vlow` in {0.5, 1, 1.2} and below `VLED`;
  `I2` in {5, 8, 10, 16, 20} mA, different from the first current, giving a resistor that is a whole number of ohms;
  `Imax` in {20, 25, 30} mA, above the first current. Never reserved.
`paramsText` gives both parts in one line, for example `E=2V, R=60Ω, (0.6V,0)-(0.8V,20mA) | Vo=9V, VLED=1.8V, R=400Ω`.

## Images
Use these names; a missing image removes itself, and the set will be generated later:
`HERO_IMG: 'hero'`; stations: `st-valve`, `st-lines`, `st-curve`, `st-lamp`, `st-final`; info steps may use `formula` or `hint`.
