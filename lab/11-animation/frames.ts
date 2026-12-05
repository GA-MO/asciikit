import { hybridMatcher } from "../02-shape/method.ts";
import { meshOf } from "../07-mesh/method.ts";
import { rasterize } from "../07-mesh/mesh.ts";
import type { Art } from "../core/art.ts";
import type { Grid } from "../core/frame.ts";
import type { Scene } from "../scenes.ts";

export const FRAMES = 24;

export const angleAt = (scene: Scene, i: number) => (scene.kind === "solid" ? (i / FRAMES) * 2 * Math.PI : 0.45 * Math.sin((i / FRAMES) * 2 * Math.PI));

export async function frames(scene: Scene, grid: Grid, count = FRAMES): Promise<{ arts: Art[]; msPerFrame: number }> {
  const mesh = await meshOf(scene), match = await hybridMatcher();
  const arts: Art[] = [];
  const t0 = performance.now();
  for (let i = 0; i < count; i++) arts.push(match(rasterize(mesh, grid, "smooth", angleAt(scene, i))));
  return { arts, msPerFrame: (performance.now() - t0) / count };
}
