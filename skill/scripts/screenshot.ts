import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { screenshot, type Scheme } from "./browser.ts";

const USAGE = `usage: node scripts/screenshot.ts <file.html | file.svg> [more ...] [--out <dir>] [--scheme dark|light|both] [--width <px>]
Opens each file in headless Chrome, Edge or Chromium and saves <name>-shot-dark.png and <name>-shot-light.png beside it (or in --out).
  --scheme  the viewer's colour setting to emulate, default both (writes <name>-shot-dark.png and <name>-shot-light.png; an SVG gives <name>-svg-shot-*.png)
  --width   window width in pixels, 320 to 4096, default 1024`;

class UsageError extends Error {}

type Options = { files: string[]; out: string | null; schemes: Scheme[]; width: number };

function parse(argv: string[]): Options {
  const o: Options = { files: [], out: null, schemes: ["dark", "light"], width: 1024 };
  const seen = new Set<string>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (!arg.startsWith("--")) {
      o.files.push(arg);
      continue;
    }
    const eq = arg.indexOf("=");
    const flag = arg.slice(2, eq < 0 ? undefined : eq);
    if (seen.has(flag)) throw new UsageError(`--${flag} is given twice`);
    seen.add(flag);
    const raw = eq < 0 ? argv[++i] : arg.slice(eq + 1);
    if (raw === undefined || raw === "" || (eq < 0 && raw.startsWith("--"))) throw new UsageError(`--${flag} needs a value`);
    if (flag === "out") o.out = raw;
    else if (flag === "scheme") {
      if (raw !== "dark" && raw !== "light" && raw !== "both") throw new UsageError(`--scheme must be dark, light or both, got ${JSON.stringify(raw)}`);
      o.schemes = raw === "both" ? ["dark", "light"] : [raw];
    } else if (flag === "width") {
      const n = Number(raw);
      if (!/^\d+$/.test(raw) || n < 320 || n > 4096) throw new UsageError(`--width must be a whole number from 320 to 4096, got ${JSON.stringify(raw)}`);
      o.width = n;
    } else throw new UsageError(`unknown option ${JSON.stringify(arg)}. Options: --out, --scheme, --width`);
  }
  if (o.files.length === 0) throw new UsageError("name at least one .html or .svg file");
  return o;
}

function heightFor(file: string, width: number): number {
  if (extname(file) === ".svg") {
    const m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(readFileSync(file, "utf8"));
    if (m) return Math.round((width * Number(m[2])) / Number(m[1]));
  }
  const ratio = /min\(100vw, ([\d.]+) \* 100vh\)/.exec(readFileSync(file, "utf8"));
  return Math.round(width / (ratio ? Number(ratio[1]) : 1.425));
}

try {
  const o = parse(process.argv.slice(2));
  for (const f of o.files) {
    const file = resolve(f);
    if (!existsSync(file)) throw new UsageError(`no file at ${file}`);
    if (![".html", ".svg"].includes(extname(file))) throw new UsageError(`${file} must be .html or .svg`);
    const dir = resolve(o.out ?? dirname(file));
    mkdirSync(dir, { recursive: true });
    for (const scheme of o.schemes) {
      const png = join(dir, `${basename(file, extname(file))}${extname(file) === ".svg" ? "-svg" : ""}-shot${o.schemes.length > 1 ? `-${scheme}` : ""}.png`);
      screenshot(file, png, o.width, heightFor(file, o.width), scheme);
      console.log(png);
    }
  }
} catch (e) {
  if (!(e instanceof UsageError)) throw e;
  console.error(`${e.message}\n\n${USAGE}`);
  process.exitCode = 2;
}
