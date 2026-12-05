import type { SceneId } from "../scenes.ts";
import { apply, type Try } from "./rounds.ts";
import type { Params } from "./params.ts";

export type Use = "still" | "motion";
export type Direction = { id: string; scene: SceneId; change: string; tries: Try[]; pick: number | null; only?: Use };

export const DIRECTIONS: Direction[] = [
  {
    id: "c1",
    scene: "cube",
    change: "faces: top and left both read as # and the right face fades into the field, so the outline is a shield",
    tries: [
      { label: "directional light solved for top 0.92, left 0.6, right 0.32, no specular", patch: { directional: true, light: [-0.287, 0.517, -0.806], diffuse: 0.973, spec: 0 } },
    ],
    pick: 0,
  },
  {
    id: "c2",
    scene: "cube",
    change: "pose: the scene's cube is turned 35.5 degrees, so the left face is a narrow sliver and the bottom corner sits off centre",
    tries: [
      { label: "isometric: turned 45 degrees, tipped 35.3, light solved for top 0.95, left 0.55, right 0.25", patch: { stage: { turns: [["x", 0.615], ["y", 0.165], ["x", -0.55]], zoom: 1 }, light: [-0.215, 0.512, -0.832], diffuse: 0.978 } },
      { label: "isometric, left 0.5, right 0.22", patch: { stage: { turns: [["x", 0.615], ["y", 0.165], ["x", -0.55]], zoom: 1 }, light: [-0.2, 0.559, -0.805], diffuse: 0.954 } },
    ],
    pick: 0,
  },
  {
    id: "c3",
    scene: "cube",
    change: "edges: the faces differ, but nothing marks where they meet, so the corners still read soft",
    tries: [
      { label: "cells that straddle two faces at tone 0 (drawn as the ramp's first mark, .)", patch: { crease: { below: 0.985, tone: 0 } } },
      { label: "cells that straddle two faces at half tone", patch: { crease: { below: 0.985, tone: 0.5 } } },
      { label: "cells that straddle two faces brighter", patch: { crease: { below: 0.985, tone: 1.4 } } },
    ],
    pick: 1,
  },
  {
    id: "c4",
    scene: "cube",
    change: "motion: under the directional light each face is one tone, so when 19 moves the light a whole face changes glyph in one frame (up to 1,345 cells against a median of 221 in the follow clip)",
    tries: [
      { label: "point light on the solved direction, 7 units out, falloff 6.2, fitted to the same face means (top 0.9, left 0.52, right 0.24)", patch: { directional: false, light: [-1.22, 2.39, -6.45], falloff: 6.2, diffuse: 1.07 } },
      { label: "the same, 6.8 units out, plus a weak broad specular (0.2 at power 6.5)", patch: { directional: false, light: [-1.12, 2.29, -6.37], falloff: 6.1, diffuse: 1.065, spec: 0.2, specPow: 6.5 } },
      { label: "closer, 4.4 units out, refitted: the right face turns away from the light and drops to the ambient", patch: { directional: false, light: [-1.97, 2.1, -3.33], falloff: 4, diffuse: 0.97, spec: 0.14, specPow: 3 } },
      { label: "6.9 units out, refitted for a darker right face (0.22), specular 0.27 at power 4.2", patch: { directional: false, light: [-1.32, 2.39, -6.35], falloff: 6, diffuse: 1.04, spec: 0.27, specPow: 4.2 } },
    ],
    pick: 3,
    only: "motion",
  },
  {
    id: "w1",
    scene: "word",
    change: "the word spans 34 of 64 columns, its x-height is 8 rows, and the turned sides fill the counters",
    tries: [
      { label: "front-facing, 1.6x", patch: { stage: { turns: [["x", 0.12], ["y", 0.28]], zoom: 1.6 } } },
      { label: "turned a third as far, 1.6x", patch: { stage: { turns: [["y", -0.1], ["x", -0.05], ["x", 0.12], ["y", 0.28]], zoom: 1.6 } } },
      { label: "turned a third as far, 1.6x, frontal directional light, no specular", patch: { stage: { turns: [["y", -0.1], ["x", -0.05], ["x", 0.12], ["y", 0.28]], zoom: 1.6 }, directional: true, light: [-0.35, 0.45, -0.82], diffuse: 0.95, spec: 0 } },
      { label: "turned a third as far, 1.75x, frontal directional light, no specular", patch: { stage: { turns: [["y", -0.1], ["x", -0.05], ["x", 0.12], ["y", 0.28]], zoom: 1.75 }, directional: true, light: [-0.35, 0.45, -0.82], diffuse: 0.95, spec: 0 } },
      { label: "turned a third as far, 1.5x, frontal directional light, no specular", patch: { stage: { turns: [["y", -0.1], ["x", -0.05], ["x", 0.12], ["y", 0.28]], zoom: 1.5 }, directional: true, light: [-0.35, 0.45, -0.82], diffuse: 0.95, spec: 0 } },
    ],
    pick: 4,
  },
  {
    id: "h1",
    scene: "heart",
    change: "the heart is turned 0.45 rad, so the right lobe and the notch merge into a round top, and the flat lower face is one band of -",
    tries: [
      { label: "face-on", patch: { stage: { turns: [["y", -0.45]], zoom: 1 } } },
      { label: "turned 0.15", patch: { stage: { turns: [["y", -0.3]], zoom: 1 } } },
      { label: "turned 0.15, light closer (falloff across the flat face)", patch: { stage: { turns: [["y", -0.3]], zoom: 1 }, light: [-1.6, 1.9, -2.2], falloff: 3 } },
      { label: "turned 0.15, light closer, rim 0.35", patch: { stage: { turns: [["y", -0.3]], zoom: 1 }, light: [-1.6, 1.9, -2.2], falloff: 3, rim: 0.35 } },
      { label: "turned 0.15, light high above the lobes", patch: { stage: { turns: [["y", -0.3]], zoom: 1 }, light: [-1.2, 4, -2.2], falloff: 4.5 } },
      { label: "turned 0.15, light high above the lobes, gamma 1.1", patch: { stage: { turns: [["y", -0.3]], zoom: 1 }, light: [-1.2, 4, -2.2], falloff: 4.5, gamma: 1.1 } },
      { label: "turned 0.15, light high above the lobes, no rim, ao 5", patch: { stage: { turns: [["y", -0.3]], zoom: 1 }, light: [-1.2, 4, -2.2], falloff: 4.5, rim: 0, ao: 5 } },
      { label: "turned 0.15, light high above the lobes, rim -0.4", patch: { stage: { turns: [["y", -0.3]], zoom: 1 }, light: [-1.2, 4, -2.2], falloff: 4.5, rim: -0.4 } },
      { label: "face-on, 1.1x, close light above the middle, broad specular on each lobe", patch: { stage: { turns: [["y", -0.45]], zoom: 1.1 }, light: [0, 2.6, -2.4], falloff: 3.2, spec: 0.8, specPow: 20 } },
      { label: "face-on, 1.1x, close light above and left, broad specular", patch: { stage: { turns: [["y", -0.45]], zoom: 1.1 }, light: [-0.9, 2.6, -2.4], falloff: 3.2, spec: 0.8, specPow: 20 } },
      { label: "turned 0.15, 1.1x, close light above and left, broad specular", patch: { stage: { turns: [["y", -0.3]], zoom: 1.1 }, light: [-0.9, 2.6, -2.4], falloff: 3.2, spec: 0.8, specPow: 20 } },
      { label: "face-on, 1.1x, close light above and left, broad specular, ao 5", patch: { stage: { turns: [["y", -0.45]], zoom: 1.1 }, light: [-0.9, 2.6, -2.4], falloff: 3.2, spec: 0.8, specPow: 20, ao: 5 } },
      { label: "face-on, 1.1x, close light above, a little left, broad specular", patch: { stage: { turns: [["y", -0.45]], zoom: 1.1 }, light: [-0.45, 2.6, -2.4], falloff: 3.2, spec: 0.8, specPow: 20 } },
      { label: "face-on, 1.15x, close light above, a little left, broad specular, falloff 2.8", patch: { stage: { turns: [["y", -0.45]], zoom: 1.15 }, light: [-0.45, 2.6, -2.4], falloff: 2.8, spec: 0.8, specPow: 20 } },
    ],
    pick: 12,
  },
  {
    id: "h2",
    scene: "heart",
    change: "framing: at 1.1x the heart's tip reaches the last row of the frame, so the point is cut",
    tries: [{ label: "same pose and light at 1.0x, the tip clears the bottom row", patch: { stage: { turns: [["y", -0.45]], zoom: 1 } } }],
    pick: 0,
  },
  {
    id: "p1",
    scene: "photo",
    change: "photo: red feathers, the white face patch and the yellow beak all land in the middle of the ramp, so the head reads as a lumpy blob",
    tries: [
      { label: "gamma 1.6: darker mid tones, the face patch and beak stay bright", patch: { gamma: 1.6 } },
      { label: "gamma 1.6, gain 1.3", patch: { gamma: 1.6, gain: 1.3 } },
      { label: "gamma 2.2, gain 1.4", patch: { gamma: 2.2, gain: 1.4 } },
    ],
    pick: null,
  },
];

export const directed = (base: Params, scene: SceneId, upTo = DIRECTIONS.length, use: Use = "still"): Params =>
  DIRECTIONS.slice(0, upTo).reduce((p, d) => (d.scene === scene && d.pick !== null && (d.only ?? use) === use ? apply(p, d.tries[d.pick]!.patch) : p), base);
