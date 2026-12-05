import { LOOKS, MONO, cellWidth } from "../core/frame.ts";
import { EDGE_GLYPHS, GLYPHS, INNER, RADIUS, RAMP } from "./mapper.ts";

const LOOK = LOOKS.spaced;
const GX = 16, GY = 20, S = 160;

function context2d(w: number, h: number): CanvasRenderingContext2D {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const g = cv.getContext("2d", { willReadFrequently: true });
  if (!g) throw new Error("this browser has no 2D canvas, needed to draw the glyphs");
  return g;
}

function baseline(g: CanvasRenderingContext2D, fontPx: number): number {
  const m = g.measureText("M");
  return (LOOK.line * fontPx - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
}

function coverage(ch: string, g: CanvasRenderingContext2D, w: number, h: number, base: number): Float32Array {
  g.clearRect(0, 0, w, h);
  g.fillText(ch, 0, base);
  const d = g.getImageData(0, 0, w, h).data;
  const out = new Float32Array(GX * GY), n = new Float32Array(GX * GY);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = Math.min(GY - 1, Math.floor((y * GY) / h)) * GX + Math.min(GX - 1, Math.floor((x * GX) / w));
      out[k] = out[k]! + d[(y * w + x) * 4 + 3]! / 255;
      n[k] = n[k]! + 1;
    }
  return out.map((v, i) => v / n[i]!);
}

export type ShapeTable = { edgeVec: Float32Array; edgeSlot: Int32Array; ramp: Float32Array };

export function shapeTable(): ShapeTable {
  const w = Math.round(cellWidth("spaced") * S), h = Math.round(LOOK.line * S);
  const g = context2d(w, h);
  g.font = `${S}px ${MONO}`;
  g.textBaseline = "alphabetic";
  g.fillStyle = "#fff";
  const base = baseline(g, S);
  const aspect = cellWidth("spaced") / LOOK.line;
  const members = INNER.map(([cx, cy]) => {
    const idx: number[] = [];
    for (let y = 0; y < GY; y++)
      for (let x = 0; x < GX; x++) if (Math.hypot(((x + 0.5) / GX - cx) * aspect, (y + 0.5) / GY - cy) < RADIUS) idx.push(y * GX + x);
    return idx;
  });
  const grids = new Map([...GLYPHS].map((ch) => [ch, coverage(ch, g, w, h, base)]));
  const grid = (ch: string) => {
    const hit = grids.get(ch);
    if (!hit) throw new Error(`glyph ${ch} is not in the atlas`);
    return hit;
  };
  const vecs = EDGE_GLYPHS.map((ch) => members.map((idx) => idx.reduce((s, i) => s + grid(ch)[i]!, 0) / idx.length));
  const max = Math.max(...vecs.flat());
  const ramp = Float32Array.from([...RAMP], (ch) => grid(ch).reduce((s, x) => s + x, 0) / (GX * GY) / max);
  return {
    edgeVec: Float32Array.from(vecs.flat(), (x) => x / max),
    edgeSlot: Int32Array.from(EDGE_GLYPHS, (ch) => GLYPHS.indexOf(ch)),
    ramp,
  };
}

export type Atlas = { canvas: HTMLCanvasElement; slotW: number; slotH: number };

export function drawAtlas(cellPxW: number): Atlas {
  const fontPx = cellPxW / cellWidth("spaced");
  const slotW = Math.ceil(cellPxW) + 2, slotH = Math.ceil(fontPx * LOOK.line) + 2;
  const g = context2d(slotW * GLYPHS.length, slotH);
  g.font = `${fontPx}px ${MONO}`;
  g.textBaseline = "alphabetic";
  g.fillStyle = "#fff";
  const base = baseline(g, fontPx);
  [...GLYPHS].forEach((ch, i) => g.fillText(ch, i * slotW, base));
  return { canvas: g.canvas, slotW, slotH };
}
