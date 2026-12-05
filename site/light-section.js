import { createAscii } from "./engine.js";
import { SATURN, POSE } from "./saturn.js";

const CSS = `
.lx-head{display:flex;justify-content:space-between;align-items:end;gap:12px 48px;flex-wrap:wrap;margin-bottom:32px}
.lx-head h2{margin:0}
.lx-head p{margin:0;max-width:34em;color:var(--muted);text-wrap:pretty}
.lx-head .eyebrow{margin-bottom:16px}
.lx-stage{position:relative;aspect-ratio:16/9;max-height:calc(100svh - 230px);width:100%;border:1px solid var(--line);border-radius:6px;overflow:hidden;background:#141414;touch-action:pan-y;transition:background-color .45s var(--ease),border-color .45s var(--ease)}
.lx-stage.print{background:#f2f2f2}
.lx-stage canvas{position:absolute;inset:0;width:100%;height:100%}
.lx-fine .lx-stage{cursor:none}
.lx-bulb{position:absolute;left:0;top:0;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;border:1px solid #ededed;pointer-events:none;opacity:0;transition:opacity .3s var(--ease),border-color .45s var(--ease)}
.lx-bulb::after{content:"";position:absolute;inset:-60px;border-radius:50%;background:radial-gradient(closest-side,rgb(237 237 237 / .09),transparent);transition:opacity .45s var(--ease)}
.lx-stage.on .lx-bulb{opacity:1}
.lx-stage.print .lx-bulb{border-color:#1c1c1c}
.lx-stage.print .lx-bulb::after{opacity:0}
.lx-bar{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-top:16px}
.lx-hint{margin:0;font:12px/1 var(--mono);color:var(--faint);display:flex;gap:10px;align-items:center;min-width:0}
.lx-hint i{flex:none;width:6px;height:6px;border-radius:50%;border:1px solid var(--faint);transition:background-color .3s var(--ease)}
.lx-hint.live i{background:var(--faint)}
@media (max-width:640px){
  .lx-head{margin-bottom:24px}
  .lx-stage{aspect-ratio:5/4}
}
`;

const rotX = ([x, y, z], t) => [x, y * Math.cos(t) - z * Math.sin(t), y * Math.sin(t) + z * Math.cos(t)];
const rotZ = ([x, y, z], t) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t), z];
const toWorld = (q) => rotZ(rotX(q, POSE.tilt), POSE.roll);
const project = ([x, y, z]) => [x / (z + 5) / 0.3, y / (z + 5) / 0.3];

const EXTENT = (() => {
  let u = 0, v = 0;
  for (let i = 0; i < 360; i++) {
    const a = (i / 360) * Math.PI * 2, r = POSE.rings.at(-1) * POSE.radius;
    for (const p of [toWorld([r * Math.cos(a), 0, r * Math.sin(a)]), toWorld([Math.cos(a) * POSE.radius, Math.sin(a) * POSE.radius * 0.9, 0])]) {
      const [pu, pv] = project(p);
      u = Math.max(u, Math.abs(pu));
      v = Math.max(v, Math.abs(pv));
    }
  }
  return [u, v];
})();

const GLOBE_UV = POSE.radius / 5 / 0.3;
const WRAP = 3.2, SWING = 2.05, DIST = 3.4, ELEV = [0.14, 0.9];
const RING_N = toWorld([0, 1, 0]).map((c, _, n) => (n[2] < 0 ? -c : c));
const STILL = [-3.1, -1.6, 0.2];
const ease = (k) => 1 - Math.pow(1 - k, 3);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function injectStyle() {
  if (document.getElementById("lx-style")) return;
  const s = document.createElement("style");
  s.id = "lx-style";
  s.textContent = CSS;
  document.head.append(s);
}

export function mountLightSection(host, { mode: startMode = "negative", query = new URLSearchParams(location.search), title = "One light, every shadow.", copy = "The skill’s light model, running live: a point light, soft shadows and the ring’s shadow across the globe, printed in ASCII every frame." } = {}) {
  injectStyle();
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const reduceQuery = matchMedia("(prefers-reduced-motion: reduce)");
  const reduced = () => query.get("motion") === "reduce" || reduceQuery.matches;
  host.classList.add("lx");
  host.classList.toggle("lx-fine", finePointer);
  host.innerHTML = `
    <div class="lx-head">
      <div><p class="eyebrow"><b>Light</b> Live, in your browser</p><h2>${title}</h2></div>
      <p>${copy}</p>
    </div>
    <div class="lx-stage" role="img" aria-label="A ringed planet drawn in shaded ASCII, lit by a light you move with your pointer or finger"><canvas></canvas><div class="lx-bulb"></div></div>
    <div class="lx-bar">
      <p class="lx-hint"><i></i><span></span></p>
      <div class="seg" role="group" aria-label="Print style"><span class="knob"></span><button type="button">Negative</button><button type="button">Print</button></div>
    </div>`;
  const stage = host.querySelector(".lx-stage"), canvas = stage.querySelector("canvas"), bulb = stage.querySelector(".lx-bulb");
  const hint = host.querySelector(".lx-hint"), seg = host.querySelector(".seg"), knob = seg.querySelector(".knob"), buttons = [...seg.querySelectorAll("button")];
  const eng = createAscii(canvas, { sdf: SATURN, bound: 3.0, steps: 140, sub: [3, 3] });

  const fixedT = query.get("t") ? Number(query.get("t")) : null;
  const fixedLight = query.get("light") ? query.get("light").split(",").map(Number) : null;
  const fixedAt = query.get("at") ? query.get("at").split(",").map(Number) : null;
  let stepT = null;
  const clock = () => stepT ?? fixedT ?? performance.now() / 1000;

  let size = [0, 0], zoom = 1;
  const fit = () => {
    const r = stage.getBoundingClientRect();
    if (!r.width || (r.width === size[0] && r.height === size[1])) return false;
    size = [r.width, r.height];
    const aspect = r.width / r.height;
    zoom = Math.min((aspect * (r.width < 600 ? 0.95 : 0.86)) / EXTENT[0], 0.8 / EXTENT[1]);
    eng.resize(r.width, r.height, Math.round(r.width / (r.width < 600 ? 5.4 : 9)));
    return true;
  };

  const toLight = ([gx, gy]) => {
    const r = Math.hypot(gx, gy), th = Math.min(r / WRAP, 1) * SWING, k = r > 1e-6 ? Math.sin(th) / r : 0;
    let dir = [gx * k, gy * k, -Math.cos(th)];
    const e = Math.asin(dot(dir, RING_N)), ec = Math.min(-ELEV[0], Math.max(-ELEV[1], e));
    if (ec !== e) {
      const flat = dir.map((c, i) => c - Math.sin(e) * RING_N[i]), len = Math.hypot(...flat);
      dir = flat.map((c, i) => (c / len) * Math.cos(ec) + Math.sin(ec) * RING_N[i]);
    }
    return dir.map((c) => c * DIST);
  };
  const fromPx = (x, y) => {
    const aspect = size[0] / size[1], u = ((x / size[0] * 2 - 1) * aspect - SHIFT[0]) / zoom, v = (1 - y / size[1] * 2 - SHIFT[1]) / zoom;
    return [u / GLOBE_UV, v / GLOBE_UV];
  };
  const SHIFT = [0.2, -0.12];
  const drift = (t) => {
    const a = 2.5 + t * 0.21, d = 1.85 + 0.75 * Math.sin(t * 0.13 + 0.4);
    return [d * Math.cos(a), d * Math.sin(a) * 0.7 - 0.35];
  };

  let source = { kind: "drift" }, light = STILL, primed = false, prevT = clock(), dirty = true;
  const goal = (t) => {
    if (fixedLight && source.kind === "drift") return fixedLight;
    if (fixedAt && source.kind === "drift") return toLight(fromPx(fixedAt[0] * size[0], fixedAt[1] * size[1]));
    if (source.kind === "pointer") return toLight(source.g);
    if (source.kind === "held" && performance.now() < source.until) return toLight(source.g);
    if (source.kind === "held") source = { kind: "drift" };
    return reduced() ? STILL : toLight(drift(t));
  };

  let mode = startMode === "print" || query.get("mode") === "print" ? 1 : 0, fade = { from: mode, to: mode, start: -1e9 };
  const modeValue = () => {
    const k = reduced() ? 1 : Math.min(1, (clock() * 1000 - fade.start) / 450);
    return fade.from + (fade.to - fade.from) * ease(k);
  };
  const paintToggle = (instant) => {
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === mode)));
    stage.classList.toggle("print", mode === 1);
    const b = buttons[mode];
    if (instant) knob.style.transition = "none";
    knob.style.width = b.offsetWidth + "px";
    knob.style.transform = `translateX(${b.offsetLeft - 3}px)`;
    if (instant) requestAnimationFrame(() => (knob.style.transition = ""));
  };
  buttons.forEach((b, i) => b.addEventListener("click", () => {
    if (mode === i) return;
    fade = { from: modeValue(), to: i, start: clock() * 1000 };
    mode = i;
    paintToggle(false);
    wake();
  }));
  document.fonts.ready.then(() => paintToggle(true));
  paintToggle(true);

  const local = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  let touchId = null;
  stage.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") {
      const [x, y] = local(e);
      source = { kind: "pointer", g: fromPx(x, y) };
      bulb.style.transform = `translate(${x}px,${y}px)`;
      stage.classList.add("on");
      wake();
    } else if (e.pointerId === touchId) {
      source = { kind: "pointer", g: fromPx(...local(e)) };
      wake();
    }
  });
  stage.addEventListener("pointerleave", (e) => {
    if (e.pointerType !== "mouse") return;
    source = { kind: "drift" };
    stage.classList.remove("on");
    wake();
  });
  stage.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    touchId = e.pointerId;
    source = { kind: "pointer", g: fromPx(...local(e)) };
    wake();
  });
  const release = (e) => {
    if (e.pointerId !== touchId) return;
    touchId = null;
    if (source.kind === "pointer") source = { kind: "held", g: source.g, until: performance.now() + 4000 };
    wake();
  };
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);

  const label = hint.lastElementChild;
  function frame() {
    if (!size[0]) return false;
    const still = reduced(), t = clock(), dt = Math.min(0.1, Math.max(0, t - prevT));
    prevT = t;
    const g = goal(t);
    const snap = still || fixedLight || fixedAt || !primed;
    const k = snap ? 1 : 1 - Math.exp(-dt * (source.kind === "pointer" ? 11 : 2.6));
    primed = true;
    light = light.map((v, i) => v + (g[i] - v) * k);
    const m = modeValue();
    eng.render({ light, shift: SHIFT, key: 0.8, ambient: 0.06, falloff: 3.3, fallPow: 1.5, spec: 0.1, specPow: 12, ao: 0.5, zoom, reach: 1, mode: m, blank: 0.03, gain: 1.3, darkBg: [20 / 255, 20 / 255, 20 / 255], darkInk: [0.22, 0.78], lightBg: [242 / 255, 242 / 255, 242 / 255], lightInk: [0.46, -0.4] });
    const live = source.kind === "pointer";
    hint.classList.toggle("live", live);
    const text = finePointer ? (live ? "The light follows your pointer" : "Move the light") : "Drag to move the light";
    if (label.textContent !== text) label.textContent = text;
    const settling = Math.abs(m - mode) > 1e-3 || light.some((v, i) => Math.abs(v - g[i]) > 1e-3);
    return !still || settling || source.kind === "held";
  }

  let visible = true, raf = 0;
  const loop = () => {
    raf = 0;
    if (!visible) return;
    const more = frame() || dirty;
    dirty = false;
    if (more) raf = requestAnimationFrame(loop);
  };
  function wake() {
    dirty = true;
    if (visible && !raf) raf = requestAnimationFrame(loop);
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }).observe(stage);
  new ResizeObserver(() => { if (fit()) { dirty = true; frame(); wake(); } }).observe(stage);
  reduceQuery.addEventListener("change", wake);
  fit();
  wake();

  return {
    at(t) { stepT = t; dirty = true; frame(); },
    get mode() { return mode ? "print" : "negative"; },
    get grid() { return eng.grid; },
    text: () => eng.text(mode ? "light" : "dark", 0.03),
    toWorld: (x, y) => toLight(fromPx(x, y)),
  };
}
