import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { basename, join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const listed = Bun.spawnSync(["git", "ls-files", "-z"], { cwd: ROOT });
const tracked = listed.exitCode === 0 ? new TextDecoder().decode(listed.stdout).split("\0").filter(Boolean) : [];
const BINARY = /\.(png|gif|webm|mp4|jpe?g|heic|heif|webp|bmp|ico|lockb)$/i;
const STOCK = /user\s*pictures/i;

describe("every picture in the repo is our own", () => {
  test("git lists the tracked files", () => expect(tracked.length).toBeGreaterThan(50));
  test("no tracked file outside a README points at the macOS stock pictures", () => {
    const hits = tracked.filter((f) => basename(f) !== "README.md" && !BINARY.test(f) && STOCK.test(readFileSync(join(ROOT, f), "utf8")));
    expect(hits).toEqual([]);
  });
  test("no original photo formats are tracked", () => expect(tracked.filter((f) => /\.(heic|heif|jpe?g)$/i.test(f))).toEqual([]));
  test("no tracked file is named after a stock picture", () => expect(tracked.filter((f) => /parrot|sunflower|owl-edge/i.test(basename(f)))).toEqual([]));
});
