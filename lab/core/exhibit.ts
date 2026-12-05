import type { SceneId } from "../scenes.ts";

export type ExhibitCard = {
  label: string;
  caption: string;
  html: string;
  scene?: SceneId;
  wide?: boolean;
};

export type Exhibit = {
  id: string;
  title: string;
  verdict: string;
  cards: () => Promise<ExhibitCard[]>;
};
