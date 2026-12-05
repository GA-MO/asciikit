# 04 Dithering on the ramp

Spread the rounding error of the density ramp across neighbouring cells, so a gradient uses a mix of two adjacent characters instead of a hard band.

```sh
bun lab/04-dither/method.ts torus
```

Variants:

- `floyd`: Floyd-Steinberg error diffusion over cells, ramp ` .:-=+*#%@`. Error never spreads into empty cells, so the silhouette stays clean.
- `bayer`: ordered 4 by 4 Bayer threshold, same ramp.
- `floyd8`: Floyd-Steinberg on the 8-character ramp ` .:-=+*#` from the reference image.

Good at: removing banding on large smooth gradients (the sphere, the heart).

Bad at: small art. At 64 by 36 a cell is already a coarse pixel, so dithering mostly adds speckle (`=+=+`) where the density ramp had a calm band. Bayer adds a visible cross-hatch pattern.

## Timings

The field is cached, so these numbers are the mapper alone.

<!-- timings -->
| variant (ms) | torus | sphere | cube | heart | logo | word | photo |
|---|---:|---:|---:|---:|---:|---:|---:|
| floyd | 0.2 | 0.2 | 0.2 | 0.2 | 0.2 | 0.1 | 0.1 |
| bayer | 0.2 | 0.2 | 0.2 | 0.2 | 0.2 | 0.2 | 0.2 |
| floyd8 | 0.2 | 0.2 | 0.2 | 0.2 | 0.1 | 0.1 | 0.2 |

Best of 7 renders after 2 warm-ups (median and slowest are in `lab/timings.json` under `spread`; load average 5.98 when measured), timed with `performance.now()` around `variant.render(scene)`, each method in its own Bun process (`bun lab/04-dither/method.ts --timings`, run by `bun lab/gallery.ts`; numbers in `lab/timings.json`). 64 columns. Apple M4 (darwin arm64), Bun 1.4.4.
<!-- /timings -->

## Runs on Windows

Runs on Windows: yes. Plain TypeScript on Bun with `node:path` and no shell commands; `bun test lab/portability.test.ts` guards it. Not yet run on a Windows machine.

## Verdict

Not worth it at this size. Revisit only for large renders (120 columns or more) of smooth objects.
