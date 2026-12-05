import { mkdirSync } from "node:fs";
import { basename, join } from "node:path";
import { artPage, toText } from "../core/art.ts";
import { drawScene, loadSceneFile } from "./draw.ts";

const [file, colsArg] = process.argv.slice(2);
if (!file) {
  console.error("usage: bun lab/17-prompt/render.ts <scene-file.ts> [cols]");
  process.exit(2);
}
const cols = colsArg === undefined ? 64 : Number(colsArg);
const { prompt, scene } = await loadSceneFile(file);
const { art, ms } = await drawScene(scene, cols);
const name = basename(file).replace(/\.ts$/, "");
const out = join(import.meta.dir, "out");
mkdirSync(out, { recursive: true });
const text = toText(art);
await Bun.write(join(out, `${name}.txt`), text + "\n");
await Bun.write(join(out, `${name}.html`), artPage(art, prompt));
console.log(text);
console.log(`\n${prompt}\n${art.cols}x${art.rows} in ${Math.round(ms.prepare + ms.field + ms.mapper)} ms (prepare ${Math.round(ms.prepare)}, raymarch ${Math.round(ms.field)}, mapper ${ms.mapper.toFixed(1)}). Wrote ${join(out, name)}.txt and .html`);
