import { hull, smoothUnion, union, type Shape, type Vec3 } from "../scene.ts";
import { dofsOf, fail, viewOf, type View, type ViewRule, fleshShape, isRecord, loop, parsePose, phaseOf, pick, rigOf, solve, turnAbout, type Dof, type JointSpec, type Mass, type Pose, type Rig, type Tools } from "../rig.ts";

const FN = "bird";
export const BIRDS = ["eagle", "swan"] as const;
export type BirdKind = (typeof BIRDS)[number];
export const BIRD_POSES = ["perch", "fly", "glide"] as const;
export type BirdPose = (typeof BIRD_POSES)[number];

const X: Vec3 = [1, 0, 0], NX: Vec3 = [-1, 0, 0], Y: Vec3 = [0, 1, 0], NY: Vec3 = [0, -1, 0], Z: Vec3 = [0, 0, 1], NZ: Vec3 = [0, 0, -1];
const dof = (axis: Vec3, min: number, max: number, means: string): Dof => ({ axis, min, max, means });
const SIDES = ["Left", "Right"] as const;
type Side = (typeof SIDES)[number];

type Plan = {
  body: Vec3; neck: Vec3; neck2: Vec3; head: Vec3; beak: Vec3; tail: Vec3; tailTip: Vec3;
  shoulder: Vec3; elbow: Vec3; wrist: Vec3; wingTip: Vec3; hip: Vec3; knee: Vec3; ankle: Vec3; toe: Vec3;
  chord: { arm: number; hand: number }; feathers: number; tailFan: number;
  torso: Vec3; breast: Vec3; neckR: readonly [number, number]; headR: number; beakR: number; beakDrop: number; legR: number;
  k: number;
};

const PLANS: Record<BirdKind, Plan> = {
  eagle: {
    body: [0, 0.62, 0], neck: [-0.2, 0.74, 0], neck2: [-0.27, 0.84, 0], head: [-0.32, 0.92, 0], beak: [-0.45, 0.88, 0], tail: [0.24, 0.56, 0], tailTip: [0.52, 0.38, 0],
    shoulder: [-0.1, 0.72, 0.1], elbow: [-0.08, 0.73, 0.42], wrist: [-0.06, 0.73, 0.74], wingTip: [-0.02, 0.72, 1.12],
    hip: [0.04, 0.5, 0.07], knee: [0.08, 0.36, 0.08], ankle: [0.02, 0.2, 0.08], toe: [-0.06, 0.16, 0.08],
    chord: { arm: 0.3, hand: 0.26 }, feathers: 6, tailFan: 5,
    torso: [0.24, 0.15, 0.14], breast: [0.13, 0.15, 0.13], neckR: [0.09, 0.07], headR: 0.075, beakR: 0.03, beakDrop: 0.05, legR: 0.03,
    k: 0.06,
  },
  swan: {
    body: [0, 0.4, 0], neck: [-0.28, 0.5, 0], neck2: [-0.34, 0.82, 0], head: [-0.36, 1.06, 0], beak: [-0.5, 1.02, 0], tail: [0.3, 0.44, 0], tailTip: [0.42, 0.5, 0],
    shoulder: [-0.16, 0.5, 0.12], elbow: [-0.14, 0.51, 0.46], wrist: [-0.12, 0.51, 0.8], wingTip: [-0.06, 0.5, 1.2],
    hip: [0.06, 0.3, 0.08], knee: [0.08, 0.2, 0.09], ankle: [0.06, 0.08, 0.09], toe: [-0.04, 0.04, 0.09],
    chord: { arm: 0.32, hand: 0.24 }, feathers: 7, tailFan: 4,
    torso: [0.32, 0.15, 0.17], breast: [0.15, 0.14, 0.15], neckR: [0.06, 0.04], headR: 0.05, beakR: 0.024, beakDrop: 0.015, legR: 0.022,
    k: 0.07,
  },
};

function skeleton(p: Plan): JointSpec[] {
  const out: JointSpec[] = [
    { name: "body", parent: null, at: p.body, bend: dof(NZ, -80, 80, "pitch: positive lifts the head end"), spread: dof(X, -60, 60, "banks: positive rolls the near wing down") },
    { name: "neck", parent: "body", at: p.neck, bend: dof(NZ, -60, 70, "raises the neck"), spread: dof(Y, -60, 60, "turns the neck toward the viewer") },
    { name: "neck2", parent: "neck", at: p.neck2, bend: dof(NZ, -70, 70, "raises the upper neck") },
    { name: "head", parent: "neck2", at: p.head, bend: dof(NZ, -60, 60, "raises the beak"), spread: dof(Y, -90, 90, "turns the head toward the viewer") },
    { name: "beak", parent: "head", at: p.beak },
    { name: "tail", parent: "body", at: p.tail, bend: dof(Z, -40, 50, "raises the tail"), spread: dof(Y, -30, 30, "swings the tail toward the viewer") },
    { name: "tailTip", parent: "tail", at: p.tailTip },
  ];
  for (const side of SIDES) {
    const s = side === "Left" ? 1 : -1, n = (j: string) => `${j}${side}`, m = (v: Vec3): Vec3 => [v[0], v[1], v[2] * s];
    out.push(
      { name: n("shoulder"), parent: "body", at: m(p.shoulder), bend: dof(side === "Left" ? NX : X, -80, 100, "lifts the wing: positive up, negative down"), spread: dof(side === "Left" ? Y : NY, -40, 100, "sweeps the wing back (positive) or forward"), twist: dof(side === "Left" ? Z : NZ, -40, 40, "tips the wing's leading edge up") },
      { name: n("elbow"), parent: n("shoulder"), at: m(p.elbow), bend: dof(side === "Left" ? NY : Y, -20, 170, "folds the forearm forward, as a resting wing does") },
      { name: n("wrist"), parent: n("elbow"), at: m(p.wrist), bend: dof(side === "Left" ? Y : NY, -20, 175, "folds the hand feathers back") },
      { name: n("wingTip"), parent: n("wrist"), at: m(p.wingTip) },
      { name: n("hip"), parent: "body", at: m(p.hip), bend: dof(NZ, -90, 60, "swings the leg forward (positive) or tucks it back") },
      { name: n("knee"), parent: n("hip"), at: m(p.knee), bend: dof(Z, -60, 90, "bends the leg") },
      { name: n("ankle"), parent: n("knee"), at: m(p.ankle), bend: dof(NZ, -60, 90, "curls the foot") },
      { name: n("toe"), parent: n("ankle"), at: m(p.toe) },
    );
  }
  return out;
}

const seg = (from: string | readonly [string, Vec3], to: string | readonly [string, Vec3], r0: number, r1: number): Mass => ({ kind: "seg", from, to, r: [r0, r1] });
const blob = (on: string, at: Vec3, radii: Vec3, turn?: Vec3): Mass => (turn ? { kind: "blob", on, at, radii, turn } : { kind: "blob", on, at, radii });

type Spot = readonly [string, Vec3];

function vane(t: Tools, root: Spot, tip: Spot, chord: readonly [number, number], thick: number, across: Vec3 = [1, 0, 0]): Shape {
  const at = (s: Spot, d: Vec3) => t.at(s[0], [s[1][0] + d[0], s[1][1] + d[1], s[1][2] + d[2]]);
  const w = (k: number): Vec3 => [across[0] * k, across[1] * k, across[2] * k];
  return hull([at(root, [0, thick, 0]), at(root, [0, -thick, 0]), at(root, w(chord[0])), at(tip, [0, thick * 0.5, 0]), at(tip, [0, -thick * 0.5, 0]), at(tip, w(chord[1]))]);
}

function bodyOf(p: Plan, t: Tools): Shape {
  const core = fleshShape(t, {
    join: 0.03,
    groups: [
      {
        k: p.k,
        masses: [
          blob("body", [0.02, 0, 0], p.torso, [0, 0, 8]),
          blob("body", [-0.14, 0.02, 0], p.breast),
          seg(["neck", [0.03, -0.02, 0]], "neck2", p.neckR[0], (p.neckR[0] + p.neckR[1]) / 2),
          seg("neck2", "head", (p.neckR[0] + p.neckR[1]) / 2, p.neckR[1]),
          blob("head", [0, 0, 0], [p.headR * 1.15, p.headR, p.headR * 0.9]),
          seg(["head", [-p.headR * 0.7, -p.beakDrop * 0.3, 0]], ["beak", [0, -p.beakDrop * 0.5, 0]], p.beakR, p.beakR * 0.35),
          seg("body", ["tail", [0, 0, 0]], p.torso[1] * 0.7, p.torso[1] * 0.35),
        ],
      },
      ...SIDES.map((side) => {
        const n = (j: string) => `${j}${side}`;
        return { k: 0.02, masses: [seg(n("hip"), n("knee"), p.legR * 1.6, p.legR), seg(n("knee"), n("ankle"), p.legR, p.legR * 0.8), seg(n("ankle"), n("toe"), p.legR * 0.8, p.legR * 0.5)] };
      }),
    ],
  });
  const wings = SIDES.flatMap((side) => {
    const n = (j: string) => `${j}${side}`, s = side === "Left" ? 1 : -1;
    const o: Vec3 = [0, 0, 0];
    const arm = smoothUnion(
      vane(t, [n("shoulder"), [-0.02, 0, -0.04 * s]], [n("elbow"), o], [p.chord.arm * 0.9, p.chord.arm], 0.035),
      vane(t, [n("elbow"), o], [n("wrist"), o], [p.chord.arm, p.chord.arm * 0.9], 0.028),
      0.03,
    );
    const span = (p.wingTip[2] - p.wrist[2]) * s;
    const primaries = Array.from({ length: p.feathers }, (_, i) => {
      const f = i / Math.max(1, p.feathers - 1);
      return vane(t, [n("wrist"), [p.chord.hand * 0.75 * f, 0, 0]], [n("wrist"), [p.chord.hand * (0.15 + 0.9 * f), -0.01 * f, span * (1 - 0.42 * f)]], [p.chord.hand * 0.2, p.chord.hand * 0.13], 0.012);
    });
    return [arm, ...primaries];
  });
  const fan = Array.from({ length: p.tailFan }, (_, i) => {
    const f = p.tailFan === 1 ? 0 : (i / (p.tailFan - 1)) * 2 - 1;
    return vane(t, ["tail", [0, 0, f * 0.03]], ["tailTip", [0.02 * (1 - Math.abs(f)), 0, f * 0.13]], [0.02, 0.045], 0.012, [0, 0, 1]);
  });
  return union(core, ...wings, ...fan);
}

type Keys = readonly (readonly [number, number])[];
const FLAP: Record<string, Keys> = {
  shoulderLeft: [[0, 70], [0.15, 50], [0.5, -55], [0.7, -30], [0.9, 55]],
  shoulderRight: [[0, 70], [0.15, 50], [0.5, -55], [0.7, -30], [0.9, 55]],
  elbowLeft: [[0, 25], [0.4, 5], [0.65, 40], [0.85, 45]],
  elbowRight: [[0, 25], [0.4, 5], [0.65, 40], [0.85, 45]],
  wristLeft: [[0, 20], [0.4, 0], [0.65, 50], [0.85, 45]],
  wristRight: [[0, 20], [0.4, 0], [0.65, 50], [0.85, 45]],
  "shoulderLeft.spread": [[0, -5], [0.5, 10], [0.75, 25]],
  "shoulderRight.spread": [[0, -5], [0.5, 10], [0.75, 25]],
  body: [[0, 4], [0.5, -2]],
  neck: [[0, -6], [0.5, -2]],
};

const TUCK = { hipLeft: -70, hipRight: -70, kneeLeft: 40, kneeRight: 40, ankleLeft: 60, ankleRight: 60 };

const STILLS: Record<"perch" | "glide", Pose> = {
  perch: { shoulderLeft: -12, shoulderRight: -12, elbowLeft: 165, elbowRight: 165, wristLeft: 170, wristRight: 170, "shoulderLeft.spread": 85, "shoulderRight.spread": 85, body: 22, tail: -20, neck: 12, head: -6 },
  glide: { ...TUCK, shoulderLeft: 6, shoulderRight: 6, elbowLeft: 8, elbowRight: 8, wristLeft: 4, wristRight: 4, "shoulderLeft.spread": 6, "shoulderRight.spread": 6, tail: 6 },
};

export type BirdOptions = { pose?: BirdPose; phase?: number; joints?: Pose; view?: View };

export const BIRD_VIEW: ViewRule = { yaw: [0, 60], pitch: [-40, 35], why: "a bird turned more than 60° from side-on folds its wings into a line and loses the head-and-tail profile that names it" };

export function bird(kind: BirdKind, options: BirdOptions = {}): Rig {
  const which = pick(FN, "bird", kind, BIRDS, `. For another bird start from the closest (a hawk, falcon or gull: "eagle"; a goose, heron or flamingo: "swan") and change it with joints, on() and at()`);
  if (!isRecord(options)) fail(FN, `options must be { pose?, phase?, joints? }, got ${Array.isArray(options) ? "a list" : String(options)}`);
  const extra = Object.keys(options).filter((k) => !["pose", "phase", "joints", "view"].includes(k));
  if (extra.length) fail(FN, `unknown option ${JSON.stringify(extra[0])}; options are pose, phase, joints and view`);
  const pose = options.pose === undefined ? "perch" : pick(FN, "pose", options.pose, BIRD_POSES, ". fly is a wingbeat you move through with phase from 0 to 1");
  if (options.phase !== undefined && pose !== "fly") fail(FN, `phase only moves the wingbeat of "fly"; pose ${JSON.stringify(pose)} is a still, so leave phase out or change it with joints`);
  const phase = phaseOf(FN, options.phase);
  const plan = PLANS[which], joints = skeleton(plan), dofs = dofsOf(joints);
  const base: Record<string, number> = pose === "fly" ? { ...TUCK, ...Object.fromEntries(Object.entries(FLAP).map(([k, keys]) => [k, loop(keys, phase)])) } : { ...STILLS[pose] };
  const given = options.joints === undefined ? new Map<string, number>() : parsePose(FN, dofs, options.joints, "joints");
  const angles = new Map([...parsePose(FN, dofs, base, `pose "${pose}"`), ...given]);
  const frames = solve(joints, angles, { o: [0, 0, 0], m: viewOf(FN, options.view, BIRD_VIEW) });
  return rigOf(`bird ${which}`, FN, joints.map((j) => j.name), frames, (t) => bodyOf(plan, t));
}
