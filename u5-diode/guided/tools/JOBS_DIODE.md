# Image jobs - unit U5: the guided diode activity and the lab's learning stations (electronics, grade 11)

Generate each image below with the imagegen skill's built-in image_gen tool (not the CLI fallback, not
scripts/image_gen.py, not OPENAI_API_KEY). One image per job. Save each one as a PNG in the folder `out`
next to this file, using exactly the file name given (copy it there from wherever the tool saves it).
Skip a job whose PNG already exists in `out`. When all are saved, print the list of saved files and stop.

## Style (append to every job)
Style: vintage technical illustration in the manner of a 1950s electronics handbook, confident navy-blue ink
line work with fine cross-hatching, soft watercolor washes in teal, amber and coral, on clean off-white paper.
No text, no letters, no numbers, no labels, no writing of any kind, no people, no faces, no logos.

## Jobs
| file | format | subject |
|---|---|---|
| hero.png | Landscape, 3:2, full-bleed, no border, no frame | an electronics workbench seen from the front, filling the whole frame: on the left a vintage bench power supply with one large round voltage dial with a blank scale and two brass terminals, wired to a small wooden board that carries a striped resistor and a round indicator lamp glowing warm amber; beside it a round analog panel meter with a blank dial, a few small glass diodes with a single band lying on the bench, coiled cables, and a sheet of blank graph paper with a wooden ruler and a pencil |
| st-valve.png | Square | a brass one-way water valve drawn as a cut-away: a short pipe with a hinged metal flap inside, pushed open by water streaming through in one direction; a single vignette isolated on a plain flat white background, no border |
| st-lines.png | Square | the corner of a drafting table with a sheet of blank graph paper, a wooden ruler and a sharpened pencil; on the paper two straight ink lines cross at one point marked by a small round dot; a single vignette isolated on a plain flat white background, no border |
| st-curve.png | Square | a vintage oscilloscope with a round screen showing one single bright line that runs flat and then bends sharply upward, a blank scale around the screen and two large knobs below; a single vignette isolated on a plain flat white background, no border |
| st-lamp.png | Square | a vintage round panel indicator lamp with a faceted amber lens glowing warmly, mounted on a small piece of metal panel with two screw terminals and one striped resistor soldered to a terminal; a single vignette isolated on a plain flat white background, no border |
| st-turnstile.png | Square | a single one-way turnstile gate with three metal arms on a short post, standing on a small patch of tiled floor; a single vignette isolated on a plain flat white background, no border |
| st-boxes.png | Square | three small open wooden boxes standing in a row on a workbench: the first holds a short piece of bare copper wire, the second a small cylindrical battery, the third a small cylindrical battery next to a striped resistor; a single vignette isolated on a plain flat white background, no border |
| st-bridge.png | Square | a small iron drawbridge over a narrow canal with its deck raised open, a gap between the two banks, a little lantern on one bank; a single vignette isolated on a plain flat white background, no border |
| st-crossroads.png | Square | two straight country roads crossing at one point seen from above at an angle, with a single wooden signpost with blank boards standing exactly at the crossing; a single vignette isolated on a plain flat white background, no border |
| st-exam.png | Square | a wooden clipboard holding a sheet of blank paper, a sharpened pencil lying across it and a small round indicator lamp glowing amber beside it; a single vignette isolated on a plain flat white background, no border |
| st-tank.png | Square | a round rooftop water tank on short legs with an overflow pipe near its top spilling a thin stream of water, the water level inside held exactly at the pipe, an inlet pipe filling it from above; a single vignette isolated on a plain flat white background, no border |

## After generating
Bring the PNGs into the workspace and run, from the unit folder:

    python3 guided/tools/process_images.py <folder with the PNGs> --favicon st-lamp

It writes the web images into `guided/img/` (the hero replaces the placeholder `hero.webp`). The guided
page already refers to `st-valve`, `st-lines`, `st-curve`, `st-lamp`; the lab's learn tab uses one vignette per
station (`st-valve`, `st-boxes`, `st-bridge`, `st-lines`, `st-crossroads`, `st-lamp`, `st-exam`, `st-tank`).
Until a file exists the page simply shows no picture there.
