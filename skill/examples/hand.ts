import { mesh, type Scene } from "../lib/scene.ts";

export const prompt = "A life-size human hand closing from an open palm into a fist and opening again, the little finger first and the index last, knuckles rising as each finger folds, the wrist running out of the bottom of a tall frame. Key light from the upper left, a rim light behind on a dark field. Mood: a quiet anatomy study.";

export const scene = (t: number): Scene => {
  const closing = t < 0.5, k = closing ? t * 2 : (t - 0.5) * 2;
  return {
    parts: [mesh("hand", { pose: closing ? "open" : "fist", to: closing ? "fist" : "open", t: k, view: { yaw: -15 } }).body],
    light: "upper-left",
    tone: { ambient: 0.14, rim: 0.9 },
    cols: 96,
    aspect: 0.8,
  };
};
