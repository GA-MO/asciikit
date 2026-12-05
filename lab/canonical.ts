import { renderSdf, shapeOf } from "./06-sdf/sdf.ts";
import { photoField } from "./09-photo/photo.ts";
import type { Field } from "./core/field.ts";
import type { Grid } from "./core/frame.ts";
import type { Scene } from "./scenes.ts";

const cache = new Map<string, Promise<Field>>();

export function freshField(scene: Scene, grid: Grid): Promise<Field> {
  return scene.kind === "photo" ? photoField(scene.source, grid) : shapeOf(scene).then((s) => renderSdf(s, grid));
}

export function canonicalField(scene: Scene, grid: Grid): Promise<Field> {
  const key = `${scene.id}:${grid.cols}x${grid.rows}:${grid.sx}x${grid.sy}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = freshField(scene, grid);
    cache.set(key, hit);
  }
  return hit;
}
