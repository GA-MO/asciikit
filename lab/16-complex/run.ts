import { loadavg } from "node:os";
import { join } from "node:path";
import { machineName } from "../core/platform.ts";
import { measure, type Result } from "./record.ts";
import { JOBS, WIDTHS, jobById, render } from "./study.ts";

const [which = "all", width = "both", runsArg = "0"] = process.argv.slice(2);
const jobs = which === "all" ? JOBS : which === "ladder" || which === "text" || which === "show" ? JOBS.filter((j) => j.kind === which) : [jobById(which)];
const widths = width === "both" ? WIDTHS : WIDTHS.filter((w) => w.toString() === width);
const runs = Number(runsArg);
if (widths.length === 0) throw new Error(`width must be 64, 120 or both, got ${width}`);
if (!Number.isInteger(runs) || runs < 0 || runs > 20) throw new Error(`timing runs must be an integer from 0 to 20, got ${runsArg}`);

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1] ?? 0;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const line = (r: Result) => {
  const s = r.scene;
  const head = `${r.id.padEnd(12)} ${String(r.cols).padStart(3)} cols  cells/obj ${s.medianCells}  interior ${s.medianInterior}  tones ${s.medianTones}  silhouette ${pct(s.silhouetteShare)}  readable ${s.readable}/${s.things}`;
  const text = r.text ? `  cap ${r.text.capRows.toFixed(1)} rows  stroke ${r.text.strokeCells.toFixed(2)} cells  ${r.text.glyphCols.toFixed(1)} cols/letter` : "";
  const read = r.read ? `  ocr ${r.read.score} "${r.read.squint}"` : "";
  return head + text + read;
};

const load = loadavg().map((x) => +x.toFixed(2));
const timings: { id: string; cols: number; renderMs: number; mapMs: number; renderMin: number; renderMax: number }[] = [];
for (const job of jobs)
  for (const cols of widths) {
    const r = await measure(job, cols, true);
    let timing = "";
    if (runs > 0) {
      const rs: number[] = [], ms: number[] = [];
      for (let i = 0; i < runs; i++) {
        Bun.gc(true);
        const t = await render(job, cols);
        rs.push(t.renderMs);
        ms.push(t.mapMs);
      }
      timings.push({ id: job.id, cols, renderMs: +median(rs).toFixed(0), mapMs: +median(ms).toFixed(1), renderMin: +Math.min(...rs).toFixed(0), renderMax: +Math.max(...rs).toFixed(0) });
      timing = `  render median ${median(rs).toFixed(0)} ms (${Math.min(...rs).toFixed(0)} to ${Math.max(...rs).toFixed(0)})  map ${median(ms).toFixed(1)} ms`;
    }
    console.log(line(r) + timing);
  }
if (runs > 0 && which === "all" && width === "both") {
  const file = join(import.meta.dir, "timings.json");
  await Bun.write(file, JSON.stringify({ machine: machineName(), loadavgBefore: load, loadavgAfter: loadavg().map((x) => +x.toFixed(2)), runs, note: "median of the runs after the measured render that wrote the record; render = field (raymarch), map = hybrid mapper", timings }, null, 1) + "\n");
  console.log(`wrote ${file}`);
}
