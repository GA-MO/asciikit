# 16 How far the picture goes

The lab so far draws one object on an empty field. This folder asks how much more a picture can hold before it stops reading: several objects on a floor with cast shadows, a composed still life, 3D letters and a fictional logo, and three materials (matte, glossy, glass). Then it climbs two ladders until the picture breaks: 1, 3, 6, 12, 24 and 48 objects, and 3, 6, 12, 24 and 48 letters across the frame, each at 64 and 120 columns. Every picture goes through the recommended mapper (`02-shape` hybrid: ramp inside, shape-matched silhouette), in grey on #1c1c1c.

```sh
bun lab/16-complex/run.ts all both          # every scene at 64 and 120 columns, writes out/ (html, png, txt, records)
bun lab/16-complex/run.ts ladder 64         # one group (show | ladder | text) or one id (still-life, ladder-12, text-24, ...)
bun lab/16-complex/run.ts all both 3        # the same, plus 3 timed renders each, writes timings.json
```

The gallery picks up `exhibit.ts` by itself. It reads the records in `out/records/` and renders any that are missing or older than the source (the file name carries a hash of every file the picture depends on).

## What the renderer adds (`world.ts`)

- A world is a list of things, each with a signed distance function, a bounding sphere, a material and an albedo, plus an optional floor, a camera (eye, target, zoom) and a point light (`World` in `world.ts`).
- Several objects. The scene distance is the minimum over things. A thing whose bounding sphere is farther than the current best is skipped, and a far thing answers with its bounding-sphere distance instead of its exact SDF.
- Floor and cast shadows. The floor is a plane lit by the same point light, faded out by a pool radius so it does not run to the horizon. Its brightness is capped near 0.1, so it maps to `.` only, and a cell in shadow is left empty. Objects start at 0.15 ambient, so their dark side is `:` or brighter and never merges with the floor.
- Matte is ambient plus diffuse with soft shadow and ambient occlusion. Glossy adds a sharp specular and a mirror term (Schlick fresnel) that reflects the scene and a soft overhead light band. Glass reflects with fresnel and refracts through the object: the ray enters, marches inside the thing's own SDF to the far side, leaves with a second refraction and keeps tracing the scene, dimmed by path length. Glass casts a lighter shadow.
- Letters and the logo are drawn as SVG (text in a heavy sans-serif; the logo is a cut square with a dot and the made-up wordmark "halden"), rasterised in Chrome, turned into a 2D distance field and extruded with a bevel, as `06-sdf` does. The extrusion is fitted to the drawing's ink box, and outside the raster it returns a distance that cannot overshoot.

## How readability is measured (`measure.ts`)

Each cell of the field belongs to the thing that covers most of its sub-samples. It is a silhouette cell by the hybrid mapper's own rule (coverage under 90%, a change of thing, or a depth jump over 0.35).

- Objects. Per object: cells it owns, interior (non-silhouette) cells, and the number of distinct ramp characters in its interior. An object reads when it owns at least 30 cells, has at least 12 interior cells and shows at least 4 tones. A rung breaks when fewer than half its objects read. The thresholds were set by looking at the stills: at 64 columns, the 12-object rung shows a sphere, a cylinder and a cone you can name, and the 24-object rung shows lit fragments you cannot.
- Type. Cap height in rows, stroke width in cells (median horizontal run on front faces) and an OCR check: the screenshot goes through macOS Vision text recognition twice, sharp and blurred by 0.6 of a cell ("squint"), and the better match to the true text scores 0 to 1 (edit distance). A rung breaks below 0.5. Off macOS the OCR is skipped and a rung breaks when the stroke is under 1 cell.

## Results

<!-- results -->
Object ladder. Medians over the objects of each rung. It stops reading at 24 objects at 64 columns and does not stop within the ladder at 120 columns.

| rung | cols | cells per object | interior cells | tones | objects that read | silhouette share |
|---|---:|---:|---:|---:|---:|---:|
| 1 object | 64 | 273 | 216 | 8 | 1/1 | 21% |
| 1 object | 120 | 934 | 824 | 8 | 1/1 | 12% |
| 3 objects | 64 | 79 | 49 | 7 | 3/3 | 38% |
| 3 objects | 120 | 260 | 209 | 8 | 3/3 | 21% |
| 6 objects | 64 | 57 | 35 | 7 | 5/6 | 37% |
| 6 objects | 120 | 188.5 | 150.5 | 7.5 | 6/6 | 20% |
| 12 objects | 64 | 38.5 | 22 | 5 | 7/12 | 42% |
| 12 objects | 120 | 132 | 101 | 7 | 12/12 | 25% |
| 24 objects | 64 | 14 | 5 | 3 | 3/24 | 57% |
| 24 objects | 120 | 47.5 | 27 | 6 | 19/24 | 35% |
| 48 objects | 64 | 10 | 3 | 2.5 | 0/48 | 66% |
| 48 objects | 120 | 35.5 | 19.5 | 6 | 31/48 | 42% |

Type ladder. One line of extruded capitals across the frame. It stops reading at 24 characters at 64 columns and stops reading at 48 characters at 120 columns.

| letters across | cols | cap height (rows) | cols per letter | stroke (cells) | OCR score | OCR read (squint) |
|---|---:|---:|---:|---:|---:|---|
| 3 characters | 64 | 17.4 | 18.4 | 4.38 | 1.00 | "ARC" |
| 3 characters | 120 | 32.9 | 34.8 | 8.00 | 1.00 | "ARC" |
| 6 characters | 64 | 9.0 | 9.3 | 2.00 | 1.00 | "SHADOW" |
| 6 characters | 120 | 17.0 | 17.5 | 3.63 | 1.00 | "SHADOW" |
| 12 characters | 64 | 6.4 | 4.9 | 1.25 | 1.00 | "STILL STONES" |
| 12 characters | 120 | 12.0 | 9.4 | 2.38 | 1.00 | "STILL STONES" |
| 24 characters | 64 | 4.0 | 2.7 | 0.63 | 0.00 | "" |
| 24 characters | 120 | 7.5 | 5.1 | 1.13 | 0.65 | "UGHT -MLS ON THE TAMI E" |
| 48 characters | 64 | 2.7 | 1.4 | 0.25 | 0.00 | "" |
| 48 characters | 120 | 5.2 | 2.6 | 0.50 | 0.00 | "" |
<!-- /results -->

## Good and bad

Good at: a small composed scene. Three spheres in three materials read as matte, glossy (dark with a hard `@` highlight) and glass at both widths. Cast shadows show as empty holes in the dotted floor. The logo mark (cut square and dot) reads at 64 columns. Type reads while the letter stroke is at least about 1.1 cells: 12 letters across at 64 columns (stroke 1.25 cells) and 24 at 120 columns (1.13 cells) still pass the OCR check.

Bad at: crowds and fine type. Readability is set by size per object, not by the count: below about 30 cells (6 by 5) an object is a lit fragment, and more of its cells are silhouette than shading. Glass has no tone of its own on a dark field, so it reads only as a rim, a highlight and a dim ghost of the floor seen through it. At 120 columns the floor shows through the glass sphere upside down as a band of `-`, but the bar behind it shows only above the sphere, not through it. Glossy flat faces mirror the dark field and go dark, so a glossy logo was dull and the shipped logo is matte. The floor costs the frame its empty field: it reads as a carpet of dots, and the lowercase wordmark "halden" is hard to read at 64 columns because its strokes are under 2 cells. Rendering gets slow: the still life takes seconds at 120 columns (table below).

## Timings

<!-- timings -->
| scene | cols | render median (ms) | render range (ms) | mapper median (ms) |
|---|---:|---:|---:|---:|
| still-life | 64 | 5408 | 4231 to 5523 | 9.6 |
| still-life | 120 | 11767 | 11376 to 16716 | 15.4 |
| materials | 64 | 1558 | 1471 to 1759 | 8.1 |
| materials | 120 | 6324 | 5150 to 8735 | 15.6 |
| logo | 64 | 488 | 478 to 536 | 2.3 |
| logo | 120 | 1678 | 1660 to 2055 | 7.2 |
| letters | 64 | 983 | 754 to 1449 | 6.1 |
| letters | 120 | 3109 | 3103 to 3156 | 16.7 |
| ladder-1 | 64 | 675 | 669 to 695 | 7.8 |
| ladder-1 | 120 | 2654 | 2543 to 2692 | 28.6 |
| ladder-3 | 64 | 758 | 721 to 865 | 5.7 |
| ladder-3 | 120 | 1755 | 1651 to 1836 | 12.8 |
| ladder-6 | 64 | 2070 | 1282 to 2434 | 7 |
| ladder-6 | 120 | 7144 | 6568 to 7873 | 29.9 |
| ladder-12 | 64 | 2590 | 2363 to 2848 | 6.2 |
| ladder-12 | 120 | 6439 | 4928 to 7708 | 12.2 |
| ladder-24 | 64 | 4651 | 4641 to 6667 | 7.7 |
| ladder-24 | 120 | 15598 | 14906 to 21870 | 20.1 |
| ladder-48 | 64 | 4694 | 4594 to 5704 | 3.6 |
| ladder-48 | 120 | 24235 | 19398 to 26498 | 15.8 |
| text-3 | 64 | 361 | 330 to 362 | 2.8 |
| text-3 | 120 | 1308 | 1214 to 1497 | 9.7 |
| text-6 | 64 | 284 | 267 to 349 | 2 |
| text-6 | 120 | 1019 | 922 to 1270 | 6.1 |
| text-12 | 64 | 243 | 237 to 262 | 1.5 |
| text-12 | 120 | 1117 | 1091 to 1151 | 5.6 |
| text-24 | 64 | 194 | 187 to 236 | 1 |
| text-24 | 120 | 723 | 678 to 974 | 2.9 |
| text-48 | 64 | 171 | 170 to 171 | 0.7 |
| text-48 | 120 | 670 | 597 to 863 | 2 |

Median of 3 renders after one render that wrote the record, timed with `performance.now()` around the raymarch (render) and around the hybrid mapper (map), in one Bun process (`bun lab/16-complex/run.ts all both 3`, numbers in `timings.json`). The scene setup (Chrome raster of the type, distance field, glyph table) is cached before timing. Apple M4 (darwin arm64), Bun 1.4.4. Load average (1, 5, 15 min) was 14.42, 10.35, 7.43 before and 9.94, 10.91, 9.41 after: other lab runs shared the machine, so these are slower than a quiet machine would give.
<!-- /timings -->

## Runs on Windows

Yes for every picture. The renderer is plain TypeScript, rasters and screenshots use Chrome, Edge or Chromium through `lab/core/platform.ts`, and paths are built with `node:path`. The OCR check uses macOS Vision (`ocr.swift`, compiled with `swiftc` only when `process.platform` is darwin), so on Windows and Linux it is skipped and the type ladder falls back to the stroke rule. The break points then come from stroke width alone.

## Verdict

It goes further than one object, but not by much at 64 columns. A floor with cast shadows, a composed still life of five to seven things, three materials and extruded type all render and read, as long as each thing gets about 30 cells (6 columns by 5 rows) and each letter a stroke of at least one cell. At 64 columns that caps a picture at about 12 objects or 12 letters across. At 120 columns 48 objects still pass the measure (31 of 48), but the stills show a crowd with back rows hidden, and type stops between 24 and 48 letters.

It gets stuck in three places. Size per object: past about 30 cells the shape-matched silhouette is all that is left, and a crowd turns into lit fragments. Glass: on a dark field it has no tone of its own and reads as a ghost. The floor: it trades the empty field the reference look depends on for a carpet of dots, so a floor is worth it only for a small, composed scene. For the skill: keep scenes to one hero object or a still life of a few, keep type to 12 letters across at 64 columns, and use 120 columns only when the picture is shown large.
