export const GLYPH_W = 5, GLYPH_H = 9;

const DRAWN: Record<string, string> = {
  " ": "",
  ".": "     ..#.. ..#..",
  ":": "  ..#.. ..#..  ..#.. ..#..",
  ",": "     ..#.. ..#.. .#...",
  ";": "  ..#.. ..#..  ..#.. ..#.. .#...",
  "'": "..#.. ..#.. ..#..",
  '"': ".#.#. .#.#. .#.#.",
  "`": ".#... ..#..",
  "-": "    .###.",
  "_": "        #####",
  "~": "   .##.# #.##.",
  "=": "   ##### . #####",
  "+": "  ..#.. ..#.. ##### ..#.. ..#..",
  "*": " ..#.. #.#.# .###. #.#.# ..#..",
  "#": ".#.#. .#.#. ##### .#.#. ##### .#.#. .#.#.",
  "%": "##... ##..# ...#. ..#.. .#... #..## ...##",
  "@": ".###. #...# #.### #.#.# #.### #.... .####",
  "/": "....# ...#. ...#. ..#.. ..#.. .#... .#... #....",
  "\\": "#.... .#... .#... ..#.. ..#.. ...#. ...#. ....#",
  "|": "..#.. ..#.. ..#.. ..#.. ..#.. ..#.. ..#.. ..#.. ..#..",
  "(": "...#. ..#.. .#... .#... .#... .#... .#... ..#.. ...#.",
  ")": ".#... ..#.. ...#. ...#. ...#. ...#. ...#. ..#.. .#...",
  "<": " ....# ..##. ##... ..##. ....#",
  ">": " #.... .##.. ...## .##.. #....",
  "^": "..#.. .#.#. #...#",
};

function parse(ch: string, drawing: string): Uint8Array {
  const rows = drawing.split(" ").map((row) => (row === "" || row === "." ? "....." : row));
  if (rows.length > GLYPH_H) throw new Error(`glyph ${JSON.stringify(ch)} has ${rows.length} rows, the most is ${GLYPH_H}`);
  const bits = new Uint8Array(GLYPH_W * GLYPH_H);
  rows.forEach((row, y) => {
    if (row.length !== GLYPH_W || /[^.#]/.test(row)) throw new Error(`glyph ${JSON.stringify(ch)} row ${y} must be ${GLYPH_W} of "." and "#", got ${JSON.stringify(row)}`);
    for (let x = 0; x < GLYPH_W; x++) bits[y * GLYPH_W + x] = row[x] === "#" ? 1 : 0;
  });
  return bits;
}

export const GLYPHS: ReadonlyMap<string, Uint8Array> = new Map(Object.entries(DRAWN).map(([ch, d]) => [ch, parse(ch, d)]));

export const BITMAP_CHARS = [...GLYPHS.keys()].join("");

export function missingGlyphs(text: Iterable<string>): string[] {
  const missing = new Set<string>();
  for (const ch of text) if (!GLYPHS.has(ch)) missing.add(ch);
  return [...missing];
}
