import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { SceneId } from "../scenes.ts";
import { pictureSvg } from "./paint.ts";
import { renderPicture } from "./render.ts";
import { DEFAULT_TONE } from "./spec.ts";

export const STILL_SCENES: SceneId[] = ["torus", "cube", "heart", "photo"];
const dir = join(import.meta.dir, "shots");

if (import.meta.main) {
  mkdirSync(dir, { recursive: true });
  for (const scene of STILL_SCENES) {
    const picture = await renderPicture({ scene, tone: DEFAULT_TONE, cols: 64 });
    const files: [string, string][] = [[`${scene}-dark.svg`, pictureSvg(picture, ["dark"])], [`${scene}-light.svg`, pictureSvg(picture, ["light"])]];
    if (scene === "torus") files.push([`${scene}-auto.svg`, pictureSvg(picture, ["dark", "light"])]);
    for (const [name, body] of files) {
      await Bun.write(join(dir, name), body);
      console.log(join(dir, name));
    }
  }
}
