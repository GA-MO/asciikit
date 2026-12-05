import { CAMERA_Z, FOCAL } from "../core/frame.ts";
import { FIELD_H, FIELD_W, GL_SCENES, SD_RANGE } from "./gl-scenes.ts";
import { BG, CONTRAST, EDGE_DEPTH, EDGE_GLYPHS, INNER, LEVELS, OUTER, RADIUS, RAMP } from "./mapper.ts";

const f = (x: number) => (Number.isInteger(x) ? x.toFixed(1) : String(x));
const v2 = ([x, y]: [number, number]) => `vec2(${f(x)}, ${f(y)})`;
const MAX_DEPTH = 12;
const WORLD = -CAMERA_Z * FOCAL;

export const VERTEX = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const HEAD = `#version 300 es
precision highp float;
precision highp int;
out vec4 o;
`;

const ix = (id: keyof typeof GL_SCENES) => GL_SCENES[id].index;

export const FIELD = `${HEAD}
uniform vec2 uSize;
uniform int uA;
uniform int uB;
uniform float uMix;
uniform float uSpin;
uniform vec3 uLight;
uniform sampler2D uLogo;
uniform sampler2D uWord;
uniform vec3 uLogoShape;
uniform vec3 uWordShape;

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

float scene(int s, vec3 p, out int id) {
  id = 0;
  if (s == ${ix("torus")}) {
    float ring = sdTorus(rotZ(rotX(p, 1.05), -0.35), 1.0, 0.32);
    float line = sdCapsule(p, vec3(-2.4, -1.9, 0.3), vec3(2.4, 1.9, -0.3), 0.025);
    id = line < ring ? 1 : 0;
    return min(ring, line);
  }
  if (s == ${ix("sphere")}) return length(p) - 0.95;
  if (s == ${ix("cube")}) return sdBox(rotY(rotX(p, 0.55), 0.62), vec3(0.7), 0.08);
  if (s == ${ix("heart")}) return sdHeart(p);
  if (s == ${ix("logo")}) return sdFlat(uLogo, uLogoShape, p);
  return sdFlat(uWord, uWordShape, p);
}

float map(vec3 p, out int id) {
  vec3 q = rotY(p, uSpin);
  int ia;
  float a = scene(uA, q, ia);
  if (uMix <= 0.0) { id = ia; return a; }
  int ib;
  float b = scene(uB, q, ib);
  id = uMix < 0.5 ? ia : ib;
  return mix(a, b, uMix);
}

float mapD(vec3 p) { int i; return map(p, i); }

void main() {
  vec2 fc = gl_FragCoord.xy;
  float u = (fc.x / uSize.x * 2.0 - 1.0) * (uSize.x / uSize.y);
  float v = fc.y / uSize.y * 2.0 - 1.0;
  vec3 ro = vec3(0.0, 0.0, ${f(CAMERA_Z)});
  vec3 rd = normalize(vec3(u * ${f(FOCAL)}, v * ${f(FOCAL)}, 1.0));
  float b = dot(ro, rd);
  float disc = b * b - (dot(ro, ro) - 3.4 * 3.4);
  o = vec4(0.0);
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
  vec3 toL = uLight - p;
  vec3 l = normalize(toL);
  float fall = clamp(5.5 / length(toL), 0.0, 1.2);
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
  float ao = clamp(1.0 - 2.5 * occ, 0.0, 1.0);
  float diff = max(0.0, dot(n, l)) * fall * clamp(sh, 0.0, 1.0);
  float spec = pow(max(0.0, dot(n, normalize(l - rd))), 40.0) * (diff > 0.0 ? 1.0 : 0.0);
  float rim = pow(1.0 - abs(dot(n, rd)), 3.0);
  float lum = clamp(0.06 + 0.75 * diff * ao + 0.6 * spec + 0.12 * rim, 0.0, 1.0);
  o = vec4(lum, 1.0, t / ${f(MAX_DEPTH)}, float(id + 1) / 4.0);
}`;

const K = INNER.length;
const N_EDGE = EDGE_GLYPHS.length;
const RAMP_N = RAMP.length;

export const CELL = `${HEAD}
uniform sampler2D uField;
uniform ivec2 uGrid;
uniform ivec2 uSub;
uniform float uRamp[${RAMP_N}];
uniform float uEdgeVec[${N_EDGE * K}];
uniform int uEdgeSlot[${N_EDGE}];
uniform float uReveal;
uniform vec2 uLightCell;

const vec2 IN[${K}] = vec2[${K}](${INNER.map(v2).join(", ")});
const vec2 OUT[${K}] = vec2[${K}](${OUTER.map(v2).join(", ")});

float curve(float tone) {
  float p = clamp(tone, 0.0, 1.0) * ${f(RAMP_N - 1)};
  int i = int(floor(p));
  float t = p - float(i);
  return mix(uRamp[i], uRamp[min(${RAMP_N - 1}, i + 1)], t);
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
  int c = int(gl_FragCoord.x);
  int r = uGrid.y - 1 - int(gl_FragCoord.y);
  int sx = uSub.x, sy = uSub.y;
  int W = uGrid.x * sx, H = uGrid.y * sy;
  int x0 = c * sx, y0 = r * sy;
  float cover = 0.0, lum = 0.0, dmin = 1e9, dmax = -1e9;
  int first = -1;
  bool idChange = false;
  for (int j = 0; j < sy; j++)
    for (int i = 0; i < sx; i++) {
      vec4 s = texelFetch(uField, ivec2(x0 + i, H - 1 - (y0 + j)), 0);
      cover += s.g;
      lum += s.r;
      int id = int(s.a * 4.0 + 0.5);
      if (first < 0) first = id; else if (id != first) idChange = true;
      if (s.g > 0.5) { dmin = min(dmin, s.b); dmax = max(dmax, s.b); }
    }
  o = vec4(0.0);
  if (cover == 0.0) return;
  float cf = cover / float(sx * sy);
  float tone = pow(lum / cover, 0.8) * (0.4 + 0.6 * cf);
  bool edge = cf < 0.9 || idChange || (dmax - dmin) * ${f(MAX_DEPTH)} > ${f(EDGE_DEPTH)};
  int rampIx = clamp(int(floor(tone * ${f(RAMP_N - 1)} + 0.5)), 1, ${RAMP_N - 1});
  int slot = rampIx;
  if (edge) {
    float lift = 0.4 + 0.6 * cf;
    float aspect = float(sx) / float(sy);
    float v[${K}];
    float e[${K}];
    float nv[${K}];
    float ne[${K}];
    for (int k = 0; k < ${K}; k++) { v[k] = 0.0; e[k] = 0.0; nv[k] = 0.0; ne[k] = 0.0; }
    for (int j = 0; j < sy; j++)
      for (int i = 0; i < sx; i++) {
        vec2 fp = vec2((float(i) + 0.5) / float(sx), (float(j) + 0.5) / float(sy));
        float L = texelFetch(uField, ivec2(x0 + i, H - 1 - (y0 + j)), 0).r;
        for (int k = 0; k < ${K}; k++)
          if (length(vec2((fp.x - IN[k].x) * aspect, fp.y - IN[k].y)) < ${f(RADIUS)}) { v[k] += L; nv[k] += 1.0; }
      }
    for (int j = 0; j < 3 * sy; j++)
      for (int i = 0; i < 3 * sx; i++) {
        vec2 fp = vec2(-1.0 + (float(i) + 0.5) / float(sx), -1.0 + (float(j) + 0.5) / float(sy));
        int gx = x0 - sx + i, gy = y0 - sy + j;
        bool inside = gx >= 0 && gy >= 0 && gx < W && gy < H;
        float L = inside ? texelFetch(uField, ivec2(gx, H - 1 - gy), 0).r : 0.0;
        for (int k = 0; k < ${K}; k++)
          if (length(vec2((fp.x - OUT[k].x) * aspect, fp.y - OUT[k].y)) < ${f(RADIUS)}) { e[k] += L; ne[k] += 1.0; }
      }
    for (int k = 0; k < ${K}; k++) {
      v[k] = curve(pow(v[k] / nv[k], 0.8) * lift);
      e[k] = curve(pow(e[k] / ne[k], 0.8) * lift);
      float m = max(v[k], e[k]);
      if (m > 0.0) v[k] = pow(v[k] / m, ${f(CONTRAST.directional)}) * m;
    }
    float m = 0.0;
    for (int k = 0; k < ${K}; k++) m = max(m, v[k]);
    if (m > 0.0) for (int k = 0; k < ${K}; k++) v[k] = pow(v[k] / m, ${f(CONTRAST.global)}) * m;
    int best = 0;
    float bestD = 1e9;
    for (int g = 0; g < ${N_EDGE}; g++) {
      float d = 0.0;
      for (int k = 0; k < ${K}; k++) { float t = v[k] - uEdgeVec[g * ${K} + k]; d += t * t; }
      if (d < bestD) { bestD = d; best = g; }
    }
    slot = uEdgeSlot[best];
  }
  float shown = tone;
  if (uReveal >= 0.0) {
    vec2 at = vec2((float(c) + 0.5) / float(uGrid.x), (float(r) + 0.5) / float(uGrid.y));
    float reach = length((at - uLightCell) * vec2(1.4, 1.0)) / 1.6;
    float start = 0.1 + 1.05 * clamp(reach, 0.0, 1.0) + 0.14 * hash(vec2(float(c), float(r)));
    float p = (uReveal - start) / 0.32;
    if (p <= 0.0) return;
    if (p < 1.0) {
      int climb = min(rampIx, 1 + int(floor(p * float(rampIx))));
      slot = climb;
      shown = min(tone, float(climb) / ${f(RAMP_N - 1)}) * (0.55 + 0.45 * p);
    }
  }
  o = vec4(float(slot) / 255.0, shown, edge ? 1.0 : 0.0, 1.0);
}`;

export const DRAW = `${HEAD}
uniform sampler2D uCells;
uniform sampler2D uAtlas;
uniform ivec2 uGrid;
uniform vec2 uCanvas;
uniform vec2 uSlot;
uniform vec2 uAtlasSize;

void main() {
  vec3 bg = vec3(${f(BG)});
  vec2 px = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y);
  vec2 cellPx = uCanvas / vec2(uGrid);
  ivec2 cell = clamp(ivec2(floor(px / cellPx)), ivec2(0), uGrid - 1);
  vec4 cd = texelFetch(uCells, ivec2(cell.x, uGrid.y - 1 - cell.y), 0);
  int slot = int(cd.r * 255.0 + 0.5);
  if (slot == 0) { o = vec4(bg, 1.0); return; }
  vec2 local = px - vec2(cell) * cellPx;
  float a = texture(uAtlas, (vec2(float(slot) * uSlot.x, 0.0) + local) / uAtlasSize).a;
  float level = floor(cd.g * ${f(LEVELS - 1)} + 0.5) / ${f(LEVELS - 1)};
  float g = (28.0 + 64.0 * level) / 100.0;
  o = vec4(mix(bg, vec3(g), a), 1.0);
}`;
