import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { readGlb } from "./gltf.ts";
import { solidExtent } from "./raymarch.ts";
import { bird, hand, human, mesh, quadruped, type Vec3 } from "./scene.ts";
import { solidOf } from "./solid.ts";

const extent = (r: { body: { node: Parameters<typeof solidOf>[0][number] } }) => solidExtent(solidOf([r.body.node]));

describe("mesh() draws the bundled person and hand", () => {
  test("the person stands on y = 0 at the rig's height and runs", () => {
    const b = extent(mesh("human", { pose: "run", phase: 0.25 }));
    expect(b.lo[1]).toBeGreaterThan(-0.1);
    expect(b.hi[1]).toBeGreaterThan(1.4);
    expect(b.hi[1]).toBeLessThan(2);
  }, 30_000);
  test("phase moves the run, and 1.25 is the same as 0.25", () => {
    const a = extent(mesh("human", { pose: "run", phase: 0.25 })), b = extent(mesh("human", { pose: "run", phase: 0.75 })), c = extent(mesh("human", { pose: "run", phase: 1.25 }));
    expect(a).toEqual(c);
    expect(a).not.toEqual(b);
  }, 30_000);
  test("a fist is shorter than an open hand, and point is in between", () => {
    const h = (pose: "open" | "fist" | "point") => { const b = extent(mesh("hand", { pose })); return b.hi[1] - b.lo[1]; };
    expect(h("fist")).toBeLessThan(h("point"));
    expect(h("point")).toBeLessThanOrEqual(h("open") + 0.05);
  }, 30_000);
  test("a view that leaves out yaw keeps the side view", () => {
    expect(extent(mesh("human", { pose: "run", phase: 0.25, view: { pitch: 10 } }))).toEqual(extent(mesh("human", { pose: "run", phase: 0.25, view: { yaw: -80, pitch: 10 } })));
  }, 30_000);
  test("without a view the person is seen from the side, where the stride reads", () => {
    expect(extent(mesh("human", { pose: "run", phase: 0.25 }))).toEqual(extent(mesh("human", { pose: "run", phase: 0.25, view: { yaw: -80 } })));
  }, 30_000);
  test("joints can carry props", () => {
    const r = mesh("human", { pose: "walk" });
    expect(r.joints).toContain("RightHand");
    expect(r.at("Head")[1]).toBeGreaterThan(1.3);
  }, 30_000);
  test("the bundled files are trimmed to the clips the kit uses", () => {
    const clips = (f: string) => readGlb(new Uint8Array(readFileSync(new URL(`./meshes/${f}`, import.meta.url))), f).animations.map((a) => a.name).sort();
    expect(clips("human.glb")).toEqual(["run", "walk"]);
    expect(clips("hand.glb")).toEqual(["close"]);
  }, 30_000);
});

describe("mesh() refuses what it cannot draw, with a way out", () => {
  const cases: [string, () => unknown, RegExp][] = [
    ["an unknown mesh", () => Reflect.apply(mesh, undefined, ["horse"]), /unknown mesh "horse".*quadruped\("horse"\)/],
    ["a misspelt mesh", () => Reflect.apply(mesh, undefined, ["hnad"]), /did you mean "hand"/],
    ["an unknown human pose", () => Reflect.apply(mesh, undefined, ["human", { pose: "dance" }]), /unknown pose "dance".*human\(\{ pose \}\) from the rig/],
    ["an unknown hand pose", () => Reflect.apply(mesh, undefined, ["hand", { pose: "wave" }]), /unknown pose "wave".*hand\(\{ pose \}\) from the rig/],
    ["NaN phase", () => mesh("human", { phase: Number.NaN }), /phase must be a number/],
    ["t outside 0 to 1", () => mesh("hand", { pose: "open", to: "fist", t: 1.5 }), /t must be a number from 0/],
    ["t without to", () => mesh("hand", { pose: "open", t: 0.5 }), /give to as well/],
    ["an unknown option", () => Reflect.apply(mesh, undefined, ["hand", { size: 2 }]), /unknown option "size"/],
    ["a runner seen head-on", () => mesh("human", { view: { yaw: 10 } }), /view.yaw 10° does not read.*hides the stride/],
    ["a hand turned edge-on", () => mesh("hand", { view: { yaw: 80 } }), /view.yaw 80° does not read/],
    ["a yaw past a full turn", () => mesh("hand", { view: { yaw: 400 } }), /view.yaw must be a number of degrees from -180 to 180/],
    ["a NaN pitch", () => mesh("hand", { view: { pitch: Number.NaN } }), /view.pitch must be a number/],
    ["an unknown view key", () => Reflect.apply(mesh, undefined, ["hand", { view: { roll: 5 } }]), /unknown key "roll"/],
  ];
  for (const [what, call, why] of cases) test(what, () => expect(call).toThrow(why));
});

describe("rig views keep silhouettes readable", () => {
  test("a horse turned past 45° from side-on is refused", () => expect(() => quadruped("horse", { view: { yaw: -60 } })).toThrow(/legs behind each other/));
  test("a horse seen from far below is refused", () => expect(() => quadruped("horse", { view: { pitch: -30 } })).toThrow(/view.pitch -30° does not read/));
  test("a bird turned past 60° is refused", () => expect(() => bird("eagle", { pose: "fly", view: { yaw: 90 } })).toThrow(/view.yaw 90° does not read/));
  test("antlers only on deer, from 0 to 1", () => {
    expect(() => quadruped("horse", { antlers: 1 })).toThrow(/antlers grow only on "deer"/);
    expect(() => quadruped("deer", { antlers: 2 })).toThrow(/antlers must be a number from 0/);
  });
  test("view turns the body and the joints together", () => {
    const flat = quadruped("horse"), turned = quadruped("horse", { view: { yaw: -30 } });
    expect(turned.at("nose")[2]).not.toBeCloseTo(flat.at("nose")[2], 3);
    expect(human({ view: { yaw: 90 } }).at("head")[1]).toBeCloseTo(human().at("head")[1], 6);
    expect(() => hand({ pose: "fist" })).not.toThrow();
  });
});

describe("the mesh hand folds like a hand", () => {
  const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const angle = (a: Vec3, b: Vec3) => (Math.acos((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b)) * 180) / Math.PI;
  const bends = (pose: "open" | "fist" | "point", finger: string) => {
    const r = mesh("hand", { pose }), p = r.at(`${finger}F_lower`), m = r.at(`${finger}F_middle`), t = r.at(`${finger}F_tip`), e = r.at(`${finger}F_tip`, [0, 0.1, 0]);
    return { middle: angle(sub(m, p), sub(t, m)), tip: angle(sub(t, m), sub(e, t)) };
  };
  for (const finger of ["Index", "Middle", "Ring", "Pinky"])
    test(`closing a fist bends the ${finger.toLowerCase()} fingertip joint about two thirds as far as its middle joint`, () => {
      const open = bends("open", finger), fist = bends("fist", finger);
      const ratio = (fist.tip - open.tip) / (fist.middle - open.middle);
      expect(fist.middle - open.middle).toBeGreaterThan(80);
      expect(ratio).toBeGreaterThan(0.55);
      expect(ratio).toBeLessThan(0.8);
    });
  test("pointing keeps the index straight and the others folded", () => {
    expect(bends("point", "Index").middle).toBeLessThan(20);
    expect(bends("point", "Middle").middle).toBeGreaterThan(90);
  });
  test("the little finger leads a closing fist and the index follows", () => {
    const half = (finger: string) => {
      const r = mesh("hand", { pose: "open", to: "fist", t: 0.35 }), p = r.at(`${finger}F_lower`), m = r.at(`${finger}F_middle`), t = r.at(`${finger}F_tip`);
      return angle(sub(m, p), sub(t, m));
    };
    expect(half("Pinky")).toBeGreaterThan(half("Index") + 15);
  });
});
