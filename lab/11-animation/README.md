# 11 Animation

Rotation frames played in the page and in the terminal. 24 frames per scene: the solids spin a full turn, the flat scenes and the photo sway ±0.45 rad so their backs never show. Frames come from the `07-mesh` rasteriser plus the `02-shape` hybrid mapper. The gallery plays them at 12 fps, only while the card is on screen, and shows the first frame still when `prefers-reduced-motion` is set.

```sh
bun lab/11-animation/fps.ts torus          # measure, writes fps-torus.json
bun lab/11-animation/fps.ts torus play     # play 4 turns in this terminal (256-colour greys)
```

## Measured (torus, `fps-torus.json`)

<!-- fps -->
| | 64×36 | 120×68 |
|---|---:|---:|
| mesh + hybrid mapper, ms per frame (Bun) | 11.3 | 27.5 |
| SDF + hybrid mapper, ms per frame (Bun) | 348 | 1192 |
| Chrome: replace `innerHTML` + layout, median ms | 0.8 | 1.6 |
| ANSI frame size, bytes | 10430 | 34970 |

So the page can swap frames far above 60 fps at both sizes, and the mesh path can generate them live at about 89 fps (64×36) and 36 fps (120×68). The SDF path is 31 times slower at 64×36, so its frames are pre-rendered.
<!-- /fps -->

How: Bun times the 24 mesh frames with `performance.now()`, and the SDF row as the median of 3 frames after 1 warm-up. The browser number is 240 frame swaps in headless Chrome, each one `innerHTML` plus a forced layout (`getBoundingClientRect`), timed in the page. It leaves out paint, and Chrome clamps `performance.now()` to 0.1 ms. The terminal number is encoding only: a headless run cannot time how fast a terminal draws.

## Timings

First frame only (the gallery's static fallback), mesh + mapper.

<!-- timings -->
| variant (ms) | torus | sphere | cube | heart | logo | word | photo |
|---|---:|---:|---:|---:|---:|---:|---:|
| spin | 15 | 8.3 | 9.4 | 10 | 6.3 | 4.3 | 7.6 |

Best of 7 renders after 2 warm-ups (median and slowest are in `lab/timings.json` under `spread`; load average 5.98 when measured), timed with `performance.now()` around `variant.render(scene)`, each method in its own Bun process (`bun lab/11-animation/method.ts --timings`, run by `bun lab/gallery.ts`; numbers in `lab/timings.json`). 64 columns. Apple M4 (darwin arm64), Bun 1.4.4.
<!-- /timings -->

## Runs on Windows

Runs on Windows: yes. Plain TypeScript on Bun with `node:path` and no shell commands; `bun test lab/portability.test.ts` guards it. Not yet run on a Windows machine. The terminal playback writes ANSI 256-colour codes, which Windows Terminal shows; the old console host may not.

## Verdict

Animate by pre-rendering frames with the mesh rasteriser (or with the SDF offline) and playing text frames in the page. No canvas, and the art stays selectable text.
