import { join } from "node:path";
import { renderSdf, shapeOf } from "../06-sdf/sdf.ts";
import { hybridMatcher } from "../02-shape/method.ts";
import { artBody, artCss, type Art } from "../core/art.ts";
import { chromeEval } from "../core/chrome.ts";
import { gridFor } from "../core/frame.ts";
import { sceneById } from "../scenes.ts";
import { FRAMES, frames } from "./frames.ts";

const scene = sceneById(process.argv[2] ?? "torus");
const sizes = [64, 120];
const report: Record<string, unknown> = { scene: scene.id, frames: FRAMES };

for (const cols of sizes) {
  const grid = gridFor("spaced", cols);
  const { arts, msPerFrame } = await frames(scene, grid);
  const match = await hybridMatcher();
  const shape = await shapeOf(scene);
  match(renderSdf(shape, grid, 0.4));
  const sdfRuns: number[] = [];
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    match(renderSdf(shape, grid, 0.4 + i * 0.2));
    sdfRuns.push(performance.now() - t0);
  }
  const sdfMs = sdfRuns.sort((a, b) => a - b)[1]!;
  const bodies = arts.map((a) => artBody(a));
  const browser: unknown = JSON.parse(
    await chromeEval(
      `fps-${cols}`,
      `
      const st = document.createElement('style'); st.textContent = ${JSON.stringify(artCss())} + '.f{container-type:inline-size;width:900px}'; document.head.append(st);
      const f = document.createElement('div'); f.className = 'f'; const pre = document.createElement('pre'); pre.className = 'art p-grey l-spaced'; pre.style.cssText = '--cols:${grid.cols};--rows:${grid.rows}'; f.append(pre); document.body.append(f);
      const bodies = ${JSON.stringify(bodies)}, N = 240, t = [];
      for (let i = 0; i < N; i++) { const s = performance.now(); pre.innerHTML = bodies[i % bodies.length]; pre.getBoundingClientRect(); document.body.offsetHeight; t.push(performance.now() - s); }
      t.sort((a, b) => a - b);
      return { medianMs: t[N >> 1], p95Ms: t[Math.floor(N * 0.95)] };`,
      0,
    ),
  );
  const ansi = arts.map((a) => ansiFrame(a));
  const t1 = performance.now();
  let bytes = 0;
  for (let i = 0; i < 240; i++) bytes += new TextEncoder().encode(ansi[i % ansi.length]!).length;
  const encodeMs = (performance.now() - t1) / 240;
  report[`${grid.cols}x${grid.rows}`] = { meshPlusMatchMsPerFrame: +msPerFrame.toFixed(2), sdfPlusMatchMsPerFrame: +sdfMs.toFixed(1), browserDomUpdate: browser, ansiBytesPerFrame: Math.round(bytes / 240), ansiEncodeMsPerFrame: +encodeMs.toFixed(3) };
}

function ansiFrame(a: Art): string {
  let out = "\x1b[H";
  for (let r = 0; r < a.rows; r++) {
    for (let c = 0; c < a.cols; c++) {
      const cell = a.cells[r * a.cols + c]!;
      out += cell.ch === " " ? " " : `\x1b[38;5;${232 + Math.round(4 + cell.fg * 19)}m${cell.ch}`;
    }
    out += "\x1b[0m\n";
  }
  return out;
}

if (process.argv[3] === "play") {
  const { arts } = await frames(scene, gridFor("spaced", 64));
  process.stdout.write("\x1b[2J\x1b[?25l");
  for (let i = 0; i < FRAMES * 4; i++) {
    process.stdout.write(ansiFrame(arts[i % arts.length]!));
    await Bun.sleep(1000 / 12);
  }
  process.stdout.write("\x1b[?25h");
} else {
  await Bun.write(join(import.meta.dir, `fps-${scene.id}.json`), JSON.stringify(report, null, 1) + "\n");
  console.log(JSON.stringify(report, null, 1));
}
