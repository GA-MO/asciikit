import { existsSync } from "node:fs";
import { join } from "node:path";
import { BLANK, makeArt, type Art } from "../core/art.ts";
import { gridFor } from "../core/frame.ts";
import { runCli, type Method } from "../core/method.ts";
import type { Scene, SceneId } from "../scenes.ts";

const RAMP = " .:-=+*#%@";

export const TYPED_SECONDS: Record<SceneId, number> = { torus: 151, sphere: 185, cube: 90, heart: 156, logo: 126, word: 113, photo: 61 };
const grid = gridFor("spaced", 64);

export function parseTyped(text: string, cols: number, rows: number): Art {
  if (text.includes("\t")) throw new Error("hand-typed art contains a tab; use spaces so columns line up");
  if (text.trim() === "") throw new Error("hand-typed art is empty");
  const lines = text.replace(/\r/g, "").replace(/\n$/, "").split("\n");
  if (lines.length > rows) throw new Error(`hand-typed art has ${lines.length} lines, at most ${rows} fit`);
  const wide = lines.findIndex((l) => [...l].length > cols);
  if (wide >= 0) throw new Error(`hand-typed line ${wide + 1} is ${[...lines[wide]!].length} characters, at most ${cols} fit`);
  const top = Math.floor((rows - Math.min(rows, lines.length)) / 2);
  return makeArt("spaced", cols, rows, (c, r) => {
    const ch = [...(lines[r - top] ?? "")][c] ?? " ";
    if (ch.trim() === "") return BLANK;
    const i = RAMP.indexOf(ch);
    return { ch, fg: i > 0 ? i / (RAMP.length - 1) : 0.6, bg: 0 };
  });
}

export async function typedArt(scene: Scene): Promise<Art> {
  const file = join(import.meta.dir, "art", `${scene.id}.txt`);
  if (!existsSync(file)) throw new Error(`no hand-typed art for ${scene.id} at ${file}`);
  return parseTyped(await Bun.file(file).text(), grid.cols, grid.rows);
}

export const method: Method = {
  id: "12-handtyped",
  title: "Model types it by hand",
  timed: "typed",
  variants: [{ id: "typed", label: "typed by a model that never saw the renderer", render: typedArt }],
};

if (import.meta.main) await runCli(method, import.meta.dir);
