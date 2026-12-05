import { blend, box, sphere, torus, type Scene, type Shape } from "../lib/scene.ts";

export const prompt = "One polished form that never sits still: a ball swells into a thick ring, the ring folds into a rounded cube, and the cube melts back into the ball, turning slowly the whole time. Point light from the upper left with a hard highlight sliding over the surface; a gallery-plinth calm.";

const forms: Shape[] = [
  sphere(1),
  torus(0.82, 0.36).rotate(62, 0, 0),
  box([1.5, 1.5, 1.5], 0.3).rotate(0, 45, 0).rotate(35.26, 0, 0),
];

const ease = (u: number) => u * u * (3 - 2 * u);

export const scene = (t: number): Scene => {
  const at = t * forms.length, k = Math.floor(at) % forms.length, u = ease(Math.min(1, (at - Math.floor(at)) * 1.6));
  const from = forms[k] ?? sphere(1), to = forms[(k + 1) % forms.length] ?? sphere(1);
  return {
    parts: [blend(from, to, u).gloss().rotate(0, 360 * t, 0)],
    light: "upper-left",
    tone: { ambient: 0.1 },
    cols: 80,
    aspect: 1.2,
  };
};
