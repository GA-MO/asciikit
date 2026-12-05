import { describe, expect, test } from "bun:test";
import { parseObj } from "./07-mesh/mesh.ts";
import { parseTyped } from "./12-handtyped/method.ts";
import { gridFor } from "./core/frame.ts";
import { sceneById } from "./scenes.ts";

describe("gridFor", () => {
  test("64 spaced columns give the 36 rows of the reference frame", () => expect(gridFor("spaced", 64)).toEqual({ cols: 64, rows: 36, sx: 8, sy: 10 }));
  for (const bad of [0, -64, 7, 64.5, Number.NaN, Number.POSITIVE_INFINITY, 401, 1e9]) test(`rejects ${bad} columns`, () => expect(() => gridFor("spaced", bad)).toThrow(/cols must be an integer from 8 to 400/));
});

describe("sceneById", () => {
  test("finds a scene", () => expect(sceneById("torus").kind).toBe("solid"));
  for (const bad of ["", "Torus", "torus ", "../torus", "%74orus"]) test(`rejects "${bad}" and lists the scenes`, () => expect(() => sceneById(bad)).toThrow(/Scenes: torus, sphere/));
});

describe("parseObj", () => {
  test("reads vertices, quads as two triangles, negative and slashed indices", () => {
    const m = parseObj("v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf 1/1/1 2/2/2 3 4\nf -1 -2 -3\n");
    expect(Array.from(m.tris)).toEqual([0, 1, 2, 0, 2, 3, 3, 2, 1]);
  });
  test("rejects an empty file", () => expect(() => parseObj("")).toThrow(/no faces/));
  test("rejects a non-numeric vertex", () => expect(() => parseObj("v 0 x 0\nf 1 1 1")).toThrow(/line 1: bad vertex/));
  test("rejects a vertex with two coordinates", () => expect(() => parseObj("v 0 0\n")).toThrow(/bad vertex/));
  test("rejects a face index past the end", () => expect(() => parseObj("v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 9")).toThrow(/line 4: bad face/));
  test("rejects index 0 and fractional indices", () => {
    expect(() => parseObj("v 0 0 0\nv 1 0 0\nv 0 1 0\nf 0 1 2")).toThrow(/bad face/);
    expect(() => parseObj("v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2.5 3")).toThrow(/bad face/);
  });
  test("rejects a face with two vertices", () => expect(() => parseObj("v 0 0 0\nv 1 0 0\nf 1 2")).toThrow(/bad face/));
});

describe("parseTyped", () => {
  test("centres short art vertically and maps ramp characters to brightness", () => {
    const art = parseTyped(" @\n .", 8, 4);
    expect(art.cells[1 * 8 + 1]).toEqual({ ch: "@", fg: 1, bg: 0 });
    expect(art.cells[2 * 8 + 1]!.ch).toBe(".");
  });
  test("accepts CRLF and a trailing newline", () => expect(parseTyped("@@\r\n@@\r\n", 8, 2).cells[0]!.ch).toBe("@"));
  test("rejects an empty file", () => expect(() => parseTyped(" \n \n", 8, 4)).toThrow(/empty/));
  test("rejects tabs", () => expect(() => parseTyped("\t@", 8, 4)).toThrow(/tab/));
  test("rejects a line wider than the canvas", () => expect(() => parseTyped("@".repeat(9), 8, 4)).toThrow(/line 1 is 9 characters, at most 8/));
  test("rejects more rows than the canvas", () => expect(() => parseTyped("@\n@\n@\n@\n@", 8, 4)).toThrow(/5 lines, at most 4/));
  test("counts an astral character as one column", () => expect(parseTyped("😀@", 2, 1).cells[1]!.ch).toBe("@"));
});
