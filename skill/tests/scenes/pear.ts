import type { Image, Scene } from "../../lib/scene.ts";

export const prompt = "A studio photo of a single pear on a seamless grey sweep, cut out onto the field and drawn in half blocks. Window light from the upper left; still-life calm.";

function pear(width: number, height: number): Image {
  const data = new Uint8Array(width * height * 4);
  const body = (x: number, y: number) => {
    const low = Math.hypot(x, y - 0.3) - 0.44, high = Math.hypot(x, y + 0.25) - 0.19, k = 0.3;
    const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (high - low)) / k));
    return high * (1 - h) + low * h - k * h * (1 - h);
  };
  for (let py = 0; py < height; py++)
    for (let px = 0; px < width; px++) {
      const x = (px - width / 2) / (height / 2), y = (py - height / 2) / (height / 2);
      const stem = Math.abs(x - 0.03 - 0.25 * Math.max(0, -0.45 - y)) < 0.045 && y > -0.72 && y < -0.38;
      const d = body(x, y), o = (py * width + px) * 4;
      let rgb: [number, number, number] = [217, 214, 207];
      if (stem) rgb = [74, 59, 34];
      else if (d < 0) {
        const light = Math.max(0, Math.min(1, 1 - Math.hypot(x + 0.16, y - 0.08) / 0.7));
        rgb = [62 + 170 * light, 61 + 166 * light, 28 + 164 * light];
      }
      data.set([Math.round(rgb[0]), Math.round(rgb[1]), Math.round(rgb[2]), 255], o);
    }
  return { width, height, data };
}

export const scene: Scene = {
  photo: pear(900, 700),
};
