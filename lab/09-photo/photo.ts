import { existsSync, mkdirSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { chromeEval } from "../core/chrome.ts";
import { canUseVision, run } from "../core/platform.ts";
import { emptyField, type Field } from "../core/field.ts";
import type { Grid } from "../core/frame.ts";
import { pngUrl, rasterize } from "../core/raster.ts";

const OUT = join(import.meta.dir, "out");

export type CutoutMode = "vision" | "js";

export function defaultCutout(): CutoutMode {
  const env = process.env["ASCIIKIT_CUTOUT"];
  if (env === "vision" || env === "js") return env;
  if (env) throw new Error(`ASCIIKIT_CUTOUT must be "vision" or "js", got "${env}"`);
  return canUseVision() ? "vision" : "js";
}

export async function cutoutBin(): Promise<string> {
  if (process.platform !== "darwin") throw new Error("the Vision cutout needs macOS; use ASCIIKIT_CUTOUT=js");
  mkdirSync(OUT, { recursive: true });
  const swift = join(import.meta.dir, "cutout.swift");
  const bin = join(OUT, `cutout-${Bun.hash(await Bun.file(swift).text()).toString(36)}`);
  if (!existsSync(bin)) await run(["swiftc", "-O", swift, "-o", bin], "swiftc cutout.swift");
  return bin;
}

const MIME: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml" };

export async function imageUrl(source: string): Promise<string> {
  if (source.startsWith("data:")) return source;
  if (!existsSync(source)) throw new Error(`photo not found: ${source}`);
  const mime = MIME[extname(source).toLowerCase()];
  if (!mime) throw new Error(`${basename(source)}: the portable cutout reads PNG, JPEG, WebP, GIF or SVG; convert it first (HEIC needs the macOS Vision cutout)`);
  return `data:${mime};base64,${Buffer.from(await Bun.file(source).arrayBuffer()).toString("base64")}`;
}

const JS_CUTOUT = `
  const im = new Image(); im.src = SRC; await im.decode();
  const s = Math.min(1, 1024 / Math.max(im.naturalWidth, im.naturalHeight));
  const W = Math.max(1, Math.round(im.naturalWidth * s)), H = Math.max(1, Math.round(im.naturalHeight * s));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, W, H);
  const img = g.getImageData(0, 0, W, H), d = img.data;
  const border = [];
  for (let x = 0; x < W; x++) border.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) border.push(y * W, y * W + W - 1);
  const bins = new Map();
  for (const i of border) { const k = (d[i * 4] >> 4) * 256 + (d[i * 4 + 1] >> 4) * 16 + (d[i * 4 + 2] >> 4); bins.set(k, (bins.get(k) || 0) + 1); }
  const top = [...bins.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const members = border.filter((i) => (d[i * 4] >> 4) * 256 + (d[i * 4 + 1] >> 4) * 16 + (d[i * 4 + 2] >> 4) === top);
  const bg = [0, 1, 2].map((k) => members.reduce((sum, i) => sum + d[i * 4 + k], 0) / members.length);
  const dist = (i) => Math.hypot(d[i * 4] - bg[0], d[i * 4 + 1] - bg[1], d[i * 4 + 2] - bg[2]);
  const near = border.map(dist).filter((x) => x < 48).sort((a, b) => a - b);
  const T = Math.min(60, Math.max(20, (near[Math.floor(near.length * 0.9)] || 0) * 2));
  const seen = new Uint8Array(W * H), stack = [];
  for (const i of border) if (d[i * 4 + 3] < 16 || dist(i) < T) { seen[i] = 1; stack.push(i); }
  while (stack.length) { const i = stack.pop(), x = i % W, y = (i / W) | 0;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1])
      if (j >= 0 && !seen[j] && (d[j * 4 + 3] < 16 || dist(j) < T)) { seen[j] = 1; stack.push(j); } }
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let i = 0; i < W * H; i++) { if (seen[i]) { d[i * 4 + 3] = 0; continue; } const x = i % W, y = (i / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) throw new Error('the portable cutout found no subject: the whole image matched the border colour');
  g.putImageData(img, 0, 0);
  const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');`;

const cutouts = new Map<string, Promise<string>>();

export function cutoutUrl(source: string, mode: CutoutMode = defaultCutout()): Promise<string> {
  const key = `${mode}:${source.length > 200 ? Bun.hash(source).toString(36) : source}`;
  let hit = cutouts.get(key);
  if (!hit) {
    hit = mode === "vision" && !source.startsWith("data:") ? visionCutout(source) : jsCutout(source);
    cutouts.set(key, hit);
  }
  return hit;
}

async function jsCutout(source: string): Promise<string> {
  const src = await imageUrl(source);
  mkdirSync(OUT, { recursive: true });
  const file = join(OUT, `js-${Bun.hash(src + JS_CUTOUT).toString(36)}-cut.png`);
  if (!existsSync(file)) {
    const parsed: unknown = JSON.parse(await chromeEval("cutout", `const SRC = ${JSON.stringify(src)};${JS_CUTOUT}`, 20000));
    if (typeof parsed !== "string" || !parsed.startsWith("data:image/png;base64,")) throw new Error("the portable cutout returned no PNG");
    await Bun.write(file, Buffer.from(parsed.slice("data:image/png;base64,".length), "base64"));
  }
  return pngUrl(file);
}

async function visionCutout(source: string): Promise<string> {
  if (!existsSync(source)) throw new Error(`photo not found: ${source}`);
  const bin = await cutoutBin();
  const stem = basename(source).replace(/\.\w+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const png = join(OUT, `${stem}-${Bun.hash(await Bun.file(source).arrayBuffer()).toString(36)}-${basename(bin).split("-").pop()}-cut.png`);
  if (!existsSync(png)) await run([bin, source, png], "Vision cutout");
  return jsCutout(await pngUrl(png));
}

export async function photoField(source: string, grid: Grid, mode: CutoutMode = defaultCutout()): Promise<Field> {
  const f = emptyField(grid);
  const r = (await rasterize([{ key: "photo", src: await cutoutUrl(source, mode), fit: "contain" }], f.w, f.h)).get("photo")!;
  const inside: number[] = [];
  for (let i = 0; i < r.lum.length; i++) if (r.alpha[i]! > 0.5) inside.push(r.lum[i]!);
  inside.sort((a, b) => a - b);
  const lo = inside[Math.floor(inside.length * 0.02)] ?? 0, hi = inside[Math.floor(inside.length * 0.98)] ?? 1;
  for (let i = 0; i < r.lum.length; i++) {
    const a = r.alpha[i]!;
    if (a < 0.02) continue;
    f.cover[i] = a;
    f.lum[i] = a * Math.min(1, Math.max(0.04, (r.lum[i]! - lo) / (hi - lo || 1)));
    f.depth[i] = 5;
    f.id[i] = 1;
  }
  return f;
}
