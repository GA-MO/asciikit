export type Vec3 = readonly [number, number, number];
export type Light = "upper-left" | "upper-right" | "top" | "front";
export const LIGHTS: readonly Light[] = ["upper-left", "upper-right", "top", "front"];

export const MIN_SIZE = 0.001;
export const MAX_SIZE = 1000;
export const MAX_TEXT = 12;
export const TEXT_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,!?&'-+:#@/()";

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
  | { kind: "text"; text: string; size: number; depth: number }
  | { kind: "union"; kids: Node[] }
  | { kind: "smooth"; kids: Node[]; k: number }
  | { kind: "subtract"; base: Node; cutters: Node[] }
  | { kind: "intersect"; kids: Node[] }
  | { kind: "move"; by: Vec3; kid: Node }
  | { kind: "rotate"; deg: Vec3; kid: Node }
  | { kind: "scale"; s: number; kid: Node }
  | { kind: "tone"; t: number; kid: Node }
  | { kind: "mirror"; kid: Node };

const show = (x: unknown): string => (typeof x === "string" ? JSON.stringify(x) : Array.isArray(x) ? `[${x.map(show).join(", ")}]` : String(x));

function fail(fn: string, msg: string): never {
  throw new Error(`${fn}: ${msg}`);
}

function size(fn: string, name: string, x: number): number {
  if (typeof x !== "number" || !Number.isFinite(x) || x < MIN_SIZE || x > MAX_SIZE) fail(fn, `${name} must be a number from ${MIN_SIZE} to ${MAX_SIZE}, got ${show(x)}`);
  return x;
}

function coord(fn: string, name: string, x: number): number {
  if (typeof x !== "number" || !Number.isFinite(x) || Math.abs(x) > MAX_SIZE) fail(fn, `${name} must be a number from -${MAX_SIZE} to ${MAX_SIZE}, got ${show(x)}`);
  return x;
}

function vec(fn: string, name: string, v: Vec3, check: (fn: string, name: string, x: number) => number): Vec3 {
  if (!Array.isArray(v) || v.length !== 3) fail(fn, `${name} must be an array of 3 numbers [x, y, z], got ${show(v)}`);
  return [check(fn, `${name}[0]`, v[0]), check(fn, `${name}[1]`, v[1]), check(fn, `${name}[2]`, v[2])];
}

function shapes(fn: string, xs: readonly unknown[], min: number): Node[] {
  if (xs.length < min) fail(fn, `needs at least ${min} shape${min > 1 ? "s" : ""}, got ${xs.length}`);
  return xs.map((x, i) => {
    if (!(x instanceof Shape)) fail(fn, `argument ${i + 1} must be a shape made with this API, got ${show(x)}`);
    return x.node;
  });
}

export class Shape {
  constructor(readonly node: Node) {}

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
    if (typeof t !== "number" || !Number.isFinite(t) || t < 0 || t > 1) fail("tone", `must be a number from 0 (darkest) to 1 (brightest), got ${show(t)}`);
    return new Shape({ kind: "tone", t, kid: this.node });
  }

  mirrorX(): Shape {
    return new Shape({ kind: "mirror", kid: this.node });
  }
}

export const sphere = (radius: number) => new Shape({ kind: "sphere", r: size("sphere", "radius", radius) });

export const ellipsoid = (radii: Vec3) => new Shape({ kind: "ellipsoid", radii: vec("ellipsoid", "radii", radii, size) });

export function box(dims: Vec3, round = 0): Shape {
  const s = vec("box", "size", dims, size);
  const max = Math.min(...s) / 2;
  if (typeof round !== "number" || !Number.isFinite(round) || round < 0 || round > max) fail("box", `round must be from 0 to half the smallest side (${max}), got ${show(round)}`);
  return new Shape({ kind: "box", size: s, round });
}

export function cylinder(radius: number, height: number, round = 0): Shape {
  const r = size("cylinder", "radius", radius), h = size("cylinder", "height", height);
  const max = Math.min(r, h / 2);
  if (typeof round !== "number" || !Number.isFinite(round) || round < 0 || round > max) fail("cylinder", `round must be from 0 to ${max}, got ${show(round)}`);
  return new Shape({ kind: "cylinder", r, h, round });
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

export const torus = (ringRadius: number, tubeRadius: number) =>
  new Shape({ kind: "torus", R: size("torus", "ringRadius", ringRadius), r: size("torus", "tubeRadius", tubeRadius) });

export const wedge = (dims: Vec3) => new Shape({ kind: "wedge", size: vec("wedge", "size", dims, size) });

export const pyramid = (base: number, height: number) => new Shape({ kind: "pyramid", base: size("pyramid", "base", base), h: size("pyramid", "height", height) });

export function text3d(text: string, options: { size?: number; depth?: number } = {}): Shape {
  if (typeof text !== "string" || text.trim() === "") fail("text3d", `text must be a non-empty string, got ${show(text)}`);
  const chars = [...text];
  if (chars.length > MAX_TEXT) fail("text3d", `at most ${MAX_TEXT} characters read at 64 columns, got ${chars.length} in ${show(text)}`);
  chars.forEach((ch, i) => {
    if (!TEXT_CHARS.includes(ch))
      fail("text3d", `character ${show(ch)} (U+${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}) at index ${i} is not supported. Use A-Z, a-z, 0-9, space and . , ! ? & ' - + : # @ / ( )`);
  });
  if (typeof options !== "object" || options === null) fail("text3d", `options must be { size?, depth? }, got ${show(options)}`);
  const s = size("text3d", "size", options.size ?? 1);
  const depth = size("text3d", "depth", options.depth ?? 0.3 * s);
  return new Shape({ kind: "text", text, size: s, depth });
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

export type Scene = { parts: Shape[]; light?: Light };

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;

export function parseScene(x: unknown, where = "scene"): Scene {
  if (!isRecord(x) || !Array.isArray(x["parts"])) fail(where, `must be an object { parts: Shape[], light? }, got ${x instanceof Shape ? "a single shape (wrap it: { parts: [shape] })" : show(x)}`);
  const parts = x["parts"];
  if (parts.length === 0) fail(where, "parts is empty, so there is nothing to draw");
  const kids = parts.map((p, i) => {
    if (!(p instanceof Shape)) fail(where, `parts[${i}] must be a shape made with this API, got ${show(p)}`);
    return p;
  });
  const light = x["light"];
  if (light === undefined) return { parts: kids };
  const known = LIGHTS.find((l) => l === light);
  if (!known) fail(where, `light must be one of ${LIGHTS.map((l) => `"${l}"`).join(", ")}, got ${show(light)}`);
  return { parts: kids, light: known };
}

export function parseSceneModule(mod: unknown, file: string): { prompt: string; scene: Scene } {
  if (!isRecord(mod)) fail(file, "is not a module");
  const prompt = mod["prompt"];
  if (typeof prompt !== "string" || prompt.trim() === "") fail(file, `must export prompt: a non-empty string, got ${show(prompt)}`);
  if (!("scene" in mod)) fail(file, "must export scene: { parts: Shape[], light? }");
  return { prompt, scene: parseScene(mod["scene"], `${file} scene`) };
}
