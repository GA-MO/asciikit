import { join } from "node:path";
import type { Exhibit } from "../core/exhibit.ts";
import { GL_SCENES, GL_SCENE_IDS } from "./gl-scenes.ts";

type Run = { scene: string; cols: number; raf: { medianMs: number }; forced: { medianMs: number } };
const isRun = (x: unknown): x is Run =>
  typeof x === "object" && x !== null && "scene" in x && "cols" in x && "raf" in x && "forced" in x &&
  typeof x.raf === "object" && x.raf !== null && "medianMs" in x.raf && typeof x.forced === "object" && x.forced !== null && "medianMs" in x.forced;

async function runs(): Promise<Run[]> {
  const raw: unknown = await Bun.file(join(import.meta.dir, "fps.json")).json();
  if (typeof raw !== "object" || raw === null || !("runs" in raw) || !Array.isArray(raw.runs) || !raw.runs.every(isRun)) throw new Error("lab/14-webgl/fps.json is malformed; rerun bun lab/14-webgl/measure.ts");
  return raw.runs;
}

const fps = (ms: number) => Math.round(1000 / ms);

export const exhibit: Exhibit = {
  id: "14-webgl",
  title: "Real-time WebGL2",
  verdict:
    "The recommended hybrid mapper, ported to the GPU: every cell is raymarched, toned and shape-matched in shaders, with a glyph atlas drawn at load. It matches the Bun renderer cell for cell and runs at the display's 60 fps at 240×135 on an M4. Needs WebGL2, so not for terminals or plain-text output.",
  cards: async () => {
    const all = await runs();
    return GL_SCENE_IDS.map((id) => {
      const small = all.find((r) => r.scene === id && r.cols === 120), big = all.find((r) => r.scene === id && r.cols === 240);
      const caption = small && big ? `live · ${fps(small.raf.medianMs)} fps at 120×68 and ${fps(big.raf.medianMs)} at 240×135 (display cap)` : "live";
      return {
        label: `${GL_SCENES[id].title} · live WebGL2`,
        caption,
        scene: id,
        html: `<iframe src="14-webgl/index.html?scene=${id}&amp;cols=96" title="${GL_SCENES[id].title} in real-time shaded ASCII" loading="lazy"></iframe>`,
      };
    });
  },
};
