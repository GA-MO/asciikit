import { CAMERA_Z, FOCAL, LIGHT } from "../core/frame.ts";
import { len, mul, norm, rotX, rotY, rotZ, type V } from "../core/vec.ts";
import type { Params } from "../13-hillclimb/params.ts";
import { GL_SCENE_IDS, type GlSceneId } from "../14-webgl/gl-scenes.ts";

export type Mat3 = [number, number, number, number, number, number, number, number, number];
export type Crease = { below: number; tone: number };

export type Rig = {
  turn: Mat3;
  zoom: number;
  at: V;
  directional: boolean;
  falloff: number;
  diffuse: number;
  spec: number;
  specPow: number;
  rim: number;
  ao: number;
  crease: Crease | null;
};
export type Rigs = Record<GlSceneId, Rig>;

const ROT = { x: rotX, y: rotY, z: rotZ };

export function rigOf(p: Params): Rig {
  if (p.wrap !== 0 || p.fill[1] !== 0 || p.shadow !== 1 || p.camera !== CAMERA_Z || p.focal !== FOCAL || p.torus.zoom !== 1)
    throw new Error("13-hillclimb's light uses wrap, a fill light, soft shadows, another camera or a zoomed torus, which the WebGL page does not draw; add them to lab/19-tone/shaders.ts");
  const col = (e: V) => (p.stage?.turns ?? []).reduce((q, [axis, angle]) => ROT[axis](q, angle), e);
  const [a, b, c] = [col([1, 0, 0]), col([0, 1, 0]), col([0, 0, 1])];
  return {
    turn: [a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]],
    zoom: p.stage?.zoom ?? 1,
    at: p.directional ? mul(norm(p.light), len(LIGHT)) : p.light,
    directional: p.directional,
    falloff: p.falloff,
    diffuse: p.diffuse,
    spec: p.spec,
    specPow: p.specPow,
    rim: p.rim,
    ao: p.ao,
    crease: p.crease ?? null,
  };
}

const NUMS = ["zoom", "falloff", "diffuse", "spec", "specPow", "rim", "ao"] as const;

function nums(x: unknown, n: number): number[] | null {
  return Array.isArray(x) && x.length === n && x.every((v) => typeof v === "number" && Number.isFinite(v)) ? x.filter((v): v is number => typeof v === "number") : null;
}

function parseRig(x: unknown): Rig | null {
  if (typeof x !== "object" || x === null || !("turn" in x) || !("at" in x) || !("directional" in x) || !("crease" in x) || typeof x.directional !== "boolean") return null;
  const turn = nums(x.turn, 9), at = nums(x.at, 3);
  const fields = new Map(Object.entries(x));
  const scalars = NUMS.map((k) => fields.get(k)).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const crease = x.crease === null ? null : typeof x.crease === "object" && "below" in x.crease && "tone" in x.crease && typeof x.crease.below === "number" && typeof x.crease.tone === "number" ? { below: x.crease.below, tone: x.crease.tone } : undefined;
  if (!turn || !at || scalars.length !== NUMS.length || crease === undefined) return null;
  const [zoom, falloff, diffuse, spec, specPow, rim, ao] = scalars;
  return {
    turn: [turn[0]!, turn[1]!, turn[2]!, turn[3]!, turn[4]!, turn[5]!, turn[6]!, turn[7]!, turn[8]!],
    zoom: zoom!,
    at: [at[0]!, at[1]!, at[2]!],
    directional: x.directional,
    falloff: falloff!,
    diffuse: diffuse!,
    spec: spec!,
    specPow: specPow!,
    rim: rim!,
    ao: ao!,
    crease,
  };
}

export function parseRigs(raw: unknown): Rigs {
  if (typeof raw !== "object" || raw === null) throw new Error("the scene lights embedded in this page are malformed; rebuild it with bun lab/19-tone/build.ts");
  const entries = new Map(Object.entries(raw));
  const rig = (id: GlSceneId) => {
    const r = parseRig(entries.get(id));
    if (!r) throw new Error(`the page has no valid light for the ${id} scene; rebuild it with bun lab/19-tone/build.ts`);
    return r;
  };
  return { torus: rig("torus"), sphere: rig("sphere"), cube: rig("cube"), heart: rig("heart"), logo: rig("logo"), word: rig("word") };
}

export const rigsOf = (paramsFor: (scene: GlSceneId) => Params): Rigs => {
  const [torus, sphere, cube, heart, logo, word] = GL_SCENE_IDS.map((id) => rigOf(paramsFor(id)));
  return { torus: torus!, sphere: sphere!, cube: cube!, heart: heart!, logo: logo!, word: word! };
};
