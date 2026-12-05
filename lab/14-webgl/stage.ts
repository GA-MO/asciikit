import { LIGHT } from "../core/frame.ts";
import { isGlSceneId, type FlatFields, type GlSceneId } from "./gl-scenes.ts";
import { createRenderer, gridAspect, loadFlats, type Renderer, type Vec3 } from "./renderer.ts";

export type Stage = {
  renderer: Renderer;
  canvas: HTMLCanvasElement;
  light: (dt: number) => { at: Vec3; settled: boolean };
  visible: () => boolean;
  reducedMotion: () => boolean;
  onChange: (fn: () => void) => void;
};

function isFlatFields(x: unknown): x is FlatFields {
  if (typeof x !== "object" || x === null) return false;
  return Object.values(x).every(
    (v: unknown) =>
      typeof v === "object" && v !== null && "w" in v && "h" in v && "tilt" in v && "depth" in v && "data" in v &&
      typeof v.w === "number" && typeof v.h === "number" && Array.isArray(v.tilt) && v.tilt.length === 2 && typeof v.depth === "number" && typeof v.data === "string",
  );
}

export function readFields(): FlatFields {
  const el = document.getElementById("fields");
  if (!el?.textContent) return {};
  const raw: unknown = JSON.parse(el.textContent);
  if (!isFlatFields(raw)) throw new Error("the distance fields embedded in this page are malformed; rebuild it with build.ts");
  return raw;
}

export function readParams(fallbackScene: GlSceneId, fallbackCols: number) {
  const q = new URLSearchParams(location.search);
  const scene = q.get("scene") ?? fallbackScene;
  if (!isGlSceneId(scene)) throw new Error(`There is no scene "${scene}". Try torus, sphere, cube, heart, logo or word.`);
  const colsRaw = q.get("cols");
  const cols = colsRaw === null ? fallbackCols : Number(colsRaw);
  if (!Number.isInteger(cols) || cols < 16 || cols > 320) throw new Error(`cols must be a whole number from 16 to 320, got "${colsRaw}".`);
  const dprRaw = q.get("dpr");
  const dpr = dprRaw === null ? null : Number(dprRaw);
  if (dpr !== null && (!Number.isFinite(dpr) || dpr < 0.5 || dpr > 4)) throw new Error(`dpr must be a number from 0.5 to 4, got "${dprRaw}".`);
  const motion = q.get("motion");
  if (motion !== null && motion !== "reduce") throw new Error(`motion can only be "reduce", got "${motion}".`);
  return { scene, cols, dpr, forceReduce: motion === "reduce", query: q };
}

export function showError(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  const p = document.createElement("p");
  p.className = "error";
  p.textContent = msg;
  document.body.append(p);
  console.error(e);
}

export async function mountStage(canvas: HTMLCanvasElement, cols: number, dpr: number | null, forceReduce: boolean): Promise<Stage> {
  canvas.style.aspectRatio = String(gridAspect(cols));
  const flats = await loadFlats(readFields());
  const renderer = createRenderer(canvas, cols, flats);

  const listeners: (() => void)[] = [];
  const changed = () => listeners.forEach((fn) => fn());

  const fit = () => {
    const w = canvas.getBoundingClientRect().width;
    if (w > 0) renderer.resize(w, dpr ?? window.devicePixelRatio);
  };
  fit();
  new ResizeObserver(() => {
    fit();
    changed();
  }).observe(canvas);

  const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
  motionQuery.addEventListener("change", changed);

  let onScreen = true;
  new IntersectionObserver((es) => {
    onScreen = es.some((e) => e.isIntersecting);
    changed();
  }).observe(canvas);
  document.addEventListener("visibilitychange", changed);

  let target: Vec3 = [...LIGHT];
  const light: Vec3 = [...LIGHT];
  const aim = (x: number, y: number) => {
    const r = canvas.getBoundingClientRect();
    const nx = ((x - r.left) / r.width) * 2 - 1, ny = ((y - r.top) / r.height) * 2 - 1;
    target = [Math.max(-1.4, Math.min(1.4, nx)) * 4.2, -Math.max(-1.4, Math.min(1.4, ny)) * 3.6, LIGHT[2]];
    changed();
  };
  window.addEventListener("pointermove", (e) => aim(e.clientX, e.clientY), { passive: true });
  window.addEventListener("pointerdown", (e) => aim(e.clientX, e.clientY), { passive: true });
  document.documentElement.addEventListener("pointerleave", () => {
    target = [...LIGHT];
    changed();
  });

  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => location.reload());

  return {
    renderer,
    canvas,
    light: (dt) => {
      const k = 1 - Math.exp(-dt * 7);
      for (let i = 0; i < 3; i++) light[i] = light[i]! + (target[i]! - light[i]!) * k;
      return { at: [light[0], light[1], light[2]], settled: Math.hypot(target[0] - light[0], target[1] - light[1]) < 1e-3 };
    },
    visible: () => onScreen && document.visibilityState === "visible",
    reducedMotion: () => forceReduce || motionQuery.matches,
    onChange: (fn) => listeners.push(fn),
  };
}
