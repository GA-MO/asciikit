import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { densityArt, RAMP_V0 } from "../01-density/density.ts";
import { inflatedShape, renderSdf, shapeOf } from "../06-sdf/sdf.ts";
import { gridFor } from "../core/frame.ts";
import { runCli, type Method } from "../core/method.ts";
import { greyAlphaPng } from "../core/png.ts";
import { GENERATED_PHOTO, type Scene } from "../scenes.ts";
import { cutoutUrl, photoField } from "./photo.ts";

const portable = (source: string) => (/\.hei[cf]$/i.test(source) ? GENERATED_PHOTO : source);

const grid = gridFor("spaced", 64);
const OUT = join(import.meta.dir, "out");

const studio = new Map<string, Promise<string>>();

async function writeStudio(scene: Scene): Promise<string> {
  mkdirSync(OUT, { recursive: true });
  const file = join(OUT, `${scene.id}-studio.png`);
  const f = renderSdf(await shapeOf(scene), gridFor("spaced", 96));
  await Bun.write(file, greyAlphaPng(f.w, f.h, f.lum, new Float32Array(f.w * f.h).fill(1)));
  return file;
}

function photoOf(scene: Scene): Promise<string> {
  if (scene.kind === "photo") return Promise.resolve(scene.source);
  let hit = studio.get(scene.id);
  if (!hit) {
    hit = writeStudio(scene);
    studio.set(scene.id, hit);
  }
  return hit;
}

export const method: Method = {
  id: "09-photo",
  title: "Photo + Vision cutout",
  timed: "field",
  variants: [
    { id: "luma", label: "default cutout (Vision on macOS) · luminance · ramp", render: async (s) => densityArt(await photoField(await photoOf(s), grid), RAMP_V0) },
    { id: "luma-js", label: "portable JS cutout (any OS) · luminance · ramp", render: async (s) => densityArt(await photoField(portable(await photoOf(s)), grid, "js"), RAMP_V0) },
    {
      id: "relit",
      timed: "render",
      label: "cutout · pseudo-depth from silhouette · relit",
      render: async (s) => densityArt(renderSdf(await inflatedShape(s.id, await cutoutUrl(await photoOf(s)), [-0.25, -0.1]), grid), RAMP_V0),
    },
  ],
};

if (import.meta.main) await runCli(method, import.meta.dir);
