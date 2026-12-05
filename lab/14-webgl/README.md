# 14 Real-time WebGL2

Run the recommended picture live in the browser. The `02-shape` hybrid mapper, ported to the GPU. A WebGL2 canvas raymarches the scene SDFs, maps each cell to a character, and draws the glyphs, all in three shader passes. It turns slowly, and the light follows the pointer (touch on phones).

```sh
bun lab/14-webgl/build.ts        # writes index.html (bundles page.ts, embeds the logo and word distance fields)
open lab/14-webgl/index.html     # or any browser: ?scene=torus|sphere|cube|heart|logo|word&cols=16..320
bun lab/14-webgl/serve.ts        # serves lab/ on http://127.0.0.1:4104 (for measure.ts and 15-hero/record.ts)
bun lab/14-webgl/measure.ts      # fps in real Chrome through baton, writes fps.json and out/gpu-<scene>-64.txt
bun lab/14-webgl/parity.ts torus 64 lab/14-webgl/out/gpu-torus-64.txt   # GPU text against the Bun hybrid, cell by cell
bun lab/14-webgl/file-check.ts   # opens every gallery card from file:// in headless Chrome, writes out/file-check.png
```

How it works (`shaders.ts`, `renderer.ts`):

1. Field pass. One fragment per sub-sample (8×10 per cell, as in `lab/core/field.ts`). It raymarches the same SDFs, camera, point light, soft shadow and AO as `06-sdf`. It writes brightness, coverage, depth and part id into an RGBA8 texture. Logo and word use their 2D distance fields, computed in Bun by `build.ts` and embedded in the page as deflated bytes (500×351, 8 bits, ±64 px).
2. Cell pass. One fragment per cell. It reads the cell's 80 samples. Inside the object it picks the ramp glyph ` .:-=+*#%@` from the tone. On silhouette cells (partial coverage, a change of part, a depth jump over 0.35) it runs the 6-region shape match with both contrast steps, against the 21 symbols of the edge set.
3. Draw pass. Each screen pixel finds its cell and samples a glyph atlas. The atlas is drawn at load with Canvas 2D in the `MONO` font stack, at the real cell size in device pixels, so glyphs stay sharp. Colours are the 16 grey levels of `lab/core/art.ts` on #1c1c1c.

The glyph shape vectors are measured in the page too, from the same font. `build.ts` refuses to build if the ramp, edge set, regions or contrast in `mapper.ts` drift from `02-shape`.

## Measured

Real Google Chrome window driven by `baton` (not headless), viewport 1280×900 at device pixel ratio 2, so the canvas is 2547×1800 pixels at both grid sizes. ANGLE Metal on an Apple M4 (`WEBGL_debug_renderer_info`: `ANGLE (Apple, ANGLE Metal Renderer: Apple M4, Unspecified Version)`). Each size runs 5 s of `requestAnimationFrame` (about 300 frames), then 60 forced frames. Load average 5.85 before and 6.94 after (other agents were working). Numbers in `fps.json`.

| scene | 120×68 rAF ms | fps | forced ms (min to max) | 240×135 rAF ms | fps | forced ms (min to max) |
|---|---:|---:|---:|---:|---:|---:|
| torus | 16.7 | 60 | 3.9 (3.2 to 9.9) | 16.7 | 60 | 11.0 (8.9 to 15.1) |
| sphere | 16.7 | 60 | 6.2 (5.7 to 8.3) | 16.7 | 60 | 7.7 (7.0 to 12.7) |
| cube | 16.7 | 60 | 6.7 (6.2 to 9.2) | 16.7 | 60 | 7.4 (6.1 to 10.7) |
| heart | 16.7 | 60 | 7.5 (6.7 to 10.8) | 16.7 | 60 | 9.1 (6.9 to 14.4) |
| logo | 16.7 | 60 | 7.5 (6.5 to 8.5) | 16.7 | 60 | 10.0 (7.8 to 13.0) |
| word | 16.7 | 60 | 6.4 (5.5 to 8.5) | 16.7 | 60 | 6.0 (4.5 to 14.8) |

The rAF column is the median gap between animation frames. It sits at 16.7 ms because the display refreshes at 60 Hz, so the limiter is the screen, not the GPU. The forced column draws a frame and then reads one pixel back, which waits for the GPU to finish. It is an upper bound on GPU time per frame, because the read-back stall is included. Chrome turns off GPU timer queries, so there is no per-pass split. My guess is that the field pass dominates at 240×135 (2.6 million raymarched samples with soft shadows), but I did not measure it. For the torus at 120×68, the Bun SDF path plus the mapper needs 1192 ms per frame (`lab/11-animation/fps-torus.json`), so even the forced GPU frame (3.9 ms) is about 300 times faster.

Page weight: `index.html` is 56 KB (35 KB gzip, `gzip -9`), including both distance fields. No libraries.

## Same picture as the Bun renderer

`measure.ts` also reads the cell texture back at 64 columns, spin 0, default light, and `parity.ts` compares it with `02-shape` hybrid from Bun:

| scene | inked cells equal | same character |
|---|---:|---:|
| torus | 863 of 863 | 98.1% |
| sphere | 584 of 584 | 98.5% |
| cube | 775 of 775 | 99.1% |
| heart | 710 of 710 | 99.7% |
| logo | 450 of 450 | 94.4% |
| word | 325 of 325 | 87.4% |

Almost every difference is a silhouette cell where Bun prints `` ` `` and the GPU prints `<`, `/` or `_`. That comes from a bug in `02-shape/shape.ts`. Its tone curve looks up the ramp glyphs `#`, `%` and `@` in the edge set, does not find them, and uses the blank glyph's coverage (0). So the brightest region tones map to empty coverage. With that lookup copied into the GPU for one run, the match rose to 99.9, 99.8, 100, 100, 97.6 and 96.0%. The rest on logo and word comes from storing their distance fields in 8 bits. The page keeps the intended curve.

## Good and bad

Good at: live motion and interaction. Any scene, any grid, 60 fps, with the same look as the recommended still. Rotation, morphs and a moving light cost nothing extra. The page works from `file://`, in an iframe, and on a phone (393 px wide, no horizontal scroll, checked with baton's iPhone 15 emulation).

Bad at: anything that is not a browser canvas. The output is pixels, not text, so it cannot be copied, pasted into a terminal or put in a README. `asciikit.text()` reads the characters back for tests only. It needs WebGL2 and a GPU. Glyph metrics come from whatever font the `MONO` stack finds on the device, so the edge glyphs differ slightly between macOS (Menlo), Windows (Consolas) and Linux. The photo scene is left out: its albedo texture would be the photo itself in grey, and the repo does not commit test images.

Runs on Windows: yes, in Chrome or Edge, where WebGL2 runs on ANGLE over Direct3D 11. Not measured there. The build, serve, parity and file-check scripts use only Bun and `node:path`. `measure.ts` needs the `baton` CLI to drive a real Chrome.

## Verdict

It goes all the way for the web: the recommended hybrid look, cell for cell, live at 60 fps at 240×135, and light enough for a landing page. It gets stuck where the skill lives, in plain text. A model still needs the Bun renderer to put art in a chat, a terminal or a file, so this is a second output for the site, not a replacement.
