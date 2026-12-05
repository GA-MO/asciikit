import { runCli, type Method } from "../core/method.ts";
import { gridFor } from "../core/frame.ts";
import { halfBlockArt } from "../05-unicode/unicode.ts";
import { photoField } from "../09-photo/photo.ts";
import type { Scene } from "../scenes.ts";
import { hybrid } from "./mapper.ts";
import { BASELINE, type LookId, type Params } from "./params.ts";
import { fieldOf } from "./render.ts";
import { TUNED, apply } from "./rounds.ts";
import { directed } from "./direction.ts";

const framed = (look: LookId) => (scene: Scene) => apply(TUNED, { look, cols: 64, rows: 0, torus: scene.id === "torus" ? { zoom: 0.9 } : {} });

export const toneOnly = (look: LookId): Params => ({
  ...BASELINE,
  look,
  gamma: TUNED.gamma,
  gain: BASELINE.gain,
  black: TUNED.black,
  lift: TUNED.lift,
  blank: TUNED.blank,
  fg: TUNED.fg,
  ramp: TUNED.ramp,
  edgeSet: TUNED.edgeSet,
  lineGain: TUNED.lineGain,
  lineLit: TUNED.lineLit,
});

const photoGrid = gridFor("tight", 64);

const photoMode = async (scene: Scene) => {
  if (scene.kind !== "photo") throw new Error(`photo mode needs the photo scene, got ${scene.id}`);
  return halfBlockArt(await photoField(scene.source, photoGrid));
};

export const renderWith = (params: (scene: Scene) => Params) => async (scene: Scene) => {
  const p = params(scene);
  return (await hybrid(p))(await fieldOf(scene, p));
};

const render = (look: LookId) => async (scene: Scene) => {
  const p = framed(look)(scene);
  return (await hybrid(p))(await fieldOf(scene, p));
};

export const method: Method = {
  id: "13-hillclimb",
  title: "Hill-climbed to the reference",
  timed: "render",
  verdict: "28 rounds against the reference image: face-on ring turned 0.4 rad, grazing light from the left, density only, ramp capped at #, the line shaded on its own, flat dark cells peeled from the outside. Close to the reference on the torus, but its light does not suit the other scenes, so the tone variant takes only the tone and line and art-directs three scenes: an isometric cube with each face lit to its own tone and its edges drawn (under a moving light the faces get a gradient so they sweep instead of flipping), the word turned nearly to face the camera at 1.5x, and the heart face-on, lit from above.",
  variants: [
    { id: "tone", label: "RECOMMENDED · tuned tone and line, own pose and light for the cube, word and heart, photo in half blocks (named 7 of 7 blind)", render: async (scene) => (scene.kind === "photo" ? photoMode(scene) : renderWith((sc) => directed(toneOnly("spaced"), sc.id))(scene)) },
    { id: "tuned", label: "not recommended · torus-only tuning (grazing light), tight cells: the light leaves other scenes as a lit sliver", render: render("tight") },
    { id: "tuned-spaced", label: "not recommended · torus-only tuning, spaced cells: same light, same slivers", render: render("spaced") },
  ],
};

if (import.meta.main) await runCli(method, import.meta.dir);
