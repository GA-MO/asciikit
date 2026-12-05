import { TILES, EXPORTS } from "./gallery.js";

const FIELD = { dark: "#1c1c1c", light: "#f7f7f7" };
const pct = (p) => `#${Math.round(Math.max(0, Math.min(100, p)) * 2.55).toString(16).padStart(2, "0").repeat(3)}`;
const INK = { dark: (l) => pct(28 + (64 * l) / 15), light: (l) => pct(60 - (34 * l) / 15) };
const MODES = ["dark", "light"];

const levelRules = MODES.map((m) => Array.from({ length: 16 }, (_, l) => `.agx-${m} .l${l.toString(16)}{color:${INK[m](l)}}`).join("")).join("");

const CSS = `
.agx{--agx-text:var(--text,#ededed);--agx-muted:var(--muted,#8f8f8f);--agx-line:var(--line,#262626);--agx-mono:var(--mono,Menlo,Consolas,monospace);--agx-sans:var(--sans,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif);--agx-ease:var(--ease,cubic-bezier(.2,.7,.2,1));--agx-field:${FIELD.dark};--agx-fade:.45s;color:var(--agx-text);font-family:var(--agx-sans)}
:root[data-theme=light] .agx{--agx-field:${FIELD.light}}
.agx *{box-sizing:border-box}
.agx-head{display:flex;justify-content:space-between;align-items:end;gap:12px 32px;flex-wrap:wrap;margin:0 0 28px}
.agx-head h2{margin:0;font-size:clamp(26px,3vw,40px);line-height:1.08;letter-spacing:-.03em;font-weight:600;text-wrap:balance}
.agx-head p{margin:0;max-width:30em;color:var(--agx-muted);font-size:15px;line-height:1.5;text-wrap:pretty}
.agx-head code{font-family:var(--agx-mono);font-size:.9em;color:var(--agx-text)}
.agx-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:clamp(400px,36vw,460px);grid-auto-flow:row dense;gap:12px}
.agx-tile{position:relative;margin:0;display:flex;flex-direction:column;min-width:0;border-radius:10px;overflow:hidden;background:var(--agx-field);box-shadow:inset 0 0 0 1px var(--agx-line);transition:background-color var(--agx-fade) var(--agx-ease),box-shadow .25s var(--agx-ease);outline:none;cursor:default}
.agx-tile:focus-visible{box-shadow:inset 0 0 0 1px var(--agx-text)}
.agx-strip{grid-column:1/-1}
.agx-tall{grid-row:span 2}
.agx-art{position:relative;flex:1;min-height:0;display:grid}
.agx-fit{grid-area:1/1;container-type:size;display:grid;place-items:center;margin:28px 28px 6px;min-height:0}
.agx-layer{grid-area:1/1;display:grid;place-items:center;width:100%;height:100%;transition:opacity var(--agx-fade) var(--agx-ease)}
.agx-pre{margin:0;font-family:Menlo,Consolas,"DejaVu Sans Mono",monospace;letter-spacing:.3em;line-height:1.125;white-space:pre;font-size:min(calc(100cqw / (var(--c) * .902)),calc(100cqh / (var(--r) * 1.125)));user-select:none}
.agx-pre i{font-style:normal}
${levelRules}
.agx-light{opacity:0}
:root[data-theme=light] .agx .agx-light{opacity:1}
:root[data-theme=light] .agx .agx-dark{opacity:0}
.agx-cap{position:relative;padding:8px 18px 14px;min-width:0}
.agx-row{display:flex;align-items:baseline;gap:12px}
.agx-row b{font:500 13.5px/1.35 var(--agx-sans);letter-spacing:-.005em}
.agx-ms{margin-left:auto;display:grid;font:11.5px/1.35 var(--agx-mono);color:var(--agx-muted);font-variant-numeric:tabular-nums;white-space:nowrap;text-align:right}
.agx-ms span,.agx-files ul{grid-area:1/1}
.agx-on-dark,.agx-on-light{transition:opacity var(--agx-fade) var(--agx-ease),visibility var(--agx-fade)}
.agx-on-light{opacity:0;visibility:hidden}
:root[data-theme=light] .agx .agx-on-light{opacity:1;visibility:visible}
:root[data-theme=light] .agx .agx-on-dark{opacity:0;visibility:hidden}
.agx-row .copy{margin-left:4px}
.agx-toggle{all:unset;position:absolute;top:12px;right:12px;z-index:1;cursor:pointer;font:500 11px/1 var(--agx-mono);color:var(--agx-muted);padding:6px 8px;border-radius:6px;background:color-mix(in srgb,var(--agx-field) 80%,transparent);box-shadow:inset 0 0 0 1px var(--agx-line);transition:color .2s,box-shadow .2s}
.agx-toggle:hover{color:var(--agx-text)}
.agx-toggle:focus-visible{box-shadow:inset 0 0 0 1px var(--agx-text)}
.agx-export .agx-art{grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:stretch}
.agx-export .agx-fit{grid-area:auto}
.agx-files{grid-area:auto;display:grid;align-content:center;min-width:0;padding:28px 40px 6px 8px;position:relative;z-index:1}
.agx-files>div{display:grid}
.agx-files ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px;max-width:420px}
.agx-files p{margin:10px 0 0 10px;font:12px/1.4 var(--agx-mono);color:var(--agx-muted)}
.agx-files a{display:grid;grid-template-columns:4.6em minmax(0,1fr) auto;gap:10px;align-items:baseline;padding:8px 10px;border-radius:6px;text-decoration:none;color:var(--agx-text);font:12.5px/1.3 var(--agx-mono);transition:background-color .2s}
.agx-files a:hover{background:color-mix(in srgb,var(--agx-text) 7%,transparent)}
.agx-files a:focus-visible{outline:1px solid var(--agx-text);outline-offset:-1px}
.agx-files span{color:var(--agx-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.agx-files em{font-style:normal;color:var(--agx-muted);font-variant-numeric:tabular-nums;text-align:right}
@media (max-width:960px){.agx-grid{grid-template-columns:minmax(0,1fr);grid-auto-rows:auto}.agx-tile{height:clamp(380px,62vw,460px)}.agx-tall{grid-row:auto;height:clamp(560px,120vw,760px)}.agx-export{height:auto}.agx-export .agx-fit{height:320px}}
@media (max-width:600px){.agx-grid{gap:10px}.agx-tile{height:400px}.agx-fit{margin:20px 18px 4px}.agx-export .agx-art{grid-template-columns:minmax(0,1fr)}.agx-export .agx-fit{height:260px}.agx-files{padding:8px 10px 4px}.agx-files p{margin-left:10px}}
@media (prefers-reduced-motion:reduce){.agx{--agx-fade:.01ms}}
`;

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function paint(side) {
  const lines = side.text.split("\n"), levels = side.levels.split("\n");
  return lines
    .map((line, r) => {
      const lv = levels[r] ?? "";
      let out = "", run = "", key = "";
      const flush = () => {
        if (run) out += key ? `<i class="l${key}">${esc(run)}</i>` : run;
        run = "";
      };
      [...line].forEach((ch, c) => {
        const k = ch === " " ? key : (lv[c] ?? "0");
        if (k !== key) {
          flush();
          key = k;
        }
        run += ch;
      });
      flush();
      return out;
    })
    .join("\n");
}

const seconds = (ms) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
const kb = (b) => (b < 1024 ? `${b} B` : `${(b / 1024).toFixed(1)} KB`);
const perMode = (f) => MODES.map((m) => `<span class="agx-on-${m}">${f(m)}</span>`).join("");

export function layers(tile) {
  const fit = document.createElement("div");
  fit.className = "agx-fit";
  fit.style.setProperty("--c", String(tile.crop[0]));
  fit.style.setProperty("--r", String(tile.crop[1]));
  const pres = {};
  for (const m of MODES) {
    const layer = document.createElement("div");
    layer.className = `agx-layer agx-${m}`;
    layer.setAttribute("aria-hidden", "true");
    const pre = document.createElement("pre");
    pre.className = "agx-pre";
    pre.innerHTML = paint(tile[m]);
    layer.append(pre);
    pres[m] = pre;
    fit.append(layer);
  }
  return { fit, pres };
}

function caption(tile) {
  const cap = document.createElement("figcaption");
  cap.className = "agx-cap";
  const extra = tile.frames ? `, then ${tile.frames.dark.length} frames` : "";
  cap.innerHTML = `<div class="agx-row"><b>${esc(tile.capability)}</b><button type="button" class="copy" data-copy="agx-prompt-${esc(tile.id)}" data-label="Copy prompt" aria-label="Copy the prompt the ${esc(tile.capability.toLowerCase())} tile was drawn from">Copy prompt</button><span class="agx-ms" title="draw time for this background${extra}">${perMode((m) => seconds(tile.ms[m]))}</span></div><span id="agx-prompt-${esc(tile.id)}" hidden>${esc(tile.prompt)}</span>`;
  return cap;
}

function player(tile, pres, art, signal) {
  const frames = Object.fromEntries(MODES.map((m) => [m, tile.frames[m].map(paint)]));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "agx-toggle";
  art.append(button);
  let visible = false, paused = false, i = 0, last = 0, raf = 0;
  const show = (k) => MODES.forEach((m) => (pres[m].innerHTML = frames[m][k]));
  const running = () => visible && !paused && !reduce.matches && !document.hidden;
  const label = () => {
    button.hidden = reduce.matches;
    button.textContent = paused ? "Play" : "Pause";
    button.setAttribute("aria-label", paused ? "Play the animation" : "Pause the animation");
  };
  const tick = (t) => {
    raf = 0;
    if (!running()) return;
    if (t - last >= 1000 / tile.frames.fps) {
      last = t;
      i = (i + 1) % frames.dark.length;
      show(i);
    }
    raf = requestAnimationFrame(tick);
  };
  const sync = () => {
    label();
    if (reduce.matches && i !== 0) show((i = 0));
    if (running() && !raf) raf = requestAnimationFrame(tick);
  };
  button.addEventListener("click", (e) => {
    e.stopPropagation();
    paused = !paused;
    sync();
  }, { signal });
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    sync();
  });
  io.observe(art);
  reduce.addEventListener("change", sync, { signal });
  document.addEventListener("visibilitychange", sync, { signal });
  signal.addEventListener("abort", () => {
    io.disconnect();
    cancelAnimationFrame(raf);
  });
  sync();
}

function files() {
  const box = document.createElement("div");
  box.className = "agx-files";
  const list = (m) => {
    const rows = EXPORTS.filter((e) => e.mode === m);
    const total = kb(rows.reduce((s, e) => s + e.bytes, 0));
    return `<ul class="agx-on-${m}" aria-label="Files for the ${m} background">${rows.map((e) => {
      const name = e.file.split("/").pop();
      const href = new URL(e.file, import.meta.url).href;
      const open = e.format === "HTML" || e.format === "SVG" ? `target="_blank" rel="noopener"` : `download="${esc(name)}"`;
      return `<li><a href="${esc(href)}" ${open} title="${esc(name)}"><b>${e.format}</b><span>${esc(name)}</span><em>${kb(e.bytes)}</em></a></li>`;
    }).join("")}<li><p>One render with <code>--bg ${m}</code>, ${rows.length} files, ${total}</p></li></ul>`;
  };
  box.innerHTML = `<div>${MODES.map(list).join("")}</div>`;
  return box;
}

export function galleryStyle() {
  if (document.getElementById("agx-style")) return;
  const style = document.createElement("style");
  style.id = "agx-style";
  style.textContent = CSS;
  document.head.append(style);
}

export function mountGallery(el) {
  galleryStyle();
  const controller = new AbortController(), { signal } = controller;
  const section = document.createElement("div");
  section.className = "agx";
  section.innerHTML = `<div class="agx-head"><h2>Every tile is the skill's own output.</h2><p>${TILES.length} scenes, each written by an agent from the prompt under it and drawn by the skill for each background. Copy a prompt to draw it yourself.</p></div>`;
  const grid = document.createElement("div");
  grid.className = "agx-grid";
  section.append(grid);

  for (const tile of TILES) {
    const fig = document.createElement("figure");
    fig.className = `agx-tile${tile.layout === "strip" ? " agx-strip" : tile.layout === "tall" ? " agx-tall" : ""}${tile.kind === "export" ? " agx-export" : ""}`;
    fig.dataset.id = tile.id;
    const art = document.createElement("div");
    art.className = "agx-art";
    const { fit, pres } = layers(tile);
    art.append(fit);
    if (tile.kind === "export") art.append(files());
    fig.append(art, caption(tile));
    if (tile.frames) player(tile, pres, art, signal);
    grid.append(fig);
  }

  el.replaceChildren(section);
  return { destroy: () => { controller.abort(); section.remove(); } };
}
