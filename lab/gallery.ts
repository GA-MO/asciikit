import { artCss, artPre, type Art } from "./core/art.ts";
import { loadavg } from "node:os";
import { join } from "node:path";
import { machineName, run } from "./core/platform.ts";
import { MONO } from "./core/frame.ts";
import { RUNS, WARMUPS, parseMeasured, type Measured, type Method, type Timed } from "./core/method.ts";
import { SCENES } from "./scenes.ts";
import { TYPED_SECONDS } from "./12-handtyped/method.ts";
import type { Exhibit } from "./core/exhibit.ts";
import { existsSync, readdirSync } from "node:fs";
import { VERDICTS, RECOMMENDED } from "./verdicts.ts";
import { computeFacts, fill } from "./facts.ts";

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;
const isMethod = (x: unknown): x is Method => isRecord(x) && typeof x["id"] === "string" && typeof x["title"] === "string" && Array.isArray(x["variants"]);
const isExhibit = (x: unknown): x is Exhibit => isRecord(x) && typeof x["id"] === "string" && typeof x["title"] === "string" && typeof x["verdict"] === "string" && typeof x["cards"] === "function";

const METHODS: Method[] = [];
const EXHIBITS: Exhibit[] = [];
async function load<T>(dir: string, file: string, key: string, guard: (x: unknown) => x is T): Promise<T | null> {
  const path = join(import.meta.dir, dir, file);
  if (!existsSync(path)) return null;
  const mod: unknown = await import(path);
  const value = isRecord(mod) ? mod[key] : undefined;
  if (!guard(value)) throw new Error(`${join(dir, file)} must export a valid ${key}`);
  return value;
}

for (const dir of readdirSync(import.meta.dir).filter((d) => /^\d\d-/.test(d)).sort()) {
  const m = await load(dir, "method.ts", "method", isMethod);
  if (m) METHODS.push(m);
  const e = await load(dir, "exhibit.ts", "exhibit", isExhibit);
  if (e) EXHIBITS.push(e);
}


const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fmt = (ms: number) => (ms < 10 ? ms.toFixed(1) : Math.round(ms).toString());
const caption = (timed: Timed, ms: number, sceneId: keyof typeof TYPED_SECONDS) =>
  timed === "typed" ? `typed in ${TYPED_SECONDS[sceneId]} s` : `${fmt(ms)} ms ${timed === "field" ? "field + mapper" : timed}`;
const isolated = async (script: string[], ids: string[]) => parseMeasured(await run([process.execPath, join(import.meta.dir, ...script), "--timings"], script.join(" ")), ids, script.join(" "));
const noisy: string[] = [];
const spread: Record<string, Measured> = {};
const checkSpread = (id: string, m: Measured) => {
  spread[id] = m;
  for (const [v, row] of Object.entries(m.median))
    for (const [s, med] of Object.entries(row)) {
      const lo = m.min[v]![s]!, hi = m.max[v]![s]!;
      if (med > 1.5 * lo && med > 1) noisy.push(`${id} ${v} ${s}: best ${lo} median ${med} max ${hi}`);
    }
};
const loadBefore = loadavg().map((x) => +x.toFixed(2));

const only = process.argv[2];
if (only && !METHODS.some((m) => m.id.startsWith(only))) throw new Error(`no method id starts with "${only}". Methods: ${METHODS.map((m) => m.id).join(", ")}`);
const timings: Record<string, Record<string, Record<string, number>>> = {};
const full: Record<string, number> = {};
const sections: string[] = [];
const recommended: string[] = [];
const anims: { cols: number; frames: [string, string][] }[] = [];
type Page = { num: string; title: string; html: string; first: string; count: number; animFrom: number; animTo: number };
const pages: Page[] = [];

const levels = (art: Art) => art.cells.map((c) => (c.ch.trim() === "" ? "z" : Math.max(0, Math.min(15, Math.round(c.fg * 15))).toString(16))).join("");
const text = (art: Art) => art.cells.map((c) => c.ch).join("");

for (const method of METHODS) {
  if (only && !method.id.startsWith(only)) continue;
  const animFrom = anims.length;
  const all = await isolated([method.id, "method.ts"], method.variants.map((v) => v.id));
  checkSpread(method.id, all);
  const measured = all.min;
  timings[method.id] = measured;
  const rows: string[] = [];
  const firstCards: string[] = [];
  for (const v of method.variants) {
    const cards: string[] = [];
    for (const scene of SCENES) {
      const art = await v.render(scene);
      const ms = measured[v.id]![scene.id]!;
      let attr = "";
      if (v.animate) {
        const arts = await v.animate(scene);
        attr = ` data-anim="${anims.length}"`;
        anims.push({ cols: art.cols, frames: arts.map((a): [string, string] => [text(a), levels(a)]) });
      }
      const card = (label: string, text: string) =>
        `<figure class="card" data-scene="${scene.id}"><div class="frame">${artPre(art, attr)}</div><figcaption><span class="scene">${esc(scene.title)}</span><span class="vlabel">${esc(label)}</span><span class="ms">${text}</span></figcaption></figure>`;
      cards.push(card(v.label, caption(v.timed ?? method.timed, ms, scene.id)));
      if (method.id === RECOMMENDED.method && v.id === RECOMMENDED.variant) {
        if ((v.timed ?? method.timed) !== "render") throw new Error(`the recommended variant ${method.id} ${v.id} must time the whole render`);
        full[scene.id] = ms;
        recommended.push(card(`${method.title} · ${v.label}`, `${fmt(ms)} ms full render`));
      }
      process.stderr.write(".");
    }
    rows.push(`<div class="variant"><h3>${esc(v.label)}</h3><div class="cards">${cards.join("")}</div></div>`);
    if (firstCards.length === 0) firstCards.push(cards[0]!.replace(/ data-anim="\d+"/, ""));
  }
  const num = method.id.split("-")[0]!;
  const html = `<section class="method" id="m${num}"><header><span class="num">${num}</span><h2>${esc(method.title)}</h2><p class="verdict">\u0000verdict:${method.id}\u0000</p></header><div class="variants">${rows.join("")}</div></section>`;
  sections.push(html);
  pages.push({ num, title: method.title, html, first: firstCards[0] ?? "", count: method.variants.length * SCENES.length, animFrom, animTo: anims.length });
}

for (const ex of EXHIBITS) {
  if (only) break;
  const num = ex.id.split("-")[0]!;
  const cards = (await ex.cards()).map(
    (c) =>
      `<figure class="card${c.wide ? " wide" : ""}" data-scene="${c.scene ?? "any"}"><div class="frame">${c.html}</div><figcaption><span class="scene">${esc(c.label)}</span><span class="vlabel">${esc(c.label)}</span><span class="ms">${esc(c.caption)}</span></figcaption></figure>`,
  );
  if (cards.length === 0) throw new Error(`${ex.id} has no cards`);
  const html = `<section class="method exhibit" id="m${num}"><header><span class="num">${num}</span><h2>${esc(ex.title)}</h2><p class="verdict">\u0000verdict-ex:${ex.id}\u0000</p></header><div class="cards">${cards.join("")}</div></section>`;
  sections.push(html);
  pages.push({ num, title: ex.title, html, first: cards[0]!, count: cards.length, animFrom: anims.length, animTo: anims.length });
  process.stderr.write("+");
}

const chips = [`<label><input type="radio" name="scene" id="scene-all" checked>All scenes</label>`]
  .concat(SCENES.map((s) => `<label><input type="radio" name="scene" id="scene-${s.id}">${esc(s.title)}</label>`))
  .join("");
const sizeChips = `<span class="sep"></span><label class="size"><input type="radio" name="size" id="size-l" checked>Large</label><label class="size"><input type="radio" name="size" id="size-s">Small</label>`;
const filterCss = SCENES.map((s) => `body:has(#scene-${s.id}:checked) .card:not([data-scene="${s.id}"]):not([data-scene="any"]){display:none}`).join("");

const css = `
:root{color-scheme:dark;--bg:#151515;--field:#1c1c1c;--line:#2a2a2a;--text:#e9e9e9;--muted:#8c8c8c;--faint:#5e5e5e}
*{box-sizing:border-box}
html{background:var(--bg);color:var(--text);font:14px/1.5 -apple-system,BlinkMacSystemFont,"Helvetica Neue",sans-serif;-webkit-font-smoothing:antialiased}
body{margin:0}
.top{max-width:1360px;margin:0 auto;padding:48px 24px 8px}
.top h1{margin:0;font-size:28px;font-weight:600;letter-spacing:-.02em}
.top p{margin:6px 0 0;color:var(--muted);max-width:68ch}
.bar{position:sticky;top:0;z-index:2;background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(12px);border-bottom:1px solid var(--line)}
.chips{max-width:1360px;margin:0 auto;padding:12px 24px;display:flex;gap:8px;overflow-x:auto;scrollbar-width:none}
.chips label{position:relative;flex:none;cursor:pointer;padding:6px 12px;border-radius:999px;border:1px solid var(--line);color:var(--muted);font-size:13px;transition:background .15s,color .15s,border-color .15s}
.chips label:hover{color:var(--text);border-color:#3a3a3a}
.chips input{position:absolute;opacity:0;pointer-events:none}
.chips label:has(input:checked){background:var(--text);color:#111;border-color:var(--text)}
.chips label:has(input:focus-visible){outline:2px solid var(--text);outline-offset:2px}
main{max-width:1360px;margin:0 auto;padding:8px 24px 96px}
.method{padding:40px 0 8px;border-bottom:1px solid var(--line)}
.method header{display:grid;grid-template-columns:auto 1fr;column-gap:12px;align-items:baseline;margin-bottom:16px}
.num{font:600 13px ${MONO};color:var(--faint)}
.method h2{margin:0;font-size:20px;font-weight:600;letter-spacing:-.01em}
.verdict{grid-column:2;margin:4px 0 0;color:var(--muted);max-width:80ch}
.variant{margin:0 0 24px}
.variant h3{margin:0 0 10px;font-size:13px;font-weight:500;color:var(--muted)}
.cards,.variants{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,560px),1fr));gap:12px}
body:has(#size-s:checked) :is(.cards,.variants){grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr))}
.sep{flex:none;width:1px;background:var(--line);margin:4px 4px}
.pick{margin:32px 0 0;padding:24px;border:1px solid #2f2f2f;border-radius:16px;background:linear-gradient(180deg,#1b1b1b,#161616)}
.pick header{display:block;margin-bottom:16px}
.pick .eyebrow{font-size:13px;font-weight:500;color:var(--muted)}
.pick h2{margin:4px 0 0;font-size:20px;font-weight:600}
.pick p{margin:6px 0 0;color:var(--muted);max-width:80ch}
body:not(:has(#scene-all:checked)) .pick .cards{display:grid}
.toc{display:flex;flex-wrap:wrap;gap:4px 16px;margin:20px 0 0;padding:0;list-style:none;font-size:13px}
.toc a{color:var(--muted);text-decoration:none}.toc a:hover{color:var(--text)}
.more{margin:12px 0 0;font-size:13px}.more a,.method h2 a,.top a{color:var(--text)}
.toc span{font:12px ${MONO};color:var(--faint);margin-right:6px}
.variants{display:block}
body:not(:has(#scene-all:checked)) .variants{display:grid}
body:not(:has(#scene-all:checked)) .variant,body:not(:has(#scene-all:checked)) .cards{display:contents}
body:not(:has(#scene-all:checked)) .variant h3{display:none}
.card{margin:0;background:var(--field);border:1px solid #232323;border-radius:12px;overflow:hidden}
.card .frame{container-type:inline-size;aspect-ratio:${"1.425"};display:grid;place-items:center;padding:6%;}
.card .frame>*{width:100%}
.card.wide{grid-column:1/-1}
.card .frame>:is(iframe,video,img){border:0;display:block;aspect-ratio:1.425;height:auto;background:var(--field)}
body:not(:has(#scene-all:checked)) .exhibit .cards{display:grid}
figcaption{display:flex;gap:8px;align-items:baseline;padding:10px 14px;border-top:1px solid #242424;font-size:12px;color:var(--muted)}
figcaption .scene,figcaption .vlabel{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
figcaption .vlabel{display:none}
body:not(:has(#scene-all:checked)) figcaption .scene{display:none}
body:not(:has(#scene-all:checked)) figcaption .vlabel{display:block}
figcaption .ms{font-variant-numeric:tabular-nums;color:var(--faint)}
@media (max-width:640px){.chips .sep,.chips .size{display:none}.top{padding:32px 16px 4px}.chips{padding:10px 16px}main{padding:0 16px 64px}.method{padding-top:28px}}
${filterCss}
${artCss()}`;

const fpsJson: unknown = await Bun.file(join(import.meta.dir, "11-animation", "fps-torus.json")).json();
const facts = only ? null : computeFacts({ recommendedFullRender: full, methods: timings }, fpsJson);
const intro = `Every way we tried to draw shaded ASCII, on the same seven scenes. Each card shows the best of ${RUNS} runs after ${WARMUPS} warm-ups, each method timed in its own Bun process on ${machineName()} (load average ${loadBefore[0]} when measured). “Render” is the whole picture from prepared inputs (Chrome rasters, Vision cutouts and the glyph table are built once and cached; their cold cost is in <code>lab/cold.json</code>). “Field + mapper” builds the field from a cached raster, then maps it. “Mapper” only turns an already rendered field into characters.`;
const pick = `<section class="pick"><header><div class="eyebrow">Recommended for the skill</div><h2>${esc(RECOMMENDED.title)}</h2><p>${esc(facts ? fill(RECOMMENDED.why, facts) : RECOMMENDED.why)}</p></header><div class="cards">${recommended.join("")}</div><ul class="toc">${[...METHODS, ...EXHIBITS].map((m) => `<li><a href="#m${m.id.split("-")[0]}"><span>${m.id.split("-")[0]}</span>${esc(m.title)}</a></li>`).join("")}</ul></section>`;
const animsIn = (from: number, to: number, step = 1) =>
  anims.slice(from, to).map((a, i) => `${from + i}:${JSON.stringify({ cols: a.cols, frames: a.frames.filter((_, k) => k % step === 0) })}`).join(",");

const page = (title: string, top: string, bar: boolean, body: string, anim: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><link rel="icon" href="data:,"><style>${css}</style>
<div class="top">${top}</div>
${bar ? `<div class="bar"><div class="chips">${chips}${sizeChips}</div></div>` : `<input type="radio" name="scene" id="scene-all" checked hidden><input type="radio" name="size" id="size-l" checked hidden>`}
<main>${body}</main>
<script>for(const k of new URLSearchParams(location.hash.slice(1)||location.search.slice(1)).entries()){const el=document.getElementById(k[0]+"-"+k[1]);if(el){el.checked=true;el.setAttribute("checked","")}}
document.addEventListener("change",()=>{const q=new URLSearchParams();for(const el of document.querySelectorAll(".chips input:checked")){const [k,...v]=el.id.split("-");q.set(k,v.join("-"))}history.replaceState(null,"","#"+q)});
const ANIM={${anim}};
const esc=s=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
function paint(pre,a,f){const [t,l]=a.frames[f];let out="";for(let r=0;r<t.length;r+=a.cols){let run="",key="";const flush=()=>{if(run){out+=key==="z"?run:'<i class="f'+parseInt(key,16)+'">'+esc(run)+"</i>";run=""}};for(let c=r;c<r+a.cols;c++){if(l[c]!==key){flush();key=l[c]}run+=t[c]}flush();out+=r+a.cols<t.length?"\\n":""}pre.innerHTML=out}
const live=new Set();const io=new IntersectionObserver(es=>es.forEach(e=>e.isIntersecting?live.add(e.target):live.delete(e.target)));
const pres=[...document.querySelectorAll("pre[data-anim]")].filter(p=>ANIM[+p.dataset.anim]);pres.forEach(p=>io.observe(p));
if(!matchMedia("(prefers-reduced-motion: reduce)").matches){let last=0,f=0;const tick=t=>{if(t-last>=1000/12){last=t;f++;for(const p of live){const a=ANIM[+p.dataset.anim];paint(p,a,f%a.frames.length)}}requestAnimationFrame(tick)};requestAnimationFrame(tick)}</script></html>`;

const verdicts = (html: string) =>
  html
    .replace(/\u0000verdict:([\w-]+)\u0000/g, (_, id: string) => {
      const text = VERDICTS[id] ?? METHODS.find((m) => m.id === id)?.verdict ?? "";
      return esc(facts ? fill(text, facts) : text);
    })
    .replace(/\u0000verdict-ex:([\w-]+)\u0000/g, (_, id: string) => esc(EXHIBITS.find((e) => e.id === id)?.verdict ?? ""));

const LITE_LIMIT = 500 * 1024;
const name = only ? `gallery-only-${only}.html` : "gallery.html";
const html = verdicts(page("asciikit · phase 1 lab", `<h1>asciikit lab</h1><p>${intro}</p><p>Too big for a phone viewer? Open <a href="gallery-lite.html">gallery-lite.html</a>: one card per method, each linking to its own page.</p>`, true, pick + sections.join(""), animsIn(0, anims.length)));
await Bun.write(join(import.meta.dir, name), html);
if (!only) {
  for (const p of pages) {
    const build = (step: number) => verdicts(page(`asciikit lab · ${p.num} ${p.title}`, `<h1>${p.num} ${esc(p.title)}</h1><p><a href="gallery-lite.html">All methods</a> · <a href="gallery.html#m${p.num}">Full gallery</a>${step > 1 ? ` · animations here keep every ${step === 2 ? "second" : `${step}th`} frame to stay small` : ""}</p>`, true, p.html, animsIn(p.animFrom, p.animTo, step)));
    let step = 1, one = build(step);
    while (Buffer.byteLength(one) > LITE_LIMIT && step < 6 && p.animTo > p.animFrom) one = build(++step);
    await Bun.write(join(import.meta.dir, `gallery-${p.num}.html`), one);
    if (Buffer.byteLength(one) > LITE_LIMIT) console.error(`gallery-${p.num}.html is ${(Buffer.byteLength(one) / 1024).toFixed(0)} KB, over the 500 KB a phone viewer opens`);
  }
  const liteRows = pages
    .map((p) => `<section class="method" id="m${p.num}"><header><span class="num">${p.num}</span><h2><a href="gallery-${p.num}.html">${esc(p.title)}</a></h2><p class="verdict">${(p.html.match(/<p class="verdict">([^<]*)<\/p>/) ?? [])[1] ?? ""}</p></header><div class="cards">${p.first.replace(/ autoplay/g, "").replace(/preload="auto"/g, 'preload="none"').replace(/<iframe (?![^>]*loading=)/g, '<iframe loading="lazy" ')}</div><p class="more"><a href="gallery-${p.num}.html">All ${p.count} cards</a></p></section>`)
    .join("");
  const lite = verdicts(page("asciikit lab · lite", `<h1>asciikit lab</h1><p>One card per method; each title opens that method's page with every variant and scene. The full gallery is <a href="gallery.html">gallery.html</a>.</p>`, false, pick + liteRows, ""));
  await Bun.write(join(import.meta.dir, "gallery-lite.html"), lite);
  if (Buffer.byteLength(lite) > LITE_LIMIT) throw new Error(`gallery-lite.html is ${(Buffer.byteLength(lite) / 1024).toFixed(0)} KB; it must stay under 500 KB so a phone viewer opens it`);
  console.error(`wrote lab/gallery-lite.html (${(Buffer.byteLength(lite) / 1024).toFixed(0)} KB) and ${pages.length} pages lab/gallery-<nn>.html`);
}
const machine = machineName();
if (!only) await Bun.write(join(import.meta.dir, "timings.json"), JSON.stringify({ machine, loadavgBefore: loadBefore, loadavgAfter: loadavg().map((x) => +x.toFixed(2)), warmups: WARMUPS, runs: RUNS, noisy, recommendedFullRender: full, methods: timings, spread }, null, 1) + "\n");
console.error(`\nwrote lab/${name} (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB)`);
if (loadBefore[0]! > 4) console.error(`the machine was busy (load average ${loadBefore[0]}); rerun on a quiet machine for numbers that match`);
if (noisy.length) console.error(`noisy timings (median over 1.5 times the best):\n${noisy.join("\n")}`);
