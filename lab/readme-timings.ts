import { readdirSync } from "node:fs";
import { join } from "node:path";
import { SCENES } from "./scenes.ts";
import { fillMarkers, loadFacts } from "./facts.ts";

const raw: unknown = await Bun.file(join(import.meta.dir, "timings.json")).json();
if (typeof raw !== "object" || raw === null || !("methods" in raw) || !("machine" in raw) || !("runs" in raw) || !("warmups" in raw) || !("loadavgBefore" in raw))
  throw new Error("lab/timings.json is missing or old; run bun lab/gallery.ts first");
const { machine, runs, warmups, methods, loadavgBefore } = raw;
const load = Array.isArray(loadavgBefore) && typeof loadavgBefore[0] === "number" ? loadavgBefore[0] : NaN;
if (typeof methods !== "object" || methods === null) throw new Error("lab/timings.json has no methods table");
const table = new Map(Object.entries(methods));
const facts = await loadFacts(import.meta.dir);
const START = "<!-- timings -->", END = "<!-- /timings -->";

for (const dir of readdirSync(import.meta.dir).filter((d) => /^\d\d-/.test(d) && table.has(d))) {
  const file = join(import.meta.dir, dir, "README.md");
  const readme = await Bun.file(file).text();
  const a = readme.indexOf(START), b = readme.indexOf(END);
  if (a < 0 || b < a) throw new Error(`${file} has no ${START} … ${END} block`);
  const variants = table.get(dir);
  if (typeof variants !== "object" || variants === null) throw new Error(`no timings for ${dir} in lab/timings.json`);
  const rows = Object.entries(variants).map(([v, scenes]) => {
    const cells = SCENES.map((s) => {
      const ms: unknown = typeof scenes === "object" && scenes !== null ? new Map(Object.entries(scenes)).get(s.id) : undefined;
      if (typeof ms !== "number") throw new Error(`${dir} variant ${v} has no timing for ${s.id}`);
      return ms < 10 ? ms.toFixed(1) : Math.round(ms).toString();
    });
    return `| ${v} | ${cells.join(" | ")} |`;
  });
  const block = [
    START,
    `| variant (ms) | ${SCENES.map((s) => s.id).join(" | ")} |`,
    `|---|${SCENES.map(() => "---:").join("|")}|`,
    ...rows,
    "",
    `Best of ${String(runs)} renders after ${String(warmups)} warm-ups (median and slowest are in \`lab/timings.json\` under \`spread\`; load average ${load} when measured), timed with \`performance.now()\` around \`variant.render(scene)\`, each method in its own Bun process (\`${shownCommand(dir)}\`, run by \`bun lab/gallery.ts\`; numbers in \`lab/timings.json\`). 64 columns. ${String(machine)}.`,
    END,
  ].join("\n");
  let next = readme.slice(0, a) + block + readme.slice(b + END.length);
  if (dir === "11-animation") next = await withFps(next);
  await Bun.write(file, fillMarkers(next, facts));
  console.log(`updated ${join(dir, "README.md")}`);
}

async function withFps(readme: string): Promise<string> {
  const S = "<!-- fps -->", E = "<!-- /fps -->";
  const a = readme.indexOf(S), b = readme.indexOf(E);
  if (a < 0 || b < a) throw new Error(`11-animation/README.md has no ${S} … ${E} block`);
  const fps: unknown = await Bun.file(join(import.meta.dir, "11-animation", "fps-torus.json")).json();
  const num = (size: string, key: string): number => {
    const v = pick(fps, size, key);
    if (typeof v !== "number") throw new Error(`fps-torus.json has no ${size}.${key}; run bun lab/11-animation/fps.ts torus`);
    return v;
  };
  const dom = (size: string): number => {
    const v = pick(fps, size, "browserDomUpdate", "medianMs");
    if (typeof v !== "number") throw new Error(`fps-torus.json has no ${size}.browserDomUpdate`);
    return v;
  };
  const sizes = ["64x36", "120x68"];
  const row = (label: string, f: (s: string) => string) => `| ${label} | ${sizes.map(f).join(" | ")} |`;
  const mesh = (s: string) => num(s, "meshPlusMatchMsPerFrame");
  const block = [
    S,
    "| | 64×36 | 120×68 |",
    "|---|---:|---:|",
    row("mesh + hybrid mapper, ms per frame (Bun)", (s) => mesh(s).toFixed(1)),
    row("SDF + hybrid mapper, ms per frame (Bun)", (s) => num(s, "sdfPlusMatchMsPerFrame").toFixed(0)),
    row("Chrome: replace `innerHTML` + layout, median ms", (s) => dom(s).toFixed(1)),
    row("ANSI frame size, bytes", (s) => num(s, "ansiBytesPerFrame").toString()),
    "",
    `So the page can swap frames far above 60 fps at both sizes, and the mesh path can generate them live at about ${Math.round(1000 / mesh("64x36"))} fps (64×36) and ${Math.round(1000 / mesh("120x68"))} fps (120×68). The SDF path is ${Math.round(num("64x36", "sdfPlusMatchMsPerFrame") / mesh("64x36"))} times slower at 64×36, so its frames are pre-rendered.`,
    E,
  ].join("\n");
  return readme.slice(0, a) + block + readme.slice(b + E.length);
}

function pick(value: unknown, ...keys: string[]): unknown {
  let v = value;
  for (const k of keys) v = typeof v === "object" && v !== null ? new Map(Object.entries(v)).get(k) : undefined;
  return v;
}

const plan = join(import.meta.dir, "..", "docs", "plans", "asciikit.md");
await Bun.write(plan, fillMarkers(await Bun.file(plan).text(), facts));
console.log("updated docs/plans/asciikit.md");

function shownCommand(dir: string): string {
  return ["bun lab", dir, "method.ts --timings"].join("/");
}
