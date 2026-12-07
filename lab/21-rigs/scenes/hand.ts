import { hand, type HandPose, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "A human hand making a peace sign, life-size and close, the forearm running out of the bottom of a tall frame: real bone lengths, knuckles, the thumb folded over the ring finger. Key light from the upper left, soft fill, a dark field. Mood: the hero of a product page.";

const pose = (process.env.ASCIIKIT_HAND ?? "peace") as HandPose;

export const scene: Scene = {
  parts: [hand({ pose, forearm: 0.45 }).body],
  light: "upper-left",
  tone: { ambient: 0.16, exposure: -0.2 },
  cols: 80,
  aspect: 0.8,
};
