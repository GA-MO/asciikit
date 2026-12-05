import { LOOKS, MONO, cellWidth } from "../core/frame.ts";
import { FIELD_H, FIELD_W, GL_SCENES, type FlatField, type FlatId, type GlSceneId } from "../14-webgl/gl-scenes.ts";
import { gridAspect, rowsFor } from "../14-webgl/renderer.ts";
import type { Light } from "./anims.ts";
import type { Rigs } from "./rig.ts";
import { CELL, VERTEX, drawShader, fieldShader } from "./shaders.ts";
import type { Look, Tone } from "./spec.ts";

export type FrameState = { scene: GlSceneId; light: Light; tone: Tone; light01: number };
export type Readout = { dark: string; light: string; slots: Uint8Array };

export type Renderer = {
  cols: number;
  rows: number;
  gpu: string;
  float: boolean;
  draw: (s: FrameState) => void;
  resize: (cssW: number, dpr: number) => void;
  readout: (s: FrameState) => Readout;
  finish: () => void;
};

const SUB = { x: LOOKS.spaced.sx, y: LOOKS.spaced.sy };
export { gridAspect, rowsFor };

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

function target(gl: WebGL2RenderingContext, w: number, h: number, floats: boolean[]) {
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  const texs = floats.map((float, i) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, tex, 0);
    return tex;
  });
  gl.drawBuffers(texs.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("render target is not complete");
  return { tex: texs[0]!, texs, fb, w, h };
}

function drawAtlas(ramp: string, cellPxW: number) {
  const fontPx = cellPxW / cellWidth("spaced");
  const slotW = Math.ceil(cellPxW) + 2, slotH = Math.ceil(fontPx * LOOKS.spaced.line) + 2;
  const cv = document.createElement("canvas");
  cv.width = slotW * ramp.length;
  cv.height = slotH;
  const g = cv.getContext("2d");
  if (!g) throw new Error("this browser has no 2D canvas, needed to draw the glyphs");
  g.font = `${fontPx}px ${MONO}`;
  g.textBaseline = "alphabetic";
  g.fillStyle = "#fff";
  const m = g.measureText("M");
  const base = (LOOKS.spaced.line * fontPx - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
  [...ramp].forEach((ch, i) => g.fillText(ch, i * slotW, base));
  return { canvas: cv, slotW, slotH };
}

export function createRenderer(canvas: HTMLCanvasElement, cols: number, look: Look, rigs: Rigs, flats: Map<FlatId, { field: FlatField; bytes: Uint8Array }>): Renderer {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  if (!gl) throw new Error("This page needs WebGL2. Turn on hardware acceleration in the browser settings, or use a current Chrome, Edge, Firefox or Safari.");
  const float = gl.getExtension("EXT_color_buffer_float") !== null;
  const rows = rowsFor(cols);
  const fieldProg = compile(gl, VERTEX, fieldShader(look));
  const cellProg = compile(gl, VERTEX, CELL);
  const drawProg = compile(gl, VERTEX, drawShader(look));

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const field = target(gl, cols * SUB.x, rows * SUB.y, [false, float]);
  const cells = target(gl, cols, rows, [float]);
  const slots = target(gl, cols, rows, [false]);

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
  gl.useProgram(cellProg);
  gl.uniform2i(u(cellProg, "uGrid"), cols, rows);
  gl.uniform2i(u(cellProg, "uSub"), SUB.x, SUB.y);
  gl.uniform1i(u(cellProg, "uField"), 0);
  gl.uniform1i(u(cellProg, "uNormal"), 1);
  gl.useProgram(drawProg);
  gl.uniform1i(u(drawProg, "uCells"), 0);
  gl.uniform1i(u(drawProg, "uAtlas"), 1);
  gl.uniform2i(u(drawProg, "uGrid"), cols, rows);

  const atlasTex = gl.createTexture();
  let sized = false;
  const F = (name: string) => u(fieldProg, name), D = (name: string) => u(drawProg, name);
  const fieldU = { scene: F("uScene"), light: F("uLight"), key: F("uKey"), ambient: F("uAmbient"), aim: F("uAim"), open: F("uOpen"), spotOn: F("uSpotOn"), spotGain: F("uSpotGain") };
  const rigU = { turn: F("uTurn"), zoom: F("uZoom"), directional: F("uDirectional"), falloff: F("uFalloff"), diffuse: F("uDiffuse"), spec: F("uSpec"), specPow: F("uSpecPow"), rim: F("uRim"), ao: F("uAo") };
  const creaseU = u(cellProg, "uCrease");
  const drawU = { gain: D("uGain"), contrast: D("uContrast"), gamma: D("uGammaScale"), light: D("uLight"), spotOn: D("uSpotOn"), readout: D("uReadout"), canvas: D("uCanvas"), slot: D("uSlot"), atlas: D("uAtlasSize") };

  const need = (id: GlSceneId) => {
    const flat = GL_SCENES[id].flat;
    if (flat && !flats.has(flat)) throw new Error(`scene ${id} needs its distance field, which this page was built without`);
  };

  const passes = (s: FrameState) => {
    need(s.scene);
    const { light, tone } = s;
    const rig = rigs[s.scene];
    gl.useProgram(fieldProg);
    gl.uniform1i(fieldU.scene, GL_SCENES[s.scene].index);
    gl.uniformMatrix3fv(rigU.turn, false, rig.turn);
    gl.uniform1f(rigU.zoom, rig.zoom);
    gl.uniform1f(rigU.directional, rig.directional ? 1 : 0);
    gl.uniform1f(rigU.falloff, rig.falloff);
    gl.uniform1f(rigU.diffuse, rig.diffuse);
    gl.uniform1f(rigU.spec, rig.spec);
    gl.uniform1f(rigU.specPow, rig.specPow);
    gl.uniform1f(rigU.rim, rig.rim);
    gl.uniform1f(rigU.ao, rig.ao);
    gl.uniform3fv(fieldU.light, light.at);
    gl.uniform1f(fieldU.key, tone.key * light.key);
    gl.uniform1f(fieldU.ambient, tone.ambient * light.ambient);
    gl.uniform3fv(fieldU.aim, light.spot?.aim ?? [0, 0, 0]);
    gl.uniform1f(fieldU.open, light.spot?.open ?? 1);
    gl.uniform1f(fieldU.spotOn, light.spot ? 1 : 0);
    gl.uniform1f(fieldU.spotGain, light.key);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, flatTex.get("logo") ?? null);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, flatTex.get("word") ?? null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, field.fb);
    gl.viewport(0, 0, field.w, field.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.useProgram(cellProg);
    gl.uniform2f(creaseU, rig.crease?.below ?? 0, rig.crease?.tone ?? 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, field.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, field.texs[1] ?? null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, cells.fb);
    gl.viewport(0, 0, cols, rows);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.useProgram(drawProg);
    gl.uniform1f(drawU.gain, Math.pow(2, tone.exposure));
    gl.uniform1f(drawU.contrast, tone.contrast);
    gl.uniform1f(drawU.gamma, tone.gamma);
    gl.uniform1f(drawU.light, s.light01);
    gl.uniform1f(drawU.spotOn, light.spot ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, cells.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
  };

  const sizeDraw = (w: number, h: number, readout: boolean) => {
    gl.uniform2f(drawU.canvas, w, h);
    gl.uniform1f(drawU.readout, readout ? 1 : 0);
  };

  return {
    cols,
    rows,
    float,
    gpu: (() => {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const name: unknown = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
      return String(name);
    })(),
    resize(cssW, dpr) {
      const w = Math.max(cols, Math.round(cssW * dpr));
      const h = Math.max(rows, Math.round(w / gridAspect(cols)));
      canvas.width = w;
      canvas.height = h;
      const atlas = drawAtlas(look.ramp, w / cols);
      gl.bindTexture(gl.TEXTURE_2D, atlasTex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas);
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
      gl.useProgram(drawProg);
      gl.uniform2f(drawU.slot, atlas.slotW, atlas.slotH);
      gl.uniform2f(drawU.atlas, atlas.canvas.width, atlas.canvas.height);
      sized = true;
    },
    draw(s) {
      if (!sized) throw new Error("call resize() before draw()");
      passes(s);
      sizeDraw(canvas.width, canvas.height, false);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    readout(s) {
      passes(s);
      sizeDraw(cols, rows, true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, slots.fb);
      gl.viewport(0, 0, cols, rows);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const px = new Uint8Array(cols * rows * 4);
      gl.readPixels(0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const out = new Uint8Array(cols * rows * 4);
      const text = (ch: 0 | 2) => {
        const lines: string[] = [];
        for (let r = 0; r < rows; r++) {
          let line = "";
          for (let c = 0; c < cols; c++) {
            const i = ((rows - 1 - r) * cols + c) * 4;
            out.set(px.subarray(i, i + 4), (r * cols + c) * 4);
            line += look.ramp[px[i + ch]!] ?? "?";
          }
          lines.push(line.trimEnd());
        }
        return lines.join("\n");
      };
      return { dark: text(0), light: text(2), slots: out };
    },
    finish() {
      const px = new Uint8Array(4);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    },
  };
}
