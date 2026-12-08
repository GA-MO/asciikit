import { extname, join, normalize, sep } from "node:path";
const ROOT = import.meta.dir;
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".mp4": "video/mp4", ".png": "image/png", ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8", ".jpg": "image/jpeg", ".webm": "video/webm" };
const port = Number(process.env.PORT ?? 4300);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("PORT must be a free port from 1024 to 65535");
Bun.serve({
  hostname: "127.0.0.1",
  port,
  async fetch(req) {
    const url = new URL(req.url);
    let decoded: string;
    try { decoded = decodeURIComponent(url.pathname); } catch { return new Response("bad path", { status: 400 }); }
    const path = normalize(join(ROOT, decoded));
    if (path !== ROOT && !path.startsWith(ROOT + sep)) return new Response("not found", { status: 404 });
    if (path.slice(ROOT.length).split(sep).some((p) => p.startsWith("."))) return new Response("not found", { status: 404 });
    const target = path === ROOT || path.endsWith(sep) ? join(path, "index.html") : path;
    if (target.includes("\0")) return new Response("bad path", { status: 400 });
    const file = Bun.file(target);
    if (!(await file.exists())) return new Response("not found", { status: 404 });
    return new Response(file, { headers: { "content-type": TYPES[extname(target)] ?? "application/octet-stream", "cache-control": "no-store" } });
  },
});
console.log(`http://127.0.0.1:${port}/`);
