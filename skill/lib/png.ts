import { deflateSync, inflateSync } from "node:zlib";
import type { Image } from "./scene.ts";

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

export function encodePng(image: Image): Uint8Array {
  const { width: w, height: h, data } = image;
  const raw = new Uint8Array(h * (1 + w * 4));
  for (let y = 0; y < h; y++) raw.set(data.subarray(y * w * 4, (y + 1) * w * 4), y * (1 + w * 4) + 1);
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, w);
  v.setUint32(4, h);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const parts = [new Uint8Array(SIGNATURE), chunk("IHDR", ihdr), chunk("IDAT", new Uint8Array(deflateSync(raw, { level: 9 }))), chunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const MAX_SIDE = 8192;

function paeth(a: number, b: number, c: number) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

export function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && SIGNATURE.every((b, i) => bytes[i] === b);
}

export function decodePng(bytes: Uint8Array, name = "image"): Image {
  const bad = (why: string): never => {
    throw new Error(`${name} is not a PNG this tool can read: ${why}`);
  };
  if (!isPng(bytes)) bad("it does not start with the PNG signature (convert JPEG, WebP or HEIC to PNG first)");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let o = 8, width = 0, height = 0, depth = 0, type = -1, interlace = 0;
  let palette: Uint8Array | null = null, trns: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  while (o + 8 <= bytes.length) {
    const length = view.getUint32(o), kind = String.fromCharCode(...bytes.subarray(o + 4, o + 8));
    if (o + 12 + length > bytes.length) bad(`the ${kind} chunk runs past the end of the file`);
    const data = bytes.subarray(o + 8, o + 8 + length);
    if (kind === "IHDR") {
      if (length !== 13) bad(`its header chunk is ${length} bytes, not 13`);
      const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
      width = v.getUint32(0);
      height = v.getUint32(4);
      depth = data[8]!;
      type = data[9]!;
      interlace = data[12]!;
    } else if (kind === "PLTE") palette = data;
    else if (kind === "tRNS") trns = data;
    else if (kind === "IDAT") idat.push(data);
    else if (kind === "IEND") break;
    o += 12 + length;
  }
  const channels = CHANNELS[type];
  if (channels === undefined) bad(`colour type ${type} is unknown`);
  if (width < 1 || height < 1 || width > MAX_SIDE || height > MAX_SIDE) bad(`it is ${width}×${height}; each side must be 1 to ${MAX_SIDE} pixels`);
  if (interlace !== 0) bad("it is interlaced; save it again without interlacing");
  if (type === 3 ? ![1, 2, 4, 8].includes(depth) : ![8, 16].includes(depth)) bad(`bit depth ${depth} with colour type ${type} is not supported`);
  if (type === 3 && !palette) bad("it has a palette colour type but no palette");
  if (idat.length === 0) bad("it has no image data");
  const bpp = Math.max(1, (channels! * depth) / 8), stride = Math.ceil((width * channels! * depth) / 8);
  let raw: Uint8Array;
  try {
    raw = new Uint8Array(inflateSync(Buffer.concat(idat), { maxOutputLength: 2 * height * (stride + 1) + 65536 }));
  } catch (e) {
    return bad(`its image data does not decompress, or holds far more than ${width}×${height} pixels (${e instanceof Error ? e.message : String(e)})`);
  }
  if (raw.length < height * (stride + 1)) bad(`its image data is ${raw.length} bytes, expected ${height * (stride + 1)}`);
  const lines = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!, src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), out = lines.subarray(y * stride, (y + 1) * stride);
    const prev = y > 0 ? lines.subarray((y - 1) * stride, y * stride) : new Uint8Array(stride);
    if (filter > 4) bad(`row ${y} has unknown filter ${filter}`);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[x - bpp]! : 0, b = prev[x]!, c = x >= bpp ? prev[x - bpp]! : 0;
      const pred = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : paeth(a, b, c);
      out[x] = (src[x]! + pred) & 0xff;
    }
  }
  const sample = (y: number, i: number): number => {
    if (depth === 16) return lines[y * stride + i * 2]!;
    if (depth === 8) return lines[y * stride + i]!;
    const per = 8 / depth, byte = lines[y * stride + Math.floor(i / per)]!, shift = 8 - depth * ((i % per) + 1);
    return (byte >> shift) & ((1 << depth) - 1);
  };
  const scaleBits = (v: number) => (depth < 8 ? Math.round((v * 255) / ((1 << depth) - 1)) : v);
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const o4 = (y * width + x) * 4, at = x * channels!;
      if (type === 3) {
        const k = sample(y, x);
        if (k * 3 + 2 >= palette!.length) bad(`pixel ${x},${y} uses palette entry ${k}, past the end of the palette`);
        data.set([palette![k * 3]!, palette![k * 3 + 1]!, palette![k * 3 + 2]!, trns && k < trns.length ? trns[k]! : 255], o4);
      } else if (type === 0 || type === 4) {
        const g = scaleBits(sample(y, at));
        data.set([g, g, g, type === 4 ? sample(y, at + 1) : 255], o4);
      } else data.set([sample(y, at), sample(y, at + 1), sample(y, at + 2), type === 6 ? sample(y, at + 3) : 255], o4);
    }
  return { width, height, data };
}
