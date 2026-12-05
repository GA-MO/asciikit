import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { screenshot } from "./page.ts";
import { grey, measure, type Box } from "./measure.ts";
import { BASELINE } from "./params.ts";
import { TUNED } from "./rounds.ts";
import { OUT, loadReference, scoreOne } from "./score.ts";

const HEIGHT = 900, GAP = 64, PAD = 48, MARGIN = 0.05;

function panel(png: string, box: Box, label: string): { html: string; w: number } {
  const [x0, y0, x1, y1] = box;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const mx = bw * MARGIN, my = bh * MARGIN;
  const s = HEIGHT / (bh + 2 * my), w = Math.round((bw + 2 * mx) * s);
  return {
    w,
    html: `<figure style="margin:0;width:${w}px"><div style="position:relative;width:${w}px;height:${HEIGHT}px;overflow:hidden"><img src="${pathToFileURL(png).href}" style="position:absolute;left:${(-(x0 - mx) * s).toFixed(1)}px;top:${(-(y0 - my) * s).toFixed(1)}px;transform-origin:0 0;transform:scale(${s.toFixed(4)})"></div><figcaption style="margin-top:16px;font:500 22px -apple-system,Helvetica,sans-serif;color:#8c8c8c">${label}</figcaption></figure>`,
  };
}

export async function sideBySide(oursPng: string, file: string, label: string): Promise<string> {
  const ref = await loadReference();
  const ours = measure(await grey(oursPng));
  const a = panel(ref.png, ref.m.box, "reference"), b = panel(oursPng, ours.box, label);
  const size = { w: a.w + b.w + GAP + 2 * PAD, h: HEIGHT + 2 * PAD + 40 };
  const html = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#1c1c1c}body{padding:${PAD}px;display:flex;gap:${GAP}px}img{display:block;image-rendering:auto}</style>${a.html}${b.html}`;
  const png = join(OUT, `${file}.png`);
  await screenshot(html, join(OUT, `${file}.html`), png, size);
  return png;
}

if (import.meta.main) {
  const ref = await loadReference();
  const start = process.argv[2] === "baseline";
  const s = await scoreOne(start ? "start" : "final", start ? BASELINE : TUNED, ref);
  const png = await sideBySide(s.png, start ? "side-baseline" : "side", `ours (${start ? "recommended pipeline before the climb" : "13-hillclimb tuned"}), score ${s.score.toFixed(2)}`);
  console.log(`score ${s.score.toFixed(2)} (tone ${s.tone.toFixed(2)}, histogram ${s.hist.toFixed(1)}, ink ${s.ink.toFixed(2)}x)`);
  console.log(png);
}
