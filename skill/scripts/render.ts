import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { draw, type Picture } from "../lib/draw.ts";
import { modesOf, toAnsi, toClip, toHtml, toMotionHtml, toPng, toSvg, toText } from "../lib/export.ts";
import type { Mode } from "../lib/tone.ts";
import { OPTION_HELP, UsageError, loadScene, motionOf, parseOptions, sceneFiles, type Options } from "./load.ts";

const PLAYER = new URL("../web/ascii-art.js", import.meta.url);

const USAGE = `usage: node scripts/render.ts <scene.ts | picture | folder of scenes> [more ...] [options]
Draws each scene, prints it, and writes its files.
${OPTION_HELP}`;

function outputs(p: Picture, o: Options, name: string, prompt: string): [string, string | Uint8Array][] {
  const modes = modesOf(o.bg), split = (m: Mode) => (modes.length > 1 ? `${name}-${m}` : name);
  const files: [string, string | Uint8Array][] = [];
  for (const f of o.formats) {
    if (f === "html") files.push([`${name}.html`, toHtml(p, o.bg, prompt)]);
    else if (f === "svg") files.push([`${name}.svg`, toSvg(p, o.bg)]);
    else if (f === "json") continue;
    else for (const m of modes) files.push([f === "txt" ? `${split(m)}.txt` : f === "ansi" ? `${split(m)}.ansi.txt` : `${split(m)}.png`, f === "txt" ? toText(p, m) : f === "ansi" ? toAnsi(p, m) : toPng(p, m)]);
  }
  return files;
}

async function play(frames: Picture[], mode: Mode, fps = 12) {
  const shown = frames.map((f) => toAnsi(f, mode));
  process.stdout.write("\x1b[?25l");
  try {
    for (let i = 0; i < shown.length * 2; i++) {
      process.stdout.write(`\x1b[H\x1b[2J${shown[i % shown.length]}`);
      await new Promise((r) => setTimeout(r, 1000 / fps));
    }
  } finally {
    process.stdout.write("\x1b[?25h");
  }
}

async function main(argv: string[]): Promise<number> {
  const o = parseOptions(argv);
  const files = sceneFiles(o.files);
  if (files.length === 0) throw new UsageError(`no .ts or .mts scene files in ${o.files.join(", ")}`);
  let failed = 0;
  for (const file of files) {
    try {
      const t0 = performance.now();
      const { name, prompt, scene, timeline } = await loadScene(file);
      const picture = draw(scene, o.cols, o.tone);
      const ms = performance.now() - t0;
      const dir = resolve(o.out ?? join(dirname(file), "out"));
      mkdirSync(dir, { recursive: true });
      const written = outputs(picture, o, name, prompt);
      if ((o.motion || o.play) && scene.kind === "photo") console.error(`note: ${name} is a photo, which cannot turn, so --motion and --play skip it`);
      else if (o.motion || o.play) {
        const frames = motionOf({ name, prompt, scene, timeline }, o.frames, o.cols, o.tone);
        if (o.motion) written.push([`${name}-motion.html`, toMotionHtml(frames, o.bg, prompt)]);
        if (o.motion && o.formats.includes("json")) written.push([`${name}.json`, JSON.stringify(toClip(frames, o.bg, prompt))]);
        if (o.play) await play(frames, modesOf(o.bg)[0] ?? "dark");
      }
      if (o.formats.includes("json") && !written.some(([f]) => f === `${name}.json`)) written.push([`${name}.json`, JSON.stringify(toClip([picture], o.bg, prompt))]);
      for (const [f, body] of written) writeFileSync(join(dir, f), body);
      if (o.formats.includes("json")) {
        copyFileSync(PLAYER, join(dir, "ascii-art.js"));
        written.push(["ascii-art.js", ""]);
      }
      const shownMode = o.bg === "light" ? "light" : "dark";
      console.log(`\n${toText(picture, shownMode)}\n${name}: ${prompt}\n${picture.kind === "blocks" ? picture.blocks.cols : picture.modes.dark.cols} columns, drawn in ${Math.round(ms)} ms. Wrote ${written.map(([f]) => join(dir, f)).join(", ")}`);
    } catch (e) {
      if (e instanceof UsageError) throw e;
      failed++;
      console.error(`\n${file}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return failed > 0 ? 1 : 0;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (e) {
  if (!(e instanceof UsageError)) throw e;
  console.error(`${e.message}\n\n${USAGE}`);
  process.exitCode = 2;
}
