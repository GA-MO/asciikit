import { describe, expect, test } from "bun:test";
import { UsageError, parseOptions } from "./options.ts";
import { DEFAULT_TONE } from "./spec.ts";

const bad = (argv: string[], message: RegExp) => () => {
  expect(() => parseOptions(argv)).toThrow(UsageError);
  expect(() => parseOptions(argv)).toThrow(message);
};

describe("parseOptions", () => {
  test("defaults", () => expect(parseOptions(["torus"])).toEqual({ scene: "torus", tone: DEFAULT_TONE, bg: "dark", cols: 64 }));

  test("every option, both spellings", () =>
    expect(parseOptions(["cube", "--exposure", "-1.5", "--contrast=2", "--gamma", "0.5", "--ambient", ".2", "--key", "3", "--bg", "auto", "--cols=120"])).toEqual({
      scene: "cube",
      tone: { exposure: -1.5, contrast: 2, gamma: 0.5, ambient: 0.2, key: 3 },
      bg: "auto",
      cols: 120,
    }));

  test("range ends are allowed", () => {
    expect(parseOptions(["sphere", "--exposure", "-3", "--key", "0", "--ambient", "1"]).tone).toEqual({ ...DEFAULT_TONE, exposure: -3, key: 0, ambient: 1 });
    expect(parseOptions(["sphere", "--cols", "16"]).cols).toBe(16);
    expect(parseOptions(["sphere", "--cols", "320"]).cols).toBe(320);
  });

  test("no scene", bad([], /no scene given. Scenes: torus/));
  test("unknown scene", bad(["donut"], /unknown scene "donut"/));
  test("two scenes", bad(["torus", "cube"], /only one scene/));
  test("unknown flag", bad(["torus", "--brightness", "1"], /unknown option "--brightness"/));
  test("NaN", bad(["torus", "--exposure", "NaN"], /--exposure needs a plain decimal number/));
  test("words", bad(["torus", "--key", "bright"], /--key needs a plain decimal number/));
  test("Infinity", bad(["torus", "--contrast", "Infinity"], /plain decimal number/));
  test("hex and exponent forms", () => {
    bad(["torus", "--key", "0x2"], /plain decimal number/)();
    bad(["torus", "--key", "1e0"], /plain decimal number/)();
  });
  test("negative strength", bad(["torus", "--key", "-1"], /--key must be from 0 to 4, got -1/));
  test("negative ambient", bad(["torus", "--ambient", "-0.1"], /--ambient must be from 0 to 1/));
  test("zero contrast", bad(["torus", "--contrast", "0"], /--contrast must be from 0.25 to 4, got 0/));
  test("zero gamma", bad(["torus", "--gamma", "0"], /--gamma must be from 0.25 to 4/));
  test("exposure too high", bad(["torus", "--exposure", "10"], /--exposure must be from -3 to 3, got 10/));
  test("huge number", bad(["torus", "--key", "99999999999999999999"], /--key must be from 0 to 4/));
  test("missing value at the end", bad(["torus", "--key"], /--key needs a value/));
  test("flag where a value should be", bad(["torus", "--key", "--bg", "dark"], /--key needs a value/));
  test("empty value", bad(["torus", "--key="], /--key needs a value/));
  test("flag given twice", bad(["torus", "--key", "1", "--key=2"], /--key is given twice/));
  test("bad background", bad(["torus", "--bg", "white"], /--bg must be dark, light, auto, got "white"/));
  test("fractional cols", bad(["torus", "--cols", "64.5"], /--cols must be a whole number from 16 to 320, got 64.5/));
  test("cols out of range", bad(["torus", "--cols", "8"], /--cols must be a whole number from 16 to 320/));
});
