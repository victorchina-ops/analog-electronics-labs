# Image jobs - guided activity: <topic> (<subject>, <grade>)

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
| hero.png | Landscape, 3:2, full-bleed, no border, no frame | <a wide scene of the subject's "workbench", seen from the front, filling the whole frame: 4-6 named objects of the topic, with blank dials, blank screens and a blank notebook> |
| paper.png | Square, full-bleed | a seamless tileable texture of clean engineering paper, off-white with an extremely faint pale-blue square grid, very low contrast, evenly lit, completely empty: no objects, no drawings |
| st-<station1>.png | Square | <one object or everyday analogy for station 1>; a single vignette isolated on a plain flat white background, no border |
| st-<station2>.png | Square | <one object for station 2>; a single vignette isolated on a plain flat white background, no border |
| st-<station3>.png | Square | <one object for station 3>; a single vignette isolated on a plain flat white background, no border |
| st-final.png | Square | a rolled certificate tied with a ribbon and a wax seal, beside a round brass medal on a striped ribbon; a single vignette isolated on a plain flat white background, no border |
| hint.png | Square | a brass magnifying glass held over <a small object of the topic>; a single vignette isolated on a plain flat white background, no border |
| formula.png | Square | an open notebook with blank pages, <a tool of the subject> and a sharpened pencil lying on it; a single vignette isolated on a plain flat white background, no border |
| res-great.png | Square | a trophy cup with two laurel branches and <a small emblem of the subject> on the cup; a single vignette isolated on a plain flat white background, no border |
| res-keep.png | Square | <an open toolbox or pencil case with the tools of the subject, blank dials>; a single vignette isolated on a plain flat white background, no border |

<!-- The template already ships paper, st-final, hint, formula, res-great and res-keep in this style
     (electronics flavour). Keep them and delete their rows, or regenerate them for another subject
     or another palette. -->
