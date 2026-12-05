import { mkdirSync } from "node:fs";
import { loadavg } from "node:os";
import { join } from "node:path";
import { machineName } from "../core/platform.ts";
import { GL_SCENE_IDS } from "./gl-scenes.ts";
import { ORIGIN, SPACE, baton, serverUp } from "./baton.ts";

const SIZES = [120, 240];
const SECONDS = 5;
const VIEWPORT = { width: 1280, height: 900 };

await serverUp();
const load = () => loadavg().map((x) => +x.toFixed(2));
const loadBefore = load();

const script = `
const task = await taskSpace(${JSON.stringify(SPACE)});
const page = task.page("p1");
await page.emulate(${JSON.stringify(VIEWPORT)});
const ready = () => page.waitForFunction(() => window.asciikit && window.asciikit.canvas()[0] > 300);
const out = { texts: {}, runs: [] };
for (const scene of ${JSON.stringify(GL_SCENE_IDS)}) {
  await page.goto(${JSON.stringify(ORIGIN)} + "/14-webgl/index.html?scene=" + scene + "&cols=64");
  await ready();
  out.texts[scene] = await page.evaluate(() => { window.asciikit.pose(0); return window.asciikit.text(); });
}
for (const cols of ${JSON.stringify(SIZES)})
  for (const scene of ${JSON.stringify(GL_SCENE_IDS)}) {
    await page.goto(${JSON.stringify(ORIGIN)} + "/14-webgl/index.html?scene=" + scene + "&cols=" + cols);
    await ready();
    await page.waitForTimeout(1000);
    const r = await page.evaluate(async (s) => {
      const a = window.asciikit;
      const raf = await a.frameTimes(s);
      const forced = a.bench(60);
      return { gpu: a.gpu, grid: a.cols + "x" + a.rows, canvas: a.canvas(), dpr: devicePixelRatio, raf, forced };
    }, ${SECONDS});
    out.runs.push({ scene, cols, ...r });
  }
console.log(JSON.stringify(out));
`;

const raw = await baton(script, 300_000);
if (typeof raw !== "object" || raw === null || !("texts" in raw) || !("runs" in raw) || typeof raw.texts !== "object" || raw.texts === null || !Array.isArray(raw.runs))
  throw new Error("the measurement page returned an unexpected shape");
const out = join(import.meta.dir, "out");
mkdirSync(out, { recursive: true });
for (const [scene, text] of Object.entries(raw.texts)) if (typeof text === "string") await Bun.write(join(out, `gpu-${scene}-64.txt`), text);
const report = { machine: machineName(), browser: "Google Chrome driven by baton (real window, not headless)", viewport: VIEWPORT, secondsPerSize: SECONDS, loadavgBefore: loadBefore, loadavgAfter: load(), runs: raw.runs };
await Bun.write(join(import.meta.dir, "fps.json"), JSON.stringify(report, null, 1) + "\n");
console.log(JSON.stringify(report, null, 1));
