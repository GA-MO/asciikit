import { LOOKS, LOOK_IDS, MONO, cellWidth, type Look } from "./frame.ts";

export type Paint = "grey" | "accent" | "alpha";
export type Cell = { ch: string; fg: number; bg: number };
export type Art = { look: Look; paint: Paint; cols: number; rows: number; cells: Cell[] };

export const LEVELS = 16;
export const BLANK: Cell = { ch: " ", fg: 0, bg: 0 };

const level = (b: number) => Math.max(0, Math.min(LEVELS - 1, Math.round(b * (LEVELS - 1))));

export function makeArt(look: Look, cols: number, rows: number, at: (c: number, r: number) => Cell, paint: Paint = "grey"): Art {
  const cells: Cell[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push(at(c, r));
  return { look, paint, cols, rows, cells };
}

export const withPaint = (art: Art, paint: Paint): Art => ({ ...art, paint });

export function toText(art: Art): string {
  const lines: string[] = [];
  for (let r = 0; r < art.rows; r++) lines.push(art.cells.slice(r * art.cols, (r + 1) * art.cols).map((c) => c.ch).join("").trimEnd());
  return lines.join("\n");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function artBody(art: Art): string {
  const rows: string[] = [];
  for (let r = 0; r < art.rows; r++) {
    let out = "", run = "", key = "";
    const flush = () => {
      if (!run) return;
      out += key === "" ? run : `<i class="${key}">${esc(run)}</i>`;
      run = "";
    };
    for (let c = 0; c < art.cols; c++) {
      const cell = art.cells[r * art.cols + c]!;
      const blank = cell.ch.trim() === "" || cell.ch === "⠀";
      const k = [blank ? "" : `f${level(cell.fg)}`, cell.bg > 0 ? `b${level(cell.bg)}` : ""].filter(Boolean).join(" ");
      if (k !== key) {
        flush();
        key = k;
      }
      run += cell.ch;
    }
    flush();
    rows.push(out);
  }
  return rows.join("\n");
}

export function artPre(art: Art, extra = ""): string {
  return `<pre class="art p-${art.paint} l-${art.look}" style="--cols:${art.cols};--rows:${art.rows}"${extra}>${artBody(art)}</pre>`;
}

export const ACCENT_HUE = 68;

export function greyOf(b: number) {
  return Math.round(28 + b * 64);
}

export function artCss(): string {
  const rules: string[] = [];
  for (const look of LOOK_IDS)
    rules.push(`.l-${look}{--cw:${cellWidth(look)};--lh:${LOOKS[look].line};letter-spacing:${LOOKS[look].spacing}em;line-height:${LOOKS[look].line}}`);
  for (let i = 0; i < LEVELS; i++) {
    const b = i / (LEVELS - 1), g = greyOf(b);
    const t = Math.max(0, (b - 0.55) / 0.45);
    rules.push(`.p-grey .f${i}{color:hsl(0 0% ${g}%)}`);
    rules.push(`.p-accent .f${i}{color:oklch(${(0.3 + b * 0.62).toFixed(3)} ${(t * 0.16).toFixed(3)} ${ACCENT_HUE})}`);
    rules.push(`.p-alpha .f${i}{color:rgb(240 240 240 / ${(0.16 + b * 0.84).toFixed(3)})}`);
    rules.push(`.b${i}{background:hsl(0 0% ${g}%)}`);
  }
  return `.art{margin:0;font-family:${MONO};font-size:calc(100cqi / (var(--cols) * var(--cw)));white-space:pre;color:#888}.art i{font-style:normal}${rules.join("")}`;
}

export function artPage(art: Art, title: string): string {
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title><style>html,body{margin:0;background:#1c1c1c;min-height:100%}body{display:grid;place-items:center;min-height:100vh}.frame{container-type:inline-size;width:min(92vw,900px)}${artCss()}</style><div class="frame">${artPre(art)}</div>`;
}
