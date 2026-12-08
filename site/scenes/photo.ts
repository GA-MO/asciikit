import { join } from "node:path";
import type { Scene } from "../../skill/lib/scene.ts";

export const prompt = "Turn this photo of a stone cairn into half blocks, 72 columns wide, keeping the soft window light and the long shadow.";

export const scene: Scene = { photo: join(import.meta.dir, "..", "art", "photo-source.png"), cols: 72, aspect: 0.8 };
