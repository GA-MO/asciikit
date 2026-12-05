# 05 Unicode sets

Leave ASCII for denser Unicode glyphs.

```sh
bun lab/05-unicode/method.ts torus
```

Variants:

- `braille`: each cell is a 2 by 4 grid of dots (U+2800 to U+28FF), on by an ordered-dither threshold. 4 times the dot resolution.
- `blocks`: ` ░▒▓█`, 5 tones, cells touching (no letter spacing).
- `half`: `▀` and `▄` with the top half as text colour and the bottom half as background colour, so each cell is two square pixels.

Good at: resolution and photos. Half blocks are the clearest photo in the lab, with shade blocks next. Blocks give strong, legible tone.

Bad at: the look we want. None of these read as ASCII art. Half blocks are pixel art, blocks look like a 1980s terminal, braille is faint and grey. Braille is not in Menlo: Chrome falls back to another font with a wider advance (0.684 em against 0.602 em, measured with `measureText` in Chrome). Columns stay aligned only because every cell, blank included, is a braille glyph. Half blocks need a background colour per cell, so they do not survive a copy and paste as plain text.

Phone check: at 375 px wide the card is 343 px and the art about 302 px, so a 64-column picture gets about 4.7 px per column. Blocks and half blocks still read. Braille dots blur into a grey haze. Screenshot: `shots/gallery-375.png` (iPhone SE size in Chrome).

## Timings

The field is cached, so these numbers are the mapper alone.

<!-- timings -->
| variant (ms) | torus | sphere | cube | heart | logo | word | photo |
|---|---:|---:|---:|---:|---:|---:|---:|
| braille | 0.6 | 0.5 | 0.5 | 0.4 | 0.4 | 0.4 | 0.4 |
| blocks | 0.1 | 0.1 | 0.1 | 0.1 | 0.1 | 0.1 | 0.1 |
| half | 0.1 | 0.1 | 0.1 | 0.1 | 0.1 | 0.1 | 0.1 |

Best of 7 renders after 2 warm-ups (median and slowest are in `lab/timings.json` under `spread`; load average 5.98 when measured), timed with `performance.now()` around `variant.render(scene)`, each method in its own Bun process (`bun lab/05-unicode/method.ts --timings`, run by `bun lab/gallery.ts`; numbers in `lab/timings.json`). 64 columns. Apple M4 (darwin arm64), Bun 1.4.4.
<!-- /timings -->

## Runs on Windows

Runs on Windows: yes. Plain TypeScript on Bun with `node:path` and no shell commands; `bun test lab/portability.test.ts` guards it. Not yet run on a Windows machine. Braille falls back to whichever font has the glyphs (Segoe UI Symbol on Windows), so its cell width differs from the Mac's.

## Verdict

Not the core. Half blocks are worth keeping as a "photo" mode later, because they make a photo readable at this size where every ASCII mapper fails.
