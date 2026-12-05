import { mkdirSync } from "node:fs";
import { glyphTable } from "./02-shape/glyphs.ts";
import { surfaceNets } from "./07-mesh/mesh.ts";
import { shapeOf } from "./06-sdf/sdf.ts";
import { rasterize, svgUrl } from "./core/raster.ts";
import { sceneById } from "./scenes.ts";
import { cutoutBin, cutoutUrl } from "./09-photo/photo.ts";
import { renderSdf } from "./06-sdf/sdf.ts";
import { gridFor } from "./core/frame.ts";
import { greyAlphaPng } from "./core/png.ts";
import { canUseVision, defaultPhoto, run } from "./core/platform.ts";
import { GENERATED_PHOTO } from "./scenes.ts";
import { join } from "node:path";

const time = async (fn: () => Promise<unknown> | unknown) => {
  const t0 = performance.now();
  await fn();
  return +(performance.now() - t0).toFixed(0);
};
const nonce = Date.now().toString(36);
const word = sceneById("word");
if (word.kind !== "flat") throw new Error("word scene must be flat");
mkdirSync(join(import.meta.dir, "09-photo", "out"), { recursive: true });
const studio = join(import.meta.dir, "09-photo", "out", "cold-heart-studio.png");
const studioField = renderSdf(await shapeOf(sceneById("heart")), gridFor("spaced", 96));
await Bun.write(studio, greyAlphaPng(studioField.w, studioField.h, studioField.lum, new Float32Array(studioField.w * studioField.h).fill(1)));
const photo = defaultPhoto() || studio;
const bin = canUseVision() ? await cutoutBin() : null;
await glyphTable("spaced");
const cold = {
  chromeRasterOneSvgMs: await time(() => rasterize([{ key: `cold-${nonce}`, src: svgUrl(word.drawing.replace("</svg>", `<!--${nonce}--></svg>`)), fit: "fill" }], 512, 360)),
  chromeGlyphTableMs: await time(() => glyphTable("spaced", ` .:-=+*#%@${nonce}`)),
  visionCutoutStudioHeartMs: bin && photo ? await time(() => run([bin, photo, join(import.meta.dir, "09-photo", "out", `cold-${nonce}.png`)], "Vision cutout")) : null,
  jsCutoutPearMs: await time(() => cutoutUrl(`data:image/svg+xml;base64,${Buffer.from(Buffer.from(GENERATED_PHOTO.split(",")[1] ?? "", "base64").toString().replace("</svg>", `<!--${nonce}--></svg>`)).toString("base64")}`, "js")),
  surfaceNetsHeart96Ms: await time(async () => surfaceNets(await shapeOf(sceneById("heart")), 96, 2.2)),
  surfaceNetsWord96Ms: await time(async () => surfaceNets(await shapeOf(word), 96, 2.2)),
};
await Bun.write(join(import.meta.dir, "cold.json"), JSON.stringify(cold, null, 1) + "\n");
console.log(cold);
