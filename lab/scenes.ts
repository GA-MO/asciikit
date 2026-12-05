import { defaultPhoto } from "./core/platform.ts";
import { add, clamp, dot, len, mul, rotX, rotY, rotZ, sub, type V } from "./core/vec.ts";

export type Sdf = (p: V) => number;
export type SceneId = "torus" | "sphere" | "cube" | "heart" | "logo" | "word" | "photo";

type Base = { id: SceneId; title: string; brief: string };
export type SolidScene = Base & { kind: "solid"; parts: Sdf[]; drawing: string };
export type FlatScene = Base & { kind: "flat"; drawing: string; tilt: [number, number]; depth: number };
export type PhotoScene = Base & { kind: "photo"; source: string; tilt: [number, number] };
export type Scene = SolidScene | FlatScene | PhotoScene;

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

const svg = (defs: string, body: string, scale = 1.4) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1425 1000" width="1425" height="1000"><defs>${defs}</defs><g transform="translate(712.5 500) scale(${scale}) translate(-712.5 -500)">${body}</g></svg>`;
const lit = (id: string, cx: number, cy: number, r: number, stops: [number, number][]) =>
  `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, g]) => `<stop offset="${o}" stop-color="hsl(0 0% ${g}%)"/>`).join("")}</radialGradient>`;

export const GENERATED_PHOTO = `data:image/svg+xml;base64,${Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700" viewBox="0 0 900 700"><defs><radialGradient id="p" cx="0.38" cy="0.35" r="0.75"><stop offset="0" stop-color="#e8e3c0"/><stop offset="0.5" stop-color="#9c9a52"/><stop offset="1" stop-color="#3e3d1c"/></radialGradient></defs><rect width="900" height="700" fill="#d9d6cf"/><path fill="url(#p)" d="M450 120c-30 0-52 40-52 90 0 40-90 80-90 220 0 110 70 190 142 190s142-80 142-190c0-140-90-180-90-220 0-50-22-90-52-90z"/><path d="M450 120c4-30 20-50 40-58" stroke="#4a3b22" stroke-width="10" fill="none"/></svg>`,
).toString("base64")}`;

export const SCENES: Scene[] = [
  {
    id: "torus",
    title: "Torus + line",
    brief: "A thick ring (torus) tilted towards the viewer so its hole is an ellipse, lit from the upper left, with a thin straight line crossing the whole frame diagonally from lower left to upper right and passing behind the ring.",
    kind: "solid",
    parts: [
      (p) => torus(rotZ(rotX(p, 1.05), -0.35), 1.0, 0.32),
      (p) => capsule(p, [-2.4, -1.9, 0.3], [2.4, 1.9, -0.3], 0.025),
    ],
    drawing: svg(
      lit("g", 560, 330, 520, [[0, 92], [0.45, 58], [1, 14]]),
      `<line x1="140" y1="955" x2="1285" y2="45" stroke="hsl(0 0% 55%)" stroke-width="7"/><path fill="url(#g)" fill-rule="evenodd" transform="rotate(-21 712 500)" d="M392 500a320 215 0 1 0 640 0a320 215 0 1 0-640 0zM560 520a150 62 0 1 0 300 0a150 62 0 1 0-300 0z"/>`,
    ),
  },
  {
    id: "sphere",
    title: "Sphere",
    brief: "A single smooth ball in the middle of the frame, lit by a point light from the upper left, with a bright highlight and a dark side to the lower right.",
    kind: "solid",
    parts: [(p) => sphere(p, 0.95)],
    drawing: svg(lit("g", 620, 400, 330, [[0, 96], [0.25, 70], [0.75, 30], [1, 12]]), `<circle cx="712" cy="500" r="232" fill="url(#g)"/>`),
  },
  {
    id: "cube",
    title: "Cube",
    brief: "A cube with slightly rounded edges, turned so three faces show (top, left, right), each face a different brightness: top brightest, left middle, right darkest.",
    kind: "solid",
    parts: [(p) => box(rotY(rotX(p, 0.55), 0.62), [0.7, 0.7, 0.7], 0.08)],
    drawing: svg(
      `<linearGradient id="t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(0 0% 90%)"/><stop offset="1" stop-color="hsl(0 0% 70%)"/></linearGradient><linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(0 0% 58%)"/><stop offset="1" stop-color="hsl(0 0% 40%)"/></linearGradient><linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(0 0% 30%)"/><stop offset="1" stop-color="hsl(0 0% 16%)"/></linearGradient>`,
      `<path fill="url(#t)" d="M712 190L985 330L712 470L440 330Z"/><path fill="url(#l)" d="M440 330L712 470L712 800L440 660Z"/><path fill="url(#r)" d="M712 470L985 330L985 660L712 800Z"/>`,
    ),
  },
  {
    id: "heart",
    title: "Heart",
    brief: "A puffy 3D heart, slightly turned, lit from the upper left so the left lobe is brightest and the point at the bottom falls into shadow.",
    kind: "solid",
    parts: [
      (p) => {
        const q = rotY(p, 0.45);
        const s: V = [q[0], q[1] - 0.15, q[2] * 1.5];
        const lobes = Math.hypot(Math.abs(s[0]) - 0.45, s[1] - 0.2, s[2]) - 0.6;
        const tip = box(rotZ(add(s, [0, 0.45, 0]), Math.PI / 4), [0.62, 0.62, 0.3], 0.18);
        return smin(lobes, tip, 0.25) / 1.5;
      },
    ],
    drawing: svg(
      lit("g", 600, 380, 420, [[0, 94], [0.35, 62], [1, 14]]),
      `<path fill="url(#g)" d="M712 790C560 680 470 590 470 470C470 380 530 320 600 320C650 320 690 350 712 395C734 350 774 320 824 320C894 320 954 380 954 470C954 590 864 680 712 790Z"/>`,
    ),
  },
  {
    id: "logo",
    title: "Logo letter",
    brief: "A fictional brand mark: a bold geometric capital A with a flat top and a triangular notch instead of a crossbar, standing like an extruded block letter, slightly turned to show its thickness.",
    kind: "flat",
    tilt: [-0.32, -0.18],
    depth: 0.22,
    drawing: svg(
      `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(0 0% 92%)"/><stop offset="1" stop-color="hsl(0 0% 34%)"/></linearGradient>`,
      `<path fill="url(#g)" fill-rule="evenodd" d="M640 210H785L965 790H825L790 670H635L600 790H460ZM712 400L665 570H760Z"/>`,
      1.15,
    ),
  },
  {
    id: "word",
    title: "Word",
    brief: "The word 'ascii' set in heavy lowercase sans-serif letters, extruded into thick 3D type and lit from the upper left.",
    kind: "flat",
    tilt: [-0.28, -0.12],
    depth: 0.16,
    drawing: svg(
      `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0.3" stop-color="hsl(0 0% 92%)"/><stop offset="0.75" stop-color="hsl(0 0% 40%)"/></linearGradient>`,
      `<text x="712" y="610" text-anchor="middle" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="900" font-size="330" letter-spacing="-6" fill="url(#g)">ascii</text>`,
      1.2,
    ),
  },
  {
    id: "photo",
    title: "Photo cutout",
    brief: "A pear standing upright, photographed on a grey table and cut out onto the dark field: a round lower body, a narrower neck, a short dark stem leaning right, lit from the upper left.",
    kind: "photo",
    source: defaultPhoto() || GENERATED_PHOTO,
    tilt: [-0.25, -0.1],
  },
];

export function sceneById(id: string): Scene {
  const s = SCENES.find((x) => x.id === id);
  if (!s) throw new Error(`unknown scene "${id}". Scenes: ${SCENES.map((x) => x.id).join(", ")}`);
  return s;
}
