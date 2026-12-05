import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { RAMP_V0 } from "../01-density/density.ts";
import { EDGE_SET as SHAPE_EDGE_SET } from "../02-shape/method.ts";
import { CONTRAST as SHAPE_CONTRAST, LAYOUT_6 } from "../02-shape/shape.ts";
import { rasterize, signedDistance, svgUrl } from "../core/raster.ts";
import { sceneById } from "../scenes.ts";
import { buildPage } from "./build-page.ts";
import { FIELD_H, FIELD_W, SD_RANGE, type FlatFields, type FlatId } from "./gl-scenes.ts";
import { CONTRAST, EDGE_SET, INNER, OUTER, RADIUS, RAMP } from "./mapper.ts";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const checks: [string, unknown, unknown][] = [
  ["ramp", RAMP, RAMP_V0],
  ["edge set", EDGE_SET, SHAPE_EDGE_SET],
  ["inner regions", INNER, LAYOUT_6.inner],
  ["outer regions", OUTER, LAYOUT_6.outer],
  ["region radius", RADIUS, LAYOUT_6.radius],
  ["contrast", CONTRAST, SHAPE_CONTRAST],
];
for (const [what, mine, theirs] of checks) if (!same(mine, theirs)) throw new Error(`mapper.ts ${what} differs from the 02-shape hybrid: ${JSON.stringify(mine)} vs ${JSON.stringify(theirs)}`);

async function flatField(id: FlatId) {
  const scene = sceneById(id);
  if (scene.kind !== "flat") throw new Error(`scene ${id} is not a flat scene`);
  const r = (await rasterize([{ key: `${id}-mask`, src: svgUrl(scene.drawing), fit: "fill" }], FIELD_W, FIELD_H)).get(`${id}-mask`);
  if (!r) throw new Error(`no raster for ${id}`);
  const sd = signedDistance(r);
  const bytes = Uint8Array.from(sd, (d) => Math.round(Math.min(1, Math.max(0, (d + SD_RANGE) / (2 * SD_RANGE))) * 255));
  return { w: FIELD_W, h: FIELD_H, tilt: scene.tilt, depth: scene.depth, data: Buffer.from(deflateSync(bytes, { level: 9 })).toString("base64") };
}

const fields: FlatFields = { logo: await flatField("logo"), word: await flatField("word") };
const size = await buildPage({
  entry: join(import.meta.dir, "page.ts"),
  out: join(import.meta.dir, "index.html"),
  title: "asciikit · real-time WebGL2",
  label: "A 3D scene drawn in shaded ASCII characters",
  cols: 120,
  fields,
});
console.log(`wrote lab/14-webgl/index.html (${(size / 1024).toFixed(0)} KB)`);
