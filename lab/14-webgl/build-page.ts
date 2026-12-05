import { MONO } from "../core/frame.ts";
import type { FlatFields } from "./gl-scenes.ts";
import { gridAspect } from "./renderer.ts";

export type PageSpec = { entry: string; out: string; title: string; label: string; cols: number; fields: FlatFields; css?: string };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function bundle(entry: string): Promise<string> {
  const built = await Bun.build({ entrypoints: [entry], target: "browser", format: "iife", minify: true });
  if (!built.success) throw new Error(`bundling ${entry} failed:\n${built.logs.map(String).join("\n")}`);
  const js = built.outputs[0];
  if (!js) throw new Error(`bundling ${entry} produced no output`);
  return (await js.text()).replace(/<\/script/gi, "<\\/script");
}

export async function buildPage(spec: PageSpec): Promise<number> {
  const js = await bundle(spec.entry);
  const aspect = gridAspect(spec.cols).toFixed(5);
  const css = `html,body{margin:0;height:100%;background:#1c1c1c;color:#8c8c8c}
body{display:grid;place-items:center;min-height:100svh;overflow:hidden;font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
canvas{display:block;width:min(100vw,calc(100svh * ${aspect}));height:auto;aspect-ratio:${aspect};touch-action:pan-y}
nav{position:fixed;left:0;right:0;bottom:16px;display:flex;justify-content:center;gap:4px;flex-wrap:wrap;padding:0 16px}
nav a{padding:6px 10px;border-radius:999px;color:#8c8c8c;text-decoration:none;font-size:12px;transition:color .15s,background .15s}
nav a:hover{color:#e9e9e9;background:#262626}
nav a[aria-current]{color:#e9e9e9;background:#2a2a2a}
.error{position:fixed;inset:auto 24px 24px;margin:0;max-width:60ch;color:#e9e9e9;font:13px/1.5 ${MONO}}
${spec.css ?? ""}`;
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(spec.title)}</title><link rel="icon" href="data:,"><style>${css}</style>
<canvas role="img" aria-label="${esc(spec.label)}"></canvas>
<script type="application/json" id="fields">${JSON.stringify(spec.fields)}</script>
<script>${js}</script></html>
`;
  await Bun.write(spec.out, html);
  return html.length;
}
