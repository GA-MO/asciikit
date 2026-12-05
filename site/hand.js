const DEG = Math.PI / 180;
const MM = 0.01;
const mul = (a, b) => {
  const o = new Array(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) o[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j];
  return o;
};
const chainMul = (...ms) => ms.reduce(mul);
const app = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const rx = (d) => { const c = Math.cos(d * DEG), s = Math.sin(d * DEG); return [1, 0, 0, 0, c, -s, 0, s, c]; };
const ry = (d) => { const c = Math.cos(d * DEG), s = Math.sin(d * DEG); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const rz = (d) => { const c = Math.cos(d * DEG), s = Math.sin(d * DEG); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export const FINGERS = [
  { name: "index", cmc: [15, 24, -4], angle: 9, metacarpal: 68, phalanges: [39.8, 22.4, 15.8], radii: [10.0, 8.9, 7.9, 6.9], knuckle: 12.2, converge: -5, cup: 0 },
  { name: "middle", cmc: [3, 31, 0], angle: 1, metacarpal: 64, phalanges: [44.6, 28.4, 19.0], radii: [10.3, 9.2, 8.2, 7.1], knuckle: 12.6, converge: 0, cup: 0 },
  { name: "ring", cmc: [-8, 28, -3], angle: -7.5, metacarpal: 58, phalanges: [41.1, 26.6, 17.8], radii: [9.7, 8.7, 7.7, 6.7], knuckle: 11.8, converge: 4, cup: 7 },
  { name: "little", cmc: [-18, 24, -8], angle: -16, metacarpal: 53, phalanges: [32.7, 18.1, 15.5], radii: [8.6, 7.7, 6.8, 6.0], knuckle: 10.6, converge: 9, cup: 16 },
];
const PLATE = { center: [-2, 52, -6], half: [19, 26, 4], round: 8 };
export const THUMB = { cmc: [21, 16, -7], bones: [46, 31.6, 22.4], radii: [13.0, 11.2, 10.2, 8.8] };

const DOF = ["roll", "pitch", "yaw", "pron", "atX", "atY", "flex", "dev", "wave"];
FINGERS.forEach((_, f) => DOF.push(`f${f}.mcp`, `f${f}.spr`, `f${f}.pip`, `f${f}.dip`));
DOF.push("t.cmc", "t.abd", "t.mcp", "t.ip");
const I = Object.fromEntries(DOF.map((n, i) => [n, i]));
const N = DOF.length;

const GROUPS = [
  { dofs: ["roll", "pitch", "yaw", "pron", "atX", "atY"], w: 12, z: 0.78, ramp: 0.48 },
  { dofs: ["flex", "dev"], w: 16, z: 0.65, ramp: 0.42 },
  { dofs: ["wave"], w: 40, z: 1, ramp: 0.4 },
  ...FINGERS.map((_, f) => ({ dofs: [`f${f}.mcp`, `f${f}.spr`, `f${f}.pip`, `f${f}.dip`], w: 19, z: 0.6, ramp: 0.34 })),
  { dofs: ["t.cmc", "t.abd", "t.mcp", "t.ip"], w: 17, z: 0.62, ramp: 0.36 },
];
const GROUP_OF = new Array(N);
GROUPS.forEach((g, gi) => g.dofs.forEach((n) => (GROUP_OF[I[n]] = gi)));
const FINGER_GROUP = 3, THUMB_GROUP = 3 + FINGERS.length;

const OPEN = [[4, 8, 5], [3, 0, 4], [5, -7, 6], [8, -16, 8]];
const CURL = [88, 0, 98];
const HELD = (spr = 0) => [84, spr, 96];
const STRAIGHT = (spr = 0) => [2, spr, 2];

const define = (label, { arm = [0, 0, 0, 0], at = [0, 0], wrist = [0, 0], fingers, thumb, wave = 0, dip = [] }) => {
  const q = new Float64Array(N);
  [q[I.roll], q[I.pitch], q[I.yaw], q[I.pron]] = arm;
  [q[I.atX], q[I.atY]] = at;
  [q[I.flex], q[I.dev]] = wrist;
  q[I.wave] = wave;
  fingers.forEach(([mcp, spr, pip], f) => {
    q[I[`f${f}.mcp`]] = mcp;
    q[I[`f${f}.spr`]] = spr;
    q[I[`f${f}.pip`]] = pip;
    q[I[`f${f}.dip`]] = dip[f] ?? pip * 0.67;
  });
  [q[I["t.cmc"]], q[I["t.abd"]], q[I["t.mcp"]], q[I["t.ip"]]] = thumb;
  return { label, q };
};

export const POSES = {
  wave: define("Wave", { arm: [12, 8, 22, 0], at: [0.04, -0.5], wrist: [-8, 0], fingers: OPEN, thumb: [44, 18, 6, 4], wave: 15 }),
  point: define("Point", { arm: [65, 22.5, 0, 3.5], at: [0.85, -0.35], wrist: [27, -11], fingers: [STRAIGHT(2), CURL, CURL, CURL], thumb: [12, 52, 40, 25] }),
  count1: define("One", { arm: [8, 8, 20, 0], at: [0.12, -0.56], fingers: [STRAIGHT(2), HELD(), HELD(), HELD()], thumb: [14, 52, 40, 30] }),
  count2: define("Two", { arm: [8, 8, 20, 0], at: [0.12, -0.56], fingers: [STRAIGHT(6), STRAIGHT(-2), HELD(), HELD()], thumb: [-15, 56, 30, 30] }),
  count3: define("Three", { arm: [8, 8, 20, 0], at: [0.12, -0.56], fingers: [STRAIGHT(7), STRAIGHT(0), STRAIGHT(-7), HELD()], thumb: [-15, 60, 40, 20] }),
  count4: define("Four", { arm: [8, 8, 20, 0], at: [0.12, -0.56], fingers: [STRAIGHT(8), STRAIGHT(0), STRAIGHT(-7), STRAIGHT(-14)], thumb: [-4, 30, 55, 20] }),
  count5: define("Five", { arm: [8, 8, 20, 0], at: [0.12, -0.56], fingers: OPEN, thumb: [44, 18, 6, 4] }),
  peace: define("Peace", { arm: [8, 6, 30, -6], at: [0.02, -0.58], fingers: [STRAIGHT(15), STRAIGHT(-14), HELD(), HELD()], thumb: [-15, 56, 30, 30] }),
  thumbsUp: define("Thumbs up", { arm: [75, 25, -5, 34.7], at: [0.85, -0.08], wrist: [38, 0], fingers: [CURL, CURL, CURL, CURL], thumb: [48, 6, 0, -12] }),
  fist: define("Fist", { arm: [10, 6, 30, 0], at: [0.3, -0.45], wrist: [6, 0], fingers: [CURL, CURL, CURL, CURL], thumb: [30, 52, 50, 35] }),
};

export const SEQUENCE = [
  ["wave", 3.4], ["point", 2.2], ["count1", 0.9], ["count2", 0.9], ["count3", 0.9], ["count4", 0.9], ["count5", 1.3], ["peace", 2.2], ["thumbsUp", 2.4], ["fist", 2.0],
];
export const BLIND = ["wave", "point", "count3", "peace", "thumbsUp", "fist"];
export const LOOP = SEQUENCE.reduce((s, [, d]) => s + d, 0);
const STARTS = SEQUENCE.reduce((acc, [, d], i) => (acc.push(i ? acc[i - 1] + SEQUENCE[i - 1][1] : 0), acc), []);

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10));
const ENSLAVE = [[0, 1, 0.12], [1, 0, 0.12], [1, 2, 0.18], [2, 1, 0.22], [2, 3, 0.22], [3, 2, 0.18]];
const WAVE_HZ = 1.7;
const STAGGER = 0.045;

function makeSim(id) {
  const x = Float64Array.from(POSES[id].q), v = new Float64Array(N), a = new Float64Array(N);
  const from = Float64Array.from(x), to = Float64Array.from(x), start = new Float64Array(N), tg = new Float64Array(N);
  let t = 0, wave0 = 0;
  const ramped = (k, at) => from[k] + (to[k] - from[k]) * smooth((at - start[k]) / GROUPS[GROUP_OF[k]].ramp);
  const flexSum = (q, f) => q[I[`f${f}.mcp`]] + q[I[`f${f}.pip`]];
  function go(next, at) {
    const q = POSES[next].q;
    const closing = FINGERS.map((_, f) => flexSum(q, f) > flexSum(to, f) + 10);
    const opening = FINGERS.map((_, f) => flexSum(q, f) < flexSum(to, f) - 10);
    const anyClose = closing.some(Boolean);
    const delay = GROUPS.map((_, g) => {
      if (g < FINGER_GROUP) return 0;
      if (g === THUMB_GROUP) return anyClose ? 0.2 : 0.06;
      const f = g - FINGER_GROUP;
      return 0.1 + (closing[f] ? (FINGERS.length - 1 - f) * STAGGER : opening[f] ? f * STAGGER : STAGGER);
    });
    if (q[I.wave] > 0 && to[I.wave] === 0) wave0 = at;
    for (let k = 0; k < N; k++) {
      from[k] = ramped(k, at);
      to[k] = q[k];
      start[k] = at + delay[GROUP_OF[k]];
    }
  }
  function step(h) {
    t += h;
    for (let k = 0; k < N; k++) tg[k] = ramped(k, t);
    const ph = 2 * Math.PI * WAVE_HZ * (t - wave0);
    tg[I.dev] += x[I.wave] * Math.sin(ph);
    tg[I.roll] += x[I.wave] * 0.4 * Math.sin(ph + 0.9);
    for (const [f, g, e] of ENSLAVE) for (const j of ["mcp", "pip"]) tg[I[`f${f}.${j}`]] += e * (tg[I[`f${g}.${j}`]] - x[I[`f${g}.${j}`]]);
    FINGERS.forEach((_, f) => {
      const p = I[`f${f}.pip`], d = I[`f${f}.dip`];
      tg[d] += 0.67 * (x[p] - tg[p]);
    });
    for (let k = 0; k < N; k++) {
      const g = GROUPS[GROUP_OF[k]];
      a[k] = g.w * g.w * (tg[k] - x[k]) - 2 * g.z * g.w * v[k];
    }
    const swing = a[I.dev] + a[I.roll], nod = a[I.flex];
    FINGERS.forEach((_, f) => {
      a[I[`f${f}.spr`]] += 0.9 * swing;
      a[I[`f${f}.mcp`]] -= 0.5 * nod;
    });
    a[I["t.cmc"]] += 0.5 * swing;
    for (let k = 0; k < N; k++) {
      v[k] += a[k] * h;
      x[k] += v[k] * h;
    }
  }
  return { x, go, step, get t() { return t; } };
}

const SUB = 1 / 960, KEEP = 4, RATE = 1 / (SUB * KEEP);
let table = null;
function build() {
  const sim = makeSim(SEQUENCE[SEQUENCE.length - 1][0]);
  const n = Math.ceil(LOOP * RATE) + 2;
  table = new Float64Array(n * N);
  let seg = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    while (seg < SEQUENCE.length && STARTS[seg] <= t + 1e-9) sim.go(SEQUENCE[seg][0], STARTS[seg]), seg++;
    table.set(sim.x, i * N);
    for (let s = 0; s < KEEP; s++) sim.step(SUB);
  }
  return table;
}

const IDLE = (q, t) => {
  const b = (period, phase) => Math.sin((2 * Math.PI * t) / period + phase);
  q[I.flex] += 1.4 * b(4.3, 0);
  q[I.dev] += 0.8 * b(5.1, 1.1);
  FINGERS.forEach((_, f) => {
    q[I[`f${f}.mcp`]] += 1.6 * b(3.7 + f * 0.31, f * 1.7);
    q[I[`f${f}.pip`]] += 1.2 * b(4.1 + f * 0.23, f * 2.3 + 0.5);
    q[I[`f${f}.spr`]] += 0.6 * b(4.9, f * 0.9);
  });
  q[I["t.ip"]] += 1.8 * b(3.3, 2.0);
  q[I["t.cmc"]] += 1.0 * b(4.6, 0.4);
  return q;
};

const segmentAt = (u) => {
  let i = SEQUENCE.length - 1;
  while (i > 0 && STARTS[i] > u) i--;
  return SEQUENCE[i][0];
};

export function poseAt(t) {
  const tab = table ?? build();
  const u = ((t % LOOP) + LOOP) % LOOP;
  const f = u * RATE, i = Math.floor(f), k = f - i;
  const q = new Float64Array(N);
  for (let j = 0; j < N; j++) q[j] = tab[i * N + j] + (tab[(i + 1) * N + j] - tab[i * N + j]) * k;
  const id = segmentAt(u);
  return { id, label: POSES[id].label, q: IDLE(q, t) };
}

export const still = (id, patch = {}) => {
  const q = Float64Array.from(POSES[id].q);
  for (const [n, v] of Object.entries(patch)) if (n in I) q[I[n]] = v;
  return { id, label: POSES[id].label, q };
};

export function driver(id) {
  const sim = makeSim(id);
  let goal = id, acc = 0, clock = 0;
  return {
    set(next) {
      if (next === goal) return;
      goal = next;
      sim.go(next, sim.t);
    },
    advance(dt) {
      acc += Math.min(0.1, Math.max(0, dt));
      while (acc >= SUB) sim.step(SUB), (acc -= SUB);
      clock += dt;
      return { id: goal, label: POSES[goal].label, q: IDLE(Float64Array.from(sim.x), clock) };
    },
  };
}

export const HAND_LENGTH = Math.hypot(...FINGERS[1].cmc) + FINGERS[1].metacarpal + FINGERS[1].phalanges.reduce((s, x) => s + x, 0) + FINGERS[1].radii[3];
export const FOREARM = {
  length: 1.35 * HAND_LENGTH,
  distal: 10,
  wrist: [28, 28, 18, 19],
  belly: [51, 40, 30, 34],
  elbow: [39, 36, 31, 26],
  peak: [0.6, 0.5, 0.55, 0.5],
  ulna: { at: [-20, -12, 10], r: 9 },
  olecranon: { at: [-6, 4, 22], r: 14 },
};
export const HERO = { wide: { zoom: 1.08, drop: 0.18 }, narrow: { zoom: 1, drop: 0.2 } };
export const forearmSection = (h) => FOREARM.wrist.map((w, i) => {
  const c = FOREARM.peak[i], k = clamp(h / c, 0, 1), x = clamp((h - c) / (1 - c), 0, 1);
  return w + (FOREARM.belly[i] - w) * (1 - (1 - k) * (1 - k)) - (FOREARM.belly[i] - FOREARM.elbow[i]) * x * x * (3 - 2 * x);
});

function solve(pose, look, drop) {
  const g = (n) => pose.q[I[n]];
  const arm = chainMul(ry(g("yaw")), rx(g("pitch")), rz(g("roll")));
  const W = [g("atX"), g("atY") - drop, 0];
  const pivot = add(W, [0, 0.6, 0]);
  const L = mul(ry(look[0] / DEG), rx(look[1] / DEG));
  const world = (m) => (p) => add(app(L, add(app(m, scale(p, MM)), [W[0] - pivot[0], W[1] - pivot[1], 0])), pivot);
  const radius = mul(arm, ry(g("pron"))), ulna = mul(arm, ry(g("pron") * 0.2));
  const H = chainMul(radius, rz(clamp(g("dev"), -20, 35)), rx(-clamp(g("flex"), -70, 80)));
  const hw = world(H);

  const fingers = FINGERS.map((F, f) => {
    const mcp = clamp(g(`f${f}.mcp`), -20, 90), pip = clamp(g(`f${f}.pip`), 0, 110), dip = clamp(g(`f${f}.dip`), -5, 80);
    const bend = clamp(mcp / 90, 0, 1);
    const cup = rx(-F.cup * bend);
    const head = add(F.cmc, app(mul(cup, rz(-F.angle)), [0, F.metacarpal, 0]));
    const spr = clamp(g(`f${f}.spr`), -20, 20) * (1 - 0.75 * bend) + F.converge * bend;
    let m = chainMul(cup, rz(-(F.angle * 0.4 + spr)), rx(-mcp));
    const p1 = add(head, app(m, [0, F.phalanges[0], 0]));
    m = mul(m, rx(-pip));
    const p2 = add(p1, app(m, [0, F.phalanges[1], 0]));
    m = mul(m, rx(-dip));
    const p3 = add(p2, app(m, [0, F.phalanges[2], 0]));
    return [F.cmc, head, p1, p2, p3];
  });

  const radial = clamp(g("t.cmc"), -15, 60), palmar = clamp(g("t.abd"), 0, 70);
  const pron = 55 + 0.45 * palmar + 0.55 * (45 - radial);
  let T = chainMul(rz(-radial), rx(-palmar), ry(pron));
  const t0 = THUMB.cmc;
  const t1 = add(t0, app(T, [0, THUMB.bones[0], 0]));
  T = mul(T, rx(-clamp(g("t.mcp"), 0, 60)));
  const t2 = add(t1, app(T, [0, THUMB.bones[1], 0]));
  T = mul(T, rx(-clamp(g("t.ip"), -15, 80)));
  const t3 = add(t2, app(T, [0, THUMB.bones[2], 0]));
  const thumb = [t0, t1, t2, t3];

  const K = [];
  FINGERS.forEach((F, f) => K.push(hw(add(F.cmc, [0, 0, -2])), hw(add(fingers[f][1], [0, 0, -1]))));
  K.push(hw([7, 26, -12]), hw(add(lerp3(t0, t1, 0.5), [-4, 0, -5])));
  K.push(hw([-17, 24, -9]), hw([-27, 62, -8]));
  K.push(hw([16, 12, -3]), hw([-16, 12, -3]));

  const turn = (m) => app(L, app(m, [1, 0, 0]));
  const rw = world(radius), uw = world(ulna);
  const elbow = world(arm)([0, -FOREARM.length, 0]);
  const F = [rw([0, -FOREARM.distal, 0]), elbow, turn(radius), turn(ulna), uw(FOREARM.ulna.at), uw(add(FOREARM.olecranon.at, [0, -FOREARM.length, 0]))];
  const joints = {
    wrist: hw([0, 0, 0]),
    elbow,
    fingers: fingers.map((c) => c.map(hw)),
    thumb: thumb.map(hw),
    wristSides: [rw([FOREARM.wrist[0], -FOREARM.distal, 0]), rw([-FOREARM.wrist[1], -FOREARM.distal, 0])],
  };
  const uniforms = { uJ: [...fingers.flatMap((c) => c.slice(1)), ...thumb].map(hw).flat(), uK: K.flat(), uH: mul(L, H), uO: joints.wrist, uF: F.flat() };
  return { joints, uniforms };
}

export const rig = (pose, look = [0, 0], drop = 0) => solve(pose, look, drop).uniforms;
export const skeleton = (pose, look = [0, 0], drop = 0) => solve(pose, look, drop).joints;

const glslList = (xs) => xs.map((x) => (x * MM).toFixed(4)).join(",");
const glslFloats = (xs) => `float[${xs.length}](${xs.map((x) => (x * MM).toFixed(4)).join(",")})`;

export const HAND_SDF = `
uniform vec3 uJ[20];
uniform vec3 uK[14];
uniform vec3 uF[6];
uniform mat3 uH;
uniform vec3 uO;
const float FR[16] = ${glslFloats(FINGERS.flatMap((F) => F.radii))};
const float KR[4] = ${glslFloats(FINGERS.map((F) => F.knuckle))};
const float TR[4] = ${glslFloats(THUMB.radii)};
#define PLATE_C ${PLATE.center.map((x) => (x * MM).toFixed(4)).join(",")}
#define PLATE_B ${PLATE.half.map((x) => (x * MM).toFixed(4)).join(",")}
#define PLATE_R ${(PLATE.round * MM).toFixed(4)}
const vec4 FA_W = vec4(${glslList(FOREARM.wrist)});
const vec4 FA_B = vec4(${glslList(FOREARM.belly)});
const vec4 FA_E = vec4(${glslList(FOREARM.elbow)});
const vec4 FA_C = vec4(${FOREARM.peak.map((x) => x.toFixed(3)).join(",")});
#define FA_U ${(FOREARM.ulna.r * MM).toFixed(4)}
#define FA_O ${(FOREARM.olecranon.r * MM).toFixed(4)}
float forearm(vec3 p){
  vec3 a = uF[0], ba = uF[1] - a;
  float len = length(ba);
  vec3 ax = ba / len;
  float y = dot(p - a, ax), h = clamp(y / len, 0.0, 1.0);
  vec3 X = normalize(mix(uF[2], uF[3], h)), Z = cross(ax, X);
  vec3 r = p - a - ax * (h * len);
  vec4 k = clamp(vec4(h) / FA_C, 0.0, 1.0);
  vec4 w = FA_W + (FA_B - FA_W) * (1.0 - (1.0 - k) * (1.0 - k)) - (FA_B - FA_E) * smoothstep(FA_C, vec4(1.0), vec4(h));
  vec3 q = vec3(dot(r, X), y - h * len, dot(r, Z));
  float sz = q.z > 0.0 ? w.z : w.w;
  vec3 s = vec3(q.x > 0.0 ? w.x : w.y, sz, sz);
  float k0 = length(q / s), k1 = max(length(q / (s * s)), 1e-4);
  return 0.8 * k0 * (k0 - 1.0) / k1;
}
float limb(vec3 p, vec3 a, vec3 b, float ra, float rb){
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h) + 0.0035 * h * (1.0 - h);
}
float sceneMap(vec3 p){
  float arm = smin(smin(forearm(p), length(p - uF[4]) - FA_U, 0.02), length(p - uF[5]) - FA_O, 0.03);
  vec3 q = uH * (p - uO);
  float palm = smin(sdCapsule(p, uK[12], uK[13], 0.155), arm, 0.12);
  palm = smin(palm, sdBox(q - vec3(PLATE_C), vec3(PLATE_B), PLATE_R), 0.06);
  for (int f = 0; f < 4; f++) palm = smin(palm, sdCone2(p, uK[f * 2], uK[f * 2 + 1], KR[f] * 1.02, KR[f]), 0.09);
  palm = smin(palm, sdCone2(p, uK[8], uK[9], 0.15, 0.115), 0.09);
  palm = smin(palm, sdCone2(p, uK[10], uK[11], 0.13, 0.1), 0.08);
  palm = smin(palm, limb(p, uJ[16], uJ[17], TR[0], TR[1]), 0.08);
  float d = palm;
  float rest = min(limb(p, uJ[17], uJ[18], TR[1], TR[2]), limb(p, uJ[18], uJ[19], TR[2], TR[3]));
  for (int f = 0; f < 4; f++) {
    int i = f * 4;
    vec3 c = uJ[i + 1];
    float R = max(distance(c, uJ[i]), max(distance(c, uJ[i + 2]), distance(c, uJ[i + 3]))) + FR[i];
    if (length(p - c) - R > min(d, rest) + 0.1) continue;
    d = min(d, smin(palm, limb(p, uJ[i], uJ[i + 1], FR[i], FR[i + 1]), 0.07));
    rest = min(rest, min(limb(p, uJ[i + 1], uJ[i + 2], FR[i + 1], FR[i + 2]), limb(p, uJ[i + 2], uJ[i + 3], FR[i + 2], FR[i + 3])));
  }
  return min(d, rest);
}`;
