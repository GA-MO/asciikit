import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Params } from "./params.ts";
import { ROUNDS, TUNED, apply, baseOf } from "./rounds.ts";
import { OUT, loadReference, scoreOne } from "./score.ts";

type Knob = { name: string; get: (p: Params) => number; put: (p: Params, v: number) => Params; step: number; lo: number; hi: number };

const lightAxis = (i: 0 | 1 | 2) => (p: Params, v: number) => {
  const light: [number, number, number] = [...p.light];
  light[i] = v;
  return apply(p, { light });
};

const KNOBS: Knob[] = [
  { name: "yaw", get: (p) => p.torus.yaw, put: (p, v) => apply(p, { torus: { yaw: v } }), step: 0.15, lo: -1, hi: 1 },
  { name: "tilt", get: (p) => p.torus.tilt, put: (p, v) => apply(p, { torus: { tilt: v } }), step: 0.12, lo: 0.6, hi: 2.2 },
  { name: "roll", get: (p) => p.torus.roll, put: (p, v) => apply(p, { torus: { roll: v } }), step: 0.2, lo: -1.6, hi: 1.6 },
  { name: "R", get: (p) => p.torus.R, put: (p, v) => apply(p, { torus: { R: v } }), step: 0.04, lo: 0.75, hi: 1.1 },
  { name: "r", get: (p) => p.torus.r, put: (p, v) => apply(p, { torus: { r: v } }), step: 0.04, lo: 0.18, hi: 0.4 },
  { name: "lineGain", get: (p) => p.lineGain, put: (p, v) => apply(p, { lineGain: v }), step: 0.25, lo: 0.4, hi: 3 },
  { name: "lineR", get: (p) => p.torus.lineR, put: (p, v) => apply(p, { torus: { lineR: v } }), step: 0.008, lo: 0.015, hi: 0.07 },
  {
    name: "lineZ",
    get: (p) => p.torus.line[0][2],
    put: (p, v) => apply(p, { torus: { line: [[p.torus.line[0][0], p.torus.line[0][1], v], [p.torus.line[1][0], p.torus.line[1][1], v]] } }),
    step: 0.25,
    lo: 0.2,
    hi: 2,
  },
  { name: "lightX", get: (p) => p.light[0], put: lightAxis(0), step: 2, lo: -16, hi: 16 },
  { name: "lightY", get: (p) => p.light[1], put: lightAxis(1), step: 2, lo: -16, hi: 16 },
  { name: "lightZ", get: (p) => p.light[2], put: lightAxis(2), step: 2, lo: -12, hi: 8 },
  { name: "falloff", get: (p) => p.falloff, put: (p, v) => apply(p, { falloff: v }), step: 1.5, lo: 2, hi: 16 },
  { name: "gain", get: (p) => p.gain, put: (p, v) => apply(p, { gain: v }), step: 0.12, lo: 0.5, hi: 2.5 },
  { name: "gamma", get: (p) => p.gamma, put: (p, v) => apply(p, { gamma: v }), step: 0.15, lo: 0.5, hi: 2.5 },
  { name: "fgGain", get: (p) => p.fg[0], put: (p, v) => apply(p, { fg: [v, p.fg[1]] }), step: 0.08, lo: 0.4, hi: 1.3 },
  { name: "fgGamma", get: (p) => p.fg[1], put: (p, v) => apply(p, { fg: [p.fg[0], v] }), step: 0.2, lo: 0.6, hi: 2.5 },
];

const setKnob = (p: Params, k: Knob, v: number) => k.put(p, Math.max(k.lo, Math.min(k.hi, v)));

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

const [itersArg = "60", seedArg = "1", fromArg] = process.argv.slice(2);
const iters = Number(itersArg), seed = Number(seedArg);
if (!Number.isInteger(iters) || iters < 1 || iters > 1000) throw new Error(`iterations must be an integer from 1 to 1000, got "${itersArg}"`);
if (!Number.isInteger(seed)) throw new Error(`seed must be an integer, got "${seedArg}"`);

const ref = await loadReference();
const random = rng(seed);
const dir = join(OUT, "search");
mkdirSync(dir, { recursive: true });
const log = join(dir, `seed${seed}.tsv`);
writeFileSync(log, ["iter", "score", "tone", "hist", "accepted", ...KNOBS.map((k) => k.name)].join("\t") + "\n");
const knobs = (p: Params) => KNOBS.map((k) => +k.get(p).toFixed(3));

function startFrom(arg: string | undefined): Params {
  if (!arg) return TUNED;
  const [id, k] = arg.split(":");
  const index = ROUNDS.findIndex((r) => r.id === id);
  const t = ROUNDS[index]?.tries[Number(k)];
  if (!t) throw new Error(`start must be <round>:<try>, like r13:4; got "${arg}"`);
  return apply(baseOf(index), t.patch);
}

let best = startFrom(fromArg);
let bestS = await scoreOne(`search${seed}-best`, best, ref);
appendFileSync(log, [0, bestS.score.toFixed(3), bestS.tone.toFixed(3), bestS.hist.toFixed(2), "start", ...knobs(best)].join("\t") + "\n");
let scale = 1;
for (let i = 1; i <= iters; i++) {
  let cand = best;
  const n = 1 + Math.floor(random() * 3);
  for (let j = 0; j < n; j++) {
    const k = KNOBS[Math.floor(random() * KNOBS.length)]!;
    cand = setKnob(cand, k, k.get(cand) + gauss(random) * k.step * scale);
  }
  const s = await scoreOne(`search${seed}-cand`, cand, ref);
  const ok = s.score < bestS.score;
  if (ok) {
    best = cand;
    bestS = s;
    scale = Math.min(1.5, scale * 1.2);
  } else scale = Math.max(0.25, scale * 0.95);
  appendFileSync(log, [i, s.score.toFixed(3), s.tone.toFixed(3), s.hist.toFixed(2), ok ? "yes" : "no", ...knobs(cand)].join("\t") + "\n");
  if (ok) console.log(`${i}\t${s.score.toFixed(3)}\t${KNOBS.map((k, x) => `${k.name}=${knobs(cand)[x]}`).join(" ")}`);
}
await scoreOne(`search${seed}-best`, best, ref);
console.log(`best ${bestS.score.toFixed(3)} (tone ${bestS.tone.toFixed(3)}, hist ${bestS.hist.toFixed(2)})`);
console.log(JSON.stringify({ torus: { yaw: best.torus.yaw, tilt: best.torus.tilt, roll: best.torus.roll, r: best.torus.r }, light: best.light, gain: best.gain, gamma: best.gamma, fg: best.fg, falloff: best.falloff, lineGain: best.lineGain, R: best.torus.R, lineR: best.torus.lineR, line: best.torus.line }));
console.log(log);
