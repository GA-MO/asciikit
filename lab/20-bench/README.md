# 20 Skill against v0 and the lab

A standing check that the skill (`skill/`) draws at least as well as the two earlier versions the owner likes: the v0 prototype (`lab/v0-prototype`, ring, saturn and heart at 64×36) and the lab's recommended row (`13-hillclimb` variant `tone` on the dark field, `19-tone` on the light field, the seven lab scenes at 64 columns). The skill side renders the matching scenes in `skill/tests/scenes/` at the same size.

```sh
bun lab/20-bench/bench.ts 1729      # 17 pairs into out/shots/pNN-A.png and -B.png, shuffled with the seed; the key in out/key.json
bun test lab/20-bench               # results.json has no loss, and the measured guards below hold
```

`bench.ts` renders each pair the same way and the same size: v0 pairs as v0's own page against the skill's HTML at 900×560, lab pairs as the lab's 670×470 card (dark) or 19's light page against the skill's HTML at 670×470. Which side is A is random per pair. A judge gets only the 34 PNGs and answers A, B or tie per pair; `results.json` records the verdicts mapped back to the skill.

## Result

Two fresh judges (Opus agents), each shown only the shuffled PNGs from seed 1729 on 2026-12-05. The skill must win or tie every pair with every judge.

| pair | judge C | judge D |
|---|---|---|
| v0 ring | win | win |
| v0 saturn | win | win |
| v0 heart | win | win |
| lab torus, dark | win | win |
| lab sphere, dark | win | win |
| lab cube, dark | tie | tie |
| lab heart, dark | win | win |
| lab logo letter, dark | win | win |
| lab word, dark | win | win |
| lab photo, dark | tie | tie |
| lab torus, light | tie | tie |
| lab sphere, light | win | win |
| lab cube, light | tie | tie |
| lab heart, light | win | win |
| lab logo letter, light | win | win |
| lab word, light | win | win |
| lab photo, light | tie | tie |

12 wins and 5 ties for each judge, no loss. The ties are pictures the judges called practically identical (the photo is the same half-block mode in both).

## What the skill had lost, and the fix

Measured on the ring at 64×36 with `draw()` and v0's own output (mean glyph grey is the `hsl(0 0% n%)` grey of each drawn cell):

| | v0 ring | skill before | skill after |
|---|---:|---:|---:|
| mean glyph grey | 62.1% | 42.9% | 60.5% |
| cells above 70% grey | 154 | 29 | 122 |
| `%` and `@` cells | 95 | 0 | 72 |
| cells drawn (lab torus card: 863) | 425 | 399 | 869 |

1. Glyph greys. The skill coloured each glyph by its brightness to the power 2.2 (13's `fg` curve, fitted to the dim reference image), so a mid-tone cell drew at 42% grey where v0 drew it at 60%. Now linear, as v0.
2. The ramp. The skill ended its ramp in `###` (13's cap), so nothing reached `%` or `@`. Point lights now use v0's full ramp ` .:-=+*#%@`. The two even lights made for flat faces and lettering (`faces`, `front-flat`) keep the capped ramp at the lab's brightness: with `%@` the cube's top turned into a blown-out block and letters turned noisy, and the judges preferred the lab there.
3. Framing. The skill fitted the 3D bounding box's corners into the frame; for a tilted ring that box projects much larger than the ring, so subjects came out at 45 to 80% of the lab's size. It now fits sampled surface points. A new `bleed` scene key lets a part, such as the ring's diagonal line, run off the frame the way it does in v0 and the lab.
4. Letters. `text3d` gained lowercase and a heavier stroke (0.12 of the capital height) after the judges preferred the lab's bold lowercase "ascii".

`bench.test.ts` keeps 1 to 3 measured: the ring's mean grey within 3 points of v0's and reaching `@`, the torus covering at least 90% of the lab card's cells, and the cube free of `%@`.

## Runs on Windows

Runs on Windows: yes, not yet tried there. Plain TypeScript on Bun with `node:path`; the screenshots use the browser `lab/core/platform.ts` finds (Chrome, Edge or Chromium).
