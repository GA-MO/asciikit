import { CAMERA_Z, FOCAL } from "../core/frame.ts";
import { FIELD_H, FIELD_W, GL_SCENES, SD_RANGE } from "../14-webgl/gl-scenes.ts";
import { INK, type Look } from "./spec.ts";

const f = (x: number) => (Number.isInteger(x) ? x.toFixed(1) : String(x));
const MAX_DEPTH = 12;
const WORLD = -CAMERA_Z * FOCAL;
const ix = (id: keyof typeof GL_SCENES) => GL_SCENES[id].index;

export const VERTEX = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const HEAD = `#version 300 es
precision highp float;
precision highp int;
out vec4 o;
`;

export const fieldShader = (look: Look) => `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) out vec4 o;
layout(location = 1) out vec4 oN;
uniform vec2 uSize;
uniform int uScene;
uniform vec3 uLight;
uniform float uKey;
uniform float uAmbient;
uniform vec3 uAim;
uniform float uOpen;
uniform float uSpotOn;
uniform float uSpotGain;
uniform sampler2D uLogo;
uniform sampler2D uWord;
uniform vec3 uLogoShape;
uniform vec3 uWordShape;
uniform mat3 uTurn;
uniform float uZoom;
uniform float uDirectional;
uniform float uFalloff;
uniform float uDiffuse;
uniform float uSpec;
uniform float uSpecPow;
uniform float uRim;
uniform float uAo;

vec3 rotX(vec3 p, float t) { float c = cos(t), s = sin(t); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
vec3 rotY(vec3 p, float t) { float c = cos(t), s = sin(t); return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); }
vec3 rotZ(vec3 p, float t) { float c = cos(t), s = sin(t); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }
float sdTorus(vec3 p, float R, float r) { return length(vec2(length(p.xz) - R, p.y)) - r; }
float sdBox(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float sdCapsule(vec3 p, vec3 a, vec3 b, float r) { vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }

float sdHeart(vec3 p) {
  vec3 q = rotY(p, 0.45);
  vec3 s = vec3(q.x, q.y - 0.15, q.z * 1.5);
  float lobes = length(vec3(abs(s.x) - 0.45, s.y - 0.2, s.z)) - 0.6;
  float tip = sdBox(rotZ(s + vec3(0.0, 0.45, 0.0), 0.78539816), vec3(0.62, 0.62, 0.3), 0.18);
  return smin(lobes, tip, 0.25) / 1.5;
}

float sdFlat(sampler2D tex, vec3 shape, vec3 p) {
  vec3 q = rotX(rotY(p, shape.x), shape.y);
  vec2 uv = vec2((q.x / ${f(WORLD)} * ${f(FIELD_H)} / ${f(FIELD_W)} + 1.0) * 0.5, (1.0 - q.y / ${f(WORLD)}) * 0.5);
  vec2 lim = vec2(0.5 / ${f(FIELD_W)}, 0.5 / ${f(FIELD_H)});
  bool out_ = any(lessThan(uv, lim)) || any(greaterThan(uv, 1.0 - lim));
  float sd = out_ ? 60.0 : texture(tex, uv).r * ${f(2 * SD_RANGE)} - ${f(SD_RANGE)};
  float bevel = 0.035;
  float d2 = sd * ${f((2 * WORLD) / FIELD_H)} + bevel;
  float dz = abs(q.z) - shape.z + bevel;
  return min(max(d2, dz), 0.0) + length(max(vec2(d2, dz), 0.0)) - bevel;
}

float map(vec3 p, out int id) {
  id = 0;
  if (uScene == ${ix("torus")}) {
    float ring = sdTorus(rotZ(rotX(p, 1.05), -0.35), 1.0, 0.32);
    float line = sdCapsule(p, vec3(-2.4, -1.9, 0.3), vec3(2.4, 1.9, -0.3), 0.025);
    id = line < ring ? 1 : 0;
    return min(ring, line);
  }
  vec3 q = uTurn * p;
  if (uScene == ${ix("sphere")}) return length(q) - 0.95;
  if (uScene == ${ix("cube")}) return sdBox(rotY(rotX(q, 0.55), 0.62), vec3(0.7), 0.08);
  if (uScene == ${ix("heart")}) return sdHeart(q);
  if (uScene == ${ix("logo")}) return sdFlat(uLogo, uLogoShape, q);
  return sdFlat(uWord, uWordShape, q);
}

float mapD(vec3 p) { int i; return map(p, i); }

void main() {
  vec2 fc = gl_FragCoord.xy;
  float u = (fc.x / uSize.x * 2.0 - 1.0) * (uSize.x / uSize.y);
  float v = fc.y / uSize.y * 2.0 - 1.0;
  vec3 ro = vec3(0.0, 0.0, ${f(CAMERA_Z)});
  vec3 rd = normalize(vec3(u * ${f(FOCAL)} / uZoom, v * ${f(FOCAL)} / uZoom, 1.0));
  float b = dot(ro, rd);
  float disc = b * b - (dot(ro, ro) - 3.4 * 3.4);
  o = vec4(0.0);
  oN = vec4(0.0);
  if (disc < 0.0) return;
  float t = max(0.0, -b - sqrt(disc));
  float tEnd = min(${f(MAX_DEPTH)}, -b + sqrt(disc));
  bool hit = false;
  for (int i = 0; i < 200; i++) {
    float d = mapD(ro + rd * t);
    if (d < 1e-3) { hit = true; break; }
    t += d * 0.9;
    if (t > tEnd) break;
  }
  if (!hit) return;
  vec3 p = ro + rd * t;
  int id;
  map(p, id);
  float e = 1e-3;
  vec3 n = normalize(vec3(
    mapD(p + vec3(e, 0.0, 0.0)) - mapD(p - vec3(e, 0.0, 0.0)),
    mapD(p + vec3(0.0, e, 0.0)) - mapD(p - vec3(0.0, e, 0.0)),
    mapD(p + vec3(0.0, 0.0, e)) - mapD(p - vec3(0.0, 0.0, e))));
  bool directional = uDirectional > 0.5;
  vec3 toL = directional ? uLight : uLight - p;
  vec3 l = normalize(toL);
  float cone = 1.0;
  if (uSpotOn > 0.5) {
    float c = dot(normalize(p - uLight), normalize(uAim - uLight));
    cone = mix(smoothstep(0.972, 0.992, c), 1.0, uOpen);
  }
  float fall = (directional ? 1.0 : clamp(uFalloff / length(toL), 0.0, 1.2)) * cone;
  float sh = 1.0, st = 0.03;
  vec3 so = p + n * 0.01;
  for (int k = 0; k < 48; k++) {
    if (st >= 6.0) break;
    float hh = mapD(so + l * st);
    if (hh < 1e-4) { sh = 0.0; break; }
    sh = min(sh, 10.0 * hh / st);
    st += clamp(hh, 0.01, 0.2);
  }
  float occ = 0.0;
  for (int k = 1; k <= 5; k++) { float kk = float(k); occ += (0.06 * kk - mapD(p + n * 0.06 * kk)) / kk; }
  float ao = clamp(1.0 - uAo * occ, 0.0, 1.0);
  float diff = max(0.0, dot(n, l)) * fall * clamp(sh, 0.0, 1.0);
  float spec = pow(max(0.0, dot(n, normalize(l - rd))), uSpecPow) * (diff > 0.0 ? 1.0 : 0.0) * cone;
  float rim = pow(1.0 - abs(dot(n, rd)), 3.0);
  float lum = clamp(uAmbient + uKey * (uDiffuse * diff * ao + uSpec * spec) + uRim * rim, 0.0, 1.0);
  if (id == 1) lum = clamp(uKey * ${f(look.lineLit)} * max(0.0, -n.z) + uAmbient - ${f(look.ambient)}, 0.0, 1.0);
  float seen = uSpotOn > 0.5 ? cone * uSpotGain : 1.0;
  o = vec4(lum, 1.0, seen, 1.0);
  oN = vec4(n * 0.5 + 0.5, 1.0);
}`;

export const CELL = `${HEAD}
uniform sampler2D uField;
uniform sampler2D uNormal;
uniform ivec2 uGrid;
uniform ivec2 uSub;
uniform vec2 uCrease;

void main() {
  int c = int(gl_FragCoord.x);
  int r = uGrid.y - 1 - int(gl_FragCoord.y);
  int H = uGrid.y * uSub.y;
  float cover = 0.0, lum = 0.0, seen = 0.0;
  vec3 normals = vec3(0.0);
  for (int j = 0; j < uSub.y; j++)
    for (int i = 0; i < uSub.x; i++) {
      ivec2 at = ivec2(c * uSub.x + i, H - 1 - (r * uSub.y + j));
      vec4 s = texelFetch(uField, at, 0);
      cover += s.g;
      lum += s.r;
      seen += s.b;
      if (s.g > 0.0) normals += texelFetch(uNormal, at, 0).rgb * 2.0 - 1.0;
    }
  float n = float(uSub.x * uSub.y);
  float scale = cover == n && length(normals) / n < uCrease.x ? uCrease.y : 1.0;
  o = vec4(cover > 0.0 ? lum / cover : 0.0, cover / n, cover > 0.0 ? seen / cover : 0.0, scale);
}`;

export const drawShader = (look: Look) => `${HEAD}
uniform sampler2D uCells;
uniform sampler2D uAtlas;
uniform ivec2 uGrid;
uniform vec2 uCanvas;
uniform vec2 uSlot;
uniform vec2 uAtlasSize;
uniform float uGain;
uniform float uContrast;
uniform float uGammaScale;
uniform float uLight;
uniform float uSpotOn;
uniform float uReadout;

const float N = ${f(look.ramp.length - 1)};

float sCurve(float x, float c) {
  float v = clamp(x, 0.0, 1.0);
  return v < 0.5 ? 0.5 * pow(2.0 * v, c) : 1.0 - 0.5 * pow(2.0 - 2.0 * v, c);
}

float coverAt(ivec2 cell) {
  if (any(lessThan(cell, ivec2(0))) || any(greaterThanEqual(cell, uGrid))) return 0.0;
  return texelFetch(uCells, ivec2(cell.x, uGrid.y - 1 - cell.y), 0).g;
}

vec2 inkOf(bool light, vec4 cd, bool edge) {
  float g = (light ? ${f(look.lightGamma)} : ${f(look.gamma)}) / uGammaScale;
  float lit = sCurve(clamp((pow(max(cd.r, 0.0), g) * uGain - ${f(look.black)}) / ${f(1 - look.black)}, 0.0, 1.0), uContrast) * cd.a;
  float spread = ${f(look.lift)} + ${f(1 - look.lift)} * cd.g;
  float amount = light ? max((1.0 - lit) * spread, edge ? ${f(look.contour)} : 0.0) : lit * spread;
  float seen = uSpotOn > 0.5 ? smoothstep(0.02, 0.3, cd.b) : 1.0;
  if (uSpotOn > 0.5 && seen < 0.01) return vec2(0.0);
  if (light) amount *= seen;
  if (light && uSpotOn > 0.5 && amount < 0.06) return vec2(0.0);
  float slot = clamp(floor(amount * N + 0.5), 1.0, N);
  float level = min(1.0, light ? amount : pow(amount, ${f(look.fgPow)}) * seen);
  return vec2(slot, floor(level * 15.0 + 0.5) / 15.0);
}

float glyph(float slot, vec2 local) {
  return texture(uAtlas, (vec2(slot * uSlot.x, 0.0) + local) / uAtlasSize).a;
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y);
  vec2 cellPx = uCanvas / vec2(uGrid);
  ivec2 cell = clamp(ivec2(floor(px / cellPx)), ivec2(0), uGrid - 1);
  vec4 cd = texelFetch(uCells, ivec2(cell.x, uGrid.y - 1 - cell.y), 0);
  vec3 darkBg = vec3(${INK.dark.field.map((x) => f(x / 255)).join(", ")});
  vec3 lightBg = vec3(${INK.light.field.map((x) => f(x / 255)).join(", ")});
  vec3 dark = darkBg, light = lightBg;
  vec2 kd = vec2(0.0), kl = vec2(0.0);
  if (cd.g > 0.0) {
    vec2 local = px - vec2(cell) * cellPx;
    bool edge = cd.g < 0.9 || coverAt(cell + ivec2(1, 0)) == 0.0 || coverAt(cell - ivec2(1, 0)) == 0.0 || coverAt(cell + ivec2(0, 1)) == 0.0 || coverAt(cell - ivec2(0, 1)) == 0.0;
    if (uLight < 1.0 || uReadout > 0.5) {
      kd = inkOf(false, cd, false);
      if (kd.x > 0.0) dark = mix(darkBg, vec3((${f(INK.dark.at)} + ${f(INK.dark.per)} * kd.y) / 100.0), glyph(kd.x, local));
    }
    if (uLight > 0.0 || uReadout > 0.5) {
      kl = inkOf(true, cd, edge);
      if (kl.x > 0.0) light = mix(lightBg, vec3((${f(INK.light.at)} + ${f(INK.light.per)} * kl.y) / 100.0), glyph(kl.x, local));
    }
  }
  if (uReadout > 0.5) { o = vec4(kd.x / 255.0, kd.y, kl.x / 255.0, kl.y); return; }
  o = vec4(mix(dark, light, uLight), 1.0);
}`;

