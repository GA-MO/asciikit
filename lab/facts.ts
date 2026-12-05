import { join } from "node:path";
import { SCENES } from "./scenes.ts";

export type Facts = Record<string, string>;

function pick(value: unknown, ...keys: string[]): unknown {
  let v = value;
  for (const k of keys) v = typeof v === "object" && v !== null ? new Map(Object.entries(v)).get(k) : undefined;
  return v;
}

function num(value: unknown, where: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`missing number at ${where}`);
  return value;
}

const ms = (x: number) => (x < 10 ? x.toFixed(1) : Math.round(x).toString());
const range = (xs: number[]) => `${ms(Math.min(...xs))} to ${ms(Math.max(...xs))}`;

export function computeFacts(timings: unknown, fps: unknown): Facts {
  const sceneValues = (path: string[], ids = SCENES.map((s) => s.id)) => ids.map((id) => num(pick(timings, ...path, id), [...path, id].join(".")));
  const solid = SCENES.filter((s) => s.kind !== "photo").map((s) => s.id);
  const mesh64 = num(pick(fps, "64x36", "meshPlusMatchMsPerFrame"), "fps 64x36 mesh");
  const sdf64 = num(pick(fps, "64x36", "sdfPlusMatchMsPerFrame"), "fps 64x36 sdf");
  const dom64 = num(pick(fps, "64x36", "browserDomUpdate", "medianMs"), "fps 64x36 dom");
  const mesh = [...sceneValues(["methods", "07-mesh", "smooth"]), ...sceneValues(["methods", "07-mesh", "flat"])];
  return {
    fullSolid: range(sceneValues(["recommendedFullRender"], solid)),
    fullPhoto: ms(num(pick(timings, "recommendedFullRender", "photo"), "recommendedFullRender.photo")),
    mapper: range(sceneValues(["methods", "02-shape", "hybrid"])),
    sdfPoint: range(sceneValues(["methods", "06-sdf", "point"])),
    mesh: range(mesh),
    mesh64: ms(mesh64),
    sdf64: ms(sdf64),
    sdfOverMesh: Math.round(sdf64 / mesh64).toString(),
    meshFps64: Math.round(1000 / mesh64).toString(),
    dom64: ms(dom64),
  };
}

export async function loadFacts(dir: string): Promise<Facts> {
  return computeFacts(await Bun.file(join(dir, "timings.json")).json(), await Bun.file(join(dir, "11-animation", "fps-torus.json")).json());
}

export function fill(text: string, facts: Facts): string {
  return text.replace(/\{(\w+)\}/g, (all, key: string) => {
    const v = facts[key];
    if (v === undefined) throw new Error(`no fact named ${key} for ${all}`);
    return v;
  });
}

export function fillMarkers(text: string, facts: Facts): string {
  return text.replace(/<!-- f:(\w+) -->[^<]*<!-- \/f -->/g, (all, key: string) => {
    const v = facts[key];
    if (v === undefined) throw new Error(`no fact named ${key} for ${all}`);
    return `<!-- f:${key} -->${v}<!-- /f -->`;
  });
}
