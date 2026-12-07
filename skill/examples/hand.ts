import { hand, type Scene } from "../lib/scene.ts";

export const prompt = "A life-size human hand closing from an open palm into a fist and opening again, the little finger first and the index last, knuckles rising as each finger folds; the forearm runs out of the bottom of a tall frame. Key light from the upper left, soft fill on a dark field. Mood: a quiet anatomy study.";

export const scene = (t: number): Scene => {
  const closing = t < 0.5, k = closing ? t * 2 : (t - 0.5) * 2;
  return {
    parts: [hand({ pose: closing ? "open" : "fist", to: closing ? "fist" : "open", t: k, forearm: 0.5, joints: { "arm.yaw": -15 } }).body],
    light: "upper-left",
    tone: { ambient: 0.16, exposure: -0.2 },
    cols: 80,
    aspect: 0.8,
  };
};
