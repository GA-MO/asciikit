const RAMP = " .:-=+*#%@";
const [input, colsArg = "72", mode = "fill", invertArg = "no"] = process.argv.slice(2);
if (!input) throw new Error("usage: bun img.ts <image> [cols] [fill|edge] [invert]");
const cols = Number(colsArg);
const cellAspect = (14 * 0.6 + 4) / 14;
const SS = 3;

const info = await Bun.$`sips -g pixelWidth -g pixelHeight ${input}`.text();
const w0 = Number(/pixelWidth: (\d+)/.exec(info)?.[1]);
const h0 = Number(/pixelHeight: (\d+)/.exec(info)?.[1]);
const rows = Math.round((cols * cellAspect * h0) / w0);
const W = cols * SS, H = rows * SS;
const tmp = `${import.meta.dir}/out/_src.bmp`;
await Bun.$`sips -s format bmp --resampleHeightWidth ${H} ${W} ${input} --out ${tmp}`.quiet();
const buf = Buffer.from(await Bun.file(tmp).arrayBuffer());
const off = buf.readUInt32LE(10), bw = buf.readInt32LE(18), bh = buf.readInt32LE(22), bpp = buf.readUInt16LE(28) / 8;
const stride = Math.ceil((bw * bpp) / 4) * 4;
const lum = new Float32Array(W * H);
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const sy = bh > 0 ? bh - 1 - y : y;
    const i = off + sy * stride + x * bpp;
    const v = (0.0722 * buf[i]! + 0.7152 * buf[i + 1]! + 0.2126 * buf[i + 2]!) / 255;
    lum[y * W + x] = invertArg === "invert" ? 1 - v : v;
  }

const sorted = Float32Array.from(lum).sort();
const lo = sorted[Math.floor(sorted.length * 0.02)]!, hi = sorted[Math.floor(sorted.length * 0.98)]!;
const at = (x: number, y: number) => lum[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))]!;

const grid: { ch: string; b: number }[][] = [];
for (let r = 0; r < rows; r++) {
  const row: { ch: string; b: number }[] = [];
  for (let c = 0; c < cols; c++) {
    let s = 0, gx = 0, gy = 0;
    for (let y = r * SS; y < (r + 1) * SS; y++)
      for (let x = c * SS; x < (c + 1) * SS; x++) {
        s += at(x, y);
        gx += at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1);
        gy += at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1);
      }
    const b = Math.pow(Math.min(1, Math.max(0, (s / (SS * SS) - lo) / (hi - lo || 1))), 1.15);
    let ch = RAMP[Math.round(b * (RAMP.length - 1))]!;
    const mag = Math.hypot(gx, gy) / (SS * SS);
    if (mode === "edge" && mag > 0.9) {
      const a = ((Math.atan2(gy, gx / cellAspect) * 180) / Math.PI + 180) % 180;
      ch = a < 22.5 || a >= 157.5 ? "|" : a < 67.5 ? "/" : a < 112.5 ? "-" : "\\";
    }
    row.push({ ch, b: ch === " " ? 0 : Math.max(b, mode === "edge" && "|/-\\".includes(ch) ? 0.7 : 0) });
  }
  grid.push(row);
}

const name = input.split("/").pop()!.replace(/\.\w+$/, "").replace(/\s+/g, "-").toLowerCase() + (mode === "edge" ? "-edge" : "");
const esc = (c: string) => (c === "<" ? "&lt;" : c === "&" ? "&amp;" : c === "\\" ? "&#92;" : c);
const body = grid
  .map((row) => row.map(({ ch, b }) => (ch === " " ? " " : `<span style="color:hsl(0 0% ${Math.round(28 + b * 64)}%)">${esc(ch)}</span>`)).join(""))
  .join("\n");
await Bun.write(`${import.meta.dir}/out/${name}.html`, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#1c1c1c;height:100%}body{display:grid;place-items:center}pre{font:12px/1 "SF Mono",Menlo,monospace;letter-spacing:3.4px;margin:0}</style><pre>${body}</pre>`);
await Bun.write(`${import.meta.dir}/out/${name}.txt`, grid.map((r) => r.map((c) => c.ch).join("").trimEnd()).join("\n"));
console.log(name, cols, "x", rows);
