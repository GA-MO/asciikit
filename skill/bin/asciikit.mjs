#!/usr/bin/env node
// skill/lib/player.ts
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

// skill/lib/clip.ts
var CLIP_MODES = ["dark", "light"];
var CLIP_LEVELS = 16;
var CLIP_FPS = { min: 1, max: 60 };
var CLIP_LIMITS = { cols: 320, rows: 640, frames: 240 };
var MAX_CELLS = CLIP_LIMITS.cols * CLIP_LIMITS.rows;
var MAX_FRAMES = CLIP_LIMITS.frames;
var BLANK = ".";
var LEVEL = /^[0-9a-f.]*$/;
var HEX = /^#[0-9a-f]{6}$/i;

class ClipError extends Error {
}
var HOW = "Export a clip with: node <skill>/scripts/render.ts <scene.ts> --formats json (add --motion for the moving version)";
var isObj = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
var show = (x) => typeof x === "string" ? JSON.stringify(x.length > 40 ? `${x.slice(0, 40)}...` : x) : Array.isArray(x) ? "a list" : x === null ? "null" : typeof x === "object" ? "an object" : String(x);
function parseClip(x, where = "clip") {
  const bad = (msg) => {
    throw new ClipError(`${where}: ${msg}. ${HOW}`);
  };
  if (!isObj(x))
    return bad(`is ${show(x)}, not an asciikit clip object`);
  if (x["asciikit"] !== 1)
    return bad(x["asciikit"] === undefined ? `has no "asciikit": 1 field, so it is not an asciikit clip` : `is clip version ${show(x["asciikit"])}; this player reads version 1, so update the player or export again`);
  const whole = (k, min, max) => {
    const v = x[k];
    if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max)
      return bad(`"${k}" must be a whole number from ${min} to ${max}, got ${show(v)}`);
    return v;
  };
  const cols = whole("cols", 1, CLIP_LIMITS.cols), rows = whole("rows", 1, CLIP_LIMITS.rows);
  if (cols * rows > MAX_CELLS)
    bad(`${cols} × ${rows} cells is more than ${MAX_CELLS}`);
  const fps = x["fps"];
  if (typeof fps !== "number" || !Number.isFinite(fps) || fps < CLIP_FPS.min || fps > CLIP_FPS.max)
    bad(`"fps" must be a number from ${CLIP_FPS.min} to ${CLIP_FPS.max}, got ${show(fps)}`);
  const look = x["look"];
  if (look !== "glyphs" && look !== "blocks")
    return bad(`"look" must be "glyphs" or "blocks", got ${show(look)}`);
  const title = typeof x["title"] === "string" ? x["title"] : "";
  const c = x["cell"];
  if (!isObj(c))
    return bad(`"cell" must be { advance, spacing, line }, got ${show(c)}`);
  const metric = (k) => {
    const v = c[k];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 4)
      return bad(`"cell.${k}" must be a number from 0 to 4, got ${show(v)}`);
    return v;
  };
  const cell = { advance: metric("advance"), spacing: metric("spacing"), line: metric("line") };
  const rawModes = x["modes"];
  if (!isObj(rawModes))
    return bad(`"modes" must be an object with "dark" and/or "light", got ${show(rawModes)}`);
  const extra = Object.keys(rawModes).filter((k) => !CLIP_MODES.some((m) => m === k));
  if (extra.length)
    bad(`"modes" has an unknown key ${show(extra[0])}; it takes "dark" and "light"`);
  const modes = {};
  let count = -1;
  for (const mode of CLIP_MODES) {
    const raw = rawModes[mode];
    if (raw === undefined)
      continue;
    const at = `modes.${mode}`;
    if (!isObj(raw))
      return bad(`"${at}" must be { field, ink, frames }, got ${show(raw)}`);
    const field = raw["field"], ink = raw["ink"], frames = raw["frames"];
    if (typeof field !== "string" || !HEX.test(field))
      bad(`"${at}.field" must be a colour like "#1c1c1c", got ${show(field)}`);
    if (!Array.isArray(ink) || ink.length !== CLIP_LEVELS || !ink.every((h) => typeof h === "string" && HEX.test(h)))
      return bad(`"${at}.ink" must be ${CLIP_LEVELS} colours like "#5a5a5a"`);
    if (!Array.isArray(frames) || frames.length === 0 || frames.length > MAX_FRAMES)
      return bad(`"${at}.frames" must be a list of 1 to ${MAX_FRAMES} frames, got ${Array.isArray(frames) ? `${frames.length} frames` : show(frames)}`);
    if (count >= 0 && frames.length !== count)
      bad(`"modes.dark" has ${count} frames but "${at}" has ${frames.length}; both must have the same number`);
    count = frames.length;
    const parsed = frames.map((f, i) => {
      const fat = `${at}.frames[${i}]`;
      if (!isObj(f))
        return bad(`"${fat}" must be { text, fg }, got ${show(f)}`);
      const text = f["text"], fg = f["fg"], bg = f["bg"] ?? null;
      if (typeof text !== "string")
        return bad(`"${fat}.text" must be a string`);
      const lines = text.split(`
`);
      if (lines.length !== rows || lines.some((l) => [...l].length !== cols))
        bad(`"${fat}.text" must be ${rows} lines of ${cols} characters`);
      const levels = (v, k) => {
        if (typeof v !== "string" || v.length !== cols * rows || !LEVEL.test(v))
          return bad(`"${fat}.${k}" must be ${cols * rows} characters, each 0 to f or "${BLANK}"`);
        return v;
      };
      return { text, fg: levels(fg, "fg"), bg: bg === null ? null : levels(bg, "bg") };
    });
    modes[mode] = { field: String(field), ink: ink.map(String), frames: parsed };
  }
  if (count < 0)
    bad(`"modes" holds neither "dark" nor "light"`);
  return { asciikit: 1, title, look, cols, rows, fps: Number(fps), cell, modes };
}
function pickMode(clip, want) {
  const exact = clip.modes[want];
  if (exact)
    return { mode: want, layer: exact };
  const other = want === "dark" ? "light" : "dark";
  const layer = clip.modes[other];
  if (!layer)
    throw new ClipError("the clip has no frames");
  return { mode: other, layer };
}
function rowRuns(clip, frame, row) {
  const line = [...frame.text.split(`
`)[row] ?? ""], out = [];
  for (let c = 0;c < clip.cols; c++) {
    const i = row * clip.cols + c, f = frame.fg[i] ?? BLANK, b = frame.bg?.[i] ?? BLANK;
    const fg = f === BLANK ? -1 : parseInt(f, 16), bg = b === BLANK ? -1 : parseInt(b, 16), ch = line[c] ?? " ";
    const last = out.at(-1);
    if (last && last.fg === fg && last.bg === bg)
      last.text += ch;
    else
      out.push({ text: ch, fg, bg });
  }
  return out;
}
var ansiGrey = (hex) => 232 + Math.max(0, Math.min(23, Math.round((parseInt(hex.slice(1, 3), 16) - 8) / 10)));

// skill/lib/player.ts
var USAGE = `usage: asciikit <scene.ts | clip.json | folder of clips> [--light] [--seconds <n>] [--cols <n>] [--frames <n>]
Plays shaded ASCII art in this terminal.
  scene.ts         a scene written for the asciikit skill: drawn, then played (a scene that changes over time plays its change; any other scene turns)
  clip.json        a clip made with: node <skill>/scripts/render.ts <scene.ts> --formats json --motion
  folder           every .json clip in it, one after another
  --light          the light-background version, for a terminal with a light background
  --seconds <n>    stop after n seconds (0.5 to 3600); without it a clip loops until Ctrl-C
  --cols <n>       draw a scene at this width (16 to 320); default the scene's own, narrowed to the terminal
  --frames <n>     frames to draw for a scene, 4 to 120, default 12`;

class UsageError extends Error {
}

class PlayError extends Error {
}
var NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)$/;
function numberOf(flag, raw, min, max, whole) {
  if (raw === undefined || raw.startsWith("--"))
    throw new UsageError(`--${flag} needs a value`);
  if (!NUMBER.test(raw))
    throw new UsageError(`--${flag} needs a plain number such as 5, got ${JSON.stringify(raw)}`);
  const n = Number(raw);
  if (n < min || n > max || whole && !Number.isInteger(n))
    throw new UsageError(`--${flag} must be ${whole ? "a whole number" : "a number"} from ${min} to ${max}, got ${raw}`);
  return n;
}
function parseArgs(argv) {
  const o = { target: "", mode: "dark", seconds: null, cols: null, frames: 12 };
  const seen = new Set, targets = [];
  for (let i = 0;i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) {
      targets.push(arg);
      continue;
    }
    const eq = arg.indexOf("="), flag = arg.slice(2, eq < 0 ? undefined : eq), inline = eq < 0 ? undefined : arg.slice(eq + 1);
    if (seen.has(flag))
      throw new UsageError(`--${flag} is given twice`);
    seen.add(flag);
    if (flag === "light") {
      if (inline !== undefined)
        throw new UsageError("--light takes no value");
      o.mode = "light";
    } else if (flag === "dark") {
      if (inline !== undefined)
        throw new UsageError("--dark takes no value");
      o.mode = "dark";
    } else if (flag === "seconds")
      o.seconds = numberOf(flag, inline ?? argv[++i], 0.5, 3600, false);
    else if (flag === "cols")
      o.cols = numberOf(flag, inline ?? argv[++i], 16, 320, true);
    else if (flag === "frames")
      o.frames = numberOf(flag, inline ?? argv[++i], 4, 120, true);
    else if (flag === "help")
      throw new UsageError("");
    else
      throw new UsageError(`unknown option ${JSON.stringify(arg)}. Options: --light, --seconds, --cols, --frames`);
  }
  if (targets.length !== 1)
    throw new UsageError(targets.length ? `name one scene, clip or folder, got ${targets.length}: ${targets.join(" ")}` : "name a scene (.ts), a clip (.json) or a folder of clips");
  o.target = resolve(targets[0]);
  return o;
}
function readClip(file) {
  let raw;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    throw new PlayError(`${basename(file)} is not valid JSON (${e instanceof Error ? e.message : String(e)}). Export a clip again with: node <skill>/scripts/render.ts <scene.ts> --formats json`);
  }
  try {
    return parseClip(raw, basename(file));
  } catch (e) {
    if (e instanceof ClipError)
      throw new PlayError(e.message);
    throw e;
  }
}
var KIT = Symbol.for("asciikit.kit");
var isObj2 = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
function nodeHint(e, file) {
  const code = isObj2(e) && typeof e["code"] === "string" ? e["code"] : "";
  if (code === "ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING")
    return `Node cannot run TypeScript from inside node_modules, and ${basename(file)} imports the kit from there. Import lib/scene.ts from the skill folder instead, or run the player with Bun (bun <skill>/bin/asciikit.mjs ...)`;
  if (code === "ERR_UNKNOWN_FILE_EXTENSION")
    return `this Node cannot run .ts files. Use Node 22.18 or later, or Bun`;
  return e instanceof Error ? e.message : String(e);
}
async function sceneClip(file, o) {
  try {
    await import(pathToFileURL(file).href);
  } catch (e) {
    throw new PlayError(`${basename(file)}: ${nodeHint(e, file)}`);
  }
  const kit = Reflect.get(globalThis, KIT);
  if (typeof kit !== "string")
    throw new PlayError(`${basename(file)} does not import the asciikit kit (lib/scene.ts from the skill folder), so there is nothing to draw. A photo scene: render it with node <skill>/scripts/render.ts ${basename(file)} --formats json and play the .json`);
  const mod = await import(new URL("../scripts/load.ts", kit).href);
  const make = isObj2(mod) ? mod["clipFromFile"] : undefined;
  if (typeof make !== "function")
    throw new PlayError(`the kit at ${kit} is older than this player: update the skill, or render a clip with its render.ts --formats json and play that`);
  const width = terminalWidth();
  process.stderr.write(`drawing ${basename(file)}: ${o.frames} frames...
`);
  try {
    return parseClip(await Reflect.apply(make, undefined, [file, { cols: o.cols, fit: width, bg: o.mode, frames: o.frames, motion: true }]), basename(file));
  } catch (e) {
    if (e instanceof ClipError)
      throw new PlayError(e.message.replace(/ Export a clip with: .*$/, " Update the skill so its kit and this player match"));
    const message = e instanceof Error ? e.message : String(e);
    throw new PlayError(message.startsWith(`${basename(file)}:`) ? message : `${basename(file)}: ${message}`);
  }
}
function ansiFrames(clip, mode, width, height) {
  const { layer } = pickMode(clip, mode);
  const code = (level) => ansiGrey(layer.ink[level] ?? "#808080");
  return layer.frames.map((frame) => {
    const lines = [];
    for (let r = 0;r < Math.min(clip.rows, height); r++) {
      let line = "\x1B[2K", used = 0;
      const runs = rowRuns(clip, frame, r);
      while (runs.length && runs.at(-1).fg < 0 && runs.at(-1).bg < 0)
        runs.pop();
      for (const run of runs) {
        const room = width === null ? run.text.length : Math.max(0, width - used);
        const text = [...run.text].slice(0, room).join("");
        used += text.length;
        if (!text)
          break;
        if (run.fg >= 0 && run.bg >= 0)
          line += `\x1B[38;5;${code(run.fg)};48;5;${code(run.bg)}m${text}`;
        else if (run.fg >= 0)
          line += `\x1B[49;38;5;${code(run.fg)}m${text}`;
        else
          line += `\x1B[0m${text}`;
      }
      lines.push(`${line}\x1B[0m`);
    }
    return lines.join(`
`);
  });
}
var terminalWidth = () => process.stdout.isTTY === true && process.stdout.columns > 0 ? process.stdout.columns : null;
var terminalHeight = () => process.stdout.isTTY === true && process.stdout.rows > 1 ? process.stdout.rows - 1 : null;
var isScene = (file) => [".ts", ".mts"].includes(extname(file).toLowerCase());
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function play(clip, o, name) {
  const { mode } = pickMode(clip, o.mode);
  if (mode !== o.mode)
    process.stderr.write(`note: ${name} has no ${o.mode} version, so it plays ${mode}; export with --bg auto for both
`);
  const tty = process.stdout.isTTY === true, width = terminalWidth(), scene = isScene(o.target);
  const redraws = tty && (pickMode(clip, mode).layer.frames.length > 1 || o.seconds !== null), height = redraws ? terminalHeight() : null;
  if (width !== null && clip.cols > width)
    process.stderr.write(`note: ${name} is ${clip.cols} columns wide and the terminal ${width}; the right side is cut. Widen the terminal${scene ? " or pass --cols" : ""}
`);
  if (height !== null && clip.rows > height)
    process.stderr.write(`note: ${name} is ${clip.rows} lines tall and the terminal shows ${height}; the bottom is cut. Make the terminal taller${scene ? " or pass a smaller --cols" : ""}
`);
  const frames = ansiFrames(clip, mode, width, height ?? clip.rows);
  if (!tty || frames.length === 1) {
    process.stdout.write(`${frames[0] ?? ""}
`);
    if (frames.length > 1 && !tty)
      process.stderr.write(`note: not a terminal, so only the first of ${frames.length} frames is printed
`);
    if (!tty || o.seconds === null)
      return;
  }
  const restore = () => process.stdout.write(`\x1B[0m\x1B[?25h
`);
  const stop = () => {
    restore();
    process.exit(130);
  };
  process.on("SIGINT", stop);
  process.stdout.write("\x1B[?25l\x1B[2J");
  const end = o.seconds === null ? Infinity : performance.now() + o.seconds * 1000;
  try {
    for (let i = 0;performance.now() < end; i++) {
      process.stdout.write(`\x1B[H${frames[i % frames.length]}\x1B[J`);
      await sleep(1000 / clip.fps);
    }
  } finally {
    process.off("SIGINT", stop);
    restore();
  }
}
function claimsClip(file) {
  try {
    const raw = JSON.parse(readFileSync(file, "utf8"));
    return isObj2(raw) && "asciikit" in raw;
  } catch {
    return false;
  }
}
function clipsIn(dir) {
  const found = readdirSync(dir).filter((n) => n.toLowerCase().endsWith(".json") && claimsClip(join(dir, n))).sort();
  if (found.length === 0)
    throw new PlayError(`no .json clips in ${dir}. Make one with: node <skill>/scripts/render.ts <scene.ts> --formats json --motion --out ${basename(dir)}`);
  return found.map((n) => join(dir, n));
}
async function main(argv) {
  const o = parseArgs(argv);
  if (!existsSync(o.target))
    throw new PlayError(`no file or folder at ${o.target}`);
  if (statSync(o.target).isDirectory()) {
    const files = clipsIn(o.target);
    for (const f of files)
      await play(readClip(f), { ...o, seconds: o.seconds ?? (files.length > 1 ? 5 : null) }, basename(f));
    return 0;
  }
  const ext = extname(o.target).toLowerCase();
  if (ext === ".json")
    await play(readClip(o.target), o, basename(o.target));
  else if (isScene(o.target))
    await play(await sceneClip(o.target, o), o, basename(o.target));
  else
    throw new UsageError(`${basename(o.target)}: play a scene (.ts or .mts), a clip (.json) or a folder of clips`);
  return 0;
}
async function run(argv) {
  try {
    process.exitCode = await main(argv);
  } catch (e) {
    if (e instanceof UsageError) {
      console.error(e.message ? `${e.message}

${USAGE}` : USAGE);
      process.exitCode = 2;
    } else if (e instanceof PlayError || e instanceof ClipError) {
      console.error(e.message);
      process.exitCode = 1;
    } else
      throw e;
  }
}

// skill/scripts/play.ts
await run(process.argv.slice(2));
