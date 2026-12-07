import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { clipLength, compose, mul4, read, readGlb, triangles, worldMatrices, type Gltf, type Primitive, type Quat, type Trs, type Vec3 } from "../../skill/lib/gltf.ts";

type Source = { file: string; sha256: string; out: string; clips: Record<string, string>; turn: Vec3; height: number };

export const SOURCES: Source[] = [
  { file: "c3Ibh9I3udk.glb", sha256: "", out: "human.glb", clips: { "Human Armature|Run": "run", "Human Armature|Walk": "walk" }, turn: [0, 0, 0], height: 1.77 },
  { file: "BEy8jbxm6A.glb", sha256: "", out: "hand.glb", clips: { Scene: "close" }, turn: [-90, 0, -90], height: 1.9 },
];

const DEG = Math.PI / 180;
function quatOf(turn: Vec3): Quat {
  const q = (axis: 0 | 1 | 2, deg: number): [number, number, number, number] => {
    const h = (deg * DEG) / 2, v: [number, number, number, number] = [0, 0, 0, Math.cos(h)];
    v[axis] = Math.sin(h);
    return v;
  };
  const m = (a: Quat, b: Quat): Quat => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  return m(q(2, turn[2]), m(q(1, turn[1]), q(0, turn[0])));
}

function placement(g: Gltf, s: Source): Trs {
  const r = quatOf(s.turn), turned = compose({ t: [0, 0, 0], r, s: [1, 1, 1] });
  const tris = triangles(g, worldMatrices(g, (i) => g.nodes[i]!.rest).map((m) => mul4(turned, m)));
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tris.length; i += 3)
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a]!, tris[i + a]!);
      hi[a] = Math.max(hi[a]!, tris[i + a]!);
    }
  const k = s.height / (hi[1]! - lo[1]!);
  return { t: [-k * (lo[0]! + hi[0]!) / 2, -k * lo[1]!, -k * (lo[2]! + hi[2]!) / 2], r, s: [k, k, k] };
}

class Bin {
  parts: Uint8Array[] = [];
  size = 0;
  views: { buffer: number; byteOffset: number; byteLength: number }[] = [];
  accessors: Record<string, string | number | boolean | number[]>[] = [];

  add(bytes: Uint8Array, accessor: Record<string, string | number | boolean | number[]>): number {
    const pad = (4 - (this.size % 4)) % 4;
    if (pad) this.push(new Uint8Array(pad));
    this.views.push({ buffer: 0, byteOffset: this.size, byteLength: bytes.byteLength });
    this.push(bytes);
    this.accessors.push({ ...accessor, bufferView: this.views.length - 1 });
    return this.accessors.length - 1;
  }

  push(b: Uint8Array) {
    this.parts.push(b);
    this.size += b.byteLength;
  }

  floats(v: Float64Array, type: string, count: number, bounds = false): number {
    const f = new Float32Array(v);
    const extra: Record<string, number[]> = {};
    if (bounds) {
      const n = v.length / count, mn = Array.from({ length: n }, () => Infinity), mx = Array.from({ length: n }, () => -Infinity);
      f.forEach((x, i) => {
        mn[i % n] = Math.min(mn[i % n]!, x);
        mx[i % n] = Math.max(mx[i % n]!, x);
      });
      extra["min"] = mn;
      extra["max"] = mx;
    }
    return this.add(new Uint8Array(f.buffer), { componentType: 5126, count, type, ...extra });
  }
}

function weld(g: Gltf, p: Primitive): { pos: Float64Array; joints: Float64Array | null; weights: Float64Array | null; indices: number[] } {
  const pos = read(g, p.position), J = p.joints === null ? null : read(g, p.joints), W = p.weights === null ? null : read(g, p.weights);
  const nv = pos.length / 3, idx = p.indices === null ? Array.from({ length: nv }, (_, i) => i) : Array.from(read(g, p.indices));
  const seen = new Map<string, number>(), keep: number[] = [], remap: number[] = [];
  for (let i = 0; i < nv; i++) {
    const key = [...pos.subarray(i * 3, i * 3 + 3)].map((x) => x.toFixed(5)).join() + (J && W ? `|${[...J.subarray(i * 4, i * 4 + 4)].join()}|${[...W.subarray(i * 4, i * 4 + 4)].map((x) => x.toFixed(3)).join()}` : "");
    const found = seen.get(key);
    if (found !== undefined) remap.push(found);
    else {
      seen.set(key, keep.length);
      remap.push(keep.length);
      keep.push(i);
    }
  }
  if (keep.length > 65535) throw new Error(`${g.name}: ${keep.length} vertices after welding; the trimmed file stores 16-bit indices`);
  const pick = (a: Float64Array, n: number) => Float64Array.from(keep.flatMap((i) => [...a.subarray(i * n, i * n + n)]));
  return { pos: pick(pos, 3), joints: J && pick(J, 4), weights: W && pick(W, 4), indices: idx.map((i) => remap[i]!) };
}

export function trim(g: Gltf, s: Source): Uint8Array {
  const bin = new Bin();
  const meshes = g.meshes.map((m) => ({
    name: m.name,
    primitives: m.primitives.filter((p) => p.mode === 4).map((p) => {
      const w = weld(g, p);
      const pos = w.pos;
      const attributes: Record<string, number> = { POSITION: bin.floats(pos, "VEC3", pos.length / 3, true) };
      if (w.joints !== null && w.weights !== null) {
        const J = w.joints, W = w.weights;
        attributes["JOINTS_0"] = bin.add(Uint8Array.from(J), { componentType: 5121, count: J.length / 4, type: "VEC4" });
        const w8 = new Uint8Array(W.length);
        for (let i = 0; i < W.length; i += 4) {
          const t = W[i]! + W[i + 1]! + W[i + 2]! + W[i + 3]! || 1;
          for (let c = 0; c < 4; c++) w8[i + c] = Math.round((W[i + c]! / t) * 255);
        }
        attributes["WEIGHTS_0"] = bin.add(w8, { componentType: 5121, normalized: true, count: W.length / 4, type: "VEC4" });
      }
      return { attributes, indices: bin.add(new Uint8Array(new Uint16Array(w.indices).buffer), { componentType: 5123, count: w.indices.length, type: "SCALAR" }) };
    }),
  }));
  const skins = g.skins.map((sk) => {
    if (sk.inverseBind === null) return { joints: sk.joints };
    const ibm = read(g, sk.inverseBind);
    return { joints: sk.joints, inverseBindMatrices: bin.floats(ibm, "MAT4", ibm.length / 16) };
  });
  const animations = g.animations.flatMap((a) => {
    const name = s.clips[a.name];
    if (name === undefined) return [];
    const samplers: { input: number; output: number; interpolation: string }[] = [];
    const channels = a.channels.map((c) => {
      const times = read(g, c.input), values = read(g, c.output);
      samplers.push({ input: bin.floats(times, "SCALAR", times.length, true), output: bin.floats(values, c.path === "rotation" ? "VEC4" : "VEC3", times.length), interpolation: c.step ? "STEP" : "LINEAR" });
      return { sampler: samplers.length - 1, target: { node: c.node, path: c.path } };
    });
    return [{ name, samplers, channels }];
  });
  const missing = Object.values(s.clips).filter((n) => !animations.some((a) => a.name === n));
  if (missing.length) throw new Error(`${s.file}: clips not found: ${missing.join(", ")}; it has ${g.animations.map((a) => a.name).join(", ")}`);
  const place = placement(g, s), root = g.nodes.length;
  const hasParent = new Set(g.nodes.flatMap((n) => n.children));
  const nodes = g.nodes.map((n) => {
    const node: Record<string, string | number | number[]> = { name: n.name };
    if (n.children.length) node["children"] = n.children;
    if (n.matrix) node["matrix"] = n.matrix;
    else {
      node["translation"] = [...n.rest.t];
      node["rotation"] = [...n.rest.r];
      node["scale"] = [...n.rest.s];
    }
    if (n.mesh !== null) node["mesh"] = n.mesh;
    if (n.skin !== null) node["skin"] = n.skin;
    return node;
  });
  nodes.push({ name: "asciikit", children: g.nodes.flatMap((_, i) => (hasParent.has(i) ? [] : [i])), translation: [...place.t], rotation: [...place.r], scale: [...place.s] });
  const json = { asset: { version: "2.0", generator: "asciikit lab/21-mesh/trim.ts" }, scene: 0, scenes: [{ nodes: [root] }], nodes, meshes, skins, animations, accessors: bin.accessors, bufferViews: bin.views, buffers: [{ byteLength: bin.size }] };
  const text = new TextEncoder().encode(JSON.stringify(json));
  const jsonPad = new Uint8Array(Math.ceil(text.byteLength / 4) * 4).fill(0x20);
  jsonPad.set(text);
  const binAll = new Uint8Array(Math.ceil(bin.size / 4) * 4);
  let o = 0;
  for (const p of bin.parts) {
    binAll.set(p, o);
    o += p.byteLength;
  }
  const total = 12 + 8 + jsonPad.byteLength + 8 + binAll.byteLength, out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  dv.setUint32(12, jsonPad.byteLength, true);
  dv.setUint32(16, 0x4e4f534a, true);
  out.set(jsonPad, 20);
  dv.setUint32(20 + jsonPad.byteLength, binAll.byteLength, true);
  dv.setUint32(24 + jsonPad.byteLength, 0x004e4942, true);
  out.set(binAll, 28 + jsonPad.byteLength);
  return out;
}

if (import.meta.main) {
  const dir = process.argv[2];
  if (!dir) throw new Error("usage: bun lab/21-mesh/trim.ts <folder holding the source .glb files>");
  const outDir = join(import.meta.dirname, "..", "..", "skill", "lib", "meshes");
  mkdirSync(outDir, { recursive: true });
  for (const s of SOURCES) {
    const bytes = new Uint8Array(readFileSync(join(dir, s.file)));
    const sha = createHash("sha256").update(bytes).digest("hex");
    if (s.sha256 && s.sha256 !== sha) throw new Error(`${s.file}: sha256 ${sha} is not the recorded ${s.sha256}; this is not the file the credits name`);
    const g = readGlb(bytes, s.file), out = trim(g, s);
    writeFileSync(join(outDir, s.out), out);
    const t = readGlb(out, s.out);
    console.log(`${s.file} (${bytes.byteLength} B, sha256 ${sha}) -> ${s.out} (${out.byteLength} B), clips ${t.animations.map((a) => `${a.name} ${clipLength(t, a).toFixed(3)} s`).join(", ")}`);
  }
}
