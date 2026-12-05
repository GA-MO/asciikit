# Draw a prompt as shaded ASCII art

You write one TypeScript file that builds a 3D scene from simple solids. The renderer lights it, frames it and draws it as ASCII art: 64 columns by 36 rows, shaded with ` .:-=+*#%@` in grey on a dark field. You only build the scene. You never place a camera, pick characters or set a background.

At 64 columns only the outline and large differences in brightness survive. A good scene is one subject with a clear silhouette, built from a few big parts.

## Your file

Put it in `lab/17-prompt/scenes/<name>.ts`. It exports two things:

```ts
import { sphere, box, type Scene } from "../api.ts";

export const prompt = "the prompt you were given, copied as is";

export const scene: Scene = {
  parts: [sphere(1), box([1, 1, 1]).at(0, -1.2, 0)],
};
```

`parts` is a list of shapes. They are drawn together, as if joined with `union`. `light` is optional (see Light).

Check it, and look at the picture it prints:

```sh
bun lab/17-prompt/render.ts lab/17-prompt/scenes/<name>.ts
```

It prints the art and writes `lab/17-prompt/out/<name>.txt` and `.html`. A mistake (a negative size, an unsupported letter) stops it with a message that names the function and the argument. Fix what does not read, then render again. A render takes 0.3 to 2 seconds; the first one with text takes a few more.

## Coordinates and units

- x points right, y points up, z points toward the viewer.
- The camera looks straight at the scene from the front (from +z), level with the middle of the scene. It never moves. Turn the subject instead.
- Units are yours. The renderer frames the whole scene so it fills about 88% of the picture, whatever its size. Build the subject about 2 to 4 units tall. Every size must be from 0.001 to 1000.
- The picture is landscape, 1.425 times wider than tall. A wide subject fills it. A tall thin one ends up small; lean it (`rotate(0, 0, -30)`) or accept that.
- Every solid is centred on the origin. Move it with `.at(x, y, z)`.

## Solids

| Call | Shape |
|---|---|
| `sphere(radius)` | ball |
| `ellipsoid([rx, ry, rz])` | stretched ball, radii along x, y, z. Bodies, heads, leaves, eggs |
| `box([width, height, depth], round = 0)` | box, full side lengths. `round` rounds the edges (at most half the smallest side) |
| `cylinder(radius, height, round = 0)` | upright cylinder along y |
| `cone(radius, height, topRadius = 0)` | upright cone, base at the bottom, tip at the top. A `topRadius` makes a cut cone (a bucket, a lamp shade, a tree trunk) |
| `capsule(from, to, radius, endRadius = radius)` | rounded rod between two points `[x, y, z]`. Give `endRadius` to taper it. The best part for legs, arms, necks, tails, horns, beaks and handles |
| `torus(ringRadius, tubeRadius)` | ring lying flat (hole facing up). `.rotate(90, 0, 0)` stands it up facing you |
| `wedge([width, height, depth])` | triangle (base at the bottom, point at the top) pushed out along z. Gable roofs, fins, ears, teeth |
| `pyramid(base, height)` | square pyramid, base at the bottom |
| `text3d(text, { size = 1, depth = 0.3 * size })` | extruded heavy sans-serif letters facing you. `size` is the height of a capital letter |

`text3d` takes at most 12 characters from A-Z, a-z, 0-9, space and `. , ! ? & ' - + : # @ / ( )`. No Thai and no line breaks. Two to six letters read best.

## Combining

| Call | Result |
|---|---|
| `union(a, b, ...)` | all of them. Where parts overlap the art draws an outline, so a head stays separate from its body |
| `smoothUnion(a, b, ..., radius)` | all of them blended into one smooth form, no outline at the seams. `radius` (about 0.1 to 0.3) is how far the blend reaches |
| `subtract(base, cutter, ...)` | `base` with the cutters carved out |
| `intersect(a, b, ...)` | only where all of them overlap |

## Moving, turning, shading

Each method returns a new shape, so you can reuse a part.

| Method | Effect |
|---|---|
| `.at(x, y, z)` | move by x, y, z |
| `.rotate(x, y, z)` | turn by degrees about the x axis, then y, then z |
| `.scale(factor)` | make bigger or smaller, same in every direction |
| `.mirrorX()` | keep the shape and add its mirror image on the other side of x = 0. Make one ear, eye, arm, leg or wing, place it at x > 0, and mirror it |
| `.tone(t)` | surface brightness from 0 (near black) to 1 (white, the default). A tone set inside a group wins over one set on the whole group |

Transforms apply in the order you write them, each about the origin of the world. So build a part at the origin, rotate it, then move it: `cone(0.2, 0.6).rotate(0, 0, -20).at(0.5, 1.2, 0)`.

What the angles do:

| Call | The subject |
|---|---|
| `.rotate(0, 30, 0)` | turns its front 30° toward the right of the picture |
| `.rotate(15, 0, 0)` | tips its top toward you, so you see more of the top |
| `.rotate(0, 0, 30)` | leans it 30° counterclockwise in the picture |

To turn the whole subject, join it and rotate the group: `union(body, head, legs).rotate(10, -25, 0)`.

## Light

One point light, above, to the left and in front. Leave it there. Faces turned up and left are brightest; faces turned down and right go dark. If the prompt asks for another light, set `light` on the scene to `"upper-left"` (the default), `"upper-right"`, `"top"` or `"front"`.

## What reads at 64 columns

These come from test renders at 64 columns.

1. One subject, nothing else. No ground, no background, no scenery around it. Every extra object shrinks the subject.
2. Choose the view that shows the most telling outline:
   - Animals with four legs, fish, birds in flight, cars, planes: from the side, turned 15° to 25° (`rotate(0, -20, 0)`).
   - People, faces, robots: from the front, arms and legs apart from the body.
   - Buildings, furniture, boxes, appliances: three-quarter view, `rotate(15, -30, 0)`.
   - Logos and words: facing you, turned at most 10°.
3. Make parts big. A rod draws as one solid line of characters when its radius is at least 1/30 of the subject's height. Thinner rods fade to faint backticks. A ball must have a radius of at least 1/15 of the subject's height to show as a dot, so eyes, buttons and wheels need that size. Exaggerate like a cartoon: big head, big ears, thick legs.
4. Detail inside the outline shows only three ways: a different tone (black eyes, a dark roof, dark windows), a separate part in a `union` (it gets an outline), or a part that sticks out. Small holes cut with `subtract` disappear; stick dark thin boxes on the surface instead.
5. Tone contrast reads. Use 0 to 0.15 for dark features and leave the rest at 1. Middle tones next to each other blur together.
6. A part under an overhang sits in shadow and turns to dots, like a stem under a wide mushroom cap. Keep important parts out from under others.
7. Parts hidden behind other parts are not drawn. The far legs of an animal in side view vanish behind the near ones, which is fine.
8. Tilt with care. A small tip toward you (10° to 15°) shows the top of an object. More than 20° squashes everything that stands upright.
9. Text: let it stand alone, or raise it in front of a dark backing (`tone(0)`). Letters on a bright plate of the same depth turn to noise. Keep capital letters at least a sixth of the picture's height.

## Examples

A mushroom: smooth union, subtract, tone, a helper function and a small tilt.

```ts
import { box, cylinder, smoothUnion, sphere, subtract, union, type Scene } from "../api.ts";

export const prompt = "เห็ดดอกใหญ่หนึ่งดอก หมวกมีจุดสีเข้ม";

const capRadius = 1.2;
const cap = subtract(sphere(capRadius), box([3, 1.5, 3]).at(0, -0.75, 0)).at(0, 0.5, 0);
const stem = cylinder(0.45, 1.8, 0.12).at(0, -0.4, 0);

const spot = (sideDeg: number, upDeg: number, r: number) => {
  const a = (sideDeg * Math.PI) / 180, b = (upDeg * Math.PI) / 180;
  return sphere(r)
    .at(capRadius * Math.cos(b) * Math.sin(a), 0.5 + capRadius * Math.sin(b), capRadius * Math.cos(b) * Math.cos(a))
    .tone(0.1);
};

const mushroom = union(
  smoothUnion(cap, stem, 0.2),
  spot(-35, 40, 0.24),
  spot(25, 55, 0.2),
  spot(50, 30, 0.18),
  spot(-5, 25, 0.17),
  spot(-65, 15, 0.16),
);

export const scene: Scene = {
  parts: [mushroom.rotate(12, 0, 0)],
};
```

Cherries: one cherry and its tapered stem, mirrored into a pair, and a leaf in a middle tone.

```ts
import { capsule, ellipsoid, sphere, union, type Scene } from "../api.ts";

export const prompt = "เชอร์รี่สองลูกขั้วติดกัน";

const cherry = sphere(0.75).at(0.85, -0.9, 0);
const stem = capsule([0.75, -0.2, 0], [0.05, 1.4, 0], 0.11, 0.07);
const leaf = ellipsoid([0.7, 0.22, 0.35]).rotate(0, 0, 25).at(0.6, 1.5, 0).tone(0.6);

export const scene: Scene = {
  parts: [union(cherry, stem).mirrorX(), leaf],
};
```

A sign: bright letters raised in front of a dark board, facing the viewer.

```ts
import { box, cylinder, text3d, type Scene } from "../api.ts";

export const prompt = "ป้ายร้านเขียนว่า OPEN";

const board = box([3.4, 1.3, 0.2], 0.08).tone(0);
const word = text3d("OPEN", { size: 0.75, depth: 0.4 }).at(0, 0, 0.25);
const post = cylinder(0.12, 1.4).at(0, -1.35, 0);
const foot = box([1, 0.2, 0.6], 0.05).at(0, -2.05, 0);

export const scene: Scene = {
  parts: [board, word, post, foot].map((p) => p.rotate(5, -10, 0)),
};
```
