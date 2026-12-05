import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { shapeOf } from "../06-sdf/sdf.ts";
import { densityArt, RAMP_V0 } from "../01-density/density.ts";
import { gridFor } from "../core/frame.ts";
import { runCli, type Method } from "../core/method.ts";
import type { Scene, SceneId } from "../scenes.ts";
import { cubeMesh, parseObj, rasterize, sphereMesh, surfaceNets, toObj, torusLineMesh, type Mesh } from "./mesh.ts";

const grid = gridFor("spaced", 64);
const NATIVE: Partial<Record<SceneId, () => Mesh>> = { torus: torusLineMesh, sphere: sphereMesh, cube: cubeMesh };
const OUT = join(import.meta.dir, "out");
const meshes = new Map<SceneId, Mesh>();

export async function meshOf(scene: Scene): Promise<Mesh> {
  const hit = meshes.get(scene.id);
  if (hit) return hit;
  const native = NATIVE[scene.id];
  const built = native ? native() : surfaceNets(await shapeOf(scene), 96, 2.2);
  mkdirSync(OUT, { recursive: true });
  const file = join(OUT, `${scene.id}.obj`);
  await Bun.write(file, toObj(built));
  const mesh = parseObj(await Bun.file(file).text());
  meshes.set(scene.id, mesh);
  return mesh;
}

export const method: Method = {
  id: "07-mesh",
  title: "Triangle mesh (OBJ) + z-buffer",
  timed: "render",
  variants: [
    { id: "smooth", label: "smooth normals · ramp .:-=+*#%@", render: async (s) => densityArt(rasterize(await meshOf(s), grid, "smooth"), RAMP_V0) },
    { id: "flat", label: "flat normals · ramp .:-=+*#%@", render: async (s) => densityArt(rasterize(await meshOf(s), grid, "flat"), RAMP_V0) },
  ],
};

if (import.meta.main) await runCli(method, import.meta.dir);
