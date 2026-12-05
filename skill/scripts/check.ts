import { colsOf, draw } from "../lib/draw.ts";
import { toText } from "../lib/export.ts";
import { solidExtent } from "../lib/raymarch.ts";
import { RULES, coverage, thinParts, untoned } from "../lib/readable.ts";
import { Shape } from "../lib/scene.ts";
import { solidOf } from "../lib/solid.ts";
import { UsageError, loadScene, sceneFiles } from "./load.ts";

const USAGE = `usage: node scripts/check.ts <scene.ts | folder> [more ...]
Draws each scene at its own columns (64 when it names none) and reports what will not read: parts too thin to show,
letters too small, a subject mostly in shadow, an empty picture. Exit 0: fine or warnings only, 1: an error.`;

async function main(argv: string[]): Promise<number> {
  const flag = argv.find((a) => a.startsWith("--"));
  if (flag) throw new UsageError(`check.ts takes no options, got ${flag}`);
  if (argv.length === 0) throw new UsageError("name at least one scene file");
  const files = sceneFiles(argv);
  if (files.length === 0) throw new UsageError(`no .ts or .mts scene files in ${argv.join(", ")}`);
  let errors = 0;
  for (const file of files) {
    const notes: string[] = [], asides: string[] = [];
    try {
      const { name, scene } = await loadScene(file);
      const picture = draw(scene);
      const cov = coverage(picture);
      if (cov.cells === 0) throw new Error("the picture is empty: nothing landed in any cell");
      if (scene.kind === "solid") {
        const solid = solidOf(scene.parts.map((p) => p.node)), box = solidExtent(solid);
        notes.push(...thinParts(scene.parts.map((p) => p.node), box.hi[1] - box.lo[1], colsOf(scene)));
        if (cov.shadow > RULES.shadow) {
          const lit = coverage(draw({ ...scene, parts: scene.parts.map((p) => new Shape(untoned(p.node))) }));
          if (lit.shadow > RULES.shadow) notes.push(`${Math.round(lit.shadow * 100)}% of the subject is in shadow (the darkest mark, ., even with every part at full tone). Turn the subject toward the light, pick another light, or raise ambient in the scene's tone.`);
          else asides.push(`${Math.round(cov.shadow * 100)}% of the subject is the darkest mark (.) because of the dark tones you chose. Fine for a dark backing or details; if the whole subject is dark, it reads as a shadow, so raise exposure in the scene's tone.`);
        }
      }
      console.log(`\n${toText(picture, "dark")}\n${name}: ${cov.cells} cells, spans ${cov.spanCols} of ${cov.cols} columns and ${cov.spanRows} of ${cov.rows} rows`);
      console.log(notes.length ? notes.map((n) => `  warning: ${n}`).join("\n") : "  ok: nothing found that will not read");
      for (const a of asides) console.log(`  note: ${a}`);
    } catch (e) {
      if (e instanceof UsageError) throw e;
      errors++;
      console.log(`\n${file}\n  error: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return errors > 0 ? 1 : 0;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (e) {
  if (!(e instanceof UsageError)) throw e;
  console.error(`${e.message}\n\n${USAGE}`);
  process.exitCode = 2;
}
