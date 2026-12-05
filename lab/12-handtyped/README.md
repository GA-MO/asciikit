# 12 Model types it by hand

The baseline: can a language model type good shaded ASCII directly, with no renderer? A fresh subagent (Opus) got the reference image, the seven scene briefs from `lab/scenes.ts`, the ramp, the 64 by 36 canvas and the cell aspect (0.8). It was told not to read the lab code and not to run any program except `date`. It typed `art/<scene>.txt` one scene at a time.

```sh
bun lab/12-handtyped/method.ts all
```

`parseTyped` turns each file into the gallery's art: ramp characters get their ramp brightness, other characters get 0.6, and a file that is too wide or too tall is rejected with an error naming the line.

Note: the photo scene is now a pear we generate ourselves (the repo keeps no third-party pictures), so a fresh subagent typed that one scene again under the same rules; the other six are from the first run.

## Time to type

From the subagent's own `date +%s` stamps, each scene's time runs from the end of the previous file to the end of this one:

| scene | seconds |
|---|---:|
| torus | 151 |
| sphere | 185 |
| cube | 90 |
| heart | 156 |
| logo | 126 |
| word | 113 |
| photo (pear, retyped) | 61 |

Total for the first six: 821 s of typing; the pear took 61 s in its own run. The renderer does a scene in 0.06 to 0.5 s.

Good at: intent. Composition, a clean ellipse, light where the brief says, and legible letters: the word and the torus read well.

Bad at: everything measurable. Shading is stepped, not continuous. The diagonal line and the hole drift by a column or two from row to row. The parrot is a symbol, not this parrot. Each picture takes 2 to 3 minutes, a change means retyping, and the same prompt twice gives two different pictures.

## Timings

Gallery render time (parsing the text file):

<!-- timings -->
| variant (ms) | torus | sphere | cube | heart | logo | word | photo |
|---|---:|---:|---:|---:|---:|---:|---:|
| typed | 0.2 | 0.2 | 0.1 | 0.2 | 0.1 | 0.1 | 0.1 |

Best of 7 renders after 2 warm-ups (median and slowest are in `lab/timings.json` under `spread`; load average 5.98 when measured), timed with `performance.now()` around `variant.render(scene)`, each method in its own Bun process (`bun lab/12-handtyped/method.ts --timings`, run by `bun lab/gallery.ts`; numbers in `lab/timings.json`). 64 columns. Apple M4 (darwin arm64), Bun 1.4.4.
<!-- /timings -->

## Runs on Windows

Runs on Windows: yes. Plain TypeScript on Bun with `node:path` and no shell commands; `bun test lab/portability.test.ts` guards it. Not yet run on a Windows machine. Only parses text files.

## Verdict

A renderer is needed. Typing by hand is about 600 times slower than rendering and cannot be repeated or animated. Keep the model's part to what it does well: writing the scene (SDF and light) from the prompt.
