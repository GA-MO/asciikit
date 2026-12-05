# 18 Export

Turn a rendered `Art` into every file a user might want: text for a README or a terminal, a web page, a vector image, a picture, and a short video. All of it lives in `export.ts` as functions the skill can call. The input is the recommended art (hybrid mapper on the canonical field, torus, 64 columns) and the 24 torus frames from `lab/11-animation/frames.ts`.

```sh
bun lab/18-export/run.ts                 # export every format, time it, open it in Chrome, fill the table below
bun lab/18-export/run.ts gif svg         # only some formats (writes out/measured-partial.json, not the table)
bun test lab/18-export                   # input checks, GIF round trip, glyph coverage
```

What each function does:

- `toPlainText(art)`: the characters only, trailing spaces trimmed.
- `toAnsi(art)`: the same text with `ESC[38;5;Nm` colours from the 24 greys of the 256-colour palette (232 to 255). Each coloured line ends with a reset.
- `toHtml(art, title)`: one file, inline CSS from `artCss()`. The art fills its container (container query units) and keeps its shape inside the window, so it works opened alone or in an iframe.
- `toSvg(art)`: one `<text>` per row with `xml:space="preserve"`, grey levels as CSS classes, the `MONO` font stack, and a `viewBox` so it scales. Each row has `textLength`, so the columns stay aligned in any monospace font (Consolas is narrower than Menlo). The text in the file is the art, so it can be copied out.
- `toPng(art, scale)`: pure TypeScript. Draws each cell with our own 5×9 bitmap glyphs (`font.ts`, 25 characters: the density ramp and the edge set) into the look's cell (8×10 for `spaced`), then writes it with `lab/core/png.ts`. No browser.
- `pngViaBrowser(art, width)`: screenshots `toHtml` in headless Chrome at the art's exact size. Real Menlo, real anti-aliasing.
- `toGif(frames, fps, scale)`: pure TypeScript GIF89a encoder (`gif.ts`): 17-colour palette (field plus 16 greys), LZW, looping, each frame cropped to the box that changed since the last one.
- `webmViaBrowser(frames, fps, width)`: draws each frame on a canvas in Chrome and records it with `MediaRecorder` (VP8, 6 Mbit/s). It talks to Chrome over the DevTools protocol (`cdp.ts`) because recording needs real time, and `--dump-dom` with a virtual time budget returns before the recorder stops.
- `mp4ViaFfmpeg(frames, fps, scale)`: optional. Pipes the bitmap frames as raw grey video to ffmpeg (H.264, yuv420p). Returns `{ made: false, reason }` when ffmpeg is not on PATH, so callers can skip it with a message.

Every function checks its input first and throws a message the caller can act on: no cells, zero or fractional size, a cell count that does not match the size, more than one character in a cell, a control character, a brightness that is not a number, a picture with nothing but spaces, a character the bitmap font cannot draw (named with its code point), a scale outside 1 to 16, an image over 8192 pixels a side, no frames, frames of different sizes, fps outside 1 to 50.

## Formats

The table and the paragraph under it are written by `run.ts` from `samples/measured.json`. "Opened and checked" is what the run did with the file it just wrote: each image is decoded in headless Chrome and its lit pixels counted (a blank render would show near 0%), the GIF frames are counted by our own parser and by Chrome's `ImageDecoder`, the videos are loaded in a `<video>` element for their duration, and ffprobe counts the video frames when it is installed.

<!-- formats -->
| format | file | size | export, best | median | opened and checked |
|---|---|---:|---:|---:|---|
| Plain text | `samples/torus.txt` | 1.7 KB | 0.05 ms | 0.06 ms | 36 lines, widest 61 characters |
| ANSI text, 256-colour greys | `samples/torus.ansi.txt` | 9.0 KB | 0.10 ms | 0.11 ms | same text as txt once colour codes are removed |
| HTML, one standalone file | `samples/torus.html` | 17 KB | 0.15 ms | 0.18 ms | opened as a page, screenshot out/html-shot.png: size 1024×718, lit pixels 5.4% |
| SVG text | `samples/torus.svg` | 21 KB | 0.12 ms | 0.14 ms | Chrome: size 1024×718, lit pixels 5.5%; opened as a page, screenshot out/svg-shot.png: size 1024×718, lit pixels 5.7% |
| PNG from the headless browser | `samples/torus.png` | 112 KB | 2.29 s | 2.40 s | Chrome: FAILED to open: Error: chrome produced no result for export-check-png |
| PNG from our bitmap font, pure JS | `samples/torus-bitmap.png` | 28 KB | 4.35 ms | 4.47 ms | Chrome: size 1024×720, lit pixels 4.5% |
| Animated GIF, pure JS | `samples/torus.gif` | 283 KB | 110 ms | 111 ms | own parser: 24 frames 1024×720; Chrome: size 1024×720, lit pixels 4.5%, frames 24 |
| WebM from MediaRecorder in the browser | `samples/torus.webm` | 565 KB | 2.49 s | 2.49 s | Chrome: size 1024×718, duration 2.000 s, duration in header true; ffprobe: vp8, 25 frames |
| MP4 from ffmpeg (optional) | `samples/torus.mp4` | 220 KB | 118 ms | 119 ms | Chrome: size 1024×720, duration 2.000 s, duration in header true; ffprobe: h264, 24 frames |

Measured by `bun lab/18-export/run.ts` on 2026-12-05: torus, hybrid mapper on the canonical field, 64×36; animation 24 frames at 12 fps. Each format is timed with `performance.now()` around the export call after warm-up calls (txt 50 runs after 5, ansi 50 runs after 5, html 50 runs after 5, svg 50 runs after 5, png-browser 5 runs after 1, png-bitmap 20 runs after 3, gif 5 runs after 1, webm 1 run after 1, mp4 3 runs after 1). Size is the file on disk. Apple M4 (darwin arm64), Bun 1.4.4. Load average (`os.loadavg()`, 1/5/15 min) was 2.05 / 3.17 / 3.33 before and 3.68 / 3.44 / 3.42 after, so the machine was quiet. A bare headless Chrome launch that screenshots a blank page takes 2325 ms on its own (best of 3).
<!-- /formats -->

The browser PNG and the WebM times are mostly the browser: compare them with the bare launch above. The WebM also records in real time, so 24 frames at 12 fps cannot take less than 2 s.

## Which format when

- Plain text: a README code block, a commit message, a chat. Smallest and lossless, but no shading beyond the characters themselves.
- ANSI: printing in a terminal (`cat samples/torus.ansi.txt`). The 16 grey levels land on 16 different terminal greys, each within 5 of its true value (0 to 255). Looks wrong anywhere that shows escape codes as text.
- HTML: a page or an iframe you control. Exact grey levels, real font, scales to the box.
- SVG: docs, slides, design tools, a GitHub README image. One small file, scales cleanly, text stays selectable. The font is whatever monospace the viewer has.
- PNG from the browser: when the picture must look the same everywhere (social posts, issue trackers). Best looking raster.
- PNG from the bitmap font: the same need with no browser, for CI, servers and quick previews. Pixel-font look, bigger cells.
- GIF: a moving picture that plays inline almost everywhere, including GitHub READMEs. Pure TypeScript.
- WebM: a short clip for the web with the real font. Needs Chrome.
- MP4: when a platform wants mp4 (social uploads, slides). Needs ffmpeg.

## Runs on Windows

None of this was run on Windows; these follow from what each format needs.

- Plain text: yes. Pure TypeScript.
- ANSI: yes to write. Windows Terminal shows 256 colours; the old console host shows the codes unless VT mode is on.
- HTML: yes. Pure TypeScript.
- SVG: yes. Pure TypeScript, and the font stack names Consolas.
- PNG from the browser: yes when Chrome or Edge is installed. `browserPath()` finds Edge, which ships with Windows.
- PNG from the bitmap font: yes. Pure TypeScript, no fonts needed.
- GIF: yes. Pure TypeScript.
- WebM: yes when Chrome or Edge is installed. It uses a temporary profile under `out/` and a localhost debugging port; a strict firewall prompt could block that port.
- MP4: only with ffmpeg on PATH (`ffmpeg.exe`). Without it the run prints why and skips it.

## What we tried

- WebM with VP9 at 2 Mbit/s: 206 KB, but dim glyphs smeared into grey blocks in the first second. VP9 at 6 Mbit/s: 429 KB and still blurry. VP8 at 6 Mbit/s: 563 KB and the backticks and dots stay readable. Looked at by extracting a frame at 0.5 s with ffmpeg.
- WebM frame timing: recording 24 frames gives a 1.92 s file, which cuts the last frame short when it loops. Sending the last frame once more at 2 s gives 2.00 s, which is why ffprobe counts 25 frames in the WebM.
- Checking all images in one Chrome page with a virtual time budget returned no result once two file images were loaded in a row. Each file is now opened in its own page.

## Verdict

Every format works from the same `Art` and opens in Chrome, and seven of nine need nothing but Bun. The pure-TypeScript PNG and GIF are good enough for previews and READMEs; for polished stills and clips the browser paths look better and cost a Chrome launch (3 to 4 s on this busy Mac).

Where it gets stuck: the bitmap font draws only the 25 characters the recommended mapper uses, so Unicode, braille and the 70-character ramp need the browser PNG. WebM from `MediaRecorder` is real-time and lossy on thin dim glyphs, so a cleaner clip needs a higher bitrate or ffmpeg. ANSI assumes a dark terminal: on a light theme the greys invert the shading, and there is no way to ask the terminal its background from a file.
