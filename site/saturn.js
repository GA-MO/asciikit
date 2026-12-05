export const POSE = { radius: 0.45, tilt: 0.4, roll: 0.3, rings: [1.24, 1.53, 1.94, 2.06, 2.27] };

const f = (x) => x.toFixed(4);
const [C0, B0, GAP0, A0, A1] = POSE.rings;

export const SATURN = `
#define HAS_TONE
#define HAS_TWOSIDED
#define HAS_SHADOW_ALPHA
#define GR ${f(POSE.radius)}
#define RH 0.003
vec3 toLocal(vec3 p){ return rotX(rotZ(p, ${f(-POSE.roll)}), ${f(-POSE.tilt)}); }
float sdEllipsoid(vec3 p, vec3 r){ float k0 = length(p/r), k1 = length(p/(r*r)); return k0*(k0-1.0)/k1; }
float annulus(vec3 q, float r0, float r1){ vec2 d = vec2(abs(length(q.xz)-0.5*(r0+r1))-0.5*(r1-r0), abs(q.y)-RH); return min(max(d.x,d.y),0.0)+length(max(d,0.0)); }
float globe(vec3 q){ return sdEllipsoid(q, vec3(GR, GR*0.9, GR)); }
float rings(vec3 q){ return min(annulus(q, ${f(C0 * POSE.radius)}, ${f(GAP0 * POSE.radius)}), annulus(q, ${f(A0 * POSE.radius)}, ${f(A1 * POSE.radius)})); }
float sceneMap(vec3 p){ vec3 q = toLocal(p); return min(globe(q), rings(q)); }
float sceneTwoSided(vec3 p){ vec3 q = toLocal(p); return rings(q) < globe(q) ? 0.55 : 0.0; }
float sceneShadowAlpha(vec3 p){
  vec3 q = toLocal(p);
  if (globe(q) <= rings(q)) return 1.0;
  float r = length(q.xz)/GR;
  return r < ${f(B0)} ? 0.4 : r < ${f(GAP0)} ? 1.0 : 0.85;
}
float soft(float x, float c, float w){ return 1.0-smoothstep(0.0, w, abs(x-c)); }
float sceneTone(vec3 p){
  vec3 q = toLocal(p);
  if (rings(q) < globe(q)) {
    float r = length(q.xz)/GR;
    float t = r < ${f(B0)} ? 0.22+0.25*smoothstep(${f(C0)}, ${f(B0)}, r) : r < ${f(GAP0)} ? 1.1+0.2*soft(r, 1.74, 0.16) : 0.92;
    t *= 1.0-0.55*soft(r, 2.2, 0.018);
    t *= 0.9+0.1*sin(r*61.0);
    float inc = abs(normalize(toLocal(uLight)-q).y);
    return t*min(3.0, 0.4/max(inc, 0.02)+0.5);
  }
  float lat = q.y/(GR*0.9);
  float t = 1.08;
  t -= 0.5*soft(lat, 0.3, 0.12);
  t -= 0.46*soft(lat, -0.28, 0.11);
  t -= 0.24*soft(lat, 0.58, 0.07);
  t -= 0.2*soft(lat, -0.58, 0.08);
  t -= 0.22*smoothstep(0.72, 0.95, abs(lat));
  return t;
}
`;
