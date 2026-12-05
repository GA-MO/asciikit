import { MORE } from "./more.js";

const FIELD = { dark: "#1c1c1c", light: "#f7f7f7" };
const pct = (p) => `#${Math.round(Math.max(0, Math.min(100, p)) * 2.55).toString(16).padStart(2, "0").repeat(3)}`;
const INK = { dark: (l) => pct(28 + (64 * l) / 15), light: (l) => pct(60 - (34 * l) / 15) };
const CELL = [0.902, 1.125];
const MODES = ["dark", "light"];
const shape = (e) => (e.span === "big" ? " mx-big" : e.span === "wide" ? " mx-wide" : "");

const levelRules = MODES.map((m) => Array.from({ length: 16 }, (_, l) => `.mx-${m} .l${l.toString(16)}{color:${INK[m](l)}}`).join("")).join("");

const CSS = `
.mx{--mx-line:var(--line,#262626);--mx-text:var(--text,#ededed);--mx-mono:var(--mono,Menlo,Consolas,monospace);--mx-ease:var(--ease,cubic-bezier(.2,.7,.2,1));--mx-fade:.45s;--mx-cols:3;--mx-gap:8px;container-type:inline-size}
.mx *{box-sizing:border-box}
.mx-grid{display:grid;grid-template-columns:repeat(var(--mx-cols),minmax(0,1fr));grid-auto-rows:calc((100cqw - (var(--mx-cols) - 1) * var(--mx-gap)) / var(--mx-cols) / 1.425);grid-auto-flow:row dense;gap:var(--mx-gap);margin:0;padding:0;list-style:none}
.mx-tile{position:relative;margin:0;min-width:0;border-radius:8px;overflow:hidden;background:${FIELD.dark};box-shadow:inset 0 0 0 1px var(--mx-line);transition:background-color var(--mx-fade) var(--mx-ease),box-shadow .25s var(--mx-ease);outline:none}
:root[data-theme=light] .mx-tile{background:${FIELD.light}}
.mx-wide{grid-column:span 2}
.mx-big{grid-column:span 2;grid-row:span 2}
.mx-tile:focus-visible{box-shadow:inset 0 0 0 1px var(--mx-text)}
.mx-fit{position:absolute;inset:7%;container-type:size;display:grid}
.mx-wide .mx-fit{inset:7% 3.4%}
.mx-big .mx-fit{inset:3.5%}
.mx-layer{grid-area:1/1;display:grid;place-items:center;width:100%;height:100%;transition:opacity var(--mx-fade) var(--mx-ease)}
.mx-pre{margin:0;font-family:Menlo,Consolas,"DejaVu Sans Mono",monospace;letter-spacing:.3em;line-height:1.125;white-space:pre;user-select:none;font-size:min(calc(100cqw / (var(--c) * ${CELL[0]})),calc(100cqh / (var(--r) * ${CELL[1]})))}
.mx-pre i{font-style:normal}
${levelRules}
.mx-light{opacity:0}
:root[data-theme=light] .mx .mx-light{opacity:1}
:root[data-theme=light] .mx .mx-dark{opacity:0}
.mx-name{position:absolute;left:8px;bottom:8px;max-width:calc(100% - 16px);padding:4px 7px;border-radius:5px;font:500 11px/1.2 var(--mx-mono);letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;opacity:0;transform:translateY(3px);transition:opacity .2s var(--mx-ease),transform .2s var(--mx-ease),background-color var(--mx-fade) var(--mx-ease),color var(--mx-fade) var(--mx-ease);background:#262626;color:#a3a3a3}
:root[data-theme=light] .mx .mx-name{background:#e6e6e6;color:#555}
.mx-tile:hover .mx-name,.mx-tile:focus-visible .mx-name,.mx-tile[data-open] .mx-name{opacity:1;transform:none}
@media (max-width:600px){.mx{--mx-cols:2;--mx-gap:6px}.mx-big{grid-column:span 2;grid-row:span 2}.mx-tile{border-radius:6px}.mx-name{left:6px;bottom:6px;font-size:10.5px}}
@media (hover:none){.mx-tile{cursor:pointer}}
@media (prefers-reduced-motion:reduce){.mx{--mx-fade:.01ms}.mx-name{transition:none}}
`;

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function paint(side) {
  const levels = side.levels.split("\n");
  return side.text
    .split("\n")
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

function tile(entry) {
  const fig = document.createElement("li");
  fig.className = `mx-tile${shape(entry)}`;
  fig.tabIndex = 0;
  fig.dataset.id = entry.id;
  fig.setAttribute("aria-label", entry.title);
  const fit = document.createElement("div");
  fit.className = "mx-fit";
  fit.style.setProperty("--c", String(entry.crop[0]));
  fit.style.setProperty("--r", String(entry.crop[1]));
  for (const m of MODES) {
    const layer = document.createElement("div");
    layer.className = `mx-layer mx-${m}`;
    layer.setAttribute("aria-hidden", "true");
    const pre = document.createElement("pre");
    pre.className = "mx-pre";
    pre.innerHTML = paint(entry[m]);
    layer.append(pre);
    fit.append(layer);
  }
  const name = document.createElement("span");
  name.className = "mx-name";
  name.setAttribute("aria-hidden", "true");
  name.textContent = entry.title;
  fig.append(fit, name);
  return fig;
}

export function mountMore(el) {
  if (!document.getElementById("mx-style")) {
    const style = document.createElement("style");
    style.id = "mx-style";
    style.textContent = CSS;
    document.head.append(style);
  }
  const controller = new AbortController(), { signal } = controller;
  const section = document.createElement("div");
  section.className = "mx";
  const grid = document.createElement("ul");
  grid.className = "mx-grid";
  grid.setAttribute("aria-label", "More pictures drawn by the skill");
  grid.append(...MORE.map(tile));
  section.append(grid);
  grid.addEventListener("click", (e) => {
    const fig = e.target.closest(".mx-tile");
    if (!fig) return;
    const open = fig.hasAttribute("data-open");
    grid.querySelectorAll("[data-open]").forEach((f) => f.removeAttribute("data-open"));
    if (!open) fig.setAttribute("data-open", "");
  }, { signal });
  el.replaceChildren(section);
  return { destroy: () => { controller.abort(); section.remove(); } };
}
