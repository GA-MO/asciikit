import { existsSync } from "node:fs";
import { arch, cpus, platform } from "node:os";
import { dirname, join } from "node:path";

export const LAB = dirname(import.meta.dir);
export const lab = (...parts: string[]) => join(LAB, ...parts);

const browserCandidates = (): string[] => {
  const env = process.env;
  if (platform() === "win32") {
    const roots = [env["PROGRAMFILES"], env["PROGRAMFILES(X86)"], env["LOCALAPPDATA"]].filter((r): r is string => Boolean(r));
    return roots.flatMap((r) => [join(r, "Google", "Chrome", "Application", "chrome.exe"), join(r, "Microsoft", "Edge", "Application", "msedge.exe"), join(r, "Chromium", "Application", "chrome.exe")]);
  }
  if (platform() === "darwin")
    return ["Google Chrome", "Microsoft Edge", "Chromium"].map((app) => join("/", "Applications", `${app}.app`, "Contents", "MacOS", app));
  return ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "microsoft-edge-stable"].flatMap((name) => {
    const found = Bun.which(name);
    return found ? [found] : [];
  });
};

let browser: string | undefined;

export function browserPath(): string {
  if (browser) return browser;
  const override = process.env["ASCIIKIT_BROWSER"];
  const tried = override ? [override] : browserCandidates();
  const hit = tried.find((p) => existsSync(p));
  if (!hit) throw new Error(`no Chrome, Edge or Chromium found. Tried: ${tried.join(", ") || "(nothing on PATH)"}. Set ASCIIKIT_BROWSER to the browser executable.`);
  browser = hit;
  return hit;
}

export function machineName(): string {
  return `${cpus()[0]?.model ?? "unknown CPU"} (${platform()} ${arch()}), Bun ${Bun.version}`;
}

export async function run(cmd: string[], what: string): Promise<string> {
  const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  if (code !== 0) throw new Error(`${what} failed with exit code ${code}: ${err.trim().slice(0, 400)}`);
  return out;
}

export type Probe = (cmd: string[]) => boolean;

const spawnProbe: Probe = (cmd) => {
  try {
    return Bun.spawnSync(cmd, { stdout: "ignore", stderr: "ignore" }).exitCode === 0;
  } catch {
    return false;
  }
};

let vision: boolean | undefined;

export function canUseVision(probe: Probe = spawnProbe, os: string = platform()): boolean {
  if (os !== "darwin") return false;
  const check = () => probe(["xcode-select", "-p"]) && probe(["xcrun", "--sdk", "macosx", "--show-sdk-path"]) && probe(["swiftc", "-version"]);
  if (probe !== spawnProbe) return check();
  vision ??= check();
  return vision;
}

export function defaultPhoto(env: Record<string, string | undefined> = process.env): string {
  return env["ASCIIKIT_PHOTO"] ?? "";
}
