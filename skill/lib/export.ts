import { BITMAPS, GLYPH_H, GLYPH_W } from "./bitmap.ts";
import { BLANK, CLIP_LEVELS, CLIP_LIMITS, ansiGrey, type Clip, type ClipFrame, type ClipLayer } from "./clip.ts";
import type { Picture } from "./draw.ts";
import type { Blocks, Half } from "./photo.ts";
import { encodePng } from "./png.ts";
import { LOOKS, cellWidth, type LookId } from "./raymarch.ts";
import { FIELD, LEVELS, MODES, inkHex, levelOf, photoHex, type Mode } from "./tone.ts";

export const BGS = ["dark", "light", "auto"] as const;
export type Bg = (typeof BGS)[number];
export const isBg = (x: unknown): x is Bg => BGS.some((b) => b === x);
export const modesOf = (bg: Bg): readonly Mode[] => (bg === "auto" ? MODES : [bg]);

export const MONO = `Menlo, Consolas, "DejaVu Sans Mono", "Liberation Mono", monospace`;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const lookOf = (p: Picture): LookId => (p.kind === "blocks" ? "blocks" : "glyphs");
const sizeOf = (p: Picture) => (p.kind === "blocks" ? p.blocks : p.modes.dark);

type Run = { text: string; key: string };

function runs<T>(items: T[], ch: (x: T) => string, key: (x: T) => string, blankJoins: boolean): Run[] {
  const out: Run[] = [];
  for (const x of items) {
    const c = ch(x), k = c === " " && blankJoins ? (out.at(-1)?.key ?? "") : key(x), last = out.at(-1);
    if (last && last.key === k) last.text += c;
    else out.push({ text: c, key: k });
  }
  return out;
}

const blockChar = (top: Half, bottom: Half) => (top !== null ? (bottom !== null ? "█" : "▀") : bottom !== null ? "▄" : " ");

function rowsOf<T>(p: { cols: number; rows: number }, at: (i: number) => T): T[][] {
  return Array.from({ length: p.rows }, (_, r) => Array.from({ length: p.cols }, (_, c) => at(r * p.cols + c)));
}

const halfChar = (top: Half, bottom: Half) => (top !== null ? "▀" : bottom !== null ? "▄" : " ");

export function toText(p: Picture, mode: Mode): string {
  const lines =
    p.kind === "blocks"
      ? rowsOf(p.blocks, (i) => blockChar(p.blocks.top[i] ?? null, p.blocks.bottom[i] ?? null))
      : rowsOf(p.modes[mode], (i) => p.modes[mode].cells[i]?.ch ?? " ");
  return `${lines.map((l) => l.join("").trimEnd()).join("\n").replace(/^\n+/, "").trimEnd()}\n`;
}


export function toAnsi(p: Picture, mode: Mode): string {
  const lines: string[] = [];
  if (p.kind === "blocks") {
    const b = p.blocks;
    for (const row of rowsOf(b, (i) => [b.top[i] ?? null, b.bottom[i] ?? null] as const)) {
      let line = "";
      for (const [top, bottom] of row) {
        const grey = (h: number) => ansiGrey(photoHex(mode, levelOf(h)));
        if (top !== null) line += `\x1b[38;5;${grey(top)}m${bottom === null ? "\x1b[49m" : `\x1b[48;5;${grey(bottom)}m`}▀`;
        else if (bottom !== null) line += `\x1b[49;38;5;${grey(bottom)}m▄`;
        else line += "\x1b[0m ";
      }
      lines.push(`${line}\x1b[0m`);
    }
  } else {
    const g = p.modes[mode];
    for (const row of rowsOf(g, (i) => g.cells[i] ?? null)) {
      let line = "", last = -1;
      for (const cell of row) {
        if (!cell) {
          line += " ";
          continue;
        }
        const code = ansiGrey(inkHex(mode, levelOf(cell.level)));
        if (code !== last) line += `\x1b[38;5;${code}m`;
        last = code;
        line += cell.ch;
      }
      lines.push(`${line.replace(/ +$/, "")}\x1b[0m`);
    }
  }
  return `${lines.join("\n")}\n`;
}

const byScheme = (modes: readonly Mode[], rule: (m: Mode) => string) => (modes.length === 1 ? rule(modes[0]!) : `${rule("light")}@media (prefers-color-scheme:dark){${rule("dark")}}`);
const levels = (rule: (level: number) => string) => Array.from({ length: LEVELS }, (_, i) => rule(i)).join("");

function glyphRows(p: Extract<Picture, { kind: "glyphs" }>, mode: Mode, wrap: (run: Run) => string): string[] {
  const g = p.modes[mode];
  return rowsOf(g, (i) => g.cells[i] ?? null).map((row) => runs(row, (c) => c?.ch ?? " ", (c) => (c ? `${mode[0]}${levelOf(c.level)}` : ""), true).map(wrap).join(""));
}

function blockRows(b: Blocks): string[] {
  return rowsOf(b, (i) => [b.top[i] ?? null, b.bottom[i] ?? null] as const).map((row) =>
    runs(row, ([t, u]) => halfChar(t, u), ([t, u]) => (t !== null ? `t${levelOf(t)}${u === null ? "" : ` u${levelOf(u)}`}` : u !== null ? `t${levelOf(u)}` : ""), false)
      .map((r) => (r.key ? `<i class="${r.key}">${r.text}</i>` : r.text))
      .join(""),
  );
}

export function toHtml(p: Picture, bg: Bg, title: string): string {
  const modes = modesOf(bg), look = lookOf(p), { cols, rows } = sizeOf(p), l = LOOKS[look];
  const ratio = (cols * cellWidth(look)) / (rows * l.line);
  const art = `pre{margin:0;font-family:${MONO};font-size:calc(100cqi / ${(cols * cellWidth(look)).toFixed(3)});letter-spacing:${l.spacing}em;line-height:${l.line};white-space:pre}pre i{font-style:normal}`;
  const colours =
    p.kind === "blocks"
      ? byScheme(modes, (m) => `html{background:${FIELD[m]}}${levels((i) => `.t${i}{color:${photoHex(m, i)}}.u${i}{background:${photoHex(m, i)}}`)}`)
      : `${modes.map((m) => levels((i) => `.${m[0]}${i}{color:${inkHex(m, i)}}`)).join("")}${byScheme(modes, (m) => `html{background:${FIELD[m]}}${modes.length > 1 ? `.m-${m}{display:block}.m-${m === "dark" ? "light" : "dark"}{display:none}` : ""}`)}`;
  const body =
    p.kind === "blocks"
      ? `<pre>${blockRows(p.blocks).join("\n")}</pre>`
      : modes.map((m) => `<pre class="m-${m}">${glyphRows(p, m, (r) => (r.key ? `<i class="${r.key}">${esc(r.text)}</i>` : r.text)).join("\n")}</pre>`).join("");
  const scheme = modes.length > 1 ? "light dark" : modes[0]!;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="${scheme}"><title>${esc(title)}</title><style>html,body{margin:0;height:100%}body{display:grid;place-items:center}.frame{container-type:inline-size;width:calc(0.96 * min(100vw, ${ratio.toFixed(4)} * 100vh))}${art}${colours}</style><div class="frame">${body}</div></html>\n`;
}

export function toMotionHtml(frames: Picture[], bg: Bg, title: string, fps = 12): string {
  const glyphFrames = frames.filter((f): f is Extract<Picture, { kind: "glyphs" }> => f.kind === "glyphs");
  const first = glyphFrames[0];
  if (!first || glyphFrames.length !== frames.length) throw new Error("motion needs at least one frame, all drawn with glyphs");
  const modes = modesOf(bg);
  const data = Object.fromEntries(modes.map((m) => [m, glyphFrames.map((f) => glyphRows(f, m, (r) => (r.key ? `<i class="${r.key}">${esc(r.text)}</i>` : r.text)).join("\n"))]));
  const page = toHtml(first, bg, title);
  const script = `<script>(()=>{const F=${JSON.stringify(data).replace(/</g, "\\u003c")},still=matchMedia('(prefers-reduced-motion: reduce)');let i=0;setInterval(()=>{if(still.matches)return;i=(i+1)%${glyphFrames.length};for(const m in F)document.querySelector('.m-'+m).innerHTML=F[m][i]},${Math.round(1000 / fps)})})()</script>`;
  return page.replace("</html>", `${script}</html>`);
}

const SEAM = 0.2;
const r3 = (x: number) => +x.toFixed(3);

export function toSvg(p: Picture, bg: Bg): string {
  const modes = modesOf(bg), look = lookOf(p), { cols, rows } = sizeOf(p);
  const fs = 10, cw = cellWidth(look) * fs, lh = LOOKS[look].line * fs;
  const w = r3(cols * cw), h = r3(rows * lh), base = (lh - 1.164 * fs) / 2 + 0.928 * fs;
  let css: string, body: string;
  if (p.kind === "blocks") {
    const rects: string[] = [];
    for (const [halves, dy] of [[p.blocks.top, 0], [p.blocks.bottom, lh / 2]] as const)
      for (let r = 0; r < rows; r++) {
        let c = 0;
        while (c < cols) {
          const v = halves[r * cols + c] ?? null;
          if (v === null) {
            c++;
            continue;
          }
          const level = levelOf(v);
          let end = c + 1;
          while (end < cols && (halves[r * cols + end] ?? null) !== null && levelOf(halves[r * cols + end]!) === level) end++;
          rects.push(`<rect class="v${level}" x="${r3(c * cw)}" y="${r3(r * lh + dy)}" width="${r3((end - c) * cw + SEAM)}" height="${r3(lh / 2 + SEAM)}"/>`);
          c = end;
        }
      }
    css = byScheme(modes, (m) => `.field{fill:${FIELD[m]}}${levels((i) => `.v${i}{fill:${photoHex(m, i)}}`)}`);
    body = `<g>\n${rects.join("\n")}\n</g>`;
  } else {
    css = `text{font-family:${MONO.replace(/"/g, "'")};font-size:${fs}px;white-space:pre}${modes.map((m) => levels((i) => `.${m[0]}${i}{fill:${inkHex(m, i)}}`)).join("")}${byScheme(modes, (m) => `.field{fill:${FIELD[m]}}${modes.length > 1 ? `.g-${m}{display:inline}.g-${m === "dark" ? "light" : "dark"}{display:none}` : ""}`)}`;
    body = modes
      .map((m) => {
        const lines = glyphRows(p, m, (r) => (r.key ? `<tspan class="${r.key}">${esc(r.text)}</tspan>` : r.text))
          .map((line, r) => (line.trim() ? `<text y="${r3(r * lh + base)}" textLength="${w}">${line}</text>` : ""))
          .filter(Boolean);
        return `<g class="g-${m}" xml:space="preserve">\n${lines.join("\n")}\n</g>`;
      })
      .join("\n");
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="1024" height="${Math.round((1024 * h) / w)}"><style>${css}</style><rect class="field" width="${w}" height="${h}"/>\n${body}\n</svg>\n`;
}

const MAX_SIDE = 8192;
const rgbOf = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

export function toPng(p: Picture, mode: Mode, scale = 2): Uint8Array {
  if (!Number.isInteger(scale) || scale < 1 || scale > 16) throw new Error(`scale must be a whole number from 1 to 16, got ${scale}`);
  const look = LOOKS[lookOf(p)], { cols, rows } = sizeOf(p), cw = look.sx * scale, ch = look.sy * scale;
  const W = cols * cw, H = rows * ch;
  if (W > MAX_SIDE || H > MAX_SIDE) throw new Error(`the PNG would be ${W}×${H} pixels; the most is ${MAX_SIDE} a side, so lower the scale or the columns`);
  const data = new Uint8Array(W * H * 4), field = rgbOf(FIELD[mode]);
  for (let i = 0; i < W * H; i++) data.set([...field, 255], i * 4);
  const fill = (x0: number, y0: number, w: number, h: number, rgb: [number, number, number]) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) data.set(rgb, (y * W + x) * 4);
  };
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c, x0 = c * cw, y0 = r * ch;
      if (p.kind === "blocks") {
        const top = p.blocks.top[i] ?? null, bottom = p.blocks.bottom[i] ?? null;
        if (top !== null) fill(x0, y0, cw, ch / 2, rgbOf(photoHex(mode, levelOf(top))));
        if (bottom !== null) fill(x0, y0 + ch / 2, cw, ch / 2, rgbOf(photoHex(mode, levelOf(bottom))));
        continue;
      }
      const cell = p.modes[mode].cells[i];
      const bits = cell ? BITMAPS.get(cell.ch) : undefined;
      if (!cell || !bits) continue;
      const ink = rgbOf(inkHex(mode, levelOf(cell.level))), ox = x0 + Math.floor((look.sx - GLYPH_W) / 2) * scale;
      for (let gy = 0; gy < GLYPH_H; gy++) for (let gx = 0; gx < GLYPH_W; gx++) if (bits[gy * GLYPH_W + gx]) fill(ox + gx * scale, y0 + gy * scale, scale, scale, ink);
    }
  return encodePng({ width: W, height: H, data });
}

const levelChar = (b: number | null | undefined) => (b === null || b === undefined ? BLANK : levelOf(b).toString(16));

function clipFrame(p: Picture, mode: Mode): ClipFrame {
  const { cols, rows } = sizeOf(p);
  let text = "", fg = "", bg = "";
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (p.kind === "blocks") {
        const top = p.blocks.top[i] ?? null, bottom = p.blocks.bottom[i] ?? null;
        text += halfChar(top, bottom);
        fg += levelChar(top ?? bottom);
        bg += top !== null ? levelChar(bottom) : BLANK;
      } else {
        const cell = p.modes[mode].cells[i] ?? null;
        text += cell ? cell.ch : " ";
        fg += levelChar(cell?.level);
      }
    }
    if (r < rows - 1) text += "\n";
  }
  return { text, fg, bg: p.kind === "blocks" ? bg : null };
}

export function toClip(frames: Picture[], bg: Bg, title: string, fps = 12): Clip {
  const first = frames[0];
  if (!first) throw new Error("a clip needs at least one frame");
  const look = lookOf(first), { cols, rows } = sizeOf(first), l = LOOKS[look];
  if (frames.some((f) => lookOf(f) !== look || sizeOf(f).cols !== cols || sizeOf(f).rows !== rows)) throw new Error("every frame of a clip must have the same look and size");
  if (rows > CLIP_LIMITS.rows) throw new Error(`a clip holds at most ${CLIP_LIMITS.rows} lines and this picture has ${rows}; lower --cols or widen the scene's aspect`);
  if (frames.length > CLIP_LIMITS.frames) throw new Error(`a clip holds at most ${CLIP_LIMITS.frames} frames, got ${frames.length}; lower --frames`);
  const modes: Partial<Record<Mode, ClipLayer>> = {};
  for (const m of modesOf(bg))
    modes[m] = { field: FIELD[m], ink: Array.from({ length: CLIP_LEVELS }, (_, i) => (look === "blocks" ? photoHex(m, i) : inkHex(m, i))), frames: frames.map((f) => clipFrame(f, m)) };
  return { asciikit: 1, title, look, cols, rows, fps, cell: { advance: l.advance, spacing: l.spacing, line: l.line }, modes };
}
