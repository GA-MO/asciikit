import { mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { draw, type Picture } from "../skill/lib/draw.ts";
import { toAnsi, toHtml, toPng, toSvg, toText } from "../skill/lib/export.ts";
import { spin } from "../skill/lib/motion.ts";
import { levelOf, MODES, type Glyphs, type Mode, type Tone } from "../skill/lib/tone.ts";
import { loadScene } from "../skill/scripts/load.ts";

const SITE = import.meta.dir, BENCH = join(SITE, "..", "lab", "20-bench", "scenes");
const FRAMES = 36, FPS = 12, HEX = "0123456789abcdef";
const PRINT: Partial<Tone> = { ambient: 0.04, contrast: 1.8 };

type Tones = Record<Mode, Partial<Tone>>;
type Tile = { id: string; capability: string; layout: "half" | "strip"; kind: "still" | "motion" | "export"; cols: number | null; tone: Tones };
type MoreEntry = { id: string; title: string; span: "one" | "wide" | "big"; cols: number | null };

const GALLERY: Tile[] = [
  { id: "knot", capability: "Motion", layout: "half", kind: "motion", cols: 100, tone: { dark: {}, light: PRINT } },
  { id: "cherries", capability: "Gloss", layout: "half", kind: "still", cols: 96, tone: { dark: { ambient: 0.18 }, light: { exposure: -0.3 } } },
  { id: "infinity", capability: "Light along a curve", layout: "half", kind: "still", cols: null, tone: { dark: {}, light: PRINT } },
  { id: "links", capability: "Interlocking parts", layout: "half", kind: "still", cols: null, tone: { dark: {}, light: PRINT } },
  { id: "padlock", capability: "Export", layout: "strip", kind: "export", cols: 72, tone: { dark: {}, light: { exposure: -0.3 } } },
];

const MORE: MoreEntry[] = [
  { id: "still-life", title: "Still life: glass, gloss, a fading floor", span: "big", cols: null },
  { id: "torus-line", title: "Ring and line", span: "one", cols: 96 },
  { id: "iso-cube", title: "Isometric cube", span: "one", cols: 96 },
  { id: "materials", title: "Matte, glossy, glass", span: "wide", cols: null },
  { id: "edge-a", title: "Letter mark, edges", span: "one", cols: 96 },
  { id: "arc", title: "ARC, extruded", span: "wide", cols: null },
  { id: "cup", title: "Cup and saucer", span: "wide", cols: 96 },
  { id: "word-ascii", title: "Heavy lowercase", span: "wide", cols: 96 },
  { id: "cat", title: "Cat", span: "one", cols: 96 },
  { id: "solids-12", title: "Twelve solids, wide lens", span: "wide", cols: null },
];

type Text = { cols: number; rows: number; text: string[]; levels: number[][] };
type Box = { c0: number; c1: number; r0: number; r1: number };

function textOf(g: Glyphs): Text {
  const text: string[] = [], levels: number[][] = [];
  for (let r = 0; r < g.rows; r++) {
    const cells = g.cells.slice(r * g.cols, (r + 1) * g.cols);
    text.push(cells.map((c) => c?.ch ?? " ").join(""));
    levels.push(cells.map((c) => (c ? levelOf(c.level) : 0)));
  }
  return { cols: g.cols, rows: g.rows, text, levels };
}

function glyphsOf(p: Picture, mode: Mode): Text {
  if (p.kind !== "glyphs") throw new Error("the site shows glyph pictures only");
  return textOf(p.modes[mode]);
}

function inkBox(pictures: Text[], margin: number): Box {
  let c0 = Infinity, c1 = -Infinity, r0 = Infinity, r1 = -Infinity;
  for (const p of pictures)
    p.text.forEach((line, r) =>
      [...line].forEach((ch, c) => {
        if (ch === " ") return;
        c0 = Math.min(c0, c);
        c1 = Math.max(c1, c);
        r0 = Math.min(r0, r);
        r1 = Math.max(r1, r);
      }),
    );
  const first = pictures[0];
  if (!first || c0 === Infinity) throw new Error("the picture is empty");
  return { c0: Math.max(0, c0 - margin), c1: Math.min(first.cols - 1, c1 + margin), r0: Math.max(0, r0 - margin), r1: Math.min(first.rows - 1, r1 + margin) };
}

const pack = (p: Text, b: Box) => ({
  text: p.text.slice(b.r0, b.r1 + 1).map((t) => [...t].slice(b.c0, b.c1 + 1).join("")).join("\n"),
  levels: p.levels.slice(b.r0, b.r1 + 1).map((l) => l.slice(b.c0, b.c1 + 1).map((v) => HEX[v] ?? "0").join("")).join("\n"),
});

const sizeOf = (b: Box): [number, number] => [b.c1 - b.c0 + 1, b.r1 - b.r0 + 1];

function timed<T>(f: () => T): { value: T; ms: number } {
  const t0 = performance.now(), value = f();
  return { value, ms: Math.round(performance.now() - t0) };
}

const exportsOut: { format: string; mode: Mode; file: string; bytes: number }[] = [];
rmSync(join(SITE, "gallery", "export"), { recursive: true, force: true });

const tiles = [];
for (const t of GALLERY) {
  const file = join(SITE, "gallery", "scenes", `${t.id}.ts`), { name, prompt, scene } = await loadScene(file);
  const drawn = { dark: timed(() => draw(scene, t.cols, t.tone.dark)), light: timed(() => draw(scene, t.cols, t.tone.light)) };
  const pictures = { dark: glyphsOf(drawn.dark.value, "dark"), light: glyphsOf(drawn.light.value, "light") };
  const turn = (m: Mode) => spin(scene, FRAMES, t.cols, t.tone[m]).map((f) => glyphsOf(f, m));
  const frames = t.kind === "motion" ? { dark: turn("dark"), light: turn("light") } : null;
  const box = inkBox(frames ? [...frames.dark, ...frames.light] : [pictures.dark, pictures.light], 1);
  if (t.kind === "export")
    for (const m of MODES) {
      const dir = join(SITE, "gallery", "export", m), p = drawn[m].value;
      mkdirSync(dir, { recursive: true });
      const files: [string, string, string | Uint8Array][] = [["TXT", `${name}.txt`, toText(p, m)], ["ANSI", `${name}.ansi.txt`, toAnsi(p, m)], ["HTML", `${name}.html`, toHtml(p, m, prompt)], ["SVG", `${name}.svg`, toSvg(p, m)], ["PNG", `${name}.png`, toPng(p, m)]];
      for (const [format, f, body] of files) {
        writeFileSync(join(dir, f), body);
        exportsOut.push({ format, mode: m, file: ["export", m, f].join("/"), bytes: statSync(join(dir, f)).size });
      }
    }
  tiles.push({
    id: t.id,
    capability: t.capability,
    prompt,
    layout: t.layout,
    kind: t.kind,
    ms: { dark: drawn.dark.ms, light: drawn.light.ms },
    cols: pictures.dark.cols,
    crop: sizeOf(box),
    dark: pack(frames?.dark[0] ?? pictures.dark, box),
    light: pack(frames?.light[0] ?? pictures.light, box),
    ...(frames ? { frames: { fps: FPS, dark: frames.dark.map((f) => pack(f, box)), light: frames.light.map((f) => pack(f, box)) } } : {}),
  });
  console.log(`gallery ${t.id}: ${drawn.dark.ms} ms dark, ${drawn.light.ms} ms light${frames ? `, ${FRAMES} frames` : ""}`);
}
writeFileSync(join(SITE, "gallery", "gallery.js"), `export const TILES = ${JSON.stringify(tiles)};\nexport const EXPORTS = ${JSON.stringify(exportsOut)};\n`);

const more = [];
for (const e of MORE) {
  const { prompt, scene } = await loadScene(join(BENCH, `${e.id}.ts`));
  const pictures = { dark: glyphsOf(draw(scene, e.cols), "dark"), light: glyphsOf(draw(scene, e.cols, PRINT), "light") };
  const box = inkBox([pictures.dark, pictures.light], 1);
  more.push({ id: e.id, title: e.title, prompt, span: e.span, cols: pictures.dark.cols, crop: sizeOf(box), dark: pack(pictures.dark, box), light: pack(pictures.light, box) });
  console.log(`more ${e.id}: ${pictures.dark.cols} columns`);
}
writeFileSync(join(SITE, "more", "more.js"), `export const MORE = ${JSON.stringify(more)};\n`);
console.log(`gallery.js ${(statSync(join(SITE, "gallery", "gallery.js")).size / 1024).toFixed(0)} KB, more.js ${(statSync(join(SITE, "more", "more.js")).size / 1024).toFixed(0)} KB`);
