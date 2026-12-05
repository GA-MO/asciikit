import { rasterize, sampleBilinear, signedDistance, svgUrl } from "../core/raster.ts";
import { clamp, dot, len, mul, rotX, rotY, sub, type V } from "../core/vec.ts";
import type { Material, Sdf, Thing } from "./world.ts";

export const sphere = (r: number): Sdf => (p) => len(p) - r;
export const box = (b: V, r: number): Sdf => (p) => {
  const q: V = [Math.abs(p[0]) - b[0] + r, Math.abs(p[1]) - b[1] + r, Math.abs(p[2]) - b[2] + r];
  return len([Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)]) + Math.min(Math.max(q[0], q[1], q[2]), 0) - r;
};
export const torus = (R: number, r: number): Sdf => (p) => Math.hypot(Math.hypot(p[0], p[2]) - R, p[1]) - r;
export const cylinder = (r: number, h: number, round: number): Sdf => (p) => {
  const dx = Math.hypot(p[0], p[2]) - r + round, dy = Math.abs(p[1]) - h + round;
  return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - round;
};
export const cone = (r: number, h: number): Sdf => (p) => {
  const q = Math.hypot(p[0], p[2]), y = p[1] + h;
  const k = r / (2 * h), s = Math.hypot(1, k);
  const side = (q - r + k * y) / s;
  return Math.max(side, -y, y - 2 * h);
};
export const capsule = (a: V, b: V, r: number): Sdf => (p) => {
  const pa = sub(p, a), ba = sub(b, a);
  const h = clamp(dot(pa, ba) / dot(ba, ba));
  return len(sub(pa, mul(ba, h))) - r;
};
export const smin = (a: number, b: number, k: number) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k);
  return b * (1 - h) + a * h - k * h * (1 - h);
};

export const moved = (sdf: Sdf, at: V, yaw = 0, pitch = 0): Sdf => (p) => sdf(rotX(rotY(sub(p, at), yaw), pitch));

export const thing = (sdf: Sdf, at: V, radius: number, material: Material, albedo = 0.9, yaw = 0, pitch = 0): Thing => ({
  sdf: moved(sdf, at, yaw, pitch),
  centre: at,
  radius,
  material,
  albedo,
});

export type Kind = "sphere" | "box" | "torus" | "cylinder" | "cone" | "capsule";
export const KINDS: Kind[] = ["sphere", "box", "torus", "cylinder", "cone", "capsule"];

export function primitive(kind: Kind, s: number): { sdf: Sdf; lift: number; radius: number } {
  switch (kind) {
    case "sphere":
      return { sdf: sphere(s), lift: s, radius: s };
    case "box":
      return { sdf: box([s * 0.78, s * 0.78, s * 0.78], s * 0.1), lift: s * 0.78, radius: s * 1.36 };
    case "torus":
      return { sdf: torus(s * 0.72, s * 0.28), lift: s * 0.28, radius: s };
    case "cylinder":
      return { sdf: cylinder(s * 0.6, s * 0.85, s * 0.08), lift: s * 0.85, radius: s * 1.05 };
    case "cone":
      return { sdf: cone(s * 0.8, s * 0.9), lift: s * 0.9, radius: s * 1.21 };
    case "capsule":
      return { sdf: capsule([-s * 0.55, 0, 0], [s * 0.55, 0, 0], s * 0.4), lift: s * 0.4, radius: s * 0.96 };
  }
}

export type Extrusion = { sdf: Sdf; width: number; height: number };

const flatCache = new Map<string, Promise<{ w: number; h: number; sd: Float32Array; box: [number, number, number, number] }>>();

function flatField(key: string, svg: string, w: number, h: number) {
  const id = `${key}-${Bun.hash(svg).toString(36)}`;
  let hit = flatCache.get(id);
  if (!hit) {
    hit = rasterize([{ key: id, src: svgUrl(svg), fit: "fill" }], w, h).then((m) => {
      const r = m.get(id);
      if (!r) throw new Error(`raster ${id} missing`);
      let x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          if (r.alpha[y * w + x]! >= 0.5) {
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
          }
      if (x1 < 0) throw new Error(`${key} rasterised to nothing`);
      return { w, h, sd: signedDistance(r), box: [x0, y0, x1 + 1, y1 + 1] };
    });
    flatCache.set(id, hit);
  }
  return hit;
}

export async function extrude(key: string, svg: string, px: number, py: number, width: number, depth: number, bevel = 0.03): Promise<Extrusion> {
  const { w, h, sd, box: [x0, y0, x1, y1] } = await flatField(key, svg, px, py);
  const perPx = width / (x1 - x0), height = (y1 - y0) * perPx;
  const cx = (x0 + x1) / 2, cy = y1, margin = Math.min(x0, y0, w - x1, h - y1);
  return {
    width,
    height,
    sdf: (p) => {
      const x = cx + p[0] / perPx, y = cy - p[1] / perPx;
      const outside = Math.hypot(Math.max(-x, x - (w - 1), 0), Math.max(-y, y - (h - 1), 0));
      const d2 = (outside > 0 ? outside + margin : sampleBilinear({ w, h }, sd, x, y)) * perPx + bevel;
      const dz = Math.abs(p[2]) - depth + bevel;
      return Math.min(Math.max(d2, dz), 0) + Math.hypot(Math.max(d2, 0), Math.max(dz, 0)) - bevel;
    },
  };
}

const FONT = `font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="900"`;

export function textSvg(text: string): { svg: string; px: number; py: number } {
  const fs = 200, vw = Math.round(Math.max(3, text.length) * 0.82 * fs + fs), vh = Math.round(fs * 1.4);
  const px = Math.max(2400, Math.ceil((160 * vw) / vh)), py = Math.round((px * vh) / vw);
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vw} ${vh}" width="${vw}" height="${vh}"><text x="${vw / 2}" y="${fs * 1.05}" text-anchor="middle" ${FONT} font-size="${fs}" fill="#fff">${esc}</text></svg>`,
    px,
    py,
  };
}

export function logoSvg(): { svg: string; px: number; py: number } {
  const mark = `<mask id="m"><rect x="0" y="0" width="300" height="300" rx="64" fill="#fff"/><circle cx="300" cy="300" r="170" fill="#000"/></mask><g mask="url(#m)"><rect x="0" y="0" width="300" height="300" rx="64" fill="#fff"/></g><circle cx="300" cy="300" r="88" fill="#fff"/>`;
  const word = `<text x="460" y="258" ${FONT} font-size="230" fill="#fff">halden</text>`;
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -20 1420 420" width="1420" height="420">${mark}${word}</svg>`, px: 2400, py: 710 };
}
