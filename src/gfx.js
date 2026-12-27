// Noise, geometry builder, sky, rain and particles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- tileable noise ----------
export function hash(x, y, s) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, per, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % per) + per) % per, y0 = ((yi % per) + per) % per;
  const x1 = (x0 + 1) % per, y1 = (y0 + 1) % per;
  const a = hash(x0, y0, s), b = hash(x1, y0, s), c = hash(x0, y1, s), d = hash(x1, y1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm(u, v, freq = 4, oct = 4, seed = 1) {
  let sum = 0, amp = 0.5, norm = 0, f = freq;
  for (let o = 0; o < oct; o++) { sum += vnoise(u * f, v * f, f, seed + o) * amp; norm += amp; amp *= 0.5; f *= 2; }
  return sum / norm;
}

// ---------- geometry builder: many coloured primitives -> one buffer ----------
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color();
// `rim` holds [a, b, half a, half b] per face, so the shader knows the distance to the nearest edge in metres.
function boxGeo(w, h, d) {
  const H = [w / 2, h / 2, d / 2], m = Math.min(w, h, d), c = Geo.fine && m >= 0.05 ? Math.min(0.018, m * 0.18) : 0, P = [], N = [], R = [];
  const vert = (a, s) => { for (let i = 0; i < 3; i++) { P.push(s[i] * (H[i] - (i === a ? 0 : c))); N.push(i === a ? s[i] : 0); } };
  const tri = (list, face) => { // list of [axis, signs]; flip when it would face inwards
    const q = list.map(([a, s]) => s.map((v, i) => v * (H[i] - (i === a ? 0 : c)))), u = q[1].map((v, i) => v - q[0][i]), v = q[2].map((x, i) => x - q[0][i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], mid = list[0][1].map((_, i) => list.reduce((t, e) => t + e[1][i] * (face === undefined || i === face ? 1 : 0), 0));
    if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0) list = [list[0], list[2], list[1]];
    for (const [a, s] of list) { vert(a, s); if (face === undefined) R.push(1, 0, 1, 1); else { const i = (face + 1) % 3, j = (face + 2) % 3; R.push(s[i] * H[i], s[j] * H[j], H[i], H[j]); } }
  };
  const S = [-1, 1], sg = (a, x, b, y, e, z) => { const s = [0, 0, 0]; s[a] = x; s[b] = y; s[e] = z; return s; };
  for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, e = (a + 2) % 3;
    for (const x of S) { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([y, z]) => [a, sg(a, x, b, y, e, z)]); tri([q[0], q[1], q[2]], a); tri([q[0], q[2], q[3]], a); }
    if (c) for (const x of S) for (const y of S) { const q = [[a, sg(a, x, b, y, e, -1)], [a, sg(a, x, b, y, e, 1)], [b, sg(a, x, b, y, e, 1)], [b, sg(a, x, b, y, e, -1)]]; tri([q[0], q[1], q[2]]); tri([q[0], q[2], q[3]]); }
  }
  if (c) for (const x of S) for (const y of S) for (const z of S) tri([0, 1, 2].map(a => [a, [x, y, z]]));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('rim', new THREE.Float32BufferAttribute(R, 4));
  return g;
}
function cylGeo(rt, rb, h, seg) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, R = new Float32Array(p.count * 4);
  if (h > 0.05) for (let k = 0; k < p.count; k++) if (Math.abs(n.getY(k)) < 0.95) R.set([0, p.getY(k), 9, h / 2], k * 4);
  g.setAttribute('rim', new THREE.BufferAttribute(R, 4)); return g;
}
export class Geo {
  static fine = true; // bevelled edges and rounder cylinders, off on the simple graphics level
  constructor() { this.parts = []; }
  add(g, x, y, z, color = 0xffffff, rx = 0, ry = 0, rz = 0) {
    if (g.index) g = g.toNonIndexed();
    M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(M);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    C.set(color);
    for (let i = 0; i < n; i++) { col[i * 3] = C.r; col[i * 3 + 1] = C.g; col[i * 3 + 2] = C.b; }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', g.attributes.position); out.setAttribute('normal', g.attributes.normal);
    out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setAttribute('rim', g.attributes.rim || new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    this.parts.push(out);
    return this;
  }
  box(w, h, d, x, y, z, color, rx, ry, rz) { return this.add(boxGeo(w, h, d), x, y, z, color, rx, ry, rz); }
  cyl(rt, rb, h, x, y, z, color, seg = 14, rx = 0, rz = 0) { return this.add(cylGeo(rt, rb, h, Geo.fine && Math.max(rt, rb) > 0.06 ? Math.round(seg * 1.7) : seg), x, y, z, color, rx, 0, rz); }
  bolts(list, r = 0.022, color = 0x7d817c) { for (const [x, y, z, axis] of list) this.add(new THREE.CylinderGeometry(r, r * 1.1, r * 0.9, 6), x, y, z, color, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0); return this; }
  tube(pts, r, color, seg = 7) { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))); return this.add(new THREE.TubeGeometry(c, pts.length * (Geo.fine ? 6 : 3), r, seg), 0, 0, 0, color); }
  build() {
    const g = mergeGeometries(this.parts), p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      const [a, b] = ay > ax && ay > az ? [p.getX(i), p.getZ(i)] : ax > az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
      uv[i * 2] = a / 4; uv[i * 2 + 1] = b / 4;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.userData.boxes = this.parts.length;
    return g;
  }
  mesh(mat, cast = true) { const m = new THREE.Mesh(this.build(), mat); m.castShadow = cast; m.receiveShadow = true; return m; }
}

export function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// ---------- sky ----------
export class Sky {
  constructor(scene) {
    this.u = {
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, moonDir: { value: new THREE.Vector3(-0.45, 0.6, 0.55).normalize() },
      horizon: { value: new THREE.Color() }, zenith: { value: new THREE.Color() }, night: { value: 1 }, storm: { value: 1 }, flash: { value: 0 }, time: { value: 0 },
    };
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u,
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position.z=gl_Position.w*.999999; }',
      fragmentShader: `
        varying vec3 d; uniform vec3 sunDir,moonDir,horizon,zenith; uniform float night,storm,flash,time;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.;a*=.5;}return s;}
        void main(){
          vec3 v=normalize(d); float y=max(v.y,0.);
          vec3 c=mix(horizon,zenith,pow(smoothstep(0.,.75,y),.6));
          float sd=max(dot(v,sunDir),0.);
          c+=vec3(1.,.72,.42)*(pow(sd,900.)*18.+pow(sd,9.)*.22)*(1.-night)*(1.-storm);
          float md=max(dot(v,moonDir),0.);
          c+=vec3(.75,.85,1.)*(smoothstep(.9994,.9997,md)*1.3+pow(md,60.)*.05)*night*(1.-storm*.8);
          vec2 g=v.xz/(abs(v.y)+.35)*90.; float s=h(floor(g)); vec2 f=fract(g)-.5;
          c+=vec3(.9,.95,1.)*step(.985,s)*smoothstep(.25,.0,length(f))*night*(1.-storm)*smoothstep(.02,.25,v.y)*.8;
          vec2 p=v.xz/(y+.14)*.9+time*vec2(.006,.003);
          float cl=smoothstep(mix(.52,.3,storm),mix(.8,.75,storm),fb(p))*smoothstep(0.,.16,v.y);
          vec3 lit=mix(horizon*1.15+vec3(.12)*(1.-night),horizon*.7,storm);
          c=mix(c,lit*(.75+.5*fb(p*2.+3.)),cl*mix(.75,.95,storm));
          c+=vec3(.6,.68,.95)*flash*(.35+cl);
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; // drawn last, only where nothing else is
    scene.add(this.mesh);
  }
}

// ---------- rain: falls everywhere except under the intact roof ----------
export function makeRain(hall, holes) {
  const N = 5000, pos = new Float32Array(N * 6), end = new Float32Array(N * 2), r = rng(5);
  for (let i = 0; i < N; i++) {
    const x = r() * 36, y = r() * 24, z = r() * 36;
    pos.set([x, y, z, x, y, z], i * 6); end[i * 2 + 1] = 1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('end', new THREE.BufferAttribute(end, 1));
  const u = { cam: { value: new THREE.Vector3() }, time: { value: 0 }, amount: { value: 1 }, light: { value: 0.3 }, hall: { value: new THREE.Vector2(hall.hx, hall.hz) }, holes: { value: holes.map(h => new THREE.Vector4(h[0], h[1], h[2], h[3])) } };
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: u, defines: { H: holes.length },
    vertexShader: `attribute float end; uniform vec3 cam; uniform float time; uniform vec2 hall; uniform vec4 holes[H]; varying float a;
      void main(){ vec3 p=position; p.y=mod(p.y-time*17.,24.)+cam.y-9.; p.xz=mod(p.xz-cam.xz,36.)-18.+cam.xz; vec2 q=p.xz; p.y+=end*.55; p.x+=end*.05; a=1.-end*.8;
        if(abs(q.x)<hall.x&&abs(q.y)<hall.y&&p.y<10.4){ float ok=0.; for(int i=0;i<H;i++){vec4 b=holes[i]; if(q.x>b.x&&q.x<b.y&&q.y>b.z&&q.y<b.w)ok=1.;} if(ok<.5)p=vec3(0.,-999.,0.);}
        if(p.y<0.)p=vec3(0.,-999.,0.);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: 'varying float a; uniform float amount,light; void main(){ gl_FragColor=vec4(vec3(.34,.47,.68)*light*1.5,a*amount*.34);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }));
  m.frustumCulled = false; m.userData.u = u;
  return m;
}

// ---------- pooled smoke / sparks ----------
export class Particles {
  constructor(scene, n = 700) {
    this.n = n; this.i = 0;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n);
    this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1); this.kind = new Uint8Array(n); this.base = new Float32Array(n * 3);
    const g = this.g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.s, 1));
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { scale: { value: 500 } },
      vertexShader: 'attribute vec4 col; attribute float size; varying vec4 c; uniform float scale; void main(){ c=col; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(size*scale/max(.3,-m.z),220.); }',
      fragmentShader: `varying vec4 c; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,0.,d); if(a*c.a<.01)discard; gl_FragColor=vec4(c.rgb,c.a*a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }));
    this.m.frustumCulled = false; scene.add(this.m);
  }
  emit(kind, x, y, z, light = 1, tint = null) { // 0 smoke, 1 spark, 2 dust
    const i = this.i = (this.i + 1) % this.n, r = Math.random, k = i * 3;
    this.kind[i] = kind; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z;
    if (kind === 1) {
      const a = r() * 6.28, s = 1 + r() * 2.5;
      this.v[k] = Math.cos(a) * s; this.v[k + 1] = 1.5 + r() * 3; this.v[k + 2] = Math.sin(a) * s; this.max[i] = 0.4 + r() * 0.5;
      this.base[k] = 4; this.base[k + 1] = 2; this.base[k + 2] = 0.6;
    } else {
      const g = (kind === 0 ? 0.1 + r() * 0.08 : 0.28) * light;
      this.v[k] = (r() - 0.5) * 0.4 + (kind === 0 ? 0.35 : 0); this.v[k + 1] = kind === 0 ? 1.1 + r() * 0.5 : 0.3 + r() * 0.5; this.v[k + 2] = (r() - 0.5) * 0.4;
      this.max[i] = kind === 0 ? 3 + r() * 1.5 : 0.9; this.base[k] = g * (tint ? tint[0] : 1); this.base[k + 1] = g * (tint ? tint[1] : 0.95); this.base[k + 2] = g * (tint ? tint[2] : 0.9);
    }
    this.life[i] = this.max[i];
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      const k = i * 3, c = i * 4;
      if (this.life[i] <= 0) { this.s[i] = 0; this.c[c + 3] = 0; continue; }
      this.life[i] -= dt;
      const t = 1 - this.life[i] / this.max[i], spark = this.kind[i] === 1;
      if (spark) this.v[k + 1] -= 9 * dt;
      this.p[k] += this.v[k] * dt; this.p[k + 1] = Math.max(0.02, this.p[k + 1] + this.v[k + 1] * dt); this.p[k + 2] += this.v[k + 2] * dt;
      this.c[c] = this.base[k]; this.c[c + 1] = this.base[k + 1]; this.c[c + 2] = this.base[k + 2];
      this.c[c + 3] = spark ? 1 - t : (1 - t) * Math.min(1, t * 6) * 0.5;
      this.s[i] = spark ? 0.05 : 0.35 + t * (this.kind[i] === 0 ? 1.9 : 0.8);
    }
    for (const a of ['position', 'col', 'size']) this.g.attributes[a].needsUpdate = true;
  }
}

export function makeBolt(from, to, seed) {
  const r = rng(seed), pts = [];
  const walk = (a, b, n, spread, w) => {
    let p = a.clone();
    for (let i = 1; i <= n; i++) {
      const q = a.clone().lerp(b, i / n);
      if (i < n) q.add(new THREE.Vector3((r() - 0.5) * spread, (r() - 0.5) * spread * 0.4, (r() - 0.5) * spread));
      pts.push([p, q, w]);
      if (w > 0.2 && r() < 0.25) walk(q, q.clone().add(new THREE.Vector3((r() - 0.5) * 40, -12 - r() * 22, (r() - 0.5) * 40)), 6, 5, 0.12);
      p = q;
    }
  };
  walk(from, to, 18, 9, 0.35);
  const geo = new Geo();
  for (const [a, b, w] of pts) {
    const d = b.clone().sub(a), g = new THREE.CylinderGeometry(w, w, d.length() * 1.04, 5);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    const c = a.clone().add(b).multiplyScalar(0.5);
    geo.add(g, c.x, c.y, c.z, 0xffffff);
  }
  return new THREE.Mesh(geo.build(), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 6, 9), fog: false }));
}
