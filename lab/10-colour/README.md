# 10 Colour

The same art (`02-shape`, `hybrid`) painted three ways. Colour is only CSS: each character carries a brightness and the page maps it to a colour (`artCss` in `lab/core/art.ts`, 16 levels).

```sh
bun lab/10-colour/method.ts torus
```

Variants:

- `grey`: lightness 28% to 92% (v0 and the reference).
- `accent`: grey, with the brightest 45% of levels shifting to one warm hue (OKLCH hue 68). Highlights glow amber.
- `alpha`: one near-white with opacity 0.16 to 1 per character.

Good at: `grey` is the reference look. `accent` gives a brand colour without breaking the tone ladder, because lightness still rises with brightness. `alpha` composes over any background, so it is the one to use on images or gradients.

Bad at: on the flat #1c1c1c field, `alpha` and `grey` look the same (expected: opacity over a flat field is a lightness change). `accent` gets loud if the hue band starts lower than about half the levels.

## Timings

Same as `02-shape/hybrid`: colour is free at render time.

<!-- timings -->
| variant (ms) | torus | sphere | cube | heart | logo | word | photo |
|---|---:|---:|---:|---:|---:|---:|---:|
| grey | 3.7 | 2.5 | 3.2 | 2.8 | 1.7 | 1.3 | 1.6 |
| accent | 2.8 | 2.1 | 2.7 | 2.5 | 1.7 | 1.4 | 1.7 |
| alpha | 3.4 | 2.3 | 2.8 | 2.6 | 1.7 | 1.3 | 1.7 |

Best of 7 renders after 2 warm-ups (median and slowest are in `lab/timings.json` under `spread`; load average 5.98 when measured), timed with `performance.now()` around `variant.render(scene)`, each method in its own Bun process (`bun lab/10-colour/method.ts --timings`, run by `bun lab/gallery.ts`; numbers in `lab/timings.json`). 64 columns. Apple M4 (darwin arm64), Bun 1.4.4.
<!-- /timings -->

## Runs on Windows

Runs on Windows: yes. Plain TypeScript on Bun with `node:path` and no shell commands; `bun test lab/portability.test.ts` guards it. Not yet run on a Windows machine.

## Verdict

Ship `grey` as the default, with `accent` as an option taking one hue. Emit `alpha` when the art sits on a non-flat background.
