import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { sceneById } from "../scenes.ts";
import { photoBlocks } from "./blocks.ts";
import { litCells, mapCells } from "./map.ts";
import { USAGE, UsageError, parseOptions, type Options } from "./options.ts";
import { modesOf, pictureHtml, pictureSvg, pictureText, type Picture } from "./paint.ts";
import { DEFAULT_TONE } from "./spec.ts";

export const OUT = join(import.meta.dir, "out");

export async function renderPicture(o: Pick<Options, "scene" | "tone" | "cols">): Promise<Picture> {
  const scene = sceneById(o.scene);
  if (scene.kind === "photo") return { kind: "blocks", blocks: await photoBlocks(scene.source, o.tone, o.cols) };
  const cells = await litCells(scene, o.tone, o.cols);
  return { kind: "glyphs", dark: mapCells(cells, "dark", o.tone), light: mapCells(cells, "light", o.tone) };
}

export async function writeOutputs(o: Options, dir = OUT): Promise<string[]> {
  const picture = await renderPicture(o);
  const modes = modesOf(o.bg);
  const stem = join(dir, `${o.scene}-${o.bg}`);
  mkdirSync(dir, { recursive: true });
  const texts: [string, string][] =
    picture.kind === "blocks" || modes.length === 1 ? [[`${stem}.txt`, `${pictureText(picture, modes[0])}\n`]] : modes.map((m) => [`${stem}-${m}.txt`, `${pictureText(picture, m)}\n`]);
  const files: [string, string][] = [...texts, [`${stem}.html`, pictureHtml(picture, modes, `asciikit · ${o.scene} · ${o.bg}`)], [`${stem}.svg`, pictureSvg(picture, modes)]];
  for (const [file, body] of files) await Bun.write(file, body);
  return files.map(([f]) => f);
}

export function photoNotes(o: Options): string[] {
  if (sceneById(o.scene).kind !== "photo") return [];
  const unused = (["ambient", "key"] as const).filter((k) => o.tone[k] !== DEFAULT_TONE[k]);
  return unused.length ? [`note: the photo scene is drawn in half blocks from the photo's own greys and has no lights, so ${unused.map((k) => `--${k}`).join(" and ")} ${unused.length > 1 ? "do" : "does"} not change it; --exposure, --contrast, --gamma, --bg and --cols do`] : [];
}

if (import.meta.main) {
  try {
    const o = parseOptions(process.argv.slice(2));
    for (const note of photoNotes(o)) console.error(note);
    for (const f of await writeOutputs(o)) console.log(f);
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    console.error(`${e.message}\n\n${USAGE}`);
    process.exit(2);
  }
}
