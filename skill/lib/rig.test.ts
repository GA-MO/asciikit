import { describe, expect, test } from "bun:test";
import { draw } from "./draw.ts";
import { spin } from "./motion.ts";
import { coverage } from "./readable.ts";
import { bird, cone, cylinder, hand, human, ogive, parseScene, quadruped, sphere, union, type Vec3 } from "./scene.ts";
import { solidOf } from "./solid.ts";

const call = (fn: (...args: never[]) => unknown, ...args: unknown[]) => () => Reflect.apply(fn, undefined, args);
const solid = (x: unknown) => {
  const p = parseScene(x);
  if (p.kind !== "solid") throw new Error("expected a solid scene");
  return p;
};
const near = (a: Vec3, b: Vec3, e = 1e-9) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < e;

describe("quadruped refuses what it cannot draw, and says what to do", () => {
  test("an unknown species names the closest one to start from", () => expect(call(quadruped, "unicorn")).toThrow(/^quadruped: unknown species "unicorn"; choose one of "horse", "deer", "bigcat".*"horse"/));
  test("a misspelt species suggests the right one", () => expect(call(quadruped, "hrose")).toThrow(/did you mean "horse"\?/));
  test("the species with different case", () => expect(call(quadruped, "Horse")).toThrow(/did you mean "horse"\?/));
  for (const bad of [42, null, undefined, "", " horse", "%68orse"]) test(`species ${JSON.stringify(bad)}`, () => expect(call(quadruped, bad)).toThrow(/^quadruped: unknown species/));
  test("options that are not an object", () => expect(call(quadruped, "horse", "gallop")).toThrow(/options must be \{ pose\?, phase\?, joints\? \}/));
  test("an unknown option", () => expect(call(quadruped, "horse", { speed: 2 })).toThrow(/unknown option "speed"; options are pose, phase, joints, view and antlers/));
  test("an unknown pose lists the poses", () => expect(call(quadruped, "horse", { pose: "canter" })).toThrow(/unknown pose "canter".*"stand", "walk", "trot", "gallop"/));
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, "0.5", null]) test(`phase ${String(bad)}`, () => expect(call(quadruped, "horse", { pose: "gallop", phase: bad })).toThrow(/phase must be a number/));
  test("phase on a still pose", () => expect(call(quadruped, "horse", { pose: "stand", phase: 0.3 })).toThrow(/phase only moves the cycles walk, trot and gallop/));
  test("a misspelt joint suggests the right one", () => expect(call(quadruped, "horse", { joints: { "frontleft.elbow": 30 } })).toThrow(/unknown joint "frontleft.elbow" \(did you mean "frontLeft.elbow"\?\)/));
  test("an angle past the joint's range says the range and what the joint does", () => expect(call(quadruped, "deer", { joints: { "frontLeft.elbow": 200 } })).toThrow(/joints.frontLeft.elbow is 200°, past what the joint can bend: keep it from -15 to 140 \(positive folds the forearm forward and up\)/));
  test("a negative angle past the range", () => expect(call(quadruped, "horse", { joints: { neck: -90 } })).toThrow(/joints.neck is -90°.*from -60 to 70/));
  test("a huge angle", () => expect(call(quadruped, "horse", { joints: { neck: 1e9 } })).toThrow(/past what the joint can bend/));
  for (const bad of [Number.NaN, Number.NEGATIVE_INFINITY, "30", null, [30]]) test(`angle ${JSON.stringify(bad) ?? String(bad)}`, () => expect(call(quadruped, "horse", { joints: { neck: bad } })).toThrow(/joints.neck must be a number of degrees from -60 to 70/));
  test("joints as a list", () => expect(call(quadruped, "horse", { joints: [["neck", 20]] })).toThrow(/joints must be an object of joint angles/));
  test("lift out of range", () => expect(call(quadruped, "horse", { joints: { lift: 0.9 } })).toThrow(/joints.lift is 0.9°.*from -0.5 to 0.5/));
  test("a fractional angle is fine", () => expect(quadruped("horse", { joints: { neck: 12.5 } }).kind).toBe("quadruped horse"));
});

describe("a rig's joints are where its pose puts them", () => {
  const stand = quadruped("horse");
  test("standing hooves rest near the ground", () => {
    for (const leg of ["frontLeft", "frontRight", "hindLeft", "hindRight"]) expect(stand.at(`${leg}.hoof`)[1]).toBeLessThan(0.06);
  });
  test("folding the wrist lifts the hoof and leaves the other legs where they were", () => {
    const folded = quadruped("horse", { joints: { "frontLeft.wrist": 120 } });
    expect(folded.at("frontLeft.hoof")[1]).toBeGreaterThan(stand.at("frontLeft.hoof")[1] + 0.15);
    expect(near(folded.at("frontRight.hoof"), stand.at("frontRight.hoof"))).toBe(true);
  });
  test("raising the neck raises the head", () => expect(quadruped("horse", { joints: { neck: 40 } }).at("nose")[1]).toBeGreaterThan(stand.at("nose")[1] + 0.1));
  test("left legs are on the viewer's side", () => expect(stand.at("frontLeft.hoof")[2]).toBeGreaterThan(stand.at("frontRight.hoof")[2]));
  test("a gait is a cycle: phase 0, 1 and 2 are the same pose, 0.25 is not", () => {
    const at = (phase: number) => quadruped("horse", { pose: "gallop", phase }).at("hindLeft.hoof");
    expect(near(at(0), at(1), 1e-6) && near(at(0), at(2), 1e-6)).toBe(true);
    expect(near(at(-0.75), at(0.25), 1e-6)).toBe(true);
    expect(near(at(0), at(0.25), 1e-3)).toBe(false);
  });
  test("on() carries a shape with the joint", () => {
    const horn = (r: ReturnType<typeof quadruped>) => solidOf([r.on("head", sphere(0.05).at(0, 0.1, 0)).node]).box;
    const up = horn(quadruped("horse", { joints: { head: 40 } })), down = horn(quadruped("horse", { joints: { head: -40 } }));
    expect(up.hi[0]).not.toBeCloseTo(down.hi[0], 2);
  });
  test("at() with an unknown joint", () => expect(() => stand.at("hoof")).toThrow(/quadruped\(\)\.at: unknown joint "hoof".*choose one of/));
  test("at() with a bad offset", () => expect(() => Reflect.apply(stand.at, stand, ["head", [0, Number.NaN, 0]])).toThrow(/offset must be \[x, y, z\]/));
  test("on() with something that is not a shape", () => expect(() => Reflect.apply(stand.on, stand, ["head", { kind: "sphere" }])).toThrow(/quadruped\(\)\.on: the second argument must be a shape/));
});

describe("hand", () => {
  test("an unknown pose", () => expect(call(hand, { pose: "salute" })).toThrow(/^hand: unknown pose "salute"; choose one of "open", "wave"/));
  test("t without to", () => expect(call(hand, { pose: "open", t: 0.5 })).toThrow(/t moves from pose to another pose: give to as well/));
  for (const bad of [-0.1, 1.5, Number.NaN, "0.5"]) test(`t ${String(bad)}`, () => expect(call(hand, { pose: "open", to: "fist", t: bad })).toThrow(/t must be a number from 0 \(all "open"\) to 1 \(all "fist"\)/));
  for (const bad of [0, 0.1, 2, Number.NaN]) test(`forearm ${String(bad)}`, () => expect(call(hand, { forearm: bad })).toThrow(/forearm is how much of the forearm to draw, from 0.2/));
  test("a knuckle bent past 90", () => expect(call(hand, { joints: { "index.mcp": 120 } })).toThrow(/joints.index.mcp is 120°.*from -20 to 90/));
  test("t = 0 and t = 1 are the two poses", () => {
    const tip = (o: Parameters<typeof hand>[0]) => hand(o).at("index.tip");
    expect(near(tip({ pose: "open", to: "fist", t: 0 }), tip({ pose: "open" }), 1e-9)).toBe(true);
    expect(near(tip({ pose: "open", to: "fist", t: 1 }), tip({ pose: "fist" }), 1e-9)).toBe(true);
  });
  test("closing, the little finger folds before the index, as hand.js does", () => {
    const mid = hand({ pose: "open", to: "fist", t: 0.35 }), open = hand({ pose: "open" });
    const moved = (f: string) => Math.hypot(...([0, 1, 2] as const).map((a) => mid.at(`${f}.tip`)[a] - open.at(`${f}.tip`)[a]));
    expect(moved("little")).toBeGreaterThan(moved("index") + 0.05);
  });
  test("bending the middle joint alone bends the last joint at two thirds", () => {
    const a = hand({ joints: { "middle.pip": 60 } }), b = hand({ joints: { "middle.pip": 60, "middle.dip": 40.2 } });
    expect(near(a.at("middle.tip"), b.at("middle.tip"), 1e-9)).toBe(true);
  });
});

describe("human and bird", () => {
  test("an unknown build", () => expect(call(human, { build: "giant" })).toThrow(/^human: unknown build "giant"; choose one of "athletic", "slender", "heavy"/));
  test("phase on a still", () => expect(call(human, { pose: "wave", phase: 0.5 })).toThrow(/phase only moves the cycles walk and run/));
  test("an elbow bent backwards", () => expect(call(human, { joints: { elbowLeft: -20 } })).toThrow(/joints.elbowLeft is -20°.*from 0 to 150/));
  test("an unknown bird names the closest one to start from", () => expect(call(bird, "penguin")).toThrow(/^bird: unknown bird "penguin".*"swan"/));
  test("phase moves only the wingbeat", () => expect(call(bird, "eagle", { pose: "perch", phase: 0.2 })).toThrow(/phase only moves the wingbeat of "fly"/));
  test("raising the right arm raises the right hand", () => expect(human({ pose: "victory" }).at("fingersRight")[1]).toBeGreaterThan(human().at("crown")[1]));
});

describe("every rig draws a readable picture", () => {
  const rigs = [
    ["horse", quadruped("horse", { pose: "gallop", phase: 0.3 })],
    ["deer", quadruped("deer")],
    ["big cat", quadruped("bigcat", { pose: "walk", phase: 0.4 })],
    ["hand", hand({ pose: "peace" })],
    ["human", human({ pose: "run", phase: 0.2 })],
    ["eagle", bird("eagle", { pose: "glide" })],
  ] as const;
  for (const [name, r] of rigs)
    test(name, () => {
      const cov = coverage(draw(solid({ parts: [r.body.rotate(0, -25, 0)], cols: 48 })));
      expect(cov.cells).toBeGreaterThan(80);
    }, 60_000);
});

describe("ogive and emit", () => {
  for (const bad of [0, -1, Number.NaN, "1"]) test(`ogive radius ${String(bad)}`, () => expect(call(ogive, bad, 1)).toThrow(/^ogive: radius must be a number from 0.001 to 1000/));
  test("ogive height past the limit", () => expect(call(ogive, 1, 1001)).toThrow(/^ogive: height/));
  test("the ogive's base is its radius and its tip a point", () => {
    const d = solidOf([ogive(0.5, 2).node]).d;
    expect(d([0.5, -1, 0])).toBeCloseTo(0, 6);
    expect(d([0, 1, 0])).toBeCloseTo(0, 6);
    expect(d([0.3, 0.9, 0])).toBeGreaterThan(0);
  });
  for (const bad of [-0.1, 1.5, Number.NaN, "1"]) test(`emit(${String(bad)})`, () => expect(() => Reflect.apply(sphere(1).emit, sphere(1), [bad])).toThrow(/^emit: must be a number from 0 \(dark\) to 1 \(full brightness\)/));
  test("a plume alone, with no surface, still draws", () => {
    const cov = coverage(draw(solid({ parts: [cone(0.4, 2, 0.1).emit(0.8)], cols: 40 })));
    expect(cov.cells).toBeGreaterThan(40);
  });
  test("an emitter in front adds light and leaves what stands behind it drawn", () => {
    const level = (bleed: ReturnType<typeof sphere>[]) => {
      const p = draw(solid({ parts: [sphere(1)], bleed, cols: 40 }));
      if (p.kind !== "glyphs") throw new Error("expected glyphs");
      const g = p.modes.dark;
      return g.cells[Math.floor(g.rows / 2) * g.cols + Math.floor(g.cols / 2)]?.level ?? -1;
    };
    const plain = level([]), lit = level([cylinder(0.3, 3).at(0, 0, 1.5).emit(0.3)]);
    expect(plain).toBeGreaterThan(0);
    expect(lit).toBeGreaterThan(plain);
  });
  test("emit 0 adds nothing", () => {
    const a = draw(solid({ parts: [union(sphere(1), cylinder(0.3, 3).at(2, 0, 0).emit(0))], cols: 40 }));
    expect(coverage(a).spanCols).toBeLessThan(40);
  });
  test("a turning plume keeps its light", () => {
    const frames = spin({ kind: "solid", parts: [union(cylinder(0.3, 1), cone(0.3, 1.5, 0.1).at(0, -1.3, 0).emit(0.9))], bleed: [], light: "side", edges: false, look: "glyphs", fov: 33.4, tone: {}, cols: 40, aspect: 1 }, 4);
    for (const f of frames) expect(coverage(f).cells).toBeGreaterThan(30);
  }, 60_000);
});

describe("the horse is built like a horse", () => {
  const stand = quadruped("horse");
  const box = solidOf([stand.body.node]).box;
  test("its body is about as long as it is tall at the withers, not a long tube", () => {
    const length = box.hi[0] - box.lo[0], tall = box.hi[1] - box.lo[1];
    expect(length / tall).toBeLessThan(1.55);
  });
  test("the cannon is slimmer than the knee and the fetlock, so the joints show", () => {
    const s = solidOf([stand.body.node]);
    const width = (y: number, x0: number) => {
      let w = 0;
      for (let x = x0 - 0.12; x < x0 + 0.12; x += 0.002) if (s.d([x, y, 0.11]) < 0) w += 0.002;
      return w;
    };
    const x = stand.at("frontLeft.wrist")[0], knee = width(stand.at("frontLeft.wrist")[1], x), cannon = width((stand.at("frontLeft.wrist")[1] + stand.at("frontLeft.fetlock")[1]) / 2, x);
    expect(cannon).toBeLessThan(knee * 0.85);
  });
  test("the head is longer than it is deep", () => {
    const len = Math.hypot(stand.at("nose")[0] - stand.at("head")[0], stand.at("nose")[1] - stand.at("head")[1]);
    expect(len).toBeGreaterThan(0.33);
  });
});
