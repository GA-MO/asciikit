# 01 Density ramp

Map each cell's brightness to one character of a ramp ordered from empty to dense. This is v0's mapper, run on the same field as every other mapper (the SDF render from `06-sdf`, or the photo cutout for the photo scene).

```sh
bun lab/01-density/method.ts torus        # one scene, all variants
bun lab/01-density/method.ts all long     # every scene, one variant
```

Output goes to `lab/01-density/out/<variant>-<scene>.html` and `.txt`.

Variants:

- `v0`: ` .:-=+*#%@`, ten levels.
- `long`: the 70-character ramp. More levels, but letters such as `B`, `Q`, `k` read as text, not as tone.
- `custom`: one short ramp per scene (`CUSTOM` in `method.ts`), for example ` .:=#@` for the cube so each face gets one solid character.

Good at: the reference look. Smooth shading, stable, the cheapest mapper we have. A short ramp with few levels reads cleanest at 64 columns.

Bad at: edges. A silhouette becomes a staircase of the same tone characters, and a thin line only shows as `-=:` dots. The long ramp looks noisy, and it confuses tone with letter shape.

## Timings

The field (the SDF render) is cached, so these numbers are the mapper alone. Rendering the field is in `06-sdf`.

<!-- timings -->
| variant (ms) | torus | sphere | cube | heart | logo | word | photo |
|---|---:|---:|---:|---:|---:|---:|---:|
| v0 | 0.2 | 0.2 | 0.2 | 0.2 | 0.2 | 0.1 | 0.1 |
| long | 0.2 | 0.1 | 0.2 | 0.1 | 0.1 | 0.1 | 0.1 |
| custom | 0.1 | 0.1 | 0.2 | 0.1 | 0.1 | 0.1 | 0.1 |

Best of 7 renders after 2 warm-ups (median and slowest are in `lab/timings.json` under `spread`; load average 5.98 when measured), timed with `performance.now()` around `variant.render(scene)`, each method in its own Bun process (`bun lab/01-density/method.ts --timings`, run by `bun lab/gallery.ts`; numbers in `lab/timings.json`). 64 columns. Apple M4 (darwin arm64), Bun 1.4.4.
<!-- /timings -->

## Runs on Windows

Runs on Windows: yes. Plain TypeScript on Bun with `node:path` and no shell commands; `bun test lab/portability.test.ts` guards it. Not yet run on a Windows machine.

## Verdict

Keep it as the tone layer. On its own it cannot draw an edge, so the recommended mapper (`02-shape`, `hybrid`) uses this ramp inside the object and adds shape-matched characters only on the silhouette. Drop the 70-character ramp: it reads as text.
