# asciikit

Shaded ASCII art from a few lines of code: 3D shapes lit by a point light and drawn with the ramp ` .:-=+*#` in graded grey on a dark field.

This repository is the lab for a skill in progress. Phase 1 tries every way we could find to make the picture and picks one; the skill itself (`skill/`) and its showcase site (`site/`) come next. The plan and the current recommendation are in [`docs/plans/asciikit.md`](docs/plans/asciikit.md).

## Look at the results

Open [`lab/gallery-lite.html`](lab/gallery-lite.html) in a browser: one card per experiment, with links to a page per experiment (`lab/gallery-<nn>.html`). [`lab/gallery.html`](lab/gallery.html) has every experiment on every scene on one page (about 3 MB).

Each experiment lives in `lab/<nn>-<name>/` with a README that says what it tries, how to run it, what it is good and bad at, and the times measured, with how they were measured.

## Run it

Needs [Bun](https://bun.sh) and Chrome, Edge or Chromium (found automatically; set `ASCIIKIT_BROWSER` to point at another). Runs on Windows, macOS and Linux.

```sh
bun install
bun lab/02-shape/method.ts torus                 # any experiment: <scene|all> [variant], writes its out/
bun lab/19-tone/render.ts heart --bg light       # the tone and background options
bun lab/gallery.ts && bun lab/readme-timings.ts  # rebuild the galleries and the README timing tables
bun test lab
bunx tsc --noEmit -p .
```

The photo scene uses a picture that ships with macOS when it can (cut out with the macOS Vision framework); elsewhere it uses a generated stand-in, or any PNG or JPEG you name in `ASCIIKIT_PHOTO`. No test photos are committed, only our own renders.

## License

MIT, see [LICENSE](LICENSE).
