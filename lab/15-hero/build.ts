import { join } from "node:path";
import { buildPage } from "../14-webgl/build-page.ts";

const size = await buildPage({
  entry: join(import.meta.dir, "hero.ts"),
  out: join(import.meta.dir, "index.html"),
  title: "asciikit · hero",
  label: "A ring drawn in shaded ASCII characters that turns slowly and changes into a sphere, a heart and a cube, then back into the ring",
  cols: 120,
  fields: {},
});
console.log(`wrote lab/15-hero/index.html (${(size / 1024).toFixed(0)} KB)`);
