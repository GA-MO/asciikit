import { TEXT_CHARS, WEIGHT, hasGlyph } from "./font3d.ts";
import { LIGHT_NAMES, LIGHT_REACH, isLightName, type LightSpec } from "./lights.ts";
import { FOV } from "./raymarch.ts";
import { TONE_KEYS, TONE_SPEC, type Tone } from "./tone.ts";
import type { Grid3 } from "./voxel.ts";

export type Vec3 = readonly [number, number, number];
export type Vec2 = readonly [number, number];
export type Plane = readonly [number, number, number, number];

export const KIT = Symbol.for("asciikit.kit");
Reflect.set(globalThis, KIT, import.meta.url);

export const MIN_SIZE = 0.001;
export const MAX_SIZE = 1000;
export const MAX_TEXT = 12;
export const MAX_POINTS = 64;
export const COLS = { min: 16, max: 320, initial: 64 };
export const ASPECT = { min: 0.5, max: 3, initial: 1.425 };

export type Node =
  | { kind: "sphere"; r: number }
  | { kind: "ellipsoid"; radii: Vec3 }
  | { kind: "box"; size: Vec3; round: number }
  | { kind: "cylinder"; r: number; h: number; round: number }
  | { kind: "cone"; r: number; h: number; top: number }
  | { kind: "capsule"; from: Vec3; to: Vec3; r: number; r2: number }
  | { kind: "torus"; R: number; r: number }
  | { kind: "wedge"; size: Vec3 }
  | { kind: "pyramid"; base: number; h: number }
  | { kind: "ogive"; r: number; h: number }
  | { kind: "extrude"; points: Vec2[]; depth: number }
  | { kind: "hull"; points: Vec3[]; planes: Plane[] }
  | { kind: "text"; text: string; size: number; depth: number; weight: number }
  | { kind: "mesh"; name: string; grid: Grid3 }
  | { kind: "ground"; r: number }
  | { kind: "union"; kids: Node[] }
  | { kind: "smooth"; kids: Node[]; k: number }
  | { kind: "subtract"; base: Node; cutters: Node[] }
  | { kind: "intersect"; kids: Node[] }
  | { kind: "blend"; a: Node; b: Node; t: number }
  | { kind: "move"; by: Vec3; kid: Node }
  | { kind: "rotate"; deg: Vec3; kid: Node }
  | { kind: "scale"; s: number; kid: Node }
  | { kind: "tone"; t: number; kid: Node }
  | { kind: "glow"; t: number; kid: Node }
  | { kind: "emit"; t: number; kid: Node }
  | { kind: "glass"; kid: Node }
  | { kind: "gloss"; kid: Node }
  | { kind: "mirror"; kid: Node };

export type Primitive = Extract<Node, { kind: "sphere" | "ellipsoid" | "box" | "cylinder" | "cone" | "capsule" | "torus" | "wedge" | "pyramid" | "ogive" | "extrude" | "hull" | "text" | "mesh" }>;

const show = (x: unknown): string => (typeof x === "string" ? JSON.stringify(x) : Array.isArray(x) ? `[${x.map(show).join(", ")}]` : typeof x === "object" && x !== null ? "an object" : String(x));

function fail(fn: string, msg: string): never {
  throw new Error(`${fn}: ${msg}`);
}

function size(fn: string, name: string, x: unknown): number {
  if (typeof x !== "number" || !Number.isFinite(x) || x < MIN_SIZE || x > MAX_SIZE) fail(fn, `${name} must be a number from ${MIN_SIZE} to ${MAX_SIZE}, got ${show(x)}`);
  return x;
}

function coord(fn: string, name: string, x: unknown): number {
  if (typeof x !== "number" || !Number.isFinite(x) || Math.abs(x) > MAX_SIZE) fail(fn, `${name} must be a number from -${MAX_SIZE} to ${MAX_SIZE}, got ${show(x)}`);
  return x;
}

function unit(fn: string, x: unknown, low: string, high: string): number {
  if (typeof x !== "number" || !Number.isFinite(x) || x < 0 || x > 1) fail(fn, `must be a number from 0 (${low}) to 1 (${high}), got ${show(x)}`);
  return x;
}

function vec(fn: string, name: string, v: unknown, check: (fn: string, name: string, x: unknown) => number): Vec3 {
  if (!Array.isArray(v) || v.length !== 3) fail(fn, `${name} must be an array of 3 numbers [x, y, z], got ${show(v)}`);
  return [check(fn, `${name}[0]`, v[0]), check(fn, `${name}[1]`, v[1]), check(fn, `${name}[2]`, v[2])];
}

function shapes(fn: string, xs: readonly unknown[], min: number): Node[] {
  if (xs.length < min) fail(fn, `needs at least ${min} shape${min > 1 ? "s" : ""}, got ${xs.length}`);
  return xs.map((x, i) => {
    if (!(x instanceof Shape)) fail(fn, `argument ${i + 1} must be a shape made with this API, got ${show(x)}${twoCopies(x)}`);
    return x.node;
  });
}

const twoCopies = (x: unknown) => (typeof x === "object" && x !== null && "node" in x ? ". It looks like a shape from another copy of the kit: import lib/scene.ts from the same skill folder whose scripts/render.ts you run" : "");

export class Shape {
  readonly node: Node;

  constructor(node: Node) {
    this.node = node;
  }

  at(x: number, y: number, z: number): Shape {
    return new Shape({ kind: "move", by: [coord("at", "x", x), coord("at", "y", y), coord("at", "z", z)], kid: this.node });
  }

  rotate(x: number, y: number, z: number): Shape {
    return new Shape({ kind: "rotate", deg: [coord("rotate", "x", x), coord("rotate", "y", y), coord("rotate", "z", z)], kid: this.node });
  }

  scale(s: number): Shape {
    return new Shape({ kind: "scale", s: size("scale", "factor", s), kid: this.node });
  }

  tone(t: number): Shape {
    return new Shape({ kind: "tone", t: unit("tone", t, "darkest", "brightest"), kid: this.node });
  }

  glow(t: number): Shape {
    return new Shape({ kind: "glow", t: unit("glow", t, "no glow", "full glow"), kid: this.node });
  }

  emit(t: number): Shape {
    return new Shape({ kind: "emit", t: unit("emit", t, "dark", "full brightness"), kid: this.node });
  }

  glass(): Shape {
    return new Shape({ kind: "glass", kid: this.node });
  }

  gloss(): Shape {
    return new Shape({ kind: "gloss", kid: this.node });
  }

  mirrorX(): Shape {
    return new Shape({ kind: "mirror", kid: this.node });
  }
}

export const ground = (radius: number) => new Shape({ kind: "ground", r: size("ground", "radius", radius) });

export const sphere = (radius: number) => new Shape({ kind: "sphere", r: size("sphere", "radius", radius) });

export const ellipsoid = (radii: Vec3) => new Shape({ kind: "ellipsoid", radii: vec("ellipsoid", "radii", radii, size) });

function rounding(fn: string, round: unknown, max: number): number {
  if (typeof round !== "number" || !Number.isFinite(round) || round < 0 || round > max) fail(fn, `round must be from 0 to ${+max.toFixed(4)}, got ${show(round)}`);
  return round;
}

export function box(dims: Vec3, round = 0): Shape {
  const s = vec("box", "size", dims, size);
  return new Shape({ kind: "box", size: s, round: rounding("box", round, Math.min(...s) / 2) });
}

export function cylinder(radius: number, height: number, round = 0): Shape {
  const r = size("cylinder", "radius", radius), h = size("cylinder", "height", height);
  return new Shape({ kind: "cylinder", r, h, round: rounding("cylinder", round, Math.min(r, h / 2)) });
}

export function cone(radius: number, height: number, topRadius = 0): Shape {
  const r = size("cone", "radius", radius), h = size("cone", "height", height);
  if (typeof topRadius !== "number" || !Number.isFinite(topRadius) || topRadius < 0 || topRadius > MAX_SIZE) fail("cone", `topRadius must be a number from 0 to ${MAX_SIZE}, got ${show(topRadius)}`);
  return new Shape({ kind: "cone", r, h, top: topRadius });
}

export function capsule(from: Vec3, to: Vec3, radius: number, endRadius = radius): Shape {
  const a = vec("capsule", "from", from, coord), b = vec("capsule", "to", to, coord);
  const r = size("capsule", "radius", radius), r2 = size("capsule", "endRadius", endRadius);
  const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  if (length < MIN_SIZE) fail("capsule", `from and to must be different points (for a ball use sphere), got ${show(a)} and ${show(b)}`);
  if (length <= Math.abs(r - r2)) fail("capsule", `the ends are ${+length.toFixed(4)} apart, so the bigger end (radius ${Math.max(r, r2)}) swallows the smaller one; move them apart or bring the radii closer`);
  return new Shape({ kind: "capsule", from: a, to: b, r, r2 });
}

export const torus = (ringRadius: number, tubeRadius: number) => new Shape({ kind: "torus", R: size("torus", "ringRadius", ringRadius), r: size("torus", "tubeRadius", tubeRadius) });

export const wedge = (dims: Vec3) => new Shape({ kind: "wedge", size: vec("wedge", "size", dims, size) });

export const pyramid = (base: number, height: number) => new Shape({ kind: "pyramid", base: size("pyramid", "base", base), h: size("pyramid", "height", height) });

export const ogive = (radius: number, height: number) => new Shape({ kind: "ogive", r: size("ogive", "radius", radius), h: size("ogive", "height", height) });

const cross2 = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

function selfCrossing(pts: Vec2[]): boolean {
  const n = pts.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const a = pts[i]!, b = pts[(i + 1) % n]!, c = pts[j]!, d = pts[(j + 1) % n]!;
      if (cross2(a, b, c) * cross2(a, b, d) < 0 && cross2(c, d, a) * cross2(c, d, b) < 0) return true;
    }
  return false;
}

export function extrude(points: readonly Vec2[], depth: number): Shape {
  if (!Array.isArray(points) || points.length < 3 || points.length > MAX_POINTS) fail("extrude", `points must be a list of 3 to ${MAX_POINTS} [x, y] corners, got ${Array.isArray(points) ? `${points.length} points` : show(points)}`);
  const pts = points.map((p, i): Vec2 => {
    if (!Array.isArray(p) || p.length !== 2) fail("extrude", `points[${i}] must be [x, y], got ${show(p)}`);
    return [coord("extrude", `points[${i}][0]`, p[0]), coord("extrude", `points[${i}][1]`, p[1])];
  });
  let area = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    area += p[0] * q[1] - q[0] * p[1];
  });
  if (selfCrossing(pts)) fail("extrude", "the outline crosses itself; list the corners in order around the shape");
  if (Math.abs(area / 2) < MIN_SIZE * MIN_SIZE) fail("extrude", "the points enclose no area (are they all on one line?)");
  return new Shape({ kind: "extrude", points: pts, depth: size("extrude", "depth", depth) });
}

function facesOf(pts: Vec3[], eps: number): Plane[] {
  const planes: Plane[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      for (let k = j + 1; k < n; k++) {
        const a = pts[i]!, b = pts[j]!, c = pts[k]!;
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const cx = u[1]! * v[2]! - u[2]! * v[1]!, cy = u[2]! * v[0]! - u[0]! * v[2]!, cz = u[0]! * v[1]! - u[1]! * v[0]!;
        const l = Math.hypot(cx, cy, cz);
        if (l < eps * eps) continue;
        const nx = cx / l, ny = cy / l, nz = cz / l, d = nx * a[0] + ny * a[1] + nz * a[2];
        let above = false, below = false;
        for (const p of pts) {
          const s = nx * p[0] + ny * p[1] + nz * p[2] - d;
          if (s > eps) above = true;
          else if (s < -eps) below = true;
          if (above && below) break;
        }
        if (above && below) continue;
        if (!above && !below) return [];
        const plane: Plane = above ? [-nx, -ny, -nz, -d] : [nx, ny, nz, d];
        if (!planes.some((q) => q[0] * plane[0] + q[1] * plane[1] + q[2] * plane[2] > 1 - 1e-9 && Math.abs(q[3] - plane[3]) < eps)) planes.push(plane);
      }
  return planes;
}

export function hull(points: readonly Vec3[]): Shape {
  if (!Array.isArray(points) || points.length < 4 || points.length > MAX_POINTS) fail("hull", `points must be a list of 4 to ${MAX_POINTS} [x, y, z] corners, got ${Array.isArray(points) ? `${points.length} points` : show(points)}`);
  const all = points.map((p, i) => vec("hull", `points[${i}]`, p, coord));
  const pts = all.filter((p, i) => all.findIndex((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < MIN_SIZE) === i);
  if (pts.length < 4) fail("hull", `needs at least 4 different corners, got ${pts.length} after dropping repeated points`);
  const span = Math.max(...[0, 1, 2].map((a) => Math.max(...pts.map((p) => p[a]!)) - Math.min(...pts.map((p) => p[a]!))));
  const planes = facesOf(pts, Math.max(1e-9, span * 1e-7));
  if (planes.length < 4) fail("hull", "the corners all lie on one plane or one line, so they enclose no volume; move one off the plane, or use extrude for a flat outline");
  const mean = (a: 0 | 1 | 2) => pts.reduce((s, p) => s + p[a], 0) / pts.length;
  const c: Vec3 = [mean(0), mean(1), mean(2)];
  if (Math.min(...planes.map((q) => q[3] - (q[0] * c[0] + q[1] * c[1] + q[2] * c[2]))) < MIN_SIZE / 2) fail("hull", `the corners make a sliver thinner than ${MIN_SIZE}; spread them out`);
  return new Shape({ kind: "hull", points: pts.filter((p) => planes.some((q) => Math.abs(q[0] * p[0] + q[1] * p[1] + q[2] * p[2] - q[3]) <= span * 1e-6)), planes });
}

export function text3d(text: string, options: { size?: number; depth?: number; weight?: number } = {}): Shape {
  if (typeof text !== "string" || text.trim() === "") fail("text3d", `text must be a non-empty string, got ${show(text)}`);
  const chars = [...text];
  if (chars.length > MAX_TEXT) fail("text3d", `at most ${MAX_TEXT} characters read at 64 columns, got ${chars.length} in ${show(text)}`);
  chars.forEach((ch, i) => {
    if (hasGlyph(ch)) return;
    fail("text3d", `character ${show(ch)} (U+${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}) at index ${i} is not supported. Use ${TEXT_CHARS.replace(" ", "")} and space`);
  });
  if (typeof options !== "object" || options === null) fail("text3d", `options must be { size?, depth?, weight? }, got ${show(options)}`);
  const s = size("text3d", "size", options.size ?? 1), weight = options.weight ?? WEIGHT.initial;
  if (typeof weight !== "number" || !Number.isFinite(weight) || weight < WEIGHT.min || weight > WEIGHT.max) fail("text3d", `weight (half the stroke width, as a share of the letter height) must be a number from ${WEIGHT.min} to ${WEIGHT.max}, got ${show(weight)}`);
  return new Shape({ kind: "text", text, size: s, depth: size("text3d", "depth", options.depth ?? 0.3 * s), weight });
}

export const union = (...parts: Shape[]) => new Shape({ kind: "union", kids: shapes("union", parts, 1) });

export function smoothUnion(...args: [...Shape[], number]): Shape {
  const k = args[args.length - 1];
  if (typeof k !== "number") fail("smoothUnion", `the last argument must be the blend radius (a number), got ${show(k)}. Write smoothUnion(a, b, 0.2)`);
  return new Shape({ kind: "smooth", kids: shapes("smoothUnion", args.slice(0, -1), 2), k: size("smoothUnion", "radius", k) });
}

export function subtract(base: Shape, ...cutters: Shape[]): Shape {
  if (!(base instanceof Shape)) fail("subtract", `the first argument must be the shape to cut from, got ${show(base)}`);
  if (cutters.length === 0) fail("subtract", "needs at least one shape to cut away after the base");
  return new Shape({ kind: "subtract", base: base.node, cutters: shapes("subtract", cutters, 1) });
}

export const intersect = (...parts: Shape[]) => new Shape({ kind: "intersect", kids: shapes("intersect", parts, 2) });

export function blend(a: Shape, b: Shape, t: number): Shape {
  const [na, nb] = shapes("blend", [a, b], 2);
  if (!na || !nb) fail("blend", "needs two shapes");
  return new Shape({ kind: "blend", a: na, b: nb, t: unit("blend", t, "all the first shape", "all the second shape") });
}

export type Image = { width: number; height: number; data: Uint8Array };

export type Look = "glyphs" | "blocks";

export type SolidScene = { parts: Shape[]; bleed?: Shape[]; light?: LightSpec; edges?: boolean; look?: Look; fov?: number; tone?: Partial<Tone>; cols?: number; aspect?: number };
export type PhotoScene = { photo: string | Image; tone?: Partial<Tone>; cols?: number; aspect?: number };
export type Scene = SolidScene | PhotoScene;

export type Parsed = ({ kind: "solid"; parts: Shape[]; bleed: Shape[]; light: LightSpec; edges: boolean; look: Look; fov: number } & Framed) | ({ kind: "photo"; photo: string | Image } & Framed);

export type Framed = { tone: Partial<Tone>; cols: number | null; aspect: number };

function parseAspect(x: unknown, where: string): number {
  if (x === undefined) return ASPECT.initial;
  if (typeof x !== "number" || !Number.isFinite(x) || x < ASPECT.min || x > ASPECT.max) fail(where, `aspect (frame width over height) must be a number from ${ASPECT.min} to ${ASPECT.max}, got ${show(x)}`);
  return x;
}

function parseCols(x: unknown, where: string): number | null {
  if (x === undefined) return null;
  if (typeof x !== "number" || !Number.isInteger(x) || x < COLS.min || x > COLS.max) fail(where, `cols must be a whole number from ${COLS.min} to ${COLS.max}, got ${show(x)}`);
  return x;
}

function parseTone(x: unknown, where: string): Partial<Tone> {
  if (x === undefined) return {};
  if (!isRecord(x)) fail(where, `tone must be an object such as { exposure: 0.5 }, got ${show(x)}`);
  const out: Partial<Tone> = {};
  for (const [k, v] of Object.entries(x)) {
    const key = TONE_KEYS.find((t) => t === k);
    if (!key) fail(where, `tone has an unknown key ${show(k)}; it takes ${TONE_KEYS.join(", ")}`);
    const r = TONE_SPEC[key];
    if (typeof v !== "number" || !Number.isFinite(v) || v < r.min || v > r.max) fail(where, `tone.${key} must be a number from ${r.min} to ${r.max}, got ${show(v)}`);
    out[key] = v;
  }
  return out;
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

export function parseImage(x: unknown, where: string): Image {
  if (!isRecord(x)) fail(where, `photo must be a PNG file path or { width, height, data }, got ${show(x)}`);
  const { width, height, data } = x;
  if (typeof width !== "number" || !Number.isInteger(width) || width < 1 || width > 8192) fail(where, `photo width must be a whole number from 1 to 8192, got ${show(width)}`);
  if (typeof height !== "number" || !Number.isInteger(height) || height < 1 || height > 8192) fail(where, `photo height must be a whole number from 1 to 8192, got ${show(height)}`);
  if (!(data instanceof Uint8Array) || data.length !== width * height * 4) fail(where, `photo data must be a Uint8Array of width × height × 4 RGBA bytes (${width * height * 4}), got ${data instanceof Uint8Array ? `${data.length} bytes` : show(data)}`);
  return { width, height, data };
}

function lightOf(x: unknown, where: string): LightSpec {
  const names = LIGHT_NAMES.map((l) => `"${l}"`).join(", ");
  if (isLightName(x)) return x;
  if (typeof x !== "object" || x === null || Array.isArray(x)) fail(where, `light must be one of ${names}, or { at: [x, y, z] } for a point light placed yourself, got ${show(x)}`);
  const extra = Object.keys(x).filter((k) => k !== "at");
  if (extra.length) fail(where, `light has an unknown key ${JSON.stringify(extra[0])}; a placed light is { at: [x, y, z] }`);
  const at = "at" in x ? x.at : undefined;
  if (!Array.isArray(at) || at.length !== 3 || !at.every((c) => typeof c === "number" && Number.isFinite(c))) fail(where, `light.at must be [x, y, z] in the scene's units (x right, y up, negative z toward the viewer; "upper-left" is [-3, 3.5, -3.5]), got ${show(at)}`);
  const reach = Math.hypot(at[0], at[1], at[2]);
  if (reach < LIGHT_REACH.min || reach > LIGHT_REACH.max) fail(where, `light.at is ${+reach.toFixed(3)} from the centre; keep it from ${LIGHT_REACH.min} to ${LIGHT_REACH.max} away, outside the subject and near enough to light it`);
  return { at: [at[0], at[1], at[2]] };
}

export function parseScene(x: unknown, where = "scene"): Parsed {
  if (x instanceof Shape) fail(where, "must be an object { parts: Shape[] }, got a single shape (wrap it: { parts: [shape] })");
  if (!isRecord(x)) fail(where, `must be an object { parts: Shape[], light?, edges? } or { photo }, got ${show(x)}`);
  const known = "photo" in x ? ["photo", "tone", "cols", "aspect"] : ["parts", "bleed", "light", "edges", "look", "fov", "tone", "cols", "aspect"];
  const extra = Object.keys(x).filter((k) => !known.includes(k));
  if (extra.length) fail(where, `unknown key${extra.length > 1 ? "s" : ""} ${extra.map(show).join(", ")}; a scene has ${known.join(", ")}`);
  const tone = parseTone(x["tone"], where), cols = parseCols(x["cols"], where), aspect = parseAspect(x["aspect"], where);
  if ("photo" in x) {
    const photo = x["photo"];
    if (typeof photo === "string") {
      if (photo.trim() === "") fail(where, "photo must be a path to an image file, got an empty string");
      return { kind: "photo", photo, tone, cols, aspect };
    }
    return { kind: "photo", photo: parseImage(photo, where), tone, cols, aspect };
  }
  const parts = x["parts"];
  if (!Array.isArray(parts)) fail(where, `parts must be a list of shapes, got ${show(parts)}`);
  if (parts.length === 0) fail(where, "parts is empty, so there is nothing to draw");
  const kids = parts.map((p, i) => {
    if (!(p instanceof Shape)) fail(where, `parts[${i}] must be a shape made with this API, got ${show(p)}${twoCopies(p)}`);
    return p;
  });
  const rawBleed = x["bleed"] ?? [];
  if (!Array.isArray(rawBleed)) fail(where, `bleed must be a list of shapes, got ${show(rawBleed)}`);
  const bleed = rawBleed.map((p, i) => {
    if (!(p instanceof Shape)) fail(where, `bleed[${i}] must be a shape made with this API, got ${show(p)}${twoCopies(p)}`);
    return p;
  });
  const light = lightOf(x["light"] ?? "upper-left", where);
  const edges = x["edges"] ?? false;
  if (typeof edges !== "boolean") fail(where, `edges must be true or false, got ${show(edges)}`);
  const look = x["look"] ?? "glyphs";
  if (look !== "glyphs" && look !== "blocks") fail(where, `look must be "glyphs" (ramp characters) or "blocks" (half blocks, two grey pixels per cell), got ${show(look)}`);
  const fov = x["fov"] ?? FOV.initial;
  if (typeof fov !== "number" || !Number.isFinite(fov) || fov < FOV.min || fov > FOV.max) fail(where, `fov (the lens angle in degrees: wider draws near things bigger) must be a number from ${FOV.min} to ${FOV.max}, got ${show(fov)}`);
  return { kind: "solid", parts: kids, bleed, light, edges, look, fov, tone, cols, aspect };
}

export type Timeline = (t: number) => Extract<Parsed, { kind: "solid" }>;

export function parseSceneModule(mod: unknown, file: string): { prompt: string; scene: Parsed; timeline: Timeline | null } {
  if (!isRecord(mod)) fail(file, "is not a module");
  const prompt = mod["prompt"];
  if (typeof prompt !== "string" || prompt.trim() === "") fail(file, `must export prompt: a non-empty string (the request, copied as is), got ${show(prompt)}`);
  if (!("scene" in mod)) fail(file, "must export scene: { parts: Shape[] }, { photo }, or a function (t) => { parts } for a scene that changes over time");
  const raw = mod["scene"];
  if (typeof raw !== "function") return { prompt, scene: parseScene(raw, `${file} scene`), timeline: null };
  const timeline: Timeline = (t) => {
    const where = `${file} scene(${+t.toFixed(4)})`, parsed = parseScene(Reflect.apply(raw, undefined, [t]), where);
    if (parsed.kind === "photo") fail(where, "a scene that changes over time must return { parts }, not a photo");
    return parsed;
  };
  return { prompt, scene: timeline(0), timeline };
}

export { quadruped, SPECIES, GAITS, type Species, type Gait, type QuadrupedOptions } from "./rigs/quadruped.ts";
export type { Rig, Pose } from "./rig.ts";
export { hand, HAND_POSES, FINGERS, type HandPose, type HandOptions } from "./rigs/hand.ts";
export { human, HUMAN_POSES, BUILDS, type HumanPose, type HumanOptions, type Build } from "./rigs/human.ts";
export { bird, BIRDS, BIRD_POSES, type BirdKind, type BirdPose, type BirdOptions } from "./rigs/bird.ts";
export { mesh, MESHES, HUMAN_MOTIONS, HAND_SHAPES, type MeshName, type HumanMotion, type HandShape, type HumanMeshOptions, type HandMeshOptions } from "./mesh.ts";
export type { View } from "./rig.ts";
