import { LIGHTS } from "./light.js";
import { galleryStyle, layers } from "../gallery/gallery-section.js";

const NAMES = { soft: "Soft and even", side: "Hard side light", top: "Overhead light", edge: "Edge light" };

const CSS = `
.lt-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.lt-grid .agx-tile{height:auto}
.lt-grid .agx-art{aspect-ratio:4/5;flex:none}
.lt-grid .agx-fit{margin:22px 18px 6px}
.lt-prompt{margin:8px 0 0;font:12.5px/1.5 var(--agx-sans);color:var(--agx-muted);display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden;text-wrap:pretty}
@media (max-width:1100px){.lt-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:560px){.lt-grid{grid-template-columns:minmax(0,1fr)}.lt-grid .agx-art{aspect-ratio:1/1}}
`;

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const nameOf = (id) => NAMES[id] ?? id[0].toUpperCase() + id.slice(1);

export function mountAskLight(el) {
  galleryStyle();
  if (!document.getElementById("lt-style")) {
    const style = document.createElement("style");
    style.id = "lt-style";
    style.textContent = CSS;
    document.head.append(style);
  }
  const section = document.createElement("div");
  section.className = "agx";
  section.innerHTML = `<div class="agx-head"><div><p class="eyebrow"><b>Ask for the light</b> No settings panel</p><h2>Say how it should be lit.</h2></div><p>Light, contrast and mood are part of the prompt. One subject, ${LIGHTS.length} sentences, ${LIGHTS.length} pictures: the skill picks the light and the tone from the words.</p></div>`;
  const grid = document.createElement("div");
  grid.className = "lt-grid";
  for (const item of LIGHTS) {
    const fig = document.createElement("figure");
    fig.className = "agx-tile";
    const art = document.createElement("div");
    art.className = "agx-art";
    art.append(layers(item).fit);
    const cap = document.createElement("figcaption");
    cap.className = "agx-cap";
    cap.innerHTML = `<div class="agx-row"><b>${esc(nameOf(item.id))}</b><button type="button" class="copy" data-copy="lt-prompt-${esc(item.id)}" data-label="Copy prompt" aria-label="Copy the ${esc(nameOf(item.id).toLowerCase())} prompt">Copy prompt</button></div><p class="lt-prompt" id="lt-prompt-${esc(item.id)}">${esc(item.prompt)}</p>`;
    fig.append(art, cap);
    grid.append(fig);
  }
  section.append(grid);
  el.replaceChildren(section);
}
