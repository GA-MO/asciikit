# 06 SDF raymarch

The source most methods use. Each scene is a signed distance function (`lab/scenes.ts`). A ray per sub-sample (8 by 10 per cell, so 512 by 360 rays at 64 columns) marches to the surface. Shading is v0's: a point light with distance falloff, soft shadow, ambient occlusion, specular and rim. The renderer writes a `Field` (`lab/core/field.ts`): brightness, coverage, depth, normal and part id per sub-sample, which every mapper reads.

Flat scenes (the logo letter, the word) are drawn as SVG, rasterised in Chrome, turned into a 2D distance field (exact Euclidean distance transform, `lab/core/raster.ts`) and extruded with a bevel. The photo becomes a pillow: its cutout's distance field sets the thickness, and its pixels set the albedo.

```sh
bun lab/06-sdf/method.ts torus
bun lab/06-sdf/method.ts all directional
```

Variants (both mapped with the v0 density ramp so that only the source changes):

- `point`: point light, as in v0.
- `directional`: a directional light from the same side. It proves the v0 note: flat faces lose their gradient and become one character.

Good at: anything a few lines of math can describe, exactly and repeatably. A scene is code a model can write from a prompt. Booleans, smooth unions, bevels and soft shadows come almost free.

Bad at: speed, and shapes with no formula. One render is <!-- f:sdfPoint -->62 to 269<!-- /f --> ms at 64 columns with the point light (table below). A torus animation frame is <!-- f:sdfOverMesh -->31<!-- /f --> times the mesh path (<!-- f:sdf64 -->348<!-- /f --> against <!-- f:mesh64 -->11<!-- /f --> ms, `11-animation/fps-torus.json`), so it cannot animate in real time. A shape with no formula (a logo, a word) needs the raster and distance-field step first (2.5 s cold for the Chrome raster, `lab/cold.json`).

## Timings

These numbers include the full raymarch (the shape is prepared once and cached).

<!-- timings -->
| variant (ms) | torus | sphere | cube | heart | logo | word | photo |
|---|---:|---:|---:|---:|---:|---:|---:|
| point | 269 | 62 | 164 | 251 | 179 | 141 | 185 |
| directional | 375 | 74 | 193 | 297 | 288 | 216 | 187 |

Best of 7 renders after 2 warm-ups (median and slowest are in `lab/timings.json` under `spread`; load average 5.98 when measured), timed with `performance.now()` around `variant.render(scene)`, each method in its own Bun process (`bun lab/06-sdf/method.ts --timings`, run by `bun lab/gallery.ts`; numbers in `lab/timings.json`). 64 columns. Apple M4 (darwin arm64), Bun 1.4.4.
<!-- /timings -->

## Runs on Windows

Runs on Windows: yes. Plain TypeScript on Bun with `node:path` and no shell commands; `bun test lab/portability.test.ts` guards it. Not yet run on a Windows machine. The letter and word scenes need Chrome or Edge once to rasterise their SVG; the word asks for Helvetica Neue and gets Arial on Windows.

## Verdict

The source for the skill. It is what a model can write from "a tilted ring lit from the upper left" with no assets. Keep the point light.
