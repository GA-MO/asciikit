import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { LEVELS, artCss, artPre, greyOf, toText, type Art } from "../core/art.ts";
import { LOOKS, MONO, cellWidth } from "../core/frame.ts";
import { browserPath, run } from "../core/platform.ts";
import { greyAlphaPng } from "../core/png.ts";
import { GLYPHS, GLYPH_H, GLYPH_W, BITMAP_CHARS, missingGlyphs } from "./font.ts";
import { evalRealTime } from "./cdp.ts";
import { encodeGif, type IndexedFrame } from "./gif.ts";

export const FIELD = 0x1c;
const FIELD_HEX = "#1c1c1c";
const MAX_SIDE = 8192;

const levelOf = (b: number) => Math.max(0, Math.min(LEVELS - 1, Math.round(b * (LEVELS - 1))));
const greyByte = (level: number) => Math.round((greyOf(level / (LEVELS - 1)) / 100) * 255);
export const PALETTE: readonly number[] = [FIELD, ...Array.from({ length: LEVELS }, (_, i) => greyByte(i))];
const hex = (g: number) => `#${g.toString(16).padStart(2, "0").repeat(3)}`;
const isBlank = (ch: string) => ch.trim() === "" || ch === "⠀";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function checkArt(art: Art, what = "art"): void {
  const { cols, rows, cells } = art;
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1) throw new Error(`${what} is empty: it has ${cols} columns and ${rows} rows, both must be whole numbers of at least 1`);
  if (cells.length !== cols * rows) throw new Error(`${what} has ${cells.length} cells, but ${cols} columns × ${rows} rows needs ${cols * rows}`);
  cells.forEach((cell, i) => {
    const at = `${what} cell ${i % cols},${Math.floor(i / cols)}`;
    if ([...cell.ch].length !== 1) throw new Error(`${at} must hold exactly one character, got ${JSON.stringify(cell.ch)}`);
    if (/[\u0000-\u001f\u007f]/.test(cell.ch)) throw new Error(`${at} holds a control character (U+${cell.ch.codePointAt(0)!.toString(16).padStart(4, "0")})`);
    if (!Number.isFinite(cell.fg) || !Number.isFinite(cell.bg)) throw new Error(`${at} has a brightness that is not a number (fg ${cell.fg}, bg ${cell.bg})`);
  });
  if (cells.every((c) => isBlank(c.ch) && c.bg <= 0)) throw new Error(`${what} is blank: every cell is a space, so there is nothing to export`);
}

function checkFrames(arts: Art[], fps: number): void {
  const first = arts[0];
  if (!first) throw new Error("an animation needs at least one frame, got none");
  arts.forEach((a, i) => {
    checkArt(a, `frame ${i}`);
    if (a.cols !== first.cols || a.rows !== first.rows || a.look !== first.look) throw new Error(`frame ${i} is ${a.cols}×${a.rows} ${a.look}, but frame 0 is ${first.cols}×${first.rows} ${first.look}; every frame must match`);
  });
  if (!Number.isFinite(fps) || fps < 1 || fps > 50) throw new Error(`fps must be a number from 1 to 50, got ${fps}`);
}

function checkScale(scale: number): void {
  if (!Number.isInteger(scale) || scale < 1 || scale > 16) throw new Error(`scale must be a whole number from 1 to 16, got ${scale}`);
}

export function toPlainText(art: Art): string {
  checkArt(art);
  return `${toText(art)}\n`;
}

export function toAnsi(art: Art): string {
  checkArt(art);
  const ansiGrey = (b: number) => 232 + Math.max(0, Math.min(23, Math.round((greyByte(levelOf(b)) - 8) / 10)));
  const lines: string[] = [];
  for (let r = 0; r < art.rows; r++) {
    let line = "", fg = -1, bg = -1;
    for (let c = 0; c < art.cols; c++) {
      const cell = art.cells[r * art.cols + c]!;
      const wantBg = cell.bg > 0 ? ansiGrey(cell.bg) : 0;
      if (wantBg !== bg) {
        line += wantBg ? `\x1b[48;5;${wantBg}m` : bg > 0 ? "\x1b[49m" : "";
        bg = wantBg;
      }
      if (!isBlank(cell.ch)) {
        const want = ansiGrey(cell.fg);
        if (want !== fg) line += `\x1b[38;5;${want}m`;
        fg = want;
      }
      line += cell.ch;
    }
    lines.push((bg > 0 ? line : line.replace(/ +$/, "")) + (fg >= 0 || bg > 0 ? "\x1b[0m" : ""));
  }
  return `${lines.join("\n")}\n`;
}

export function toHtml(art: Art, title = "asciikit"): string {
  checkArt(art);
  const ratio = (art.cols * cellWidth(art.look)) / (art.rows * LOOKS[art.look].line);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>html,body{margin:0;height:100%;background:${FIELD_HEX}}body{display:grid;place-items:center}.frame{container-type:inline-size;width:calc(0.96 * min(100vw, ${ratio.toFixed(4)} * 100vh))}${artCss()}</style><div class="frame">${artPre(art)}</div></html>\n`;
}

export function toSvg(art: Art): string {
  checkArt(art);
  const fs = 10, look = LOOKS[art.look], cw = cellWidth(art.look) * fs, lh = look.line * fs;
  const w = +(art.cols * cw).toFixed(2), h = +(art.rows * lh).toFixed(2), base = (lh - 1.164 * fs) / 2 + 0.928 * fs;
  const used = new Set<number>();
  const rows: string[] = [];
  for (let r = 0; r < art.rows; r++) {
    const cells = art.cells.slice(r * art.cols, (r + 1) * art.cols);
    let body = "", run = "", key = -1;
    const flush = () => {
      if (run) body += key < 0 ? run : `<tspan class="f${key}">${esc(run)}</tspan>`;
      run = "";
    };
    const bgs: string[] = [];
    cells.forEach((cell, c) => {
      const k = isBlank(cell.ch) ? key : levelOf(cell.fg);
      if (k !== key) flush();
      key = k;
      if (k >= 0) used.add(k);
      run += cell.ch;
      if (cell.bg > 0) bgs.push(`<rect x="${+(c * cw).toFixed(2)}" y="${+(r * lh).toFixed(2)}" width="${+cw.toFixed(2)}" height="${+lh.toFixed(2)}" fill="${hex(greyByte(levelOf(cell.bg)))}"/>`);
    });
    flush();
    rows.push(`${bgs.join("")}<text y="${+(r * lh + base).toFixed(2)}" textLength="${w}">${body}</text>`);
  }
  const fills = [...used].sort((a, b) => a - b).map((k) => `.f${k}{fill:${hex(greyByte(k))}}`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="1024" height="${Math.round((1024 * h) / w)}"><style>text{font-family:${MONO.replace(/"/g, "'")};font-size:${fs}px;white-space:pre;fill:#888}${fills}</style><rect width="${w}" height="${h}" fill="${FIELD_HEX}"/><g xml:space="preserve">\n${rows.join("\n")}\n</g></svg>\n`;
}

export function rasterize(art: Art, scale = 1): IndexedFrame {
  checkArt(art);
  checkScale(scale);
  const missing = missingGlyphs(art.cells.map((c) => c.ch));
  if (missing.length) throw new Error(`the bitmap font has no glyph for ${missing.map((ch) => `${JSON.stringify(ch)} (U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")})`).join(", ")}. It draws only ${JSON.stringify(BITMAP_CHARS)}; use the browser PNG for other characters`);
  const look = LOOKS[art.look], cw = look.sx, ch = look.sy;
  if (cw < GLYPH_W || ch < GLYPH_H) throw new Error(`the ${art.look} look has ${cw}×${ch} cells, too small for ${GLYPH_W}×${GLYPH_H} glyphs`);
  const w = art.cols * cw * scale, h = art.rows * ch * scale;
  if (w > MAX_SIDE || h > MAX_SIDE) throw new Error(`the image would be ${w}×${h} pixels; the most is ${MAX_SIDE} per side, so lower the scale`);
  const index = new Uint8Array(w * h);
  const ox = Math.floor((cw - GLYPH_W) / 2);
  for (let r = 0; r < art.rows; r++)
    for (let c = 0; c < art.cols; c++) {
      const cell = art.cells[r * art.cols + c]!;
      const x0 = c * cw * scale, y0 = r * ch * scale;
      if (cell.bg > 0) {
        const bg = 1 + levelOf(cell.bg);
        for (let y = 0; y < ch * scale; y++) index.fill(bg, (y0 + y) * w + x0, (y0 + y) * w + x0 + cw * scale);
      }
      const glyph = GLYPHS.get(cell.ch)!, ink = 1 + levelOf(cell.fg);
      for (let gy = 0; gy < GLYPH_H; gy++)
        for (let gx = 0; gx < GLYPH_W; gx++) {
          if (!glyph[gy * GLYPH_W + gx]) continue;
          for (let sy = 0; sy < scale; sy++) index.fill(ink, (y0 + gy * scale + sy) * w + x0 + (ox + gx) * scale, (y0 + gy * scale + sy) * w + x0 + (ox + gx + 1) * scale);
        }
    }
  return { w, h, index };
}

export function toPng(art: Art, scale = 2): Uint8Array {
  const { w, h, index } = rasterize(art, scale);
  const lum = new Float32Array(w * h), alpha = new Float32Array(w * h).fill(1);
  for (let i = 0; i < index.length; i++) lum[i] = PALETTE[index[i]!]! / 255;
  return greyAlphaPng(w, h, lum, alpha);
}

export function toGif(arts: Art[], fps = 12, scale = 1): Uint8Array {
  checkFrames(arts, fps);
  return encodeGif(arts.map((a) => rasterize(a, scale)), PALETTE, Math.max(2, Math.round(100 / fps)));
}

const OUT = join(import.meta.dir, "out");

export function pixelSize(art: Art, width: number): { w: number; h: number } {
  if (!Number.isInteger(width) || width < 64 || width > MAX_SIDE) throw new Error(`width must be a whole number of pixels from 64 to ${MAX_SIDE}, got ${width}`);
  const h = Math.round((width * art.rows * LOOKS[art.look].line) / (art.cols * cellWidth(art.look)));
  return { w: width, h: h + (h % 2) };
}

export async function pngViaBrowser(art: Art, width = 1024, scale = 1): Promise<Uint8Array> {
  const html = toHtml(art);
  checkScale(scale);
  const { w, h } = pixelSize(art, width);
  mkdirSync(OUT, { recursive: true });
  const page = join(OUT, `shot-${process.pid}-${Date.now()}.html`), png = page.replace(/\.html$/, ".png");
  await Bun.write(page, html);
  try {
    await run([browserPath(), "--headless=new", "--disable-gpu", "--hide-scrollbars", `--force-device-scale-factor=${scale}`, `--window-size=${w},${h}`, `--default-background-color=ff${FIELD_HEX.slice(1)}`, `--screenshot=${png}`, pathToFileURL(page).href], "headless browser screenshot");
    return new Uint8Array(await Bun.file(png).arrayBuffer());
  } finally {
    rmSync(page, { force: true });
    rmSync(png, { force: true });
  }
}

const framePayload = (arts: Art[]) => arts.map((a) => a.cells.map((c) => [c.ch, isBlank(c.ch) ? -1 : levelOf(c.fg), c.bg > 0 ? levelOf(c.bg) : -1]));

export async function webmViaBrowser(arts: Art[], fps = 12, width = 1024, loops = 1): Promise<Uint8Array> {
  checkFrames(arts, fps);
  if (!Number.isInteger(loops) || loops < 1 || loops > 20) throw new Error(`loops must be a whole number from 1 to 20, got ${loops}`);
  const first = arts[0]!, { w, h } = pixelSize(first, width), look = LOOKS[first.look];
  const fs = w / (first.cols * cellWidth(first.look)), cw = cellWidth(first.look) * fs, lh = look.line * fs;
  const script = `
    const F = ${JSON.stringify(framePayload(arts))}, G = ${JSON.stringify(PALETTE.map(hex))}, cols = ${first.cols};
    const cv = document.createElement('canvas'); cv.width = ${w}; cv.height = ${h}; document.body.append(cv);
    const g = cv.getContext('2d'); g.font = ${JSON.stringify(`${fs.toFixed(3)}px ${MONO}`)}; g.textBaseline = 'middle';
    const draw = (f) => { g.fillStyle = G[0]; g.fillRect(0, 0, ${w}, ${h});
      for (let i = 0; i < f.length; i++) { const [ch, k, b] = f[i], x = (i % cols) * ${cw}, y = Math.floor(i / cols) * ${lh};
        if (b >= 0) { g.fillStyle = G[1 + b]; g.fillRect(x, y, ${cw}, ${lh}); }
        if (k >= 0) { g.fillStyle = G[1 + k]; g.fillText(ch, x + ${((cw - look.advance * fs) / 2).toFixed(3)}, y + ${lh / 2}); } } };
    const types = ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm'];
    const mimeType = types.find((t) => MediaRecorder.isTypeSupported(t));
    if (!mimeType) throw new Error('this browser cannot record webm');
    draw(F[0]);
    const stream = cv.captureStream(0), track = stream.getVideoTracks()[0];
    const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000 }), chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise((r) => (rec.onstop = r));
    rec.start();
    const t0 = performance.now(), total = F.length * ${loops};
    for (let i = 0; i <= total; i++) {
      draw(F[Math.min(i, total - 1) % F.length]); track.requestFrame();
      const wait = t0 + ((i + 1) * 1000) / ${fps} - performance.now();
      await new Promise((r) => setTimeout(r, Math.max(0, wait)));
    }
    rec.stop(); await stopped;
    const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
    let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return { mimeType, b64: btoa(s) };`;
  const raw = await evalRealTime(script, Math.ceil(((arts.length * loops + 2) * 1000) / fps) + 15000);
  if (typeof raw !== "object" || raw === null || !("b64" in raw) || typeof raw.b64 !== "string") throw new Error("the browser returned no video");
  const bytes = new Uint8Array(Buffer.from(raw.b64, "base64"));
  if (bytes.length < 100) throw new Error(`the browser recorded only ${bytes.length} bytes of video`);
  return bytes;
}

export type Optional = { made: true; bytes: Uint8Array } | { made: false; reason: string };

export async function mp4ViaFfmpeg(arts: Art[], fps = 12, scale = 2, ffmpeg = Bun.which("ffmpeg")): Promise<Optional> {
  checkFrames(arts, fps);
  if (!ffmpeg) return { made: false, reason: "ffmpeg is not on PATH, so the mp4 was skipped. Install ffmpeg to get it; every other format works without it." };
  const bitmaps = arts.map((a) => rasterize(a, scale));
  const { w, h } = bitmaps[0]!;
  const raw = new Uint8Array(w * h * bitmaps.length);
  bitmaps.forEach((b, i) => {
    for (let p = 0; p < b.index.length; p++) raw[i * w * h + p] = PALETTE[b.index[p]!]!;
  });
  mkdirSync(OUT, { recursive: true });
  const src = join(OUT, `frames-${process.pid}-${Date.now()}.gray`), dst = src.replace(/\.gray$/, ".mp4");
  await Bun.write(src, raw);
  try {
    await run([ffmpeg, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "gray", "-s", `${w}x${h}`, "-r", String(fps), "-i", src, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-tune", "animation", "-movflags", "+faststart", "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", dst], "ffmpeg");
    return { made: true, bytes: new Uint8Array(await Bun.file(dst).arrayBuffer()) };
  } finally {
    rmSync(src, { force: true });
    rmSync(dst, { force: true });
  }
}
