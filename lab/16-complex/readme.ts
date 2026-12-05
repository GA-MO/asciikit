import { join } from "node:path";
import { breaks, measure, type Result } from "./record.ts";
import { JOBS, WIDTHS, type Width } from "./study.ts";

const FILE = join(import.meta.dir, "README.md");
const pct = (x: number) => `${Math.round(x * 100)}%`;

const records = new Map<string, Result>();
for (const job of JOBS) for (const cols of WIDTHS) records.set(`${job.id}-${cols}`, await measure(job, cols));
const get = (id: string, cols: Width) => {
  const r = records.get(`${id}-${cols}`);
  if (!r) throw new Error(`no record for ${id} at ${cols}`);
  return r;
};

const firstBreak = (kind: "ladder" | "text", cols: Width) => {
  const hit = JOBS.find((j) => j.kind === kind && breaks(get(j.id, cols)));
  return hit ? `stops reading at ${hit.title} at ${cols} columns` : `does not stop within the ladder at ${cols} columns`;
};

const objectRows = JOBS.filter((j) => j.kind === "ladder").flatMap((j) =>
  WIDTHS.map((cols) => {
    const s = get(j.id, cols).scene;
    return `| ${j.title} | ${cols} | ${s.medianCells} | ${s.medianInterior} | ${s.medianTones} | ${s.readable}/${s.things} | ${pct(s.silhouetteShare)} |`;
  }),
);
const textRows = JOBS.flatMap((j) =>
  j.kind !== "text"
    ? []
    : WIDTHS.map((cols) => {
        const r = get(j.id, cols);
        const t = r.text;
        if (!t) throw new Error(`${j.id} has no type measurements`);
        return `| ${j.title} | ${cols} | ${t.capRows.toFixed(1)} | ${t.glyphCols.toFixed(1)} | ${t.strokeCells.toFixed(2)} | ${r.read ? r.read.score.toFixed(2) : "not run"} | ${r.read ? `"${r.read.squint.replace(/\|/g, "/")}"` : ""} |`;
      }),
);

const results = [
  `Object ladder. Medians over the objects of each rung. It ${firstBreak("ladder", 64)} and ${firstBreak("ladder", 120)}.`,
  "",
  "| rung | cols | cells per object | interior cells | tones | objects that read | silhouette share |",
  "|---|---:|---:|---:|---:|---:|---:|",
  ...objectRows,
  "",
  `Type ladder. One line of extruded capitals across the frame. It ${firstBreak("text", 64)} and ${firstBreak("text", 120)}.`,
  "",
  "| letters across | cols | cap height (rows) | cols per letter | stroke (cells) | OCR score | OCR read (squint) |",
  "|---|---:|---:|---:|---:|---:|---|",
  ...textRows,
].join("\n");

const tRaw: unknown = await Bun.file(join(import.meta.dir, "timings.json")).json();
const isObj = (x: unknown): x is { [k: string]: unknown } => typeof x === "object" && x !== null;
if (!isObj(tRaw) || !Array.isArray(tRaw["timings"]) || typeof tRaw["machine"] !== "string" || !Array.isArray(tRaw["loadavgBefore"]) || !Array.isArray(tRaw["loadavgAfter"])) throw new Error("timings.json is malformed; rerun bun lab/16-complex/run.ts all both 3");
const timingRows = tRaw["timings"].map((t: unknown) => {
  if (!isObj(t)) throw new Error("timings.json row is malformed");
  return `| ${String(t["id"])} | ${String(t["cols"])} | ${String(t["renderMs"])} | ${String(t["renderMin"])} to ${String(t["renderMax"])} | ${String(t["mapMs"])} |`;
});
const timings = [
  "| scene | cols | render median (ms) | render range (ms) | mapper median (ms) |",
  "|---|---:|---:|---:|---:|",
  ...timingRows,
  "",
  `Median of ${String(tRaw["runs"])} renders after one render that wrote the record, timed with \`performance.now()\` around the raymarch (render) and around the hybrid mapper (map), in one Bun process (\`bun lab/16-complex/run.ts all both 3\`, numbers in \`timings.json\`). The scene setup (Chrome raster of the type, distance field, glyph table) is cached before timing. ${tRaw["machine"]}. Load average (1, 5, 15 min) was ${tRaw["loadavgBefore"].join(", ")} before and ${tRaw["loadavgAfter"].join(", ")} after: other lab runs shared the machine, so these are slower than a quiet machine would give.`,
].join("\n");

const fill = (text: string, tag: string, body: string) => {
  const re = new RegExp(`<!-- ${tag} -->[\\s\\S]*?<!-- /${tag} -->`);
  if (!re.test(text)) throw new Error(`README has no ${tag} section`);
  return text.replace(re, `<!-- ${tag} -->\n${body}\n<!-- /${tag} -->`);
};

await Bun.write(FILE, fill(fill(await Bun.file(FILE).text(), "results", results), "timings", timings));
console.log(`filled ${FILE}`);
