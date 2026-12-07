import type { Vec3 } from "../scene.ts";
import { dofsOf, fail, viewOf, type View, type ViewRule, fleshShape, isRecord, loop, parsePose, phaseOf, pick, rigOf, solve, turnAbout, type Dof, type Flesh, type JointSpec, type Mass, type Pose, type Rig } from "../rig.ts";

const FN = "human";
export const BUILDS = ["athletic", "slender", "heavy"] as const;
export type Build = (typeof BUILDS)[number];
export const HUMAN_POSES = ["stand", "contrapposto", "walk", "run", "wave", "victory", "think"] as const;
export type HumanPose = (typeof HUMAN_POSES)[number];

const X: Vec3 = [1, 0, 0], NX: Vec3 = [-1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1], NZ: Vec3 = [0, 0, -1];
const dof = (axis: Vec3, min: number, max: number, means: string): Dof => ({ axis, min, max, means });
const SIDES = ["Left", "Right"] as const;
type Side = (typeof SIDES)[number];

function skeleton(): JointSpec[] {
  const out: JointSpec[] = [
    { name: "pelvis", parent: null, at: [0, 0.95, 0], bend: dof(X, -90, 90, "leans the whole body toward you"), spread: dof(NZ, -45, 45, "tilts the whole body to its left"), twist: dof(Y, -180, 180, "turns the whole body; positive turns its front to the picture's right") },
    { name: "spine", parent: "pelvis", at: [0, 1.1, 0], bend: dof(X, -30, 60, "bends the waist forward"), spread: dof(NZ, -30, 30, "bends the waist to its left"), twist: dof(Y, -45, 45, "twists the waist") },
    { name: "chest", parent: "spine", at: [0, 1.28, 0], bend: dof(X, -30, 45, "bends the chest forward"), spread: dof(NZ, -20, 20, "tilts the chest to its left"), twist: dof(Y, -40, 40, "twists the chest") },
    { name: "neck", parent: "chest", at: [0, 1.5, 0.01], bend: dof(X, -40, 50, "bends the neck forward"), twist: dof(Y, -60, 60, "turns the neck") },
    { name: "head", parent: "neck", at: [0, 1.6, 0.02], bend: dof(X, -40, 50, "nods the head down"), spread: dof(NZ, -30, 30, "tilts the head to its left"), twist: dof(Y, -70, 70, "turns the face; positive toward the picture's right") },
    { name: "crown", parent: "head", at: [0, 1.76, 0.0] },
  ];
  for (const side of SIDES) {
    const s = side === "Left" ? 1 : -1, n = (j: string) => `${j}${side}`;
    const out1: Vec3 = side === "Left" ? Z : NZ;
    out.push(
      { name: n("shoulder"), parent: "chest", at: [0.19 * s, 1.44, 0], bend: dof(NX, -60, 180, "raises the arm forward; 180 straight up"), spread: dof(out1, -20, 180, "raises the arm out to the side; 90 level"), twist: dof([0, s, 0], -90, 90, "rolls the arm") },
      { name: n("elbow"), parent: n("shoulder"), at: [0.21 * s, 1.16, -0.01], bend: dof(NX, 0, 150, "bends the elbow") },
      { name: n("wrist"), parent: n("elbow"), at: [0.22 * s, 0.9, 0.0], bend: dof(NX, -70, 80, "bends the hand toward the palm"), twist: dof([0, s, 0], -90, 90, "turns the hand") },
      { name: n("fingers"), parent: n("wrist"), at: [0.22 * s, 0.72, 0.0] },
      { name: n("hip"), parent: "pelvis", at: [0.1 * s, 0.9, 0], bend: dof(NX, -40, 130, "raises the thigh forward"), spread: dof(out1, -15, 60, "swings the leg out to the side"), twist: dof([0, s, 0], -40, 40, "turns the knee out") },
      { name: n("knee"), parent: n("hip"), at: [0.1 * s, 0.5, 0.01], bend: dof(X, 0, 150, "bends the knee") },
      { name: n("ankle"), parent: n("knee"), at: [0.1 * s, 0.08, -0.01], bend: dof(X, -30, 60, "points the toes") },
      { name: n("toe"), parent: n("ankle"), at: [0.11 * s, 0.02, 0.16] },
    );
  }
  return out;
}

const seg = (from: string | readonly [string, Vec3], to: string | readonly [string, Vec3], r0: number, r1: number): Mass => ({ kind: "seg", from, to, r: [r0, r1] });
const blob = (on: string, at: Vec3, radii: Vec3, turn?: Vec3): Mass => (turn ? { kind: "blob", on, at, radii, turn } : { kind: "blob", on, at, radii });

const BUILD: Record<Build, { muscle: number; girth: number; limb: number }> = {
  athletic: { muscle: 1, girth: 1, limb: 1 },
  slender: { muscle: 0.8, girth: 0.88, limb: 0.86 },
  heavy: { muscle: 1.05, girth: 1.25, limb: 1.12 },
};

function flesh(b: Build): Flesh {
  const k = BUILD[b], g = (v: Vec3, f = k.girth): Vec3 => [v[0] * f, v[1], v[2] * f];
  const arm = (side: Side): Mass[] => {
    const s = side === "Left" ? 1 : -1, n = (j: string) => `${j}${side}`;
    return [
      blob(n("shoulder"), [0.02 * s, -0.02, 0], g([0.075, 0.07, 0.07], k.muscle)),
      seg([n("shoulder"), [0, -0.04, 0]], n("elbow"), 0.052 * k.limb, 0.038 * k.limb),
      blob(n("shoulder"), [0.01 * s, -0.13, 0.015], [0.04 * k.muscle, 0.075, 0.042 * k.muscle]),
      seg(n("elbow"), [n("wrist"), [0, 0.01, 0]], 0.04 * k.limb, 0.026 * k.limb),
      blob(n("elbow"), [0, -0.06, 0.005], [0.042 * k.muscle, 0.07, 0.036 * k.muscle]),
      blob(n("wrist"), [0.0, -0.085, 0.005], [0.028, 0.075, 0.045], [0, 90 * s, 0]),
      seg([n("wrist"), [0, -0.03, 0.035]], [n("wrist"), [0.012 * s, -0.09, 0.06]], 0.014, 0.011),
    ];
  };
  const leg = (side: Side): Mass[] => {
    const s = side === "Left" ? 1 : -1, n = (j: string) => `${j}${side}`;
    return [
      seg([n("hip"), [0.01 * s, 0.02, 0]], [n("knee"), [0, 0.03, 0]], 0.088 * k.limb, 0.052 * k.limb),
      blob(n("hip"), [0.015 * s, -0.17, 0.025], [0.07 * k.muscle, 0.17, 0.07 * k.muscle]),
      blob(n("knee"), [0, 0.0, 0.025], [0.045, 0.045, 0.035]),
      seg(n("knee"), [n("ankle"), [0, 0.02, 0]], 0.05 * k.limb, 0.03 * k.limb),
      blob(n("knee"), [0, -0.13, -0.03], [0.05 * k.muscle, 0.11, 0.05 * k.muscle]),
      seg([n("ankle"), [0, -0.03, -0.04]], [n("toe"), [0, 0.0, 0]], 0.04, 0.032),
    ];
  };
  return {
    join: 0.035,
    groups: [
      {
        k: 0.06,
        masses: [
          blob("pelvis", [0, 0.01, -0.005], g([0.16, 0.1, 0.11])),
          blob("pelvis", [0, -0.01, -0.06], g([0.14, 0.09, 0.08])),
          blob("spine", [0, 0.01, 0.0], g([0.135, 0.12, 0.1])),
          blob("chest", [0, 0.05, -0.005], g([0.165, 0.15, 0.11])),
          blob("chest", [0.065, 0.07, 0.065], [0.075 * k.muscle, 0.055, 0.04 * k.muscle], [0, 0, -12]),
          blob("chest", [-0.065, 0.07, 0.065], [0.075 * k.muscle, 0.055, 0.04 * k.muscle], [0, 0, 12]),
          blob("chest", [0, 0.17, -0.02], g([0.17, 0.05, 0.08])),
          seg(["neck", [0, -0.04, 0]], ["head", [0, 0.0, -0.01]], 0.055, 0.048),
        ],
      },
      {
        k: 0.03,
        masses: [
          blob("head", [0, 0.085, -0.01], [0.078, 0.1, 0.095]),
          blob("head", [0, 0.025, 0.04], [0.058, 0.055, 0.05]),
          blob("head", [0, 0.065, 0.095], [0.012, 0.03, 0.02], [-15, 0, 0]),
          blob("head", [0.075, 0.07, 0.0], [0.012, 0.025, 0.02]),
          blob("head", [-0.075, 0.07, 0.0], [0.012, 0.025, 0.02]),
        ],
      },
      { k: 0.025, masses: arm("Left") },
      { k: 0.025, masses: arm("Right") },
      { k: 0.03, masses: leg("Left") },
      { k: 0.03, masses: leg("Right") },
    ],
  };
}

type Keys = readonly (readonly [number, number])[];
const CYCLES: Record<"walk" | "run", Record<string, Keys>> = {
  walk: {
    hipLeft: [[0, 25], [0.5, -15]], kneeLeft: [[0, 4], [0.15, 15], [0.5, 8], [0.7, 60], [0.85, 25]], ankleLeft: [[0, -8], [0.5, 15], [0.65, 25], [0.8, 0]],
    hipRight: [[0, -15], [0.5, 25]], kneeRight: [[0, 8], [0.2, 60], [0.35, 25], [0.5, 4], [0.65, 15]], ankleRight: [[0, 15], [0.15, 25], [0.3, 0], [0.5, -8]],
    shoulderLeft: [[0, -20], [0.5, 22]], shoulderRight: [[0, 22], [0.5, -20]], elbowLeft: [[0, 10], [0.5, 30]], elbowRight: [[0, 30], [0.5, 10]],
    "spine.twist": [[0, 6], [0.5, -6]], "chest.twist": [[0, -8], [0.5, 8]], pelvis: [[0, 2], [0.25, 3], [0.5, 2], [0.75, 3]],
  },
  run: {
    hipLeft: [[0, 50], [0.3, 5], [0.5, -25], [0.7, 30]], kneeLeft: [[0, 25], [0.15, 30], [0.4, 15], [0.6, 110], [0.8, 80]], ankleLeft: [[0, -5], [0.35, 25], [0.55, 30], [0.8, 0]],
    hipRight: [[0, -25], [0.2, 30], [0.5, 50], [0.8, 5]], kneeRight: [[0, 15], [0.1, 110], [0.3, 80], [0.5, 25], [0.65, 30]], ankleRight: [[0, 25], [0.05, 30], [0.3, 0], [0.5, -5], [0.85, 25]],
    shoulderLeft: [[0, -45], [0.5, 55]], shoulderRight: [[0, 55], [0.5, -45]], elbowLeft: [[0, 80], [0.5, 100]], elbowRight: [[0, 100], [0.5, 80]],
    "shoulderLeft.spread": [[0, 10], [0.5, 10]], "shoulderRight.spread": [[0, 10], [0.5, 10]],
    pelvis: [[0, 14], [0.5, 14]], "chest.twist": [[0, -14], [0.5, 14]], "spine.twist": [[0, 8], [0.5, -8]], neck: [[0, -8], [0.5, -8]],
  },
};

const STILLS: Record<Exclude<HumanPose, "walk" | "run">, Pose> = {
  stand: { "shoulderLeft.spread": 8, "shoulderRight.spread": 8, elbowLeft: 8, elbowRight: 8 },
  contrapposto: { "pelvis.spread": -5, "chest.spread": 6, "head.spread": -4, "head.twist": 12, kneeRight: 14, hipRight: 6, "hipRight.spread": 4, "hipLeft.spread": 3, "shoulderLeft.spread": 10, "shoulderRight.spread": 6, elbowLeft: 12, elbowRight: 25, "shoulderRight.twist": 20 },
  wave: { "shoulderLeft.spread": 8, elbowLeft: 8, "shoulderRight.spread": 100, shoulderRight: 10, elbowRight: 85, "shoulderRight.twist": -40, "head.twist": -10, "chest.spread": 3 },
  victory: { "shoulderLeft.spread": 150, "shoulderRight.spread": 150, elbowLeft: 25, elbowRight: 25, "shoulderLeft.twist": -60, "shoulderRight.twist": -60, head: -18, chest: -10 },
  think: { "shoulderLeft.spread": 8, elbowLeft: 12, shoulderRight: 45, "shoulderRight.spread": -10, elbowRight: 140, wristRight: 10, head: 14, "head.spread": 6, "chest.spread": 4, kneeLeft: 10, "pelvis.spread": 3 },
};

export type HumanOptions = { pose?: HumanPose; phase?: number; build?: Build; joints?: Pose; view?: View };

export const HUMAN_VIEW: ViewRule = { yaw: [0, 180], pitch: [-15, 30], why: "from far below or above a standing figure shortens into its head or its feet" };

export function human(options: HumanOptions = {}): Rig {
  if (!isRecord(options)) fail(FN, `options must be { pose?, phase?, build?, joints? }, got ${Array.isArray(options) ? "a list" : String(options)}`);
  const extra = Object.keys(options).filter((k) => !["pose", "phase", "build", "joints", "view"].includes(k));
  if (extra.length) fail(FN, `unknown option ${JSON.stringify(extra[0])}; options are pose, phase, build, joints and view`);
  const pose = options.pose === undefined ? "stand" : pick(FN, "pose", options.pose, HUMAN_POSES, ". walk and run are cycles you move through with phase from 0 to 1");
  const build = options.build === undefined ? "athletic" : pick(FN, "build", options.build, BUILDS);
  if (options.phase !== undefined && pose !== "walk" && pose !== "run") fail(FN, `phase only moves the cycles walk and run; pose ${JSON.stringify(pose)} is a still, so leave phase out or change it with joints`);
  const phase = phaseOf(FN, options.phase);
  const joints = skeleton(), dofs = dofsOf(joints);
  const base: Record<string, number> = pose === "walk" || pose === "run" ? Object.fromEntries(Object.entries(CYCLES[pose]).map(([k, keys]) => [k, loop(keys, phase)])) : { ...STILLS[pose] };
  const given = options.joints === undefined ? new Map<string, number>() : parsePose(FN, dofs, options.joints, "joints");
  const angles = new Map([...parsePose(FN, dofs, base, `pose "${pose}"`), ...given]);
  const lift = pose === "run" ? 0.04 * Math.abs(Math.sin(phase * 2 * Math.PI)) : pose === "walk" ? 0.012 * Math.abs(Math.cos(phase * 2 * Math.PI)) : 0;
  const frames = solve(joints, angles, { o: [0, lift, 0], m: viewOf(FN, options.view, HUMAN_VIEW) });
  return rigOf(`human ${build}`, FN, joints.map((j) => j.name), frames, (t) => fleshShape(t, flesh(build)));
}
