import { emptyField, type Field } from "../core/field.ts";
import type { Grid } from "../core/frame.ts";
import { rasterize, svgUrl } from "../core/raster.ts";
import { cutoutUrl } from "../09-photo/photo.ts";
import type { Scene } from "../scenes.ts";

const posterized = (png: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1425 1000" width="1425" height="1000"><filter id="p"><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="discrete" tableValues="0.12 0.35 0.6 0.9"/><feFuncG type="discrete" tableValues="0.12 0.35 0.6 0.9"/><feFuncB type="discrete" tableValues="0.12 0.35 0.6 0.9"/></feComponentTransfer></filter><image filter="url(#p)" x="85" y="60" width="1255" height="880" preserveAspectRatio="xMidYMid meet" href="${png}"/></svg>`;

export async function drawingSvg(scene: Scene): Promise<string> {
  return scene.kind === "photo" ? posterized(await cutoutUrl(scene.source)) : scene.drawing;
}

export async function vectorField(scene: Scene, grid: Grid): Promise<Field> {
  const f = emptyField(grid);
  const r = (await rasterize([{ key: `${scene.id}-vector`, src: svgUrl(await drawingSvg(scene)), fit: "fill" }], f.w, f.h)).get(`${scene.id}-vector`)!;
  for (let i = 0; i < f.w * f.h; i++) {
    const a = r.alpha[i]!;
    if (a < 0.02) continue;
    f.cover[i] = a;
    f.lum[i] = r.lum[i]! * a;
    f.depth[i] = 5;
    f.id[i] = 1;
  }
  return f;
}
