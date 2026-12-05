import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { artBody, artCss, type Art } from "../core/art.ts";
import { browserPath, run } from "../core/platform.ts";
import { LOOK_SPECS, type LookId } from "./params.ts";

export const PITCH_PX = 17.35;
const PAD = 48;

export const fontPx = (look: LookId) => PITCH_PX / (LOOK_SPECS[look].advance + LOOK_SPECS[look].spacing);

export function pageSize(art: Art, look: LookId): { w: number; h: number } {
  const spec = LOOK_SPECS[look];
  return { w: Math.ceil(art.cols * PITCH_PX) + 2 * PAD, h: Math.ceil(art.rows * spec.line * fontPx(look)) + 2 * PAD };
}

export function fixedPage(art: Art, look: LookId): string {
  const spec = LOOK_SPECS[look];
  return `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#1c1c1c}body{padding:${PAD}px}${artCss()}#a{font-size:${fontPx(look).toFixed(3)}px;letter-spacing:${spec.spacing}em;line-height:${spec.line}}</style><pre id="a" class="art p-${art.paint} l-${spec.css}">${artBody(art)}</pre>`;
}

export async function screenshot(html: string, htmlPath: string, pngPath: string, size: { w: number; h: number }) {
  mkdirSync(dirname(htmlPath), { recursive: true });
  await Bun.write(htmlPath, html);
  await run([browserPath(), "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", `--window-size=${size.w},${size.h}`, `--screenshot=${pngPath}`, pathToFileURL(htmlPath).href], `screenshot of ${htmlPath}`);
}
