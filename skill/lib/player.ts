import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { ClipError, ansiGrey, parseClip, pickMode, rowRuns, type Clip, type ClipMode } from "./clip.ts";

const USAGE = `usage: asciikit <scene.ts | clip.json | folder of clips> [--light] [--seconds <n>] [--cols <n>] [--frames <n>]
Plays shaded ASCII art in this terminal.
  scene.ts         a scene written for the asciikit skill: drawn, then played (a scene that changes over time plays its change; any other scene turns)
  clip.json        a clip made with: node <skill>/scripts/render.ts <scene.ts> --formats json --motion
  folder           every .json clip in it, one after another
  --light          the light-background version, for a terminal with a light background
  --seconds <n>    stop after n seconds (0.5 to 3600); without it a clip loops until Ctrl-C
  --cols <n>       draw a scene at this width (16 to 320); default the scene's own, narrowed to the terminal
  --frames <n>     frames to draw for a scene, 4 to 120, default 12`;

class UsageError extends Error {}
class PlayError extends Error {}

type Options = { target: string; mode: ClipMode; seconds: number | null; cols: number | null; frames: number };

const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)$/;

function numberOf(flag: string, raw: string | undefined, min: number, max: number, whole: boolean): number {
  if (raw === undefined || raw.startsWith("--")) throw new UsageError(`--${flag} needs a value`);
  if (!NUMBER.test(raw)) throw new UsageError(`--${flag} needs a plain number such as 5, got ${JSON.stringify(raw)}`);
  const n = Number(raw);
  if (n < min || n > max || (whole && !Number.isInteger(n))) throw new UsageError(`--${flag} must be ${whole ? "a whole number" : "a number"} from ${min} to ${max}, got ${raw}`);
  return n;
}

export function parseArgs(argv: string[]): Options {
  const o: Options = { target: "", mode: "dark", seconds: null, cols: null, frames: 12 };
  const seen = new Set<string>(), targets: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (!arg.startsWith("--")) {
      targets.push(arg);
      continue;
    }
    const eq = arg.indexOf("="), flag = arg.slice(2, eq < 0 ? undefined : eq), inline = eq < 0 ? undefined : arg.slice(eq + 1);
    if (seen.has(flag)) throw new UsageError(`--${flag} is given twice`);
    seen.add(flag);
    if (flag === "light") {
      if (inline !== undefined) throw new UsageError("--light takes no value");
      o.mode = "light";
    } else if (flag === "dark") {
      if (inline !== undefined) throw new UsageError("--dark takes no value");
      o.mode = "dark";
    } else if (flag === "seconds") o.seconds = numberOf(flag, inline ?? argv[++i], 0.5, 3600, false);
    else if (flag === "cols") o.cols = numberOf(flag, inline ?? argv[++i], 16, 320, true);
    else if (flag === "frames") o.frames = numberOf(flag, inline ?? argv[++i], 4, 120, true);
    else if (flag === "help") throw new UsageError("");
    else throw new UsageError(`unknown option ${JSON.stringify(arg)}. Options: --light, --seconds, --cols, --frames`);
  }
  if (targets.length !== 1) throw new UsageError(targets.length ? `name one scene, clip or folder, got ${targets.length}: ${targets.join(" ")}` : "name a scene (.ts), a clip (.json) or a folder of clips");
  o.target = resolve(targets[0]!);
  return o;
}

function readClip(file: string): Clip {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    throw new PlayError(`${basename(file)} is not valid JSON (${e instanceof Error ? e.message : String(e)}). Export a clip again with: node <skill>/scripts/render.ts <scene.ts> --formats json`);
  }
  try {
    return parseClip(raw, basename(file));
  } catch (e) {
    if (e instanceof ClipError) throw new PlayError(e.message);
    throw e;
  }
}

const KIT = Symbol.for("asciikit.kit");
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

function nodeHint(e: unknown, file: string): string {
  const code = isObj(e) && typeof e["code"] === "string" ? e["code"] : "";
  if (code === "ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING") return `Node cannot run TypeScript from inside node_modules, and ${basename(file)} imports the kit from there. Import lib/scene.ts from the skill folder instead, or run the player with Bun (bun <skill>/bin/asciikit.mjs ...)`;
  if (code === "ERR_UNKNOWN_FILE_EXTENSION") return `this Node cannot run .ts files. Use Node 22.18 or later, or Bun`;
  return e instanceof Error ? e.message : String(e);
}

async function sceneClip(file: string, o: Options): Promise<Clip> {
  try {
    await import(pathToFileURL(file).href);
  } catch (e) {
    throw new PlayError(`${basename(file)}: ${nodeHint(e, file)}`);
  }
  const kit = Reflect.get(globalThis, KIT);
  if (typeof kit !== "string") throw new PlayError(`${basename(file)} does not import the asciikit kit (lib/scene.ts from the skill folder), so there is nothing to draw. A photo scene: render it with node <skill>/scripts/render.ts ${basename(file)} --formats json and play the .json`);
  const mod: unknown = await import(new URL("../scripts/load.ts", kit).href);
  const make = isObj(mod) ? mod["clipFromFile"] : undefined;
  if (typeof make !== "function") throw new PlayError(`the kit at ${kit} is older than this player: update the skill, or render a clip with its render.ts --formats json and play that`);
  const width = terminalWidth();
  process.stderr.write(`drawing ${basename(file)}: ${o.frames} frames...\n`);
  try {
    return parseClip(await Reflect.apply(make, undefined, [file, { cols: o.cols, fit: width, bg: o.mode, frames: o.frames, motion: true }]), basename(file));
  } catch (e) {
    if (e instanceof ClipError) throw new PlayError(e.message.replace(/ Export a clip with: .*$/, " Update the skill so its kit and this player match"));
    const message = e instanceof Error ? e.message : String(e);
    throw new PlayError(message.startsWith(`${basename(file)}:`) ? message : `${basename(file)}: ${message}`);
  }
}

function ansiFrames(clip: Clip, mode: ClipMode, width: number | null, height: number): string[] {
  const { layer } = pickMode(clip, mode);
  const code = (level: number) => ansiGrey(layer.ink[level] ?? "#808080");
  return layer.frames.map((frame) => {
    const lines: string[] = [];
    for (let r = 0; r < Math.min(clip.rows, height); r++) {
      let line = "\x1b[2K", used = 0;
      const runs = rowRuns(clip, frame, r);
      while (runs.length && runs.at(-1)!.fg < 0 && runs.at(-1)!.bg < 0) runs.pop();
      for (const run of runs) {
        const room = width === null ? run.text.length : Math.max(0, width - used);
        const text = [...run.text].slice(0, room).join("");
        used += text.length;
        if (!text) break;
        if (run.fg >= 0 && run.bg >= 0) line += `\x1b[38;5;${code(run.fg)};48;5;${code(run.bg)}m${text}`;
        else if (run.fg >= 0) line += `\x1b[49;38;5;${code(run.fg)}m${text}`;
        else line += `\x1b[0m${text}`;
      }
      lines.push(`${line}\x1b[0m`);
    }
    return lines.join("\n");
  });
}

const terminalWidth = (): number | null => (process.stdout.isTTY === true && process.stdout.columns > 0 ? process.stdout.columns : null);
const terminalHeight = (): number | null => (process.stdout.isTTY === true && process.stdout.rows > 1 ? process.stdout.rows - 1 : null);

const isScene = (file: string) => [".ts", ".mts"].includes(extname(file).toLowerCase());

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function play(clip: Clip, o: Options, name: string) {
  const { mode } = pickMode(clip, o.mode);
  if (mode !== o.mode) process.stderr.write(`note: ${name} has no ${o.mode} version, so it plays ${mode}; export with --bg auto for both\n`);
  const tty = process.stdout.isTTY === true, width = terminalWidth(), scene = isScene(o.target);
  const redraws = tty && (pickMode(clip, mode).layer.frames.length > 1 || o.seconds !== null), height = redraws ? terminalHeight() : null;
  if (width !== null && clip.cols > width) process.stderr.write(`note: ${name} is ${clip.cols} columns wide and the terminal ${width}; the right side is cut. Widen the terminal${scene ? " or pass --cols" : ""}\n`);
  if (height !== null && clip.rows > height) process.stderr.write(`note: ${name} is ${clip.rows} lines tall and the terminal shows ${height}; the bottom is cut. Make the terminal taller${scene ? " or pass a smaller --cols" : ""}\n`);
  const frames = ansiFrames(clip, mode, width, height ?? clip.rows);
  if (!tty || frames.length === 1) {
    process.stdout.write(`${frames[0] ?? ""}\n`);
    if (frames.length > 1 && !tty) process.stderr.write(`note: not a terminal, so only the first of ${frames.length} frames is printed\n`);
    if (!tty || o.seconds === null) return;
  }
  const restore = () => process.stdout.write("\x1b[0m\x1b[?25h\n");
  const stop = () => {
    restore();
    process.exit(130);
  };
  process.on("SIGINT", stop);
  process.stdout.write("\x1b[?25l\x1b[2J");
  const end = o.seconds === null ? Infinity : performance.now() + o.seconds * 1000;
  try {
    for (let i = 0; performance.now() < end; i++) {
      process.stdout.write(`\x1b[H${frames[i % frames.length]}\x1b[J`);
      await sleep(1000 / clip.fps);
    }
  } finally {
    process.off("SIGINT", stop);
    restore();
  }
}

function claimsClip(file: string): boolean {
  try {
    const raw: unknown = JSON.parse(readFileSync(file, "utf8"));
    return isObj(raw) && "asciikit" in raw;
  } catch {
    return false;
  }
}

function clipsIn(dir: string): string[] {
  const found = readdirSync(dir).filter((n) => n.toLowerCase().endsWith(".json") && claimsClip(join(dir, n))).sort();
  if (found.length === 0) throw new PlayError(`no .json clips in ${dir}. Make one with: node <skill>/scripts/render.ts <scene.ts> --formats json --motion --out ${basename(dir)}`);
  return found.map((n) => join(dir, n));
}

export async function main(argv: string[]): Promise<number> {
  const o = parseArgs(argv);
  if (!existsSync(o.target)) throw new PlayError(`no file or folder at ${o.target}`);
  if (statSync(o.target).isDirectory()) {
    const files = clipsIn(o.target);
    for (const f of files) await play(readClip(f), { ...o, seconds: o.seconds ?? (files.length > 1 ? 5 : null) }, basename(f));
    return 0;
  }
  const ext = extname(o.target).toLowerCase();
  if (ext === ".json") await play(readClip(o.target), o, basename(o.target));
  else if (isScene(o.target)) await play(await sceneClip(o.target, o), o, basename(o.target));
  else throw new UsageError(`${basename(o.target)}: play a scene (.ts or .mts), a clip (.json) or a folder of clips`);
  return 0;
}

export async function run(argv: string[]): Promise<void> {
  try {
    process.exitCode = await main(argv);
  } catch (e) {
    if (e instanceof UsageError) {
      console.error(e.message ? `${e.message}\n\n${USAGE}` : USAGE);
      process.exitCode = 2;
    } else if (e instanceof PlayError || e instanceof ClipError) {
      console.error(e.message);
      process.exitCode = 1;
    } else throw e;
  }
}
