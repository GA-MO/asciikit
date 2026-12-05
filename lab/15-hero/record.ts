import { mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { loadavg } from "node:os";
import { join } from "node:path";
import { ORIGIN, SPACE, baton, serverUp } from "../14-webgl/baton.ts";
import { run } from "../core/platform.ts";
import { INTRO } from "./timeline.ts";

const TAKES = ["intro", "loop"] as const;
type Take = (typeof TAKES)[number];
const CLIPS = join(import.meta.dir, "clips");
const OUT = join(import.meta.dir, "out");
const FRAMES = join(OUT, "frames");
const MAX_BYTES = 8 * 1024 * 1024;
const FPS = 60;

const tool = (name: string) => {
  const hit = Bun.which(name);
  if (!hit) throw new Error(`${name} is not on PATH. Install FFmpeg (ffmpeg.org, or winget, brew or apt install ffmpeg) to encode the clips.`);
  return hit;
};
const ffmpeg = tool("ffmpeg"), ffprobe = tool("ffprobe");

const script = (take: Take) => `
const task = await taskSpace(${JSON.stringify(SPACE)});
const page = task.page("p1");
await page.emulate({ width: 1280, height: 900 });
await page.goto(${JSON.stringify(ORIGIN)} + "/15-hero/index.html?dpr=1&record=${take}");
await page.waitForFunction(() => typeof window.heroCapture === "function");
console.log(JSON.stringify(await page.evaluate(() => window.heroCapture())));
`;

async function encode(take: Take): Promise<string> {
  const dir = join(FRAMES, take);
  const count = readdirSync(dir).filter((f) => f.endsWith(".png")).length;
  if (count === 0) throw new Error(`no frames were captured for ${take}`);
  mkdirSync(CLIPS, { recursive: true });
  const file = join(CLIPS, `hero-${take}.webm`);
  await run([ffmpeg, "-v", "error", "-y", "-framerate", String(FPS), "-i", join(dir, "%05d.png"), "-c:v", "libvpx-vp9", "-crf", "20", "-b:v", "0", "-auto-alt-ref", "0", "-g", "9999", "-row-mt", "1", "-pix_fmt", "yuv420p", "-an", file], `ffmpeg encode ${take}`);
  return file;
}

async function motion(file: string, loops: number): Promise<number[]> {
  mkdirSync(OUT, { recursive: true });
  const log = join(OUT, "motion.txt");
  const logArg = log.replace(/\\/g, "/").replace(/:/g, "\\\\:");
  await run([ffmpeg, "-v", "error", "-stream_loop", String(loops - 1), "-i", file, "-vf", `tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=${logArg}`, "-f", "null", "-"], "ffmpeg motion");
  const text = await Bun.file(log).text();
  rmSync(log, { force: true });
  return [...text.matchAll(/YAVG=([-+\d.eE]+)/g)].map((m) => {
    const value = Number(m[1]);
    if (!Number.isFinite(value)) throw new Error(`ffmpeg printed an unreadable YAVG "${m[1]}"`);
    return value;
  });
}

async function check(take: Take, file: string) {
  const bytes = statSync(file).size;
  if (bytes > MAX_BYTES) throw new Error(`${file} is ${bytes} bytes, over the 8 MB limit`);
  const probe: unknown = JSON.parse(await run([ffprobe, "-v", "error", "-select_streams", "v:0", "-count_frames", "-show_entries", "stream=nb_read_frames,width,height,r_frame_rate", "-of", "json", file], "ffprobe"));
  const diff = await motion(file, take === "loop" ? 2 : 1);
  const frames = take === "loop" ? diff.length / 2 + 0.5 : diff.length + 1;
  const inClip = diff.slice(0, Math.round(frames) - 1);
  const moving = inClip.filter((d) => d > 0);
  const sorted = [...moving].sort((a, b) => a - b);
  const med = sorted[sorted.length >> 1] ?? 0;
  const pops = inClip.flatMap((d, i) => {
    const near = Math.max(inClip[i - 1] ?? 0, inClip[i + 1] ?? 0, 0.05);
    return d > 2.5 * near && d > 3 * med ? [{ frame: i + 1, diff: +d.toFixed(3) }] : [];
  });
  const still = inClip.flatMap((d, i) => (d === 0 && (inClip[i - 1] ?? 0) > med / 2 && (inClip[i + 1] ?? 0) > med / 2 ? [i + 1] : []));
  return {
    bytes,
    probe,
    motionPerFrame: { median: +med.toFixed(3), p95: +(sorted[Math.floor(sorted.length * 0.95)] ?? 0).toFixed(3), max: +(sorted.at(-1) ?? 0).toFixed(3) },
    seamLastToFirst: take === "loop" ? +(diff[Math.round(frames) - 1] ?? NaN).toFixed(3) : null,
    pops,
    frozenMidMotion: still,
  };
}

async function poster(file: string, take: Take) {
  const at = take === "intro" ? INTRO + 2 : 0;
  await run([ffmpeg, "-v", "error", "-y", "-ss", String(at), "-i", file, "-frames:v", "1", "-vf", "scale=960:-1", join(CLIPS, `hero-${take}-poster.png`)], "ffmpeg poster");
}

async function sheet(file: string, take: Take) {
  const rows = take === "loop" ? 8 : 3;
  await run([ffmpeg, "-v", "error", "-y", "-i", file, "-vf", `fps=4,scale=480:-1,tile=6x${rows}`, "-frames:v", "1", join(OUT, `${take}-sheet.png`)], "ffmpeg contact sheet");
}

await serverUp();
const checkOnly = process.argv.includes("--check-only");
const previous: unknown = checkOnly ? await Bun.file(join(import.meta.dir, "clips.json")).json() : {};
const kept = typeof previous === "object" && previous !== null ? previous : {};
const report: Record<string, unknown> = {
  ...kept,
  method: "Deterministic capture: the real page draws frame i at t = i/60 in Chrome, posts canvas.toBlob PNG to serve.ts, and ffmpeg encodes VP9 at 60 fps.",
  ...(checkOnly ? {} : { loadavgBefore: loadavg().map((x) => +x.toFixed(2)) }),
};
const checkLoad = loadavg().map((x) => +x.toFixed(2));
for (const take of checkOnly ? [] : TAKES) {
  rmSync(join(FRAMES, take), { recursive: true, force: true });
  const inPage = await baton(script(take), 300_000);
  await encode(take);
  rmSync(join(FRAMES, take), { recursive: true, force: true });
  report[take] = { inPage };
}
for (const take of TAKES) {
  const file = join(CLIPS, `hero-${take}.webm`);
  await sheet(file, take);
  await poster(file, take);
  const prev = report[take];
  report[take] = { ...(typeof prev === "object" && prev !== null ? prev : {}), ...(await check(take, file)) };
}
rmSync(FRAMES, { recursive: true, force: true });
if (!checkOnly) report["loadavgAfter"] = loadavg().map((x) => +x.toFixed(2));
if (checkOnly) report["checkedAgain"] = { why: "motion figures re-measured from the committed clips after fixing the YAVG parser, which read 9.41e-05 as 9.41", loadavgBefore: checkLoad, loadavgAfter: loadavg().map((x) => +x.toFixed(2)) };
await Bun.write(join(import.meta.dir, "clips.json"), JSON.stringify(report, null, 1) + "\n");
console.log(JSON.stringify(report, null, 1));
