import { GL_SCENES, isGlSceneId, type GlSceneId } from "../14-webgl/gl-scenes.ts";
import { loadFlats } from "../14-webgl/renderer.ts";
import { readFields, showError } from "../14-webgl/stage.ts";
import { ANIMS, isAnimId, lightAt, pathAt, pointerLight, type AnimId, type Vec3 } from "./anims.ts";
import { createRenderer, gridAspect, type FrameState } from "./renderer.ts";
import { parseRigs } from "./rig.ts";
import { BGS, DEFAULT_TONE, TONE_KEYS, TONE_SPEC, isBg, type Bg, type Look, type Mode, type Tone, type ToneKey } from "./spec.ts";

function readLook(): Look {
  const raw: unknown = JSON.parse(document.getElementById("look")?.textContent ?? "null");
  const keys = ["gamma", "lightGamma", "black", "lift", "blank", "fgPow", "lineLit", "ambient", "contour"] as const;
  if (typeof raw !== "object" || raw === null || !("ramp" in raw) || typeof raw.ramp !== "string") throw new Error("the look embedded in this page is malformed; rebuild it with bun lab/19-tone/build.ts");
  const nums = new Map(Object.entries(raw));
  const num = (k: string) => {
    const v = nums.get(k);
    if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`the look embedded in this page has no number for ${k}; rebuild it`);
    return v;
  };
  const [gamma, lightGamma, black, lift, blank, fgPow, lineLit, ambient, contour] = keys.map(num);
  return { ramp: raw.ramp, gamma: gamma!, lightGamma: lightGamma!, black: black!, lift: lift!, blank: blank!, fgPow: fgPow!, lineLit: lineLit!, ambient: ambient!, contour: contour! };
}

function readQuery() {
  const q = new URLSearchParams(location.search);
  const pick = <T extends string>(name: string, fallback: T, ok: (s: string) => s is T, list: readonly string[]): T => {
    const v = q.get(name);
    if (v === null) return fallback;
    if (!ok(v)) throw new Error(`${name} must be one of ${list.join(", ")}, got "${v}".`);
    return v;
  };
  const scene = pick<GlSceneId>("scene", "torus", isGlSceneId, Object.keys(GL_SCENES));
  const anim = pick<AnimId>("anim", "orbit", isAnimId, Object.keys(ANIMS));
  const bg = pick<Bg>("bg", "auto", isBg, BGS);
  const colsRaw = q.get("cols");
  const cols = colsRaw === null ? 120 : Number(colsRaw);
  if (!Number.isInteger(cols) || cols < 16 || cols > 320) throw new Error(`cols must be a whole number from 16 to 320, got "${colsRaw}".`);
  const dprRaw = q.get("dpr");
  const dpr = dprRaw === null ? null : Number(dprRaw);
  if (dpr !== null && (!Number.isFinite(dpr) || dpr < 0.5 || dpr > 4)) throw new Error(`dpr must be a number from 0.5 to 4, got "${dprRaw}".`);
  const motion = q.get("motion");
  if (motion !== null && motion !== "reduce") throw new Error(`motion can only be "reduce", got "${motion}".`);
  return { scene, anim, bg, cols, dpr, forceReduce: motion === "reduce", embedded: q.has("embed") };
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1] ?? NaN;
const SLIDER_MAX: Partial<Record<ToneKey, number>> = { key: 3, contrast: 2 };
const fmt: Record<ToneKey, (v: number) => string> = {
  exposure: (v) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(v).toFixed(1)} EV`,
  contrast: (v) => `${v.toFixed(2)}×`,
  gamma: (v) => `${v.toFixed(2)}×`,
  ambient: (v) => v.toFixed(2),
  key: (v) => `${v.toFixed(2)}×`,
};

async function main() {
  const query = readQuery();
  const look = readLook();
  const canvas = document.querySelector("canvas");
  if (!canvas) throw new Error("the page has no canvas");
  canvas.style.aspectRatio = String(gridAspect(query.cols));
  const rigs = parseRigs(JSON.parse(document.getElementById("rigs")?.textContent ?? "null"));
  const renderer = createRenderer(canvas, query.cols, look, rigs, await loadFlats(readFields()));
  const dpr = () => query.dpr ?? window.devicePixelRatio;
  const fit = () => {
    const w = canvas.getBoundingClientRect().width;
    if (w > 0) renderer.resize(w, dpr());
  };
  fit();

  const state = { scene: query.scene, anim: query.anim, bg: query.bg, tone: { ...DEFAULT_TONE } };
  const DARK = "(prefers-color-scheme: dark)";
  const REDUCE = "(prefers-reduced-motion: reduce)";
  const reduced = () => query.forceReduce || matchMedia(REDUCE).matches;
  const mode = (): Mode => (state.bg === "auto" ? (matchMedia(DARK).matches ? "dark" : "light") : state.bg);
  let light01 = mode() === "light" ? 1 : 0;
  let clock = 0, last = performance.now(), frame = 0, onScreen = true, capturing = false;
  const base = (): Vec3 => [...rigs[state.scene].at];
  let follow = base(), aim = base();
  const times: number[] = [];

  const frameAt = (t: number): FrameState => ({ scene: state.scene, light: lightAt(state.anim, t, follow, rigs[state.scene].at), tone: state.tone, light01 });
  const still = () => ANIMS[state.anim].still;
  const draw = () => renderer.draw(frameAt(reduced() ? still() : clock));

  const describe = () => {
    canvas.setAttribute("aria-label", `${GL_SCENES[state.scene].title} in shaded ASCII on a ${mode()} background; ${ANIMS[state.anim].about}.`);
    const about = document.getElementById("about");
    if (about) about.textContent = reduced() ? `Reduced motion: a still of ${ANIMS[state.anim].label.toLowerCase()}.` : `${ANIMS[state.anim].about[0]!.toUpperCase()}${ANIMS[state.anim].about.slice(1)}.`;
    document.documentElement.dataset["theme"] = mode();
    canvas.style.touchAction = state.anim === "follow" ? "none" : "pan-y";
  };

  const settle = (dt: number) => {
    const target = mode() === "light" ? 1 : 0;
    light01 = reduced() ? target : light01 + Math.sign(target - light01) * Math.min(Math.abs(target - light01), dt / 0.32);
    const k = reduced() ? 1 : 1 - Math.exp(-dt * 7);
    follow = [follow[0] + (aim[0] - follow[0]) * k, follow[1] + (aim[1] - follow[1]) * k, follow[2] + (aim[2] - follow[2]) * k];
    return light01 === target && Math.hypot(aim[0] - follow[0], aim[1] - follow[1]) < 1e-3;
  };

  const tick = (now: number) => {
    frame = 0;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    times.push(now);
    if (capturing || !onScreen || document.visibilityState !== "visible") return;
    const settled = settle(dt);
    if (!reduced()) clock += dt;
    draw();
    if (!reduced() || !settled) frame = requestAnimationFrame(tick);
  };
  const wake = () => {
    describe();
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const form = document.querySelector("form");
  const syncUrl = () => {
    if (query.embedded || window.top !== window) return;
    const q = new URLSearchParams(location.search);
    q.set("scene", state.scene);
    q.set("anim", state.anim);
    q.set("bg", state.bg);
    history.replaceState(null, "", `?${q}`);
  };
  const radio = (name: string, value: string) => {
    const el = form?.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`);
    if (el) el.checked = true;
  };
  radio("scene", state.scene);
  radio("anim", state.anim);
  radio("bg", state.bg);
  for (const key of TONE_KEYS) {
    const input = form?.querySelector<HTMLInputElement>(`input[name="${key}"]`);
    const out = form?.querySelector<HTMLOutputElement>(`output[for="${key}"]`);
    if (!input || !out) throw new Error(`the page has no ${TONE_SPEC[key].label.toLowerCase()} slider; rebuild it with bun lab/19-tone/build.ts`);
    const spec = TONE_SPEC[key];
    input.min = String(spec.min);
    input.max = String(SLIDER_MAX[key] ?? spec.max);
    input.step = String(spec.step);
    input.value = String(spec.initial);
    out.value = fmt[key](spec.initial);
    input.addEventListener("input", () => {
      const v = Number(input.value);
      if (!Number.isFinite(v)) return;
      state.tone = { ...state.tone, [key]: v };
      out.value = fmt[key](v);
      wake();
    });
    input.addEventListener("dblclick", () => {
      input.value = String(spec.initial);
      input.dispatchEvent(new Event("input"));
    });
  }
  form?.addEventListener("change", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLInputElement) || t.type !== "radio") return;
    if (t.name === "scene" && isGlSceneId(t.value)) {
      state.scene = t.value;
      aim = follow = base();
    }
    if (t.name === "anim" && isAnimId(t.value)) {
      state.anim = t.value;
      clock = 0;
      aim = base();
    }
    if (t.name === "bg" && isBg(t.value)) state.bg = t.value;
    syncUrl();
    wake();
  });
  form?.addEventListener("submit", (e) => e.preventDefault());

  const pointAt = (x: number, y: number) => {
    if (state.anim !== "follow") return;
    const r = canvas.getBoundingClientRect();
    aim = pointerLight((x - r.left) / r.width, (y - r.top) / r.height);
    wake();
  };
  window.addEventListener("pointermove", (e) => pointAt(e.clientX, e.clientY), { passive: true });
  window.addEventListener("pointerdown", (e) => pointAt(e.clientX, e.clientY), { passive: true });
  document.documentElement.addEventListener("pointerleave", () => {
    aim = base();
    wake();
  });

  new ResizeObserver(() => {
    fit();
    draw();
  }).observe(canvas);
  new IntersectionObserver((es) => {
    onScreen = es.some((e) => e.isIntersecting);
    wake();
  }).observe(canvas);
  document.addEventListener("visibilitychange", wake);
  matchMedia(DARK).addEventListener("change", wake);
  matchMedia(REDUCE).addEventListener("change", wake);
  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => location.reload());

  describe();
  draw();
  wake();

  const capture = async (clip: string, seconds: number, fps: number) => {
    const count = Math.round(seconds * fps);
    const dt = 1 / fps;
    const r = canvas.getBoundingClientRect();
    const move = (t: number) => {
      const [x, y] = pathAt(t);
      window.dispatchEvent(new PointerEvent("pointermove", { clientX: r.left + x * r.width, clientY: r.top + y * r.height }));
    };
    capturing = true;
    if (state.anim === "follow")
      for (let i = 0; i < count; i++) {
        move(i * dt);
        settle(dt);
      }
    const changed: number[] = [];
    let first: Uint8Array = new Uint8Array(0), prev = first;
    const diff = (a: Uint8Array, b: Uint8Array) => {
      let n = 0;
      const ch = mode() === "light" ? 2 : 0;
      for (let i = 0; i < a.length; i += 4) if (a[i + ch] !== b[i + ch] || Math.abs(a[i + ch + 1]! - b[i + ch + 1]!) > 8) n++;
      return n;
    };
    const t0 = performance.now();
    capturing = true;
    for (let i = 0; i < count; i++) {
      const t = i * dt;
      if (state.anim === "follow") {
        move(t);
        settle(dt);
      }
      const s = frameAt(t);
      const cells = renderer.readout(s).slots;
      renderer.draw(s);
      if (i === 0) first = cells;
      else changed.push(diff(prev, cells));
      prev = cells;
      const png = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
      if (!png) throw new Error(`frame ${i} could not be read from the canvas`);
      const res = await fetch(`/frame?clip=${encodeURIComponent(clip)}&i=${i}`, { method: "POST", body: png });
      if (!res.ok) throw new Error(`saving frame ${i} failed: ${await res.text()}`);
    }
    changed.push(diff(prev, first));
    capturing = false;
    return { clip, frames: count, fps, canvas: [canvas.width, canvas.height], seconds: +((performance.now() - t0) / 1000).toFixed(1), cellsChangedPerFrame: changed };
  };

  Object.assign(window, {
    toneLab: {
      gpu: renderer.gpu,
      float: renderer.float,
      cols: renderer.cols,
      rows: renderer.rows,
      canvas: () => [canvas.width, canvas.height],
      set: (s: { scene?: GlSceneId; anim?: AnimId; bg?: Bg; tone?: Partial<Tone> }) => {
        Object.assign(state, { ...s, tone: { ...state.tone, ...s.tone } });
        if (s.anim) clock = 0;
        if (s.anim || s.scene) aim = follow = base();
        radio("scene", state.scene);
        radio("anim", state.anim);
        radio("bg", state.bg);
        light01 = mode() === "light" ? 1 : 0;
        draw();
        wake();
      },
      readout: (t: number | null) => renderer.readout(frameAt(t ?? still())),
      capture,
      frameTimes: async (seconds: number) => {
        times.length = 0;
        await new Promise((r) => setTimeout(r, seconds * 1000));
        const deltas = times.slice(1).map((t, i) => t - times[i]!);
        return { frames: deltas.length, medianMs: median(deltas), p95Ms: [...deltas].sort((a, b) => a - b)[Math.floor(deltas.length * 0.95)] ?? NaN, maxMs: Math.max(...deltas) };
      },
      bench: (n: number) => {
        renderer.finish();
        const ms: number[] = [];
        for (let i = 0; i < n; i++) {
          const t0 = performance.now();
          renderer.draw(frameAt(i / 60));
          renderer.finish();
          ms.push(performance.now() - t0);
        }
        return { frames: n, medianMs: median(ms), minMs: Math.min(...ms), maxMs: Math.max(...ms) };
      },
    },
  });
}

main().catch(showError);
