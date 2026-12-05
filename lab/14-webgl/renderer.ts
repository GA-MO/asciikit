import { CAMERA_Z, FOCAL, LOOKS, cellWidth } from "../core/frame.ts";
import { drawAtlas, shapeTable, type Atlas } from "./atlas.ts";
import { FIELD_H, FIELD_W, GL_SCENES, type FlatField, type FlatFields, type FlatId, type GlSceneId } from "./gl-scenes.ts";
import { GLYPHS } from "./mapper.ts";
import { CELL, DRAW, FIELD, VERTEX } from "./shaders.ts";

export type Vec3 = [number, number, number];

export type FrameState = {
  a: GlSceneId;
  b: GlSceneId;
  mix: number;
  spin: number;
  light: Vec3;
  reveal: number | null;
};

export type Renderer = {
  cols: number;
  rows: number;
  gpu: string;
  draw: (s: FrameState) => void;
  resize: (cssW: number, dpr: number) => void;
  text: () => string;
  cells: () => Uint8Array;
  finish: () => void;
};

const SUB = { x: LOOKS.spaced.sx, y: LOOKS.spaced.sy };

export const rowsFor = (cols: number) => Math.max(4, Math.round((cols * cellWidth("spaced")) / (LOOKS.spaced.line * 1.425)));
export const gridAspect = (cols: number) => (cols * cellWidth("spaced")) / (rowsFor(cols) * LOOKS.spaced.line);

function compile(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const sh = gl.createShader(type);
    if (!sh) throw new Error("could not create a shader");
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(`shader did not compile: ${gl.getShaderInfoLog(sh) ?? ""}`);
    gl.attachShader(prog, sh);
  }
  gl.bindAttribLocation(prog, 0, "aPos");
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`program did not link: ${gl.getProgramInfoLog(prog) ?? ""}`);
  return prog;
}

function target(gl: WebGL2RenderingContext, w: number, h: number) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("render target is not complete");
  return { tex, fb, w, h };
}

async function inflate(b64: string): Promise<Uint8Array> {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function loadFlats(fields: FlatFields): Promise<Map<FlatId, { field: FlatField; bytes: Uint8Array }>> {
  const out = new Map<FlatId, { field: FlatField; bytes: Uint8Array }>();
  for (const id of ["logo", "word"] as const) {
    const field = fields[id];
    if (!field) continue;
    const bytes = await inflate(field.data);
    if (bytes.length !== field.w * field.h) throw new Error(`${id} distance field has ${bytes.length} bytes, expected ${field.w * field.h}`);
    out.set(id, { field, bytes });
  }
  return out;
}

export function lightOnScreen(light: Vec3): [number, number] {
  const rel: Vec3 = [light[0], light[1], light[2] - CAMERA_Z];
  const z = Math.max(0.05, rel[2]);
  const aspect = 1.425;
  const x = rel[0] / z / FOCAL / aspect, y = rel[1] / z / FOCAL;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return [clamp((x + 1) / 2), clamp((1 - y) / 2)];
}

export function createRenderer(canvas: HTMLCanvasElement, cols: number, flats: Map<FlatId, { field: FlatField; bytes: Uint8Array }>): Renderer {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  if (!gl) throw new Error("This page needs WebGL2. Turn on hardware acceleration in the browser settings, or use a current Chrome, Edge, Firefox or Safari.");
  const rows = rowsFor(cols);
  const fieldProg = compile(gl, VERTEX, FIELD);
  const cellProg = compile(gl, VERTEX, CELL);
  const drawProg = compile(gl, VERTEX, DRAW);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const field = target(gl, cols * SUB.x, rows * SUB.y);
  const cells = target(gl, cols, rows);

  const flatTex = new Map<FlatId, WebGLTexture>();
  for (const [id, { field: ff, bytes }] of flats) {
    if (ff.w !== FIELD_W || ff.h !== FIELD_H) throw new Error(`${id} distance field is ${ff.w}x${ff.h}, expected ${FIELD_W}x${FIELD_H}`);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, ff.w, ff.h, 0, gl.RED, gl.UNSIGNED_BYTE, bytes);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    flatTex.set(id, tex);
  }

  const u = (prog: WebGLProgram, name: string) => gl.getUniformLocation(prog, name);
  const table = shapeTable();
  gl.useProgram(cellProg);
  gl.uniform1fv(u(cellProg, "uRamp"), table.ramp);
  gl.uniform1fv(u(cellProg, "uEdgeVec"), table.edgeVec);
  gl.uniform1iv(u(cellProg, "uEdgeSlot"), table.edgeSlot);
  gl.uniform2i(u(cellProg, "uGrid"), cols, rows);
  gl.uniform2i(u(cellProg, "uSub"), SUB.x, SUB.y);
  gl.uniform1i(u(cellProg, "uField"), 0);
  gl.useProgram(fieldProg);
  gl.uniform2f(u(fieldProg, "uSize"), field.w, field.h);
  gl.uniform1i(u(fieldProg, "uLogo"), 1);
  gl.uniform1i(u(fieldProg, "uWord"), 2);
  const shapeOf = (id: FlatId) => {
    const ff = flats.get(id)?.field;
    return ff ? [ff.tilt[0], ff.tilt[1], ff.depth] : [0, 0, 0];
  };
  gl.uniform3fv(u(fieldProg, "uLogoShape"), shapeOf("logo"));
  gl.uniform3fv(u(fieldProg, "uWordShape"), shapeOf("word"));
  gl.useProgram(drawProg);
  gl.uniform1i(u(drawProg, "uCells"), 0);
  gl.uniform1i(u(drawProg, "uAtlas"), 1);
  gl.uniform2i(u(drawProg, "uGrid"), cols, rows);

  const atlasTex = gl.createTexture();
  let atlas: Atlas | null = null;

  const fieldU = { a: u(fieldProg, "uA"), b: u(fieldProg, "uB"), mix: u(fieldProg, "uMix"), spin: u(fieldProg, "uSpin"), light: u(fieldProg, "uLight") };
  const cellU = { reveal: u(cellProg, "uReveal"), lightCell: u(cellProg, "uLightCell") };

  const need = (id: GlSceneId) => {
    const flat = GL_SCENES[id].flat;
    if (flat && !flats.has(flat)) throw new Error(`scene ${id} needs its distance field, which this page was built without`);
  };

  const readCells = () => {
    const px = new Uint8Array(cols * rows * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, cells.fb);
    gl.readPixels(0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return px;
  };

  return {
    cols,
    rows,
    gpu: (() => {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const name: unknown = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
      return String(name);
    })(),
    resize(cssW, dpr) {
      const w = Math.max(cols, Math.round(cssW * dpr));
      const h = Math.max(rows, Math.round((w / gridAspect(cols))));
      canvas.width = w;
      canvas.height = h;
      atlas = drawAtlas(w / cols);
      gl.bindTexture(gl.TEXTURE_2D, atlasTex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas);
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
      gl.useProgram(drawProg);
      gl.uniform2f(u(drawProg, "uCanvas"), w, h);
      gl.uniform2f(u(drawProg, "uSlot"), atlas.slotW, atlas.slotH);
      gl.uniform2f(u(drawProg, "uAtlasSize"), atlas.canvas.width, atlas.canvas.height);
    },
    draw(s) {
      if (!atlas) throw new Error("call resize() before draw()");
      need(s.a);
      need(s.b);
      gl.useProgram(fieldProg);
      gl.uniform1i(fieldU.a, GL_SCENES[s.a].index);
      gl.uniform1i(fieldU.b, GL_SCENES[s.b].index);
      gl.uniform1f(fieldU.mix, s.a === s.b ? 0 : s.mix);
      gl.uniform1f(fieldU.spin, s.spin);
      gl.uniform3fv(fieldU.light, s.light);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, flatTex.get("logo") ?? null);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, flatTex.get("word") ?? null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, field.fb);
      gl.viewport(0, 0, field.w, field.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.useProgram(cellProg);
      gl.uniform1f(cellU.reveal, s.reveal ?? -1);
      gl.uniform2fv(cellU.lightCell, lightOnScreen(s.light));
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, field.tex);
      gl.bindFramebuffer(gl.FRAMEBUFFER, cells.fb);
      gl.viewport(0, 0, cols, rows);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.useProgram(drawProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, cells.tex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, atlasTex);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    cells: readCells,
    text() {
      const px = readCells();
      const lines: string[] = [];
      for (let r = 0; r < rows; r++) {
        let line = "";
        for (let c = 0; c < cols; c++) line += GLYPHS[px[((rows - 1 - r) * cols + c) * 4]!] ?? "?";
        lines.push(line.trimEnd());
      }
      return lines.join("\n");
    },
    finish() {
      const px = new Uint8Array(4);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    },
  };
}
