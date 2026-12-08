import { copyButtons, themeSwitch, topBar, writeClipboard } from "./theme.js";

const still = matchMedia("(prefers-reduced-motion: reduce)");
const site = await fetch("art/site.json").then((r) => r.json());
const arts = [...document.querySelectorAll("ascii-art")];

const theme = themeSwitch(document.getElementById("theme"), ["Dark", "Light"]);
const field = { orrery: null };
const paint = () => {
  const mode = theme.mode ? "light" : "dark";
  for (const a of arts) a.setAttribute("theme", a.id === "orreryArt" && field.orrery ? field.orrery : mode);
};
theme.on(() => {
  field.orrery = null;
  printSwitch.set(theme.mode);
  paint();
});
topBar();
copyButtons();

document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-prompt]");
  if (!b) return;
  const text = site.prompts[b.dataset.prompt] ?? "";
  b.textContent = (await writeClipboard(text)) ? "Copied" : "Copy blocked";
  b.dataset.done = "";
  clearTimeout(b._t);
  b._t = setTimeout(() => { b.textContent = b.dataset.label; delete b.dataset.done; }, 1600);
});

const near = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting && !e.target.getAttribute("src")) {
    e.target.setAttribute("src", e.target.dataset.src);
    near.unobserve(e.target);
  }
}, { rootMargin: "800px 0px" });
for (const a of arts) {
  a.style.setProperty("--ratio", a.dataset.ratio ?? "2");
  near.observe(a);
}

function segment(el, labels, start, onPick) {
  el.innerHTML = `<span class="knob"></span>` + labels.map((l, i) => `<button type="button" data-i="${i}">${l}</button>`).join("");
  const knob = el.querySelector(".knob"), buttons = [...el.querySelectorAll("button")];
  let at = start;
  const show = (instant) => {
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === at)));
    const b = buttons[at];
    if (instant) knob.style.transition = "none";
    knob.style.width = b.offsetWidth + "px";
    knob.style.transform = `translateX(${b.offsetLeft - 3}px)`;
    if (instant) requestAnimationFrame(() => (knob.style.transition = ""));
  };
  buttons.forEach((b, i) => b.addEventListener("click", () => { if (at !== i) { at = i; show(false); onPick(i); } }));
  document.fonts.ready.then(() => show(true));
  new ResizeObserver(() => show(true)).observe(el);
  show(true);
  return { set(i) { at = i; show(true); } };
}

const printSwitch = segment(document.getElementById("print"), ["Negative", "Print"], theme.mode, (i) => {
  field.orrery = i ? "light" : "dark";
  paint();
});
paint();

{
  const card = document.getElementById("orreryCard"), art = document.getElementById("orreryArt"), hint = document.getElementById("orreryHint");
  const { cols, rows } = site.orrery;
  const target = { u: 0.18, v: 0.14 }, light = { ...target };
  let shown = -1, idle = true, lastMove = 0, raf = 0, visible = false;
  const place = (e) => {
    const r = card.getBoundingClientRect();
    target.u = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    target.v = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    idle = false;
    lastMove = performance.now();
    hint.textContent = "Light follows your pointer";
    wake();
  };
  card.addEventListener("pointermove", place);
  card.addEventListener("pointerdown", place);
  card.addEventListener("pointerleave", () => { lastMove = performance.now(); });
  const step = (now) => {
    raf = 0;
    if (!idle && now - lastMove > 2600) idle = true;
    if (idle && !still.matches) {
      const a = now / 5200;
      target.u = 0.5 + 0.42 * Math.cos(a);
      target.v = 0.45 + 0.4 * Math.sin(a);
    }
    const k = still.matches ? 1 : 0.14;
    light.u += (target.u - light.u) * k;
    light.v += (target.v - light.v) * k;
    const frame = Math.round(light.v * (rows - 1)) * cols + Math.round(light.u * (cols - 1));
    if (frame !== shown) {
      shown = frame;
      art.setAttribute("frame", String(frame));
    }
    const settled = Math.abs(target.u - light.u) + Math.abs(target.v - light.v) < 0.002;
    if (visible && (!settled || (idle && !still.matches))) wake();
  };
  const wake = () => { if (!raf) raf = requestAnimationFrame(step); };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }).observe(card);
  still.addEventListener("change", wake);
  wake();
}

{
  const host = document.getElementById("compare"), range = document.getElementById("compareRange");
  const set = () => host.style.setProperty("--at", range.value + "%");
  range.addEventListener("input", set);
  set();
}

{
  const art = document.getElementById("dialsArt"), host = document.getElementById("dialsHost"), readout = document.getElementById("dialsReadout");
  const dials = site.dials, picked = dials.map((d) => d.values.length >> 1);
  const fmt = (d, v) => (d.key === "exposure" ? (v > 0 ? `+${v}` : String(v)) : String(v));
  host.innerHTML = dials.map((d, i) => `<div class="dial"><div class="dial-top"><b>${d.label}</b><span id="dv${i}"></span></div><div class="notches" role="group" aria-label="${d.label}">${d.values.map((v, k) => `<button type="button" data-d="${i}" data-k="${k}">${fmt(d, v)}</button>`).join("")}</div></div>`).join("");
  const show = () => {
    let frame = 0;
    dials.forEach((d, i) => { frame = frame * d.values.length + picked[i]; });
    art.setAttribute("frame", String(frame));
    host.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(picked[+b.dataset.d] === +b.dataset.k)));
    dials.forEach((d, i) => { document.getElementById(`dv${i}`).textContent = fmt(d, d.values[picked[i]]); });
    readout.textContent = `tone: { ${dials.map((d, i) => `${d.key}: ${d.values[picked[i]]}`).join(", ")} }`;
  };
  host.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-d]");
    if (!b) return;
    picked[+b.dataset.d] = +b.dataset.k;
    show();
  });
  show();
}

{
  const tabs = document.getElementById("outTabs"), card = document.getElementById("outCard"), file = document.getElementById("outFile");
  const mode = () => (theme.mode ? "light" : "dark");
  const text = {};
  const load = async (name) => (text[name] ??= await fetch(`art/${name}`).then((r) => r.text()));
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const ansiHtml = (src) => {
    let fg = null, out = "";
    for (const part of src.split(/(\x1b\[[0-9;]*m)/)) {
      const m = /^\x1b\[([0-9;]*)m$/.exec(part);
      if (m) {
        const codes = m[1].split(";");
        if (codes[0] === "0" || codes[0] === "") fg = null;
        else if (codes[0] === "38" && codes[1] === "5") {
          const n = +codes[2];
          const g = n >= 232 ? 8 + (n - 232) * 10 : 128;
          fg = `rgb(${g},${g},${g})`;
        }
        continue;
      }
      if (part) out += fg ? `<span style="color:${fg}">${esc(part)}</span>` : esc(part);
    }
    return out;
  };
  const OUT = [
    { id: "terminal", label: "Terminal", file: () => "dagger-dark.ansi.txt", async render() {
      return `<div class="term"><div class="term-bar"><i></i><i></i><i></i><span>node render.ts dagger.ts</span></div><pre>${ansiHtml(await load("dagger-dark.ansi.txt"))}</pre></div>`;
    } },
    { id: "readme", label: "README", file: () => `dagger-${mode()}.txt`, async render() {
      return `<div class="readme"><div class="readme-bar">README.md</div><pre>${esc(await load(`dagger-${mode()}.txt`))}</pre></div>`;
    } },
    { id: "svg", label: "SVG", file: () => "dagger.svg", async render() { return `<img src="art/dagger.svg" alt="The dagger as an SVG drawing" width="1024" height="491">`; } },
    { id: "png", label: "PNG", file: () => `dagger-${mode()}.png`, async render() { return `<img src="art/dagger-${mode()}.png" alt="The dagger as a PNG image">`; } },
    { id: "web", label: "<ascii-art>", file: () => "dagger.json + ascii-art.js", async render() {
      return `<div><ascii-art transparent src="art/dagger.json" theme="${mode()}" role="img" aria-label="The dagger played by the ascii-art tag"></ascii-art><p class="snippet">&lt;script type="module" src="ascii-art.js"&gt;&lt;/script&gt; &lt;ascii-art src="dagger.json"&gt;&lt;/ascii-art&gt;</p></div>`;
    } },
  ];
  let current = 0, turn = 0;
  tabs.innerHTML = OUT.map((o, i) => `<button type="button" role="tab" id="tab-${o.id}" aria-controls="outCard" data-i="${i}">${esc(o.label)}</button>`).join("");
  const show = async (i) => {
    current = i;
    const mine = ++turn;
    tabs.querySelectorAll("button").forEach((b, k) => { b.setAttribute("aria-selected", String(k === i)); b.tabIndex = k === i ? 0 : -1; });
    card.setAttribute("aria-labelledby", `tab-${OUT[i].id}`);
    try {
      const html = await OUT[i].render();
      if (mine !== turn) return;
      card.innerHTML = html;
      file.textContent = OUT[i].file();
    } catch {
      if (mine !== turn) return;
      card.innerHTML = `<p class="muted">This file did not load. <button class="btn sm" type="button" id="outRetry">Try again</button></p>`;
      card.querySelector("#outRetry").addEventListener("click", () => show(i));
    }
  };
  card.setAttribute("role", "tabpanel");
  tabs.addEventListener("click", (e) => { const b = e.target.closest("button[data-i]"); if (b) show(+b.dataset.i); });
  tabs.addEventListener("keydown", (e) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    const i = (current + d + OUT.length) % OUT.length;
    show(i).then(() => tabs.querySelectorAll("button")[i].focus());
  });
  theme.on(() => show(current));
  show(0);
}

{
  const links = [...document.querySelectorAll(".nav a")];
  const spy = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) links.forEach((a) => (a.getAttribute("href") === `#${e.target.id}` ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
  }, { rootMargin: "-45% 0px -50% 0px" });
  for (const a of links) { const s = document.querySelector(a.getAttribute("href")); if (s) spy.observe(s); }
}
