import { expect, test } from "bun:test";
import { method as shape } from "../02-shape/method.ts";
import { toText } from "../core/art.ts";
import { SCENES } from "../scenes.ts";
import { BASELINE } from "./params.ts";
import { hybrid } from "./mapper.ts";
import { fieldOf } from "./render.ts";

const reference = shape.variants.find((v) => v.id === "hybrid")!;

test("BASELINE through this folder's renderer and mapper reproduces 02-shape hybrid on every scene", async () => {
  const map = await hybrid(BASELINE);
  for (const scene of SCENES) {
    const ours = toText(map(await fieldOf(scene, BASELINE)));
    expect(ours).toBe(toText(await reference.render(scene)));
  }
}, 120000);
