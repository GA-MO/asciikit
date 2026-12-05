# 09 Photo + Vision cutout

Start from an image. `cutout.swift` runs the macOS Vision foreground-instance mask and writes the subject on a transparent background. Chrome rasterises it, and its luminance (stretched between the 2nd and 98th percentile) becomes the field.

The photo scene is a pear we generate ourselves (an SVG "photograph" on a grey table, `GENERATED_PHOTO` in `lab/scenes.ts`); the repo keeps no third-party pictures, and `ASCIIKIT_PHOTO` points the scene at a picture of your own. For the six scenes that have no photo, the pipeline gets a "studio photo" instead: the SDF render at 96 columns written as a PNG (`lab/core/png.ts`), then cut out the same way. A data-URL photo such as the pear always goes through the portable cutout, because Vision reads files.

```sh
bun lab/09-photo/method.ts photo
```

Variants:

- `luma`: luminance only.
- `relit`: pseudo-depth. macOS Vision has no monocular depth API (the SDK headers only offer depth for 3D body pose, from a depth camera). So the cutout's distance field inflates the silhouette into a pillow, the SDF renderer lights it with the point light, and the photo's pixels become albedo.

Good at: real subjects nothing else can draw. Vision cut our own studio render of the heart in 181 ms once compiled (`visionCutoutStudioHeartMs` in `lab/cold.json`; the first run after a change also compiles the Swift binary, about 2.6 s).

Bad at: readability. At 64 columns a detailed photo is a textured blob in every ASCII mapper (the v0 note holds). Relighting adds roundness but also muddies the photo's own detail. Vision treated part of the word's studio photo as background: one `i` and both dots are gone. On the clean renders, luminance-only gives back the 3D render minus its edges, so it adds nothing for synthetic scenes.

## Timings

Cutouts and rasters are cached by content, so `luma` is building the field from the cached cutout (a percentile sort of about 100,000 pixels) plus the mapper. `relit` includes the raymarch.

<!-- timings -->
| variant (ms) | torus | sphere | cube | heart | logo | word | photo |
|---|---:|---:|---:|---:|---:|---:|---:|
| luma | 4.0 | 5.9 | 4.4 | 5.6 | 3.1 | 4.6 | 2.8 |
| luma-js | 4.1 | 5.0 | 3.3 | 4.7 | 3.1 | 4.4 | 2.7 |
| relit | 225 | 564 | 350 | 286 | 258 | 266 | 225 |

Best of 7 renders after 2 warm-ups (median and slowest are in `lab/timings.json` under `spread`; load average 5.98 when measured), timed with `performance.now()` around `variant.render(scene)`, each method in its own Bun process (`bun lab/09-photo/method.ts --timings`, run by `bun lab/gallery.ts`; numbers in `lab/timings.json`). 64 columns. Apple M4 (darwin arm64), Bun 1.4.4.
<!-- /timings -->

## Runs on Windows

Runs on Windows: partly. The Vision cutout (`luma`, `relit` on macOS) needs macOS and `swiftc`; everywhere else the portable in-browser cutout (`luma-js`) runs, which removes a plain background by flood fill from the border and fails on busy backgrounds. The default test photo is a macOS HEIC that no browser decodes, so other systems use `ASCIIKIT_PHOTO=<jpg or png>` or a generated pear photo.

## Verdict

Not the core. Keep the cutout as an input option for later, rendered with `05-unicode` half blocks, the only mapper where a photo reads.
