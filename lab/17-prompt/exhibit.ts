import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { artPre } from "../core/art.ts";
import type { Exhibit, ExhibitCard } from "../core/exhibit.ts";
import { drawScene, loadSceneFile } from "./draw.ts";

type Judged = { recognised: boolean; guess: string };

const SCENES = join(import.meta.dir, "scenes");
const RESULTS = join(import.meta.dir, "results.json");
const EXAMPLE = "example.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function readResults(): Promise<Map<string, Judged>> {
  const out = new Map<string, Judged>();
  if (!existsSync(RESULTS)) return out;
  const raw: unknown = await Bun.file(RESULTS).json();
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error(`${RESULTS} must be an object { "<file name>": { recognised, guess } }`);
  const entries: [string, unknown][] = Object.entries(raw);
  for (const [file, v] of entries) {
    const recognised = typeof v === "object" && v !== null && "recognised" in v ? v.recognised : undefined;
    const guess = typeof v === "object" && v !== null && "guess" in v ? v.guess : undefined;
    if (typeof recognised !== "boolean" || typeof guess !== "string") throw new Error(`${RESULTS}: "${file}" must be { "recognised": boolean, "guess": string }`);
    out.set(file.replace(/\.ts$/, ""), { recognised, guess });
  }
  return out;
}

const verdictOf = (j: Judged | undefined) => (j ? `${j.recognised ? "recognised" : "not recognised"}: judge saw "${j.guess}"` : "not judged yet");

async function card(file: string, caption: (ms: number) => string): Promise<ExhibitCard> {
  try {
    const { prompt, scene } = await loadSceneFile(join(SCENES, file));
    const { art, ms } = await drawScene(scene, 64);
    return { label: prompt, caption: caption(ms.field + ms.mapper), html: artPre(art) };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { label: file, caption: "failed to render", html: `<pre style="white-space:pre-wrap;color:#d77;font:12px/1.5 monospace;margin:0">${esc(msg)}</pre>` };
  }
}

export const exhibit: Exhibit = {
  id: "17-prompt",
  title: "Prompt to scene",
  verdict: "Pending the blind test: a model that has only API.md writes one scene per Thai prompt, and a judge names each picture without seeing the prompt.",
  cards: async () => {
    const results = await readResults();
    const files = existsSync(SCENES) ? readdirSync(SCENES).filter((f) => f.endsWith(".ts") && f !== EXAMPLE).sort() : [];
    const cards: ExhibitCard[] = [];
    for (const f of files) cards.push(await card(f, () => verdictOf(results.get(f.replace(/\.ts$/, "")))));
    cards.push(await card(EXAMPLE, (ms) => `worked example in API.md · ${Math.round(ms)} ms`));
    return cards;
  },
};
