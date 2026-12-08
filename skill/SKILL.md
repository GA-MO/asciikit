---
name: asciikit
description: Draw shaded ASCII art of 3D objects (lit and shaded with the ramp ` .:-=+*#%@` in graded grey on a dark or light field) from a short TypeScript scene, and export it as text, ANSI, HTML, SVG or PNG, optionally moving, or as a clip for a web page (`<ascii-art>`) or a terminal player. Knows horses, deer, big cats, birds, people and hands as posable figures. Use for "draw X as ASCII art", "ASCII logo", "shaded text art of a cat" art for a README, a terminal banner or a hero, in whatever language the request is written.
---

# asciikit: shaded ASCII art from a scene

You write one small TypeScript file that builds the subject from simple solids. The kit frames it, lights it with a point light, raymarches it and maps each cell to a character from ` .:-=+*#%@` (` .:-=+*#` under the even lights and on a light field) with a grey for its brightness. You never place a camera, choose characters or draw text by hand: a renderer is exact and repeatable, typed art is neither.

The kit lives next to this file. Call its folder `<skill>` below.

- `lib/scene.ts`: everything a scene file imports (solids, combining, transforms, the figures, `Scene`).
- `lib/meshes/`: two small 3D models the figures `mesh("human")` and `mesh("hand")` draw from (credits in `NOTICE`).
- `scripts/render.ts`: draws scene files and writes txt, ANSI, HTML, SVG and PNG. Prints the art so you see it at once.
- `scripts/check.ts`: draws a scene at its own `cols` (64 when it sets none) and warns about balls and rods too thin to show, letters too small, a subject that is mostly shadow (and says when your own dark tones cause it), an empty picture. It does not measure parts blended with `smoothUnion`, and it does not see one part lost in another's shadow; the screenshot does.
- `scripts/screenshot.ts`: opens an HTML or SVG output in headless Chrome, Edge or Chromium (found on its own on Windows, macOS and Linux; `ASCIIKIT_BROWSER` overrides) and saves `<name>-shot-dark.png` and `<name>-shot-light.png`, the page as a viewer with a dark or a light setting sees it (`--scheme dark` saves `<name>-shot.png`). An SVG gives `<name>-svg-shot-*.png`. The `-shot` names never overwrite the PNG `render.ts` exports.
- `examples/`: 14 finished scenes that between them use nearly every solid, combiner and transform, the figures, point and even light, edges, glow with its halo, glass, gloss, the ground, scene tone, `cols` and `aspect`, and scenes that change over time (table at the end).
- `web/ascii-art.js`: the web player, one file with no dependencies. `bin/asciikit.mjs`: the terminal player. Both play the clip `render.ts --formats json` writes. The pyramid and the photo mode have plain scenes in `tests/scenes/`. Each `prompt` is written the way an art director briefs a picture: subject, view, light, mood. Read the closest one before you write.

Every script runs with Node 22.18 or later (`node <skill>/scripts/render.ts ...`), or Bun (`bun <skill>/scripts/render.ts ...`). On Node 22.6 to 22.17 add `--experimental-strip-types`. Nothing to install. Only `screenshot.ts`, and reading a photo that is not a plain PNG, need a browser.

## Steps

1. Read the request, in Thai or English. If the user gives a picture to draw, go to Photos. Otherwise name the one subject and the one cue that makes it recognisable (a cat: ears and tail; a cup: the handle; a house: the gable roof and the door). A horse, deer, big cat, eagle, swan, person or hand starts from a figure: see Figures. Check it against "What it can and cannot draw" below. If the request is out of scope, say so and offer the nearest thing it can draw.
2. Pick the view and the light from the art direction table.
3. Write the scene file (format below) in the user's project, for example `ascii/<name>.ts`. Copy the prompt as given into `prompt`. The first time, also write `ascii/package.json` containing `{ "type": "module" }`, so Node reads the scene as a module whatever the project's own setting is.
4. Render and read the printed art: `node <skill>/scripts/render.ts ascii/<name>.ts`. Files go to `ascii/out/`.
5. Check: `node <skill>/scripts/check.ts ascii/<name>.ts`. Fix every warning unless you have a reason, then render again.
6. Look at it the way the user will: `node <skill>/scripts/screenshot.ts ascii/out/<name>.html --scheme dark` (`light` when you rendered with `--bg light`), then open the `-shot` PNG it prints. Ask yourself what a stranger who did not see the prompt would call it. If the answer is not the subject, change the view, the sizes or the tones and go back to step 4. A render can succeed and still be blank or unreadable, so never skip this.
7. Deliver: paste the txt in a code block, and name the files written. Say which background they were made for. For a photo, the txt is only a silhouette (`█ ▀ ▄`, no greys): point the user to the HTML, PNG or ANSI file instead.

## The scene file

```ts
import { box, sphere, union, type Scene } from "<relative path to <skill>>/lib/scene.ts";

export const prompt = "the request, copied as is";

export const scene: Scene = {
  parts: [union(sphere(1), box([1, 1, 1]).at(0, -1.2, 0))],
  light: "upper-left",
  edges: false,
  tone: { ambient: 0.12 },
  cols: 96,
  aspect: 1.425,
};
```

- Import with a relative path that ends in `.ts`, with forward slashes, from the scene file to `<skill>/lib/scene.ts` (for example `"../../.claude/skills/asciikit/lib/scene.ts"`). When no relative path exists (on Windows, a project on another drive than the skill), use a file URL: `"file:///C:/Users/me/.claude/skills/asciikit/lib/scene.ts"`. Import from the same skill folder whose `render.ts` you run; a second copy of the kit gives "must be a shape made with this API".
- A scene file may end in `.mts` instead of `.ts`, which Node always reads as a module.
- A helper function that builds a part returns `Shape` (`import { type Shape } from ".../lib/scene.ts"`); 2D outlines for `extrude` are `Vec2[]`, points are `Vec3`.
- `parts` is a list of shapes drawn together; the picture is framed so they fill it. `bleed`, `light`, `edges`, `look`, `fov`, `tone`, `cols` and `aspect` are optional; each keeps a choice with the scene, and a flag given to `render.ts` overrides it.
  - `bleed`: shapes drawn but left out of the framing, so they may run off the edge: a line crossing the frame, a beam. For a floor use `ground()` instead.
  - `look`: `"glyphs"` (the default, ramp characters) or `"blocks"`: half blocks `▀ ▄`, two grey pixels per cell, the smoothest shading the kit draws. Blocks suit one smooth subject that should look like a print (a ring, a planet, a product); they lose the character texture, so keep glyphs for edges, text and anything meant to look typed. Motion stays in glyphs.
  - `fov`: the lens angle in degrees, 15 to 75 (default 33.4). Wider draws near things bigger than far ones: 40 to 50 for a table of objects seen from above, so the front row is larger than the back. Leave it for a single object.
  - `tone`: any of `exposure`, `contrast`, `gamma`, `ambient`, `key`, `floor`, `rim` (ranges under Output). `rim` is a light from behind that draws a bright edge round the silhouette; use 0.6 to 1 for glossy or dark subjects, which otherwise sink into the dark field, and up to 1.4 for a glossy figure (see Figures).
  - `cols`: the width the picture is made for, 16 to 320 (default 64). More columns show more detail but draw each character smaller; a hero picture with parts like windows and seams wants 90 to 150.
  - `aspect`: the frame's width over its height, 0.5 to 3 (default 1.425, landscape). Pick it from the subject: about 0.6 to 0.8 for a standing rocket or a figure, 1 to 1.2 for a cube, 1.7 to 2.2 for a whale or a ringed planet, so the subject fills 70 to 85% of the frame.
- A mistake (a negative size, a character `text3d` does not have, a misspelt key) stops the render with a message that names the function, the argument and the value. Fix it and render again.
- A photo is a different scene: `export const scene: Scene = { photo: "pear.png" }`, or no scene at all: pass the picture to `render.ts`. See Photos.

## Coordinates and units

- x points right, y points up, z points toward the viewer.
- The camera looks straight at the scene from the front, level with its middle, and never moves. Turn the subject instead.
- Units are yours. The renderer frames the whole scene to fill about 88% of the picture, so `sphere(0.01)` and `sphere(500)` draw the same picture. Build the subject 2 to 4 units tall. Every size must be from 0.001 to 1000.
- The picture is landscape, 1.425 times wider than tall. A wide subject fills it. A tall thin one comes out narrow; that is fine, or lean it a little.
- Every solid is centred on the origin. Move it with `.at(x, y, z)`.

## Solids

| Call | Shape |
|---|---|
| `sphere(radius)` | ball |
| `ellipsoid([rx, ry, rz])` | stretched ball. Bodies, heads, leaves, eggs |
| `box([width, height, depth], round = 0)` | box with full side lengths; `round` rounds the edges, at most half the smallest side |
| `cylinder(radius, height, round = 0)` | upright cylinder along y |
| `cone(radius, height, topRadius = 0)` | upright cone, base at the bottom. A `topRadius` makes a cut cone (bucket, lamp shade, trunk) |
| `capsule(from, to, radius, endRadius = radius)` | rounded rod between two points `[x, y, z]`, tapered with `endRadius`. Legs, arms, necks, tails, horns, handles, stems |
| `torus(ringRadius, tubeRadius)` | ring lying flat, hole facing up. `.rotate(90, 0, 0)` stands it up facing you |
| `wedge([width, height, depth])` | triangle (point at the top) pushed out along z. Gable roofs, fins, ears |
| `pyramid(base, height)` | square pyramid |
| `ogive(radius, height)` | upright pointed arch of revolution, base at the bottom: a bullet or a rocket nose |
| `hull(points)` | the tightest solid with flat faces around 4 to 64 corners `[[x, y, z], ...]`, with a sharp ridge where two faces meet. Faceted sculpture: build a limb as the hull of two small rings of 4 to 6 corners, a body as the hull of three rings along its length; repeated corners are dropped, corners inside are ignored |
| `extrude(points, depth)` | any flat outline `[[x, y], ...]` (3 to 64 corners, in order, not crossing itself) pushed out along z. Logos, arrows, stars, signs. Cut holes with `subtract` |
| `ground(radius)` | a floor: a flat disc at y = 0 that fades out toward its edge and catches the subject's shadow. Stand the subject on it (its bottom at y = 0) inside the same `union`, then tip the group 12 to 18° toward you so the floor shows. The frame fits the subject alone; the floor runs off the edges. On the dark field it is a dim field of dots, on paper it stays blank with the shadow in thin `. : -` |
| `text3d(text, { size = 1, depth = 0.3 * size, weight = 0.12 })` | heavy square-cut letters facing you, `size` = capital height, `weight` = half the stroke width as a share of it (0.05 to 0.16). Keep 0.12 for lowercase and at 64 columns; for capitals at 96 columns or more use 0.08, so the counters of A, R and O stay open. At most 12 characters from A to Z, a to z, 0 to 9, space and `. , ! ? - + : ' / ( ) #` |

`text3d` has no Thai and no accents: if the user asks for Thai lettering, say the 3D letters are Latin only and offer the word in Latin letters or a picture of what it means. Bold lowercase reads well; light the word with `"front-flat"`.

## Combining, moving, shading

| Call | Result |
|---|---|
| `union(a, b, ...)` | all of them |
| `smoothUnion(a, b, ..., radius)` | blended into one smooth form; `radius` about 0.1 to 0.3 |
| `subtract(base, cutter, ...)` | `base` with the cutters carved out |
| `intersect(a, b, ...)` | only where all overlap |
| `.at(x, y, z)` | move |
| `.rotate(x, y, z)` | turn by degrees about x, then y, then z, about the world origin |
| `.scale(f)` | grow or shrink evenly |
| `.mirrorX()` | add the mirror image across x = 0. Make one ear, eye, leg or wing at x > 0 and mirror it |
| `.tone(t)` | surface brightness, 0 (near black) to 1 (white, the default). An inner tone wins over an outer one |
| `.glass()` | clear glass: a bright rim and highlight round a dim inside on the dark field, with what stands behind it seen through, bent; a fine outline on paper, and a lighter shadow. Put it on the finished shape (`intersect(a, b).glass()`), not on one piece inside a combiner |
| `.gloss()` | polished: a sharp highlight and a mirror of the light from above and of the parts beside it. A glossy ball next to a matte one reads as a different material. Combine with `.tone()` for black lacquer or chrome |
| `.emit(t)` | the part is lit from inside at brightness 0 to 1 and ignores the light, with no halo: a flame core, a plume, a contrail |
| `.glow(t)` | the part shines on its own, 0 to 1, whatever the light, and haloes the empty field around it with faint `. : -`. Thin lines, neon, exhaust, screens, a lit window. On `--bg light` a glowing part is inked densely, so it still reads |

Transforms apply in the order written, each about the world origin: build a part at the origin, rotate it, then move it. `.rotate(0, 30, 0)` turns the front toward the right of the picture, `.rotate(15, 0, 0)` tips the top toward you, `.rotate(0, 0, 30)` leans it counterclockwise. To turn the whole subject, join it and rotate the group: `union(body, head, legs).rotate(10, -25, 0)`. For an isometric box: `.rotate(0, 45, 0).rotate(35.26, 0, 0)`.

## Figures: animals, people and hands

A horse, a person or a hand built from loose capsules reads as a toy, a dancer or a gourd to a stranger. For these subjects start from a figure the kit knows, posed by its joints, then add to it.

| Subject | Call | Poses |
|---|---|---|
| a person running or walking | `mesh("human", { pose, phase, view })` | `run`, `walk` |
| a person standing, waving, cheering, thinking | `human({ pose, phase, build, joints, view })` | `stand`, `contrapposto`, `walk`, `run`, `wave`, `victory`, `think`; `build`: `athletic`, `slender`, `heavy` |
| a hand open, in a fist, pointing, or closing from one to another | `mesh("hand", { pose, to, t, view })` | `open`, `fist`, `point` |
| a hand waving, a peace sign, thumbs up, counting | `hand({ pose, to, t, forearm, joints })` | `open`, `wave`, `point`, `one` to `five`, `peace`, `thumbsUp`, `fist` |
| a horse, deer or big cat, and animals close to them | `quadruped(species, { pose, phase, joints, view, antlers })` with `"horse"`, `"deer"`, `"bigcat"` | `stand`, `walk`, `trot`, `gallop`, `leap`, `rear`, `graze` |
| an eagle or a swan | `bird(kind, { pose, phase, joints, view })` with `"eagle"`, `"swan"` | `perch`, `fly`, `glide` |
| anything else | solids | |

Which to use:

- A **mesh** is a real model, so it wins where the subject has one: ten blind judges per picture named the mesh fist 10 of 10 and the rig fist 0 of 10 (they saw a foot), and named the mesh runner 10 of 10. Use `human()` or `hand()` (a **rig**, built from rounded parts) only for a pose the mesh does not have.
- Animals have no mesh: their **rigs** read. The galloping horse and the standing stag were named 10 of 10.
- For a dog or wolf start from `"bigcat"`, for a goat, antelope or moose from `"deer"`, for a donkey, zebra or bull from `"horse"`, and change it with `on()`, `at()` and `joints`.
- Anything else (a fish, a whale, a fox, a robot) is built from **solids**; see the art direction table.

Every call returns a figure:

- `body`: the shape. Put it in `parts` and use it like any shape: `.tone()`, `.gloss()`, `.rotate()`, `union()` with props.
- `at(joint, offset?)`: a point on a joint in scene units. `offset` is in the joint's own axes, which turn with the bone, so nudge it a few hundredths at a time and look; to lift a point straight up in the scene, add to the returned `[x, y, z]` instead. Run a `capsule` between two of them for a mane, a tail, reins or a rope.
- `on(joint, shape)`: moves a shape built around the origin onto the joint, turned with it: horns, a hat, a sword in a hand.
- `joints`: the joint names, below. A wrong name in `at` or `on`, or a wrong key in the `joints: { ... }` option (angles in degrees, for example `{ neck: 10, "frontLeft.shoulder": 30 }`), is refused with the real ones listed; an angle out of its range is refused with the range and what the angle means.
- `antlers` (deer only): 0 (a doe) to 1 (a full crown, the default).

| Figure | Joints for `at` and `on` (left and right as `Left`/`Right` or `frontLeft.`, `hindRight.` ...) |
|---|---|
| `quadruped` | `head`, `nose`, `neck`, `neck2`, `chest`, `body`, `pelvis`, `tail`, `tail2`, `tail3`, `tailTip`; each leg `<leg>.shoulder` or `.hip`, `.elbow` or `.knee`, `.wrist` or `.hock`, `.fetlock`, `.hoof` with `<leg>` = `frontLeft`, `frontRight`, `hindLeft`, `hindRight` |
| `bird` | `head`, `beak`, `neck`, `neck2`, `body`, `tail`, `tailTip`, `shoulderLeft`, `wristLeft`, `wingTipLeft`, `kneeLeft`, `toeLeft` and their `Right` twins |
| `human` | `head`, `crown`, `neck`, `chest`, `spine`, `pelvis`, `shoulderLeft`, `elbowLeft`, `wristLeft`, `fingersLeft`, `hipLeft`, `kneeLeft`, `ankleLeft`, `toeLeft` and their `Right` twins |
| `hand` | `wrist`, `elbow`, `thumb.tip`, and `<finger>.mcp`, `.pip`, `.dip`, `.tip` for `index`, `middle`, `ring`, `little` |
| `mesh("human")` | `Head`, `Neck`, `Spine2`, `Hips`, `LeftHand`, `RightHand`, `LeftForeArm`, `LeftFoot`, `RightFoot`, `LeftToeBase` and the rest of the model's bones |
| `mesh("hand")` | `HandMain`, `ThumbTop`, `IndexF_tip`, `MiddleF_tip`, `RingF_tip`, `PinkyF_tip` and the knuckles between them |

`phase` (0 to 1) moves through a cycle (`walk`, `trot`, `gallop`, `run`); a still pose has none. `t` (0 to 1) moves a hand from `pose` to the pose in `to`, each finger in turn. For motion, make `scene` a function of time and drive them from it: `quadruped("horse", { pose: "gallop", phase: 2 * t })` gallops two strides per loop, and `mesh("hand", { pose: "open", to: "fist", t })` closes the hand once.

### The view

The camera never moves, so a figure has a `view: { yaw, pitch }` in degrees: `yaw` turns it about the vertical, a positive `pitch` looks down on it. Each figure refuses the angles where its silhouette stops reading and says why, so pick inside these:

| Figure | With no `view` | `yaw` that reads | `pitch` that reads | Read 10 of 10 at |
|---|---|---|---|---|
| `quadruped` | side-on, head on the left | -45 to 45 | -10 to 35 | `{ yaw: -15, pitch: 4 }` galloping, `{ yaw: -30, pitch: 6 }` standing |
| `bird` | side-on, head on the left | -60 to 60 | -40 to 35 | |
| `human` | facing you | any | -15 to 30 | |
| `mesh("human")` | from the side (`yaw: -80`, kept when a `view` gives only `pitch`), heading left | 30 to 150 either way | -15 to 30 | the default |
| `mesh("hand")` | palm toward you, fingers up | -60 to 60 | -40 to 40 | `{ yaw: -15 }` as a fist |

Turn an animal 15 to 30° so the near legs separate from the far ones; head-on or from behind its legs stack into one post. A person walking or running needs the side view: seen within 30° of head-on the legs and arms stack in front of the body.

### Light and material on a figure

- Keep `"upper-left"`. Under `"side"` with `floor` a mesh fist lost its knuckles and read as a flat foot; for drama raise `contrast` (1.2 to 1.3) and `rim` instead.
- Matte (the default): `rim` 0.8 to 0.9, `ambient` about 0.14.
- Chrome, polished metal, lacquer: `.gloss()` on the whole figure with its tone at 1, and `rim` 1.2 to 1.4 (with `gamma` about 1.3), because a gloss surface mirrors the dark field and the legs sink into it at the matte settings. Parts toned darker than about 0.6 (a mane, a tail) vanish on a gloss figure; keep them at 0.6 to 0.8.
- `mesh("hand")` ends at the wrist, which reads as raised when the frame is tall (`aspect` 0.85). For a forearm in the picture use `hand({ pose, forearm })`.

### The frame

Fit `aspect` to the figure's outline: about 1.5 for a galloping horse, 1 to 1.1 for a standing deer, 0.85 for a runner or a fist, 0.8 for a hand with its forearm. Draw a figure at 110 to 120 columns: the panel pictures were drawn at 120. A figure alone, no ground, no props, reads best; add one prop with `on()` when the prompt asks for it.

A mesh takes 0.3 to 0.5 s more per frame (it is turned into a solid the raymarcher reads). The hand model is CC BY 3.0: a picture drawn from `mesh("hand")` is an adaptation, so where the user publishes it, credit "Rigged Hand" by J-Toastie, CC BY 3.0 (`NOTICE` has the full line). The person model is CC0 and needs no credit.

## Light and edges

`light` picks one of these. `faces`, `front-flat` and `close` are the lighting the lab tuned for the cube, the word and the heart.

| `light` | What it does | Use for |
|---|---|---|
| `"upper-left"` (default) | point light above, left and in front; highlight and soft shadows | round and organic things: balls, animals, people, fruit, cups, rings |
| `"upper-right"`, `"top"`, `"front"` | the same light moved | when the prompt names the light, or the telling side faces right |
| `"faces"` | even light from the upper left, no highlight: every flat face one tone, top brightest, left middle, right darkest | boxes, cubes, buildings, furniture, appliances, anything with flat faces |
| `"front-flat"` | even light from almost the front, no highlight: every face toward you bright | words and lettering, flat logos, signs |
| `"close"` | a close light above with a broad highlight | puffy single forms: a heart, a pillow, a cushion, a blob |
| `"side"` | a key light low from the left: one side bright, the far side falls into deep shadow | drama: a hero object, a rocket, a planet. Add `floor` (about 0.06) so the shadow side opens into the field |

`edges: true` darkens the cells where two flat faces meet, so the corners of a box show as lines. Use it with `"faces"` for boxy subjects.

## Art direction by subject

| Subject | View | Light | Notes |
|---|---|---|---|
| A horse, deer, big cat, bird, person or hand | the figure's own `view` (see Figures) | upper-left, `rim` 0.8 to 0.9 | start from the figure, never from capsules |
| Other animals and organic subjects meant to impress (a hero, a sculpture) | three-quarter: head on the left, then `rotate(0, -30, 0)` | upper-left with `edges: true` and `rim` 0.8, or side with `floor` | carve them as faceted sculpture from `hull` pieces, not tubes and eggs: a capsule-and-ellipsoid animal reads as a toy. Each mass (chest, haunch, neck, head) is the hull of two or three rings of 5 or 6 corners, each leg segment the hull of two small rings, so every face takes its own tone. Keep the body matte; put `.gloss()` on accents (antlers, horns, hooves), since a gloss surface mirrors the dark field and flattens the facets. Lean the subject into a pose with depth (three-quarter, a lifted leg); a flat side-on silhouette of an even mass read as a toy to blind judges. See `stag.ts` |
| Fish, other animals, cars, planes | side view: build it with the head on the left (x < 0), then `rotate(0, -20, 0)`, which turns the near flank toward the light | upper-left | legs apart, thick; head big. Head on the right puts the head or the flank in shadow, whichever light you pick |
| Faces, robots | front | upper-left | arms and legs apart from the body; a raised arm reads as waving |
| Buildings | front-on, turned at most 15° (`rotate(6, -12, 0)`) | faces | dark door and windows (`tone(0)`) on the front face; a house seen at an angle turned into a dome in the lab |
| Boxes, cubes | isometric (`rotate(0, 45, 0).rotate(35.26, 0, 0)`) | faces, `edges: true` | |
| Furniture, appliances | three-quarter with the front turned toward the left, where `"faces"` lights it: turn 30 to 45°, tip only 10 to 15° (`rotate(0, -40, 0).rotate(12, 0, 0)`) so tall parts are not squashed | faces, `edges: true` | a front turned right lands on the darkest face |
| Round things (fruit, cups, balls) | front, tipped 10 to 15° to show the top | upper-left | |
| Hearts, cushions | face-on | close | |
| Words, logos, signs | facing you, turned at most 15° | front-flat | letters stand alone, or raise them in front of a dark backing (`tone(0)`) |
| Arrangements (spirals, rows, orbits) | the view that shows the path | upper-left | join the pieces into one form (`smoothUnion`, or a tube along the path); loose small balls read as scattered blobs |
| Lines, beams | | | `.glow(0.5)` keeps a thin line even along its whole length |
| Still life, products on a table | camera a little above: build on `ground(r)` and tip the group 12 to 18° (`union(..., ground(3)).rotate(16, -8, 0)`) | upper-left | a few objects spaced apart so each casts its own shadow; a wide frame (`aspect` about 1.9) |

## What reads

These come from renders at 64 columns.

1. One subject, nothing else. No background. Every extra object shrinks the subject. A floor only when the prompt asks for one (a still life, a product shot), and then as `ground()`: a box or slab as the floor is framed with the subject and, toned dark to look right on the dark field, prints as a solid block of ink on paper.
2. Detail inside the outline shows three ways only: a different tone (black eyes, a dark roof, dark windows), a part that sticks out, or a separate part with a different tone. Small holes cut with `subtract` disappear; put dark thin boxes on the surface instead. Give a patch its own tone by building it as its own piece (panels, stripes that stand out a little; for alternating panels on a dome, `intersect` a slightly larger dome with a box rotated to each panel's angle); a thin toned copy laid over another part did not show in a test.
3. Tone contrast reads; middle tones next to each other blur. Use 0 to 0.2 for dark features and leave the rest at 1. Stripes or panels in alternating tones on a round form (an umbrella, a striped ball) vanish on its shaded side under a side light; light it from `"top"` with more `ambient`, and give the handle or stem that tells it apart from a mushroom real length.
4. A ball needs a radius of about 1/15 of the subject's height to show as a dot (1/20 at the least). A rod stays a line down to a radius of about 1/60 of the height. Both limits are for 64 columns and shrink in proportion with more columns (1/20 becomes 1/42 at 135). `check.ts` measures both at the scene's own columns and names the part.
5. A part under an overhang sits in shadow and turns to dots, like a stem under a wide mushroom cap or an umbrella's shaft. Keep important parts out from under others, or `.glow(0.5)` them.
6. A flat part on the near side (an ear, a wing, a shield) hides what sits behind it, such as an eye: move one of them. Parts behind or inside other parts are not drawn. The far legs of an animal in side view vanish; that is fine. An eye placed inside the head never shows: let it stick out of the surface, toward you (positive z) and well inside the outline, about 0.7 of the head's radius from its centre; on the outline it reads as a notch. `check.ts` does not see buried parts.
7. Tilt with care: 10 to 15° shows the top of an object; more than 20° squashes what stands upright.
8. Capitals in `text3d` must be at least a sixth of the subject's height.

## What it can and cannot draw

Found by test renders and blind tests in the lab:

- One subject or a small group: up to about 12 objects at 64 columns, or 48 at 120 (`--cols 120`), each object at least about 30 cells.
- Matte, glossy (`.gloss()`) and glass (`.glass()`) surfaces. Glass shows what is behind it, bent, but faintly: it reads as a rim and a highlight first.
- Text: up to about 12 capitals across at 64 columns.
- Buildings front-on, and arrangements joined into one form.
- Photos only in half blocks (below). A photo as ASCII characters was unreadable at 64 columns in every mapper the lab tried.
- Not: crowds or scenes past the limits above, landscapes and rooms, Thai lettering in 3D, a particular real person's likeness. Offer the nearest thing it can draw.

## Photos

A photo is drawn in half blocks (`▀ ▄`), two grey pixels per cell, the only photo mode that read in the lab. Only draw pictures the user owns or made; never fetch other people's photos.

Two ways in:

- Pass the picture itself: `node <skill>/scripts/render.ts ~/Pictures/pear.jpg --bg auto`. The shell takes care of spaces, Thai names and Windows paths, `~` means the home folder, and the frame takes the picture's own shape. Files go to `out/` next to the picture unless you give `--out`.
- Or write a scene, to keep settings with it: `export const scene: Scene = { photo: "pear.png", cols: 96 }`. The path is relative to the scene file, starts with `~/`, or is absolute with forward slashes (`"C:/Users/me/Pictures/pear.png"`): inside a TS string a backslash starts an escape, so `"C:\Users\..."` breaks.

It reads PNG, JPEG, WebP, GIF, BMP and AVIF of any size: a 4032×3024 JPEG of 4.8 MB took 0.9 to 2.9 s with Node or Bun on an Apple M4, depending on what else the machine was doing (`render.ts` end to end, four runs). A plain PNG needs no browser; every other picture, and a PNG the kit's own reader refuses (interlaced, 1-bit), goes through the browser `screenshot.ts` uses, shrunk to 1024 pixels on its long side, the size the kit works at anyway. HEIC (the iPhone default), TIFF, PSD and camera RAW are refused with a message: ask the user to export a JPEG or PNG.

What comes out well, from test renders of pictures we made:

- One subject on a plain background (a wall, a paper sweep, a table top in one colour), or a PNG with a transparent background. The kit cuts away the colour that runs along the border and frames what is left, so the subject fills the picture however small it was in the photo.
- A subject with a bright side and a shadow side. The kit does not relight a photo: the greys are the picture's own brightness, 16 steps of it.

What comes out badly:

- A busy background (a room, a street, foliage, a pattern): nothing is cut away, the whole frame is drawn and the subject is a patch in the middle. Crop to the subject or cut it out to a transparent PNG first.
- Colour alone: the picture is read as brightness, so a red apple on a green leaf of the same brightness merges into one grey.

The lights, `--ambient` and `--key` do not change a photo; `--exposure`, `--contrast`, `--gamma`, `--bg` and `--cols` do. For a photo the txt is only a silhouette (`█ ▀ ▄`): show the HTML, PNG or ANSI file.

## Output

`node <skill>/scripts/render.ts <scene.ts | folder> [more ...] [options]`

| Option | Values | Default |
|---|---|---|
| `--bg` | `dark` (grey on #1c1c1c, the reference look), `light` (ink on cream, the ramp turned round so a lit face gets sparse marks), `auto` | dark |
| `--formats` | any of `txt,ansi,html,svg,png,json` | all but `json` |
| `--cols` | 16 to 320 | the scene's `cols`, else 64 |
| `--out` | folder | `out/` next to the scene |
| `--exposure` | -3 to 3 stops | 0 |
| `--contrast` | 0.25 to 4 | 1 |
| `--gamma` | 0.25 to 4, above 1 lifts the midtones | 1 |
| `--ambient` | 0 to 1, light in the shadows | 0.06 |
| `--key` | 0 to 4, strength of the main light | 1 |
| `--floor` | 0 to 0.6: on the dark field, surface cells darker than this stay blank | 0 |
| `--rim` | 0 to 2, a rim light from behind: a bright edge round the silhouette, so glossy and dark surfaces do not sink into the dark field | 0 |
| `--motion` | also write `<name>-motion.html`: one full turn, played as text frames at 12 fps (still for reduced motion). A photo cannot turn and is skipped with a note | off |
| `--frames` | 4 to 120 frames per turn | 24 |
| `--play` | play the turn in a terminal, for a person watching it. Never run it from a tool call: it prints about 100 KB of escape codes | off |

The tone flags override the scene's own `tone`.

- `txt`: the characters only. For chat, a README code block or a commit. Made for the background it names: dark art on a light page reads as a negative, so use `--bg light` for light pages.
- `ansi` (`.ansi.txt`): the same text with 256-colour greys, for `cat` in a terminal.
- `html`: one standalone page, real monospace font, exact greys, scales to its box. With `--bg auto` it follows the viewer's light or dark setting.
- `svg`: one small vector file with selectable text, for docs and slides. `--bg auto` works here too.
- `png`: drawn with the kit's own bitmap font, no browser needed. Pixel-font look.
- With `--bg auto`, txt, ansi and png come in pairs: `<name>-dark.*` and `<name>-light.*`.
- On `--bg light` the picture is printed, not inverted: `ground()` stays blank paper with its shadow in thin `. : -`, and glass prints as a fine outline instead of a dark lump.

### On a web page

`node <skill>/scripts/render.ts ascii/horse.ts --formats json --motion --bg auto` writes `horse.json`, a clip with every frame for the dark and the light field, and copies the player `ascii-art.js` next to it (12 KB, 4.3 KB gzip, no dependencies). Copy both beside the page:

```html
<script type="module" src="ascii-art.js"></script>
<ascii-art src="horse.json"></ascii-art>
```

The element fills the width of its box and keeps the picture's shape. It plays only while it is on screen, shows the first frame to a viewer who asks for reduced motion, and follows the viewer's light or dark setting; `theme="dark"` or `theme="light"` fixes one, and `transparent` drops the field colour so the page shows through. A missing or broken `src` shows the reason in the box and in the console. Without `--motion` the clip is one still frame. Size: the horse at 110 columns, 24 frames, both fields, is 695 KB, 46 KB gzip (servers send JSON gzipped); one field (`--bg dark`) or fewer `--frames` halves it.

### In a terminal

`node <skill>/bin/asciikit.mjs ascii/horse.ts` draws the scene and plays it (its change over time, or a turn); give it `ascii/out/horse.json` to play a clip, or a folder to play every clip in it. `--light` for a terminal with a light background, `--seconds 5` to stop (otherwise Ctrl-C), `--cols` and `--frames` for a scene. Node 22.18 or later, or Bun. Once the user has the `asciikit` package from npm, `npx asciikit ascii/horse.ts` is the same player; never tell them to run `npx asciikit` before checking `npm view asciikit` names this project (repository GA-MO/asciikit). Give the user the command rather than running it from a tool call: off a terminal it prints only the first frame.

A still takes 0.04 to 1.8 s at 64 columns, longest for text; the examples at 90 to 150 columns take 2 to 12 s, and 24 motion frames take 0.5 to 5.5 s more (measured on an Apple M4, Node and Bun, with other work on the machine; the README has the table). A scene with many parts on a busy machine takes longer: an 11-part elephant took 7 s with the load average at 45. Wait for it. Motion uses a mesh made from the scene, so it has no cast shadows and leaves `ground()` out; stills have both.

## Examples

Render all of them: `node <skill>/scripts/render.ts <skill>/examples --out <somewhere>`. Add `--motion` to see one turn. A scene whose `scene` is a function of time plays that change instead of turning.

| File | What it shows how to do |
|---|---|
| `rocket.ts` | the main example, in a portrait frame (`aspect: 0.62`, `cols: 90`). A hull from `cylinder` and `ellipsoid` blended with `smoothUnion`, a `cone` nose, dark seam rings, a `torus` porthole with dark glass and a glowing rim, `extrude`d fins placed once and `mirrorX`ed, a tapered `capsule` flame that `glow`s and haloes, `light: "side"` with `floor` |
| `planet.ts` | cloud bands made with `intersect` (a slab cut from a slightly larger sphere), a thin ring split by a gap, cut from `cylinder`s with `subtract`, a wide frame |
| `whale.ts` | an animal head-left in side view: an organic body from `smoothUnion`, a `wedge` hump, flukes from `extrude`, a knobbed fin, throat pleats and a mouth line by tone, `light: "top"` |
| `neon.ts` | `text3d` lettering that glows inside a rounded border built from capsules, with its halo; on the light field the tubes ink dark. `light: "front-flat"` |
| `still-life.ts` | `ground()` under a cube, a `glass()` ball, a dark `gloss()` egg and a column, tipped to look down on the floor; on paper the floor stays blank and the glass prints as an outline |
| `die.ts` | `light: "faces"` and `edges: true` on a cube, pips cut with `subtract` and darkened by the cutter's `tone`, `scale`, `floor` so the holes open to black |
| `steel-ship.ts` | a polished steel ship lifting off in a tall frame: a `gloss()` hull with a bright edge and a shadow side, dark seam rings, `extrude`d flaps, engine bells and a `glow`ing plume, `light: "side"` |
| `dagger.ts` | a product hero in a wide frame: a double-edged blade from `intersect`, a crossguard, a ribbed grip and a pommel, all `gloss()`, with the highlight running down the ridge |
| `stag.ts` | the `quadruped("deer")` figure with a front leg lifted by `joints`, its own `gloss()` antlers of `hull` tines put on the head with `on()`, growing and shrinking over time, `rim` from the tone |
| `horse.ts` | `quadruped("horse", { pose: "gallop", phase })` circling on the spot, a mane and tail of capsules run between `at()` points, toned darker |
| `hand.ts` | the `mesh("hand")` model closing from open to a fist and opening again with `to` and `t`, in a tall frame |
| `launch.ts` | an `ogive` nose, four swept fins, a plume of `emit`ting cones with shock diamonds, and a contrail in `bleed` running out of the frame |
| `fox.ts` | an animal facing three-quarter: ears, a long muzzle, a pale chest and a bushy tail, each its own `tone`, `light: "upper-left"` |
| `morph.ts` | `scene` is a function of time: `blend()` melts a ball into a ring into a rounded cube and back, so `--motion` plays the change instead of a turn |
