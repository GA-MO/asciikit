type V = [number, number, number];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V) => Math.sqrt(dot(a, a));
const norm = (a: V): V => mul(a, 1 / (len(a) || 1));
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const rotX = (p: V, t: number): V => [p[0], p[1] * Math.cos(t) - p[2] * Math.sin(t), p[1] * Math.sin(t) + p[2] * Math.cos(t)];
const rotY = (p: V, t: number): V => [p[0] * Math.cos(t) + p[2] * Math.sin(t), p[1], -p[0] * Math.sin(t) + p[2] * Math.cos(t)];
const rotZ = (p: V, t: number): V => [p[0] * Math.cos(t) - p[1] * Math.sin(t), p[0] * Math.sin(t) + p[1] * Math.cos(t), p[2]];

const torus = (p: V, R: number, r: number) => Math.hypot(Math.hypot(p[0], p[2]) - R, p[1]) - r;
const sphere = (p: V, r: number) => len(p) - r;
const box = (p: V, b: V, r: number) => {
  const q: V = [Math.abs(p[0]) - b[0], Math.abs(p[1]) - b[1], Math.abs(p[2]) - b[2]];
  return len([Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)]) + Math.min(Math.max(q[0], q[1], q[2]), 0) - r;
};
const capsule = (p: V, a: V, b: V, r: number) => {
  const pa = sub(p, a), ba = sub(b, a);
  const h = clamp(dot(pa, ba) / dot(ba, ba));
  return len(sub(pa, mul(ba, h))) - r;
};
const smin = (a: number, b: number, k: number) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k);
  return b * (1 - h) + a * h - k * h * (1 - h);
};

const scenes: Record<string, (p: V) => number> = {
  ring: (p) => {
    const q = rotZ(rotX(p, 1.05), -0.35);
    return Math.min(torus(q, 1.0, 0.32), capsule(p, [-2.4, -1.9, 0.3], [2.4, 1.9, -0.3], 0.025));
  },
  saturn: (p) => {
    const q = rotZ(rotX(p, 0.28), 0.32);
    const ring = Math.max(Math.abs(q[1]) - 0.02, Math.abs(Math.hypot(q[0], q[2]) - 1.65) - 0.32);
    return Math.min(sphere(p, 0.95), ring);
  },
  cube: (p) => box(rotX(rotY(p, 0.7), 0.55), [0.75, 0.75, 0.75], 0.08),
  heart: (p) => {
    const q = rotY(p, 0.45);
    const s: V = [q[0], q[1] - 0.15, q[2] * 1.5];
    const lobes = Math.hypot(Math.abs(s[0]) - 0.45, s[1] - 0.2, s[2]) - 0.6;
    const tip = box(rotZ(add(s, [0, 0.45, 0]), Math.PI / 4), [0.62, 0.62, 0.3], 0.18);
    return smin(lobes, tip, 0.25) / 1.5;
  },
  blob: (p) => {
    const q = rotY(p, 0.4);
    const g = Math.sin(q[0] * 5) * Math.cos(q[1] * 5) + Math.sin(q[1] * 5) * Math.cos(q[2] * 5) + Math.sin(q[2] * 5) * Math.cos(q[0] * 5);
    return Math.max(sphere(q, 1.15), Math.abs(g) / 5 - 0.08);
  },
};

const RAMP = " .:-=+*#%@";
const EPS = 1e-3;

function march(sdf: (p: V) => number, ro: V, rd: V): number {
  let t = 0;
  for (let i = 0; i < 160; i++) {
    const d = sdf(add(ro, mul(rd, t)));
    if (d < EPS) return t;
    t += d * 0.9;
    if (t > 12) break;
  }
  return -1;
}

function normal(sdf: (p: V) => number, p: V): V {
  const e = 1e-3;
  return norm([
    sdf([p[0] + e, p[1], p[2]]) - sdf([p[0] - e, p[1], p[2]]),
    sdf([p[0], p[1] + e, p[2]]) - sdf([p[0], p[1] - e, p[2]]),
    sdf([p[0], p[1], p[2] + e]) - sdf([p[0], p[1], p[2] - e]),
  ]);
}

function shadow(sdf: (p: V) => number, ro: V, rd: V): number {
  let res = 1, t = 0.03;
  for (let i = 0; i < 48 && t < 6; i++) {
    const h = sdf(add(ro, mul(rd, t)));
    if (h < 1e-4) return 0;
    res = Math.min(res, (10 * h) / t);
    t += clamp(h, 0.01, 0.2);
  }
  return clamp(res);
}

function ao(sdf: (p: V) => number, p: V, n: V): number {
  let occ = 0;
  for (let i = 1; i <= 5; i++) {
    const h = 0.06 * i;
    occ += (h - sdf(add(p, mul(n, h)))) / i;
  }
  return clamp(1 - 2.5 * occ);
}

type Cell = { b: number; cover: number };

function render(sdf: (p: V) => number, cols: number, rows: number, cellAspect: number, ss: number): Cell[][] {
  const ro: V = [0, 0, -5];
  const lightPos: V = [-3, 3.5, -3.5];
  const out: Cell[][] = [];
  const widthUnits = (cols * cellAspect) / rows;
  for (let y = 0; y < rows; y++) {
    const row: Cell[] = [];
    for (let x = 0; x < cols; x++) {
      let sum = 0, hits = 0;
      for (let sy = 0; sy < ss; sy++)
        for (let sx = 0; sx < ss; sx++) {
          const u = (((x + (sx + 0.5) / ss) / cols) * 2 - 1) * widthUnits;
          const v = -(((y + (sy + 0.5) / ss) / rows) * 2 - 1);
          const rd = norm([u * 0.42, v * 0.42, 1]);
          const t = march(sdf, ro, rd);
          if (t < 0) continue;
          hits++;
          const p = add(ro, mul(rd, t));
          const n = normal(sdf, p);
          const light = norm(sub(lightPos, p));
          const fall = clamp(5.5 / len(sub(lightPos, p)), 0, 1.2);
          const diff = Math.max(0, dot(n, light)) * fall * shadow(sdf, add(p, mul(n, 0.01)), light);
          const h = norm(sub(light, rd));
          const spec = Math.pow(Math.max(0, dot(n, h)), 40) * (diff > 0 ? 1 : 0);
          const rim = Math.pow(1 - Math.abs(dot(n, rd)), 3);
          sum += clamp(0.06 + 0.75 * diff * ao(sdf, p, n) + 0.6 * spec + 0.12 * rim);
        }
      row.push({ b: hits ? sum / hits : 0, cover: hits / (ss * ss) });
    }
    out.push(row);
  }
  return out;
}

function toChars(grid: Cell[][]) {
  return grid.map((row) =>
    row.map(({ b, cover }) => {
      if (cover === 0) return { ch: " ", b: 0 };
      const lit = Math.pow(b, 0.8) * (0.4 + 0.6 * cover);
      const i = Math.max(1, Math.min(RAMP.length - 1, Math.round(lit * (RAMP.length - 1))));
      return { ch: RAMP[i]!, b: lit };
    }),
  );
}

function html(chars: { ch: string; b: number }[][], title: string) {
  const esc = (c: string) => (c === "<" ? "&lt;" : c === "&" ? "&amp;" : c);
  const body = chars
    .map((row) =>
      row
        .map(({ ch, b }) => (ch === " " ? " " : `<span style="color:hsl(0 0% ${Math.round(28 + b * 64)}%)">${esc(ch)}</span>`))
        .join(""),
    )
    .join("\n");
  return `<!doctype html><meta charset="utf-8"><title>${title}</title><style>html,body{margin:0;background:#1c1c1c;height:100%}body{display:grid;place-items:center}pre{font:14px/1 "SF Mono",Menlo,monospace;letter-spacing:4px;margin:0}</style><pre>${body}</pre>`;
}

const [name = "ring", colsArg = "64", rowsArg = "36"] = process.argv.slice(2);
const sdf = scenes[name];
if (!sdf) throw new Error(`unknown scene ${name}: ${Object.keys(scenes).join(", ")}`);
const cols = Number(colsArg), rows = Number(rowsArg);
const cellAspect = (14 * 0.6 + 4) / 14;
const chars = toChars(render(sdf, cols, rows, cellAspect, 3));
await Bun.write(`${import.meta.dir}/out/${name}.txt`, chars.map((r) => r.map((c) => c.ch).join("").trimEnd()).join("\n"));
await Bun.write(`${import.meta.dir}/out/${name}.html`, html(chars, name));
console.log(chars.map((r) => r.map((c) => c.ch).join("")).join("\n"));
