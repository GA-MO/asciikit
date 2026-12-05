# 02 Shape matching

Pick each character by its shape, not only its density. Every printable ASCII glyph is drawn in Menlo on a canvas in headless Chrome (`glyphs.ts`), in a box as wide as the displayed cell (advance plus the 0.3 em letter spacing), so the glyph sits where it will render. For each glyph we measure ink coverage in 6 (or 12) circular regions of the cell. Each cell of the field is sampled the same way, and the glyph with the nearest coverage vector wins.

```sh
bun lab/02-shape/method.ts torus           # all variants
bun lab/02-shape/method.ts all hybrid      # the recommended one, every scene
```

What the matcher does (`shape.ts`):

1. Tone curve. Each region's brightness goes through the same curve as the density ramp, then becomes the coverage of the matching ramp glyph. Without this every lit cell matched `N` or `@`.
2. Directional contrast. Each region is compared with a region just outside the cell in the same direction. If the outside is brighter, the inside is pushed darker (exponent 2.2), which sharpens boundaries.
3. Global contrast. Inside the cell, regions are pushed apart from the brightest one (exponent 1.6).
4. Nearest glyph by squared distance. A covered cell never maps to a space, so dark faces stay visible.

Variants:

- `ascii6c`: 95 ASCII glyphs, 6 staggered regions, both contrast steps.
- `ascii6`: same without contrast enhancement.
- `ascii12c`: 12 regions (3 by 4).
- `hybrid`: density ramp inside the object, shape matching only on silhouette cells (partial coverage, a change of part, or a depth jump over 0.35), using a symbol set ` .,:;'"`-_~=+*/\|()<>^`.

Good at: silhouettes and thin features. The diagonal line becomes `_'` and `,/` strokes instead of a dotted trail, and the hole of the torus gets a clean rim. Pure matching (`ascii6c`) keeps the outline of the letter A and the word readable at 64 columns.

Bad at: smooth surfaces. A lit, nearly uniform cell has no shape, so pure matching fills it with whatever glyph is most even (mostly `3` and `J`), and the object reads as text texture. With 12 regions it locks onto vertical glyphs (`|`, `]`, `!`) and shows stripes. Glyph metrics come from Menlo, so another font would need the table rebuilt (2.4 s in Chrome, cached in `out/`).

## Timings

The field (the SDF render) and the glyph table are cached, so these numbers are the matcher alone. The cold glyph table costs 2394 ms (`lab/cold.json`).

<!-- timings -->
| variant (ms) | torus | sphere | cube | heart | logo | word | photo |
|---|---:|---:|---:|---:|---:|---:|---:|
| ascii6c | 3.5 | 2.0 | 2.6 | 2.4 | 1.6 | 1.2 | 1.6 |
| ascii6 | 1.6 | 1.1 | 1.4 | 1.3 | 0.9 | 0.7 | 0.9 |
| ascii12c | 3.4 | 2.4 | 3.1 | 2.8 | 1.9 | 1.4 | 1.8 |
| hybrid | 3.2 | 2.4 | 2.3 | 2.1 | 1.4 | 1.1 | 1.4 |

Best of 7 renders after 2 warm-ups (median and slowest are in `lab/timings.json` under `spread`; load average 5.98 when measured), timed with `performance.now()` around `variant.render(scene)`, each method in its own Bun process (`bun lab/02-shape/method.ts --timings`, run by `bun lab/gallery.ts`; numbers in `lab/timings.json`). 64 columns. Apple M4 (darwin arm64), Bun 1.4.4.
<!-- /timings -->

## Runs on Windows

Runs on Windows: yes. Plain TypeScript on Bun with `node:path` and no shell commands; `bun test lab/portability.test.ts` guards it. Not yet run on a Windows machine. The glyph table is measured in Chrome or Edge (found by `lab/core/platform.ts`) from the first installed font of the stack Menlo, Consolas, DejaVu Sans Mono; on Windows that is Consolas, whose advance (0.55 em) is narrower than Menlo's 0.602 em, so cells come out about 6% narrower until the skill measures the advance too.

## Verdict

Shape matching on its own is not the winner we expected: on shaded 3D it turns surfaces into letters. Used only where the silhouette is, it is the best mapper in the lab, which is why `hybrid` is the recommended mapper for the skill.
