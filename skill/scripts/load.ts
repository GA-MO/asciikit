import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { animate, draw, type Picture, type Ready } from "../lib/draw.ts";
import type { Clip } from "../lib/clip.ts";
import { BGS, isBg, toClip, type Bg } from "../lib/export.ts";
import { FRAMES, spin } from "../lib/motion.ts";
import { PHOTO_WORK } from "../lib/photo.ts";
import { decodePng, isPng } from "../lib/png.ts";
import { ASPECT, COLS, parseSceneModule, type Image, type Timeline } from "../lib/scene.ts";
import { TONE_KEYS, TONE_SPEC, type Tone, type ToneKey } from "../lib/tone.ts";
import { decodeWithBrowser } from "./browser.ts";

export class UsageError extends Error {}

export const FORMATS = ["txt", "ansi", "html", "svg", "png", "json"] as const;
export type Format = (typeof FORMATS)[number];
const DEFAULT_FORMATS: Format[] = ["txt", "ansi", "html", "svg", "png"];

export type Options = { files: string[]; out: string | null; bg: Bg; cols: number | null; tone: Partial<Tone>; formats: Format[]; motion: boolean; frames: number; play: boolean };

const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)$/;
const isToneKey = (s: string): s is ToneKey => TONE_KEYS.some((k) => k === s);
const isFormat = (s: string): s is Format => FORMATS.some((f) => f === s);
const FLAGS = ["out", "bg", "cols", "formats", "frames", ...TONE_KEYS] as const;
const SWITCHES = ["motion", "play"] as const;

export const OPTION_HELP = `  --out <dir>      where files go (default: an out/ folder next to each scene file)
  --bg <mode>      ${BGS.join(", ")} (auto: HTML and SVG follow the viewer's light or dark setting), default dark
  --cols <n>       whole number from ${COLS.min} to ${COLS.max}; default the scene's own cols, else ${COLS.initial}
  --formats <list> any of ${FORMATS.join(",")}, default ${DEFAULT_FORMATS.join(",")}; json is a clip for <ascii-art> and bin/asciikit.mjs, written with ascii-art.js
  --motion         also write <name>-motion.html: the subject turning once, played as text
  --frames <n>     frames per turn for --motion and --play, ${FRAMES.min} to ${FRAMES.max}, default ${FRAMES.initial}
  --play           play the turn in this terminal (ANSI), twice
${TONE_KEYS.map((k) => `  --${k.padEnd(15)} ${TONE_SPEC[k].min} to ${TONE_SPEC[k].max}, default ${TONE_SPEC[k].initial}: ${TONE_SPEC[k].means}`).join("\n")}`;

function number(flag: string, raw: string): number {
  if (!NUMBER.test(raw)) throw new UsageError(`--${flag} needs a plain decimal number such as 1.5, got ${JSON.stringify(raw)}`);
  return Number(raw);
}

function whole(flag: string, raw: string, min: number, max: number): number {
  const n = number(flag, raw);
  if (!Number.isInteger(n) || n < min || n > max) throw new UsageError(`--${flag} must be a whole number from ${min} to ${max}, got ${raw}`);
  return n;
}

export function parseOptions(argv: string[]): Options {
  const seen = new Set<string>();
  const o: Options = { files: [], out: null, bg: "dark", cols: null, tone: {}, formats: [...DEFAULT_FORMATS], motion: false, frames: FRAMES.initial, play: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (!arg.startsWith("--")) {
      o.files.push(arg);
      continue;
    }
    const eq = arg.indexOf("=");
    const flag = arg.slice(2, eq < 0 ? undefined : eq);
    if (seen.has(flag)) throw new UsageError(`--${flag} is given twice`);
    seen.add(flag);
    if (flag === "motion" || flag === "play") {
      if (eq >= 0) throw new UsageError(`--${flag} takes no value`);
      o[flag] = true;
      continue;
    }
    if (!FLAGS.some((f) => f === flag)) throw new UsageError(`unknown option ${JSON.stringify(arg)}. Options: ${[...FLAGS, ...SWITCHES].map((k) => `--${k}`).join(", ")}`);
    const raw = eq < 0 ? argv[++i] : arg.slice(eq + 1);
    if (raw === undefined || raw === "" || (eq < 0 && raw.startsWith("--"))) throw new UsageError(`--${flag} needs a value`);
    if (flag === "out") o.out = expandHome(raw);
    else if (flag === "bg") {
      if (!isBg(raw)) throw new UsageError(`--bg must be ${BGS.join(", ")}, got ${JSON.stringify(raw)}`);
      o.bg = raw;
    } else if (flag === "cols") o.cols = whole(flag, raw, COLS.min, COLS.max);
    else if (flag === "frames") o.frames = whole(flag, raw, FRAMES.min, FRAMES.max);
    else if (flag === "formats") {
      const list = raw.split(",").map((s) => s.trim().toLowerCase());
      const bad = list.filter((f) => !isFormat(f));
      if (bad.length) throw new UsageError(`--formats: unknown ${bad.map((b) => JSON.stringify(b)).join(", ")}. Formats: ${FORMATS.join(", ")}`);
      o.formats = [...new Set(list.filter(isFormat))];
    } else if (isToneKey(flag)) {
      const n = number(flag, raw), r = TONE_SPEC[flag];
      if (n < r.min || n > r.max) throw new UsageError(`--${flag} must be from ${r.min} to ${r.max}, got ${raw}`);
      o.tone[flag] = n;
    }
  }
  if (o.files.length === 0) throw new UsageError("name at least one scene file (.ts) or a folder of them");
  return o;
}

export const PICTURES = [".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".avif"];
const UNREADABLE = [".heic", ".heif", ".tif", ".tiff", ".psd", ".raw", ".dng"];
const extOf = (file: string) => extname(file).toLowerCase();
const isPicture = (file: string) => PICTURES.includes(extOf(file));

export const expandHome = (p: string): string => (p === "~" || p.startsWith("~/") || p.startsWith("~\\") ? join(homedir(), p.slice(2)) : p);

export function sceneFiles(paths: string[]): string[] {
  return paths.flatMap((p) => {
    const full = resolve(expandHome(p));
    if (!existsSync(full)) throw new UsageError(`no file or folder at ${full}`);
    if (statSync(full).isDirectory())
      return readdirSync(full)
        .filter((n) => /\.m?ts$/.test(n) && !/\.test\.m?ts$/.test(n))
        .sort()
        .map((n) => join(full, n));
    if (UNREADABLE.includes(extOf(full))) throw new UsageError(`${basename(full)}: ${extOf(full).slice(1).toUpperCase()} cannot be read. Save or export the picture as PNG or JPEG, then pass that file`);
    if (![".ts", ".mts"].includes(extname(full)) && !isPicture(full)) throw new UsageError(`a scene file must be a .ts or .mts module, or a picture (${PICTURES.join(" ")}), got ${full}`);
    return [full];
  });
}

export function readImage(file: string): Image {
  if (!existsSync(file)) throw new Error(`photo not found: ${file}`);
  if (UNREADABLE.includes(extOf(file))) throw new Error(`photo ${basename(file)}: ${extOf(file).slice(1).toUpperCase()} cannot be read. Save or export it as PNG or JPEG`);
  const bytes = new Uint8Array(readFileSync(file));
  if (!isPng(bytes)) return decodePng(decodeWithBrowser(file, PHOTO_WORK), basename(file));
  try {
    return decodePng(bytes, basename(file));
  } catch (own) {
    try {
      return decodePng(decodeWithBrowser(file, PHOTO_WORK), basename(file));
    } catch {
      throw own;
    }
  }
}

const frameOf = (img: Image) => Math.min(ASPECT.max, Math.max(ASPECT.min, +(img.width / img.height).toFixed(3)));

export async function loadScene(file: string): Promise<{ name: string; prompt: string; scene: Ready; timeline: Timeline | null }> {
  if (isPicture(file)) {
    const photo = readImage(file);
    return { name: basename(file, extname(file)), prompt: `the picture ${basename(file)}`, scene: { kind: "photo", photo, tone: {}, cols: null, aspect: frameOf(photo) }, timeline: null };
  }
  const mod: unknown = await import(pathToFileURL(file).href);
  const { prompt, scene, timeline } = parseSceneModule(mod, basename(file));
  const name = basename(file, extname(file));
  if (scene.kind !== "photo") return { name, prompt, scene, timeline };
  return { name, prompt, timeline: null, scene: { kind: "photo", photo: typeof scene.photo === "string" ? readImage(resolve(dirname(file), expandHome(scene.photo))) : scene.photo, tone: scene.tone, cols: scene.cols, aspect: scene.aspect } };
}

export type Loaded = Awaited<ReturnType<typeof loadScene>>;

export function motionOf(loaded: Loaded, frames: number, cols: number | null, tone: Partial<Tone>): Picture[] {
  const { scene, timeline } = loaded;
  if (scene.kind === "photo") return [draw(scene, cols, tone)];
  return timeline ? animate(Array.from({ length: frames }, (_, i) => timeline(i / frames)), cols, tone) : spin(scene, frames, cols, tone);
}

export type ClipOptions = { cols: number | null; fit: number | null; bg: Bg; frames: number; motion: boolean };

export async function clipFromFile(file: string, o: ClipOptions): Promise<Clip> {
  const loaded = await loadScene(file);
  const cols = o.cols ?? (o.fit === null ? null : Math.max(COLS.min, Math.min(loaded.scene.cols ?? COLS.initial, o.fit)));
  const pictures = o.motion ? motionOf(loaded, o.frames, cols, {}) : [draw(loaded.scene, cols)];
  return toClip(pictures, o.bg, loaded.prompt);
}
