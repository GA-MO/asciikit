import { BLANK, makeArt, type Art } from "../core/art.ts";
import type { Field } from "../core/field.ts";
import { RAMP_V0, cellTone } from "../01-density/density.ts";

function edgeMap(f: Field): { mag: Float32Array; gx: Float32Array; gy: Float32Array } {
  const n = f.w * f.h, mag = new Float32Array(n), gx = new Float32Array(n), gy = new Float32Array(n);
  const at = (a: Float32Array, x: number, y: number) => a[Math.min(f.h - 1, Math.max(0, y)) * f.w + Math.min(f.w - 1, Math.max(0, x))]!;
  const depth = new Float32Array(n);
  for (let i = 0; i < n; i++) depth[i] = f.cover[i]! > 0 ? Math.min(f.depth[i]!, 12) : 12;
  const ids = Float32Array.from(f.id);
  const channels: [Float32Array, number][] = [[f.cover, 1], [depth, 0.6], [ids, 1]];
  for (let c = 0; c < 3; c++) {
    const nc = new Float32Array(n);
    for (let i = 0; i < n; i++) nc[i] = f.normal[i * 3 + c]!;
    channels.push([nc, 0.5]);
  }
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++) {
      let sx = 0, sy = 0, m = 0;
      for (const [a, k] of channels) {
        const dx = at(a, x + 1, y - 1) + 2 * at(a, x + 1, y) + at(a, x + 1, y + 1) - at(a, x - 1, y - 1) - 2 * at(a, x - 1, y) - at(a, x - 1, y + 1);
        const dy = at(a, x - 1, y + 1) + 2 * at(a, x, y + 1) + at(a, x + 1, y + 1) - at(a, x - 1, y - 1) - 2 * at(a, x, y - 1) - at(a, x + 1, y - 1);
        const mm = Math.min(1, Math.hypot(dx, dy) * k);
        if (mm > m) {
          m = mm;
          sx = dx;
          sy = dy;
        }
      }
      const i = y * f.w + x;
      mag[i] = m;
      gx[i] = sx;
      gy[i] = sy;
    }
  return { mag, gx, gy };
}

export function edgeArt(f: Field, threshold = 0.22): Art {
  const { mag, gx, gy } = edgeMap(f);
  return makeArt("spaced", f.cols, f.rows, (c, r) => {
    const { tone, cover } = cellTone(f, c, r);
    let sum = 0, xx = 0, yy = 0, xy = 0, ycen = 0;
    for (let y = r * f.sy; y < (r + 1) * f.sy; y++)
      for (let x = c * f.sx; x < (c + 1) * f.sx; x++) {
        const i = y * f.w + x, m = mag[i]!;
        if (m < 0.3) continue;
        sum += m;
        const h = Math.hypot(gx[i]!, gy[i]!) || 1, ux = gx[i]! / h, uy = gy[i]! / h;
        xx += m * ux * ux;
        yy += m * uy * uy;
        xy += m * ux * uy;
        ycen += m * (y - r * f.sy + 0.5);
      }
    const score = sum / (f.sx * f.sy);
    if (score > threshold) {
      const theta = 0.5 * Math.atan2(2 * xy, xx - yy);
      const line = ((((theta + Math.PI / 2) * 180) / Math.PI) % 180 + 180) % 180;
      const low = ycen / sum > f.sy * 0.62;
      const ch = line < 22.5 || line >= 157.5 ? (low ? "_" : "-") : line < 67.5 ? "\\" : line < 112.5 ? "|" : "/";
      return { ch, fg: Math.max(tone, 0.55), bg: 0 };
    }
    if (cover === 0) return BLANK;
    const i = Math.max(1, Math.min(RAMP_V0.length - 1, Math.round(tone * (RAMP_V0.length - 1))));
    return { ch: RAMP_V0[i]!, fg: tone, bg: 0 };
  });
}
