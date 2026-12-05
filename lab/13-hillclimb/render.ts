import { shapeOf, type Shape } from "../06-sdf/sdf.ts";
import { photoField } from "../09-photo/photo.ts";
import { emptyField, screenU, screenV, type Field } from "../core/field.ts";
import { gridFor, type Grid } from "../core/frame.ts";
import { add, clamp, dot, len, mul, norm, rotX, rotY, rotZ, sub, type V } from "../core/vec.ts";
import type { Scene } from "../scenes.ts";
import { LOOK_SPECS, type Params, type Stage, type Torus } from "./params.ts";

const torusSdf = (p: V, R: number, r: number) => Math.hypot(Math.hypot(p[0], p[2]) - R, p[1]) - r;

function capsule(p: V, a: V, b: V, r: number) {
  const pa = sub(p, a), ba = sub(b, a);
  const h = clamp(dot(pa, ba) / dot(ba, ba));
  return len(sub(pa, mul(ba, h))) - r;
}

function framedTorus(t: Torus): Shape {
  return {
    step: 0.9,
    albedo: null,
    parts: [
      (p) => torusSdf(rotZ(rotX(rotY(sub(p, [t.at[0], t.at[1], 0]), t.yaw), t.tilt), t.roll), t.R, t.r),
      (p) => capsule(p, t.line[0], t.line[1], t.lineR),
    ],
  };
}

export function gridOf(params: Params): Grid {
  const spec = LOOK_SPECS[params.look];
  if (params.rows > 0) return { cols: params.cols, rows: params.rows, sx: spec.sx, sy: spec.sy };
  if (spec.css === spec.id) return gridFor(spec.css, params.cols);
  const base = gridFor(spec.css, params.cols);
  return { ...base, rows: Math.max(4, Math.round((base.rows * LOOK_SPECS[spec.css].line) / spec.line)), sx: spec.sx, sy: spec.sy };
}

export function shade(shape: Shape, grid: Grid, params: Params, zoom = 1): Field {
  const sdfAt = (p: V) => {
    let d = Infinity;
    for (const part of shape.parts) d = Math.min(d, part(p));
    return d;
  };
  const idAt = (p: V) => {
    let best = 0, d = Infinity;
    shape.parts.forEach((part, i) => {
      const v = part(p);
      if (v < d) {
        d = v;
        best = i;
      }
    });
    return best;
  };
  const f = emptyField(grid);
  const ro: V = [0, 0, params.camera];
  const focal = params.focal / zoom;
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++) {
      const rd = norm([screenU(f, x) * focal, screenV(f, y) * focal, 1]);
      let t = 0, hit = false;
      for (let i = 0; i < 200; i++) {
        const d = sdfAt(add(ro, mul(rd, t)));
        if (d < 1e-3) {
          hit = true;
          break;
        }
        t += d * shape.step;
        if (t > 12) break;
      }
      if (!hit) continue;
      const i = y * f.w + x;
      const p = add(ro, mul(rd, t));
      const e = 1e-3;
      const n = norm([
        sdfAt([p[0] + e, p[1], p[2]]) - sdfAt([p[0] - e, p[1], p[2]]),
        sdfAt([p[0], p[1] + e, p[2]]) - sdfAt([p[0], p[1] - e, p[2]]),
        sdfAt([p[0], p[1], p[2] + e]) - sdfAt([p[0], p[1], p[2] - e]),
      ]);
      const so = add(p, mul(n, 0.01));
      const lit = (light: V) => {
        const toLight = sub(light, p);
        const l = params.directional ? norm(light) : norm(toLight);
        const fall = params.directional ? 1 : clamp(params.falloff / len(toLight), 0, 1.2);
        let sh = 1, st = 0.03;
        for (let k = 0; k < 48 && st < 6; k++) {
          const hh = sdfAt(add(so, mul(l, st)));
          if (hh < 1e-4) {
            sh = 0;
            break;
          }
          sh = Math.min(sh, (10 * hh) / st);
          st += clamp(hh, 0.01, 0.2);
        }
        sh = 1 - params.shadow * (1 - clamp(sh));
        const lambert = params.wrap === 0 ? Math.max(0, dot(n, l)) : Math.max(0, (dot(n, l) + params.wrap) / (1 + params.wrap));
        return { l, diff: lambert * fall * sh };
      };
      const { l, diff } = lit(params.light);
      const fill = params.fill[1] > 0 ? params.fill[1] * lit(params.fill[0]).diff : 0;
      let occ = 0;
      for (let k = 1; k <= 5; k++) occ += (0.06 * k - sdfAt(add(p, mul(n, 0.06 * k)))) / k;
      const ao = clamp(1 - params.ao * occ);
      const spec = Math.pow(Math.max(0, dot(n, norm(sub(l, rd)))), params.specPow) * (diff > 0 ? 1 : 0);
      const rim = Math.pow(1 - Math.abs(dot(n, rd)), 3);
      const albedo = shape.albedo ? 0.25 + 0.75 * shape.albedo(p) : 1;
      f.lum[i] = clamp((params.ambient + params.diffuse * (diff + fill) * ao + params.spec * spec * albedo + params.rim * rim) * albedo);
      f.cover[i] = 1;
      f.depth[i] = t;
      f.normal[i * 3] = n[0];
      f.normal[i * 3 + 1] = n[1];
      f.normal[i * 3 + 2] = n[2];
      f.id[i] = idAt(p) + 1;
    }
  return f;
}

export async function fieldOf(scene: Scene, params: Params): Promise<Field> {
  const grid = gridOf(params);
  if (scene.kind === "photo") return photoField(scene.source, grid);
  if (scene.id === "torus") {
    const f = shade(framedTorus(params.torus), grid, params, params.torus.zoom);
    for (let i = 0; i < f.lum.length; i++)
      if (f.id[i] === 2) f.lum[i] = params.lineLit > 0 ? params.lineLit * Math.max(0, -f.normal[i * 3 + 2]!) : f.lum[i]! * params.lineGain;
    return f;
  }
  const shape = await shapeOf(scene);
  return params.stage ? shade(staged(shape, params.stage), grid, params, params.stage.zoom) : shade(shape, grid, params);
}

const ROT = { x: rotX, y: rotY, z: rotZ };

function staged(shape: Shape, s: Stage): Shape {
  const col = (e: V) => s.turns.reduce((q, [axis, angle]) => ROT[axis](q, angle), e);
  const a = col([1, 0, 0]), b = col([0, 1, 0]), c = col([0, 0, 1]);
  const turn = (p: V): V => [a[0] * p[0] + b[0] * p[1] + c[0] * p[2], a[1] * p[0] + b[1] * p[1] + c[1] * p[2], a[2] * p[0] + b[2] * p[1] + c[2] * p[2]];
  return { ...shape, parts: shape.parts.map((part) => (p: V) => part(turn(p))) };
}
