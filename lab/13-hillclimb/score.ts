import { existsSync, mkdirSync } from "node:fs";
import { loadavg } from "node:os";
import { join } from "node:path";
import { BLANK, makeArt, toText, type Art } from "../core/art.ts";
import { sceneById, type SceneId } from "../scenes.ts";
import { hybrid } from "./mapper.ts";
import { fixedPage, pageSize, screenshot } from "./page.ts";
import { BASELINE, LOOK_SPECS, type LookId, type Params } from "./params.ts";
import { fieldOf } from "./render.ts";
import { ROUNDS, TUNED, apply, baseOf } from "./rounds.ts";
import { BINS, grey, histDistance, histLine, histogram, imageAsPng, measure, readCells, toneDistance, type CellRead, type Grey, type Histogram, type Measure } from "./measure.ts";

export const OUT = join(import.meta.dir, "out");
export const REF_PITCH: [number, number] = [17.35, 34.7];
export const HIST_WEIGHT = 0.25;
export const ASPECT_WEIGHT = 10;
export const INK_WEIGHT = 5;

export function referencePath(): string {
  const path = process.env["ASCIIKIT_REFERENCE"];
  if (!path) throw new Error("set ASCIIKIT_REFERENCE to the reference image (PNG or JPEG). It is not ours, so it is never stored in the repo; a PNG copy and its cell read are cached in lab/13-hillclimb/out/");
  return path;
}

export type Reference = { png: string; grey: Grey; m: Measure; hist: Histogram; cells: CellRead };

export async function loadReference(): Promise<Reference> {
  mkdirSync(OUT, { recursive: true });
  const png = await imageAsPng(referencePath(), OUT);
  const g = await grey(png);
  const cellsFile = png.replace(/\.png$/, "-cells.json");
  if (!existsSync(cellsFile)) await Bun.write(cellsFile, JSON.stringify(await readCells(g, REF_PITCH)));
  const raw: unknown = await Bun.file(cellsFile).json();
  if (!isCellRead(raw)) throw new Error(`${cellsFile} is malformed; delete it to read the reference again`);
  return { png, grey: g, m: measure(g), hist: histogram(raw.text), cells: raw };
}

const boxAspect = (m: Measure) => (m.box[2] - m.box[0] + 1) / (m.box[3] - m.box[1] + 1);

export type Scored = { id: string; png: string; text: string; tone: number; hist: number; score: number; ink: number; aspect: number; cells: number; size: string; line: string };

export function subjectCells(text: string): string {
  const lines = text.split("\n");
  const used = lines.flatMap((l, r) => ([...l].some((ch) => ch !== " ") ? [r] : []));
  const left = Math.min(...lines.map((l) => { const i = [...l].findIndex((ch) => ch !== " "); return i < 0 ? Infinity : i; }));
  const right = Math.max(...lines.map((l) => [...l.trimEnd()].length));
  return `${right - left}x${used.length ? used[used.length - 1]! - used[0]! + 1 : 0}`;
}

const isCellRead = (x: unknown): x is CellRead =>
  typeof x === "object" && x !== null && "text" in x && typeof x.text === "string" && "peaks" in x && Array.isArray(x.peaks) && x.peaks.every((r: unknown) => Array.isArray(r) && r.every((v: unknown) => typeof v === "number"));

const fgOfPeak = (peak: number) => Math.max(0, Math.min(1, ((peak * 227 + 28) / 2.55 - 28) / 64));

export function typeset(cells: CellRead, look: LookId): Art {
  const lines = cells.text.split("\n");
  const cols = Math.max(...lines.map((l) => [...l].length)) + 2;
  return makeArt(LOOK_SPECS[look].css, cols, lines.length + 2, (c, r) => {
    const ch = [...(lines[r - 1] ?? "")][c - 1] ?? " ";
    return ch === " " ? BLANK : { ch, fg: fgOfPeak(cells.peaks[r - 1]?.[c - 1] ?? 0), bg: 0 };
  });
}

export async function scoreArt(id: string, art: Art, look: LookId, ref: Reference): Promise<Scored> {
  const png = join(OUT, "rounds", `${id}.png`);
  await screenshot(fixedPage(art, look), join(OUT, "rounds", `${id}.html`), png, pageSize(art, look));
  const m = measure(await grey(png));
  const text = toText(art);
  const h = histogram(text);
  const tone = toneDistance(m, ref.m), hist = histDistance(h, ref.hist);
  const aspect = boxAspect(m), shape = Math.abs(Math.log(aspect / boxAspect(ref.m)));
  return { id, png, text, tone, hist, score: tone + HIST_WEIGHT * hist + ASPECT_WEIGHT * shape + INK_WEIGHT * Math.abs(Math.log(m.ink / ref.m.ink)), ink: m.ink / ref.m.ink, aspect, cells: h.total, size: subjectCells(text), line: histLine(h) };
}

export async function scoreOne(id: string, p: Params, ref: Reference, sceneId: SceneId = "torus"): Promise<Scored> {
  return scoreArt(id, (await hybrid(p))(await fieldOf(sceneById(sceneId), p)), p.look, ref);
}

const f2 = (x: number) => x.toFixed(2);
const row = (s: Scored, label: string) => [s.id, f2(s.score), f2(s.tone), s.hist.toFixed(1), f2(s.ink), f2(s.aspect), s.cells, s.size, s.line, label].join("\t");

if (import.meta.main) {
  const ref = await loadReference();
  const refAspect = boxAspect(ref.m);
  console.log(`reference ${ref.png}: subject ${ref.m.box.join(",")}, aspect ${f2(refAspect)}, ${ref.hist.total} cells, ${subjectCells(ref.cells.text)}, ${histLine(ref.hist)}; load average ${loadavg()[0]!.toFixed(2)}`);
  console.log(["id", "score", "tone", "hist", "ink", "aspect", "cells", "size", "histogram", "try"].join("\t"));
  const args = process.argv.slice(2);
  const ids = args.length === 0 ? ["tuned"] : args[0] === "all" ? ["floor", "sphere", "baseline", ...ROUNDS.map((r) => r.id), "tuned"] : args;
  for (const id of ids) {
    if (id === "baseline") console.log(row(await scoreOne("baseline", BASELINE, ref), "recommended pipeline as in lab/02-shape hybrid"));
    else if (id === "floor") for (const look of ["plain", "ref", "spaced"] as const) console.log(row(await scoreArt(`floor-${look}`, typeset(ref.cells, look), look, ref), `control: the reference's own characters and greys typeset in our font, ${look} look`));
    else if (id === "sphere") console.log(row(await scoreOne("sphere", BASELINE, ref, "sphere"), "control: wrong subject (sphere, baseline settings)"));
    else if (id === "diff") {
      const s = await scoreOne("diff", TUNED, ref);
      const m = measure(await grey(s.png)), n = 16, f = 2;
      console.log(`where TUNED differs from the reference, ${n}x${n} bins over the subject box: + ours brighter, - ours darker, one mark per 0.02`);
      for (let y = 0; y < n; y++) {
        let line = "";
        for (let x = 0; x < n; x++) {
          let d = 0;
          for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) { const k = (y * f + j) * BINS + x * f + i; d += (m.bins[k]! - ref.m.bins[k]!) / (f * f); }
          const q = Math.max(-4, Math.min(4, Math.round(d / 0.02)));
          line += (q > 0 ? "+".repeat(q) : "-".repeat(-q)).padEnd(5);
        }
        console.log(line);
      }
    } else if (id === "jitter") {
      const scores: number[] = [];
      for (let k = 0; k < 8; k++) {
        const j = (x: number) => x * (1 + 0.005 * Math.sin(k * 12.9898 + x * 78.233 + 1));
        const t = TUNED.torus;
        const p = apply(TUNED, { light: [j(TUNED.light[0]), j(TUNED.light[1]), j(TUNED.light[2])], gain: j(TUNED.gain), gamma: j(TUNED.gamma), fg: [j(TUNED.fg[0]), j(TUNED.fg[1])], torus: { yaw: j(t.yaw), tilt: j(t.tilt), roll: j(t.roll), r: j(t.r) } });
        const s = await scoreOne(`jitter-${k}`, p, ref);
        scores.push(s.score);
        console.log(row(s, "TUNED with every continuous knob moved by up to 0.5%"));
      }
      scores.sort((a, b) => a - b);
      console.log(`jitter: min ${f2(scores[0]!)} median ${f2(scores[4]!)} max ${f2(scores[7]!)} spread ${f2(scores[7]! - scores[0]!)}`);
    } else if (id === "tuned") console.log(row(await scoreOne("tuned", TUNED, ref), "all kept rounds"));
    else {
      const index = ROUNDS.findIndex((r) => r.id === id);
      if (index < 0) throw new Error(`unknown round "${id}". Rounds: ${ROUNDS.map((r) => r.id).join(", ") || "(none yet)"}, or baseline, tuned`);
      const round = ROUNDS[index]!;
      const base = baseOf(index);
      console.log(row(await scoreOne(`${id}-base`, base, ref), `base of ${id}`));
      for (const [k, t] of round.tries.entries()) console.log(row(await scoreOne(`${id}-${k}`, apply(base, t.patch), ref), `${t.label}${round.pick === k ? " (kept)" : ""}`));
    }
  }
}
