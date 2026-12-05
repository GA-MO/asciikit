import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { draw, type Picture } from "../../skill/lib/draw.ts";
import { toHtml } from "../../skill/lib/export.ts";
import { PHOTO_WORK } from "../../skill/lib/photo.ts";
import { decodePng } from "../../skill/lib/png.ts";
import { loadScene } from "../../skill/scripts/load.ts";
import { decodeWithBrowser } from "../../skill/scripts/browser.ts";
import { cardPage } from "../13-hillclimb/card.ts";
import { renderWith, toneOnly } from "../13-hillclimb/method.ts";
import { directed } from "../13-hillclimb/direction.ts";
import { screenshot } from "../13-hillclimb/page.ts";
import { halfBlockArt } from "../05-unicode/unicode.ts";
import { photoField } from "../09-photo/photo.ts";
import { gridFor } from "../core/frame.ts";
import { run } from "../core/platform.ts";
import { pictureHtml } from "../19-tone/paint.ts";
import { renderPicture } from "../19-tone/render.ts";
import { DEFAULT_TONE } from "../19-tone/spec.ts";
import { GENERATED_PHOTO, sceneById, type SceneId } from "../scenes.ts";

const DIR = import.meta.dir, OUT = join(DIR, "out"), SKILL_SCENES = join(DIR, "..", "..", "skill", "tests", "scenes"), BENCH_SCENES = join(DIR, "scenes");
const V0 = { w: 900, h: 560 }, CARD = { w: 670, h: 470 }, WIDE = { w: 1000, h: 702 };
const FIELD = { dark: "#1c1c1c", light: "#f4f1ea" };

export type Side = "skill" | "v0" | "lab";
export type Pair = { id: string; against: Exclude<Side, "skill">; bg: "dark" | "light"; size: { w: number; h: number } };

const V0_SCENES = [["ring", "torus"], ["saturn", "saturn"], ["heart", "heart"]] as const;
const LAB_SCENES: [SceneId, string][] = [["torus", "torus"], ["sphere", "sphere"], ["cube", "cube"], ["heart", "heart"], ["logo", "logo"], ["word", "word"], ["photo", "pear"]];
export const GALLERY: [scene: string, card: string, bg: "dark" | "light"][] = [
  ["torus-line", "m13-v1-torus", "dark"],
  ["iso-cube", "m13-v1-cube", "dark"],
  ["word-ascii", "m13-v1-word", "dark"],
  ["heart", "m12-v1-heart", "dark"],
  ["pear-blocks", "m05-v3-photo", "dark"],
  ["torus-light", "m19-v0-torus-4", "light"],
  ["still-life", "m16-v0-still-life-glass-matte-glossy-on", "dark"],
  ["solids-12", "m16-v0-ladder-12-objects-2", "dark"],
  ["arc", "m16-v0-type-ladder-3-characters-across-2", "dark"],
  ["edge-a", "m03-v1-logo", "dark"],
  ["cup", "m17-v0--4", "dark"],
  ["cat", "m17-v0--2", "dark"],
  ["torus-blocks", "m05-v3-torus", "dark"],
  ["materials", "m16-v0-matte-glossy-glass-bar-behind-th", "dark"],
];

export const PAIRS: Pair[] = [
  ...V0_SCENES.map(([v]): Pair => ({ id: `v0-${v}`, against: "v0", bg: "dark", size: V0 })),
  ...LAB_SCENES.map(([s]): Pair => ({ id: `lab-${s}-dark`, against: "lab", bg: "dark", size: CARD })),
  ...LAB_SCENES.map(([s]): Pair => ({ id: `lab-${s}-light`, against: "lab", bg: "light", size: CARD })),
  ...GALLERY.map(([s, , bg]): Pair => ({ id: `gal-${s}`, against: "lab", bg, size: WIDE })),
];

let gallery: { style: string; frames: Map<string, string> } | null = null;

function galleryCards() {
  if (gallery) return gallery;
  const html = readFileSync(join(DIR, "..", "gallery.html"), "utf8"), frames = new Map<string, string>();
  for (const sec of html.matchAll(/<section class="method[^"]*" id="m(\d\d)">([\s\S]*?)<\/section>/g)) {
    let vi = 0;
    const seen = new Map<string, number>();
    for (const m of (sec[2] ?? "").matchAll(/<h3>[\s\S]*?<\/h3>|<figure class="card[^"]*" data-scene="([^"]*)">([\s\S]*?)<\/figure>/g)) {
      if (m[1] === undefined) {
        vi++;
        continue;
      }
      const inner = m[2] ?? "", label = /<span class="vlabel">([\s\S]*?)<\/span>/.exec(inner)?.[1] ?? "";
      const base = `m${sec[1]}-v${vi}-${m[1] === "any" ? label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) : m[1]}`;
      const n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      frames.set(n > 1 ? `${base}-${n}` : base, (/<div class="frame">([\s\S]*)<\/div><figcaption>/.exec(inner)?.[1] ?? "").replace(/ loading="lazy"/g, ""));
    }
  }
  gallery = { style: /<style>([\s\S]*?)<\/style>/.exec(html)?.[1] ?? "", frames };
  return gallery;
}

function galleryPage(card: string, bg: "dark" | "light"): string {
  const { style, frames } = galleryCards(), frame = frames.get(card);
  if (!frame) throw new Error(`lab/gallery.html has no card ${card}; rebuild it with bun lab/gallery.ts`);
  const own = `html,body{margin:0;background:${FIELD[bg]};height:100%;overflow:hidden}body{display:grid;place-items:center}.frame{container-type:inline-size;width:calc(0.96 * min(100vw, 1.4254 * 100vh));display:grid;place-items:center}.frame>*{width:100%}`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><base href="${pathToFileURL(join(DIR, ".."))}/"><style>${style}${own}</style><body><div class="frame">${frame}</div></body></html>`;
}

async function shot(html: string, name: string, size: { w: number; h: number }) {
  const png = join(OUT, "shots", `${name}.png`);
  for (let attempt = 1; ; attempt++) {
    try {
      await screenshot(html, join(OUT, "pages", `${name}.html`), png, size);
      break;
    } catch (e) {
      if (attempt >= 3) throw e;
    }
  }
  if (!existsSync(png)) throw new Error(`no screenshot at ${png}`);
  return png;
}

const pageFor = (p: Picture, bg: "dark" | "light") => toHtml(p, bg, "bench");

async function skillPicture(sceneFile: string, labScene: SceneId | null): Promise<Picture> {
  if (labScene === "photo") {
    const svg = join(OUT, "pear.svg");
    writeFileSync(svg, Buffer.from(GENERATED_PHOTO.slice(GENERATED_PHOTO.indexOf(",") + 1), "base64"));
    return draw({ kind: "photo", photo: decodePng(decodeWithBrowser(svg, PHOTO_WORK)), tone: {}, cols: 64, aspect: 1.425 }, 64);
  }
  const { scene } = await loadScene(join(SKILL_SCENES, `${sceneFile}.ts`));
  return draw(scene, 64);
}

async function labDark(id: SceneId): Promise<string> {
  const scene = sceneById(id);
  const art = scene.kind === "photo" ? halfBlockArt(await photoField(scene.source, gridFor("tight", 64))) : await renderWith((sc) => directed(toneOnly("spaced"), sc.id))(scene);
  return cardPage(art);
}

async function labLight(id: SceneId): Promise<string> {
  return pictureHtml(await renderPicture({ scene: id, tone: DEFAULT_TONE, cols: 64 }), ["light"], "bench");
}

function shuffle(n: number, seed: number): boolean[] {
  let s = seed;
  return Array.from({ length: n }, () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648) < 0.5);
}

if (import.meta.main) {
  const seed = Number(process.argv[2] ?? Date.now() % 100000), only = process.argv[3] ?? "";
  const pairs = PAIRS.filter((p) => p.id.startsWith(only));
  mkdirSync(join(OUT, "shots"), { recursive: true });
  const flips = shuffle(pairs.length, seed);
  const key: Record<string, { A: Side; B: Side }> = {};
  for (const [i, pair] of pairs.entries()) {
    let other: string, mine: Picture;
    const listed = GALLERY.find(([s]) => pair.id === `gal-${s}`);
    if (listed) {
      other = galleryPage(listed[1], pair.bg);
      mine = draw((await loadScene(join(BENCH_SCENES, `${listed[0]}.ts`))).scene);
    } else if (pair.against === "v0") {
      const [v, s] = V0_SCENES.find(([x]) => pair.id === `v0-${x}`)!;
      await run(["bun", join(DIR, "..", "v0-prototype", "render.ts"), v, "64", "36"], `v0 ${v}`);
      other = readFileSync(join(DIR, "..", "v0-prototype", "out", `${v}.html`), "utf8");
      mine = await skillPicture(s, null);
    } else {
      const [labId, s] = LAB_SCENES.find(([x]) => pair.id.startsWith(`lab-${x}-`))!;
      other = pair.bg === "dark" ? await labDark(labId) : await labLight(labId);
      mine = await skillPicture(s, labId);
    }
    const n = String(i + 1).padStart(2, "0"), skillIsA = flips[i]!;
    await shot(skillIsA ? pageFor(mine, pair.bg) : other, `p${n}-A`, pair.size);
    await shot(skillIsA ? other : pageFor(mine, pair.bg), `p${n}-B`, pair.size);
    key[`p${n}`] = skillIsA ? { A: "skill", B: pair.against } : { A: pair.against, B: "skill" };
    console.log(`p${n} ${pair.id}`);
  }
  writeFileSync(join(OUT, "key.json"), JSON.stringify({ seed, pairs: Object.fromEntries(pairs.map((p, i) => [`p${String(i + 1).padStart(2, "0")}`, p.id])), key }, null, 2));
}
