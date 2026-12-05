# asciikit

Reference look: a tilted torus shaded with ` .:-=+*#`, grey levels on #1c1c1c, a thin diagonal line through it.

## What v0 found (lab/v0-prototype)

- Rendering a 3D scene in code beats the model typing characters: exact and repeatable.
- The look needs one object with a clear silhouette on a dark field. A full-frame photo at 64 columns is unreadable, even after a Vision cutout.
- A point light, not a directional one, or flat faces become one character.
- Look at the screenshot every time: the first heart rendered blank with no error (SDF scaled on z overstepped).

## Phase 1: try many methods (lab/)

Same scene set for all (`lab/scenes.ts`): torus+line (the reference), sphere, cube, heart, a fictional logo letter, a text word, one photo cutout. Each method gets a folder, README with measured timings, and a row in `lab/gallery.html`.

Character mapping:
1. Density ramp (v0), with ramp variants: short ` .:-=+*#`, long 70-char, custom per scene.
2. Shape matching: render each glyph to a small bitmap, pick the glyph whose 2×3 (or 3×4) coverage vector is closest to the cell's samples, with contrast enhancement. Expected to give much sharper edges than density.
3. Edge glyphs: Sobel on depth and normals, `| / - \ _` on silhouettes and creases, density inside.
4. Dithering on the ramp: Floyd–Steinberg and ordered (Bayer).
5. Unicode sets: braille (2×4 dots per cell), blocks `░▒▓█`, half blocks `▀▄` (double vertical resolution). Check how each reads at phone size.

Sources:
6. SDF raymarch (v0).
7. Triangle mesh (OBJ) with a z-buffer rasteriser, for shapes SDF makes hard.
8. 2D vector / SVG and text set in a font, rasterised then mapped.
9. Photo with Vision cutout (v0), plus a depth estimate if macOS gives one.

Look and motion:
10. Colour: grey only, one accent hue, per-character opacity vs colour.
11. Animation: rotation frames played in the browser (and terminal), measure fps at 64×36 and 120×68.
12. Baseline: the model types the art by hand, to prove or disprove that a renderer is needed.

Done for phase 1: gallery.html with every method on every scene, screenshots at 375 and 1280, a short verdict per method in its README, and one recommendation for the skill's method.

## Phase 1 result: the method for the skill

Open `lab/gallery.html`: every method on every scene, the recommendation on top, a verdict per method, the measured time under every picture, then the ceiling experiments 13 to 18. Each folder's README has the details (`bun lab/gallery.ts` then `bun lab/readme-timings.ts` refresh the tables).

**Recommendation: the model writes an SDF scene; Bun raymarches it with a point light and maps each cell to the density ramp ` .:-=+*#` with the tone curve, glyph greys and line pass hill-climbed against the reference (`lab/13-hillclimb`, variant `tone`), in grey on #1c1c1c, with art direction per subject where the default light hides the form (an isometric cube with drawn edges, words seen front-on, a close light for the heart) and photos in half blocks. Shape-matched silhouettes (`lab/02-shape`, `hybrid`) are an option for line-heavy scenes, not the default.**

Why this one:

- The source is code a model writes well. A scene is a few signed distance functions and a light. A model that saw only the scene API (17) wrote six scenes from Thai prompts, every one rendered on the first try, and a blind judge named 4 of 6. Typing the art by hand (12) took 90 to 185 s per scene and cannot repeat or animate it.
- Every scene reads without its label: a fresh model shown the seven cards with no labels named all seven (`lab/13-hillclimb/README.md`, the photo with the least confidence).
- The look matches the reference. After 28 rounds against the reference image (13), a blind judge preferred our torus over the reference (65% sure; it had preferred the reference at round 22). Density with the tuned tone beat shape-matched silhouettes against this look in every try, which is why the default moved from `hybrid` to density.
- It runs everywhere. Raymarch and mapper are plain TypeScript on Bun, the same on Windows, macOS and Linux (`bun test lab/portability.test.ts` guards the lab). A headless Chrome, Edge or Chromium is needed only to measure glyphs and to set text in a font, and Windows always has Edge.
- It is fast enough: <!-- f:fullSolid -->69 to 398<!-- /f --> ms per picture for the six 3D and type scenes at 64 columns and <!-- f:fullPhoto -->1.7<!-- /f --> ms for the photo (`lab/timings.json`, best of 7 runs after 2 warm-ups, each method in its own Bun process, load average in the file).

How far the skill should reach, from 13 to 18:

- Core (phase 2): one subject or a small group, up to about 12 objects at 64 columns or 48 at 120, each object at least about 30 cells (16). Matte and glossy materials; glass only as a highlight and rim (16). Text up to about 12 capitals across at 64 columns (16). Buildings drawn front-on, and arrangements joined into one form, because a house at an angle and a spiral of loose spheres failed the blind test (17).
- Output (phase 2): txt and ANSI for chat and terminals, standalone HTML, SVG, and PNG without a browser for previews; browser PNG, GIF and WebM when the user asks for an image or a clip (18). All of them come from one `Art`.
- Motion (phase 2, optional): rotation frames from the mesh rasteriser, <!-- f:sdfOverMesh -->31<!-- /f --> times faster than the raymarch (<!-- f:mesh64 -->11<!-- /f --> against <!-- f:sdf64 -->348<!-- /f --> ms per torus frame, `lab/11-animation/fps-torus.json`), played as text (11).
- Site (phase 3, not the skill): the WebGL2 renderer draws the same cells live at 60 fps at 240×135 (14), and the hero (15) is ready as a page or a 3 MB loop with a designed reduced-motion frame. Both are pixels on a canvas, so they cannot be the skill's output.
- Tone (19): exposure, contrast, gamma, ambient and light strength as render options in the CLI and the browser, a light-background mode with the ramp inverted, and auto by prefers-color-scheme in exported HTML and SVG. With the same per-scene direction and the photo in half blocks, light mode reads as well as dark (blind: light 7 of 7, dark 6 of 7 where the only miss was the photo, which another judge named on the identical dark picture), so light is a real option; dark stays the default because it is the reference look. Under a moving light the cube takes a gradient (`c4`, motion only) so a face sweeps instead of flipping; stills keep flat faces, which read more clearly as a cube. Four light animations (orbit, breathing, spotlight reveal, follow the pointer) run at 60 fps at 120×68 on both backgrounds and belong to the site with 14 and 15.
- Out of scope: photos in ASCII (unreadable at 64 columns in every mapper; half blocks are the only readable photo mode, 05 and 09), crowds past the limits above, Unicode sets as the default look.

Open points for phase 2: the glyph table is measured from the installed monospace font (Menlo, Consolas or DejaVu Sans Mono), so the skill must ship one measured table per font or measure at first run. The Vision cutout is macOS-only; the portable in-browser cutout replaces it elsewhere and handles plain backgrounds only. The 13 settings that do not transfer (its grazing light, the contour peel) stay per-scene art direction, not defaults.

## Phase 2: skill/ from the winner (SKILL.md, lib, render + screenshot scripts, examples), checked by a fresh agent writing 3 scenes from Thai prompts using only SKILL.md.
## Phase 3: examples + site showcase.
## Phase 4: public release + iso-style zip.

## Status (updated 2026-12-05)
Done: v0 prototype, project created, phase 1 (12 methods plus ceiling experiments 13 to 18 in `lab/`, gallery, recommendation above), the lab runs on Windows, macOS and Linux.
Next: phase 2.
