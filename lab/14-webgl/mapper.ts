export const RAMP = " .:-=+*#%@";
export const EDGE_SET = " .,:;'\"`-_~=+*/\\|()<>^";
export const GLYPHS = [...new Set([...RAMP, ...EDGE_SET])].join("");
export const EDGE_GLYPHS = [...EDGE_SET].filter((ch) => ch !== " ");

const STAGGER = 0.05;
export const INNER: [number, number][] = [
  [0.27, 0.2 - STAGGER], [0.73, 0.2 + STAGGER],
  [0.27, 0.5 - STAGGER], [0.73, 0.5 + STAGGER],
  [0.27, 0.8 - STAGGER], [0.73, 0.8 + STAGGER],
];
export const OUTER: [number, number][] = INNER.map(([x, y]) => [x + (x - 0.5) * 1.15, y + (y - 0.5) * 1.15]);
export const RADIUS = 0.26;
export const CONTRAST = { global: 1.6, directional: 2.2 };
export const EDGE_DEPTH = 0.35;
export const LEVELS = 16;
export const BG = 0x1c / 255;
