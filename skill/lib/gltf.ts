export type Vec3 = readonly [number, number, number];
export type Quat = readonly [number, number, number, number];
export type Trs = { t: Vec3; r: Quat; s: Vec3 };

export const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 } as const;
export type AccessorType = keyof typeof COMPONENTS;
export const BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 } as const;
export type ComponentType = keyof typeof BYTES;

export type Accessor = { count: number; type: AccessorType; component: ComponentType; normalized: boolean; view: number | null; offset: number };
export type BufferView = { offset: number; length: number; stride: number | null };
export type GNode = { name: string; children: number[]; rest: Trs; matrix: number[] | null; mesh: number | null; skin: number | null };
export type Primitive = { position: number; indices: number | null; joints: number | null; weights: number | null; mode: number };
export type GMesh = { name: string; primitives: Primitive[] };
export type Skin = { joints: number[]; inverseBind: number | null };
export const PATHS = ["translation", "rotation", "scale"] as const;
export type Path = (typeof PATHS)[number];
export type Channel = { node: number; path: Path; input: number; output: number; step: boolean };
export type Animation = { name: string; channels: Channel[] };
export type Gltf = { name: string; accessors: Accessor[]; views: BufferView[]; nodes: GNode[]; meshes: GMesh[]; skins: Skin[]; animations: Animation[]; bin: Uint8Array };

const GLB_MAGIC = 0x46546c67, JSON_CHUNK = 0x4e4f534a, BIN_CHUNK = 0x004e4942;

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

class Reader {
  readonly file: string;

  constructor(file: string) {
    this.file = file;
  }

  fail(where: string, msg: string): never {
    throw new Error(`${this.file}: ${where} ${msg}`);
  }

  list(x: unknown, where: string): unknown[] {
    if (x === undefined) return [];
    if (!Array.isArray(x)) this.fail(where, "must be a list");
    return x;
  }

  obj(x: unknown, where: string): Record<string, unknown> {
    if (!isObj(x)) this.fail(where, "must be an object");
    return x;
  }

  index(x: unknown, where: string, size: number): number {
    if (typeof x !== "number" || !Number.isInteger(x) || x < 0 || x >= size) this.fail(where, `must be an index below ${size}, got ${String(x)}`);
    return x;
  }

  maybeIndex(x: unknown, where: string, size: number): number | null {
    return x === undefined ? null : this.index(x, where, size);
  }

  whole(x: unknown, where: string, fallback?: number): number {
    if (x === undefined && fallback !== undefined) return fallback;
    if (typeof x !== "number" || !Number.isInteger(x) || x < 0) this.fail(where, `must be a whole number, got ${String(x)}`);
    return x;
  }

  numbers(x: unknown, where: string, n: number, fallback: readonly number[]): number[] {
    if (x === undefined) return [...fallback];
    const a = this.list(x, where);
    if (a.length !== n || !a.every((v) => typeof v === "number" && Number.isFinite(v))) this.fail(where, `must be ${n} finite numbers`);
    return a.map(Number);
  }

  name(x: unknown, fallback: string): string {
    return typeof x === "string" ? x : fallback;
  }
}

function chunks(bytes: Uint8Array, r: Reader): { json: unknown; bin: Uint8Array } {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 20 || dv.getUint32(0, true) !== GLB_MAGIC) r.fail("file", "is not a binary glTF (.glb)");
  if (dv.getUint32(4, true) !== 2) r.fail("file", "must be glTF version 2");
  let off = 12, json: unknown = undefined, bin: Uint8Array = new Uint8Array(0);
  while (off + 8 <= bytes.byteLength) {
    const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
    if (off + 8 + len > bytes.byteLength) r.fail("file", "is cut short");
    const chunk = bytes.subarray(off + 8, off + 8 + len);
    if (type === JSON_CHUNK) {
      const parsed: Json = JSON.parse(new TextDecoder().decode(chunk));
      json = parsed;
    } else if (type === BIN_CHUNK) bin = chunk;
    off += 8 + len;
  }
  if (json === undefined) r.fail("file", "has no JSON chunk");
  return { json, bin };
}

const isAccessorType = (x: unknown): x is AccessorType => typeof x === "string" && x in COMPONENTS;
const isComponent = (x: unknown): x is ComponentType => typeof x === "number" && x in BYTES;
const isPath = (x: unknown): x is Path => PATHS.some((p) => p === x);

export function readGlb(bytes: Uint8Array, file: string): Gltf {
  const r: Reader = new Reader(file);
  const { json, bin } = chunks(bytes, r);
  const j = r.obj(json, "JSON");
  const views = r.list(j["bufferViews"], "bufferViews").map((x, i): BufferView => {
    const v = r.obj(x, `bufferViews[${i}]`);
    const offset = r.whole(v["byteOffset"], `bufferViews[${i}].byteOffset`, 0), length = r.whole(v["byteLength"], `bufferViews[${i}].byteLength`);
    if (offset + length > bin.byteLength) r.fail(`bufferViews[${i}]`, "runs past the binary chunk");
    return { offset, length, stride: v["byteStride"] === undefined ? null : r.whole(v["byteStride"], `bufferViews[${i}].byteStride`) };
  });
  const accessors = r.list(j["accessors"], "accessors").map((x, i): Accessor => {
    const a = r.obj(x, `accessors[${i}]`);
    const type = a["type"], component = a["componentType"];
    if (!isAccessorType(type)) r.fail(`accessors[${i}].type`, `is not one of ${Object.keys(COMPONENTS).join(", ")}`);
    if (!isComponent(component)) r.fail(`accessors[${i}].componentType`, "is not a supported number type");
    const view = r.maybeIndex(a["bufferView"], `accessors[${i}].bufferView`, views.length);
    const acc: Accessor = { count: r.whole(a["count"], `accessors[${i}].count`), type, component, normalized: a["normalized"] === true, view, offset: r.whole(a["byteOffset"], `accessors[${i}].byteOffset`, 0) };
    if (view !== null) {
      const bv = views[view]!, size = BYTES[component] * COMPONENTS[type], stride = bv.stride ?? size;
      if (acc.count > 0 && acc.offset + (acc.count - 1) * stride + size > bv.length) r.fail(`accessors[${i}]`, "runs past its buffer view");
    }
    return acc;
  });
  const rawNodes = r.list(j["nodes"], "nodes");
  const rawMeshes = r.list(j["meshes"], "meshes");
  const rawSkins = r.list(j["skins"], "skins");
  const nodes = rawNodes.map((x, i): GNode => {
    const n = r.obj(x, `nodes[${i}]`), w = `nodes[${i}]`;
    const matrix = n["matrix"] === undefined ? null : r.numbers(n["matrix"], `${w}.matrix`, 16, []);
    const t = r.numbers(n["translation"], `${w}.translation`, 3, [0, 0, 0]), q = r.numbers(n["rotation"], `${w}.rotation`, 4, [0, 0, 0, 1]), s = r.numbers(n["scale"], `${w}.scale`, 3, [1, 1, 1]);
    return {
      name: r.name(n["name"], `node${i}`),
      children: r.list(n["children"], `${w}.children`).map((c, k) => r.index(c, `${w}.children[${k}]`, rawNodes.length)),
      rest: { t: [t[0]!, t[1]!, t[2]!], r: [q[0]!, q[1]!, q[2]!, q[3]!], s: [s[0]!, s[1]!, s[2]!] },
      matrix,
      mesh: r.maybeIndex(n["mesh"], `${w}.mesh`, rawMeshes.length),
      skin: r.maybeIndex(n["skin"], `${w}.skin`, rawSkins.length),
    };
  });
  const meshes = rawMeshes.map((x, i): GMesh => {
    const m = r.obj(x, `meshes[${i}]`);
    return {
      name: r.name(m["name"], `mesh${i}`),
      primitives: r.list(m["primitives"], `meshes[${i}].primitives`).map((px, k): Primitive => {
        const p = r.obj(px, `meshes[${i}].primitives[${k}]`), w = `meshes[${i}].primitives[${k}]`;
        const at = r.obj(p["attributes"], `${w}.attributes`);
        return {
          position: r.index(at["POSITION"], `${w}.attributes.POSITION`, accessors.length),
          indices: r.maybeIndex(p["indices"], `${w}.indices`, accessors.length),
          joints: r.maybeIndex(at["JOINTS_0"], `${w}.attributes.JOINTS_0`, accessors.length),
          weights: r.maybeIndex(at["WEIGHTS_0"], `${w}.attributes.WEIGHTS_0`, accessors.length),
          mode: r.whole(p["mode"], `${w}.mode`, 4),
        };
      }),
    };
  });
  const skins = rawSkins.map((x, i): Skin => {
    const s = r.obj(x, `skins[${i}]`);
    return { joints: r.list(s["joints"], `skins[${i}].joints`).map((v, k) => r.index(v, `skins[${i}].joints[${k}]`, nodes.length)), inverseBind: r.maybeIndex(s["inverseBindMatrices"], `skins[${i}].inverseBindMatrices`, accessors.length) };
  });
  const animations = r.list(j["animations"], "animations").map((x, i): Animation => {
    const a = r.obj(x, `animations[${i}]`), w = `animations[${i}]`;
    const samplers = r.list(a["samplers"], `${w}.samplers`).map((sx, k) => {
      const s = r.obj(sx, `${w}.samplers[${k}]`);
      return { input: r.index(s["input"], `${w}.samplers[${k}].input`, accessors.length), output: r.index(s["output"], `${w}.samplers[${k}].output`, accessors.length), interp: s["interpolation"] ?? "LINEAR" };
    });
    const channels = r.list(a["channels"], `${w}.channels`).flatMap((cx, k): Channel[] => {
      const c = r.obj(cx, `${w}.channels[${k}]`), target = r.obj(c["target"], `${w}.channels[${k}].target`);
      const path = target["path"];
      if (!isPath(path) || target["node"] === undefined) return [];
      const s = samplers[r.index(c["sampler"], `${w}.channels[${k}].sampler`, samplers.length)]!;
      if (s.interp !== "LINEAR" && s.interp !== "STEP") r.fail(`${w}.channels[${k}]`, `uses ${String(s.interp)} interpolation; only LINEAR and STEP are read`);
      return [{ node: r.index(target["node"], `${w}.channels[${k}].target.node`, nodes.length), path, input: s.input, output: s.output, step: s.interp === "STEP" }];
    });
    return { name: r.name(a["name"], `animation${i}`), channels };
  });
  return { name: file, accessors, views, nodes, meshes, skins, animations, bin };
}

export function read(g: Gltf, index: number): Float64Array {
  const a = g.accessors[index];
  if (!a) throw new Error(`${g.name}: no accessor ${index}`);
  const n = COMPONENTS[a.type], out = new Float64Array(a.count * n);
  if (a.view === null) return out;
  const bv = g.views[a.view]!, size = BYTES[a.component], stride = bv.stride ?? size * n;
  const dv = new DataView(g.bin.buffer, g.bin.byteOffset + bv.offset + a.offset);
  for (let k = 0; k < a.count; k++)
    for (let c = 0; c < n; c++) {
      const o = k * stride + c * size;
      let v: number;
      switch (a.component) {
        case 5126: v = dv.getFloat32(o, true); break;
        case 5125: v = dv.getUint32(o, true); break;
        case 5123: v = dv.getUint16(o, true); if (a.normalized) v /= 65535; break;
        case 5121: v = dv.getUint8(o); if (a.normalized) v /= 255; break;
        case 5122: v = dv.getInt16(o, true); if (a.normalized) v = Math.max(v / 32767, -1); break;
        case 5120: v = dv.getInt8(o); if (a.normalized) v = Math.max(v / 127, -1); break;
      }
      out[k * n + c] = v;
    }
  return out;
}

export function clipLength(g: Gltf, anim: Animation): number {
  let end = 0;
  for (const c of anim.channels) {
    const times = read(g, c.input);
    end = Math.max(end, times[times.length - 1] ?? 0);
  }
  return end;
}

function sampleAt(times: Float64Array, values: Float64Array, n: number, t: number, step: boolean): number[] {
  const last = times.length - 1;
  if (last < 0) return [];
  const tt = Math.min(Math.max(t, times[0]!), times[last]!);
  let i = 0;
  while (i < last - 1 && times[i + 1]! < tt) i++;
  const at = (k: number) => Array.from({ length: n }, (_, c) => values[k * n + c]!);
  if (last === 0 || step) return at(i);
  const span = times[i + 1]! - times[i]!, f = span > 0 ? Math.min(1, Math.max(0, (tt - times[i]!) / span)) : 0;
  const a = at(i), b = at(i + 1);
  return n === 4 ? slerp(a, b, f) : a.map((x, c) => x + (b[c]! - x) * f);
}

export function slerp(a: readonly number[], b: readonly number[], f: number): number[] {
  const dot = a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]! + a[3]! * b[3]!;
  const bb = dot < 0 ? b.map((x) => -x) : b;
  const q = a.map((x, c) => x + (bb[c]! - x) * f), l = Math.hypot(...q) || 1;
  return q.map((x) => x / l);
}

export function sampleClip(g: Gltf, anim: Animation, t: number): Map<number, Partial<Trs>> {
  const out = new Map<number, Partial<Trs>>();
  for (const c of anim.channels) {
    const n = c.path === "rotation" ? 4 : 3, v = sampleAt(read(g, c.input), read(g, c.output), n, t, c.step);
    const entry = out.get(c.node) ?? {};
    if (c.path === "rotation") entry.r = [v[0]!, v[1]!, v[2]!, v[3]!];
    else if (c.path === "translation") entry.t = [v[0]!, v[1]!, v[2]!];
    else entry.s = [v[0]!, v[1]!, v[2]!];
    out.set(c.node, entry);
  }
  return out;
}

export type M4 = Float64Array;

export function compose(p: Trs): M4 {
  const [x, y, z, w] = p.r, [sx, sy, sz] = p.s;
  return new Float64Array([
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    p.t[0], p.t[1], p.t[2], 1,
  ]);
}

export function mul4(a: M4, b: M4): M4 {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r]! * b[c * 4 + k]!;
      o[c * 4 + r] = s;
    }
  return o;
}

export const apply4 = (m: M4, x: number, y: number, z: number): Vec3 => [m[0]! * x + m[4]! * y + m[8]! * z + m[12]!, m[1]! * x + m[5]! * y + m[9]! * z + m[13]!, m[2]! * x + m[6]! * y + m[10]! * z + m[14]!];

export function worldMatrices(g: Gltf, local: (node: number) => Trs): M4[] {
  const parent = g.nodes.map(() => -1);
  g.nodes.forEach((n, i) => n.children.forEach((c) => (parent[c] = i)));
  const world: (M4 | null)[] = g.nodes.map(() => null);
  const visiting = new Set<number>();
  const of = (i: number): M4 => {
    const done = world[i];
    if (done) return done;
    if (visiting.has(i)) throw new Error(`${g.name}: node ${i} is its own ancestor`);
    visiting.add(i);
    const n = g.nodes[i]!, own = n.matrix ? new Float64Array(n.matrix) : compose(local(i));
    const m = parent[i]! >= 0 ? mul4(of(parent[i]!), own) : own;
    world[i] = m;
    return m;
  };
  return g.nodes.map((_, i) => of(i));
}

export function triangles(g: Gltf, world: M4[]): Float64Array {
  const out: number[] = [];
  g.nodes.forEach((n, ni) => {
    if (n.mesh === null) return;
    for (const p of g.meshes[n.mesh]!.primitives) {
      if (p.mode !== 4) continue;
      const pos = read(g, p.position), nv = pos.length / 3;
      const placed = new Float64Array(pos.length);
      if (n.skin !== null && p.joints !== null && p.weights !== null) {
        const skin = g.skins[n.skin]!, ibm = skin.inverseBind === null ? null : read(g, skin.inverseBind);
        const jm = skin.joints.map((jn, k) => (ibm ? mul4(world[jn]!, ibm.subarray(k * 16, k * 16 + 16)) : world[jn]!));
        const J = read(g, p.joints), W = read(g, p.weights);
        for (let i = 0; i < nv; i++) {
          let x = 0, y = 0, z = 0, total = 0;
          for (let c = 0; c < 4; c++) {
            const w = W[i * 4 + c]!, m = jm[J[i * 4 + c]!];
            if (!w || !m) continue;
            const q = apply4(m, pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
            x += w * q[0];
            y += w * q[1];
            z += w * q[2];
            total += w;
          }
          const k = total > 0 ? 1 / total : 1;
          placed[i * 3] = x * k;
          placed[i * 3 + 1] = y * k;
          placed[i * 3 + 2] = z * k;
        }
      } else {
        const m = world[ni]!;
        for (let i = 0; i < nv; i++) placed.set(apply4(m, pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!), i * 3);
      }
      const idx = p.indices === null ? Float64Array.from({ length: nv }, (_, i) => i) : read(g, p.indices);
      for (let k = 0; k + 2 < idx.length; k += 3)
        for (const c of [idx[k]!, idx[k + 1]!, idx[k + 2]!]) out.push(placed[c * 3]!, placed[c * 3 + 1]!, placed[c * 3 + 2]!);
    }
  });
  return new Float64Array(out);
}
