import { box, capsule, smoothUnion, sphere, union, type Shape, type Vec3 } from "../scene.ts";
import { applyM, fail, isRecord, mulM, parsePose, pick, plus, rigOf, times, turnAbout, type Dof, type Frame, type M3, type Pose, type Rig, type Tools } from "../rig.ts";

const FN = "hand";
const MM = 0.01;
const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1];
const rx = (d: number) => turnAbout(X, d), ry = (d: number) => turnAbout(Y, d), rz = (d: number) => turnAbout(Z, d);
const chain = (...ms: M3[]) => ms.reduce((a, b) => mulM(a, b));
const lerp3 = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const clampTo = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export const FINGERS = ["index", "middle", "ring", "little"] as const;
type Finger = (typeof FINGERS)[number];

const BONES: Record<Finger, { cmc: Vec3; angle: number; metacarpal: number; phalanges: Vec3; radii: readonly [number, number, number, number]; knuckle: number; converge: number; cup: number }> = {
  index: { cmc: [15, 24, -4], angle: 9, metacarpal: 68, phalanges: [39.8, 22.4, 15.8], radii: [10.0, 8.9, 7.9, 6.9], knuckle: 12.2, converge: -5, cup: 0 },
  middle: { cmc: [3, 31, 0], angle: 1, metacarpal: 64, phalanges: [44.6, 28.4, 19.0], radii: [10.3, 9.2, 8.2, 7.1], knuckle: 12.6, converge: 0, cup: 0 },
  ring: { cmc: [-8, 28, -3], angle: -7.5, metacarpal: 58, phalanges: [41.1, 26.6, 17.8], radii: [9.7, 8.7, 7.7, 6.7], knuckle: 11.8, converge: 4, cup: 7 },
  little: { cmc: [-18, 24, -8], angle: -16, metacarpal: 53, phalanges: [32.7, 18.1, 15.5], radii: [8.6, 7.7, 6.8, 6.0], knuckle: 10.6, converge: 9, cup: 16 },
};
const PLATE = { center: [-2, 52, -6] satisfies Vec3, half: [19, 26, 4] satisfies Vec3, round: 8 };
const THUMB = { cmc: [21, 16, -7] satisfies Vec3, bones: [46, 31.6, 22.4] satisfies Vec3, radii: [13.0, 11.2, 10.2, 8.8] };
const HAND_LENGTH = Math.hypot(...BONES.middle.cmc) + BONES.middle.metacarpal + BONES.middle.phalanges.reduce((s, x) => s + x, 0) + BONES.middle.radii[3];
const FOREARM = {
  length: 1.35 * HAND_LENGTH,
  distal: 10,
  wrist: [28, 28, 18, 19],
  belly: [51, 40, 30, 34],
  elbow: [39, 36, 31, 26],
  peak: [0.6, 0.5, 0.55, 0.5],
  ulna: { at: [-20, -12, 10] satisfies Vec3, r: 9 },
  olecranon: { at: [-6, 4, 22] satisfies Vec3, r: 14 },
};

const dof = (min: number, max: number, means: string): Dof => ({ axis: Z, min, max, means });
const DOFS = new Map<string, Dof>([
  ["arm.yaw", dof(-180, 180, "turns the forearm about the vertical")],
  ["arm.pitch", dof(-120, 120, "tips the forearm toward or away from you")],
  ["arm.roll", dof(-120, 120, "leans the forearm left or right in the picture")],
  ["arm.pron", dof(-90, 180, "turns the palm about the forearm: 0 palm toward you, 90 the thumb toward you")],
  ["wrist.flex", dof(-70, 80, "positive bends the hand toward the palm")],
  ["wrist.dev", dof(-20, 35, "tilts the hand toward the thumb (positive) or the little finger")],
  ...FINGERS.flatMap((f): [string, Dof][] => [
    [`${f}.mcp`, dof(-20, 90, "bends the finger at the knuckle, 90 a right angle")],
    [`${f}.spread`, dof(-20, 20, "fans the finger toward the thumb (positive) or away")],
    [`${f}.pip`, dof(0, 110, "bends the middle joint")],
    [`${f}.dip`, dof(-5, 80, "bends the last joint; left out it follows the middle joint at two thirds")],
  ]),
  ["thumb.cmc", dof(-30, 60, "swings the thumb out to the side of the hand")],
  ["thumb.abd", dof(0, 70, "lifts the thumb out in front of the palm")],
  ["thumb.mcp", dof(0, 60, "bends the thumb's middle joint")],
  ["thumb.ip", dof(-15, 80, "bends the thumb's tip joint")],
]);

type Curl = readonly [number, number, number];
const OPEN: readonly Curl[] = [[4, 8, 5], [3, 0, 4], [5, -7, 6], [8, -16, 8]];
const CURL: Curl = [88, 0, 98];
const HELD = (spr = 0): Curl => [84, spr, 96];
const STRAIGHT = (spr = 0): Curl => [2, spr, 2];

function define(o: { arm: readonly [number, number, number, number]; wrist?: readonly [number, number]; fingers: readonly Curl[]; thumb: readonly [number, number, number, number] }): Record<string, number> {
  const out: Record<string, number> = { "arm.roll": o.arm[0], "arm.pitch": o.arm[1], "arm.yaw": o.arm[2], "arm.pron": o.arm[3], "wrist.flex": o.wrist?.[0] ?? 0, "wrist.dev": o.wrist?.[1] ?? 0 };
  FINGERS.forEach((f, i) => {
    const [mcp, spr, pip] = o.fingers[i]!;
    Object.assign(out, { [`${f}.mcp`]: mcp, [`${f}.spread`]: spr, [`${f}.pip`]: pip, [`${f}.dip`]: pip * 0.67 });
  });
  [out["thumb.cmc"], out["thumb.abd"], out["thumb.mcp"], out["thumb.ip"]] = o.thumb;
  return out;
}

export const HAND_POSES = ["open", "wave", "point", "one", "two", "three", "four", "five", "peace", "thumbsUp", "fist"] as const;
export type HandPose = (typeof HAND_POSES)[number];

const POSES: Record<HandPose, Record<string, number>> = {
  open: define({ arm: [8, 8, -4, 0], fingers: OPEN, thumb: [44, 18, 6, 4] }),
  wave: define({ arm: [12, 8, 22, 0], wrist: [-8, 0], fingers: OPEN, thumb: [44, 18, 6, 4] }),
  point: define({ arm: [65, 22.5, 0, 3.5], wrist: [27, -11], fingers: [STRAIGHT(2), CURL, CURL, CURL], thumb: [-5, 47, 22, 30] }),
  one: define({ arm: [8, 8, -4, 0], fingers: [STRAIGHT(2), HELD(), HELD(), HELD()], thumb: [-5, 48, 18, 24] }),
  two: define({ arm: [8, 8, -4, 0], fingers: [STRAIGHT(6), STRAIGHT(-2), HELD(), HELD()], thumb: [-10, 45, 18, 26] }),
  three: define({ arm: [8, 8, -4, 0], fingers: [STRAIGHT(7), STRAIGHT(0), STRAIGHT(-7), HELD()], thumb: [-22, 30, 14, 18] }),
  four: define({ arm: [8, 8, -4, 0], fingers: [STRAIGHT(8), STRAIGHT(0), STRAIGHT(-7), STRAIGHT(-14)], thumb: [-4, 30, 55, 20] }),
  five: define({ arm: [8, 8, -4, 0], fingers: OPEN, thumb: [44, 18, 6, 4] }),
  peace: define({ arm: [8, 6, 2, -6], fingers: [STRAIGHT(15), STRAIGHT(-14), HELD(), HELD()], thumb: [-10, 45, 18, 26] }),
  thumbsUp: define({ arm: [75, 25, -5, 34.7], wrist: [38, 0], fingers: [CURL, CURL, CURL, CURL], thumb: [48, 6, 0, -12] }),
  fist: define({ arm: [10, 6, 4, 0], wrist: [6, 0], fingers: [CURL, CURL, CURL, CURL], thumb: [-5, 47, 26, 34] }),
};

const STAGGER = 0.045;
const RAMP = { arm: 0.48, wrist: 0.42, finger: 0.34, thumb: 0.36 };

function between(from: Record<string, number>, to: Record<string, number>, t: number): Record<string, number> {
  const flex = (q: Record<string, number>, f: Finger) => (q[`${f}.mcp`] ?? 0) + (q[`${f}.pip`] ?? 0);
  const closing = FINGERS.map((f) => flex(to, f) > flex(from, f) + 10), opening = FINGERS.map((f) => flex(to, f) < flex(from, f) - 10);
  const anyClose = closing.some(Boolean);
  const timing = (key: string): readonly [number, number] => {
    if (key.startsWith("arm.")) return [0, RAMP.arm];
    if (key.startsWith("wrist.")) return [0, RAMP.wrist];
    if (key.startsWith("thumb.")) return [anyClose ? 0.2 : 0.06, RAMP.thumb];
    const i = FINGERS.findIndex((f) => key.startsWith(`${f}.`));
    return [0.1 + (closing[i] ? (FINGERS.length - 1 - i) * STAGGER : opening[i] ? i * STAGGER : STAGGER), RAMP.finger];
  };
  const keys = [...DOFS.keys()];
  const total = Math.max(...keys.map((k) => timing(k)[0] + timing(k)[1]));
  const now = t * total, out: Record<string, number> = {};
  for (const k of keys) {
    const [delay, ramp] = timing(k), x = clampTo((now - delay) / ramp, 0, 1), e = x * x * x * (x * (x * 6 - 15) + 10);
    out[k] = (from[k] ?? 0) + ((to[k] ?? 0) - (from[k] ?? 0)) * e;
  }
  return out;
}

export type HandOptions = { pose?: HandPose; to?: HandPose; t?: number; forearm?: number; joints?: Pose };

const FLIP: M3 = [1, 0, 0, 0, 1, 0, 0, 0, -1];
const flipV = (v: Vec3): Vec3 => [v[0], v[1], -v[2]];
const flipM = (m: M3): M3 => mulM(mulM(FLIP, m), FLIP);

function solveHand(q: Map<string, number>, reach: number) {
  const g = (n: string) => q.get(n) ?? 0;
  const arm = chain(ry(g("arm.yaw")), rx(g("arm.pitch")), rz(g("arm.roll")));
  const radius = mulM(arm, ry(g("arm.pron"))), ulna = mulM(arm, ry(g("arm.pron") * 0.2));
  const H = chain(radius, rz(g("wrist.dev")), rx(-g("wrist.flex")));
  const world = (m: M3) => (p: Vec3): Vec3 => flipV(applyM(m, times(p, MM)));
  const hw = world(H);
  const frames = new Map<string, Frame>();
  const put = (name: string, local: Vec3, m: M3) => frames.set(name, { o: hw(local), m: flipM(mulM(H, m)) });
  const fingers = FINGERS.map((name) => {
    const F = BONES[name];
    const mcp = g(`${name}.mcp`), pip = g(`${name}.pip`), dip = q.has(`${name}.dip`) ? g(`${name}.dip`) : pip * 0.67;
    const bend = clampTo(mcp / 90, 0, 1), cup = rx(-F.cup * bend);
    const head = plus(F.cmc, applyM(mulM(cup, rz(-F.angle)), [0, F.metacarpal, 0]));
    const spr = g(`${name}.spread`) * (1 - 0.75 * bend) + F.converge * bend;
    let m = chain(cup, rz(-(F.angle * 0.4 + spr)), rx(-mcp));
    put(`${name}.mcp`, head, m);
    const p1 = plus(head, applyM(m, [0, F.phalanges[0], 0]));
    m = mulM(m, rx(-pip));
    put(`${name}.pip`, p1, m);
    const p2 = plus(p1, applyM(m, [0, F.phalanges[1], 0]));
    m = mulM(m, rx(-dip));
    put(`${name}.dip`, p2, m);
    const p3 = plus(p2, applyM(m, [0, F.phalanges[2], 0]));
    put(`${name}.tip`, p3, m);
    return { F, pts: [head, p1, p2, p3].map(hw) };
  });
  const radial = g("thumb.cmc"), palmar = g("thumb.abd"), pron = 55 + 0.45 * palmar + 0.55 * (45 - radial);
  let T = chain(rz(-radial), rx(-palmar), ry(pron));
  const t0 = THUMB.cmc;
  put("thumb.cmc", t0, T);
  const t1 = plus(t0, applyM(T, [0, THUMB.bones[0], 0]));
  T = mulM(T, rx(-g("thumb.mcp")));
  put("thumb.mcp", t1, T);
  const t2 = plus(t1, applyM(T, [0, THUMB.bones[1], 0]));
  T = mulM(T, rx(-g("thumb.ip")));
  put("thumb.ip", t2, T);
  const t3 = plus(t2, applyM(T, [0, THUMB.bones[2], 0]));
  put("thumb.tip", t3, T);
  frames.set("wrist", { o: hw([0, 0, 0]), m: flipM(H) });
  const length = FOREARM.length * reach;
  const elbow = world(arm)([0, -length, 0]);
  frames.set("elbow", { o: elbow, m: flipM(arm) });
  const thumb = [t0, t1, t2, t3].map(hw);
  const palm = {
    knuckles: FINGERS.map((name, i) => [hw(plus(BONES[name].cmc, [0, 0, -2])), hw(plus(headOf(name, q), [0, 0, -1]))] as const),
    thenar: [hw([7, 26, -12]), hw(plus(lerp3(t0, t1, 0.5), [-4, 0, -5]))] as const,
    hypothenar: [hw([-17, 24, -9]), hw([-27, 62, -8])] as const,
    heel: [hw([16, 12, -3]), hw([-16, 12, -3])] as const,
  };
  const forearm = { distal: world(radius)([0, -FOREARM.distal, 0]), elbow, x: flipV(applyM(radius, X)), ulnaX: flipV(applyM(ulna, X)), ulna: world(ulna)(FOREARM.ulna.at), olecranon: world(ulna)(plus(FOREARM.olecranon.at, [0, -length, 0])), reach };
  return { frames, fingers, thumb, palm, forearm };
}

function headOf(name: Finger, q: Map<string, number>): Vec3 {
  const F = BONES[name], bend = clampTo((q.get(`${name}.mcp`) ?? 0) / 90, 0, 1);
  return plus(F.cmc, applyM(mulM(rx(-F.cup * bend), rz(-F.angle)), [0, F.metacarpal, 0]));
}

const limb = (a: Vec3, b: Vec3, ra: number, rb: number): Shape => capsule(a, b, ra * MM, rb * MM);

function forearmShape(f: ReturnType<typeof solveHand>["forearm"]): Shape {
  const section = (h: number) => FOREARM.wrist.map((w, i) => {
    const c = FOREARM.peak[i]!, k = clampTo(h / c, 0, 1), x = clampTo((h - c) / (1 - c), 0, 1);
    return w + (FOREARM.belly[i]! - w) * (1 - (1 - k) * (1 - k)) - (FOREARM.belly[i]! - FOREARM.elbow[i]!) * x * x * (3 - 2 * x);
  });
  const steps = 7;
  const pieces = Array.from({ length: steps + 1 }, (_, i) => {
    const h = i / steps, [xp, xn, zp, zn] = section(h * f.reach), r = ((xp! + xn! + zp! + zn!) / 4) * MM;
    return lerp3(f.distal, f.elbow, h).concat(r);
  });
  return smoothUnion(
    ...pieces.slice(1).map((p, i) => {
      const a = pieces[i]!;
      return capsule([a[0]!, a[1]!, a[2]!], [p[0]!, p[1]!, p[2]!], a[3]!, p[3]!);
    }),
    sphere(FOREARM.ulna.r * MM).at(...f.ulna),
    ...(f.reach === 1 ? [sphere(FOREARM.olecranon.r * MM).at(...f.olecranon)] : []),
    0.03,
  );
}

function handShape(s: ReturnType<typeof solveHand>, t: Tools): Shape {
  const p = s.palm;
  const plate = t.on("wrist", box(times(plus(times(PLATE.half, 2), [2 * PLATE.round, 2 * PLATE.round, 2 * PLATE.round]), MM), PLATE.round * MM).at(...flipV(times(PLATE.center, MM))));
  const palm = smoothUnion(
    forearmShape(s.forearm),
    capsule(p.heel[0], p.heel[1], 0.155),
    plate,
    ...p.knuckles.map(([a, b], i) => capsule(a, b, BONES[FINGERS[i]!].knuckle * 1.02 * MM, BONES[FINGERS[i]!].knuckle * MM)),
    capsule(p.thenar[0], p.thenar[1], 0.15, 0.115),
    capsule(p.hypothenar[0], p.hypothenar[1], 0.13, 0.1),
    limb(s.thumb[0]!, s.thumb[1]!, THUMB.radii[0]!, THUMB.radii[1]!),
    ...s.fingers.map(({ F, pts }) => limb(pts[0]!, pts[1]!, F.radii[0], F.radii[1])),
    0.08,
  );
  const rest = union(
    limb(s.thumb[1]!, s.thumb[2]!, THUMB.radii[1]!, THUMB.radii[2]!),
    limb(s.thumb[2]!, s.thumb[3]!, THUMB.radii[2]!, THUMB.radii[3]!),
    ...s.fingers.flatMap(({ F, pts }) => [limb(pts[1]!, pts[2]!, F.radii[1], F.radii[2]), limb(pts[2]!, pts[3]!, F.radii[2], F.radii[3])]),
  );
  return union(palm, rest);
}

export function hand(options: HandOptions = {}): Rig {
  if (!isRecord(options)) fail(FN, `options must be { pose?, to?, t?, forearm?, joints? }, got ${Array.isArray(options) ? "a list" : String(options)}`);
  const extra = Object.keys(options).filter((k) => !["pose", "to", "t", "forearm", "joints"].includes(k));
  if (extra.length) fail(FN, `unknown option ${JSON.stringify(extra[0])}; options are pose, to, t, forearm and joints`);
  const reach = options.forearm ?? 1;
  if (typeof reach !== "number" || !Number.isFinite(reach) || reach < 0.2 || reach > 1) fail(FN, `forearm is how much of the forearm to draw, from 0.2 (a stub at the wrist) to 1 (up to the elbow), got ${String(reach)}`);
  const from = options.pose === undefined ? "open" : pick(FN, "pose", options.pose, HAND_POSES);
  let base = POSES[from];
  if (options.to !== undefined || options.t !== undefined) {
    if (options.to === undefined) fail(FN, "t moves from pose to another pose: give to as well, for example { pose: \"open\", to: \"fist\", t: 0.5 }");
    const to = pick(FN, "pose", options.to, HAND_POSES);
    const t = options.t ?? 0;
    if (typeof t !== "number" || !Number.isFinite(t) || t < 0 || t > 1) fail(FN, `t must be a number from 0 (all ${JSON.stringify(from)}) to 1 (all ${JSON.stringify(to)}), got ${String(t)}`);
    base = between(POSES[from], POSES[to], t);
  }
  const given = options.joints === undefined ? new Map<string, number>() : parsePose(FN, DOFS, options.joints, "joints");
  for (const f of FINGERS) if (given.has(`${f}.pip`) && !given.has(`${f}.dip`)) given.set(`${f}.dip`, given.get(`${f}.pip`)! * 0.67);
  const q = new Map([...parsePose(FN, DOFS, base, `pose "${from}"`), ...given]);
  const solved = solveHand(q, reach);
  return rigOf("hand", FN, [...solved.frames.keys()], solved.frames, (t) => handShape(solved, t));
}
