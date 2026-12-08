import { mesh, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "นักวิ่งกำลังวิ่งเต็มฝีเท้า มองจากด้านข้าง แสงขอบ";

const runner = mesh("human", { pose: "run", phase: 0.25 });

export const scene: Scene = {
  parts: [runner.body],
  light: "upper-left",
  tone: { ambient: 0.14, rim: 0.9 },
  cols: 112,
  aspect: 0.85,
};
