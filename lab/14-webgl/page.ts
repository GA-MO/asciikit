import { LIGHT } from "../core/frame.ts";
import { GL_SCENES, GL_SCENE_IDS, type GlSceneId } from "./gl-scenes.ts";
import { mountStage, readParams, showError } from "./stage.ts";

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1] ?? NaN;

function picker(current: GlSceneId, query: URLSearchParams) {
  if (window.top !== window) return;
  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", "Scenes");
  for (const id of GL_SCENE_IDS) {
    const a = document.createElement("a");
    const q = new URLSearchParams(query);
    q.set("scene", id);
    a.href = `?${q}`;
    a.textContent = GL_SCENES[id].title;
    if (id === current) a.setAttribute("aria-current", "page");
    nav.append(a);
  }
  document.body.append(nav);
}

async function main() {
  const { scene, cols, dpr, forceReduce, query } = readParams("torus", 120);
  const canvas = document.querySelector("canvas");
  if (!canvas) throw new Error("the page has no canvas");
  canvas.setAttribute("aria-label", `${GL_SCENES[scene].title} drawn in shaded ASCII characters, turning slowly. Move the pointer to move the light.`);
  const stage = await mountStage(canvas, cols, dpr, forceReduce);
  picker(scene, query);

  const spinAt = (t: number) => (stage.reducedMotion() ? 0 : GL_SCENES[scene].motion === "turn" ? t * 0.5 : 0.45 * Math.sin(t * 0.6));
  let clock = 0, last = performance.now(), frame = 0, held: number | null = null;
  const times: number[] = [];

  const draw = (dt: number) => {
    const light = stage.light(dt);
    stage.renderer.draw({ a: scene, b: scene, mix: 0, spin: held ?? spinAt(clock), light: held === null ? light.at : [...LIGHT], reveal: null });
    return light.settled;
  };

  const tick = (now: number) => {
    frame = 0;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    times.push(now);
    if (!stage.visible()) return;
    const still = stage.reducedMotion() || held !== null;
    if (!still) clock += dt;
    const settled = draw(dt);
    if (!still || !settled) frame = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };
  stage.onChange(wake);
  draw(0);
  wake();

  Object.assign(window, {
    asciikit: {
      gpu: stage.renderer.gpu,
      cols: stage.renderer.cols,
      rows: stage.renderer.rows,
      canvas: () => [canvas.width, canvas.height],
      pose: (spin: number | null) => {
        held = spin;
        draw(0);
        wake();
      },
      text: () => stage.renderer.text(),
      frameTimes: async (seconds: number) => {
        times.length = 0;
        await new Promise((r) => setTimeout(r, seconds * 1000));
        const deltas = times.slice(1).map((t, i) => t - times[i]!);
        return { frames: deltas.length, medianMs: median(deltas), p95Ms: [...deltas].sort((a, b) => a - b)[Math.floor(deltas.length * 0.95)] ?? NaN };
      },
      bench: (n: number) => {
        stage.renderer.finish();
        const ms: number[] = [];
        for (let i = 0; i < n; i++) {
          const t0 = performance.now();
          stage.renderer.draw({ a: scene, b: scene, mix: 0, spin: i * 0.05, light: [...LIGHT], reveal: null });
          stage.renderer.finish();
          ms.push(performance.now() - t0);
        }
        return { frames: n, medianMs: median(ms), minMs: Math.min(...ms), maxMs: Math.max(...ms) };
      },
    },
  });
}

main().catch(showError);
