# site

The showcase page for asciikit: a static page, black and white, English only. The hand in the hero and Saturn in the Light section draw live in WebGL2 with the same light model as the skill; every other picture is text the skill drew ahead of time.

```sh
bun site/build.ts            # renders gallery/gallery.js, gallery/export/ and more/more.js with skill/
PORT=4300 bun site/serve.ts  # serves site/ at http://127.0.0.1:4300/ (?bg=dark or ?bg=light picks the theme)
bun test site                # the hand: bone lengths, forearm taper, how much arm shows in the frame
```

- `gallery/scenes/*.ts`: the five gallery scenes (motion, gloss, light along a curve, interlocking parts, export). The build draws each for the dark and the light background with `draw()`, turns the knot with `spin()` (36 frames), and writes the padlock's five export files with the skill's own exporters.
- More: ten pictures that won or tied every blind pair against the lab (`lab/20-bench`), drawn from the bench's own scene files, so the page shows what was judged.
- `build.ts` took 2 min 17 s on an Apple M4 with Bun 1.4.4 (`time bun site/build.ts`, 2026-12-05); the two glossy tubes take 12 to 16 s per background.

Runs on Windows: yes, not yet tried there. Plain TypeScript on Bun with `node:path`; the page needs a browser with WebGL2.
