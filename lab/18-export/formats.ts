export const FORMATS = {
  txt: { file: "torus.txt", label: "Plain text", runs: 50, warmups: 5 },
  ansi: { file: "torus.ansi.txt", label: "ANSI text, 256-colour greys", runs: 50, warmups: 5 },
  html: { file: "torus.html", label: "HTML, one standalone file", runs: 50, warmups: 5 },
  svg: { file: "torus.svg", label: "SVG text", runs: 50, warmups: 5 },
  "png-browser": { file: "torus.png", label: "PNG from the headless browser", runs: 5, warmups: 1 },
  "png-bitmap": { file: "torus-bitmap.png", label: "PNG from our bitmap font, pure JS", runs: 20, warmups: 3 },
  gif: { file: "torus.gif", label: "Animated GIF, pure JS", runs: 5, warmups: 1 },
  webm: { file: "torus.webm", label: "WebM from MediaRecorder in the browser", runs: 1, warmups: 1 },
  mp4: { file: "torus.mp4", label: "MP4 from ffmpeg (optional)", runs: 3, warmups: 1 },
} as const;

export type FormatId = keyof typeof FORMATS;
export const FORMAT_IDS: FormatId[] = ["txt", "ansi", "html", "svg", "png-browser", "png-bitmap", "gif", "webm", "mp4"];
export const isFormatId = (s: string): s is FormatId => FORMAT_IDS.some((id) => id === s);

export type Row = { bytes: number; msMin: number; msMedian: number; runs: number; warmups: number; check: string };
export type Measured = { machine: string; date: string; loadavgBefore: number[]; loadavgAfter: number[]; input: string; cols: number; browserLaunchMs: number | null; skipped: string[]; formats: Partial<Record<FormatId, Row>> };

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const num = (x: unknown, what: string) => {
  if (typeof x !== "number" || !Number.isFinite(x) || x < 0) throw new Error(`measured.json: ${what} must be a number of at least 0, got ${JSON.stringify(x)}`);
  return x;
};
const str = (x: unknown, what: string) => {
  if (typeof x !== "string") throw new Error(`measured.json: ${what} must be text, got ${JSON.stringify(x)}`);
  return x;
};
const nums = (x: unknown, what: string) => {
  if (!Array.isArray(x)) throw new Error(`measured.json: ${what} must be a list`);
  return x.map((v, i) => num(v, `${what}[${i}]`));
};

export function parseMeasured(text: string): Measured {
  const raw: unknown = JSON.parse(text);
  if (!isRecord(raw)) throw new Error("measured.json must hold an object");
  const formats: Partial<Record<FormatId, Row>> = {};
  const f = raw["formats"];
  if (!isRecord(f)) throw new Error("measured.json: formats must be an object");
  for (const [id, row] of Object.entries(f)) {
    if (!isFormatId(id)) throw new Error(`measured.json: unknown format "${id}"`);
    if (!isRecord(row)) throw new Error(`measured.json: ${id} must be an object`);
    formats[id] = { bytes: num(row["bytes"], `${id}.bytes`), msMin: num(row["msMin"], `${id}.msMin`), msMedian: num(row["msMedian"], `${id}.msMedian`), runs: num(row["runs"], `${id}.runs`), warmups: num(row["warmups"], `${id}.warmups`), check: str(row["check"], `${id}.check`) };
  }
  const skipped = raw["skipped"], launch = raw["browserLaunchMs"];
  return {
    machine: str(raw["machine"], "machine"),
    date: str(raw["date"], "date"),
    loadavgBefore: nums(raw["loadavgBefore"], "loadavgBefore"),
    loadavgAfter: nums(raw["loadavgAfter"], "loadavgAfter"),
    input: str(raw["input"], "input"),
    cols: num(raw["cols"], "cols"),
    browserLaunchMs: launch === null || launch === undefined ? null : num(launch, "browserLaunchMs"),
    skipped: Array.isArray(skipped) ? skipped.map((s, i) => str(s, `skipped[${i}]`)) : [],
    formats,
  };
}
