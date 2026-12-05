import { describe, expect, test } from "bun:test";
import { canUseVision, defaultPhoto, type Probe } from "./platform.ts";

const works: Probe = () => true;
const shim: Probe = (cmd) => cmd[0] !== "xcode-select";
const noSdk: Probe = (cmd) => cmd[0] !== "xcrun";
const asked: string[] = [];
const recording: Probe = (cmd) => (asked.push(cmd[0] ?? ""), false);

describe("the Vision cutout is used only when swiftc really compiles", () => {
  test("a Mac whose swiftc runs can use Vision", () => expect(canUseVision(works, "darwin")).toBe(true));
  test("a Mac with only the swiftc shim and no command line tools cannot", () => expect(canUseVision(shim, "darwin")).toBe(false));
  test("without developer tools it never runs swiftc, so macOS shows no install dialog", () => {
    asked.length = 0;
    expect(canUseVision(recording, "darwin")).toBe(false);
    expect(asked).toEqual(["xcode-select"]);
  });
  test("tools without a macOS SDK cannot compile, so no Vision", () => expect(canUseVision(noSdk, "darwin")).toBe(false));
  test("Windows and Linux never use Vision", () => {
    expect(canUseVision(works, "win32")).toBe(false);
    expect(canUseVision(works, "linux")).toBe(false);
  });
});

describe("the default photo is always our own", () => {
  test("with nothing set it is empty, so the scene uses the generated photo", () => expect(defaultPhoto({})).toBe(""));
  test("ASCIIKIT_PHOTO names the user's own picture", () => expect(defaultPhoto({ ASCIIKIT_PHOTO: "/tmp/a.png" })).toBe("/tmp/a.png"));
});
