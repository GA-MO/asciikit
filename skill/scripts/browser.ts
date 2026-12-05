import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, extname, join } from "node:path";
import { pathToFileURL } from "node:url";

function onPath(name: string): string[] {
  const exts = process.platform === "win32" ? ["", ".exe"] : [""];
  return (process.env["PATH"] ?? "").split(delimiter).filter(Boolean).flatMap((dir) => exts.map((e) => join(dir, name + e)));
}

export function browserCandidates(): string[] {
  const env = process.env;
  if (process.platform === "win32") {
    const roots = [env["PROGRAMFILES"], env["PROGRAMFILES(X86)"], env["LOCALAPPDATA"]].filter((r): r is string => Boolean(r));
    return roots.flatMap((r) => [join(r, "Google", "Chrome", "Application", "chrome.exe"), join(r, "Microsoft", "Edge", "Application", "msedge.exe"), join(r, "Chromium", "Application", "chrome.exe")]);
  }
  if (process.platform === "darwin") return ["Google Chrome", "Microsoft Edge", "Chromium"].map((app) => join("/", "Applications", `${app}.app`, "Contents", "MacOS", app));
  return ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "microsoft-edge-stable"].flatMap(onPath);
}

export function findBrowser(): string {
  const override = process.env["ASCIIKIT_BROWSER"];
  const tried = override ? [override] : browserCandidates();
  const hit = tried.find((p) => existsSync(p));
  if (!hit) throw new Error(`no Chrome, Edge or Chromium found. Tried: ${tried.join(", ") || "(nothing on PATH)"}. Install one, or set ASCIIKIT_BROWSER to the browser executable.`);
  return hit;
}

function tidy(dir: string) {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch (e) {
    console.error(`note: could not remove the temporary folder ${dir} (${e instanceof Error ? e.message : String(e)}); it is safe to delete`);
  }
}

function runBrowser(args: string[], what: string): string {
  const profile = mkdtempSync(join(tmpdir(), "asciikit-"));
  try {
    const res = spawnSync(findBrowser(), ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", `--user-data-dir=${profile}`, ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, timeout: 60_000 });
    if (res.error) throw new Error(`${what}: the browser did not start (${res.error.message})`);
    if (res.status !== 0) throw new Error(`${what}: the browser exited with code ${res.status}: ${(res.stderr ?? "").trim().slice(0, 400)}`);
    return res.stdout;
  } finally {
    tidy(profile);
  }
}

export type Scheme = "dark" | "light";

export function screenshot(page: string, png: string, width: number, height: number, scheme: Scheme): void {
  const colour = scheme === "dark" ? ["--force-dark-mode", "--blink-settings=preferredColorScheme=0"] : ["--blink-settings=preferredColorScheme=1"];
  const args = ["--hide-scrollbars", `--window-size=${width},${height}`, `--screenshot=${png}`, ...colour, pathToFileURL(page).href];
  for (let attempt = 1; ; attempt++) {
    try {
      runBrowser(args, "screenshot");
      break;
    } catch (e) {
      if (attempt >= 3) throw e;
    }
  }
  if (!existsSync(png)) throw new Error(`screenshot: the browser wrote no file at ${png}`);
}

const MIME: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".bmp": "image/bmp", ".avif": "image/avif", ".svg": "image/svg+xml" };

export function decodeWithBrowser(file: string): Uint8Array {
  const dir = mkdtempSync(join(tmpdir(), "asciikit-img-"));
  try {
    const page = join(dir, "decode.html");
    const mime = MIME[extname(file).toLowerCase()] ?? "image/png";
    const src = `data:${mime};base64,${readFileSync(file).toString("base64")}`;
    writeFileSync(page, `<!doctype html><meta charset="utf-8"><body><script>(async()=>{let out;try{const im=new Image();im.src=${JSON.stringify(src)};await im.decode();const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext('2d').drawImage(im,0,0);out=c.toDataURL('image/png')}catch(e){out='error:'+e}const p=document.createElement('pre');p.id='out';p.textContent=out;document.body.append(p)})()</script>`);
    const dom = runBrowser(["--allow-file-access-from-files", "--virtual-time-budget=10000", "--dump-dom", pathToFileURL(page).href], `decode ${file}`);
    const m = /<pre id="out">([^<]*)<\/pre>/.exec(dom);
    if (!m?.[1] || !m[1].startsWith("data:image/png;base64,")) throw new Error(`the browser could not read ${file}${m?.[1]?.startsWith("error:") ? ` (${m[1].slice(6)})` : ""}; save it as PNG and try again`);
    return new Uint8Array(Buffer.from(m[1].slice("data:image/png;base64,".length), "base64"));
  } finally {
    tidy(dir);
  }
}
