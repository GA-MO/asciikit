# 19 Light, tone and a light background

The owner asked for a brighter and a darker mode. This folder adds light and tone controls to the recommended look (`13-hillclimb` variant `tone`), a light background mode, auto switching by `prefers-color-scheme`, and four light animations.

It builds on the committed `tone` variant: SDF scene, upper-left point light, density ramp ` .:-=+*###`. On top of that it takes 13's per-scene render direction (`directed()` in `13-hillclimb/direction.ts`): the cube turned isometric under a point light fitted to three face tones, with edge cells where two faces meet, the heart face-on at 1.0x under a close light, the word front-on at 1.5x under a frontal directional light. The Bun renders, the WebGL page and the clips all read it from there.

```sh
bun lab/19-tone/render.ts torus --exposure 0.5 --key 1.5 --bg auto   # txt, HTML and SVG into out/
bun lab/19-tone/blind.ts          # blind sets out/blind-dark and out/blind-light, keys in out/key.json
bun lab/19-tone/stills.ts         # the SVG stills in shots/
bun lab/19-tone/build.ts          # writes index.html (the demo)
bun lab/19-tone/serve.ts          # serves lab/ on http://127.0.0.1:4104 (14's serve.ts does too); measure.ts needs it
bun lab/19-tone/measure.ts        # fps in real Chrome through baton, GPU against Bun, writes fps.json
bun lab/19-tone/record.ts         # records the 8 clips and their posters, encodes, checks, writes clips.json; starts its own server on a free port
bun lab/19-tone/record.ts --check-only   # recheck the committed clips without recording
bun lab/19-tone/jumps.ts cube            # cells changed per frame under orbit and follow, simulated in Bun (64 columns, 30 fps)
bun lab/19-tone/jumps.ts --page cube     # the same for orbit on the live page (120 columns, 60 fps); starts its own server
bun test lab/19-tone
```

## Options

Every option is checked at the CLI boundary (`options.ts`). A bad value exits with code 2, the reason and the usage text. `options.test.ts` covers NaN, words, `Infinity`, hex and exponent forms, negatives, zero, out of range, huge numbers, a missing or empty value, a flag given twice, an unknown flag, an unknown or second scene, and fractional columns.

| option | range | default | what it does |
|---|---|---|---|
| `--exposure` | -3 to 3 | 0 | Stops. +1 doubles the light before the tone curve. |
| `--contrast` | 0.25 to 4 | 1 | S-curve around mid grey. |
| `--gamma` | 0.25 to 4 | 1 | Midtones on top of the tuned curve. Above 1 lifts them. |
| `--ambient` | 0 to 1 | 0.06 | Light on every surface, shadows included. |
| `--key` | 0 to 4 | 1 | Strength of the main point light (diffuse, highlight and the torus line). |
| `--bg` | dark, light, auto | dark | `auto` writes both glyph sets into one HTML and one SVG. |
| `--cols` | 16 to 320 | 64 | Whole numbers only. |

The photo scene is drawn in half blocks (next section) and has no lights, so `--ambient` and `--key` do not change it, and the CLI names the ones given (`--key does not change it`). `--exposure`, `--contrast` and `--gamma` move the photo's greys. At default settings the dark output equals 13's mapper cell for cell on the six lit scenes, glyphs and greys (`map.test.ts`), and the photo equals 13's half-block photo mode cell for cell, glyph and both greys (`blocks.test.ts`). The mapper costs 0.07 ms (dark) and 0.08 ms (light) for the torus at 64 columns; the raymarch it reuses from 13 costs 360 ms (median of 30 and 5 runs in Bun, load average about 4).

## Light background

Glyphs are ink on cream (`#f4f1ea`), so the ramp is turned round. A lit face gets sparse glyphs and a shadow gets dense ones. Glyph colour runs from 60% grey (sparse) to 26% (dense). Three changes beyond the inversion made it read:

1. A contour. A covered cell next to the empty field, or only partly covered, never goes below `-` (ink 0.35). Without it a lit face next to the paper faded into it. `map.test.ts` checks every silhouette cell on all seven scenes at exposure +3 and light strength 4, the worst case.
2. A softer curve in the shadows. The dark mode tone curve (gamma 0.8) put every shadow at `#`. Light mode uses gamma 0.5, so shadows step through `=+*#` and the sphere's terminator and the heart's lower lobe show their shape. I picked 0.5 over 0.8 and 0.35 by eye on sphere, heart and cube (`out/gammas.png`).
3. A softer black. The first palette ran to 12% grey, and the shadow half of each object became a heavy block. 26% keeps density as the main signal.

What I saw comparing the two on all seven scenes (`out/blind-*-sheet.png`):

- Torus, sphere, cube, heart, logo: both read. Light mode looks like a pencil drawing: outline, open lit faces, dense shadows. The cube's three faces separate as well as on dark.
- Word: with 13's plain `tone` pose it was worse on light, because the turned sides filled the counters. Front-on at 1.5x, the blind judge read "ascii" on both backgrounds (table below).
- Photo: as ASCII it was poor in both, as found in 05 and 09, and the blind judge missed it on both backgrounds. It is now drawn in half blocks (next section).

The blind sets are for a judge: `out/blind-dark/s1..s7.png` and `out/blind-light/s1..s7.png`, 1140×800 (a 570×400 card at 2x), no labels, each set shuffled with its own seed, keys in `out/key.json`. They are not committed (out/ is ignored); `bun lab/19-tone/blind.ts` remakes them.

## The photo in half blocks

13's recommended look draws the photo in half blocks (`photoMode` in `13-hillclimb/method.ts`), and its blind judge named it. 19 now does the same in Bun on both backgrounds (`blocks.ts`). Each cell is two halves, top and bottom; a half is a grey or empty, as the type `Half = number | null` says. A half is inked when more than 30% of it is inside the cut-out, with the 01 tone curve, the same rule as 05's `halfBlockArt`.

- Dark: the greys of 13 (28% to 92%) on the gallery field. Cell for cell the same as 13's output (`blocks.test.ts`).
- Light: the photo's own greys, 12% to 88%, on the cream field. Not inverted: the white face patch stays light and the dark feathers stay dark. The brightest grey stops at 88% so a white patch still shows against the 96% cream. Outside the cut-out stays empty.
- Brightness, contrast and midtones apply to the greys in both modes (`shadeHalf`); at default settings they are the identity.

Painting. A half block needs a background colour per cell, so the photo has its own painters (`paint.ts`). HTML draws `▀` with the top grey as the colour and the bottom grey as the background, or `▄` when only the bottom half is inked. A black bottom half is painted black, not left as the field (a covered half is `0`, an empty one `null`). SVG draws rectangles, one per run of equal grey along each half row. Abutting rectangles left hairline seams in Chrome, with and without `crispEdges`, so each one reaches 0.2 units (of a 6.02 by 10 unit cell) under its right and lower neighbour, which are drawn after it. `--bg auto` writes one picture with both palettes switched by `prefers-color-scheme`, since the blocks are the same in both modes: the photo's auto HTML is 18 KB and its auto SVG 46 KB (47,458 bytes) at 64 columns. Checked in headless Chrome with `--blink-settings=preferredColorScheme=0` and `1`, the HTML and the SVG (as an `<img>`) both switch (`out/photo-auto-0.png`, `-1.png`, `out/photo-svg-0.png`, `-1.png`).

The page has no photo scene, so this is Bun only. The stills add `shots/photo-dark.svg` and `shots/photo-light.svg`.

## Auto by prefers-color-scheme

`--bg auto` writes one HTML file and one SVG file with both glyph sets. A media query shows one and hides the other, and swaps the field colour. With no preference, browsers report light. Checked in headless Chrome with `--blink-settings=preferredColorScheme=0` and `1`: the HTML (in an iframe) and the SVG (as an `<img>`) both switch (`out/svgcheck.png`). The torus SVG is 39 KB with both sets against 21 KB dark only.

## The demo page and the animations

`index.html` (80 KB, no libraries) runs the same picture in WebGL2. It copies the 14 renderer's field pass, adds ambient, light strength and a spotlight cone, and replaces the shape matcher with this folder's tone and ink mapping.

The page draws 13's direction from the same data as Bun. `build.ts` turns `directed()` for each scene into a light rig (`rig.ts`: the stage turns as a 3×3 matrix, zoom, light position or direction, falloff, diffuse, specular, rim, ambient occlusion, crease) and embeds it as JSON. The page checks it at load and sets it as uniforms, so no number is typed twice. `rig.ts` throws at build time if 13 starts to use a light feature the shader lacks (wrap, fill light, soft shadows, another camera). The field pass writes each sample's normal to a second render target. The cell pass averages them and, where a fully covered cell's mean normal is shorter than the crease threshold, scales its tone as Bun's `cellsOf` does. The cell averages sit in a half-float texture, so the light mode shadow curve has no 8-bit banding. Both glyph sets are drawn every frame while the background changes, so a switch crossfades over 0.32 s.

Controls: light animation, five sliders (light strength 0 to 3, ambient 0 to 1, brightness -3 to 3 EV, contrast 0.25 to 2, midtones 0.25 to 4), background (auto, dark, light), scene. Ambient and midtones use the CLI's ranges. Light strength and contrast stop below the CLI's maximum of 4, where the picture is already white. Values sit in fixed-width monospace outputs. Every control has a visible focus state and works by keyboard. Double-click resets a slider (the hint hides on touch screens). URL parameters (`scene`, `anim`, `bg`, `cols`, `dpr`, `motion=reduce`) are checked and a bad one shows a plain message.

Every animation starts from the scene's own light, the one Bun draws. A directional light is stored as a point on its direction at the tuned light's distance (5.79), so the animations move both kinds the same way and the shader takes only the direction.

| animation | loop | what moves | reduced-motion still |
|---|---|---|---|
| Orbit | 8 s | the light circles the vertical axis at its own height, passing behind the object | the scene's light |
| Breathe | 6 s | light strength between 0.15 and 1 | the peak, which is the scene's light |
| Spotlight | 8 s | a narrow spot wakes at the centre, goes to the upper left, sweeps down to the right, comes home, opens to full light, holds, closes and goes out | the held full light |
| Follow | none | the light follows the pointer, or a finger dragged on the picture; it returns to the scene's light when the pointer leaves | the scene's light; the pointer still moves it, without easing |

All five sliders change the picture while it plays. The page follows `prefers-color-scheme` and `prefers-reduced-motion` while open. One trap I hit: a `MediaQueryList` kept from page load stopped getting `change` events under Chrome's emulation, while a fresh `matchMedia` got them, so the page reads a fresh one each time. Each still is the scene's light, not a mid-loop frame. Screenshots 1.5 s apart were byte-identical for all four. `anims.test.ts` checks, for every scene's light, that every loop closes, that no step at 240 Hz is large, and that every still is that light at full strength. `rig.test.ts` checks that each rig survives the page's JSON and matches `directed()` for its scene.

Layout: canvas left, controls in a 288 px column, stacked below 860 px. With five sliders, at 375 px wide (and at 393 px, baton's `iphone-15`) nothing scrolls sideways, and Baton's `metrics()` gave `cls: 0` after 3 s of playing. In the gallery's wide card (1153×809 iframe at a 1440 px window) the page fits with no inner scroll.

## Measured

Real Google Chrome window driven by `baton` (not headless), viewport 1280×860 at device pixel ratio 2, canvas 1836×1298, grid 120×68, each animation on its clip's scene. ANGLE Metal on an Apple M4. Each run is 4 s of `requestAnimationFrame` (about 240 frames), then 60 forced frames. Load average (1, 5, 15 min) 4.26, 6.92, 7.31 before and 4.39, 6.48, 7.12 after. Numbers in `fps.json`, measured again after the cube's point light (`c4`).

| animation | scene | background | rAF median ms | p95 | fps | forced ms median (min to max) |
|---|---|---|---:|---:|---:|---:|
| orbit | torus | dark | 16.7 | 17.7 | 60 | 4.8 (2.6 to 8.9) |
| orbit | torus | light | 16.7 | 17.6 | 60 | 5.0 (2.7 to 8.7) |
| breathe | heart | dark | 16.7 | 17.6 | 60 | 4.5 (2.5 to 8.2) |
| breathe | heart | light | 16.7 | 17.7 | 60 | 5.1 (2.7 to 8.8) |
| spotlight | logo | dark | 16.7 | 17.6 | 60 | 4.5 (2.3 to 9.7) |
| spotlight | logo | light | 16.7 | 17.6 | 60 | 4.1 (2.1 to 7.6) |
| follow | cube | dark | 16.7 | 17.6 | 60 | 4.1 (2.5 to 9.9) |
| follow | cube | light | 16.7 | 17.6 | 60 | 7.8 (3.4 to 11.2) |

The display refreshes at 60 Hz, so rAF sits at 16.7 ms and the screen is the limit. The forced column draws a frame and reads one pixel back, which waits for the GPU. It is an upper bound on GPU time, stall included. The first measurement (load average near 6 to 10) had medians of 5.5 to 8.5 ms and one 36.3 ms frame; this run on a quieter machine has 4.1 to 7.8 ms and no frame over 11.2 ms. The cube's point light did not raise the follow medians.

Same picture as Bun. At 64 columns with each scene's light at rest (Follow, no pointer), the GPU cells against `render.ts`:

| scene | dark: same glyph | light: same glyph | within one ramp step |
|---|---:|---:|---:|
| torus | 99.9% | 99.7% | 99.9 to 100% |
| sphere | 99.8% | 99.8% | 100% |
| cube | 99.9% | 100.0% | 100% |
| heart | 99.9% | 100.0% | 100% |
| logo | 97.6% | 98.0% | 99.8 to 100% |
| word | 93.8% | 97.6% | 100% |

Every inked cell is inked on both sides, on all six scenes in both modes (cube 782, heart 750, word 664 cells). Almost every miss is one ramp step: 99.8% or more of the cells are within one step in every case. The word scene is lowest because the 1.5x zoom magnifies the 8-bit distance field that 14 also stores for the two flat scenes (inferred). I ruled out the 8-bit lighting buffer: storing the field in half floats moved word dark from 93.8% to 94.0%, so the page keeps the 8-bit buffer.

## Clips

Recorded from the real page in a real Chrome window: the page draws frame i at t = i/60, posts the canvas PNG to `serve.ts`, and FFmpeg encodes H.264 (crf 23, tune animation, one keyframe). The follow clips move the light with real `pointermove` events along a figure-eight. 918×648, 60 fps. Each clip has a poster, the frame at its reduced-motion still (orbit and follow 0 s, breathe 3 s, spotlight 6.2 s, so the spotlight card opens lit), quantised to a 256-colour PNG by FFmpeg. Gallery cards use the poster with `preload="auto"`. Under reduced motion a card pauses on that still. Total with posters 4.58 MB (MB = 2^20 bytes, KB = 2^10); load average 6.48 before and 9.31 after the last recording, which made all eight again after the cube's point light.

| clip | scene | length | clip | poster |
|---|---|---:|---:|---:|
| `clips/orbit-dark.mp4` | torus | 8 s | 0.60 MB | 106 KB |
| `clips/orbit-light.mp4` | torus | 8 s | 0.58 MB | 80 KB |
| `clips/breathe-dark.mp4` | heart | 6 s | 0.34 MB | 72 KB |
| `clips/breathe-light.mp4` | heart | 6 s | 0.38 MB | 57 KB |
| `clips/spot-dark.mp4` | logo | 8 s | 0.35 MB | 64 KB |
| `clips/spot-light.mp4` | logo | 8 s | 0.30 MB | 32 KB |
| `clips/follow-dark.mp4` | cube | 8 s | 0.84 MB | 101 KB |
| `clips/follow-light.mp4` | cube | 8 s | 0.63 MB | 63 KB |

The recording is deterministic: in the last run the orbit, breathe and spotlight clips came out byte for byte the same as the run before, and only the two follow clips changed, with the cube's light.

How I checked for jank (`clips.json`):

1. In the page, each frame's cells are read back and compared with the last. The seam from the last frame to the first changes about as many cells as a normal step (orbit dark 188 against 210, breathe dark 3 against 7).
2. On the encoded clips, played twice, FFmpeg `tblend` plus `signalstats` flags any frame more than 2.5 times both neighbours and 3 times the median. VP9 (first try, the 15 settings) made a spike every 8 frames that the raw frames did not have, so I moved to H.264. There are no flagged frames in orbit and breathe. The spotlight flags the first cells lighting up and the last going out (0.2 to 0.6).
3. Follow flags no frame on dark and 2 on light (0.57 and 0.54 mean luma, against 13 and 18 flagged frames under the old directional light; next section).
4. One codec artifact remains. The loop seam is a fresh keyframe after the predicted frames, so it differs from the last frame by 0.6 to 2.0 in mean luma (0 for the spotlight, which starts and ends dark), against content steps under 0.11 at the median. I tried crf 20, no mb-tree, `ipratio=1` and VP9 constant quantizer on the first recording. All left a seam step of 0.5 or more. It is a faint one-frame shimmer once a loop. The live page has no seam.
5. 15's checker reads `YAVG=` with `[\d.]+`, so a value printed as `9.41e-05` counts as 9.41. That flagged false pops here until I widened the pattern. 15's numbers may carry the same error.
6. Contact sheets at 2 frames per second (`out/*-sheet.png`), and every poster, looked at by eye.

## The cube under a moving light

Under 13's first cube light (`c1` to `c3`: directional, no specular) each face had one brightness everywhere, so when Orbit or Follow moved the light a whole face crossed a ramp step in one frame. 13's `c4` replaces it with a point light on the same direction, 6.9 units out, with falloff 6 and a weak broad specular, fitted to hold the three face tones near the old ones (top 0.96 to 0.90, left 0.49 to 0.52, right 0.20 to 0.22, mean lum of one-face cells at 64 columns) while each face carries a gradient. The page takes it through `directed()` and `rig.ts`, which already carried point lights, falloff and specular, so no shader change was needed. `rig.test.ts` checks the cube's light keeps its finite position.

Cells changed in one frame, before (the committed page and clips with `c3`) and after (`c4`):

| clip or run | background | max cells | median | flagged frames |
|---|---|---:|---:|---:|
| `follow-dark` clip, cube | dark | 1,345 → 1,019 | 221 → 236 | 13 → 0 |
| `follow-light` clip, cube | light | 1,327 → 712 | 91 → 144 | 18 → 2 |
| orbit on the cube, live page | dark | 977 → 700 | 93 → 221 | 3 → 0 |
| orbit on the cube, live page | light | 984 → 722 | 41 → 109 | 5 → 2 |
| `orbit-dark` clip, torus | dark | 402 → 402 | 210 → 210 | 0 → 0 |
| `orbit-light` clip, torus | light | 430 → 430 | 118 → 118 | 0 → 0 |

How measured. Clip rows: `record.ts` (`clips.json`), 120 columns at 60 fps; "max cells" and "median" are the page's own cell read-back, "flagged frames" is the FFmpeg check above on the encoded clip. The orbit clips are on the torus, which `c4` does not touch, so they are the same bytes. The orbit-on-cube rows: `bun lab/19-tone/jumps.ts --page cube` (the same read-back for every frame of the 8 s orbit at 120 columns and 60 fps, flagged when a frame is over 2.5 times both neighbours and 3 times the median), run against the committed page for "before" and the rebuilt page for "after"; load average 5.5 (1 min) when the "after" run ended. The Bun simulation (`bun lab/19-tone/jumps.ts cube`, 64 columns, 30 fps) agrees: flagged frames went from 8, 12, 2 and 9 (orbit dark, orbit light, follow dark, follow light) to 0, 2, 0 and 0.

Why the median went up while the maximum came down: a moving light now changes a band of cells every frame instead of holding a face still and then flipping all of it. The largest remaining steps are continuous, not isolated. In Follow they come where the figure-eight crosses the middle of the picture: the pointer light sits 3.5 units in front of the cube, so there a small pointer move swings the light's direction fast (my reading of the frame series; the cells change over several frames in a row, not in one). In Orbit they come as the light passes in front of the cube between the left and right faces. The two remaining flagged frames on light are 0.57 and 0.54 in mean luma, under half of the old ones' 1.2 maximum. A face the light grazes (the right face at rest) still has a narrow gradient, so it changes in two or three steps rather than one. Contact sheets: `out/follow-dark-sheet.png`, `out/follow-light-sheet.png`.

At rest the page and Bun still agree on the cube: 99.9% of cells the same glyph on dark and 100.0% on light, all 782 inked cells on both (`measure.ts`, table above).

## Blind test, dark against light

A fresh model saw each blind set (`out/blind-dark`, `out/blind-light`, card size, no labels, shuffled) and named what it saw.

| run | dark | light |
|---|---|---|
| first, plain `tone` settings | 6 of 7 (photo missed) | 4 of 7 (cube, word, photo missed) |
| with 13's per-scene direction (`directed()`: isometric cube with edge cells, front-on word, close light on the heart) | 6 of 7 (photo missed) | 6 of 7 (photo missed) |
| with 13's `c4` cube light, the heart at 1.0x and the photo in half blocks | 6 of 7 (cube read as "a shield or a spinning top", guessing; the photo as "an animal-like head, maybe a bird", guessing) | 7 of 7 (the cube as "a rounded block seen from a corner", guessing; the photo as "maybe a bird with a beak", guessing) |

In that second run, with the direction, light mode read as well as dark: the cube was named "corner-on, light top face, darker side faces" and the word is read as "ascii". 19 takes only 13's render-side direction (pose, light, edge cells); its own ramp and tone curve stay the same for every scene, and dark output still equals 13's mapper cell for cell under the same direction (`map.test.ts`). The ASCII photo is missed on both backgrounds; 13 draws the photo in half blocks, and 19 now does too (above).

Sets for the latest run: `out/blind-dark/s1..s7.png` (seed 19) and `out/blind-light/s1..s7.png` (seed 2026), keys in `out/key.json`.

Why the dark cube missed, and what changed. A paired blind test put the cube before `c4` (flat faces) next to the cube after it (gradient faces), unlabelled: both were named a cube, and the judge said the flat one reads more clearly because the gradient makes the faces look curved, "more like a rounded gem or shield". So `c4` is now marked for motion only (`only: "motion"` in 13's `direction.ts`): the live page, the clips and `jumps.ts` keep the gradient, which stops whole-face flips while the light moves, and every still (Bun render, HTML, SVG, blind sets, 13's recommended row) keeps the flat faces.

| run with flat-face stills, heart at 1.0x, photo in half blocks | dark | light |
|---|---|---|
| final | 6 of 7: cube "seen from a corner" (probably); photo "maybe an elephant head" (guessing), missed | 7 of 7: cube "corner-on, right face split by a vertical edge" (probably); photo "maybe a bird's head with a big curved beak" (guessing) |

The photo is the same half-block picture cell for cell in both 19 dark and 13's recommended row, where another judge named it "a parrot's head". It sits at the edge of what 64 columns can carry, so one judge names it and the next does not.

With the photo scene changed to the generated pear (no third-party pictures in the repo), fresh judges gave: dark, pear "with a stem" (sure), cube read first as "a shield shape … could be a rounded cube seen corner-on" (guessing), the other five named; light, 7 of 7 with the pear (sure) and the cube "corner-on" (probably). So the pear reads on both backgrounds, and the flat-faced dark cube still sits on the line between cube and shield for some judges.

## Good and bad

Good at: one switch from the dark gallery look to a printed look without losing the silhouette. The controls are five numbers with ranges a model can pass. Light animations cost nothing extra on the GPU. `auto` exports are one file that follows the reader's system.

Bad at: photos as glyphs. The photo only reads in half blocks, which are not ASCII and need a background colour per cell. The light mode needs the contour rule, so it is not a pure inversion, and its shadows use a different curve from the dark mode. A face the light grazes, such as the cube's right face at rest, still has a narrow gradient and changes in a few steps while the light moves. H.264 leaves a faint step at the loop seam.

Runs on Windows: yes for `render.ts`, `blind.ts`, `stills.ts`, `build.ts`, `serve.ts`, `jumps.ts` without `--page`, and the tests: Bun, `node:path`, the browser from `lab/core/platform.ts`. The page runs in Chrome or Edge (WebGL2 on ANGLE over Direct3D 11, and `EXT_color_buffer_float`, with an 8-bit fallback). Not tested there. `measure.ts`, `record.ts` and `jumps.ts --page` need the `baton` CLI. `record.ts` needs FFmpeg and prints a skip message without it.

13 framed the heart at 1.0x instead of 1.1x (`h2` in `lab/13-hillclimb/direction.ts`) so its tip no longer touches the last row; the page, stills, blind sets and clips above all use it.

## Verdict

It goes far enough to ship as a skill option: `--exposure`, `--contrast`, `--gamma`, `--ambient`, `--key` and `--bg dark|light|auto` change only the mapper and the light, keep the dark default identical to 13, and with 13's per-scene direction the light mode reads on six of seven scenes in the blind test, as dark does. The live page draws the same direction and holds 60 fps at 120×68 on both backgrounds with all four light animations.

It gets stuck on what a light field cannot show. A lit face is paper, so the shape lives in the contour and the shadows. Type needs a front-on pose and a large size to survive that. Photos do not survive it as glyphs, so the photo is drawn in half blocks in its own greys on both backgrounds. The light mode stays a second look for 3D objects, not a replacement for dark.
