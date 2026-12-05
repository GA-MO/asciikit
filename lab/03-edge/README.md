# 03 Edge glyphs

Run a Sobel filter over the field's coverage, depth, part id and normals at sub-cell resolution. Where a cell has a strong edge, its orientation picks `| / - \ _` (`_` when the edge sits in the lower part of the cell). Other cells use the density ramp.

```sh
bun lab/03-edge/method.ts torus
bun lab/03-edge/method.ts all outline
```

Variants:

- `sobel`: edge when the mean edge strength in the cell is above 0.22.
- `outline`: threshold 0.12, so more creases become lines.

Good at: a crisp, drawn outline. Creases that shading misses (the cube's edges, the inner rim of the torus) show as lines.

Bad at: line weight. The 3 by 3 kernel spreads one edge over two or three cells, so the torus line becomes `///` and the outline looks heavy, more like a technical drawing than the reference. Only 5 glyphs, so curves step.

## Timings

The field is cached, so these numbers are the filter and the mapping. The filter runs over every sub-sample (512 by 360), which makes it the slowest mapper.

<!-- timings -->
| variant (ms) | torus | sphere | cube | heart | logo | word | photo |
|---|---:|---:|---:|---:|---:|---:|---:|
| sobel | 15 | 14 | 15 | 16 | 14 | 15 | 15 |
| outline | 15 | 15 | 15 | 16 | 15 | 14 | 14 |

Best of 7 renders after 2 warm-ups (median and slowest are in `lab/timings.json` under `spread`; load average 5.98 when measured), timed with `performance.now()` around `variant.render(scene)`, each method in its own Bun process (`bun lab/03-edge/method.ts --timings`, run by `bun lab/gallery.ts`; numbers in `lab/timings.json`). 64 columns. Apple M4 (darwin arm64), Bun 1.4.4.
<!-- /timings -->

## Runs on Windows

Runs on Windows: yes. Plain TypeScript on Bun with `node:path` and no shell commands; `bun test lab/portability.test.ts` guards it. Not yet run on a Windows machine.

## Verdict

Not the core. Useful later as an optional "outline" style. The silhouette part of `02-shape/hybrid` gets thinner, better-placed edges for less cost.
