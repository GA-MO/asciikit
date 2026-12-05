# 15 Landing-page hero

An ASCII animation for the top of a landing page, built on the `14-webgl` renderer. It plays once in, then loops forever:

- Intro (1.9 s). The ring assembles cell by cell. Each cell starts when the light's wave reaches it, from the upper left, with a little jitter. It then climbs the density ramp (`.` then `:` then `-` and up) to its own glyph in 0.32 s, brightening as it goes. So the light paints the object in, and nothing fades.
- Loop (12 s). Ring, sphere, heart, cube, back to the ring. Each shape holds for 2 s and morphs into the next in 1 s, by blending the two signed distance fields with a smootherstep ease. The turning happens inside the morphs: each morph adds half a turn, and each hold drifts only ±0.3 rad, so every shape is shown front-on (or from the back) while it holds. The light drifts on a slow ellipse when the pointer is still and follows the pointer when it moves.
- Clean loop. Spin, morph and light drift are all periodic in 12 s. `timeline.test.ts` checks that the last frame runs into the first with no jump, that no step between frames at 240 Hz is large, and that every hold faces the front.
- Reduced motion. With `prefers-reduced-motion: reduce` (or `?motion=reduce`) it draws one designed frame: the ring at rest in its reference pose, fully assembled. It is a real loop frame (t = 1 s), not a frozen transition. Two screenshots 1.5 s apart were byte-identical.
- No layout shift. The canvas has its aspect ratio in CSS before any script runs. Baton's `metrics()` reported `cls: 0` after 4 s of playing.
- The canvas is `role="img"` with an `aria-label` that says what it shows.

```sh
bun lab/15-hero/build.ts            # writes index.html
bun test lab/15-hero/timeline.test.ts
bun lab/14-webgl/serve.ts           # in another terminal
bun lab/15-hero/record.ts           # captures both clips in real Chrome, encodes, checks, writes clips.json
bun lab/15-hero/record.ts --check-only   # recheck the committed clips without recording
```

## Clips

| clip | length | frames | size |
|---|---:|---:|---:|
| `clips/hero-intro.webm` | 4.0 s | 240 at 60 fps | 1.23 MB |
| `clips/hero-loop.webm` | 12.0 s | 720 at 60 fps | 3.11 MB |

Both are 1273×900, VP9 (`-crf 20`, one keyframe, no alt-ref frames), from the real page in a real Chrome window driven by `baton`.

How they were recorded. My first try was `MediaRecorder` on `canvas.captureStream(60)` in real time. At load average 8 to 9 (other agents were running), it kept only 551 of 721 frames, and `MediaRecorder.start()` stalled the page for about 1 s. So the recorder is now deterministic: the page draws frame i at t = i/60, sends the canvas PNG to `serve.ts`, and FFmpeg encodes exactly 60 fps. A slow machine makes the capture slower (17 s for the loop), never jerky.

How they were checked (`clips.json`):

1. Frame count and rate with `ffprobe -count_frames`: 240 and 720, 60/1.
2. Content, codec-free. While capturing, the page reads back the cell texture and counts the cells whose glyph or grey level changed since the last frame. In the loop, the seam from the last frame to the first changes 285 cells, against 329 just before it and 276 just after. No frame stands out from its neighbours.
3. Pixels, after encoding. FFmpeg's `tblend` difference plus `signalstats` gives the mean change per frame, with the loop played twice so the seam is measured too. No frame is more than 2.5 times both neighbours and 3 times the median, and no frame is frozen in the middle of motion. The seam step is 0.30, between its neighbours 0.32 and 0.25. The largest step (3.79) is the middle of the cube to ring morph, where steps rise and fall smoothly (1.65, 2.91, 3.79, 3.25, 2.14). An earlier encode at a fixed bitrate showed pops at the keyframes and at the seam (1.21 against neighbours of 0.41 and 0.25). The cell count showed the content was smooth there, so the fix was the encoder settings.
4. Contact sheets (`out/intro-sheet.png`, `out/loop-sheet.png`, 4 frames per second) and full-size frames, looked at by eye.

## Good and bad

Good at: a calm, on-brand first screen. It is 24 KB of HTML (10 KB gzip), with no libraries, no assets and no layout shift, and it runs at the display's 60 fps (the renderer numbers are in `14-webgl`). The morph reads as one object changing, not a cut, because the SDF blend keeps a closed surface all the way.

Bad at: the middle of a morph is a blob for about half a second, which is the nature of SDF blending. The heart's smooth-min shape looks lumpy when lit from the side. A live canvas needs WebGL2. Where that is missing, use the clip (3.1 MB) or the still.

Runs on Windows: yes, the page runs in Chrome or Edge (WebGL2 on ANGLE over Direct3D 11). Not tested there. `record.ts` needs `baton` and FFmpeg on PATH; it uses only Bun and `node:path` itself.

## Re-check of the clip figures

The motion check read ffmpeg's `YAVG=9.41e-05` as 9.41, which could have reported false pops. With the parser fixed (`record.ts`, numbers in scientific notation are read in full and an unreadable value stops the run), `bun lab/15-hero/record.ts --check-only` re-measured both committed clips: intro median 0.155 and loop median 0.166 per frame, loop seam 0.30, no pops and no frozen frames, the same as before. So the earlier figures stand. The same run writes `clips/hero-intro-poster.png` (the ring once drawn) and `clips/hero-loop-poster.png`, which the gallery cards show before a video plays; the live card opens with `?intro=skip`, so it shows the ring from the first frame.

## Verdict

As a hero it is ready to use today: live, or as a 3 MB looping clip, with a designed reduced-motion frame. It gets stuck on the same wall as 14. It is pixels on a canvas, so the skill can show it on the site, but cannot hand it to a user as text.
