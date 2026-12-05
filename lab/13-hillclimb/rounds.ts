import { ROUNDS } from "./log.ts";
import { BASELINE, type Params, type Torus } from "./params.ts";

export { ROUNDS };

export type Patch = Partial<Omit<Params, "torus">> & { torus?: Partial<Torus> };
export type Try = { label: string; patch: Patch };
export type Round = { id: string; change: string; tries: Try[]; pick: number | null };

export const apply = (p: Params, patch: Patch): Params => ({ ...p, ...patch, torus: { ...p.torus, ...patch.torus } });


export function baseOf(index: number): Params {
  let p = BASELINE;
  for (const r of ROUNDS.slice(0, index)) if (r.pick !== null) p = apply(p, r.tries[r.pick]!.patch);
  return p;
}

export const TUNED = baseOf(ROUNDS.length);
