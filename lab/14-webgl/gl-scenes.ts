export const GL_SCENE_IDS = ["torus", "sphere", "cube", "heart", "logo", "word"] as const;
export type GlSceneId = (typeof GL_SCENE_IDS)[number];
export type FlatId = "logo" | "word";

export type Motion = "turn" | "sway";

export type GlScene = {
  id: GlSceneId;
  index: number;
  title: string;
  motion: Motion;
  flat: FlatId | null;
};

export const GL_SCENES: Record<GlSceneId, GlScene> = {
  torus: { id: "torus", index: 0, title: "Torus + line", motion: "turn", flat: null },
  sphere: { id: "sphere", index: 1, title: "Sphere", motion: "turn", flat: null },
  cube: { id: "cube", index: 2, title: "Cube", motion: "turn", flat: null },
  heart: { id: "heart", index: 3, title: "Heart", motion: "turn", flat: null },
  logo: { id: "logo", index: 4, title: "Logo letter", motion: "sway", flat: "logo" },
  word: { id: "word", index: 5, title: "Word", motion: "sway", flat: "word" },
};

export const isGlSceneId = (s: string): s is GlSceneId => GL_SCENE_IDS.some((id) => id === s);

export type FlatField = { w: number; h: number; tilt: [number, number]; depth: number; data: string };
export type FlatFields = Partial<Record<FlatId, FlatField>>;

export const SD_RANGE = 64;
export const FIELD_W = 500;
export const FIELD_H = 351;
