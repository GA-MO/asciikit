import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { FRAME_ASPECT } from "../core/frame.ts";
import { SCENES, type SceneId } from "../scenes.ts";
import { pictureBody, pictureCss } from "./paint.ts";
import { OUT, renderPicture } from "./render.ts";
import { shot } from "./shot.ts";
import { DEFAULT_TONE, FIELD_HEX, type Mode } from "./spec.ts";

const CARD_W = 570, CARD_H = Math.round(CARD_W / FRAME_ASPECT);

function shuffled<T>(xs: T[], seed: number): T[] {
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const SEEDS: Record<Mode, number> = { dark: 19, light: 2026 };
const key: Record<string, Record<string, SceneId>> = {};
const printed: string[] = [];
for (const mode of ["dark", "light"] as const) {
  const dir = join(OUT, `blind-${mode}`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const order = shuffled(SCENES.map((s) => s.id), SEEDS[mode]);
  key[mode] = {};
  for (const [i, id] of order.entries()) {
    const picture = await renderPicture({ scene: id, tone: DEFAULT_TONE, cols: 64 });
    const html = join(dir, `s${i + 1}.html`), png = join(dir, `s${i + 1}.png`);
    await Bun.write(html, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:${FIELD_HEX[mode]}}body{width:${CARD_W}px;height:${CARD_H}px;display:grid;place-items:center}.frame{container-type:inline-size;width:88%}${pictureCss(picture, [mode])}</style><div class="frame">${pictureBody(picture, [mode])}</div>`);
    await shot(html, png, mode, CARD_W, CARD_H, 2);
    rmSync(html);
    key[mode]![`s${i + 1}`] = id;
    printed.push(png);
  }
}
await Bun.write(join(OUT, "key.json"), JSON.stringify({ how: "default tone, 64 columns, the photo in half blocks, card 570x400 CSS px at 2x; each set shuffled with its own seed", seeds: SEEDS, ...key }, null, 1) + "\n");
console.log([...printed, join(OUT, "key.json")].join("\n"));
