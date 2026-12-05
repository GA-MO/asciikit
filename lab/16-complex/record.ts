import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { artPage, artPre, toText } from "../core/art.ts";
import { browserPath, run } from "../core/platform.ts";
import { sceneStat, similarity, textStat, type TextStat } from "./measure.ts";
import { render, type Job, type Width } from "./study.ts";

export const OUT = join(import.meta.dir, "out");
export const FRAME_PX = 828;

export type Summary = { things: number; visible: number; readable: number; medianCells: number; medianInterior: number; medianTones: number; silhouetteShare: number };
export type Read = { sharp: string; squint: string; score: number };
export type Result = { id: string; cols: Width; html: string; renderMs: number; mapMs: number; scene: Summary; text: TextStat | null; read: Read | null };

const SOURCES = [
  ...["world.ts", "shapes.ts", "sets.ts", "study.ts", "measure.ts", "record.ts", "ocr.swift"].map((f) => join(import.meta.dir, f)),
  ...[["02-shape", "shape.ts"], ["02-shape", "method.ts"], ["core", "art.ts"], ["core", "field.ts"], ["core", "frame.ts"], ["core", "raster.ts"]].map((p) => join(import.meta.dir, "..", ...p)),
];
const VERSION = Bun.hash(SOURCES.map((f) => readFileSync(f, "utf8")).join("\u0000")).toString(36);

async function screenshot(html: string, png: string) {
  await run([browserPath(), "--headless=new", "--disable-gpu", "--hide-scrollbars", `--window-size=900,632`, `--screenshot=${png}`, pathToFileURL(html).href], `screenshot ${html}`);
}

async function ocr(png: string, blur: number): Promise<string | null> {
  if (process.platform !== "darwin" || !Bun.which("swiftc")) return null;
  const bin = join(OUT, "ocr");
  if (!existsSync(bin)) await run(["swiftc", "-O", join(import.meta.dir, "ocr.swift"), "-o", bin], "swiftc ocr.swift");
  return (await run([bin, png, blur.toString()], "ocr")).trim();
}

const isObj = (x: unknown): x is { [k: string]: unknown } => typeof x === "object" && x !== null;
const num = (o: { [k: string]: unknown }, k: string) => {
  const v = o[k];
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`cached record field ${k} is not a number`);
  return v;
};
const str = (o: { [k: string]: unknown }, k: string) => {
  const v = o[k];
  if (typeof v !== "string") throw new Error(`cached record field ${k} is not a string`);
  return v;
};
const obj = (o: { [k: string]: unknown }, k: string) => {
  const v = o[k];
  if (!isObj(v)) throw new Error(`cached record field ${k} is not an object`);
  return v;
};

function parseRecord(raw: unknown, job: Job, cols: Width): Result {
  if (!isObj(raw)) throw new Error("cached record is not an object");
  const s = obj(raw, "scene");
  const text = raw["text"] === null ? null : obj(raw, "text");
  const read = raw["read"] === null ? null : obj(raw, "read");
  return {
    id: job.id,
    cols,
    html: str(raw, "html"),
    renderMs: num(raw, "renderMs"),
    mapMs: num(raw, "mapMs"),
    scene: { things: num(s, "things"), visible: num(s, "visible"), readable: num(s, "readable"), medianCells: num(s, "medianCells"), medianInterior: num(s, "medianInterior"), medianTones: num(s, "medianTones"), silhouetteShare: num(s, "silhouetteShare") },
    text: text && { capRows: num(text, "capRows"), strokeCells: num(text, "strokeCells"), glyphCols: num(text, "glyphCols") },
    read: read && { sharp: str(read, "sharp"), squint: str(read, "squint"), score: num(read, "score") },
  };
}

export async function measure(job: Job, cols: Width, fresh = false): Promise<Result> {
  const dir = join(OUT, "records");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${job.id}-${cols}-${VERSION}.json`);
  if (!fresh && existsSync(file)) return parseRecord(JSON.parse(await Bun.file(file).text()), job, cols);
  const r = await render(job, cols);
  const base = join(OUT, `${job.id}-${cols}`);
  await Bun.write(`${base}.txt`, toText(r.art));
  await Bun.write(`${base}.html`, artPage(r.art, `${job.title} · ${cols} columns`));
  await screenshot(`${base}.html`, `${base}.png`);
  const stat = sceneStat(r.field, r.art, r.things);
  let text: TextStat | null = null, read: Read | null = null;
  if (job.kind === "text") {
    text = textStat(r.field, job.text.replace(/ /g, "").length);
    const sharp = await ocr(`${base}.png`, 0), squint = await ocr(`${base}.png`, (FRAME_PX / cols) * 0.6);
    if (sharp !== null && squint !== null) read = { sharp, squint, score: +Math.max(similarity(sharp, job.text), similarity(squint, job.text)).toFixed(2) };
  }
  const scene: Summary = { things: r.things, visible: stat.visible, readable: stat.readable, medianCells: stat.medianCells, medianInterior: stat.medianInterior, medianTones: stat.medianTones, silhouetteShare: +stat.silhouetteShare.toFixed(3) };
  const record: Result = { id: job.id, cols, html: artPre(r.art), renderMs: +r.renderMs.toFixed(1), mapMs: +r.mapMs.toFixed(2), scene, text, read };
  await Bun.write(file, JSON.stringify(record));
  return record;
}

export const breaks = (r: Result): boolean =>
  r.text ? (r.read ? r.read.score < 0.5 : r.text.strokeCells < 1) : r.scene.readable / Math.max(1, r.scene.things) < 0.5;

export function timedMedians(): Map<string, number> {
  const file = join(import.meta.dir, "timings.json");
  const out = new Map<string, number>();
  if (!existsSync(file)) return out;
  const raw: unknown = JSON.parse(readFileSync(file, "utf8"));
  const rows = isObj(raw) ? raw["timings"] : undefined;
  if (!Array.isArray(rows)) throw new Error("timings.json has no timings array; rerun bun lab/16-complex/run.ts all both 3");
  for (const row of rows) if (isObj(row)) out.set(`${str(row, "id")}-${num(row, "cols")}`, num(row, "renderMs"));
  return out;
}
