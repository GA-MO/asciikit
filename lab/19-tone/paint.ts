import { LEVELS, artBody, artCss, toText, type Art } from "../core/art.ts";
import { LOOKS, MONO, cellWidth, type Look } from "../core/frame.ts";
import { BLOCK_LOOK, blocksText, type Blocks, type Half } from "./blocks.ts";
import { FIELD_HEX, inkGrey, photoGrey, type Bg, type Mode } from "./spec.ts";

export type Picture = { kind: "glyphs"; dark: Art; light: Art } | { kind: "blocks"; blocks: Blocks };
export type Modes = readonly [Mode] | readonly ["dark", "light"];

export const modesOf = (bg: Bg): Modes => (bg === "auto" ? ["dark", "light"] : [bg]);

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const levelOf = (b: number) => Math.max(0, Math.min(LEVELS - 1, Math.round(b * (LEVELS - 1))));
const hex = (pct: number) => `#${Math.round((pct / 100) * 255).toString(16).padStart(2, "0").repeat(3)}`;
export const inkHex = (mode: Mode, level: number) => hex(inkGrey(mode, level / (LEVELS - 1)));
export const photoHex = (mode: Mode, level: number) => hex(photoGrey(mode, level / (LEVELS - 1)));

function lookOf(p: Picture): { look: Look; cols: number; rows: number } {
  if (p.kind === "blocks") return { look: BLOCK_LOOK, cols: p.blocks.cols, rows: p.blocks.rows };
  const { dark, light } = p;
  if (dark.cols !== light.cols || dark.rows !== light.rows || dark.look !== light.look) throw new Error(`the dark art is ${dark.cols}x${dark.rows} ${dark.look}, the light art is ${light.cols}x${light.rows} ${light.look}; both must match`);
  return { look: dark.look, cols: dark.cols, rows: dark.rows };
}

const byScheme = (modes: Modes, rule: (m: Mode) => string) => (modes.length === 1 ? rule(modes[0]) : `${rule("light")}@media (prefers-color-scheme:dark){${rule("dark")}}`);
const levels = (rule: (level: number) => string) => Array.from({ length: LEVELS }, (_, i) => rule(i)).join("");
const other = (m: Mode): Mode => (m === "dark" ? "light" : "dark");
const showOne = (modes: Modes, sel: (m: Mode) => string, shown: "block" | "inline") => (m: Mode) => (modes.length === 1 ? "" : `${m === "dark" ? `${sel(m)}{display:${shown}}` : ""}${sel(other(m))}{display:none}`);

export function modeCss(): string {
  const rules: string[] = [];
  for (const m of ["dark", "light"] as const) for (let i = 0; i < LEVELS; i++) rules.push(`.m-${m} .f${i}{color:${inkHex(m, i)}}`);
  return rules.join("");
}

export const blocksCss = (modes: Modes) => byScheme(modes, (m) => levels((i) => `.blk .t${i}{color:${photoHex(m, i)}}.blk .u${i}{background:${photoHex(m, i)}}`));

export function tonePre(art: Art, mode: Mode, extra = ""): string {
  return `<pre class="art l-${art.look} m-${mode}" style="--cols:${art.cols};--rows:${art.rows}"${extra}>${artBody(art)}</pre>`;
}

const blockKey = (top: Half, bottom: Half): [string, string] => {
  if (top !== null) return ["▀", bottom === null ? `t${levelOf(top)}` : `t${levelOf(top)} u${levelOf(bottom)}`];
  if (bottom !== null) return ["▄", `t${levelOf(bottom)}`];
  return [" ", ""];
};

export function blocksPre(b: Blocks): string {
  const rows: string[] = [];
  for (let r = 0; r < b.rows; r++) {
    let out = "", run = "", key = "";
    const flush = () => {
      if (run) out += key === "" ? run : `<i class="${key}">${run}</i>`;
      run = "";
    };
    for (let c = 0; c < b.cols; c++) {
      const [ch, k] = blockKey(b.top[r * b.cols + c] ?? null, b.bottom[r * b.cols + c] ?? null);
      if (k !== key) flush();
      key = k;
      run += ch;
    }
    flush();
    rows.push(out);
  }
  return `<pre class="art blk l-${BLOCK_LOOK}" style="--cols:${b.cols};--rows:${b.rows}">${rows.join("\n")}</pre>`;
}

export function pictureCss(p: Picture, modes: Modes): string {
  return `${artCss()}${p.kind === "blocks" ? blocksCss(modes) : modeCss()}`;
}

export function pictureBody(p: Picture, modes: Modes): string {
  return p.kind === "blocks" ? blocksPre(p.blocks) : modes.map((m) => tonePre(p[m], m)).join("");
}

export const pictureText = (p: Picture, mode: Mode): string => (p.kind === "blocks" ? blocksText(p.blocks) : toText(p[mode]));

export function pictureHtml(p: Picture, modes: Modes, title = "asciikit"): string {
  const { look, cols, rows } = lookOf(p);
  const ratio = (cols * cellWidth(look)) / (rows * LOOKS[look].line);
  const css = `:root{color-scheme:${modes.length === 2 ? "light dark" : modes[0]}}html,body{margin:0;height:100%}body{display:grid;place-items:center}.frame{container-type:inline-size;width:calc(0.96 * min(100vw, ${ratio.toFixed(4)} * 100vh))}${pictureCss(p, modes)}${byScheme(modes, (m) => `html{background:${FIELD_HEX[m]}}${p.kind === "glyphs" ? showOne(modes, (x) => `.frame>.m-${x}`, "block")(m) : ""}`)}`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${css}</style><div class="frame">${pictureBody(p, modes)}</div></html>\n`;
}

function svgRows(art: Art, mode: Mode, lh: number, base: number, w: number): string {
  const rows: string[] = [];
  for (let r = 0; r < art.rows; r++) {
    let body = "", run = "", key = -1;
    const flush = () => {
      if (run) body += key < 0 ? run : `<tspan class="${mode[0]}${key}">${esc(run)}</tspan>`;
      run = "";
    };
    for (const cell of art.cells.slice(r * art.cols, (r + 1) * art.cols)) {
      const k = cell.ch.trim() === "" ? key : levelOf(cell.fg);
      if (k !== key) flush();
      key = k;
      run += cell.ch;
    }
    flush();
    if (body.trim()) rows.push(`<text y="${+(r * lh + base).toFixed(2)}" textLength="${w}">${body}</text>`);
  }
  return rows.join("\n");
}

const SEAM = 0.2;

function blockRects(b: Blocks, cw: number, lh: number): string {
  const rects: string[] = [];
  const round = (x: number) => +x.toFixed(3);
  for (let r = 0; r < b.rows; r++)
    for (const [halves, dy] of [[b.top, 0], [b.bottom, lh / 2]] as const) {
      let c = 0;
      while (c < b.cols) {
        const v = halves[r * b.cols + c] ?? null;
        if (v === null) {
          c++;
          continue;
        }
        const level = levelOf(v);
        const same = (x: Half | undefined) => x !== null && x !== undefined && levelOf(x) === level;
        let end = c + 1;
        while (end < b.cols && same(halves[r * b.cols + end])) end++;
        rects.push(`<rect class="v${level}" x="${round(c * cw)}" y="${round(r * lh + dy)}" width="${round((end - c) * cw + SEAM)}" height="${round(lh / 2 + SEAM)}"/>`);
        c = end;
      }
    }
  return rects.join("\n");
}

export function pictureSvg(p: Picture, modes: Modes): string {
  const { look, cols, rows } = lookOf(p);
  const fs = 10, cw = cellWidth(look) * fs, lh = LOOKS[look].line * fs;
  const w = +(cols * cw).toFixed(2), h = +(rows * lh).toFixed(2), base = (lh - 1.164 * fs) / 2 + 0.928 * fs;
  const field = (show: (m: Mode) => string) => byScheme(modes, (m) => `.field{fill:${FIELD_HEX[m]}}${show(m)}`);
  const [css, groups] =
    p.kind === "blocks"
      ? [`${byScheme(modes, (m) => levels((i) => `.v${i}{fill:${photoHex(m, i)}}`))}${field(() => "")}`, `<g>\n${blockRects(p.blocks, cw, lh)}\n</g>`]
      : [
          `text{font-family:${MONO.replace(/"/g, "'")};font-size:${fs}px;white-space:pre}${modes.map((m) => levels((i) => `.${m[0]}${i}{fill:${inkHex(m, i)}}`)).join("")}${field(showOne(modes, (m) => `.g-${m}`, "inline"))}`,
          modes.map((m) => `<g class="g-${m}" xml:space="preserve">\n${svgRows(p[m], m, lh, base, w)}\n</g>`).join("\n"),
        ];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="1024" height="${Math.round((1024 * h) / w)}"><style>${css}</style><rect class="field" width="${w}" height="${h}"/>\n${groups}\n</svg>\n`;
}
