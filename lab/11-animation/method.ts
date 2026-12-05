import { gridFor } from "../core/frame.ts";
import { runCli, type Method } from "../core/method.ts";
import { frames } from "./frames.ts";

const grid = gridFor("spaced", 64);

export const method: Method = {
  id: "11-animation",
  title: "Animation",
  timed: "render",
  variants: [
    {
      id: "spin",
      label: "24 frames · mesh + hybrid mapper · played in the page",
      render: async (s) => (await frames(s, grid, 1)).arts[0]!,
      animate: async (s) => (await frames(s, grid)).arts,
    },
  ],
};

if (import.meta.main) await runCli(method, import.meta.dir);
