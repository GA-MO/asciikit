import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { loadavg } from "node:os";
import { join } from "node:path";
import { run } from "../core/platform.ts";
import { baton } from "../14-webgl/baton.ts";
import { ANIMS, ANIM_IDS, type AnimId } from "./anims.ts";
import { FRAMES, SPACE, serve } from "./serve.ts";
import type { Mode } from "./spec.ts";

const CLIPS = join(import.meta.dir, "clips");
const OUT = join(import.meta.dir, "out");
const FPS = 60;
const MAX_TOTAL = 12 * 1024 * 1024;
const MODES: Mode[] = ["dark", "light"];

const ffmpeg = Bun.which("ffmpeg"), ffprobe = Bun.which("ffprobe");
if (!ffmpeg || !ffprobe) {
  console.log("skipped: ffmpeg and ffprobe are not on PATH, so no clips were encoded. Install FFmpeg (ffmpeg.org, or winget, brew or apt install ffmpeg) to record them; the page itself needs neither.");
  process.exit(0);
}
const server = serve(0);
const ORIGIN = `http://127.0.0.1:${server.port}`;

const name = (anim: AnimId, mode: Mode) => `${anim}-${mode}`;

const script = (anim: AnimId, mode: Mode) => `
const task = await taskSpace(${JSON.stringify(SPACE)});
const page = task.page("p1");
await page.emulate({ width: 1280, height: 860 });
await page.goto(${JSON.stringify(ORIGIN)} + "/19-tone/index.html?dpr=1&cols=120&scene=${ANIMS[anim].clip}&anim=${anim}&bg=${mode}");
await page.waitForFunction(() => window.toneLab && window.toneLab.canvas()[0] > 300);
await page.waitForTimeout(600);
console.log(JSON.stringify(await page.evaluate(() => window.toneLab.capture(${JSON.stringify(name(anim, mode))}, ${ANIMS[anim].seconds}, ${FPS}))));
`;

async function encode(clip: string): Promise<string> {
  const dir = join(FRAMES, clip);
  if (readdirSync(dir).filter((f) => f.endsWith(".png")).length === 0) throw new Error(`no frames were captured for ${clip}`);
  mkdirSync(CLIPS, { recursive: true });
  const file = join(CLIPS, `${clip}.mp4`);
  await run([ffmpeg!, "-v", "error", "-y", "-framerate", String(FPS), "-i", join(dir, "%05d.png"), "-vf", "crop=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-preset", "slow", "-tune", "animation", "-crf", "23", "-x264-params", "keyint=9999:scenecut=0", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", file], `ffmpeg encode ${clip}`);
  return file;
}

async function poster(anim: AnimId, clip: string): Promise<void> {
  const frames = readdirSync(join(FRAMES, clip)).filter((f) => f.endsWith(".png")).length;
  const still = join(FRAMES, clip, `${String(Math.round(ANIMS[anim].still * FPS) % frames).padStart(5, "0")}.png`);
  if (!existsSync(still)) throw new Error(`frame ${still} for the ${clip} poster is missing`);
  const file = join(CLIPS, `${clip}.png`);
  await run([ffmpeg!, "-v", "error", "-y", "-i", still, "-vf", "crop=trunc(iw/2)*2:trunc(ih/2)*2,split[a][b];[a]palettegen=max_colors=256:stats_mode=single[p];[b][p]paletteuse=dither=none", "-frames:v", "1", file], `ffmpeg poster ${clip}`);
}

async function motion(file: string): Promise<number[]> {
  const log = join(OUT, "motion.txt");
  const logArg = log.replace(/\\/g, "/").replace(/:/g, "\\\\:");
  await run([ffmpeg!, "-v", "error", "-stream_loop", "1", "-i", file, "-vf", `tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=${logArg}`, "-f", "null", "-"], "ffmpeg motion");
  const text = await Bun.file(log).text();
  rmSync(log, { force: true });
  return [...text.matchAll(/YAVG=([-+.\deE]+)/g)].map((m) => Number(m[1]));
}

async function check(clip: string, file: string) {
  const probe: unknown = JSON.parse(await run([ffprobe!, "-v", "error", "-select_streams", "v:0", "-count_frames", "-show_entries", "stream=nb_read_frames,width,height,r_frame_rate", "-of", "json", file], "ffprobe"));
  const diff = await motion(file);
  const frames = Math.round(diff.length / 2 + 0.5);
  const inClip = diff.slice(0, frames - 1);
  const moving = inClip.filter((d) => d > 0);
  const sorted = [...moving].sort((a, b) => a - b);
  const med = sorted[sorted.length >> 1] ?? 0;
  const pops = inClip.flatMap((d, i) => {
    const near = Math.max(inClip[i - 1] ?? 0, inClip[i + 1] ?? 0, 0.05);
    return d > 2.5 * near && d > 3 * med ? [{ frame: i + 1, diff: +d.toFixed(3) }] : [];
  });
  const frozen = inClip.flatMap((d, i) => (d === 0 && (inClip[i - 1] ?? 0) > med / 2 && (inClip[i + 1] ?? 0) > med / 2 ? [i + 1] : []));
  await run([ffmpeg!, "-v", "error", "-y", "-i", file, "-vf", "fps=2,scale=320:-1,tile=4x4", "-frames:v", "1", join(OUT, `${clip}-sheet.png`)], "ffmpeg contact sheet");
  return {
    bytes: statSync(file).size,
    probe,
    motionPerFrame: { median: +med.toFixed(3), p95: +(sorted[Math.floor(sorted.length * 0.95)] ?? 0).toFixed(3), max: +(sorted.at(-1) ?? 0).toFixed(3) },
    seamLastToFirst: +(diff[frames - 1] ?? NaN).toFixed(3),
    seamNeighbours: [+(diff[frames - 2] ?? NaN).toFixed(3), +(diff[frames] ?? NaN).toFixed(3)],
    pops,
    frozenMidMotion: frozen,
  };
}

const keep = process.argv.includes("--keep");
const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const report: Record<string, unknown> = {
  method: "Deterministic capture: the real page draws frame i at t = i/60 in a real Chrome window driven by baton, posts canvas.toBlob PNG to serve.ts, and ffmpeg encodes H.264 (crf 23, tune animation, one keyframe) at 60 fps. The follow clip moves the light with real pointermove events along a figure-eight path.",
  loadavgBefore: loadavg().map((x) => +x.toFixed(2)),
};
for (const anim of ANIM_IDS)
  for (const mode of MODES) {
    const clip = name(anim, mode);
    if (only.length && !only.includes(clip)) continue;
    const file = join(CLIPS, `${clip}.mp4`);
    let inPage: unknown = null;
    if (!process.argv.includes("--check-only")) {
      rmSync(join(FRAMES, clip), { recursive: true, force: true });
      inPage = await baton(script(anim, mode), 300_000);
      await encode(clip);
      await poster(anim, clip);
      if (!keep) rmSync(join(FRAMES, clip), { recursive: true, force: true });
    }
    const checked = await check(clip, file);
    const changed = typeof inPage === "object" && inPage !== null && "cellsChangedPerFrame" in inPage && Array.isArray(inPage.cellsChangedPerFrame) ? inPage.cellsChangedPerFrame.filter((x): x is number => typeof x === "number") : [];
    const still = join(CLIPS, `${clip}.png`);
    report[clip] = { scene: ANIMS[anim].clip, poster: existsSync(still) ? { file: `clips/${clip}.png`, atSeconds: ANIMS[anim].still, bytes: statSync(still).size } : null, ...checked, cellsChanged: changed.length ? { median: [...changed].sort((a, b) => a - b)[changed.length >> 1], max: Math.max(...changed), seam: changed.at(-1), beforeSeam: changed.at(-2) } : null };
    console.error(`${clip}: ${(checked.bytes / 1024 / 1024).toFixed(2)} MB, pops ${checked.pops.length}, frozen ${checked.frozenMidMotion.length}`);
  }
if (!keep) rmSync(FRAMES, { recursive: true, force: true });
if (!process.argv.includes("--check-only")) await baton(`const task = await taskSpace(${JSON.stringify(SPACE)});\nawait task.finish({ keep: [] });\nconsole.log("{}");`, 60_000);
server.stop(true);
const total = readdirSync(CLIPS).filter((f) => f.endsWith(".mp4") || f.endsWith(".png")).reduce((s, f) => s + statSync(join(CLIPS, f)).size, 0);
report["totalBytes"] = total;
report["loadavgAfter"] = loadavg().map((x) => +x.toFixed(2));
if (total > MAX_TOTAL) throw new Error(`the clips add up to ${total} bytes, over the 12 MB budget`);
if (!process.argv.includes("--check-only") && only.length === 0) await Bun.write(join(import.meta.dir, "clips.json"), JSON.stringify(report, null, 1) + "\n");
console.log(JSON.stringify(report, null, 1));
