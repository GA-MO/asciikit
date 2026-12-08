import { capsule, ellipsoid, mesh, smoothUnion, type HandShape, type Scene, type Vec3 } from "../lib/scene.ts";

export const prompt = "A life-size human hand and forearm rising into the frame from an elbow below: the palm opens, the fingers fold into a fist little finger first with the knuckles rising, the index straightens to point, and the hand opens again. The forearm tapers from a full muscle near the elbow to a slim wrist. Key light from the upper left, a rim light behind tracing the silhouette on a dark field. Mood: a quiet anatomy study.";

const STEPS: readonly (readonly [number, HandShape, HandShape])[] = [
  [0.08, "open", "fist"],
  [0.46, "fist", "point"],
  [0.74, "point", "open"],
];
const SPAN = 0.26;

function poseAt(t: number): { pose: HandShape; to: HandShape; t: number } {
  let at: { pose: HandShape; to: HandShape; t: number } = { pose: "open", to: "open", t: 1 };
  for (const [start, from, to] of STEPS) if (t >= start) at = { pose: from, to, t: Math.min(1, (t - start) / SPAN) };
  return at;
}

const along = (a: Vec3, b: Vec3, k: number, side: Vec3 = [0, 0, 0]): Vec3 => [a[0] + (b[0] - a[0]) * k + side[0], a[1] + (b[1] - a[1]) * k + side[1], a[2] + (b[2] - a[2]) * k + side[2]];

export const scene = (t: number): Scene => {
  const r = mesh("hand", { ...poseAt(t), view: { yaw: -18 + 8 * Math.sin(2 * Math.PI * t) } });
  const wrist = r.at("HandMain", [0, 0.12, 0]), elbow = along(wrist, r.at("HandMain", [0, -1.55, 0]), 1, [-0.3, 0, 0.15]);
  const shoulder = along(elbow, elbow, 0, [1.2, -1.3, 0.5]);
  const forearm = smoothUnion(
    capsule(wrist, elbow, 0.19, 0.25),
    ellipsoid([0.27, 0.5, 0.24]).rotate(0, 0, -11).at(...along(wrist, elbow, 0.66, [-0.05, 0, 0])),
    ellipsoid([0.2, 0.2, 0.2]).at(...along(elbow, elbow, 0, [-0.12, -0.08, 0.14])),
    0.12,
  );
  const upper = capsule(elbow, shoulder, 0.28, 0.36);
  return {
    parts: [smoothUnion(r.body, forearm, 0.06)],
    bleed: [smoothUnion(upper, ellipsoid([0.27, 0.27, 0.27]).at(...elbow), 0.1)],
    light: "upper-left",
    tone: { ambient: 0.14, rim: 0.9, exposure: 0.35 },
    cols: 96,
    aspect: 0.72,
  };
};
