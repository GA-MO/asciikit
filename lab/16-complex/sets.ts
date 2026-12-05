import type { V } from "../core/vec.ts";
import { KINDS, box, capsule, cylinder, extrude, logoSvg, primitive, smin, sphere, textSvg, thing, torus } from "./shapes.ts";
import { GLASS, GLOSSY, MATTE, type Camera, type Floor, type Material, type Thing, type World } from "./world.ts";

const LIGHT: V = [-3.2, 3.8, -1.8];
const FRONT: V = [-2.6, 3.8, -3.6];
const stage = (x: number, z: number, radius: number): Floor => ({ y: 0, centre: [x, z], radius });
const table = (target: V, dist: number, height: number, zoom = 0.3): Camera => ({
  eye: [target[0], target[1] + height, target[2] - dist],
  target,
  zoom,
});

export function stillLife(): World {
  const bottleBody = capsule([0, 0.36, 0], [0, 0.95, 0], 0.36);
  const bottle = (p: V) => smin(bottleBody(p), cylinder(0.12, 0.42, 0.04)([p[0], p[1] - 1.55, p[2]]), 0.18);
  const bowl = (p: V) => Math.max(Math.abs(Math.hypot(p[0], p[1] - 0.62, p[2]) - 0.62) - 0.05, p[1] - 0.52);
  const pear = (p: V) => smin(sphere(0.3)([p[0], p[1] - 0.3, p[2]]), sphere(0.19)([p[0], p[1] - 0.66, p[2]]), 0.18);
  const stem = capsule([0, 0.82, 0], [0.05, 0.98, 0], 0.025);
  return {
    floor: stage(0.1, 0.4, 1.9),
    light: LIGHT,
    camera: table([0.05, 0.7, 0.25], 4.4, 1.5, 0.27),
    things: [
      thing(bottle, [-0.85, 0, 0.55], 2.1, GLASS, 0.9),
      thing(bowl, [0.55, 0, 0.75], 1.25, MATTE, 0.75),
      thing(sphere(0.24), [0.4, 0.62, 0.75], 0.24, MATTE, 0.95),
      thing(sphere(0.2), [0.75, 0.6, 0.85], 0.2, MATTE, 0.6),
      thing((p) => Math.min(pear(p), stem(p)), [1.15, 0, -0.2], 1.0, MATTE, 0.85),
      thing(box([0.26, 0.26, 0.26], 0.05), [-0.05, 0.26, -0.35], 0.46, GLOSSY, 0.5, 0.5),
      thing(torus(0.24, 0.07), [-0.55, 0.07, -0.55], 0.31, GLOSSY, 0.8),
    ],
  };
}

export function materials(): World {
  const m: [Material, number][] = [[MATTE, 0.9], [GLOSSY, 0.55], [GLASS, 0.9]];
  return {
    floor: stage(0, 0.5, 2.1),
    light: LIGHT,
    camera: table([0, 0.55, 0.3], 5, 1.6, 0.3),
    things: [
      ...m.map(([mat, alb], k) => thing(sphere(0.55), [(k - 1) * 1.35, 0.55, 0.2], 0.55, mat, alb)),
      thing(box([0.13, 0.85, 0.13], 0.04), [1.55, 0.85, 1.25], 0.88, MATTE, 0.9),
    ],
  };
}

export async function logo(): Promise<World> {
  const { svg, px, py } = logoSvg();
  const mark = await extrude("logo", svg, px, py, 3.6, 0.16);
  return {
    floor: stage(0, 0.45, 2.1),
    light: FRONT,
    camera: table([0, mark.height / 2, 0], 5.2, 0.8, 0.27),
    things: [thing(mark.sdf, [0, 0, 0], Math.hypot(mark.width / 2, mark.height, 0.2), MATTE, 0.95, -0.32)],
  };
}

export async function letters(text: string, material: Material = MATTE, floor = false): Promise<World> {
  const { svg, px, py } = textSvg(text);
  const word = await extrude(`text-${text.length}`, svg, px, py, 3.7, Math.min(0.22, 0.9 / text.length + 0.04));
  return {
    floor: floor ? stage(0, 0.45, 2.1) : null,
    light: FRONT,
    camera: table([0, word.height / 2, 0], 5, floor ? 0.8 : 0.6, floor ? 0.27 : 0.3),
    things: [thing(word.sdf, [0, 0, 0], Math.hypot(word.width / 2, word.height, 0.2), material, 0.9, -0.28)],
  };
}

export const RUNGS = [1, 3, 6, 12, 24, 48] as const;
export const TEXT_RUNGS = ["ARC", "SHADOW", "STILL STONES", "LIGHT FALLS ON THE TABLE", "THE LIGHT FALLS ON A TABLE OF ROUND WHITE STONES"] as const;

const LAYOUT: Record<(typeof RUNGS)[number], [number, number]> = { 1: [1, 1], 3: [3, 1], 6: [3, 2], 12: [4, 3], 24: [6, 4], 48: [8, 6] };

export function ladder(n: (typeof RUNGS)[number]): World {
  const [cols, rows] = LAYOUT[n];
  const span = 3.9, gap = span / cols, s = Math.min(0.85, gap * 0.34);
  const things: Thing[] = [];
  for (let k = 0; k < n; k++) {
    const c = k % cols, r = Math.floor(k / cols);
    const kind = KINDS[(k * 5 + r) % KINDS.length]!;
    const prim = primitive(kind, s * (0.85 + 0.3 * (((k * 7) % 5) / 4)));
    const x = (c - (cols - 1) / 2) * gap + (r % 2 ? gap * 0.25 : 0), z = (r - (rows - 1) / 2) * gap * 0.95;
    things.push(thing(prim.sdf, [x, prim.lift, z], prim.radius, MATTE, 0.9, 0.5 + k * 0.7));
  }
  return { floor: stage(0, 0.25, 2.7), light: LIGHT, camera: table([0, s * 0.5, 0.15], 5.4, 2.6, 0.29), things };
}
