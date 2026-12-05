import { mkdirSync } from "node:fs";
import { loadavg } from "node:os";
import { join } from "node:path";
import { toText } from "../core/art.ts";
import { machineName } from "../core/platform.ts";
import { baton } from "../14-webgl/baton.ts";
import { GL_SCENE_IDS } from "../14-webgl/gl-scenes.ts";
import { ANIMS, ANIM_IDS } from "./anims.ts";
import { LOOK } from "./map.ts";
import { renderPicture } from "./render.ts";
import { ORIGIN, SPACE } from "./serve.ts";
import { DEFAULT_TONE } from "./spec.ts";

const SECONDS = 4;
const VIEWPORT = { width: 1280, height: 860 };
const OUT = join(import.meta.dir, "out");

const ok = await fetch(`${ORIGIN}/19-tone/index.html`).then((r) => r.ok, () => false);
if (!ok) throw new Error(`nothing serves lab/ at ${ORIGIN}. Start it first: bun lab/19-tone/serve.ts`);
const load = () => loadavg().map((x) => +x.toFixed(2));
const loadBefore = load();

const script = `
const task = await taskSpace(${JSON.stringify(SPACE)});
const page = task.page("p1");
await page.emulate(${JSON.stringify(VIEWPORT)});
const url = (q) => ${JSON.stringify(ORIGIN)} + "/19-tone/index.html?" + q;
const ready = () => page.waitForFunction(() => window.toneLab && window.toneLab.canvas()[0] > 300);
const out = { texts: {}, runs: [] };
const clipScene = ${JSON.stringify(Object.fromEntries(ANIM_IDS.map((a) => [a, ANIMS[a].clip])))};
await page.goto(url("cols=64&anim=follow&bg=dark"));
await ready();
for (const scene of ${JSON.stringify(GL_SCENE_IDS)})
  out.texts[scene] = await page.evaluate((s) => { window.toneLab.set({ scene: s, anim: "follow" }); const r = window.toneLab.readout(0); return { dark: r.dark, light: r.light }; }, scene);
for (const anim of ${JSON.stringify(ANIM_IDS)})
  for (const bg of ["dark", "light"]) {
    await page.goto(url("cols=120&scene=" + clipScene[anim] + "&anim=" + anim + "&bg=" + bg));
    await ready();
    await page.waitForTimeout(800);
    const r = await page.evaluate(async (s) => {
      const a = window.toneLab;
      const raf = await a.frameTimes(s);
      const forced = a.bench(60);
      return { gpu: a.gpu, floatCells: a.float, grid: a.cols + "x" + a.rows, canvas: a.canvas(), dpr: devicePixelRatio, raf, forced };
    }, ${SECONDS});
    out.runs.push({ anim, scene: clipScene[anim], bg, ...r });
  }
await page.goto(url("cols=120&anim=orbit"));
await ready();
await page.waitForTimeout(3000);
out.metrics = await page.metrics();
console.log(JSON.stringify(out));
await task.finish({ keep: [] });
`;

const raw = await baton(script, 300_000);
if (typeof raw !== "object" || raw === null || !("texts" in raw) || !("runs" in raw) || typeof raw.texts !== "object" || raw.texts === null || !Array.isArray(raw.runs))
  throw new Error("the measurement page returned an unexpected shape");
mkdirSync(OUT, { recursive: true });
const parity: Record<string, { mode: string; inked: string; same: string; withinOneStep: string }[]> = {};
for (const [scene, texts] of Object.entries(raw.texts)) {
  if (typeof texts !== "object" || texts === null || !("dark" in texts) || !("light" in texts) || typeof texts.dark !== "string" || typeof texts.light !== "string") continue;
  const bun = await renderPicture({ scene: GL_SCENE_IDS.find((s) => s === scene) ?? "torus", tone: DEFAULT_TONE, cols: 64 });
  if (bun.kind !== "glyphs") continue;
  parity[scene] = (["dark", "light"] as const).map((mode) => {
    const gpu = (mode === "dark" ? texts.dark : texts.light).split("\n"), ref = toText(bun[mode]).split("\n");
    let inkedBoth = 0, inkedAny = 0, same = 0, near = 0, cells = 0;
    for (let r = 0; r < Math.max(gpu.length, ref.length); r++)
      for (let c = 0; c < 64; c++) {
        const a = gpu[r]?.[c] ?? " ", b = ref[r]?.[c] ?? " ";
        if (a !== " " || b !== " ") inkedAny++;
        if (a !== " " && b !== " ") inkedBoth++;
        if (b !== " ") {
          cells++;
          if (a === b) same++;
          if (Math.abs(LOOK.ramp.indexOf(a) - LOOK.ramp.indexOf(b)) <= 1) near++;
        }
      }
    return { mode, inked: `${inkedBoth} of ${inkedAny}`, same: `${((100 * same) / cells).toFixed(1)}%`, withinOneStep: `${((100 * near) / cells).toFixed(1)}%` };
  });
}
const report = { machine: machineName(), browser: "Google Chrome driven by baton (real window, not headless)", viewport: VIEWPORT, secondsPerRun: SECONDS, loadavgBefore: loadBefore, loadavgAfter: load(), runs: raw.runs, parity, metrics: "metrics" in raw ? raw.metrics : null };
await Bun.write(join(import.meta.dir, "fps.json"), JSON.stringify(report, null, 1) + "\n");
console.log(JSON.stringify(report, null, 1));
