import { Shape, capsule, cone, ellipsoid, smoothUnion, union, type Vec3 } from "./scene.ts";

export type M3 = readonly [number, number, number, number, number, number, number, number, number];

export const IDENTITY: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const DEG = Math.PI / 180;

export const mulM = (a: M3, b: M3): M3 => {
  const o = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) o[i * 3 + j]! += a[i * 3 + k]! * b[k * 3 + j]!;
  return [o[0]!, o[1]!, o[2]!, o[3]!, o[4]!, o[5]!, o[6]!, o[7]!, o[8]!];
};
export const applyM = (m: M3, v: Vec3): Vec3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
export const plus = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const times = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];

export function turnAbout(axis: Vec3, deg: number): M3 {
  const l = Math.hypot(...axis), x = axis[0] / l, y = axis[1] / l, z = axis[2] / l, c = Math.cos(deg * DEG), s = Math.sin(deg * DEG), t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
}

export function eulerOf(m: M3): Vec3 {
  const sb = Math.max(-1, Math.min(1, -m[6]));
  const b = Math.asin(sb);
  if (Math.abs(sb) < 0.999999) return [Math.atan2(m[7], m[8]) / DEG, b / DEG, Math.atan2(m[3], m[0]) / DEG];
  return [Math.atan2(-m[5], m[4]) / DEG, b / DEG, 0];
}

export type Dof = { axis: Vec3; min: number; max: number; means: string };
export type JointSpec = { name: string; parent: string | null; at: Vec3; bend?: Dof; spread?: Dof; twist?: Dof };
export type Pose = Readonly<Record<string, number>>;

export type Anchor = string | readonly [string, Vec3];
export type Mass =
  | { kind: "seg"; from: Anchor; to: Anchor; r: readonly [number, number] }
  | { kind: "blob"; on: string; at: Vec3; radii: Vec3; turn?: Vec3 }
  | { kind: "cone"; on: string; at: Vec3; r: readonly [number, number]; h: number; turn: Vec3 };
export type Group = { k: number; masses: readonly Mass[] };
export type Flesh = { groups: readonly Group[]; join: number };

export type Frame = { o: Vec3; m: M3 };

export type Rig = {
  readonly kind: string;
  readonly body: Shape;
  readonly joints: readonly string[];
  at(joint: string, offset?: Vec3): Vec3;
  on(joint: string, shape: Shape): Shape;
};

const show = (x: unknown): string => (typeof x === "string" ? JSON.stringify(x) : typeof x === "number" ? String(x) : Array.isArray(x) ? "a list" : x === null ? "null" : typeof x);

export function fail(fn: string, msg: string): never {
  throw new Error(`${fn}: ${msg}`);
}

function closest(word: string, options: readonly string[]): string | null {
  const dist = (a: string, b: string) => {
    const d = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      let prev = d[0]!;
      d[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const keep = d[j]!;
        d[j] = Math.min(d[j]! + 1, d[j - 1]! + 1, prev + (a[i - 1]!.toLowerCase() === b[j - 1]!.toLowerCase() ? 0 : 1));
        prev = keep;
      }
    }
    return d[b.length]!;
  };
  let best: string | null = null, bd = Infinity;
  for (const o of options) {
    const v = dist(word, o);
    if (v < bd) [best, bd] = [o, v];
  }
  return best !== null && bd <= Math.max(2, Math.floor(word.length / 3)) ? best : null;
}

export function pick<K extends string>(fn: string, what: string, x: unknown, options: readonly K[], hint = ""): K {
  const found = options.find((o) => o === x);
  if (found !== undefined) return found;
  const near = typeof x === "string" ? closest(x, options) : null;
  return fail(fn, `unknown ${what} ${show(x)}${near ? ` (did you mean ${JSON.stringify(near)}?)` : ""}; choose one of ${options.map((o) => JSON.stringify(o)).join(", ")}${hint}`);
}

export const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

export function dofsOf(joints: readonly JointSpec[]): Map<string, Dof> {
  const out = new Map<string, Dof>();
  for (const j of joints) {
    if (j.bend) out.set(j.name, j.bend);
    if (j.spread) out.set(`${j.name}.spread`, j.spread);
    if (j.twist) out.set(`${j.name}.twist`, j.twist);
  }
  return out;
}

export function parsePose(fn: string, dofs: Map<string, Dof>, x: unknown, where = "pose"): Map<string, number> {
  if (!isRecord(x)) fail(fn, `${where} must be an object of joint angles in degrees such as { "neck": 20 }, got ${show(x)}`);
  const out = new Map<string, number>();
  const keys = [...dofs.keys()];
  for (const [k, v] of Object.entries(x)) {
    const dof = dofs.get(k);
    if (!dof) {
      const near = closest(k, keys);
      fail(fn, `${where} has an unknown joint ${JSON.stringify(k)}${near ? ` (did you mean ${JSON.stringify(near)}?)` : ""}; its joints are ${keys.join(", ")}`);
    }
    if (typeof v !== "number" || !Number.isFinite(v)) fail(fn, `${where}.${k} must be a number of degrees from ${dof.min} to ${dof.max} (${dof.means}), got ${show(v)}`);
    if (v < dof.min || v > dof.max) fail(fn, `${where}.${k} is ${+v.toFixed(3)}°, past what the joint can bend: keep it from ${dof.min} to ${dof.max} (${dof.means})`);
    out.set(k, v);
  }
  return out;
}

export function solve(joints: readonly JointSpec[], angles: Map<string, number>, root: Frame): Map<string, Frame> {
  const frames = new Map<string, Frame>();
  for (const j of joints) {
    const parent = j.parent === null ? null : frames.get(j.parent);
    if (j.parent !== null && !parent) throw new Error(`rig table: joint ${j.name} comes before its parent ${j.parent}`);
    const base = parent ?? root;
    const rest = j.parent === null ? j.at : minus(j.at, joints.find((p) => p.name === j.parent)!.at);
    const o = parent ? plus(parent.o, applyM(parent.m, rest)) : plus(root.o, applyM(root.m, j.at));
    let m = base.m;
    const turn = (d: Dof | undefined, key: string) => {
      if (d) m = mulM(m, turnAbout(d.axis, angles.get(key) ?? 0));
    };
    turn(j.twist, `${j.name}.twist`);
    turn(j.spread, `${j.name}.spread`);
    turn(j.bend, j.name);
    frames.set(j.name, { o, m });
  }
  return frames;
}

export type Tools = { at(joint: string, offset?: Vec3): Vec3; on(joint: string, shape: Shape): Shape };

export function rigOf(kind: string, fn: string, names: readonly string[], frames: Map<string, Frame>, build: (t: Tools) => Shape): Rig {
  const frameOf = (joint: unknown, call: string): Frame => {
    const name = pick(`${fn}().${call}`, "joint", joint, names);
    return frames.get(name)!;
  };
  const at = (joint: string, offset: Vec3 = [0, 0, 0]): Vec3 => {
    const f = frameOf(joint, "at");
    if (!Array.isArray(offset) || offset.length !== 3 || !offset.every((c) => typeof c === "number" && Number.isFinite(c))) fail(`${fn}().at`, `offset must be [x, y, z] in the joint's resting axes, got ${show(offset)}`);
    return plus(f.o, applyM(f.m, offset));
  };
  const on = (joint: string, shape: Shape): Shape => {
    const f = frameOf(joint, "on");
    if (!(shape instanceof Shape)) fail(`${fn}().on`, `the second argument must be a shape made with this API, built around the joint as it rests, got ${show(shape)}`);
    const [a, b, c] = eulerOf(f.m);
    return shape.rotate(a, b, c).at(f.o[0], f.o[1], f.o[2]);
  };
  return { kind, body: build({ at, on }), joints: names, at, on };
}

export function fleshShape(t: Tools, flesh: Flesh): Shape {
  const point = (a: Anchor): Vec3 => (typeof a === "string" ? t.at(a) : t.at(a[0], a[1]));
  const massShape = (m: Mass): Shape => {
    if (m.kind === "seg") return capsule(point(m.from), point(m.to), m.r[0], m.r[1]);
    if (m.kind === "cone") return t.on(m.on, cone(m.r[0], m.h, m.r[1]).rotate(m.turn[0], m.turn[1], m.turn[2]).at(m.at[0], m.at[1], m.at[2]));
    const blob = ellipsoid(m.radii);
    const turned = m.turn ? blob.rotate(m.turn[0], m.turn[1], m.turn[2]) : blob;
    return t.on(m.on, turned.at(m.at[0], m.at[1], m.at[2]));
  };
  const groups = flesh.groups.map((g) => {
    const shapes = g.masses.map(massShape);
    return shapes.length === 1 ? shapes[0]! : smoothUnion(...shapes, g.k);
  });
  return groups.length === 1 ? groups[0]! : flesh.join > 0 ? smoothUnion(...groups, flesh.join) : union(...groups);
}

export function lerpPose(a: Pose, b: Pose, t: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = (a[k] ?? 0) * (1 - t) + (b[k] ?? 0) * t;
  return out;
}

export const smoothstep = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export function loop(keys: readonly (readonly [number, number])[], phase: number): number {
  const u = ((phase % 1) + 1) % 1;
  const n = keys.length;
  let i = n - 1;
  for (let k = 0; k < n; k++) if (keys[k]![0] <= u) i = k;
  const at = (k: number) => keys[((k % n) + n) % n]!;
  const span = (k: number) => {
    const a = at(k)[0], b = at(k + 1)[0];
    return b > a ? b - a : b + 1 - a;
  };
  const p0 = at(i - 1)[1], p1 = at(i)[1], p2 = at(i + 1)[1], p3 = at(i + 2)[1];
  const t = ((u - at(i)[0] + 1) % 1) / span(i);
  const m1 = ((p2 - p0) / (span(i - 1) + span(i))) * span(i), m2 = ((p3 - p1) / (span(i) + span(i + 1))) * span(i);
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2 + (t3 - t2) * m2;
}

export function phaseOf(fn: string, x: unknown): number {
  if (x === undefined) return 0;
  if (typeof x !== "number" || !Number.isFinite(x)) fail(fn, `phase must be a number (0 to 1 is one cycle of the gait; 1.25 is the same as 0.25), got ${show(x)}`);
  return ((x % 1) + 1) % 1;
}

export type View = { yaw?: number; pitch?: number };
export type ViewRule = { yaw: readonly [number, number]; pitch: readonly [number, number]; why: string };

export function viewOf(fn: string, x: unknown, rule: ViewRule): M3 {
  if (x === undefined) return IDENTITY;
  if (!isRecord(x)) fail(fn, `view must be { yaw, pitch } in degrees, got ${show(x)}`);
  const extra = Object.keys(x).filter((k) => k !== "yaw" && k !== "pitch");
  if (extra.length) fail(fn, `view has an unknown key ${JSON.stringify(extra[0])}; it takes yaw (turn about the vertical) and pitch (tip toward you)`);
  const angle = (key: "yaw" | "pitch", limit: number): number => {
    const v = x[key] ?? 0;
    if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > limit) fail(fn, `view.${key} must be a number of degrees from -${limit} to ${limit}, got ${show(v)}`);
    return v;
  };
  const yaw = angle("yaw", 180), pitch = angle("pitch", 90);
  const [y0, y1] = rule.yaw, [p0, p1] = rule.pitch;
  if (Math.abs(yaw) < y0 || Math.abs(yaw) > y1) fail(fn, `view.yaw ${+yaw.toFixed(3)}° does not read: keep it ${y0 > 0 ? `from ${y0} to ${y1}° either way (or -${y1} to -${y0})` : `from -${y1} to ${y1}`}, because ${rule.why}`);
  if (pitch < p0 || pitch > p1) fail(fn, `view.pitch ${+pitch.toFixed(3)}° does not read: keep it from ${p0} to ${p1} (positive looks down on the subject), because ${rule.why}`);
  return mulM(turnAbout([1, 0, 0], pitch), turnAbout([0, 1, 0], yaw));
}
