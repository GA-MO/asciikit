export type IndexedFrame = { w: number; h: number; index: Uint8Array };

class Bytes {
  private buf = new Uint8Array(1 << 16);
  length = 0;
  push(...bytes: number[]) {
    this.reserve(bytes.length);
    for (const b of bytes) this.buf[this.length++] = b & 0xff;
  }
  u16(n: number) {
    this.push(n & 0xff, n >> 8);
  }
  ascii(s: string) {
    for (let i = 0; i < s.length; i++) this.push(s.charCodeAt(i));
  }
  bytes(b: Uint8Array) {
    this.reserve(b.length);
    this.buf.set(b, this.length);
    this.length += b.length;
  }
  private reserve(n: number) {
    if (this.length + n <= this.buf.length) return;
    const next = new Uint8Array(Math.max(this.buf.length * 2, this.length + n));
    next.set(this.buf.subarray(0, this.length));
    this.buf = next;
  }
  done() {
    return this.buf.slice(0, this.length);
  }
}

function lzw(minCode: number, pixels: Uint8Array): Uint8Array {
  const clear = 1 << minCode, eoi = clear + 1, out = new Bytes();
  let size = minCode + 1, next = eoi + 1, acc = 0, bits = 0;
  const table = new Map<number, number>();
  const emit = (code: number) => {
    acc |= code << bits;
    bits += size;
    while (bits >= 8) {
      out.push(acc & 0xff);
      acc >>>= 8;
      bits -= 8;
    }
  };
  emit(clear);
  let prefix = pixels[0]!;
  for (let i = 1; i < pixels.length; i++) {
    const k = pixels[i]!, key = (prefix << 8) | k, hit = table.get(key);
    if (hit !== undefined) {
      prefix = hit;
      continue;
    }
    emit(prefix);
    if (next === 4096) {
      emit(clear);
      table.clear();
      next = eoi + 1;
      size = minCode + 1;
    } else {
      if (next >= 1 << size) size++;
      table.set(key, next++);
    }
    prefix = k;
  }
  emit(prefix);
  emit(eoi);
  if (bits > 0) out.push(acc & 0xff);
  return out.done();
}

function crop(f: IndexedFrame, prev: IndexedFrame | undefined): { x: number; y: number; w: number; h: number } {
  if (!prev) return { x: 0, y: 0, w: f.w, h: f.h };
  let x0 = f.w, y0 = f.h, x1 = -1, y1 = -1;
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++)
      if (f.index[y * f.w + x] !== prev.index[y * f.w + x]) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  if (x1 < 0) return { x: 0, y: 0, w: 1, h: 1 };
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

export function encodeGif(frames: IndexedFrame[], palette: readonly number[], delayCs: number): Uint8Array {
  const first = frames[0];
  if (!first) throw new Error("a GIF needs at least one frame");
  if (palette.length < 2 || palette.length > 256) throw new Error(`a GIF palette has 2 to 256 colours, got ${palette.length}`);
  const bitsPerIndex = Math.max(2, Math.ceil(Math.log2(palette.length)));
  const out = new Bytes();
  out.ascii("GIF89a");
  out.u16(first.w);
  out.u16(first.h);
  out.push(0x80 | 0x70 | (bitsPerIndex - 1), 0, 0);
  for (let i = 0; i < 1 << bitsPerIndex; i++) {
    const g = palette[i] ?? 0;
    out.push(g, g, g);
  }
  out.push(0x21, 0xff, 11);
  out.ascii("NETSCAPE2.0");
  out.push(3, 1, 0, 0, 0);
  frames.forEach((f, i) => {
    const r = crop(f, frames[i - 1]);
    out.push(0x21, 0xf9, 4, 1 << 2);
    out.u16(delayCs);
    out.push(0, 0);
    out.push(0x2c);
    out.u16(r.x);
    out.u16(r.y);
    out.u16(r.w);
    out.u16(r.h);
    out.push(0);
    const px = new Uint8Array(r.w * r.h);
    for (let y = 0; y < r.h; y++) px.set(f.index.subarray((r.y + y) * f.w + r.x, (r.y + y) * f.w + r.x + r.w), y * r.w);
    const data = lzw(bitsPerIndex, px);
    out.push(bitsPerIndex);
    for (let o = 0; o < data.length; o += 255) {
      const block = data.subarray(o, o + 255);
      out.push(block.length);
      out.bytes(block);
    }
    out.push(0);
  });
  out.push(0x3b);
  return out.done();
}

export function gifFrameCount(gif: Uint8Array): { frames: number; w: number; h: number } {
  const head = new TextDecoder().decode(gif.subarray(0, 6));
  if (head !== "GIF89a" && head !== "GIF87a") throw new Error(`not a GIF (header ${JSON.stringify(head)})`);
  const u16 = (o: number) => gif[o]! | (gif[o + 1]! << 8);
  const skipBlocks = (o: number) => {
    while (gif[o]! !== 0) {
      if (o >= gif.length) throw new Error("GIF ends inside a data block");
      o += gif[o]! + 1;
    }
    return o + 1;
  };
  const packed = gif[10]!;
  let o = 13 + (packed & 0x80 ? 3 * (1 << ((packed & 7) + 1)) : 0), frames = 0;
  while (o < gif.length) {
    const tag = gif[o]!;
    if (tag === 0x3b) return { frames, w: u16(6), h: u16(8) };
    if (tag === 0x21) o = skipBlocks(o + 2);
    else if (tag === 0x2c) {
      const p = gif[o + 9]!;
      o += 10 + (p & 0x80 ? 3 * (1 << ((p & 7) + 1)) : 0) + 1;
      o = skipBlocks(o);
      frames++;
    } else throw new Error(`unexpected GIF block 0x${tag.toString(16)} at byte ${o}`);
  }
  throw new Error("GIF has no trailer");
}
