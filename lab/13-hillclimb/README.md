# 13 Hill-climbed to the reference

Take the recommended pipeline (an SDF scene, the 02 `hybrid` mapper) and tune it on the torus and line scene until it stands beside the owner's reference image without losing. Every change is one round: a few tries, each scored by the same harness and looked at as a still, then kept or reverted.

The reference image is not ours. It is never stored in the repo. The scripts read it from `ASCIIKIT_REFERENCE`, and the PNG copy, its cell read and every still that shows it stay in `out/` (git-ignored).

```sh
export ASCIIKIT_REFERENCE=/path/to/reference.jpg     # PowerShell: $env:ASCIIKIT_REFERENCE="C:\path\to\reference.jpg"
bun lab/13-hillclimb/score.ts tuned                 # score the final settings
bun lab/13-hillclimb/score.ts r14                   # rerun one round: its base and every try
bun lab/13-hillclimb/score.ts all                   # controls, every round, the final (about 6 minutes)
bun lab/13-hillclimb/score.ts floor sphere diff jitter
bun lab/13-hillclimb/search.ts 100 3 r13:4          # (1+1) search: steps, seed, optional start try
bun lab/13-hillclimb/side.ts                        # out/side.png: reference left, ours right
bun lab/13-hillclimb/side.ts baseline               # out/side-baseline.png: where the climb started
bun lab/13-hillclimb/method.ts all                  # gallery variants on all 7 scenes, into out/
bun lab/13-hillclimb/card.ts tone after             # tone variant as gallery cards (590 px of art) into out/cards/
bun lab/13-hillclimb/card.ts try h1                 # one art-direction round: its base and every try, as cards
bun lab/13-hillclimb/card.ts blind tone 7           # out/blind/s1..s7.png, shuffled with seed 7, key in key.json
bun test lab/13-hillclimb                           # BASELINE reproduces 02-shape hybrid on every scene
```

## Files

- `params.ts`: every knob in one `Params` type, and `BASELINE`, which is exactly the recommended pipeline.
- `render.ts`: the SDF renderer from `06-sdf` with the light, an optional fill light, shading and torus framing as parameters, and the line shaded in its own pass.
- `mapper.ts`: the 02 `hybrid` mapper with the tone curve, ramp, glyph grey, gate and edge set as parameters, plus blanking of flat dark cells by local contrast, everywhere or peeled from the outside in. Its glyph table is cached in this folder's `out/`.
- `log.ts`: the decision log as data. Each round names its change, its tries and the try it kept.
- `rounds.ts`: folds the kept tries over `BASELINE` into `TUNED`.
- `measure.ts`, `png.ts`, `page.ts`, `score.ts`: the harness (below).
- `search.ts`: a seeded (1+1) search over pose, light, tone and line, logging every step to `out/search/`.
- `side.ts`: the side-by-side still.
- `direction.ts`: per-scene art direction for the `tone` variant, as a log of rounds like `log.ts`. `directed` folds a scene's kept tries over the tone settings.
- `card.ts`: gallery-sized cards (art 590 px wide in a 1.425 frame, as at 1280 px), the tries of one direction round, and the blind set.
- `method.ts`: the gallery entry.

`baseline.test.ts` is the regression gate. `BASELINE` through this folder's renderer and mapper gives the same text as `lab/02-shape` `hybrid` on all 7 scenes.

## The harness

1. Render the torus with the candidate settings and screenshot it in headless Chrome. The font size is set so one cell is 17.35 px wide, the reference's pitch.
2. Convert the reference to PNG once (a Chrome screenshot at its natural size) and decode both PNGs in Bun (`png.ts`). I first decoded with `chromeEval`, but `--dump-dom` returned before a large JPEG finished decoding in 3 of 4 runs.
3. Crop each image to its subject (pixels 12% above the background, at least 2 per row or column) and average it into 32 by 32 bins.
4. Score = tone + 0.25 × histogram + 10 × |ln aspect ratio| + 5 × |ln ink ratio|, lower is better.
   - tone: mean absolute grey difference of the bins at 32, 16 and 8 bins, times 100.
   - histogram: the share of non-blank cells that would have to change class (` .:-=+*#%@` or other) to match the reference's character mix. The reference's characters are read back from the image by template matching (`readCells`), cached in `out/`.
   - aspect and ink: subject box shape and total brightness against the reference.

How I know the harness measures the right thing:

| control | score | tone | what it shows |
|---|---:|---:|---|
| the reference's own characters and greys, `ref` look | 0.22 | 0.15 | the floor: same text, our font |
| same in the `plain` look | 2.03 | 0.46 | Menlo is heavier than the reference font: ink 1.36 |
| same in the `spaced` look | 4.89 | 0.15 | the aspect term catches a 1.68 vs 1.05 stretch the bins hide |
| wrong subject (sphere, baseline settings) | 23.01 | 4.83 | |
| recommended pipeline (baseline) | 27.40 | 3.51 | worse than the wrong subject: 2.98x too bright, 14% `@` (27.26 before the 02 glyph-table fix) |

The read-back of the reference matches the image by eye. Its mix is `.` 41%, `-` 23%, `:` 13%, `=` 13%, `+` 5%, `*` 3%, `#` 2%, no `%@`, over 714 cells in a 54 by 26 subject.

Noise. Rendering is deterministic, so the same settings give the same score. Moving every continuous knob by up to 0.5% spreads the r22 score over 0.34 (8 samples, 2.05 to 2.39, `score.ts jitter`), because a few cells flip glyph. Search winners lose about 0.2 when their values are rounded (winner's curse). So a difference under about 0.3 is noise. At the final settings the same jitter spreads 6.39 to 6.52 (0.13), so 0.3 stays a safe bar. I added the aspect term after round 5 and the ink term after round 12. Every score below is from the final harness (`score.ts all`). Rows r1 to r22 were scored before `lab/02-shape` got `#%@` back in its glyph table, which moved the baseline from 27.26 to 27.40 and left r22's 2.29 unchanged.

## Decision log

Scores are the final harness. "Base" is the state before the round.

| round | change | why | base → best try | verdict |
|---|---|---|---:|---|
| r1 | cell look plain or tight | reference cells are 0.50 wide per height, ours 0.80 | 27.26 → 29.76 | reverted: denser text with the tone still 2.8x too bright |
| r2 | tone curve | 23% `%@`, ink 2.95x | 27.26 → 17.54 | kept gamma 2.2, gain 0.9 (gain 0.6 would win on the final harness, 16.16; later rounds retuned both) |
| r3 | edge glyphs | 28% of cells were `` ` _ ' ~ / ``, never in the reference | 17.54 → 11.50 | kept: no shape matching at all. Ramp-only edge sets put `.` on every edge cell |
| r4 | light with tone | the reference is lit from the left at a grazing angle | 11.50 → 6.97 | kept point light at (-6, -1, 0), gamma 0.8, gain 1.2 |
| r5 | cell look again | r1 ran with the wrong tone | 6.97 → 6.95 | reverted: noise. Added the `ref` look (0.1 em spacing, line 1.4) |
| r6 | composition from the reference | subject 54x26 cells, ring radius 1.2 units, line behind the ring | 6.97 → 5.30 | kept: `ref` look, 58x28 frame, R 0.92, r 0.28 |
| r7 | pose sweep, tilt and roll | | 5.30 → 5.53 | reverted |
| r8 | ramp without `%@` | the reference tops out at `#` | 5.30 → 4.55 | reverted at the time; r21 retested it on the final state |
| r9 | dim the glyph grey, not the glyph | ink 1.40 with a close histogram | 5.30 → 3.71 | kept glyph grey gain 0.65 |
| r10 | ramp capped at `#` | | 3.71 → 3.55 | kept `.:-=+*###` (within noise; matches the reference's top) |
| r11 | yaw | hole and lit wall in the wrong place | 3.55 → 5.28 | reverted |
| r12 | search seed 1, 80 steps | hand sweeps stalled | 3.55 → 3.12 | kept |
| r13 | face-on ring turned about the vertical axis | the reference's hole is a tall ellipse (278x451 px) in a round outline | 3.12 → 3.33 | reverted on score, but its still was the first with the reference's structure |
| r14 | search seed 3 from r13 try 4 | | 3.12 → 2.51 | kept: tilt 1.39, yaw -0.4, r 0.32, light (-8.1, -1.9, 0) |
| r15 | bigger ring | difference map | 2.51 → 2.92 | reverted: more ink, more cells |
| r16 | specular, rim, AO, shadow, wrap | upper-right `####` blob | 2.51 → 2.50 | reverted: noise |
| r17 | no specular with more gain | | 2.51 → 3.61 | reverted |
| r18 | search seed 4 with line and ring knobs | | 2.51 → 2.37 | reverted: under the bar after rounding |
| r19 | brighter line | the reference draws the line across the hole as `-==-` | 2.51 → 2.25 | kept line gain 1.6 (score and still agree) |
| r20 | leave the darkest cells blank | 791 cells to the reference's 714 | 2.25 → 5.48 | reverted: the face is one flat tone, so a threshold removes all of it |
| r21 | ramp `.:--=+*#` again | it won r8 on the final harness | 2.25 → 4.48 | reverted |
| r22 | steeper glyph grey | reference `#` is near white, ours grey | 2.25 → 2.29 | kept glyph grey gain 1.0, gamma 2.2: within noise, and the still has the reference's highlight punch |
| r23 | line as its own pass, lit by how much it faces the camera | judge: our line breaks into `==-.` chunks at the lower left and fades to dots at the upper right | 2.29 → 3.14 | kept view-lit line 0.5: every row is `:==:`, one stroke corner to corner and across the hole. The score loses 0.85, all histogram (dots 40% to 35%) |
| r24 | second, weaker fill light from the right | judge: the right edge is a wide band of dots with no contour | 3.14 → 6.30 | reverted: from the right it also lights the left band's inner wall and fills the hole with `:::`; from the front right the whole right band turns to dashes, still swollen |
| r25 | blank flat dark cells by local contrast (3x3) | r20's single threshold also emptied the face | 3.14 → 8.37 | reverted: the right contour turns crisp, but the hole's dots go too and the rim leaves a ghost outline of lone dots |
| r26 | peel those cells only where they connect to the background outside the ring | keep r25's contour, keep the hole's texture | 3.14 → 6.35 | kept below 0.15, contrast 0.12, rim off: the right band ends `=--:.` like the reference's `---:.`, the hole keeps its dots. The score loses 3.3, all histogram (dots 35% to 21%) |
| r27 | fill light from below | the reference's front lip `-+*##**+++===` is its brightest bottom row | 6.45 → 6.22 | reverted: within noise, and it relights the lower-right outer side as a `::::::` band, undoing r26 |
| r28 | raise the light to the ring's height | the reference's far inner wall `*#*`, `##=`, `*#+` peaks at mid height, ours near the top | 6.45 → 6.34 | kept height -0.8 (6.47, within noise): the right wall now reads `-###+`, `+##*`, `=##*`, `+**+` at mid height |

After r22: 27.26 to 2.29 against a floor of 0.22 (tone 3.47 to 1.10, histogram 65.5 to 4.5, ink 2.95x to 0.99x). Tries scored: 121 in 22 rounds plus 380 search steps.

Rounds 23 to 28 answer a blind judge who compared `out/side.png` after r22 and preferred the reference, about 65% sure. Its three reasons were the targets: the line breaks up, the right edge is a mushy band of dots, and the hole shows no far inner wall and the front lip no curve. The score is a guide there, the still decides, because the score rewards the dot carpet the judge disliked. Final 6.47 (tone 1.13, histogram 20.9, ink 1.00x): the tone map and ink hold, and the whole loss is the character mix, 21% dots against the reference's 41%. Tries scored: 144 in 28 rounds.

Final settings (`TUNED`): `ref` look (0.602 em glyph, 0.1 em spacing, line 1.4, cells 0.50 wide per height), 58 by 28 cells. Torus R 0.92, r 0.32, tilt 1.39, yaw -0.4, roll 0. Line from (-1.72, -1.59, 0.8) to (1.58, 1.57, 0.8), radius 0.03, shaded on its own at 0.5 times how much it faces the camera. Point light at (-8.1, -0.8, 0), falloff 5.5, ambient 0.06, diffuse 0.75, specular 0.6 at power 40, no rim, no fill light. Tone gamma 0.8, gain 1.2, ramp ` .:-=+*###`, glyph grey `fg = tone^2.2`. Cells under tone 0.15 with no neighbour 0.12 brighter are left blank where they connect to the background outside the ring. Density everywhere (edge set empty, so the 02 ramp-coverage flag has no effect).

## Where ours is better, where the reference is

Still: `out/side.png` (reference left, ours right, same height). Start of the climb: `out/side-baseline.png`. Make them with `side.ts`.

Ours is better at:

- The line. One `:==:` stroke from corner to corner, the same width and grey in every row, visible across the hole (r23). The reference's upper-right end runs into the ring's right edge over rows 3 to 6, so you cannot see where it goes behind.
- The outline. Our outer ellipse steps evenly row by row and the right band now ends in `=--:.` (r26). The reference's left and upper-left edge carries stray `.` and `:` cells outside the curve.
- Highlights and the left limb. Our `##` on the left band and `###` on the right wall are brighter than the reference's, which the judge liked.
- Everything that is not the picture: it is one settings object, renders in 0.26 s, repeats exactly, and can turn or animate.

The reference is still better at:

- Texture. Its hole and outline are dotted (41% of its cells are `.`, ours 21%), which reads as soft and drawn. Ours reads cleaner and a little harder.
- The front lip. Its bottom row `-+*##**+++===` is the brightest row of the lower band, so the lip reads as lit from below and curved. Ours fades from the band's top row down. A fill light from below (r27) brightened the lip but relit the lower-right outer side.
- The upper inner wall. Ours is a 4-cell `####` patch where the reference has `=+****#*=`.

## Gallery variants

`method.ts` applies `TUNED` to all 7 scenes in a 64-column landscape frame like the other methods, with the torus zoomed out 10% so the line fits. `tuned` uses the core `tight` look, the closest the core has to the reference's cells. `tuned-spaced` uses the same look as 02 `hybrid`. The core has no look with 0.1 em spacing and line 1.4, so the gallery cannot show the exact `ref` look. Adding `{ advance: 0.602, spacing: 0.1, line: 1.4, sx: 6, sy: 12 }` to `LOOKS` in `lab/core/frame.ts` would.

The light was tuned for the torus and does not carry over. The sphere is lit only on its left half, the cube shows only its left face, and the word is hard to read because the grazing light leaves its front face dim. `tone` takes only the tone settings and the line pass, keeps the upper-left light, and art-directs the cube, word and heart (next section).

## Art direction for `tone` at card size

The owner's reviewer looked at the recommended row (`tone`) in `lab/gallery.html` at 1280 px, where a card shows about 590 px of art, and could not name three scenes without their labels. The other four (torus, sphere, logo, photo) were fine and are untouched: their card HTML is byte-identical before and after.

| scene | what was wrong | what changed (`direction.ts`) |
|---|---|---|
| cube | It read as a shield. The top and left faces were both `#` and `*`, and the right face was dim dots that faded into the field, so the right outline vanished and the shape tapered to a point. | c1: directional light, no specular, so each face is one flat tone. c2: an isometric pose (turned 45°, tipped 35.3°) and the light solved from the three face normals for tones top 0.95, left 0.55, right 0.25, which land on `#`, `+` and `:`. c3: cells whose sub-samples straddle two faces (mean normal length under 0.985) drop to half tone, so the three edges show as a thin darker line. c4: a point light on that direction instead of the directional light, so each face keeps its tone but carries a gradient (next section). |
| word | Unreadable. It spanned 34 of 64 columns with an x-height of 8 rows, and the turned sides filled the counters with `:` and `.`. | w1: turned a third as far as the scene's pose, framed 1.5x so it spans columns 5 to 61 of 64 with an x-height of 12 rows, and lit by a near-frontal directional light without specular so every letter face is `#` and the sides stay dim. At 1.6x the last `i` ran into the card's padding; 1.75x cut it off. |
| heart | Barely a heart. The 0.45 rad turn merged the right lobe and the notch into one round top, and the flat lower face was one band of `-`. | h1: face-on, framed 1.1x, lit by a close point light above and a little left (falloff 3.2) with a broad specular, so the notch and both lobes show, the left lobe is brightest, and the lower face runs `+` to `=` to `:` toward the point. |

The levers are new optional fields on `Params`, so `BASELINE`, `TUNED` and anything that spreads them are unchanged. `stage` turns the scene's shape before shading (a list of axis turns, folded into one matrix) and zooms the camera; it applies to the SDF scenes, not to the torus (which has its own `torus` pose) or the photo. `crease` sets the tone of cells that straddle two faces. The mapper and renderer signatures are unchanged.

The cube under a moving light (c4). Under c1's directional light with no specular, each face had one brightness everywhere: on 64 columns the cell means of fully covered one-face cells spread 0.952 to 0.961 on the top (p10 to p90), 0.488 to 0.498 on the left and 0.191 to 0.201 on the right. When 19 moved the light, a face crossed a ramp step all at once: 19's follow clip changed up to 1,345 cells in one frame against a median of 221. c4 puts a point light on the solved direction at 6.9 units with falloff 6 and a weak broad specular (0.27 at power 4.2), fitted by a coordinate search over light position, falloff, diffuse and specular (a throwaway script) to hold the face means near c3's (0.96, 0.49 and 0.20) and widen each face's spread. The faces now run top 0.81 to 0.99 (mean 0.90), left 0.46 to 0.59 (mean 0.52), right 0.20 to 0.24 (mean 0.22), measured the same way: still top, left, right in that order, with the edges from c3. At card size the top reads `#` fading to `*` at the far corner, the left `+` to `*` toward its upper edge, the right `-` to `:` toward its lower right (`out/cards/c4-3.png` against `c4-base.png`). A light at 4.4 units gave more gradient but turned the right face away from the light, so it dropped to the ambient and read `.` (try 2). The right face's spread stays narrow (0.04) because the light grazes it; no light position in the search widened it without breaking the order. What it does to motion is measured in 19 (`lab/19-tone/README.md`, "The cube under a moving light").

What did not work. A crease at tone 0 renders as `.` (the ramp has no blank step for a covered cell) and cuts the cube into three floating tiles. A brighter crease lit only the vertical front edge; the two top edges vanished into the `#` top. For the heart, a light high above left the lower face flat; rim light, AO 5 and gamma 1.1 changed little; and no light fixes the widest point, which is the scene geometry: the lower diamond's side corners are as wide as the lobes.

Stills (git-ignored, rebuild with `card.ts`): before `out/cards/before-<scene>.png`, after `out/cards/after-<scene>.png`, and the three changed scenes side by side in `out/cards/before-after.png`. Every try is `out/cards/<round>-<n>.png`.

Timing. The directed scenes cost more: in one Bun process, best of 7 after 2 warm-ups, the cube went from 123 to 264 ms, the word from 208 to 333 ms and the heart from 271 to 329 ms (load average 6.2, so all six numbers are high). The word draws 2.25 times the pixels at 1.5x. On the cube, the directional light's shadow rays account for most of the rise (197 ms with it, 138 ms with a point light, same run). Folding the stage turns into one matrix took the cube from 336 to 187 ms and the word from 480 to 328 ms in `method.ts --timings`. c4's point light costs about the same as c3's directional light: 219 ms best and 240 ms median against 208 and 225 ms, best and median of 7 after 2 warm-ups in one Bun process, load average 4.1. The timing table below predates c4; `bun lab/gallery.ts` refreshes it.

Photo (p1, done by the orchestrator). The parrot photo has an opaque grey studio background that the Vision cutout kept, so the whole frame counted as the subject. `lab/09-photo` now cleans every Vision cutout with the portable flood fill, seeded from the most common border colour. Even with the background gone and the tone tried at gamma 1.6 and 2.2 (`p1` tries, stills `out/cards/p1-*.png`), a 64-column ASCII photo still read as a blob. So the `tone` variant draws the photo in half blocks (`lab/05-unicode`), the photo mode the plan names.

Blind recognition. Each time a fresh model saw only the seven card-size PNGs in `out/blind/` (no labels, shuffled, key in `key.json`) and named what it saw:

| run | torus | sphere | cube | heart | logo | word | photo | named |
|---|---|---|---|---|---|---|---|---|
| after c1 to h1 | ringed donut with a line | sphere | cube corner-on | heart (sure) | letter A | "ascii" | lumpy blob | 6 of 7 |
| photo tone only (p1) | donut with a line | sphere | cube corner-on (sure) | heart | letter A | "ascii" | lumpy blob | 6 of 7 |
| photo in half blocks | ringed planet with a streak | sphere | cube on one corner | heart | letter A | "ascii" (sure) | a bird's head, maybe a parrot (guessing) | 7 of 7 |

All seven scenes are named without their labels. The photo is the weakest (the judge was guessing).

After this blind run the heart moved from 1.1x to 1.0x (`h2`): at 1.1x its tip reached the last row of the frame. Same pose and light, two rows smaller; re-judged below.

After c4 (cube under a point light) and h2 (heart at 1.0x), a fresh judge named 7 of 7 on the set `out/blind/s1..s7.png` (seed 13, `bun lab/13-hillclimb/card.ts blind tone 13`, key in `out/blind/key.json`): torus "a tilted ring with a line crossing it" (probably), sphere (sure), cube "standing on a corner: bright top face, darker side faces" (probably), heart (probably), "ascii" (probably), letter A (sure), and the photo "a parrot or macaw head in profile" (probably), up from guessing.

Then `c4` was limited to motion (`only: "motion"`): a paired judge preferred the flat-faced cube for a still, because the gradient made the faces look curved. With the stills back on flat faces, a fresh judge named 7 of 7 again (set seed 21): torus "tilted donut with a line", photo "a parrot's head, macaw-like" (probably), letter A (sure), sphere (sure), cube "corner-on: bright top face, two darker side faces" (probably), heart (probably), "ascii" (probably).

The photo scene is now the pear we generate ourselves (no third-party pictures in the repo). A fresh judge on the new set (seed 31) named 7 of 7: "ascii" (sure), heart (probably), cube "corner-on, bright top face and darker sides" (sure), sphere (sure), torus "tilted ring with a line through it" (probably), letter A (sure), and "a grey pear with a stem" (sure).

## Timings

<!-- timings -->
| variant (ms) | torus | sphere | cube | heart | logo | word | photo |
|---|---:|---:|---:|---:|---:|---:|---:|
| tone | 398 | 69 | 284 | 334 | 205 | 255 | 1.7 |
| tuned | 205 | 40 | 67 | 93 | 105 | 85 | 1.6 |
| tuned-spaced | 296 | 63 | 151 | 193 | 196 | 177 | 3.4 |

Best of 7 renders after 2 warm-ups (median and slowest are in `lab/timings.json` under `spread`; load average 5.98 when measured), timed with `performance.now()` around `variant.render(scene)`, each method in its own Bun process (`bun lab/13-hillclimb/method.ts --timings`, run by `bun lab/gallery.ts`; numbers in `lab/timings.json`). 64 columns. Apple M4 (darwin arm64), Bun 1.4.4.
<!-- /timings -->

The final torus in the `ref` look at 58 by 28 cells takes 262 ms best, 276 ms median of 7 after 2 warm-ups (load average 3.65). The outside peel in the mapper is a flood fill over cells, too small to show beside the ray march. Scoring one candidate (render, screenshot, measure) takes about 2.8 s: 100 search steps took 283 s wall time. `side.ts` takes 5.5 s.

## Runs on Windows

Yes, by construction, not yet tried on a Windows machine. Paths go through `node:path`, the browser is found by `browserPath()` and spawned with an argument array, PNGs are decoded in TypeScript (`png.ts`), and the reference path comes from an environment variable. `bun test lab/portability.test.ts` passes. The 02 glyph and Menlo font stack are the same caveat as 02: on another font the glyph table is rebuilt on the first run.

## Verdict

After r22 the score was 2.29, close to the floor, but a blind judge still preferred the reference: our line broke up, the right edge was a mushy band of dots, and the hole showed no inner wall. Rounds 23 to 28 fixed the line (its own pass, lit toward the camera), the right contour (peel flat dark cells from the outside in) and the inner wall's position (light at the ring's height). The score went to 6.47 on the way, entirely from having fewer dots than the reference, so here the score and the eye disagree and the still is the judge.

Left over: the front lip is not lit from below like the reference's, and our texture is cleaner than its dotted hole. A fill light that reaches only the bottom (a light restricted to the ring's lower outer surface, or a fill that the outside peel can still remove) is the next lever. 
Blind judge. Each time a fresh model saw only `out/side.png` (no labels on which side is ours), judged as "a designer choosing art for a dark landing page":

- After r22 (score 2.29): the reference won, 65% sure. Ours lost the line, had a mushy right edge and no inner wall.
- After r28 (score 6.47): ours won, 65% sure. It liked our highlights that pop on a dark page, the line that reads as one straight rod through the hole, the even outer silhouette and a light direction that reads at a glance. It still preferred the reference's lit front lip, its soft dotted hole and its gentler tone steps, and called our line stamp a little mechanical.

So against the reference it no longer loses, by a modest margin.

Two findings for the rest of the lab. The 02 `hybrid` mapper counted `#`, `%` and `@` as blank when it built its tone curve; that is fixed in `lab/02-shape` (the glyph table now always measures the ramp), and the baseline here rescored 27.40 against 27.26 before, so the climb's conclusions stand. For a look like this reference's, shape matching on the silhouette lost to plain density in every try (r3), so the plan's recommendation moved to density with these tone settings (`tone` variant), with shape matching as an option.
