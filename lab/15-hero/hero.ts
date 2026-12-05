import { mountStage, readParams, showError, type Stage } from "../14-webgl/stage.ts";
import type { Vec3 } from "../14-webgl/renderer.ts";
import { INTRO, LOOP, STILL_AT, shotAt } from "./timeline.ts";

type Take = "intro" | "loop";
const isTake = (s: string | null): s is Take => s === "intro" || s === "loop";

function drawAt(stage: Stage, t: number, light: Vec3, reveal: number | null) {
  const s = shotAt(t);
  stage.renderer.draw({ a: s.a, b: s.b, mix: s.mix, spin: s.spin, light: [light[0] + s.drift[0], light[1] + s.drift[1], light[2]], reveal });
}

const FPS = 60;
const framesOf = (take: Take) => Math.round((take === "intro" ? INTRO + 2.1 : LOOP) * FPS);

async function capture(stage: Stage, take: Take) {
  const count = framesOf(take);
  const light = stage.light(0).at;
  const t0 = performance.now();
  const changed: number[] = [];
  const level = (g: number) => Math.round((g / 255) * 15);
  const cellsChanged = (a: Uint8Array, b: Uint8Array) => {
    let n = 0;
    for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || level(a[i + 1]!) !== level(b[i + 1]!)) n++;
    return n;
  };
  let first: Uint8Array = new Uint8Array(0), prev: Uint8Array = first;
  for (let i = 0; i < count; i++) {
    const t = i / FPS;
    drawAt(stage, t, light, take === "intro" ? t : null);
    const cells = stage.renderer.cells();
    if (i === 0) first = cells;
    else changed.push(cellsChanged(prev, cells));
    prev = cells;
    const png = await new Promise<Blob | null>((r) => stage.canvas.toBlob(r, "image/png"));
    if (!png) throw new Error(`frame ${i} could not be read from the canvas`);
    const res = await fetch(`/frame?take=${take}&i=${i}`, { method: "POST", body: png });
    if (!res.ok) throw new Error(`saving frame ${i} failed: ${await res.text()}`);
  }
  if (take === "loop") changed.push(cellsChanged(prev, first));
  return { take, frames: count, fps: FPS, canvas: [stage.canvas.width, stage.canvas.height], seconds: +((performance.now() - t0) / 1000).toFixed(1), cellsChangedPerFrame: changed };
}

async function main() {
  const { cols, dpr, forceReduce, query } = readParams("torus", 120);
  const canvas = document.querySelector("canvas");
  if (!canvas) throw new Error("the page has no canvas");
  const stage = await mountStage(canvas, cols, dpr, forceReduce);
  const take = query.get("record");
  if (take !== null) {
    if (!isTake(take)) throw new Error(`record must be "intro" or "loop", got "${take}".`);
    Object.assign(window, { heroCapture: () => capture(stage, take) });
    drawAt(stage, 0, stage.light(0).at, take === "intro" ? 0 : null);
    return;
  }

  let clock = query.get("intro") === "skip" ? INTRO : 0, last = performance.now(), frame = 0;
  const still = () => drawAt(stage, STILL_AT, stage.light(1).at, null);
  const tick = (now: number) => {
    frame = 0;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!stage.visible()) return;
    if (stage.reducedMotion()) {
      still();
      return;
    }
    clock += dt;
    drawAt(stage, clock, stage.light(dt).at, clock < INTRO ? clock : null);
    frame = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };
  stage.onChange(wake);
  if (stage.reducedMotion()) still();
  else drawAt(stage, 0, stage.light(0).at, 0);
  wake();
}

main().catch(showError);
