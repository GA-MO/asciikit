import { readFileSync } from "node:fs";
import { clipLength, mul4, readGlb, sampleClip, triangles, worldMatrices, type Gltf, type M4, type Quat, type Trs } from "./gltf.ts";
import { applyM, eulerOf, fail, isRecord, phaseOf, pick, viewOf, type M3, type Rig, type ViewRule, type View } from "./rig.ts";
import { Shape, type Vec3 } from "./scene.ts";
import { voxelize, type Grid3 } from "./voxel.ts";

export const MESHES = ["human", "hand"] as const;
export type MeshName = (typeof MESHES)[number];
export const HUMAN_MOTIONS = ["run", "walk"] as const;
export type HumanMotion = (typeof HUMAN_MOTIONS)[number];
export const HAND_SHAPES = ["open", "fist", "point"] as const;
export type HandShape = (typeof HAND_SHAPES)[number];

export type HumanMeshOptions = { pose?: HumanMotion; phase?: number; view?: View };
export type HandMeshOptions = { pose?: HandShape; to?: HandShape; t?: number; view?: View };

const DIGITS = ["Thumb", "Index", "Middle", "Ring", "Pinky"] as const;
type Digit = (typeof DIGITS)[number];
const BONES: Record<Digit, readonly string[]> = {
  Thumb: ["ThumbRoot", "ThumbMiddle", "ThumbTop"],
  Index: ["IndexRoot", "IndexF_lower", "IndexF_middle", "IndexF_tip"],
  Middle: ["MiddleRoot", "MiddleF_lower", "MiddleF_middle", "MiddleF_tip"],
  Ring: ["RingRoot", "RingF_lower", "RingF_middle", "RingF_tip"],
  Pinky: ["PinkyRoot", "PinkyF_lower", "PinkyF_middle", "PinkyF_tip"],
};
const FLEX: Record<Digit, readonly number[]> = {
  Thumb: [34, 22, 46],
  Index: [6, 84, 96, 64],
  Middle: [4, 88, 100, 66],
  Ring: [9, 90, 98, 65],
  Pinky: [10, 92, 92, 61],
};
const LEAD: Record<Digit, number> = { Pinky: 0, Ring: 0.1, Middle: 0.2, Index: 0.3, Thumb: 0.36 };
const SPAN = 1 - LEAD.Thumb;
const SHAPE: Record<HandShape, Record<Digit, number>> = {
  open: { Thumb: 0.04, Index: 0.04, Middle: 0.06, Ring: 0.08, Pinky: 0.1 },
  fist: { Thumb: 1, Index: 1, Middle: 1, Ring: 1, Pinky: 1 },
  point: { Thumb: 1, Index: 0.02, Middle: 1, Ring: 1, Pinky: 1 },
};
const CYCLE_VIEW: ViewRule = { yaw: [30, 150], pitch: [-15, 30], why: "a walker or runner seen within 30° of head-on hides the stride: the legs and arms stack in front of the body" };
const STRIDE_SIDE: View = { yaw: -80 };
const HAND_VIEW: ViewRule = { yaw: [0, 60], pitch: [-40, 40], why: "past that the hand turns edge-on and the fingers line up behind each other" };

export const CREDITS: Record<MeshName, string> = {
  human: '"Animated Human" by Quaternius, CC0 1.0 (public domain), https://poly.pizza/m/c3Ibh9I3udk',
  hand: '"Rigged Hand" by J-Toastie, CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/), https://poly.pizza/m/BEy8jbxm6A; trimmed to its one clip and converted by asciikit',
};

const RES = 160;
const loaded = new Map<MeshName, Gltf>();
const grids = new Map<string, Grid3>();

function load(name: MeshName): Gltf {
  const have = loaded.get(name);
  if (have) return have;
  const file = new URL(`./meshes/${name}.glb`, import.meta.url);
  const g = readGlb(new Uint8Array(readFileSync(file)), `meshes/${name}.glb`);
  loaded.set(name, g);
  return g;
}

function clipOf(g: Gltf, name: string) {
  const a = g.animations.find((x) => x.name === name);
  if (!a) throw new Error(`${g.name}: has no clip ${JSON.stringify(name)}; the trimmed file holds ${g.animations.map((x) => x.name).join(", ")}`);
  return a;
}

const qmul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const turnQ = (axis: Vec3, deg: number): Quat => {
  const h = (deg * Math.PI) / 360, s = Math.sin(h);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(h)];
};

const axes = new Map<string, Vec3>();
function flexAxis(g: Gltf, name: string): { node: number; axis: Vec3 } {
  const node = g.nodes.findIndex((n) => n.name === name);
  if (node < 0) throw new Error(`${g.name}: has no joint ${name}`);
  const have = axes.get(name);
  if (have) return { node, axis: have };
  const a = clipOf(g, "close"), open = sampleClip(g, a, 0).get(node)?.r ?? g.nodes[node]!.rest.r, shut = sampleClip(g, a, clipLength(g, a)).get(node)?.r ?? open;
  const d = qmul([-open[0], -open[1], -open[2], open[3]], shut), l = Math.hypot(d[0], d[1], d[2]) || 1, k = d[3] < 0 ? -1 : 1;
  const axis: Vec3 = [(k * d[0]) / l, (k * d[1]) / l, (k * d[2]) / l];
  axes.set(name, axis);
  return { node, axis };
}

function curled(g: Gltf, curl: Record<Digit, number>): Map<number, Partial<Trs>> {
  const out = new Map<number, Partial<Trs>>();
  for (const digit of DIGITS)
    BONES[digit].forEach((name, k) => {
      const { node, axis } = flexAxis(g, name), rest = g.nodes[node]!.rest.r;
      out.set(node, { r: qmul([rest[0], rest[1], rest[2], rest[3]], turnQ(axis, FLEX[digit][k]! * curl[digit])) });
    });
  return out;
}

const ease = (x: number) => x * x * (3 - 2 * x);
function curlAt(from: HandShape, to: HandShape | null, t: number): Record<Digit, number> {
  const a = SHAPE[from];
  if (to === null) return a;
  const b = SHAPE[to], out = { ...a };
  for (const d of DIGITS) {
    const u = ease(Math.max(0, Math.min(1, (t - LEAD[d]) / SPAN)));
    out[d] = a[d] + (b[d] - a[d]) * u;
  }
  return out;
}

function m4Of(m: M3): M4 {
  return new Float64Array([m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0, 0, 0, 0, 1]);
}

const JOINT_END = /_end$/;

function rigFrom(fn: string, kind: string, g: Gltf, pose: Map<number, Partial<Trs>>, view: M3, key: string): Rig {
  const turn = m4Of(view);
  const world = worldMatrices(g, (i) => ({ ...g.nodes[i]!.rest, ...pose.get(i) })).map((m) => mul4(turn, m));
  let grid = grids.get(key);
  if (!grid) {
    grid = voxelize(triangles(g, world), RES, 1);
    if (grids.size > 96) grids.delete(grids.keys().next().value ?? "");
    grids.set(key, grid);
  }
  const skinned = new Set(g.skins.flatMap((s) => s.joints));
  const names = g.nodes.flatMap((n, i) => (skinned.has(i) && !JOINT_END.test(n.name) ? [n.name] : []));
  const frameOf = (joint: unknown, call: string) => {
    const name = pick(`${fn}().${call}`, "joint", joint, names);
    const m = world[g.nodes.findIndex((n) => n.name === name)]!;
    const col = (c: number): Vec3 => {
      const v: Vec3 = [m[c * 4]!, m[c * 4 + 1]!, m[c * 4 + 2]!], l = Math.hypot(...v) || 1;
      return [v[0] / l, v[1] / l, v[2] / l];
    };
    const x = col(0), y = col(1), z = col(2);
    const rot: M3 = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
    const o: Vec3 = [m[12]!, m[13]!, m[14]!];
    return { o, rot, scale: Math.hypot(m[0]!, m[1]!, m[2]!) };
  };
  const at = (joint: string, offset: Vec3 = [0, 0, 0]): Vec3 => {
    const f = frameOf(joint, "at");
    if (!Array.isArray(offset) || offset.length !== 3 || !offset.every((c) => typeof c === "number" && Number.isFinite(c))) fail(`${fn}().at`, `offset must be [x, y, z] in the joint's own axes, got ${JSON.stringify(offset)}`);
    const d = applyM(f.rot, offset);
    return [f.o[0] + d[0], f.o[1] + d[1], f.o[2] + d[2]];
  };
  const on = (joint: string, shape: Shape): Shape => {
    const f = frameOf(joint, "on");
    if (!(shape instanceof Shape)) fail(`${fn}().on`, "the second argument must be a shape made with this API, built around the joint");
    const [a, b, c] = eulerOf(f.rot);
    return shape.rotate(a, b, c).at(f.o[0], f.o[1], f.o[2]);
  };
  return { kind, body: new Shape({ kind: "mesh", name: kind, grid }), joints: names, at, on };
}

function options(fn: string, x: unknown, keys: readonly string[]): Record<string, unknown> {
  if (x === undefined) return {};
  if (!isRecord(x)) fail(fn, `options must be { ${keys.join(", ")} }, got ${Array.isArray(x) ? "a list" : String(x)}`);
  const extra = Object.keys(x).filter((k) => !keys.includes(k));
  if (extra.length) fail(fn, `unknown option ${JSON.stringify(extra[0])}; the options are ${keys.join(", ")}`);
  return x;
}

function human(fn: string, raw: unknown): Rig {
  const o = options(fn, raw, ["pose", "phase", "view"]);
  const motion = o["pose"] === undefined ? "run" : pick(fn, "pose", o["pose"], HUMAN_MOTIONS, `. The human mesh moves; for a person standing, waving or thinking use human({ pose }) from the rig`);
  const phase = phaseOf(fn, o["phase"]);
  const given = o["view"];
  const view = viewOf(fn, isRecord(given) ? { ...STRIDE_SIDE, ...given } : (given ?? STRIDE_SIDE), CYCLE_VIEW);
  const g = load("human");
  return rigFrom(fn, `mesh human ${motion}`, g, sampleClip(g, clipOf(g, motion), phase * clipLength(g, clipOf(g, motion))), view, `human|${motion}|${phase}|${view.join()}`);
}

function hand(fn: string, raw: unknown): Rig {
  const o = options(fn, raw, ["pose", "to", "t", "view"]);
  const from = o["pose"] === undefined ? "open" : pick(fn, "pose", o["pose"], HAND_SHAPES, ". For wave, peace, thumbsUp or counting use hand({ pose }) from the rig");
  const to = o["to"] === undefined ? null : pick(fn, "to", o["to"], HAND_SHAPES);
  const rawT = o["t"];
  if (rawT !== undefined && to === null) fail(fn, `t moves from pose to the pose named in to; give to as well (for example { pose: "open", to: "fist", t: ${String(rawT)} })`);
  if (rawT !== undefined && (typeof rawT !== "number" || !Number.isFinite(rawT) || rawT < 0 || rawT > 1)) fail(fn, `t must be a number from 0 (all ${JSON.stringify(from)}) to 1 (all ${JSON.stringify(to)}), got ${JSON.stringify(rawT)}`);
  const t = typeof rawT === "number" ? rawT : to === null ? 0 : 1;
  const view = viewOf(fn, o["view"], HAND_VIEW);
  const g = load("hand");
  const pose = curled(g, curlAt(from, to, t));
  return rigFrom(fn, `mesh hand ${from}${to === null ? "" : ` to ${to}`}`, g, pose, view, `hand|${from}|${to}|${t}|${view.join()}`);
}

export function mesh(name: "human", options?: HumanMeshOptions): Rig;
export function mesh(name: "hand", options?: HandMeshOptions): Rig;
export function mesh(name: MeshName, options?: HumanMeshOptions | HandMeshOptions): Rig {
  const which = pick("mesh", "mesh", name, MESHES, `. Animals are rigs: quadruped("horse"), quadruped("deer"), bird("eagle")`);
  return which === "human" ? human("mesh", options) : hand("mesh", options);
}
