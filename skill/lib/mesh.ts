import { readFileSync } from "node:fs";
import { clipLength, mul4, readGlb, sampleClip, slerp, triangles, worldMatrices, type Gltf, type M4, type Quat, type Trs } from "./gltf.ts";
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

type Source = { clip: string; at: number };
type Held = { base: Source; joints?: { names: readonly string[]; from: Source } };

const OPEN: Source = { clip: "close", at: 0 }, FIST: Source = { clip: "close", at: 1 };
const INDEX = ["IndexRoot", "IndexF_lower", "IndexF_middle", "IndexF_tip"];
const HELD: Record<HandShape, Held> = {
  open: { base: OPEN },
  fist: { base: FIST },
  point: { base: FIST, joints: { names: INDEX, from: OPEN } },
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

function sample(g: Gltf, s: Source): Map<number, Partial<Trs>> {
  const a = clipOf(g, s.clip);
  return sampleClip(g, a, s.at * clipLength(g, a));
}

function heldPose(g: Gltf, h: Held): Map<number, Partial<Trs>> {
  const out = sample(g, h.base);
  if (!h.joints) return out;
  const from = sample(g, h.joints.from);
  for (const name of h.joints.names) {
    const i = g.nodes.findIndex((n) => n.name === name);
    if (i < 0) throw new Error(`${g.name}: has no joint ${name}`);
    const v = from.get(i);
    if (v) out.set(i, v);
  }
  return out;
}

const ease = (x: number) => x * x * (3 - 2 * x);

function mix(g: Gltf, a: Map<number, Partial<Trs>>, b: Map<number, Partial<Trs>>, t: number): Map<number, Partial<Trs>> {
  const out = new Map<number, Partial<Trs>>();
  for (const i of new Set([...a.keys(), ...b.keys()])) {
    const rest = g.nodes[i]!.rest, x = { ...rest, ...a.get(i) }, y = { ...rest, ...b.get(i) };
    const lerp3 = (p: Vec3, q: Vec3): Vec3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    const r = slerp(x.r, y.r, t);
    const q: Quat = [r[0]!, r[1]!, r[2]!, r[3]!];
    out.set(i, { t: lerp3(x.t, y.t), r: q, s: lerp3(x.s, y.s) });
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
  return rigFrom(fn, `mesh human ${motion}`, g, sample(g, { clip: motion, at: phase }), view, `human|${motion}|${phase}|${view.join()}`);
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
  const a = heldPose(g, HELD[from]);
  const pose = to === null ? a : mix(g, a, heldPose(g, HELD[to]), ease(t));
  return rigFrom(fn, `mesh hand ${from}${to === null ? "" : ` to ${to}`}`, g, pose, view, `hand|${from}|${to}|${t}|${view.join()}`);
}

export function mesh(name: "human", options?: HumanMeshOptions): Rig;
export function mesh(name: "hand", options?: HandMeshOptions): Rig;
export function mesh(name: MeshName, options?: HumanMeshOptions | HandMeshOptions): Rig {
  const which = pick("mesh", "mesh", name, MESHES, `. Animals are rigs: quadruped("horse"), quadruped("deer"), bird("eagle")`);
  return which === "human" ? human("mesh", options) : hand("mesh", options);
}
