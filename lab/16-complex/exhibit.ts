import type { Exhibit, ExhibitCard } from "../core/exhibit.ts";
import { breaks, measure, timedMedians, type Result } from "./record.ts";
import { JOBS, WIDTHS, jobById, type Width } from "./study.ts";

const pct = (x: number) => `${Math.round(x * 100)}%`;
const medians = timedMedians();
function caption(r: Result, firstBreak: boolean): string {
  const s = r.scene;
  const median = medians.get(`${r.id}-${r.cols}`);
  const parts = [`${r.cols} cols`, median === undefined ? `${(r.renderMs / 1000).toFixed(1)} s render (one run)` : `${(median / 1000).toFixed(1)} s render (median of 3)`];
  const job = jobById(r.id);
  if (job.kind === "ladder") parts.push(`${s.medianCells} cells per object`, `${s.readable}/${s.things} read`, `${pct(s.silhouetteShare)} silhouette`);
  if (job.kind === "text" && r.text) parts.push(`caps ${r.text.capRows.toFixed(0)} rows`, `stroke ${r.text.strokeCells.toFixed(1)} cells`, r.read ? `OCR ${pct(r.read.score)}` : "OCR not run");
  if (firstBreak) parts.unshift(`stops reading here at ${r.cols} columns`);
  return parts.join(" · ");
}

async function card(id: string, cols: Width, label: string, firstBreak = false): Promise<ExhibitCard> {
  const r = await measure(jobById(id), cols);
  return { label, caption: caption(r, firstBreak), html: r.html };
}

export const exhibit: Exhibit = {
  id: "16-complex",
  title: "How far the picture goes",
  verdict:
    "Several objects on a floor with cast shadows, a still life, glass and 3D type all render. What runs out is size per object: an object needs about 30 cells and a letter a stroke of at least 1 cell. At 64 columns that is 12 objects or 12 letters across; at 120 columns 48 objects still pass but crowd, and type stops at 48 letters. Glass reads only as a rim, a highlight and a ghost.",
  cards: async () => {
    const cards: ExhibitCard[] = [
      await card("still-life", 120, "Still life · glass, matte, glossy on a lit floor"),
      await card("still-life", 64, "Still life at 64 columns"),
      await card("materials", 120, "Matte · glossy · glass (bar behind the glass)"),
      await card("logo", 64, "Fictional logo, extruded through a 2D distance field"),
      await card("letters", 64, "3D letters standing on the floor"),
    ];
    for (const kind of ["ladder", "text"] as const)
      for (const cols of WIDTHS) {
        let broken = false;
        for (const job of JOBS.filter((j) => j.kind === kind)) {
          const first: boolean = !broken && breaks(await measure(job, cols));
          broken ||= first;
          cards.push(await card(job.id, cols, kind === "ladder" ? `Ladder · ${job.title}` : `Type ladder · ${job.title} across`, first));
        }
      }
    return cards;
  },
};
