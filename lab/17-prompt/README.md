# 17 Prompt to scene

Can a model that has never seen this repo turn a prompt into a picture someone recognises? This folder gives it a small TypeScript API for building SDF scenes and one document, `API.md`. The model writes a scene file. The renderer frames, lights and draws it with the recommended pipeline (SDF raymarch, then the hybrid mapper from `lab/02-shape`).

The blind test: a fresh model gets only `API.md` and six Thai prompts (an animal, an everyday object, a building, a logo, a person, an abstract scene). It writes one file per prompt into `scenes/`. A judge names each picture without the prompt. The count of pictures recognised without fixes is the result. The judge's answers go in `results.json` as `{ "<file name>": { "recognised": true, "guess": "a cat" } }` and show under each card in the gallery.

## Commands

```sh
bun lab/17-prompt/render.ts lab/17-prompt/scenes/example.ts      # prints the art, writes out/example.txt and .html
bun lab/17-prompt/render.ts lab/17-prompt/scenes/example.ts 120  # any width from 8 to 400 columns
bun lab/17-prompt/time.ts [scene-file] [cols]                    # timing: 2 warm-ups, 7 runs, load average
bun test lab/17-prompt                                           # input checks, render behaviour, API.md examples
```

## The API

A scene file exports `prompt: string` and `scene: { parts: Shape[], light? }`.

- Solids, centred on the origin: `sphere`, `ellipsoid`, `box` (with rounded edges), `cylinder`, `cone` (with a top radius for a cut cone), `capsule` (between two points, tapered with a second radius), `torus`, `wedge` (triangular prism), `pyramid`, `text3d`.
- Combining: `union`, `smoothUnion(..., radius)`, `subtract(base, ...cutters)`, `intersect`.
- Methods on every shape: `.at(x, y, z)`, `.rotate(x, y, z)` in degrees, `.scale(f)`, `.mirrorX()`, `.tone(0..1)`.
- Light: `"upper-left"` (the default), `"upper-right"`, `"top"`, `"front"`.
- No camera. The renderer frames whatever is built.

Choices that keep the writer's mistakes cheap:

- Coordinates are right-handed with z toward the viewer, as in most 3D tools. The renderer flips z internally.
- Automatic framing. The renderer samples the scene's distance field on a 41 by 41 by 41 grid inside its bounding box, takes the box of the solid points and scales it to fill 88% of the frame under the real perspective. So units do not matter: `sphere(0.01)` and `sphere(500)` draw the same picture (a test checks it).
- Every part draws an outline where it meets another part, because each solid gets its own part id and the hybrid mapper puts shape-matched glyphs on id changes. `smoothUnion` shares one id, so blended forms have no seam.
- `.tone()` sets the surface brightness, so eyes, windows and hair can be dark. It is the only way to show detail inside a silhouette apart from geometry.
- `.mirrorX()` keeps the shape and adds its mirror image, so a writer builds one ear, leg or wing.
- `text3d` sets the text in a heavy sans-serif font in Chrome, turns it into a 2D distance field and extrudes it with a bevel (the same path as the word scene in `lab/06-sdf`). It takes at most 12 characters from A-Z, a-z, 0-9, space and `. , ! ? & ' - + : # @ / ( )`. Thai is refused, because which Thai font the browser falls back to differs between Windows, macOS and Linux.
- Every number is checked where it enters: sizes from 0.001 to 1000, positions and angles from -1000 to 1000, tone from 0 to 1. A bad value stops with the function, the argument and the value, for example `capsule: from[1] must be a number from -1000 to 1000, got NaN`. A scene cut down to nothing says `scene is empty`.

The renderer in `draw.ts` is the raymarch and shading of `lab/06-sdf/sdf.ts`, copied so the light can move. It adds a ray and bounding-box test to skip empty pixels, and box culling in `union` so far parts cost one box distance. The pyramid distance from the usual formula overestimates below the base (1.41 where the true distance is 1), so the base is clamped to its exact distance.

## Rules in API.md, measured

The rules in `API.md` come from renders at 64 columns, not from taste:

- A rod draws as a solid one-character line when its radius is at least 1/30 of the subject's height; at 1/60 and 1/120 it fades to faint backticks (`bun lab/17-prompt/render.ts lab/17-prompt/checks/thin.ts`).
- A ball needs a radius of about 1/15 of the subject's height to show as a dot. In `checks/thin.ts` balls of radius 0.05 and 0.1 next to a 3-unit subject draw as one or two faint cells; 0.2 draws as a dot. The eyes of `checks/four-legs.ts` (radius 1/30 of its height) do not show.
- Text on a bright backing of the same depth turns to noise. Letters only 2 to 3 cells wide make almost every cell an edge cell, so the mapper picks shape glyphs instead of tone. In `checks/text-on-bright-board.ts` the letter faces are brighter than the board in the field (median brightness 0.58 against 0.21, read from the field per part id), yet the art reads as noise. The sign in `API.md` (dark board, letters raised and facing the camera) reads as OPEN.
- A part under an overhang sits in the overhang's soft shadow: the mushroom stem under its cap drew as `.` until the stem was made longer.
- A thin subject leaned across the frame (a rocket) lost its lower side to shadow when leaned away from the light. That is why the second example is a pair of cherries, not a rocket.

## Timings

The worked example (`scenes/example.ts`, 7 solids) at 64 columns, measured with `bun lab/17-prompt/time.ts`: `performance.now()` around `drawScene`, 2 warm-ups, then 7 runs with `Bun.gc(true)` before each. Apple M4, Bun 1.4.4.

| run | load average (1 min) before | best | median | slowest |
|---|---:|---:|---:|---:|
| first | 10.29 | 588 ms | 794 ms | 994 ms |
| second | 9.77 | 962 ms | 1350 ms | 1942 ms |

The raymarch is 96% of that time (565 ms of the best 588 ms). Framing and compiling take 18 to 34 ms, the mapper 3 to 10 ms. The machine was busy: other agents kept the load average near 10 on a 10-core CPU, and the two runs differ by 1.6 times. Read the numbers as an upper bound. The SDF method's own sphere is 100 ms on a quiet machine (`lab/06-sdf/README.md`).

Other scenes, same tool and load: the sign with text 736 ms best, `checks/four-legs.ts` (12 parts) 1.6 s in one render. The first text render in a fresh checkout adds about 2.5 s for Chrome to set the letters (2504 ms measured once); the raster is cached in `lab/core/out/raster` after that.

## Runs on Windows

Runs on Windows: yes, not yet tried on a Windows machine. The code is plain TypeScript on Bun with `node:path`, no shell commands, and `bun test lab/portability.test.ts` passes. Chrome, Edge or Chromium is needed once for the glyph table and for each new `text3d` string, found through `browserPath()` in `lab/core/platform.ts`. The text font asks for Helvetica Neue, Helvetica, then Arial, so Windows should draw Arial in its heaviest weight. Letter shapes will differ a little from the Mac's; not checked.

## Verdict

Blind test. A fresh model saw only `API.md` and wrote six scenes from Thai prompts, one attempt each (`scenes/`). All six rendered on the first run with no error fixes. A second fresh model saw only the six pictures (no prompts) and named what it saw. Results are in `results.json`:

| prompt | what the judge saw | recognised |
|---|---|---|
| แมวนั่งหันข้าง หางม้วนรอบตัว (cat) | an animal sitting upright, cat-like (probably) | yes |
| แก้วกาแฟมีหูจับ วางบนจานรอง (cup) | a teacup on a saucer (sure) | yes |
| บ้านหลังเล็ก หลังคาจั่ว (house) | a dome on a boxy striped base (guessing) | no |
| โลโก้ตัวอักษร K ล้อมด้วยวงแหวน (logo) | a ring with a K-like mark inside (probably) | yes |
| คนยืนโบกมือ (person waving) | a standing figure with one arm raised (probably) | yes |
| ทรงกลมเรียงเป็นเกลียว (abstract spiral) | small blobs floating apart, no spiral (guessing) | no |

Verdict: 4 of 6 read without any fix. Single silhouettes with one strong cue (handle, raised arm, ring around a letter) work. It gets stuck on two things: a house seen at an angle, whose roof wedge turns into a dome and whose dark door and windows become stripes at 64 columns; and arrangements whose meaning is the path between objects (a spiral), because separate small spheres read as loose blobs. The doc should push front views for buildings and tell writers to connect a path (a tube or a smooth union) when the shape is the arrangement.
