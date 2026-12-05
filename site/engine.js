export const RAMP = " .:-=+*###";
export const MONO = `Menlo, Consolas, "DejaVu Sans Mono", "Liberation Mono", monospace`;
export const CELL_W = 0.902, CELL_H = 1.125;
export const FIELDS = { dark: [0x1c, 0x1c, 0x1c], light: [0xf2, 0xf2, 0xf2] };

const VERT = `#version 300 es
in vec2 aPos; void main(){ gl_Position = vec4(aPos,0.0,1.0); }`;

const fieldShader = (sdf) => `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uSize;
uniform float uAspect;
uniform vec3 uLight;
uniform float uKey, uAmbient, uFalloff, uFallPow, uSpec, uSpecPow, uRim, uAo, uZoom, uShadow, uReach;
uniform vec3 uLight2;
uniform float uKey2, uFalloff2, uFallPow2;
uniform vec2 uShift;
vec3 rotX(vec3 p, float t){ float c=cos(t), s=sin(t); return vec3(p.x, p.y*c-p.z*s, p.y*s+p.z*c); }
vec3 rotY(vec3 p, float t){ float c=cos(t), s=sin(t); return vec3(p.x*c+p.z*s, p.y, -p.x*s+p.z*c); }
vec3 rotZ(vec3 p, float t){ float c=cos(t), s=sin(t); return vec3(p.x*c-p.y*s, p.x*s+p.y*c, p.z); }
float sdTorus(vec3 p, float R, float r){ return length(vec2(length(p.xz)-R, p.y))-r; }
float sdBox(vec3 p, vec3 b, float r){ vec3 q=abs(p)-b; return length(max(q,0.0))+min(max(q.x,max(q.y,q.z)),0.0)-r; }
float sdCapsule(vec3 p, vec3 a, vec3 b, float r){ vec3 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.0,1.0); return length(pa-ba*h)-r; }
float sdCone2(vec3 p, vec3 a, vec3 b, float ra, float rb){ vec3 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.0,1.0); return length(pa-ba*h)-mix(ra,rb,h); }
float smin(float a, float b, float k){ float h=clamp(0.5+0.5*(b-a)/k,0.0,1.0); return mix(b,a,h)-k*h*(1.0-h); }
${sdf}
void main(){
  vec2 fc = gl_FragCoord.xy;
  float u = (fc.x/uSize.x*2.0-1.0)*uAspect - uShift.x;
  float v = fc.y/uSize.y*2.0-1.0 - uShift.y;
  vec3 ro = vec3(0.0,0.0,-5.0);
  vec3 rd = normalize(vec3(u*0.3/uZoom, v*0.3/uZoom, 1.0));
  o = vec4(0.0);
  float b = dot(ro,rd);
  float disc = b*b-(dot(ro,ro)-BOUND*BOUND);
  if (disc < 0.0) return;
  float t = max(0.0,-b-sqrt(disc)), tEnd = -b+sqrt(disc);
  bool hit = false;
  for (int i=0;i<STEPS;i++){ float d = sceneMap(ro+rd*t); if (d<1e-3){hit=true;break;} t += d*0.9; if (t>tEnd) break; }
#ifdef HAS_EMIT
  float glow = sceneEmit(ro, rd, hit ? t : tEnd);
  if (!hit) { float gc = clamp(glow*4.0, 0.0, 1.0); if (glow > 0.04) o = vec4(min(glow, 1.0)*gc, gc, gc*clamp(glow*1.6, 0.0, 1.0), 1.0); return; }
#else
  if (!hit) return;
#endif
  vec3 p = ro+rd*t;
  vec2 e = vec2(1e-3,0.0);
  vec3 n = normalize(vec3(sceneMap(p+e.xyy)-sceneMap(p-e.xyy), sceneMap(p+e.yxy)-sceneMap(p-e.yxy), sceneMap(p+e.yyx)-sceneMap(p-e.yyx)));
#ifdef HAS_TWOSIDED
  float face = 1.0;
  if (dot(n, uLight-p) < 0.0) { float back = sceneTwoSided(p); if (back > 0.0) { n = -n; face = back; } }
#endif
  vec3 toL = uLight-p;
  vec3 l = normalize(toL);
  float fall = pow(clamp(uFalloff/length(toL),0.0,1.5), uFallPow);
  float sh = 1.0;
  if (uShadow > 0.5) {
    float st = 0.03; vec3 so = p+n*0.01;
#ifdef HAS_SHADOW_ALPHA
    for (int k=0;k<48;k++){ if (st>=length(toL)) break; vec3 sp = so+l*st; float hh = sceneMap(sp), al = sceneShadowAlpha(sp); sh=min(sh, mix(1.0, hh<1e-4 ? 0.0 : 10.0*hh/st, al)); if (sh<=0.0) break; st+=clamp(hh,0.01,0.2); }
#else
    for (int k=0;k<40;k++){ if (st>=length(toL)) break; float hh = sceneMap(so+l*st); if (hh<1e-4){sh=0.0;break;} sh=min(sh,10.0*hh/st); st+=clamp(hh,0.01,0.2); }
#endif
  }
  float occ = 0.0;
  for (int k=1;k<=4;k++){ float kk=float(k); occ += (0.07*kk-sceneMap(p+n*0.07*kk))/kk; }
  float ao = clamp(1.0-uAo*occ,0.0,1.0);
  float diff = max(0.0,dot(n,l))*fall*clamp(sh,0.0,1.0);
  float spec = pow(max(0.0,dot(n,normalize(l-rd))),uSpecPow)*(diff>0.0?1.0:0.0)*fall;
  float rim = pow(1.0-abs(dot(n,rd)),3.0);
#ifdef HAS_TONE
  float tone = sceneTone(p);
  diff *= tone; spec *= tone;
#endif
#ifdef HAS_TWOSIDED
  diff *= face; spec *= face;
#endif
  float lum = clamp(uAmbient*ao + uKey*(diff*ao+uSpec*spec) + uRim*rim*fall, 0.0, 1.0);
  float reach = uReach > 0.5 ? clamp(fall*1.4, 0.0, 1.0) : 1.0;
  if (uKey2 > 0.0) {
    vec3 toL2 = uLight2-p;
    float fall2 = pow(clamp(uFalloff2/length(toL2),0.0,1.5), uFallPow2);
    float diff2 = max(0.0, dot(n, normalize(toL2)))*fall2;
#ifdef HAS_TONE
    diff2 *= tone;
#endif
    lum = clamp(lum + uKey2*diff2*ao, 0.0, 1.0);
    reach = max(reach, clamp(diff2*uKey2*1.4, 0.0, 1.0));
  }
#ifdef HAS_EMIT
  lum = clamp(lum + glow, 0.0, 1.0);
  reach = max(reach, clamp(glow*4.0, 0.0, 1.0));
#endif
  o = vec4(lum, 1.0, reach, 1.0);
}`;

const CELL = `#version 300 es
precision highp float; out vec4 o;
uniform sampler2D uField; uniform ivec2 uGrid; uniform ivec2 uSub;
void main(){
  int c = int(gl_FragCoord.x), r = int(gl_FragCoord.y);
  float cover=0.0, lum=0.0, reach=0.0;
  for (int j=0;j<uSub.y;j++) for (int i=0;i<uSub.x;i++){
    vec4 s = texelFetch(uField, ivec2(c*uSub.x+i, r*uSub.y+j), 0);
    cover += s.g; lum += s.r; reach += s.b;
  }
  float n = float(uSub.x*uSub.y);
  o = vec4(cover>0.0?lum/cover:0.0, cover/n, cover>0.0?reach/cover:0.0, 1.0);
}`;

const DRAW = `#version 300 es
precision highp float; out vec4 o;
uniform sampler2D uCells, uAtlas;
uniform ivec2 uGrid; uniform vec2 uCanvas, uSlot, uAtlasSize;
uniform float uMode, uBlank, uGain;
uniform vec3 uDarkBg, uLightBg;
uniform vec2 uDarkInk, uLightInk;
const float N = ${RAMP.length - 1}.0;
float coverAt(ivec2 c){ if (any(lessThan(c,ivec2(0)))||any(greaterThanEqual(c,uGrid))) return 0.0; return texelFetch(uCells, c, 0).g; }
vec2 inkOf(bool light, vec4 cd, bool edge){
  float lit = clamp(pow(max(cd.r,0.0), light?0.5:0.8)*uGain, 0.0, 1.0);
  float spread = 0.4+0.6*cd.g;
  float seen = smoothstep(0.03, 0.35, cd.b);
  float amount = light ? max(min((1.0-lit)*spread, 0.7), edge?0.35:0.0)*seen : lit*spread;
  if (amount < uBlank || amount < 0.004) return vec2(0.0);
  float slot = clamp(floor(amount*N+0.5),1.0,N);
  float level = min(1.0, light ? amount : pow(amount,2.2));
  return vec2(slot, floor(level*15.0+0.5)/15.0);
}
float glyph(float slot, vec2 local){ return texture(uAtlas, (vec2(slot*uSlot.x,0.0)+local)/uAtlasSize).a; }
void main(){
  vec2 px = vec2(gl_FragCoord.x, uCanvas.y-gl_FragCoord.y);
  vec2 cellPx = uCanvas/vec2(uGrid);
  ivec2 cs = clamp(ivec2(floor(px/cellPx)), ivec2(0), uGrid-1);
  ivec2 cell = ivec2(cs.x, uGrid.y-1-cs.y);
  vec4 cd = texelFetch(uCells, cell, 0);
  vec3 dark = uDarkBg, light = uLightBg;
  if (cd.g > 0.0) {
    vec2 local = px - vec2(cs)*cellPx;
    bool edge = cd.g<0.9 || coverAt(cell+ivec2(1,0))==0.0 || coverAt(cell-ivec2(1,0))==0.0 || coverAt(cell+ivec2(0,1))==0.0 || coverAt(cell-ivec2(0,1))==0.0;
    if (uMode < 1.0) { vec2 k = inkOf(false, cd, false); if (k.x>0.0) dark = mix(uDarkBg, vec3(uDarkInk.x+uDarkInk.y*k.y), glyph(k.x, local)); }
    if (uMode > 0.0) { vec2 k = inkOf(true, cd, edge); if (k.x>0.0) light = mix(uLightBg, vec3(uLightInk.x+uLightInk.y*k.y), glyph(k.x, local)); }
  }
  o = vec4(mix(dark, light, uMode), 1.0);
}`;

function compile(gl, fs) {
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) + "\n" + src.split("\n").map((l, i) => `${i + 1} ${l}`).join("\n"));
    gl.attachShader(prog, sh);
  }
  gl.bindAttribLocation(prog, 0, "aPos");
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  const locs = new Map();
  return { prog, loc: (n) => (locs.has(n) ? locs.get(n) : (locs.set(n, gl.getUniformLocation(prog, n)), locs.get(n))) };
}

function target(gl, w, h) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fb, w, h };
}

export function createAscii(canvas, { sdf, bound = 3.4, steps = 120, sub = [3, 3], uniforms = [] }) {
  const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error("WebGL2 is not available in this browser");
  const src = `#define BOUND ${bound.toFixed(2)}\n#define STEPS ${steps}\n${sdf}`;
  const field = compile(gl, fieldShader(src)), cellP = compile(gl, CELL), draw = compile(gl, DRAW);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  let aspect = 1, cols = 0, rows = 0, fieldT = null, cellT = null, atlas = null, atlasTex = gl.createTexture(), slot = [0, 0];

  function makeAtlas(cellPxW) {
    const fontPx = cellPxW / CELL_W;
    const sw = Math.ceil(cellPxW) + 2, shh = Math.ceil(fontPx * CELL_H) + 2;
    const cv = document.createElement("canvas");
    cv.width = sw * RAMP.length; cv.height = shh;
    const g = cv.getContext("2d");
    g.font = `${fontPx}px ${MONO}`;
    g.textBaseline = "alphabetic";
    g.fillStyle = "#fff";
    const m = g.measureText("M");
    const base = (CELL_H * fontPx - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
    [...RAMP].forEach((ch, i) => g.fillText(ch, i * sw + (cellPxW - fontPx * 0.602) / 2, base));
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    atlas = [cv.width, cv.height];
    slot = [sw, shh];
  }

  function resize(cssW, cssH, nCols, dpr = Math.min(2, devicePixelRatio || 1)) {
    cols = Math.max(8, Math.round(nCols));
    const cellW = cssW / cols;
    rows = Math.max(4, Math.round(cssH / (cellW * CELL_H / CELL_W)));
    aspect = cssW / cssH;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    for (const t of [fieldT, cellT]) if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); }
    fieldT = target(gl, cols * sub[0], rows * sub[1]);
    cellT = target(gl, cols, rows);
    makeAtlas(canvas.width / cols);
    return { cols, rows };
  }

  const set = (p, name, v) => {
    const l = p.loc(name);
    if (l === null) return;
    if (typeof v === "number") gl.uniform1f(l, v);
    else if (v.length === 2) gl.uniform2fv(l, v);
    else if (v.length === 3) gl.uniform3fv(l, v);
    else if (v.length === 9) gl.uniformMatrix3fv(l, false, v);
    else gl.uniform3fv(l, v);
  };

  function render(s) {
    gl.disable(gl.BLEND);
    gl.useProgram(field.prog);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fieldT.fb);
    gl.viewport(0, 0, fieldT.w, fieldT.h);
    set(field, "uSize", [fieldT.w, fieldT.h]);
    set(field, "uAspect", aspect);
    const base = { uLight: s.light, uKey: s.key ?? 1, uAmbient: s.ambient ?? 0.06, uFalloff: s.falloff ?? 6, uFallPow: s.fallPow ?? 1, uSpec: s.spec ?? 0.25, uSpecPow: s.specPow ?? 24, uRim: s.rim ?? 0, uAo: s.ao ?? 1.2, uZoom: s.zoom ?? 1, uShadow: s.shadow ?? 1, uReach: s.reach ?? 0, uShift: s.shift ?? [0, 0], uLight2: s.light2 ?? [0, 0, 0], uKey2: s.key2 ?? 0, uFalloff2: s.falloff2 ?? 1, uFallPow2: s.fallPow2 ?? 2 };
    for (const [k, v] of Object.entries(base)) set(field, k, v);
    for (const [k, v] of Object.entries(s.u ?? {})) set(field, k, v);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.useProgram(cellP.prog);
    gl.bindFramebuffer(gl.FRAMEBUFFER, cellT.fb);
    gl.viewport(0, 0, cols, rows);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fieldT.tex);
    gl.uniform1i(cellP.loc("uField"), 0);
    gl.uniform2i(cellP.loc("uGrid"), cols, rows);
    gl.uniform2i(cellP.loc("uSub"), sub[0], sub[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.useProgram(draw.prog);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, cellT.tex);
    gl.uniform1i(draw.loc("uCells"), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.uniform1i(draw.loc("uAtlas"), 1);
    gl.uniform2i(draw.loc("uGrid"), cols, rows);
    set(draw, "uCanvas", [canvas.width, canvas.height]);
    set(draw, "uSlot", slot);
    set(draw, "uAtlasSize", atlas);
    set(draw, "uMode", s.mode ?? 0);
    set(draw, "uBlank", s.blank ?? 0);
    set(draw, "uGain", s.gain ?? 1);
    const dbg = s.darkBg ?? FIELDS.dark.map((x) => x / 255), lbg = s.lightBg ?? FIELDS.light.map((x) => x / 255);
    set(draw, "uDarkBg", dbg);
    set(draw, "uLightBg", lbg);
    set(draw, "uDarkInk", s.darkInk ?? [0.28, 0.64]);
    set(draw, "uLightInk", s.lightInk ?? [0.6, -0.34]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function cells() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, cellT.fb);
    const px = new Uint8Array(cols * rows * 4);
    gl.readPixels(0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return { cols, rows, px };
  }

  function text(mode = "dark", blank = 0) {
    const { px } = cells();
    const N = RAMP.length - 1, at = (c, r) => px[((rows - 1 - r) * cols + c) * 4 + 1] / 255;
    const lines = [];
    for (let r = 0; r < rows; r++) {
      let line = "";
      for (let c = 0; c < cols; c++) {
        const i = ((rows - 1 - r) * cols + c) * 4, lum = px[i] / 255, cover = px[i + 1] / 255;
        if (cover === 0) { line += " "; continue; }
        const spread = 0.4 + 0.6 * cover;
        const edge = cover < 0.9 || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const x = c + dx, y = r + dy; return x < 0 || y < 0 || x >= cols || y >= rows || at(x, y) === 0; });
        const amount = mode === "dark" ? Math.pow(lum, 0.8) * spread : Math.max(Math.min((1 - Math.pow(lum, 0.5)) * spread, 0.7), edge ? 0.35 : 0);
        line += amount < Math.max(blank, 0.004) ? " " : RAMP[Math.min(N, Math.max(1, Math.round(amount * N)))];
      }
      lines.push(line.replace(/\s+$/, ""));
    }
    return lines.join("\n");
  }

  return { gl, resize, render, cells, text, get grid() { return { cols, rows }; } };
}

export const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const prefersLight = () => matchMedia("(prefers-color-scheme: light)").matches;
