# 08 2D vector (SVG) and type

Draw the scene in 2D: an SVG with gradients standing in for light, or text set in a font. Chrome rasterises it (`lab/core/raster.ts`) to brightness and coverage, then a mapper turns it into characters. The 3D scenes are hand-drawn approximations (`drawing` in `lab/scenes.ts`). The photo goes in as an SVG `<image>` posterised to 4 greys by an SVG filter.

```sh
bun lab/08-vector/method.ts word
```

Variants:

- `svg`: v0 density ramp.
- `svg-edge`: the `03-edge` mapper. Coverage edges are the only edges a 2D drawing has.

Good at: flat things. The letter and the word are exact and crisp, and any font installed on the Mac works. Drawing is quick to iterate.

Bad at: 3D. Gradients fake light and the result looks flat next to the SDF render, the cube most of all. No depth or normals, so no crease edges. Each Chrome raster costs about 2.5 s cold (2466 ms measured, `lab/cold.json`), cached on disk by content after that.

## Timings

The raster is cached in memory, so these numbers are building the field from it plus the mapper.

<!-- timings -->
| variant (ms) | torus | sphere | cube | heart | logo | word | photo |
|---|---:|---:|---:|---:|---:|---:|---:|
| svg | 0.6 | 0.5 | 0.5 | 0.5 | 0.8 | 0.4 | 0.5 |
| svg-edge | 14 | 14 | 14 | 14 | 14 | 14 | 14 |

Best of 7 renders after 2 warm-ups (median and slowest are in `lab/timings.json` under `spread`; load average 5.98 when measured), timed with `performance.now()` around `variant.render(scene)`, each method in its own Bun process (`bun lab/08-vector/method.ts --timings`, run by `bun lab/gallery.ts`; numbers in `lab/timings.json`). 64 columns. Apple M4 (darwin arm64), Bun 1.4.4.
<!-- /timings -->

## Runs on Windows

Runs on Windows: yes. Plain TypeScript on Bun with `node:path` and no shell commands; `bun test lab/portability.test.ts` guards it. Not yet run on a Windows machine. Needs Chrome or Edge to rasterise the SVG; fonts fall back to Arial on Windows.

## Verdict

Not the core. The skill should still accept SVG and text as input, extruded into 3D through the SDF path (that is how the letter and the word render in `06-sdf`).
