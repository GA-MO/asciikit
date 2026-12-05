import { describe, expect, test } from "bun:test";
import { draw, type Picture } from "./draw.ts";
import { toAnsi, toHtml, toMotionHtml, toPng, toSvg, toText } from "./export.ts";
import { spin } from "./motion.ts";
import { decodePng, encodePng } from "./png.ts";
import { coverage, thinParts, untoned } from "./readable.ts";
import { Shape, box, capsule, ground, intersect, parseScene, sphere, subtract, text3d, union, type Image } from "./scene.ts";
import { FIELD, RAMP } from "./tone.ts";

const solid = (x: unknown) => {
  const p = parseScene(x);
  if (p.kind !== "solid") throw new Error("expected a solid scene");
  return p;
};
const ball = draw(solid({ parts: [sphere(1)] }));

function image(w: number, h: number, px: (x: number, y: number) => [number, number, number, number]): Image {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(px(x, y), (y * w + x) * 4);
  return { width: w, height: h, data };
}

const disc = image(120, 90, (x, y) => (Math.hypot(x - 60, y - 45) < 30 ? [200, 180, 120, 255] : [240, 240, 240, 255]));

describe("draw", () => {
  test("a ball fills the middle of a 64 by 36 picture", () => {
    expect(ball.kind).toBe("glyphs");
    const cov = coverage(ball);
    expect([cov.cols, cov.rows]).toEqual([64, 36]);
    expect(cov.spanRows).toBeGreaterThan(24);
  });
  test("units do not matter: a tiny ball and a huge ball draw the same text", () => {
    expect(toText(draw(solid({ parts: [sphere(0.01)] })), "dark")).toBe(toText(draw(solid({ parts: [sphere(500)] })), "dark"));
  });
  test("the dark picture is lit at the upper left and in shadow at the lower right", () => {
    const g = ball.kind === "glyphs" ? ball.modes.dark : null;
    const at = (c: number, r: number) => RAMP.indexOf(g?.cells[r * 64 + c]?.ch ?? " ");
    expect(at(27, 12)).toBeGreaterThan(at(38, 26));
  });
  test("light mode turns the ramp round: a lit face gets sparse marks", () => {
    if (ball.kind !== "glyphs") throw new Error("expected glyphs");
    const i = 12 * 64 + 27;
    expect(RAMP.indexOf(ball.modes.light.cells[i]?.ch ?? " ")).toBeLessThan(RAMP.indexOf(ball.modes.dark.cells[i]?.ch ?? " "));
  });
  test("cols outside 16 to 320 or fractional", () => {
    for (const bad of [15, 321, 64.5, Number.NaN]) expect(() => draw(solid({ parts: [sphere(1)] }), bad)).toThrow(/cols must be a whole number from 16 to 320/);
  });
  test("a subtract that removes everything says the scene is empty", () => {
    expect(() => draw(solid({ parts: [subtract(sphere(1), box([3, 3, 3]))] }))).toThrow(/scene is empty/);
  });
  test("an intersect of parts that do not touch says the scene is empty", () => {
    expect(() => draw(solid({ parts: [intersect(sphere(1), sphere(1).at(5, 0, 0))] }))).toThrow(/scene is empty/);
  });
});

describe("light styles, glow and floor", () => {
  const tube = (glow: boolean) => solid({ parts: [glow ? capsule([-2, 0, 0], [2, 0, 0], 0.3).glow(1) : capsule([-2, 0, 0], [2, 0, 0], 0.3)], cols: 64 });
  const glyphs = (p: Picture) => (p.kind === "glyphs" ? p.modes : null);
  test("on the light field a glowing tube is inked densely, a lit one stays sparse", () => {
    const ink = (p: Picture) => (glyphs(p)?.light.cells.filter((c) => c !== null && RAMP.indexOf(c.ch) >= 6).length ?? 0);
    expect(ink(draw(tube(true)))).toBeGreaterThan(ink(draw(tube(false))) * 2);
  });
  test("a glowing part haloes the empty cells next to it, and only them", () => {
    const dark = glyphs(draw(tube(true)))?.dark, plain = glyphs(draw(tube(false)))?.dark;
    const marks = (g: typeof dark) => g?.cells.filter((c) => c !== null).length ?? 0;
    expect(marks(dark)).toBeGreaterThan(marks(plain));
    expect(dark?.cells[0]).toBeNull();
  });
  test("floor leaves the darkest surface cells blank on the dark field", () => {
    const marks = (floor: number) => glyphs(draw(solid({ parts: [sphere(1)], light: "side", tone: { floor } })))?.dark.cells.filter((c) => c !== null).length ?? 0;
    expect(marks(0.3)).toBeLessThan(marks(0));
  });
  test("aspect shapes the grid: a portrait frame has more rows than columns allow in landscape", () => {
    const tall = draw(solid({ parts: [sphere(1)], cols: 40, aspect: 0.6 })), wide = draw(solid({ parts: [sphere(1)], cols: 40 }));
    expect(coverage(tall).rows).toBeGreaterThan(coverage(wide).rows * 2);
  });
});

describe("ground and glass on paper", () => {
  const modes = (p: Picture) => {
    if (p.kind !== "glyphs") throw new Error("expected glyphs");
    return p.modes;
  };
  const standing = (subject: Shape, floor: Shape) => modes(draw(solid({ parts: [union(subject, floor).rotate(18, 0, 0)], light: "upper-left", cols: 80, aspect: 1.9 })));
  const ball = sphere(0.8).at(0, 0.8, 0);
  const alone = modes(draw(solid({ parts: [ball.rotate(18, 0, 0)], light: "upper-left", cols: 80, aspect: 1.9 })));
  const onGround = standing(ball, ground(3));
  const darkSlab = modes(draw(solid({ parts: [ball.rotate(18, 0, 0)], bleed: [box([6, 0.06, 6]).at(0, -0.03, 0).tone(0.1).rotate(18, 0, 0)], light: "upper-left", cols: 80, aspect: 1.9 })));
  const off = (g: typeof alone, mask: typeof alone) => g.light.cells.flatMap((c, i) => (mask.light.cells[i] === null && c !== null ? [c] : []));
  test("the frame fits the subject, so a ball lands in the same place with or without ground under it", () => {
    const bright = (g: typeof alone) => {
      const at = g.dark.cells.flatMap((c, i) => (RAMP.indexOf(c?.ch ?? " ") >= 4 ? [[i % g.dark.cols, Math.floor(i / g.dark.cols)]] : []));
      return [Math.min(...at.map((p) => p[0]!)), Math.max(...at.map((p) => p[0]!)), Math.min(...at.map((p) => p[1]!))];
    };
    expect(bright(alone)[1]! - bright(alone)[0]!).toBeGreaterThan(20);
    expect(bright(onGround)).toEqual(bright(alone));
  });
  test("on the light field the ground stays paper: outside the ball only its shadow is inked, in the thin marks . : -", () => {
    const marks = off(onGround, alone);
    expect(marks.length).toBeGreaterThan(20);
    expect(marks.every((c) => " .:-".includes(c.ch) && c.level <= 0.45)).toBe(true);
  });
  test("a slab toned dark to look like a floor on the dark field prints as an ink block on paper, which ground() avoids", () => {
    const heavy = (cells: { ch: string }[]) => cells.filter((c) => RAMP.indexOf(c.ch) >= 4).length;
    expect(heavy(off(darkSlab, alone))).toBeGreaterThan(500);
    expect(heavy(off(onGround, alone))).toBe(0);
  });
  test("on the dark field the ground shows as a dim floor around the ball", () => {
    const floor = onGround.dark.cells.filter((c, i) => c !== null && alone.dark.cells[i] === null);
    expect(floor.length).toBeGreaterThan(200);
    expect(floor.filter((c) => RAMP.indexOf(c?.ch ?? " ") > 3).length).toBeLessThan(floor.length / 20);
  });
  test("glass prints as an outline on paper: its inside takes far less ink than the same ball made opaque", () => {
    const ink = (g: typeof alone) => g.light.cells.reduce((sum, c) => sum + RAMP.indexOf(c?.ch ?? " "), 0);
    const glass = modes(draw(solid({ parts: [sphere(1).glass()], cols: 64 }))), opaque = modes(draw(solid({ parts: [sphere(1)], cols: 64 })));
    expect(ink(glass)).toBeLessThan(ink(opaque) / 2);
    const centre = glass.light.cells[18 * 64 + 32], rim = glass.light.cells.filter((c) => c !== null && RAMP.indexOf(c.ch) >= 3).length;
    expect(RAMP.indexOf(centre?.ch ?? " ")).toBeLessThanOrEqual(2);
    expect(rim).toBeGreaterThan(30);
  });
  test("glass on the dark field is bright at its rim and dim in the middle", () => {
    const g = modes(draw(solid({ parts: [sphere(1).glass()], light: "front", cols: 64 }))).dark;
    const at = (c: number, r: number) => RAMP.indexOf(g.cells[r * 64 + c]?.ch ?? " ");
    const row = Array.from({ length: 64 }, (_, c) => at(c, 18)), first = row.findIndex((v) => v > 0);
    expect(Math.max(...row.slice(first, first + 3))).toBeGreaterThan(at(32, 18));
  });
  test("glass lets light through: its shadow on the ground is lighter than an opaque ball's", () => {
    const shadow = (g: typeof alone) => off(g, alone).reduce((sum, c) => sum + " .:-".indexOf(c.ch), 0);
    expect(shadow(standing(sphere(0.8).glass().at(0, 0.8, 0), ground(3)))).toBeLessThan(shadow(onGround) * 0.8);
  });
  test("a scene of ground alone is refused with a reason", () => {
    expect(() => draw(solid({ parts: [ground(2)] }))).toThrow(/only ground\(\); add the subject/);
  });
  test("ground needs a radius in range", () => {
    expect(() => ground(0)).toThrow(/ground: radius must be a number from 0.001 to 1000, got 0/);
    expect(() => ground(Number.NaN)).toThrow(/ground: radius must be a number/);
  });
  test("motion leaves the ground out: a ball turns the same with or without ground under it", () => {
    const turn = (parts: Shape[]) => spin(solid({ parts, cols: 48 }), 4).map((f) => toText(f, "dark"));
    expect(turn([union(sphere(0.8).at(0, 0.8, 0), ground(3))])).toEqual(turn([sphere(0.8).at(0, 0.8, 0)]));
  });
  test("motion keeps glass: a turning glass ball prints as an outline on paper", () => {
    const frame = spin(solid({ parts: [sphere(1).glass()], cols: 64 }), 4)[0], opaque = spin(solid({ parts: [sphere(1)], cols: 64 }), 4)[0];
    const ink = (p: Picture | undefined) => (p?.kind === "glyphs" ? p.modes.light.cells.reduce((sum, c) => sum + RAMP.indexOf(c?.ch ?? " "), 0) : 0);
    expect(ink(frame)).toBeLessThan(ink(opaque) / 2);
  });
});

describe("exports", () => {
  test("txt has no trailing spaces and only ramp characters", () => {
    const txt = toText(ball, "dark");
    expect(txt.endsWith("\n")).toBe(true);
    expect(txt.split("\n").every((l) => l === l.trimEnd())).toBe(true);
    expect([...txt.replace(/\n/g, "")].every((ch) => RAMP.includes(ch))).toBe(true);
  });
  test("ANSI strips back to the same text", () => {
    const plain = toAnsi(ball, "dark").replace(/\x1b\[[0-9;]*m/g, "").split("\n").map((l) => l.trimEnd()).join("\n").trim();
    expect(plain).toBe(toText(ball, "dark").trim());
  });
  test("HTML: one picture per mode, and auto follows prefers-color-scheme", () => {
    const auto = toHtml(ball, "auto", "a <ball> & more");
    expect(auto).toContain("prefers-color-scheme:dark");
    expect(auto).toContain('class="m-dark"');
    expect(auto).toContain('class="m-light"');
    expect(auto).toContain("a &lt;ball&gt; &amp; more");
    expect(toHtml(ball, "light", "x")).not.toContain("m-dark");
    expect(toHtml(ball, "dark", "x")).toContain(FIELD.dark);
  });
  test("SVG: parses as XML-ish, holds the field colour of each mode", () => {
    const svg = toSvg(ball, "auto");
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain(FIELD.light);
    expect(svg).toContain(FIELD.dark);
    expect(svg).toContain('class="g-dark"');
  });
  test("PNG round trip: the field colour fills the corner, ink lands in the middle", () => {
    for (const mode of ["dark", "light"] as const) {
      const img = decodePng(toPng(ball, mode, 1));
      expect([img.width, img.height]).toEqual([64 * 8, 36 * 10]);
      const hex = `#${[...img.data.subarray(0, 3)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
      expect(hex).toBe(FIELD[mode]);
      let differs = 0;
      for (let i = 0; i < img.data.length; i += 4) if (img.data[i] !== img.data[0]) differs++;
      expect(differs).toBeGreaterThan(1000);
    }
  });
  test("PNG scale is checked", () => {
    for (const bad of [0, 1.5, 17, Number.NaN]) expect(() => toPng(ball, "dark", bad)).toThrow(/scale must be a whole number from 1 to 16/);
  });
  test("PNG that would pass 8192 pixels", () => expect(() => toPng(draw({ kind: "photo", photo: disc, tone: {}, cols: null, aspect: 1.425 }, 320), "dark", 5)).toThrow(/8192/));
});

describe("png", () => {
  test("encode and decode give back the pixels", () => expect(decodePng(encodePng(disc)).data).toEqual(disc.data));
  test("not a PNG", () => expect(() => decodePng(new TextEncoder().encode("GIF89a........"), "x.gif")).toThrow(/x.gif is not a PNG this tool can read: it does not start with the PNG signature/));
  test("an empty file", () => expect(() => decodePng(new Uint8Array(0))).toThrow(/signature/));
  test("cut short", () => expect(() => decodePng(encodePng(disc).subarray(0, 60))).toThrow(/runs past the end|no image data/));
  test("a header chunk of the wrong length", () => {
    const bytes = encodePng(disc);
    new DataView(bytes.buffer).setUint32(8, 0);
    expect(() => decodePng(bytes)).toThrow(/header chunk is 0 bytes, not 13/);
  });
  test("image data that inflates past the size the header claims", () => {
    const big = encodePng(image(400, 400, () => [1, 2, 3, 255]));
    const bytes = new Uint8Array(big);
    const v = new DataView(bytes.buffer);
    v.setUint32(16, 2);
    v.setUint32(20, 2);
    expect(() => decodePng(bytes)).toThrow(/does not decompress, or holds far more than 2×2/);
  });
  test("corrupt image data", () => {
    const bytes = encodePng(disc);
    bytes.fill(7, 45, 80);
    expect(() => decodePng(bytes)).toThrow(/not a PNG this tool can read/);
  });
});

describe("photo in half blocks", () => {
  test("a plain background is cut away around the subject", () => {
    const p = draw({ kind: "photo", photo: disc, tone: {}, cols: null, aspect: 1.425 });
    expect(p.kind).toBe("blocks");
    const cov = coverage(p);
    expect(cov.cells).toBeGreaterThan(100);
    expect(cov.spanCols).toBeLessThan(cov.cols);
    expect(toText(p, "dark")).toContain("█");
    expect(toHtml(p, "dark", "x")).not.toContain("█");
  });
  test("transparency is used as the cutout", () => {
    const cut = image(60, 60, (x, y) => (Math.hypot(x - 30, y - 30) < 20 ? [90, 90, 90, 255] : [255, 0, 0, 0]));
    expect(coverage(draw({ kind: "photo", photo: cut, tone: {}, cols: null, aspect: 1.425 })).cells).toBeGreaterThan(50);
  });
  test("a picture of one flat colour has no subject", () => {
    expect(() => draw({ kind: "photo", photo: image(40, 40, () => [128, 128, 128, 255]), tone: {}, cols: null, aspect: 1.425 })).toThrow(/no subject found/);
  });
  test("a fully transparent picture has no subject", () => {
    expect(() => draw({ kind: "photo", photo: image(40, 40, () => [0, 0, 0, 0]), tone: {}, cols: null, aspect: 1.425 })).toThrow(/no subject found/);
  });
  test("a one-pixel picture", () => expect(() => draw({ kind: "photo", photo: image(1, 1, () => [10, 10, 10, 255]), tone: {}, cols: null, aspect: 1.425 })).toThrow(/no subject found/));
});

describe("motion", () => {
  const cube = solid({ parts: [box([2, 2, 2], 0.1)], light: "faces", edges: true });
  const frames: Picture[] = spin(cube, 8);
  test("frames turn: the first and a quarter turn differ, a full set has the asked count", () => {
    expect(frames).toHaveLength(8);
    expect(toText(frames[0]!, "dark")).not.toBe(toText(frames[1]!, "dark"));
  });
  test("the HTML player holds every frame and stops for reduced motion", () => {
    const html = toMotionHtml(frames, "dark", "cube");
    expect(html).toContain("prefers-reduced-motion");
    expect(html.match(/<i class=/g)?.length ?? 0).toBeGreaterThan(100);
  });
  test("frame counts outside 4 to 120", () => {
    for (const bad of [0, 3, 121, 2.5]) expect(() => spin(cube, bad)).toThrow(/frames must be a whole number from 4 to 120/);
  });
  test("a photo cannot turn", () => expect(() => spin({ kind: "photo", photo: disc, tone: {}, cols: null, aspect: 1.425 })).toThrow(/a photo cannot turn/));
});

describe("readability rules, measured", () => {
  test("a rod of 1/45 of the height still draws a line of marks in every row it spans", () => {
    const p = draw(solid({ parts: [capsule([0, -1.5, 0], [0, 1.5, 0], 3 / 45), box([3, 0.2, 0.2]).at(0, -1.6, -1)] }));
    const rows = toText(p, "dark").split("\n").filter((l) => /[-=+*#:]/.test(l));
    expect(rows.length).toBeGreaterThan(20);
  });
  test("a dark tone chosen on purpose is not counted as shadow", () => {
    const board = solid({ parts: [box([3, 1.2, 0.2]).tone(0)] });
    expect(coverage(draw(board)).shadow).toBeGreaterThan(0.45);
    expect(coverage(draw({ ...board, parts: board.parts.map((p) => new Shape(untoned(p.node))) })).shadow).toBeLessThan(0.45);
  });
  test("thin parts are named with the size they need", () => {
    const [note] = thinParts([capsule([0, 0, 0], [0, 3, 0], 0.01).node], 3);
    expect(note).toMatch(/capsule radius 0.01 .* Make it at least 0.05/);
    expect(thinParts([capsule([0, 0, 0], [0, 3, 0], 0.01).glow(1).node], 3)).toEqual([]);
    expect(thinParts([text3d("HI", { size: 0.2 }).node], 3)[0]).toMatch(/letters blur/);
  });
});

describe("blocks, lens, gloss and see-through glass", () => {
  const dark = (x: unknown) => {
    const p = draw(solid(x));
    if (p.kind !== "glyphs") throw new Error("expected glyphs");
    return p.modes.dark;
  };
  const level = (c: { ch: string } | null | undefined) => RAMP.indexOf(c?.ch ?? " ");
  test("look blocks draws a 3D scene in half blocks, lit at the upper left, in many greys", () => {
    const p = draw(solid({ parts: [sphere(1)], look: "blocks" }));
    if (p.kind !== "blocks") throw new Error("expected blocks");
    const { cols, rows, top, bottom } = p.blocks, at = (c: number, r: number) => top[r * cols + c] ?? 0;
    expect(at(Math.round(cols * 0.42), Math.round(rows * 0.33))).toBeGreaterThan(at(Math.round(cols * 0.6), Math.round(rows * 0.7)));
    expect(new Set([...top, ...bottom].filter((v) => v !== null).map((v) => Math.round((v ?? 0) * 15))).size).toBeGreaterThan(10);
  });
  test("a wider lens draws the near ball bigger against the far one", () => {
    const ratio = (fov?: number) => {
      const m = dark({ parts: [union(sphere(0.5).at(-1, 0, -1.5), sphere(0.5).at(1, 0, 1.5))], ...(fov ? { fov } : {}) });
      let far = 0, near = 0;
      m.cells.forEach((c, i) => {
        if (c) i % m.cols < m.cols / 2 ? far++ : near++;
      });
      return near / far;
    };
    expect(ratio(60)).toBeGreaterThan(ratio() * 1.4);
  });
  test("a glossy ball draws unlike a matte one and keeps a highlight that reaches the top of the ramp", () => {
    const matte = dark({ parts: [sphere(1)] }), gloss = dark({ parts: [sphere(1).gloss()] });
    expect(toText({ kind: "glyphs", modes: { dark: gloss, light: gloss } }, "dark")).not.toBe(toText({ kind: "glyphs", modes: { dark: matte, light: matte } }, "dark"));
    expect(gloss.cells.some((c) => c?.ch === "@")).toBe(true);
  });
  test("glass shows what stands behind it: a bar behind the ball brightens its inside", () => {
    const inside = (m: ReturnType<typeof dark>) => {
      let sum = 0;
      for (let r = 12; r < 24; r++) for (let c = 28; c < 36; c++) sum += level(m.cells[r * m.cols + c]);
      return sum;
    };
    const behind = box([0.5, 3, 0.5]).at(0, 0, 2.2);
    expect(inside(dark({ parts: [sphere(1).glass()], bleed: [behind] }))).toBeGreaterThan(inside(dark({ parts: [sphere(1).glass()] })) * 1.3);
  });
});
