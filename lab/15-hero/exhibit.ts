import { statSync } from "node:fs";
import { join } from "node:path";
import type { Exhibit } from "../core/exhibit.ts";
import { LOOP } from "./timeline.ts";

const mb = (file: string) => (statSync(join(import.meta.dir, "clips", file)).size / 1024 / 1024).toFixed(1);
const video = (file: string, label: string) =>
  `<video src="15-hero/clips/${file}" poster="15-hero/clips/${file.replace(".webm", "-poster.png")}" muted loop playsinline autoplay preload="auto" aria-label="${label}" onplay="if(matchMedia('(prefers-reduced-motion: reduce)').matches)this.pause()"></video>`;

export const exhibit: Exhibit = {
  id: "15-hero",
  title: "Landing-page hero",
  verdict:
    "Built on 14: the light paints the ring in cell by cell, then it morphs through sphere, heart and cube in a 12 s loop that ends where it began. Usable as a hero today as a live canvas or as a 3 MB clip. With reduced motion it shows the ring at rest.",
  cards: async () => [
    {
      label: "Hero loop · recorded clip",
      caption: `${LOOP} s seamless loop · 60 fps · ${mb("hero-loop.webm")} MB webm`,
      wide: true,
      html: video("hero-loop.webm", "A ring of shaded ASCII characters that morphs into a sphere, a heart and a cube"),
    },
    {
      label: "Hero intro · recorded clip",
      caption: `cells climb the ramp in from the light · ${mb("hero-intro.webm")} MB webm`,
      html: video("hero-intro.webm", "Shaded ASCII cells appearing from the upper left until they form a ring"),
    },
    {
      label: "Hero · live page",
      caption: "live WebGL2 · the light follows the pointer",
      html: `<iframe src="15-hero/index.html?cols=96&amp;intro=skip" title="Live ASCII hero"></iframe>`,
    },
    {
      label: "Hero · prefers-reduced-motion",
      caption: "reduced motion: the ring at rest, no movement",
      html: `<iframe src="15-hero/index.html?cols=96&amp;motion=reduce" title="ASCII hero as shown with reduced motion"></iframe>`,
    },
  ],
};
