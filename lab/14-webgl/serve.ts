import { mkdirSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { LAB } from "../core/platform.ts";

const PORT = 4104;
const FRAMES = join(LAB, "15-hero", "out", "frames");
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webm": "video/webm", ".mp4": "video/mp4", ".png": "image/png", ".svg": "image/svg+xml", ".gif": "image/gif", ".css": "text/css" };

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname === "/frame") {
      const take = url.searchParams.get("take") ?? "", i = Number(url.searchParams.get("i"));
      if (take !== "intro" && take !== "loop") return new Response("take must be intro or loop", { status: 400 });
      if (!Number.isInteger(i) || i < 0 || i > 9999) return new Response("i must be a frame number from 0 to 9999", { status: 400 });
      const body = new Uint8Array(await req.arrayBuffer());
      if (body.length === 0 || body.length > 16 * 1024 * 1024) return new Response(`frame is ${body.length} bytes; it must be 1 byte to 16 MB`, { status: 413 });
      mkdirSync(join(FRAMES, take), { recursive: true });
      await Bun.write(join(FRAMES, take, `${String(i).padStart(5, "0")}.png`), body);
      return new Response("ok");
    }
    if (req.method !== "GET") return new Response("method not allowed", { status: 405 });
    const path = normalize(join(LAB, decodeURIComponent(url.pathname)));
    if (path !== LAB && !path.startsWith(LAB + sep)) return new Response("not found", { status: 404 });
    const file = Bun.file(path.endsWith(sep) ? join(path, "index.html") : path);
    if (!(await file.exists())) return new Response("not found", { status: 404 });
    return new Response(file, { headers: { "content-type": TYPES[extname(file.name ?? "")] ?? "application/octet-stream", "cache-control": "no-store" } });
  },
});

console.log(`serving lab/ at http://${server.hostname}:${server.port}/ (Ctrl+C to stop)`);
