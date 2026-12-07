import type { Picture } from "./draw.ts";
import type { Node } from "./scene.ts";
import { RAMP } from "./tone.ts";

export const RULES = { rod: 1 / 60, ball: 1 / 20, letters: 1 / 6, shadow: 0.45 };

type Sized = { kind: "rod" | "ball" | "letters"; size: number; what: string };

function sizes(n: Node, scale: number, out: Sized[]): Sized[] {
  switch (n.kind) {
    case "sphere":
      out.push({ kind: "ball", size: n.r * scale, what: `sphere(${n.r})` });
      break;
    case "capsule":
      out.push({ kind: "rod", size: Math.min(n.r, n.r2) * scale, what: `capsule radius ${Math.min(n.r, n.r2)}` });
      break;
    case "cylinder":
      out.push({ kind: "rod", size: n.r * scale, what: `cylinder(${n.r}, ${n.h})` });
      break;
    case "torus":
      out.push({ kind: "rod", size: n.r * scale, what: `torus tube ${n.r}` });
      break;
    case "hull": {
      const c = [0, 1, 2].map((a) => n.points.reduce((s, p) => s + (p[a] ?? 0), 0) / n.points.length);
      const half = Math.min(...n.planes.map((q) => q[3] - (q[0] * (c[0] ?? 0) + q[1] * (c[1] ?? 0) + q[2] * (c[2] ?? 0))));
      out.push({ kind: "rod", size: half * scale, what: `hull with ${n.points.length} corners` });
      break;
    }
    case "text":
      out.push({ kind: "letters", size: n.size * scale, what: `text3d(${JSON.stringify(n.text)})` });
      break;
    case "union":
    case "intersect":
      n.kids.forEach((k) => sizes(k, scale, out));
      break;
    case "subtract":
      sizes(n.base, scale, out);
      break;
    case "blend":
      sizes(n.t < 0.5 ? n.a : n.b, scale, out);
      break;
    case "scale":
      sizes(n.kid, scale * n.s, out);
      break;
    case "glow":
      if (n.t < 0.3) sizes(n.kid, scale, out);
      break;
    case "move":
    case "rotate":
    case "tone":
    case "glass":
    case "gloss":
    case "mirror":
      sizes(n.kid, scale, out);
      break;
    default:
      break;
  }
  return out;
}

export function untoned(n: Node): Node {
  switch (n.kind) {
    case "tone":
      return untoned(n.kid);
    case "union":
    case "smooth":
    case "intersect":
      return { ...n, kids: n.kids.map(untoned) };
    case "subtract":
      return { ...n, base: untoned(n.base), cutters: n.cutters.map(untoned) };
    case "blend":
      return { ...n, a: untoned(n.a), b: untoned(n.b) };
    case "move":
    case "rotate":
    case "scale":
    case "glow":
    case "emit":
    case "glass":
    case "gloss":
    case "mirror":
      return { ...n, kid: untoned(n.kid) };
    default:
      return n;
  }
}

export function thinParts(nodes: Node[], height: number, cols = 64): string[] {
  const all = nodes.flatMap((n) => sizes(n, 1, []));
  const k = Math.min(1, 64 / cols);
  const limit = { rod: RULES.rod * k, ball: RULES.ball * k, letters: RULES.letters };
  const why = { rod: "breaks into faint dots instead of a line", ball: "shows as one faint cell, not a dot", letters: "letters blur into noise" };
  const seen = new Set<string>();
  return all.flatMap((s) => {
    const need = limit[s.kind] * height;
    if (s.size >= need || seen.has(s.what)) return [];
    seen.add(s.what);
    return [`${s.what} is ${+(s.size / height).toFixed(3)} of the subject's height (${+height.toFixed(2)}); under ${+limit[s.kind].toFixed(3)} it ${why[s.kind]}. Make it at least ${+need.toFixed(3)}.`];
  });
}

export type Coverage = { cells: number; cols: number; rows: number; spanCols: number; spanRows: number; shadow: number };

export function coverage(p: Picture): Coverage {
  const g = p.kind === "blocks" ? p.blocks : p.modes.dark;
  let cells = 0, dots = 0, c0 = g.cols, c1 = -1, r0 = g.rows, r1 = -1;
  for (let r = 0; r < g.rows; r++)
    for (let c = 0; c < g.cols; c++) {
      const i = r * g.cols + c;
      const on = p.kind === "blocks" ? p.blocks.top[i] != null || p.blocks.bottom[i] != null : p.modes.dark.cells[i] != null;
      if (!on) continue;
      cells++;
      if (p.kind === "glyphs" && p.modes.dark.cells[i]?.ch === RAMP[1]) dots++;
      c0 = Math.min(c0, c);
      c1 = Math.max(c1, c);
      r0 = Math.min(r0, r);
      r1 = Math.max(r1, r);
    }
  return { cells, cols: g.cols, rows: g.rows, spanCols: c1 < 0 ? 0 : c1 - c0 + 1, spanRows: r1 < 0 ? 0 : r1 - r0 + 1, shadow: cells ? dots / cells : 0 };
}
