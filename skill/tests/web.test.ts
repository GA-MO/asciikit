import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toClip } from "../lib/export.ts";
import { spin } from "../lib/motion.ts";
import { parseScene, sphere, torus } from "../lib/scene.ts";
import { findBrowser } from "../scripts/browser.ts";

const solid = (x: unknown) => {
  const p = parseScene(x);
  if (p.kind !== "solid") throw new Error("expected a solid scene");
  return p;
};

const PLAYER = readFileSync(join(import.meta.dir, "..", "web", "ascii-art.js"), "utf8");
const scene = solid({ parts: [torus(1, 0.35).rotate(60, 0, 0), sphere(0.4)], cols: 24 });
const motion = JSON.stringify(toClip(spin(scene, 4, 24), "auto", "a ring"));
const darkOnly = JSON.stringify(toClip(spin(scene, 4, 24), "dark", "a ring"));
const wide = JSON.stringify(toClip(spin(scene, 4, 96), "dark", "a wide ring"));

const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0">
<ascii-art id="play" src="motion.json" style="width:300px"></ascii-art>
<ascii-art id="dark" src="dark.json" theme="dark" style="width:300px"></ascii-art>
<ascii-art id="broken" src="broken.json"></ascii-art>
<ascii-art id="foreign" src="foreign.json"></ascii-art>
<ascii-art id="missing" src="missing.json"></ascii-art>
<ascii-art id="nosrc"></ascii-art>
<ascii-art id="swap" src="dark.json" style="width:300px"></ascii-art>
<div style="height:6000px"></div>
<ascii-art id="below" src="motion.json" style="width:300px"></ascii-art>
<script>const ticks = {}; new MutationObserver((ms) => { for (const m of ms) (ticks[m.target.id] ??= new Set()).add(m.target.getAttribute("data-frame")) }).observe(document.body, { subtree: true, attributeFilter: ["data-frame"] })</script>
<script type="module" src="ascii-art.js"></script>
<script type="module">
const swap = document.getElementById("swap");
swap.addEventListener("load", () => swap.setAttribute("src", "wide.json"), { once: true });
setTimeout(() => {
  const pre = swap.shadowRoot?.querySelector("pre");
  document.body.setAttribute("data-swap", JSON.stringify({ host: swap.getBoundingClientRect().width, pre: pre?.scrollWidth ?? -1 }));
}, 2500);
</script>
<script>setTimeout(() => { for (const el of document.querySelectorAll("ascii-art")) { el.setAttribute("data-ticks", String(ticks[el.id]?.size ?? 0)); el.setAttribute("data-message", el.shadowRoot?.querySelector("p")?.textContent?.slice(0, 200) ?? "") } }, 2500)</script>`;

const GONE = `<!doctype html><meta charset="utf-8"><body style="margin:0">
<ascii-art id="gone" src="slow.json" style="width:300px"></ascii-art>
<script>
const gone = document.getElementById("gone"), seen = new Set();
new MutationObserver(() => seen.add(gone.getAttribute("data-frame"))).observe(gone, { attributeFilter: ["data-frame"] });
import("/ascii-art.js");
setTimeout(() => gone.remove(), 300);
setTimeout(() => document.body.setAttribute("data-gone", JSON.stringify({ state: gone.getAttribute("data-state"), frames: seen.size })), 2200);
</script>
<script src="hold.js"></script>`;

const FILES: Record<string, string> = { "/": PAGE, "/gone.html": GONE, "/ascii-art.js": PLAYER, "/motion.json": motion, "/dark.json": darkOnly, "/wide.json": wide, "/broken.json": '{"asciikit": 1, "cols": ', "/foreign.json": JSON.stringify({ name: "not a clip" }) };
let server: ReturnType<typeof Bun.serve>;

beforeAll(() => {
  server = Bun.serve({ port: 0, fetch: async (req) => {
    const path = new URL(req.url).pathname;
    if (path === "/slow.json") await Bun.sleep(1000);
    if (path === "/hold.js") {
      await Bun.sleep(2600);
      return new Response("", { headers: { "content-type": "text/javascript" } });
    }
    const body = path === "/slow.json" ? motion : FILES[path];
    if (body === undefined) return new Response("not found", { status: 404 });
    return new Response(body, { headers: { "content-type": path.endsWith(".js") ? "text/javascript" : path === "/" || path.endsWith(".html") ? "text/html" : "application/json" } });
  } });
});
afterAll(() => server.stop(true));

type Seen = Record<string, Record<string, string>>;

const VIRTUAL = "--virtual-time-budget=4000";

const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&amp;/g, "&");

async function visit(flags: string[], page = "/"): Promise<Seen> {
  const profile = mkdtempSync(join(tmpdir(), "asciikit-web-"));
  const proc = Bun.spawn([findBrowser(), "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", `--user-data-dir=${profile}`, ...flags, "--window-size=800,600", "--dump-dom", `http://127.0.0.1:${server.port}${page}`], { stdout: "pipe", stderr: "ignore" });
  const dom = await new Response(proc.stdout).text();
  await proc.exited;
  rmSync(profile, { recursive: true, force: true });
  const out: Seen = {};
  const body = /<body ([^>]*)>/.exec(dom)?.[1] ?? "";
  out["body"] = Object.fromEntries([...body.matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1] ?? "", unescape(a[2] ?? "")]));
  for (const m of dom.matchAll(/<ascii-art ([^>]*)>/g)) {
    const attrs: Record<string, string> = {};
    for (const a of (m[1] ?? "").matchAll(/([\w-]+)="([^"]*)"/g)) attrs[a[1]!] = a[2]!;
    if (attrs["id"]) out[attrs["id"]] = attrs;
  }
  return out;
}

describe("<ascii-art> in a real headless Chrome", () => {
  test("plays on screen, waits below the fold, follows a dark viewer, and explains every broken source", async () => {
    const seen = await visit(["--force-dark-mode", "--blink-settings=preferredColorScheme=0", VIRTUAL]);
    expect(seen["play"]?.["data-state"]).toBe("playing");
    expect(Number(seen["play"]?.["data-ticks"])).toBe(4);
    expect(seen["below"]?.["data-ticks"]).toBe("1");
    expect(seen["play"]?.["data-mode"]).toBe("dark");
    expect(seen["below"]?.["data-state"]).toBe("paused");
    expect(seen["below"]?.["data-frame"]).toBe("0");
    for (const id of ["broken", "foreign", "missing", "nosrc"]) expect(seen[id]?.["data-state"]).toBe("error");
    expect(seen["broken"]?.["data-message"]).toContain("could not be read as JSON");
    expect(seen["foreign"]?.["data-message"]).toContain("not an asciikit clip");
    expect(seen["missing"]?.["data-message"]).toContain("404");
    expect(seen["nosrc"]?.["data-message"]).toContain("add a src attribute");
  }, 60_000);
  test("a new src is drawn at its own size", async () => {
    const swap: unknown = JSON.parse((await visit(["--force-dark-mode", VIRTUAL]))["body"]?.["data-swap"] ?? "null");
    expect(swap).toMatchObject({ host: 300 });
    expect(typeof swap === "object" && swap !== null && "pre" in swap && typeof swap.pre === "number" && swap.pre > 0 && swap.pre <= 300).toBe(true);
  }, 60_000);
  test("an element on screen removed while its clip loads never starts playing (real time: removed at 0.3 s, the clip arrives at 1 s)", async () => {
    const gone: unknown = JSON.parse((await visit(["--force-dark-mode"], "/gone.html"))["body"]?.["data-gone"] ?? "null");
    expect(gone).not.toBeNull();
    expect(typeof gone === "object" && gone !== null && "frames" in gone && typeof gone.frames === "number" && gone.frames <= 1).toBe(true);
    expect(gone).not.toMatchObject({ state: "playing" });
  }, 60_000);
  test("follows a light viewer, and falls back to the only theme a clip has", async () => {
    const seen = await visit(["--blink-settings=preferredColorScheme=1", VIRTUAL]);
    expect(seen["play"]?.["data-mode"]).toBe("light");
    expect(seen["dark"]?.["data-mode"]).toBe("dark");
  }, 60_000);
  test("shows only the first frame when the viewer asks for reduced motion", async () => {
    const seen = await visit(["--force-prefers-reduced-motion", VIRTUAL]);
    expect(seen["play"]?.["data-state"]).toBe("still");
    expect(seen["play"]?.["data-ticks"]).toBe("1");
    expect(seen["play"]?.["data-frame"]).toBe("0");
  }, 60_000);
});
