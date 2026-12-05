import { statSync } from "node:fs";
import { join } from "node:path";
import type { Exhibit, ExhibitCard } from "../core/exhibit.ts";
import { GL_SCENES } from "../14-webgl/gl-scenes.ts";
import { sceneById } from "../scenes.ts";
import { ANIMS, ANIM_IDS } from "./anims.ts";
import { STILL_SCENES } from "./stills.ts";

const size = (file: string) => {
  const bytes = statSync(join(import.meta.dir, file)).size;
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(2)} MB`;
};
const video = (clip: string, still: number, label: string) =>
  `<video src="19-tone/clips/${clip}.mp4" poster="19-tone/clips/${clip}.png" muted loop playsinline autoplay preload="auto" aria-label="${label}" onplay="if(matchMedia('(prefers-reduced-motion: reduce)').matches){this.pause();this.currentTime=${still}}"></video>`;

export const exhibit: Exhibit = {
  id: "19-tone",
  title: "Light, tone and a light background",
  verdict:
    "Brightness, contrast, midtones, ambient and light strength as render options in Bun and live in the browser. A light mode on cream inverts the ramp (lit faces sparse, shadows dense) and keeps every silhouette with a contour glyph. The photo is drawn in half blocks on both backgrounds, in its own greys rather than inverted. HTML and SVG exports carry both versions and follow prefers-color-scheme. Four light animations (orbit, breathe, spotlight, follow) run at the display's 60 fps at 120×68 on both backgrounds, with the same per-scene pose, light and edge cells as the stills; the cube's point light gives each face a gradient, so a moving light sweeps across a face instead of flipping it in one frame.",
  cards: async (): Promise<ExhibitCard[]> => [
    {
      label: "Light and tone · live demo",
      caption: "WebGL2 · sliders, background and light animation · follows your colour scheme",
      wide: true,
      html: `<iframe src="19-tone/index.html?cols=96&amp;embed" title="Light and tone demo" loading="lazy"></iframe>`,
    },
    ...ANIM_IDS.flatMap((id) =>
      (["dark", "light"] as const).map((mode) => ({
        label: `${ANIMS[id].label} · ${mode} · clip`,
        caption: `${GL_SCENES[ANIMS[id].clip].title} · ${ANIMS[id].seconds} s loop · 60 fps · ${size(join("clips", `${id}-${mode}.mp4`))}`,
        scene: ANIMS[id].clip,
        html: video(`${id}-${mode}`, ANIMS[id].still, `${GL_SCENES[ANIMS[id].clip].title} in shaded ASCII on a ${mode} background: ${ANIMS[id].about}`),
      })),
    ),
    ...STILL_SCENES.flatMap((scene) =>
      (["dark", "light"] as const).map((mode) => ({
        label: `${sceneById(scene).title} · ${mode} background`,
        caption: `SVG export · ${sceneById(scene).kind === "photo" ? "half blocks in the photo's own greys" : "default tone"} · ${size(join("shots", `${scene}-${mode}.svg`))}`,
        scene,
        html: `<img src="19-tone/shots/${scene}-${mode}.svg" alt="${sceneById(scene).title} in ${sceneById(scene).kind === "photo" ? "half blocks" : "shaded ASCII"} on a ${mode} background" loading="lazy">`,
      })),
    ),
    {
      label: "Torus · auto background",
      caption: `one SVG, both glyph sets, picked by prefers-color-scheme · ${size(join("shots", "torus-auto.svg"))}`,
      scene: "torus",
      html: `<img src="19-tone/shots/torus-auto.svg" alt="Torus in shaded ASCII, dark or light to match your system" loading="lazy">`,
    },
  ],
};
