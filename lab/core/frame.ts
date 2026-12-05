export const MONO = `Menlo, Consolas, "DejaVu Sans Mono", "Liberation Mono", monospace`;

export const FRAME_ASPECT = 1.425;
export const CAMERA_Z = -5;
export const FOCAL = 0.3;
export const LIGHT: [number, number, number] = [-3, 3.5, -3.5];

export const LOOK_IDS = ["spaced", "tight", "braille"] as const;
export type Look = (typeof LOOK_IDS)[number];

export const LOOKS: Record<Look, { advance: number; spacing: number; line: number; sx: number; sy: number }> = {
  spaced: { advance: 0.602, spacing: 0.3, line: 1.125, sx: 8, sy: 10 },
  tight: { advance: 0.602, spacing: 0, line: 1, sx: 6, sy: 10 },
  braille: { advance: 0.684, spacing: 0, line: 1, sx: 8, sy: 12 },
};

export type Grid = { cols: number; rows: number; sx: number; sy: number };

export const cellWidth = (look: Look) => LOOKS[look].advance + LOOKS[look].spacing;

export function gridFor(look: Look, cols: number): Grid {
  const l = LOOKS[look];
  if (!Number.isInteger(cols) || cols < 8 || cols > 400) throw new Error(`cols must be an integer from 8 to 400, got ${cols}`);
  const rows = Math.max(4, Math.round((cols * cellWidth(look)) / (l.line * FRAME_ASPECT)));
  return { cols, rows, sx: l.sx, sy: l.sy };
}
