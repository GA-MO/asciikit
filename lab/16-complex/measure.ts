import type { Art } from "../core/art.ts";
import type { Field } from "../core/field.ts";

export type ObjectStat = { cells: number; interior: number; tones: number };
export type SceneStat = { objects: ObjectStat[]; visible: number; readable: number; medianCells: number; medianInterior: number; medianTones: number; silhouetteShare: number };

export const READS = (o: ObjectStat) => o.cells >= 30 && o.interior >= 12 && o.tones >= 4;

const median = (xs: number[]) => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

type CellInfo = { id: number; edge: boolean };

function cellInfo(f: Field, c: number, r: number): CellInfo {
  const counts = new Map<number, number>();
  let cover = 0, dmin = Infinity, dmax = -Infinity, mixed = false;
  const first = f.id[r * f.sy * f.w + c * f.sx]!;
  for (let y = r * f.sy; y < (r + 1) * f.sy; y++)
    for (let x = c * f.sx; x < (c + 1) * f.sx; x++) {
      const i = y * f.w + x;
      cover += f.cover[i]!;
      if (f.id[i] !== first) mixed = true;
      if (f.cover[i]! > 0) {
        counts.set(f.id[i]!, (counts.get(f.id[i]!) ?? 0) + 1);
        dmin = Math.min(dmin, f.depth[i]!);
        dmax = Math.max(dmax, f.depth[i]!);
      }
    }
  let id = 0, most = 0;
  for (const [k, v] of counts) if (v > most) { most = v; id = k; }
  return { id, edge: cover / (f.sx * f.sy) < 0.9 || mixed || dmax - dmin > 0.35 };
}

export function sceneStat(f: Field, art: Art, objectCount: number): SceneStat {
  const cells = Array.from({ length: objectCount }, () => 0), interior = [...cells];
  const tones = Array.from({ length: objectCount }, () => new Set<string>());
  let silhouette = 0, covered = 0;
  for (let r = 0; r < f.rows; r++)
    for (let c = 0; c < f.cols; c++) {
      const { id, edge } = cellInfo(f, c, r);
      if (id === 0 || id > objectCount) continue;
      const ch = art.cells[r * art.cols + c]!.ch;
      if (ch.trim() === "") continue;
      cells[id - 1]!++;
      covered++;
      if (edge) silhouette++;
      else {
        interior[id - 1]!++;
        tones[id - 1]!.add(ch);
      }
    }
  const objects = cells.map((n, k) => ({ cells: n, interior: interior[k]!, tones: tones[k]!.size }));
  return {
    objects,
    visible: objects.filter((o) => o.cells > 0).length,
    readable: objects.filter(READS).length,
    medianCells: median(objects.map((o) => o.cells)),
    medianInterior: median(objects.map((o) => o.interior)),
    medianTones: median(objects.map((o) => o.tones)),
    silhouetteShare: covered ? silhouette / covered : 0,
  };
}

export type TextStat = { capRows: number; strokeCells: number; glyphCols: number };

export function textStat(f: Field, letters: number): TextStat {
  let top = Infinity, bottom = -1, left = Infinity, right = -1;
  const runs: number[] = [];
  for (let y = 0; y < f.h; y++) {
    let run = 0;
    for (let x = 0; x <= f.w; x++) {
      const on = x < f.w && f.cover[y * f.w + x]! > 0 && f.normal[(y * f.w + x) * 3 + 2]! < -0.5;
      if (x < f.w && f.cover[y * f.w + x]! > 0) {
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
      if (on) run++;
      else if (run > 0) {
        runs.push(run);
        run = 0;
      }
    }
  }
  return { capRows: (bottom - top + 1) / f.sy, strokeCells: median(runs) / f.sx, glyphCols: (right - left + 1) / f.sx / letters };
}

export function similarity(read: string, truth: string): number {
  const a = read.toUpperCase().replace(/[^A-Z]/g, ""), b = truth.toUpperCase().replace(/[^A-Z]/g, "");
  if (b.length === 0) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur.push(Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    prev = cur;
  }
  return Math.max(0, 1 - prev[b.length]! / b.length);
}
