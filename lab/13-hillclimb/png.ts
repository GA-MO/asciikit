import { inflateSync } from "node:zlib";

export type Pixels = { w: number; h: number; lum: Uint8Array };

const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 4: 2, 6: 4 };

export function readPng(bytes: Uint8Array): Pixels {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) !== 0x89504e47) throw new Error("not a PNG file");
  let o = 8, w = 0, h = 0, channels = 0;
  const idat: Uint8Array[] = [];
  while (o < bytes.length) {
    const size = view.getUint32(o), type = String.fromCharCode(...bytes.subarray(o + 4, o + 8)), data = bytes.subarray(o + 8, o + 8 + size);
    if (type === "IHDR") {
      w = view.getUint32(o + 8);
      h = view.getUint32(o + 12);
      const depth = data[8]!, colour = data[9]!, interlace = data[12]!;
      const ch = CHANNELS[colour];
      if (depth !== 8 || !ch || interlace !== 0) throw new Error(`PNG must be 8-bit, non-interlaced grey or RGB(A); got depth ${depth}, colour type ${colour}, interlace ${interlace}`);
      channels = ch;
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    o += 12 + size;
  }
  if (!channels) throw new Error("PNG has no IHDR");
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * channels;
  if (raw.length !== h * (stride + 1)) throw new Error(`PNG data is ${raw.length} bytes, expected ${h * (stride + 1)}`);
  const px = new Uint8Array(h * stride);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)]!;
    const src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? px[dst + x - channels]! : 0;
      const b = y > 0 ? px[dst - stride + x]! : 0;
      const c = x >= channels && y > 0 ? px[dst - stride + x - channels]! : 0;
      const r = raw[src + x]!;
      let v: number;
      if (filter === 0) v = r;
      else if (filter === 1) v = r + a;
      else if (filter === 2) v = r + b;
      else if (filter === 3) v = r + ((a + b) >> 1);
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v = r + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      } else throw new Error(`PNG row ${y} has unknown filter ${filter}`);
      px[dst + x] = v & 255;
    }
  }
  const lum = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * channels;
    lum[i] = channels < 3 ? px[p]! : Math.round(0.2126 * px[p]! + 0.7152 * px[p + 1]! + 0.0722 * px[p + 2]!);
  }
  return { w, h, lum };
}
