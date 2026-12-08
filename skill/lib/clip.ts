export const CLIP_MODES = ["dark", "light"] as const;
export type ClipMode = (typeof CLIP_MODES)[number];
export const CLIP_LEVELS = 16;
export const CLIP_FPS = { min: 1, max: 60 };
export const CLIP_LIMITS = { cols: 320, rows: 640, frames: 240 };
const MAX_CELLS = CLIP_LIMITS.cols * CLIP_LIMITS.rows;
const MAX_FRAMES = CLIP_LIMITS.frames;

export type ClipFrame = { text: string; fg: string; bg: string | null };
export type ClipLayer = { field: string; ink: string[]; frames: ClipFrame[] };
export type Clip = {
  asciikit: 1;
  title: string;
  look: "glyphs" | "blocks";
  cols: number;
  rows: number;
  fps: number;
  cell: { advance: number; spacing: number; line: number };
  modes: Partial<Record<ClipMode, ClipLayer>>;
};

export const BLANK = ".";
const LEVEL = /^[0-9a-f.]*$/;
const HEX = /^#[0-9a-f]{6}$/i;

export class ClipError extends Error {}

const HOW = "Export a clip with: node <skill>/scripts/render.ts <scene.ts> --formats json (add --motion for the moving version)";

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const show = (x: unknown) => (typeof x === "string" ? JSON.stringify(x.length > 40 ? `${x.slice(0, 40)}...` : x) : Array.isArray(x) ? "a list" : x === null ? "null" : typeof x === "object" ? "an object" : String(x));

export function parseClip(x: unknown, where = "clip"): Clip {
  const bad = (msg: string): never => {
    throw new ClipError(`${where}: ${msg}. ${HOW}`);
  };
  if (!isObj(x)) return bad(`is ${show(x)}, not an asciikit clip object`);
  if (x["asciikit"] !== 1) return bad(x["asciikit"] === undefined ? `has no "asciikit": 1 field, so it is not an asciikit clip` : `is clip version ${show(x["asciikit"])}; this player reads version 1, so update the player or export again`);
  const whole = (k: string, min: number, max: number): number => {
    const v = x[k];
    if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) return bad(`"${k}" must be a whole number from ${min} to ${max}, got ${show(v)}`);
    return v;
  };
  const cols = whole("cols", 1, CLIP_LIMITS.cols), rows = whole("rows", 1, CLIP_LIMITS.rows);
  if (cols * rows > MAX_CELLS) bad(`${cols} × ${rows} cells is more than ${MAX_CELLS}`);
  const fps = x["fps"];
  if (typeof fps !== "number" || !Number.isFinite(fps) || fps < CLIP_FPS.min || fps > CLIP_FPS.max) bad(`"fps" must be a number from ${CLIP_FPS.min} to ${CLIP_FPS.max}, got ${show(fps)}`);
  const look = x["look"];
  if (look !== "glyphs" && look !== "blocks") return bad(`"look" must be "glyphs" or "blocks", got ${show(look)}`);
  const title = typeof x["title"] === "string" ? x["title"] : "";
  const c = x["cell"];
  if (!isObj(c)) return bad(`"cell" must be { advance, spacing, line }, got ${show(c)}`);
  const metric = (k: string): number => {
    const v = c[k];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 4) return bad(`"cell.${k}" must be a number from 0 to 4, got ${show(v)}`);
    return v;
  };
  const cell = { advance: metric("advance"), spacing: metric("spacing"), line: metric("line") };
  const rawModes = x["modes"];
  if (!isObj(rawModes)) return bad(`"modes" must be an object with "dark" and/or "light", got ${show(rawModes)}`);
  const extra = Object.keys(rawModes).filter((k) => !CLIP_MODES.some((m) => m === k));
  if (extra.length) bad(`"modes" has an unknown key ${show(extra[0])}; it takes "dark" and "light"`);
  const modes: Partial<Record<ClipMode, ClipLayer>> = {};
  let count = -1;
  for (const mode of CLIP_MODES) {
    const raw = rawModes[mode];
    if (raw === undefined) continue;
    const at = `modes.${mode}`;
    if (!isObj(raw)) return bad(`"${at}" must be { field, ink, frames }, got ${show(raw)}`);
    const field = raw["field"], ink = raw["ink"], frames = raw["frames"];
    if (typeof field !== "string" || !HEX.test(field)) bad(`"${at}.field" must be a colour like "#1c1c1c", got ${show(field)}`);
    if (!Array.isArray(ink) || ink.length !== CLIP_LEVELS || !ink.every((h) => typeof h === "string" && HEX.test(h))) return bad(`"${at}.ink" must be ${CLIP_LEVELS} colours like "#5a5a5a"`);
    if (!Array.isArray(frames) || frames.length === 0 || frames.length > MAX_FRAMES) return bad(`"${at}.frames" must be a list of 1 to ${MAX_FRAMES} frames, got ${Array.isArray(frames) ? `${frames.length} frames` : show(frames)}`);
    if (count >= 0 && frames.length !== count) bad(`"modes.dark" has ${count} frames but "${at}" has ${frames.length}; both must have the same number`);
    count = frames.length;
    const parsed = frames.map((f, i): ClipFrame => {
      const fat = `${at}.frames[${i}]`;
      if (!isObj(f)) return bad(`"${fat}" must be { text, fg }, got ${show(f)}`);
      const text = f["text"], fg = f["fg"], bg = f["bg"] ?? null;
      if (typeof text !== "string") return bad(`"${fat}.text" must be a string`);
      const lines = text.split("\n");
      if (lines.length !== rows || lines.some((l) => [...l].length !== cols)) bad(`"${fat}.text" must be ${rows} lines of ${cols} characters`);
      const levels = (v: unknown, k: string): string => {
        if (typeof v !== "string" || v.length !== cols * rows || !LEVEL.test(v)) return bad(`"${fat}.${k}" must be ${cols * rows} characters, each 0 to f or "${BLANK}"`);
        return v;
      };
      return { text, fg: levels(fg, "fg"), bg: bg === null ? null : levels(bg, "bg") };
    });
    modes[mode] = { field: String(field), ink: ink.map(String), frames: parsed };
  }
  if (count < 0) bad(`"modes" holds neither "dark" nor "light"`);
  return { asciikit: 1, title, look, cols, rows, fps: Number(fps), cell, modes };
}

export function pickMode(clip: Clip, want: ClipMode): { mode: ClipMode; layer: ClipLayer } {
  const exact = clip.modes[want];
  if (exact) return { mode: want, layer: exact };
  const other: ClipMode = want === "dark" ? "light" : "dark";
  const layer = clip.modes[other];
  if (!layer) throw new ClipError("the clip has no frames");
  return { mode: other, layer };
}

export type Run = { text: string; fg: number; bg: number };

export function rowRuns(clip: Clip, frame: ClipFrame, row: number): Run[] {
  const line = [...(frame.text.split("\n")[row] ?? "")], out: Run[] = [];
  for (let c = 0; c < clip.cols; c++) {
    const i = row * clip.cols + c, f = frame.fg[i] ?? BLANK, b = frame.bg?.[i] ?? BLANK;
    const fg = f === BLANK ? -1 : parseInt(f, 16), bg = b === BLANK ? -1 : parseInt(b, 16), ch = line[c] ?? " ";
    const last = out.at(-1);
    if (last && last.fg === fg && last.bg === bg) last.text += ch;
    else out.push({ text: ch, fg, bg });
  }
  return out;
}

export const ansiGrey = (hex: string) => 232 + Math.max(0, Math.min(23, Math.round((parseInt(hex.slice(1, 3), 16) - 8) / 10)));
