import { expect, test } from "bun:test";
import { FINGERS, FOREARM, HAND_LENGTH, HERO, LOOP, POSES, THUMB, driver, forearmSection, poseAt, rig, skeleton, still } from "./hand.js";

type V3 = number[];
type Pose = ReturnType<typeof still>;
type Look = [number, number];
type Framing = { name: string; width: number; height: number; zoom: number; drop: number; looks: Look[] };

const MM = 0.01;
const TOL_MM = 1e-6;
const BOUND = 3.2;
const LOOKS: Look[] = [-0.45, -0.225, 0, 0.225, 0.45].flatMap((yaw) => [-0.25, -0.125, 0, 0.125, 0.25].map((pitch): Look => [yaw, pitch]));
const HERO_1280: Framing = { name: "hero 1280x800", width: 758.4, height: 740, ...HERO.wide, looks: LOOKS };
const HERO_390: Framing = { name: "hero 390 stage", width: 390, height: 439, ...HERO.narrow, looks: LOOKS };
const SIDE_1280: Framing = { name: "side panel 1280", width: 672.9, height: 740, zoom: 0.9, drop: 0, looks: [[0, 0]] };

const dist = (a: V3, b: V3) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!) / MM;
function at<T>(xs: readonly T[], i: number): T {
  const x = xs[i];
  if (x === undefined) throw new Error(`no item ${i} in a list of ${xs.length}`);
  return x;
}

const loopFrames = (): Pose[] => Array.from({ length: Math.round(LOOP * 60) }, (_, i) => poseAt(i / 60));
const stills = (): Pose[] => Object.keys(POSES).map((id) => still(id));
const driverFrames = (): Pose[] => {
  const d = driver("point");
  const out: Pose[] = [];
  const plan: [string, number][] = [["point", 1.5], ["count3", 1.5], ["thumbsUp", 1.5], ["point", 0.4], ["thumbsUp", 0.3], ["count3", 1.5]];
  for (const [next, seconds] of plan) {
    d.set(next);
    for (let i = 0; i < seconds * 60; i++) out.push(d.advance(1 / 60));
  }
  return out;
};

const REST = {
  forearm: FOREARM.length,
  carpus: FINGERS.map((F) => Math.hypot(...F.cmc)),
  fingers: FINGERS.map((F) => [F.metacarpal, ...F.phalanges]),
  thumb: THUMB.bones,
};

function measure(pose: Pose, look: Look, drop: number) {
  const j = skeleton(pose, look, drop);
  const fingers = j.fingers.map((chain) => chain.slice(1).map((p, i) => dist(at(chain, i), p)));
  const thumb = j.thumb.slice(1).map((p, i) => dist(at(j.thumb, i), p));
  const carpus = j.fingers.map((chain) => dist(j.wrist, at(chain, 0)));
  const forearm = dist(j.elbow, j.wrist);
  const middle = at(fingers, 1);
  const hand = at(carpus, 1) + middle.reduce((s, x) => s + x, 0) + at(FINGERS, 1).radii[3]!;
  const index = at(j.fingers, 0), little = at(j.fingers, 3);
  const palm = dist(at(index, 1), at(little, 1)) + at(FINGERS, 0).knuckle + at(FINGERS, 3).knuckle;
  const wrist = dist(at(j.wristSides, 0), at(j.wristSides, 1));
  return { j, fingers, thumb, carpus, forearm, hand, palm, wrist };
}

function boneError(m: ReturnType<typeof measure>) {
  const diffs = [
    Math.abs(m.forearm - REST.forearm),
    ...m.carpus.map((x, f) => Math.abs(x - REST.carpus[f]!)),
    ...m.fingers.flatMap((bones, f) => bones.map((x, b) => Math.abs(x - REST.fingers[f]![b]!))),
    ...m.thumb.map((x, b) => Math.abs(x - REST.thumb[b]!)),
  ];
  return Math.max(...diffs);
}

function outside(c: V3, r: number, f: Framing) {
  const sx = ((f.width / f.height) * 0.3) / f.zoom, sy = 0.3 / f.zoom, depth = c[2]! + 5;
  return Math.max((c[0]! - sx * depth) / Math.hypot(1, sx), (-c[0]! - sx * depth) / Math.hypot(1, sx), (c[1]! - sy * depth) / Math.hypot(1, sy), (-c[1]! - sy * depth) / Math.hypot(1, sy)) - r;
}

const [olecranonX = 0, , olecranonZ = 0] = FOREARM.olecranon.at;
const elbowCap = Math.max(...FOREARM.elbow, Math.hypot(olecranonX, olecranonZ) + FOREARM.olecranon.r) * MM;
const armReach = Math.max(...FOREARM.belly) * MM;

function frameCheck(pose: Pose, look: Look, f: Framing) {
  const j = skeleton(pose, look, f.drop);
  const u = rig(pose, look, f.drop).uF;
  const elbowClear = outside(j.elbow, elbowCap, f) / MM;
  let clipped = 0;
  for (let i = 0; i <= 40; i++) {
    const p = [0, 1, 2].map((k) => j.wrist[k]! + (j.elbow[k]! - j.wrist[k]!) * (i / 40));
    if (outside(p, 0, f) < 0 && Math.hypot(...p) + armReach > BOUND) clipped++;
  }
  return { elbowClear, clipped, sameElbow: dist(j.elbow, u.slice(3, 6)) };
}

const cases = (): [string, Pose[], Framing[]][] => [
  ["loop at 60 fps", loopFrames(), [HERO_1280, HERO_390]],
  ["every still", stills(), [HERO_1280, HERO_390, SIDE_1280]],
  ["side panel driver", driverFrames(), [SIDE_1280]],
];

test("bones keep their rest length and the arm keeps its proportions in every frame and pointer angle", () => {
  let worst = 0, ratioMin = 9, ratioMax = 0, widthWorst = 0, n = 0;
  for (const [name, poses, framings] of cases()) {
    const looks = framings.flatMap((f) => f.looks);
    for (const pose of poses) for (const look of looks) {
      const m = measure(pose, look, 0.18);
      const err = boneError(m), ratio = m.forearm / m.hand, width = m.wrist / m.palm;
      worst = Math.max(worst, err);
      ratioMin = Math.min(ratioMin, ratio);
      ratioMax = Math.max(ratioMax, ratio);
      widthWorst = Math.max(widthWorst, width);
      n++;
      if (err > TOL_MM || ratio < 1.2 || ratio > 1.4 || width >= 1) throw new Error(`${name} ${pose.id} look ${look}: bone error ${err} mm, forearm/hand ${ratio}, wrist/palm ${width}`);
    }
  }
  console.log(`${n} skeletons: worst bone length error ${worst.toExponential(2)} mm (tolerance ${TOL_MM} mm), forearm/hand ${ratioMin.toFixed(4)}..${ratioMax.toFixed(4)}, wrist/palm at most ${widthWorst.toFixed(3)}`);
  expect(worst).toBeLessThan(TOL_MM);
});

test("the elbow end never enters the frame and the arm is not clipped inside it", () => {
  for (const [name, poses, framings] of cases()) for (const f of framings) {
    let clear = Infinity, where = "", clipped = 0, n = 0;
    for (const pose of poses) for (const look of f.looks) {
      const c = frameCheck(pose, look, f);
      expect(c.sameElbow).toBeLessThan(TOL_MM);
      if (c.elbowClear < clear) (clear = c.elbowClear), (where = `${pose.id} look ${look.join(",")}`);
      clipped += c.clipped;
      n++;
    }
    console.log(`${name.padEnd(18)} ${f.name.padEnd(16)} ${String(n).padStart(6)} frames: elbow cap stays ${clear.toFixed(1)} mm outside the frame at worst (${where}), clipped arm samples in frame ${clipped}`);
    expect(clear).toBeGreaterThan(0);
    expect(clipped).toBe(0);
  }
});

const width = (h: number) => {
  const [radial = NaN, ulnar = NaN] = forearmSection(h);
  return radial + ulnar;
};

test("the forearm tapers from a wrist narrower than the palm to a muscled upper third with a radial bulge", () => {
  const palm = measure(still("wave"), [0, 0], 0).palm;
  const wrist = width(0), upper = width(2 / 3);
  const radial = (h: number) => forearmSection(h)[0] ?? NaN;
  const line = (h: number) => radial(0) + (radial(1) - radial(0)) * h;
  const bulge = Math.max(...Array.from({ length: 34 }, (_, i) => 2 / 3 + i / 100).map((h) => radial(h) - line(h)));
  const [, , dorsal = NaN, palmar = NaN] = forearmSection(2 / 3);
  console.log(`wrist ${wrist.toFixed(1)} mm (palm ${palm.toFixed(1)} mm, ${(wrist / palm).toFixed(2)}x), upper third ${upper.toFixed(1)} mm (${(upper / wrist).toFixed(2)}x wrist), section ${upper.toFixed(0)} x ${(dorsal + palmar).toFixed(0)} mm, radial bulge ${bulge.toFixed(1)} mm past the wrist-elbow line`);
  expect(wrist).toBeLessThan(palm);
  expect(upper / wrist).toBeGreaterThanOrEqual(1.4);
  expect(upper / wrist).toBeLessThanOrEqual(1.65);
  expect(upper).toBeGreaterThan(dorsal + palmar);
  expect(bulge).toBeGreaterThan(6);
});

function visibleForearm(pose: Pose, look: Look, f: Framing) {
  const j = skeleton(pose, look, f.drop);
  const len = dist(j.wrist, j.elbow);
  for (let d = 0; d <= len; d++) {
    const p = [0, 1, 2].map((k) => j.wrist[k]! + (j.elbow[k]! - j.wrist[k]!) * (d / len));
    if (outside(p, 0, f) > 0) return d;
  }
  return len;
}

test("in the hero only a short stretch of forearm shows before it leaves the frame", () => {
  for (const f of [HERO_1280, HERO_390]) {
    let lo = Infinity, hi = 0, loAt = "", hiAt = "", tips = Infinity;
    for (const pose of stills()) for (const look of f.looks) {
      const v = visibleForearm(pose, look, f) / HAND_LENGTH;
      const j = skeleton(pose, look, f.drop);
      tips = Math.min(tips, ...[...j.fingers.map((c) => at(c, 4)), at(j.thumb, 3)].map((p) => -outside(p, 0.01, f) / MM));
      if (v < lo) (lo = v), (loAt = `${pose.id} look ${look.join(",")}`);
      if (v > hi) (hi = v), (hiAt = `${pose.id} look ${look.join(",")}`);
    }
    const loop = loopFrames();
    const over = loop.filter((pose) => visibleForearm(pose, [0, 0], f) / HAND_LENGTH > 0.5).length / loop.length;
    console.log(`${f.name.padEnd(15)} every pose and look: visible forearm ${lo.toFixed(2)} (${loAt}) .. ${hi.toFixed(2)} (${hiAt}) x hand length; fingertips at least ${tips.toFixed(0)} mm inside the frame; loop at rest look: ${(over * 100).toFixed(1)}% of frames over 0.5 (mid-transition swings)`);
    expect(hi).toBeLessThanOrEqual(0.5);
    expect(lo).toBeGreaterThanOrEqual(0.2);
    expect(over).toBeLessThan(0.05);
    expect(tips).toBeGreaterThan(0);
  }
});
