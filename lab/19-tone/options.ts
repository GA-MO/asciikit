import { SCENES, type SceneId } from "../scenes.ts";
import { BGS, DEFAULT_TONE, TONE_KEYS, TONE_SPEC, isBg, type Bg, type Tone, type ToneKey } from "./spec.ts";

export type Options = { scene: SceneId; tone: Tone; bg: Bg; cols: number };

export class UsageError extends Error {}

export const COLS = { min: 16, max: 320, initial: 64 };

export const USAGE = `usage: bun lab/19-tone/render.ts <scene> [--exposure n] [--contrast n] [--gamma n] [--ambient n] [--key n] [--bg dark|light|auto] [--cols n]
scenes: ${SCENES.map((s) => s.id).join(", ")}
${TONE_KEYS.map((k) => `  --${k.padEnd(9)} ${TONE_SPEC[k].min} to ${TONE_SPEC[k].max}, default ${TONE_SPEC[k].initial}: ${TONE_SPEC[k].means}`).join("\n")}
  --bg        dark, light or auto (both, picked by prefers-color-scheme), default dark
  --cols      whole number from ${COLS.min} to ${COLS.max}, default ${COLS.initial}`;

const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)$/;
const isToneKey = (s: string): s is ToneKey => TONE_KEYS.some((k) => k === s);
const isSceneId = (s: string): s is SceneId => SCENES.some((x) => x.id === s);

function number(flag: string, raw: string): number {
  if (!NUMBER.test(raw)) throw new UsageError(`--${flag} needs a plain decimal number such as 1.5, got ${JSON.stringify(raw)}`);
  return Number(raw);
}

export function parseOptions(argv: string[]): Options {
  const seen = new Set<string>();
  const tone: Tone = { ...DEFAULT_TONE };
  let scene: SceneId | null = null, bg: Bg = "dark", cols = COLS.initial;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (!arg.startsWith("--")) {
      if (scene !== null) throw new UsageError(`only one scene, got ${JSON.stringify(scene)} and ${JSON.stringify(arg)}`);
      if (!isSceneId(arg)) throw new UsageError(`unknown scene ${JSON.stringify(arg)}. Scenes: ${SCENES.map((s) => s.id).join(", ")}`);
      scene = arg;
      continue;
    }
    const eq = arg.indexOf("=");
    const flag = arg.slice(2, eq < 0 ? undefined : eq);
    if (flag !== "bg" && flag !== "cols" && !isToneKey(flag)) throw new UsageError(`unknown option ${JSON.stringify(arg)}. Options: ${[...TONE_KEYS, "bg", "cols"].map((k) => `--${k}`).join(", ")}`);
    if (seen.has(flag)) throw new UsageError(`--${flag} is given twice`);
    seen.add(flag);
    const raw = eq < 0 ? argv[++i] : arg.slice(eq + 1);
    if (raw === undefined || raw === "" || (eq < 0 && raw.startsWith("--"))) throw new UsageError(`--${flag} needs a value`);
    if (flag === "bg") {
      if (!isBg(raw)) throw new UsageError(`--bg must be ${BGS.join(", ")}, got ${JSON.stringify(raw)}`);
      bg = raw;
    } else if (flag === "cols") {
      const n = number(flag, raw);
      if (!Number.isInteger(n) || n < COLS.min || n > COLS.max) throw new UsageError(`--cols must be a whole number from ${COLS.min} to ${COLS.max}, got ${raw}`);
      cols = n;
    } else {
      const n = number(flag, raw), r = TONE_SPEC[flag];
      if (n < r.min || n > r.max) throw new UsageError(`--${flag} must be from ${r.min} to ${r.max}, got ${raw}`);
      tone[flag] = n;
    }
  }
  if (scene === null) throw new UsageError(`no scene given. Scenes: ${SCENES.map((s) => s.id).join(", ")}`);
  return { scene, tone, bg, cols };
}
