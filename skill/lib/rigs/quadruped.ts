import { hull, union, type Shape, type Vec3 } from "../scene.ts";
import { dofsOf, fail, viewOf, type View, type ViewRule, fleshShape, isRecord, loop, parsePose, phaseOf, pick, rigOf, solve, turnAbout, type Dof, type Flesh, type Group, type JointSpec, type Mass, type Pose, type Rig } from "../rig.ts";

const FN = "quadruped";

export const SPECIES = ["horse", "deer", "bigcat"] as const;
export type Species = (typeof SPECIES)[number];
export const GAITS = ["stand", "walk", "trot", "gallop", "leap", "rear", "graze"] as const;
export type Gait = (typeof GAITS)[number];

const SIDES = ["Left", "Right"] as const;
const LEGS = ["front", "hind"] as const;
type Leg = (typeof LEGS)[number];
type Side = (typeof SIDES)[number];

const FRONT = ["scapula", "shoulder", "elbow", "wrist", "fetlock", "hoof"] as const;
const HIND = ["hip", "knee", "hock", "fetlock", "hoof"] as const;

const Z: Vec3 = [0, 0, 1], NZ: Vec3 = [0, 0, -1], Y: Vec3 = [0, 1, 0];
const dof = (axis: Vec3, min: number, max: number, means: string): Dof => ({ axis, min, max, means });

type Bones = {
  body: Vec3; pelvis: Vec3; chest: Vec3; neck: Vec3; neck2: Vec3; head: Vec3; nose: Vec3; tail: Vec3; tail2: Vec3; tail3: Vec3; tip: Vec3;
  front: Record<(typeof FRONT)[number], Vec3>;
  hind: Record<(typeof HIND)[number], Vec3>;
};


const legName = (leg: Leg, side: Side, joint: string) => `${leg}${side}.${joint}`;
const mirror = (v: Vec3, side: Side): Vec3 => (side === "Left" ? v : [v[0], v[1], -v[2]]);

function skeleton(b: Bones): JointSpec[] {
  const out: JointSpec[] = [
    { name: "body", parent: null, at: b.body, bend: dof(NZ, -60, 60, "pitch: positive lifts the front, negative lifts the hindquarters") },
    { name: "pelvis", parent: "body", at: b.pelvis, bend: dof(NZ, -30, 30, "positive tucks the hindquarters under, negative tips the croup up") },
    { name: "chest", parent: "body", at: b.chest },
    { name: "neck", parent: "chest", at: b.neck, bend: dof(NZ, -60, 70, "positive raises the neck, negative lowers it"), spread: dof(Y, -45, 45, "positive turns it toward the viewer") },
    { name: "neck2", parent: "neck", at: b.neck2, bend: dof(NZ, -50, 60, "positive raises the upper neck") },
    { name: "head", parent: "neck2", at: b.head, bend: dof(NZ, -60, 60, "positive raises the nose, negative tucks it"), spread: dof(Y, -50, 50, "positive turns the face toward the viewer") },
    { name: "nose", parent: "head", at: b.nose },
    { name: "tail", parent: "pelvis", at: b.tail, bend: dof(Z, -40, 110, "positive raises the tail"), spread: dof(Y, -60, 60, "positive swings it toward the viewer") },
    { name: "tail2", parent: "tail", at: b.tail2, bend: dof(Z, -60, 90, "positive curls the tail up") },
    { name: "tail3", parent: "tail2", at: b.tail3, bend: dof(Z, -60, 90, "positive curls the tip up") },
    { name: "tailTip", parent: "tail3", at: b.tip },
  ];
  for (const side of SIDES) {
    const out1 = side === "Left" ? -1 : 1;
    const spread = dof([out1, 0, 0], -30, 40, "positive swings the leg out from the body");
    const f = b.front, h = b.hind, m = (v: Vec3) => mirror(v, side), n = (j: string) => legName("front", side, j), k = (j: string) => legName("hind", side, j);
    out.push(
      { name: n("scapula"), parent: "chest", at: m(f.scapula), bend: dof(NZ, -40, 40, "positive swings the shoulder blade forward") },
      { name: n("shoulder"), parent: n("scapula"), at: m(f.shoulder), bend: dof(NZ, -70, 80, "positive reaches the leg forward, negative sweeps it back"), spread },
      { name: n("elbow"), parent: n("shoulder"), at: m(f.elbow), bend: dof(NZ, -15, 140, "positive folds the forearm forward and up") },
      { name: n("wrist"), parent: n("elbow"), at: m(f.wrist), bend: dof(Z, -10, 160, "positive folds the lower leg back under") },
      { name: n("fetlock"), parent: n("wrist"), at: m(f.fetlock), bend: dof(Z, -70, 130, "positive curls the hoof back, negative sinks the fetlock under weight") },
      { name: n("hoof"), parent: n("fetlock"), at: m(f.hoof) },
      { name: k("hip"), parent: "pelvis", at: m(h.hip), bend: dof(NZ, -70, 80, "positive swings the leg forward under the body, negative pushes it back"), spread },
      { name: k("knee"), parent: k("hip"), at: m(h.knee), bend: dof(Z, -25, 140, "positive folds the shin back and up") },
      { name: k("hock"), parent: k("knee"), at: m(h.hock), bend: dof(NZ, -25, 140, "positive folds the lower leg forward") },
      { name: k("fetlock"), parent: k("hock"), at: m(h.fetlock), bend: dof(Z, -70, 130, "positive curls the hoof back, negative sinks the fetlock under weight") },
      { name: k("hoof"), parent: k("fetlock"), at: m(h.hoof) },
    );
  }
  return out;
}

const seg = (from: string | readonly [string, Vec3], to: string | readonly [string, Vec3], r0: number, r1: number): Mass => ({ kind: "seg", from, to, r: [r0, r1] });
const blob = (on: string, at: Vec3, radii: Vec3, turn?: Vec3): Mass => (turn ? { kind: "blob", on, at, radii, turn } : { kind: "blob", on, at, radii });

type Station = readonly [number, number, number];
type LegShape = { muscle: Vec3; upper: readonly [number, number]; lower: number; joint: number; foot: "hoof" | "paw"; footSize: number; tendon?: number };
type Profile = {
  bones: Bones;
  build: string;
  torso: readonly (readonly [number, number, number, number])[];
  neck: readonly Station[];
  head: readonly (readonly [number, number, number, number])[];
  skull?: { jowl: Vec3; face: readonly [number, number]; muzzle: Vec3 };
  ears: { at: Vec3; length: number; width: number; lean: number };
  tail: readonly [number, number, number];
  front: LegShape;
  hind: LegShape;
  k: { torso: number; head: number; leg: number; join: number };
};

const angleOf = (a: Vec3, b: Vec3) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rel = (p: Vec3, o: Vec3): Vec3 => [p[0] - o[0], p[1] - o[1], p[2] - o[2]];

function loft(joints: readonly (readonly [string, Vec3])[], stations: readonly (readonly [number, number, number, number?])[]): Mass[] {
  const lens = joints.slice(1).map((j, i) => Math.hypot(j[1][0] - joints[i]![1][0], j[1][1] - joints[i]![1][1]));
  const total = lens.reduce((a, b) => a + b, 0);
  const step = total / Math.max(1, stations.length - 1);
  return stations.map(([t, depth, half, drop = 0]) => {
    let d = t * total, i = 0;
    while (i < lens.length - 1 && d > lens[i]!) d -= lens[i++]!;
    const [name, a] = joints[i]!, b = joints[i + 1]![1], u = Math.min(1, d / lens[i]!);
    const ang = angleOf(a, b), r = (ang * Math.PI) / 180;
    const c = lerp3(a, b, u), shifted: Vec3 = [c[0] + Math.sin(r) * drop, c[1] - Math.cos(r) * drop, 0];
    return blob(name, rel(shifted, a), [Math.max(step * 0.85, Math.min(depth, half) * 0.9), depth, half], [0, 0, ang]);
  });
}

function legMasses(p: Profile, leg: Leg, side: Side): Mass[] {
  const j = (name: string) => legName(leg, side, name), z = side === "Left" ? 1 : -1, s = leg === "front" ? p.front : p.hind;
  const mid = leg === "front" ? "elbow" : "knee", low = leg === "front" ? "wrist" : "hock";
  const upper: Mass[] = leg === "front"
    ? [
        blob(j("scapula"), [-0.06, -0.12, 0.03 * z], [s.muscle[0] * 0.7, s.muscle[1], s.muscle[2] * 0.7], [0, 0, -28]),
        blob(j("shoulder"), [0.05, -0.05, 0.01 * z], s.muscle, [0, 0, 35]),
        seg([j(mid), [0.01, 0.03, 0]], [j(low), [0, 0.05, 0]], s.upper[0], s.upper[1]),
      ]
    : [
        blob(j("hip"), [0.03, -0.1, 0.02 * z], s.muscle, [0, 0, -14]),
        seg([j(mid), [0.03, 0.02, 0]], [j(low), [-0.01, 0.06, 0]], s.upper[0], s.upper[1]),
        seg([j(low), [0.025, 0.0, 0]], [j(low), [-0.005, 0.05, 0]], s.joint * 1.15, s.joint),
      ];
  const lower: Mass[] = s.foot === "paw"
    ? [
        seg(j(low), j("fetlock"), s.lower, s.lower * 0.95),
        seg(j("fetlock"), [j("hoof"), [0, 0.01, 0]], s.lower * 0.95, s.lower * 0.9),
        blob(j("hoof"), [0.015, 0.005, 0], [s.footSize * 1.25, s.footSize * 0.65, s.footSize]),
      ]
    : s.tendon === undefined
      ? [
          blob(j(low), [0, 0, 0], [s.joint * 1.05, s.joint * 1.25, s.joint * 0.95]),
          seg([j(low), [0, -0.02, 0]], [j("fetlock"), [0, 0.02, 0]], s.lower, s.lower * 0.92),
          blob(j("fetlock"), [0.006, 0, 0], [s.joint, s.joint * 0.95, s.joint * 0.9]),
          seg(j("fetlock"), j("hoof"), s.lower * 0.95, s.lower * 1.05),
          seg([j("hoof"), [0, 0, 0]], [j("hoof"), [-0.02, -0.03, 0]], s.footSize * 0.8, s.footSize),
        ]
      : [
          blob(j(low), [0.006, 0, 0], [s.joint * 1.15, s.joint * 1.1, s.joint * 0.8]),
          seg([j(low), [0, -0.02, 0]], [j("fetlock"), [0, 0.02, 0]], s.lower, s.lower * 0.95),
          seg([j(low), [0.016, -0.035, 0]], [j("fetlock"), [0.018, 0.02, 0]], s.tendon, s.tendon * 1.08),
          blob(j("fetlock"), [0.012, -0.002, 0], [s.joint * 0.9, s.joint * 0.82, s.joint * 0.75]),
          seg([j("fetlock"), [0.004, -0.01, 0]], [j("hoof"), [0, 0.012, 0]], s.lower * 0.95, s.lower * 1.08),
          { kind: "cone", on: j("hoof"), at: [-0.006, -0.02, 0], r: [s.footSize * 0.85, s.footSize * 0.55], h: s.footSize * 1.2, turn: [0, 0, -16] },
        ];
  return [...upper, ...lower];
}

function skullMasses(b: Bones, k: NonNullable<Profile["skull"]>): Mass[] {
  const len = Math.hypot(b.nose[0] - b.head[0], b.nose[1] - b.head[1]);
  const d: Vec3 = [(b.nose[0] - b.head[0]) / len, (b.nose[1] - b.head[1]) / len, 0], n: Vec3 = [-d[1], d[0], 0];
  const jawSide: Vec3 = d[0] < 0 ? [-n[0], -n[1], 0] : n;
  const p = (u: number, v: number): Vec3 => [d[0] * len * u + jawSide[0] * v, d[1] * len * u + jawSide[1] * v, 0];
  const ang = angleOf(b.head, b.nose);
  return [
    seg(["head", p(0.04, -0.01)], ["head", p(0.86, -0.004)], k.face[0], k.face[1]),
    blob("head", p(0.22, k.jowl[1] * 0.9), k.jowl, [0, 0, ang]),
    seg(["head", p(0.3, k.jowl[1] * 0.9)], ["head", p(0.84, k.face[1] * 0.7)], k.face[1] * 0.95, k.face[1] * 0.8),
    blob("head", p(0.9, k.face[1] * 0.35), k.muzzle, [0, 0, ang]),
  ];
}

function fleshOf(p: Profile): Flesh {
  const b = p.bones;
  const torsoJoint = (x: number): readonly [string, Vec3] => (x < (b.chest[0] + b.body[0]) / 2 ? ["chest", b.chest] : x > (b.body[0] + b.pelvis[0]) / 2 ? ["pelvis", b.pelvis] : ["body", b.body]);
  const xs = p.torso.map((t) => t[0]), gap = (Math.max(...xs) - Math.min(...xs)) / Math.max(1, p.torso.length - 1);
  const torso = p.torso.map(([x, top, bottom, half]) => {
    const [name, o] = torsoJoint(x);
    return blob(name, [x - o[0], (top + bottom) / 2 - o[1], 0], [gap * 0.95, (top - bottom) / 2, half]);
  });
  const neck = loft([["neck", b.neck], ["neck2", b.neck2], ["head", b.head]], p.neck);
  const head = p.skull ? skullMasses(b, p.skull) : loft([["head", b.head], ["nose", b.nose]], p.head);
  const e = p.ears;
  const ear = (z: number) => blob("head", [e.at[0], e.at[1], e.at[2] * z], [e.width, e.length, e.width * 0.35], [-e.lean * z, 0, -10]);
  const tail = [seg(["tail", [-0.05, 0.01, 0]], "tail2", p.tail[0], p.tail[1]), seg("tail2", "tail3", p.tail[1], p.tail[2]), seg("tail3", "tailTip", p.tail[2], p.tail[2] * 0.8)];
  const groups: Group[] = [
    { k: p.k.torso, masses: [...torso, ...neck, ...tail] },
    { k: p.k.head, masses: [...head, ear(1), ear(-1)] },
    ...LEGS.flatMap((leg) => SIDES.map((side): Group => ({ k: p.k.leg, masses: legMasses(p, leg, side) }))),
  ];
  return { groups, join: p.k.join };
}

const PROFILES: Record<Species, Profile> = {
  horse: {
    build: "a horse: a deep chest, a round croup, an arched neck, a long head, slim legs on hooves",
    bones: {
      body: [0.0, 0.8, 0], pelvis: [0.27, 0.84, 0], chest: [-0.25, 0.8, 0],
      neck: [-0.38, 0.9, 0], neck2: [-0.57, 1.08, 0], head: [-0.76, 1.26, 0], nose: [-1.03, 0.99, 0],
      tail: [0.44, 0.93, 0], tail2: [0.54, 0.78, 0], tail3: [0.58, 0.58, 0], tip: [0.6, 0.4, 0],
      front: { scapula: [-0.27, 0.95, 0.1], shoulder: [-0.44, 0.72, 0.12], elbow: [-0.33, 0.57, 0.12], wrist: [-0.34, 0.3, 0.11], fetlock: [-0.34, 0.13, 0.11], hoof: [-0.38, 0.05, 0.11] },
      hind: { hip: [0.3, 0.8, 0.12], knee: [0.2, 0.6, 0.14], hock: [0.4, 0.36, 0.11], fetlock: [0.39, 0.13, 0.11], hoof: [0.42, 0.05, 0.11] },
    },
    torso: [
      [-0.46, 0.86, 0.62, 0.13], [-0.37, 0.96, 0.55, 0.17], [-0.27, 1.0, 0.52, 0.19], [-0.15, 0.97, 0.52, 0.2], [-0.03, 0.94, 0.54, 0.205],
      [0.09, 0.94, 0.58, 0.2], [0.18, 0.96, 0.63, 0.19], [0.28, 0.99, 0.66, 0.19], [0.37, 0.97, 0.66, 0.18], [0.44, 0.9, 0.67, 0.14],
    ],
    neck: [[0, 0.2, 0.13], [0.35, 0.13, 0.09], [0.7, 0.09, 0.07], [1, 0.065, 0.055]],
    head: [],
    skull: { jowl: [0.1, 0.085, 0.065], face: [0.055, 0.032], muzzle: [0.05, 0.047, 0.04] },
    ears: { at: [0.02, 0.09, 0.045], length: 0.07, width: 0.025, lean: 12 },
    tail: [0.042, 0.032, 0.026],
    front: { muscle: [0.11, 0.09, 0.07], upper: [0.07, 0.03], lower: 0.021, joint: 0.033, foot: "hoof", footSize: 0.042, tendon: 0.015 },
    hind: { muscle: [0.15, 0.2, 0.1], upper: [0.08, 0.032], lower: 0.022, joint: 0.035, foot: "hoof", footSize: 0.042, tendon: 0.016 },
    k: { torso: 0.1, head: 0.05, leg: 0.025, join: 0.06 },
  },
  deer: {
    build: "a deer: a lean body high on long slender legs, a long upright neck, a small wedge head with big ears",
    bones: {
      body: [0.0, 0.86, 0], pelvis: [0.3, 0.9, 0], chest: [-0.26, 0.86, 0],
      neck: [-0.36, 0.98, 0], neck2: [-0.46, 1.2, 0], head: [-0.53, 1.4, 0], nose: [-0.76, 1.28, 0],
      tail: [0.47, 0.98, 0], tail2: [0.52, 0.92, 0], tail3: [0.54, 0.86, 0], tip: [0.55, 0.82, 0],
      front: { scapula: [-0.28, 1.0, 0.09], shoulder: [-0.42, 0.78, 0.11], elbow: [-0.33, 0.64, 0.1], wrist: [-0.34, 0.36, 0.09], fetlock: [-0.34, 0.11, 0.09], hoof: [-0.37, 0.03, 0.09] },
      hind: { hip: [0.33, 0.86, 0.1], knee: [0.22, 0.63, 0.12], hock: [0.43, 0.4, 0.09], fetlock: [0.41, 0.11, 0.09], hoof: [0.44, 0.03, 0.09] },
    },
    torso: [
      [-0.46, 0.88, 0.72, 0.1], [-0.38, 0.97, 0.66, 0.13], [-0.27, 1.02, 0.62, 0.15], [-0.14, 1.0, 0.63, 0.155],
      [0.0, 0.98, 0.65, 0.155], [0.13, 0.98, 0.68, 0.15], [0.26, 1.01, 0.72, 0.145], [0.38, 1.0, 0.74, 0.13], [0.46, 0.95, 0.75, 0.1],
    ],
    neck: [[0, 0.12, 0.085], [0.3, 0.1, 0.07], [0.6, 0.08, 0.06], [1, 0.065, 0.05]],
    head: [[0, 0.065, 0.06, 0.01], [0.25, 0.07, 0.058, 0.025], [0.5, 0.055, 0.045, 0.01], [0.78, 0.042, 0.036, 0], [1, 0.038, 0.034, 0]],
    ears: { at: [0.035, 0.07, 0.06], length: 0.08, width: 0.035, lean: 35 },
    tail: [0.035, 0.03, 0.025],
    front: { muscle: [0.09, 0.07, 0.06], upper: [0.056, 0.03], lower: 0.024, joint: 0.032, foot: "hoof", footSize: 0.036 },
    hind: { muscle: [0.12, 0.17, 0.075], upper: [0.062, 0.03], lower: 0.025, joint: 0.034, foot: "hoof", footSize: 0.036 },
    k: { torso: 0.08, head: 0.035, leg: 0.035, join: 0.05 },
  },
  bigcat: {
    build: "a big cat (lion, tiger, leopard): a long low body, heavy shoulders, a broad round head, thick legs on soft paws, a long tail",
    bones: {
      body: [0.0, 0.66, 0], pelvis: [0.42, 0.7, 0], chest: [-0.36, 0.66, 0],
      neck: [-0.56, 0.78, 0], neck2: [-0.68, 0.86, 0], head: [-0.8, 0.92, 0], nose: [-1.04, 0.84, 0],
      tail: [0.68, 0.76, 0], tail2: [0.9, 0.6, 0], tail3: [1.04, 0.36, 0], tip: [1.16, 0.2, 0],
      front: { scapula: [-0.44, 0.84, 0.11], shoulder: [-0.58, 0.58, 0.14], elbow: [-0.46, 0.4, 0.13], wrist: [-0.5, 0.12, 0.12], fetlock: [-0.54, 0.05, 0.12], hoof: [-0.62, 0.035, 0.12] },
      hind: { hip: [0.46, 0.62, 0.12], knee: [0.3, 0.4, 0.14], hock: [0.58, 0.22, 0.12], fetlock: [0.53, 0.05, 0.12], hoof: [0.45, 0.035, 0.12] },
    },
    torso: [
      [-0.62, 0.72, 0.5, 0.13], [-0.52, 0.84, 0.44, 0.17], [-0.38, 0.88, 0.4, 0.19], [-0.22, 0.85, 0.42, 0.18], [-0.06, 0.8, 0.46, 0.17],
      [0.1, 0.78, 0.5, 0.16], [0.26, 0.79, 0.52, 0.16], [0.42, 0.82, 0.54, 0.16], [0.56, 0.8, 0.56, 0.14], [0.66, 0.76, 0.6, 0.1],
    ],
    neck: [[0, 0.17, 0.15], [0.5, 0.15, 0.13], [1, 0.13, 0.12]],
    head: [[0, 0.12, 0.13, 0.0], [0.25, 0.12, 0.125, 0.02], [0.5, 0.095, 0.1, 0.02], [0.78, 0.07, 0.075, 0.01], [1, 0.06, 0.065, 0.01]],
    ears: { at: [0.03, 0.1, 0.085], length: 0.045, width: 0.04, lean: 18 },
    tail: [0.05, 0.035, 0.032],
    front: { muscle: [0.15, 0.12, 0.1], upper: [0.1, 0.06], lower: 0.055, joint: 0.06, foot: "paw", footSize: 0.07 },
    hind: { muscle: [0.19, 0.2, 0.11], upper: [0.1, 0.05], lower: 0.048, joint: 0.055, foot: "paw", footSize: 0.07 },
    k: { torso: 0.12, head: 0.06, leg: 0.06, join: 0.07 },
  },
};

type Keys = readonly (readonly [number, number])[];
type LegCycle = Record<string, Keys>;
type GaitSpec = { offsets: Record<`${Leg}${Side}`, number>; front: LegCycle; hind: LegCycle; spine: Record<string, Keys> };

const still = (v: number): Keys => [[0, v], [0.5, v]];

const GAIT: Record<"walk" | "trot" | "gallop", GaitSpec> = {
  walk: {
    offsets: { hindLeft: 0, frontLeft: 0.25, hindRight: 0.5, frontRight: 0.75 },
    front: {
      shoulder: [[0, 16], [0.3, 0], [0.6, -16], [0.75, -8], [0.88, 12]],
      elbow: [[0, 4], [0.6, 4], [0.72, 40], [0.85, 30], [0.95, 6]],
      wrist: [[0, 0], [0.6, 4], [0.72, 70], [0.85, 30], [0.95, 0]],
      fetlock: [[0, 0], [0.3, -18], [0.6, -8], [0.72, 50], [0.88, 8]],
    },
    hind: {
      hip: [[0, 16], [0.3, 2], [0.6, -14], [0.75, -6], [0.88, 12]],
      knee: [[0, 8], [0.6, 4], [0.72, 30], [0.85, 26], [0.95, 10]],
      hock: [[0, 8], [0.3, 14], [0.6, 4], [0.72, 36], [0.85, 26], [0.95, 8]],
      fetlock: [[0, 0], [0.3, -18], [0.6, -6], [0.72, 40], [0.88, 6]],
    },
    spine: { body: [[0, 0], [0.25, 1], [0.5, 0], [0.75, 1]], lift: [[0, 0], [0.25, 0.008], [0.5, 0], [0.75, 0.008]], neck: [[0, -6], [0.25, -2], [0.5, -6], [0.75, -2]], head: still(-4), tail: still(6), tail2: still(4) },
  },
  trot: {
    offsets: { frontLeft: 0, hindRight: 0, frontRight: 0.5, hindLeft: 0.5 },
    front: {
      shoulder: [[0, 22], [0.22, 0], [0.42, -22], [0.6, -10], [0.82, 24]],
      elbow: [[0, 6], [0.4, 8], [0.55, 60], [0.72, 55], [0.9, 10]],
      wrist: [[0, 0], [0.4, 6], [0.55, 100], [0.72, 60], [0.9, 0]],
      fetlock: [[0, -5], [0.2, -28], [0.42, -10], [0.55, 60], [0.82, 6]],
    },
    hind: {
      hip: [[0, 22], [0.22, 4], [0.42, -20], [0.6, -8], [0.82, 22]],
      knee: [[0, 14], [0.4, 6], [0.55, 45], [0.72, 45], [0.9, 16]],
      hock: [[0, 14], [0.2, 24], [0.42, 4], [0.55, 55], [0.72, 45], [0.9, 14]],
      fetlock: [[0, -5], [0.2, -26], [0.42, -8], [0.55, 55], [0.82, 6]],
    },
    spine: { body: still(0), lift: [[0, 0], [0.25, 0.025], [0.5, 0], [0.75, 0.025]], neck: still(4), head: still(-6), tail: still(25), tail2: still(10) },
  },
  gallop: {
    offsets: { hindRight: 0, hindLeft: 0.1, frontRight: 0.3, frontLeft: 0.42 },
    front: {
      scapula: [[0, 12], [0.14, 0], [0.26, -14], [0.5, -4], [0.75, 16]],
      shoulder: [[0, 20], [0.14, -4], [0.26, -34], [0.42, -28], [0.6, 18], [0.8, 34]],
      elbow: [[0, 8], [0.14, 4], [0.26, 14], [0.42, 70], [0.6, 80], [0.8, 30], [0.92, 8]],
      wrist: [[0, 0], [0.18, 0], [0.28, 30], [0.42, 125], [0.6, 105], [0.78, 12], [0.92, 0]],
      fetlock: [[0, -6], [0.12, -42], [0.26, -10], [0.42, 70], [0.62, 50], [0.8, 4]],
    },
    hind: {
      hip: [[0, 36], [0.14, 14], [0.3, -30], [0.46, -26], [0.66, 14], [0.84, 40]],
      knee: [[0, 34], [0.14, 30], [0.3, 0], [0.46, 40], [0.66, 70], [0.84, 50]],
      hock: [[0, 32], [0.14, 40], [0.3, 0], [0.46, 50], [0.66, 80], [0.84, 50]],
      fetlock: [[0, -6], [0.12, -40], [0.3, -12], [0.46, 50], [0.68, 60], [0.86, 6]],
    },
    spine: {
      body: [[0, -4], [0.2, 2], [0.42, 7], [0.6, 3], [0.8, -5]],
      pelvis: [[0, 10], [0.25, -6], [0.55, -4], [0.8, 12]],
      lift: [[0, 0.0], [0.2, -0.01], [0.45, 0.02], [0.7, 0.07], [0.88, 0.04]],
      neck: [[0, 8], [0.25, -2], [0.5, -8], [0.75, 4]],
      head: [[0, 10], [0.25, 14], [0.5, 16], [0.75, 8]],
      tail: [[0, 48], [0.25, 56], [0.5, 50], [0.75, 42]],
      tail2: [[0, -8], [0.25, -2], [0.5, -12], [0.75, -16]],
      tail3: [[0, -4], [0.25, -10], [0.5, -2], [0.75, 4]],
    },
  },
};

const STILLS: Record<"stand" | "leap" | "rear" | "graze", Pose> = {
  stand: {},
  leap: {
    body: 14, lift: 0.22, neck: 10, head: -6, tail: 40, tail2: 20,
    "frontLeft.shoulder": 70, "frontLeft.elbow": 90, "frontLeft.wrist": 150, "frontLeft.fetlock": 60,
    "frontRight.shoulder": 66, "frontRight.elbow": 84, "frontRight.wrist": 145, "frontRight.fetlock": 55,
    "hindLeft.hip": -60, "hindLeft.knee": -20, "hindLeft.hock": -20, "hindLeft.fetlock": 30,
    "hindRight.hip": -56, "hindRight.knee": -16, "hindRight.hock": -18, "hindRight.fetlock": 28,
  },
  rear: {
    body: 48, neck: 6, head: 8, tail: 20, pelvis: 18,
    "frontLeft.shoulder": 50, "frontLeft.elbow": 100, "frontLeft.wrist": 120, "frontLeft.fetlock": 40,
    "frontRight.shoulder": 30, "frontRight.elbow": 70, "frontRight.wrist": 130, "frontRight.fetlock": 50,
    "hindLeft.hip": 30, "hindLeft.knee": 30, "hindLeft.hock": 40, "hindLeft.fetlock": -20,
    "hindRight.hip": 40, "hindRight.knee": 40, "hindRight.hock": 50, "hindRight.fetlock": -24,
  },
  graze: { neck: -55, neck2: -20, head: -25, tail: 4, "frontLeft.shoulder": 6, "frontRight.shoulder": -8, "hindLeft.hip": -6, "hindRight.hip": 8 },
};

export type QuadrupedOptions = { pose?: Gait; phase?: number; joints?: Pose; view?: View; antlers?: number };

function tine(a: Vec3, b: Vec3, ra: number, rb: number): Shape {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), d: Vec3 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l];
  const u0: Vec3 = [d[1], -d[0], 0], ul = Math.hypot(...u0) || 1, u: Vec3 = [u0[0] / ul, u0[1] / ul, 0];
  const v: Vec3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  const ring = (o: Vec3, r: number) => [0, 1, 2, 3].map((i): Vec3 => {
    const c = r * Math.cos(0.4 + (i * Math.PI) / 2), s = r * Math.sin(0.4 + (i * Math.PI) / 2);
    return [o[0] + u[0] * c + v[0] * s, o[1] + u[1] * c + v[1] * s, o[2] + u[2] * c + v[2] * s];
  });
  return hull([...ring(a, ra), ...ring(b, rb)]);
}

function antler(side: number, grow: number): Shape {
  const at = (p: Vec3): Vec3 => [p[0] * grow, p[1] * grow, side * (0.03 + p[2] * grow)];
  const beam: Vec3[] = [[0, 0, 0], [0.08, 0.2, 0.12], [0.07, 0.42, 0.17], [-0.06, 0.58, 0.15]];
  return union(
    ...beam.slice(1).map((p, i) => tine(at(beam[i] ?? p), at(p), 0.046 - i * 0.004, 0.042 - i * 0.004)),
    tine(at([0.05, 0.1, 0.07]), at([-0.13, 0.17, 0.1]), 0.038, 0.034),
    tine(at([0.08, 0.3, 0.15]), at([-0.07, 0.4, 0.2]), 0.037, 0.034),
    tine(at([0.07, 0.42, 0.17]), at([0.17, 0.6, 0.2]), 0.037, 0.034),
  );
}

function antlersOf(x: unknown, species: Species): number {
  if (x === undefined) return species === "deer" ? 1 : 0;
  if (species !== "deer") fail(FN, `antlers grow only on "deer"; for horns on a ${species} add them with on("head", shape)`);
  if (typeof x !== "number" || !Number.isFinite(x) || x < 0 || x > 1) fail(FN, `antlers must be a number from 0 (a doe, none) to 1 (a full crown), got ${JSON.stringify(x)}`);
  return x;
}

export const QUADRUPED_VIEW: ViewRule = { yaw: [0, 45], pitch: [-10, 35], why: "a four-legged animal turned more than 45° from side-on stacks its legs behind each other and its body shortens into a blob; from below it shows its belly, from far above its back" };

const CYCLIC: readonly Gait[] = ["walk", "trot", "gallop"];

function gaitPose(gait: Gait, phase: number): Record<string, number> {
  if (gait !== "walk" && gait !== "trot" && gait !== "gallop") return { ...STILLS[gait] };
  const g = GAIT[gait], out: Record<string, number> = {};
  for (const [k, keys] of Object.entries(g.spine)) out[k] = loop(keys, phase);
  for (const leg of LEGS)
    for (const side of SIDES) {
      const u = phase - g.offsets[`${leg}${side}`];
      for (const [j, keys] of Object.entries(g[leg])) out[legName(leg, side, j)] = loop(keys, u);
    }
  return out;
}

export function quadruped(species: Species, options: QuadrupedOptions = {}): Rig {
  const kindName = pick(FN, "species", species, SPECIES, `. For another four-legged animal start from the closest one (a dog or wolf: "bigcat"; a goat, antelope or moose: "deer"; a donkey, zebra or bull: "horse") and change it with on(), at() and joints`);
  if (!isRecord(options)) fail(FN, `options must be { pose?, phase?, joints? }, got ${Array.isArray(options) ? "a list" : String(options)}`);
  const extra = Object.keys(options).filter((k) => !["pose", "phase", "joints", "view", "antlers"].includes(k));
  if (extra.length) fail(FN, `unknown option ${JSON.stringify(extra[0])}; options are pose, phase, joints, view and antlers`);
  const crown = antlersOf(options.antlers, kindName);
  const gait = options.pose === undefined ? "stand" : pick(FN, "pose", options.pose, GAITS, `. walk, trot and gallop are cycles you move through with phase from 0 to 1`);
  if (options.phase !== undefined && !CYCLIC.includes(gait)) fail(FN, `phase only moves the cycles walk, trot and gallop; pose ${JSON.stringify(gait)} is a still, so leave phase out or change it with joints`);
  const phase = phaseOf(FN, options.phase);
  const kind = PROFILES[kindName];
  const joints = skeleton(kind.bones);
  const dofs = dofsOf(joints);
  dofs.set("lift", { axis: [0, 1, 0], min: -0.5, max: 0.5, means: "raises the whole body, as a share of its height at the withers" });
  const base = parsePose(FN, dofs, gaitPose(gait, phase), `pose "${gait}"`);
  const given = options.joints === undefined ? new Map<string, number>() : parsePose(FN, dofs, options.joints, "joints");
  const angles = new Map([...base, ...given]);
  const height = kind.bones.chest[1];
  const frames = solve(joints, angles, { o: [0, (angles.get("lift") ?? 0) * height, 0], m: viewOf(FN, options.view, QUADRUPED_VIEW) });
  return rigOf(`quadruped ${kindName}`, FN, joints.map((j) => j.name), frames, (t) => {
    const body = fleshShape(t, fleshOf(kind));
    return crown > 0.05 ? union(body, t.on("head", union(antler(1, crown), antler(-1, crown)).at(0.02, 0.07, 0)).tone(0.9)) : body;
  });
}

export const describeSpecies = (s: Species) => PROFILES[s].build;
