import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { artCss, artPre, type Art } from "../core/art.ts";
import { SCENES, sceneById, type Scene } from "../scenes.ts";
import { screenshot } from "./page.ts";
import { method, renderWith, toneOnly } from "./method.ts";
import { DIRECTIONS, directed } from "./direction.ts";
import { apply } from "./rounds.ts";

const OUT = join(import.meta.dir, "out");
export const ART_PX = 590;
const PAD = 40, W = ART_PX + 2 * PAD, H = Math.round(W / 1.425);

export const cardPage = (art: Art) =>
  `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#1c1c1c}.frame{box-sizing:border-box;width:${W}px;height:${H}px;padding:${PAD}px;container-type:inline-size;display:grid;place-items:center}.frame>*{width:100%}${artCss()}</style><div class="frame">${artPre(art)}</div>`;

export async function cardPng(art: Art, dir: string, name: string): Promise<string> {
  const png = join(dir, `${name}.png`), html = join(dir, `${name}.html`);
  await screenshot(cardPage(art), html, png, { w: W, h: H });
  return png;
}

function shuffled<T>(xs: T[], seed: number): T[] {
  const out = [...xs];
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

async function blind(variantId: string, seed: number) {
  const v = method.variants.find((x) => x.id === variantId);
  if (!v) throw new Error(`unknown variant ${variantId}`);
  const dir = join(OUT, "blind");
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const key: Record<string, string> = {};
  const order = shuffled(SCENES, seed);
  for (const [i, scene] of order.entries()) {
    const name = `s${i + 1}`;
    const png = await cardPng(await v.render(scene), dir, name);
    rmSync(join(dir, `${name}.html`), { force: true });
    key[name] = scene.id;
    console.log(png);
  }
  await Bun.write(join(dir, "key.json"), JSON.stringify({ variant: variantId, seed, key }, null, 1) + "\n");
}

async function cards(variantId: string, tag: string, scenes: Scene[]) {
  const v = method.variants.find((x) => x.id === variantId);
  if (!v) throw new Error(`unknown variant ${variantId}. Variants: ${method.variants.map((x) => x.id).join(", ")}`);
  const dir = join(OUT, "cards");
  mkdirSync(dir, { recursive: true });
  for (const scene of scenes) console.log(await cardPng(await v.render(scene), dir, `${tag}-${scene.id}`));
}

async function tries(id: string) {
  const at = DIRECTIONS.findIndex((d) => d.id === id);
  const d = DIRECTIONS[at];
  if (!d) throw new Error(`unknown direction ${id}. Directions: ${DIRECTIONS.map((x) => x.id).join(", ")}`);
  const dir = join(OUT, "cards");
  mkdirSync(dir, { recursive: true });
  const scene = sceneById(d.scene);
  const base = directed(toneOnly("spaced"), d.scene, at);
  console.log(await cardPng(await renderWith(() => base)(scene), dir, `${id}-base`));
  for (const [i, t] of d.tries.entries()) console.log(`${i} ${t.label}: ${await cardPng(await renderWith(() => apply(base, t.patch))(scene), dir, `${id}-${i}`)}`);
}

if (import.meta.main) {
  const [cmd = "tone", arg = "", ...rest] = process.argv.slice(2);
  if (cmd === "try") await tries(arg);
  else if (cmd === "blind") await blind(arg || "tone", Number(rest[0] ?? 7));
  else await cards(cmd, arg || cmd, rest.length ? rest.map(sceneById) : SCENES);
}
