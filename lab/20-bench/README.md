# 20 Skill against v0 and the lab

A standing check that the skill (`skill/`) draws at least as well as the two earlier versions the owner likes: the v0 prototype (`lab/v0-prototype`, ring, saturn and heart at 64×36) and the lab's recommended row (`13-hillclimb` variant `tone` on the dark field, `19-tone` on the light field, the seven lab scenes at 64 columns). The skill side renders the matching scenes in `skill/tests/scenes/` at the same size.

```sh
bun lab/20-bench/bench.ts 1729      # all 31 pairs into out/shots/pNN-A.png and -B.png, shuffled with the seed; the key in out/key.json
bun lab/20-bench/bench.ts 2412 gal  # only the pairs whose id starts with gal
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

## The gallery pairs

Fourteen more pairs put the skill against the cards of `lab/gallery.html` that the site picked as the lab's best: the cards of 13 (torus with its line, cube, word), the hand-typed heart of 12, the photo and the ring in half blocks of 05, the light print of 19, the still life, the 12 solids, the extruded ARC and the matte, glossy and glass balls of 16, the letter with edge strokes of 03, and the cup and cat of 17. The lab side is the card cut out of the gallery page as it is; the skill side renders `scenes/<name>.ts` with `draw()`. Both are shot at 1000×702.

In an earlier blind round on the same day (from the website work, judges not recorded here) the lab won the half-block ring and the materials with both judges, and the still life, the 12 solids, ARC and the light ring were split. The skill lacked what those cards show. Added to the skill:

| lab card | what the skill lacked | added |
|---|---|---|
| ring in half blocks (05) | half blocks for a 3D scene | `look: "blocks"`: the same raymarch on a 6×10 sample grid, each half cell averaged and shaded; a half is on at 30% coverage, as in 05 |
| matte, glossy, glass (16) | a glossy material, see-through glass | `.gloss()`: a mirror bounce (0.35 plus Fresnel) of the parts and of a light sky above, and a tight highlight; glass now refracts once through the part and adds what it sees, dimmed by the path |
| still life, 12 solids (16) | a floor that fades, a lens | `ground()` drops floor samples darker than 0.03 so the floor fades into the field, as 16 does; `fov` (15 to 75°, default 33.4) |
| ARC (16) | letters that read: the C closed up like a G | stroke ends are cut square, the C opens wider, and `text3d` takes a `weight`; ARC uses 0.08 |

Round 2 with those (seed 2412, judges E and F): the skill won 12 pairs with both judges. Both judges preferred the lab's heart; the skill's heart, seen at 1000 px, showed a ledge where the tip met the lobes (blend radius 0.12, now 0.45 in `scenes/heart.ts`). One judge preferred the lab's half-block ring for a less ragged edge: the skill turned a half on at 40% coverage, now 30%. Round 3 on just those two (seeds 5101 and 5102, judges I and J): wins with both. The word pairs of the first table were judged again after the letters changed (seed 3313, judges G and H): wins with both.

| pair | judge E | judge F | round 3 |
|---|---|---|---|
| ring and line | win | win | |
| cube | win | win | |
| word ascii | win | win | |
| heart | loss | loss | win, win (I, J) |
| photo in half blocks | win | win | |
| ring on paper | win | win | |
| still life | win | win | |
| 12 solids | win | win | |
| ARC | win | win | |
| letter with edges | win | win | |
| cup | win | win | |
| cat | win | win | |
| ring in half blocks | loss | win | win, win (I, J) |
| matte, glossy, glass | win | win | |

`results.json` holds every verdict; an entry with `earlier` keeps the verdicts it replaced.

## Runs on Windows

Runs on Windows: yes, not yet tried there. Plain TypeScript on Bun with `node:path`; the screenshots use the browser `lab/core/platform.ts` finds (Chrome, Edge or Chromium).
