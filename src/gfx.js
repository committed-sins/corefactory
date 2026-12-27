// Procedural textures, geometry builder, sky, rain and particles.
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
function hash(x, y, s) {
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

// fn(u, v, out) writes [height, r, g, b, roughness]; colours are sRGB 0..255.
function surface(size, bump, fn) {
  const col = new Uint8ClampedArray(size * size * 4), rough = new Uint8ClampedArray(size * size * 4);
  const nrm = new Uint8ClampedArray(size * size * 4), hgt = new Float32Array(size * size), o = [0, 0, 0, 0, 0];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = y * size + x, p = k * 4;
    fn(x / size, y / size, o);
    hgt[k] = o[0]; col[p] = o[1]; col[p + 1] = o[2]; col[p + 2] = o[3]; col[p + 3] = 255;
    rough[p] = 255; rough[p + 1] = o[4] * 255; rough[p + 2] = 255; rough[p + 3] = 255;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const p = (y * size + x) * 4;
    const dx = (hgt[y * size + ((x + 1) % size)] - hgt[y * size + ((x + size - 1) % size)]) * bump;
    const dy = (hgt[((y + 1) % size) * size + x] - hgt[((y + size - 1) % size) * size + x]) * bump;
    const l = 1 / Math.hypot(dx, dy, 1);
    nrm[p] = (-dx * l * 0.5 + 0.5) * 255; nrm[p + 1] = (-dy * l * 0.5 + 0.5) * 255; nrm[p + 2] = (l * 0.5 + 0.5) * 255; nrm[p + 3] = 255;
  }
  const tex = (data, srgb) => {
    const t = new THREE.DataTexture(data, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    return t;
  };
  return { map: tex(col, true), normalMap: tex(nrm), roughnessMap: tex(rough) };
}

// UVs are in metres / 4, so one texture repeat covers 4 m.
export function makeMaterials() {
  const std = (s, extra = {}) => new THREE.MeshStandardMaterial({ ...s, roughness: 1, metalness: 0, vertexColors: true, ...extra });
  const concrete = surface(512, 2.6, (u, v, o) => {
    const n = fbm(u, v, 6, 5, 11), stain = fbm(u, v, 3, 3, 40), fine = fbm(u, v, 128, 2, 5);
    const crack = Math.abs(fbm(u, v, 3, 5, 77) - 0.5) < 0.0035 && fbm(u, v, 4, 2, 19) > 0.5 ? 1 : 0;
    const seam = (u % 0.5 < 0.005 || v % 0.5 < 0.005) ? 1 : 0;
    const c = 104 + n * 48 + fine * 24 - stain * 60 - crack * 38 - seam * 50;
    o[0] = n * 0.3 + fine * 0.25 - crack - seam; o[1] = c * 1.02; o[2] = c * 0.99; o[3] = c * 0.93; o[4] = 0.55 + stain * 0.5;
  });
  const brick = surface(512, 3, (u, v, o) => {
    const rows = 16, cols = 8, r = Math.floor(v * rows), uu = u * cols + (r % 2) * 0.5, c = Math.floor(uu) % cols;
    const fx = uu - Math.floor(uu), fy = v * rows - r, mortar = fx < 0.05 || fy < 0.11 ? 1 : 0;
    const t = hash(c, r, 9), n = fbm(u, v, 16, 4, 3), dirt = fbm(u, v, 3, 4, 21);
    const k = (0.72 + t * 0.35 + n * 0.25) * (0.62 + dirt * 0.6);
    o[0] = mortar ? 0 : 0.8 + n * 0.3;
    if (mortar) { const m = 95 + n * 40; o[1] = m; o[2] = m * 0.95; o[3] = m * 0.87; } else { o[1] = 128 * k; o[2] = 76 * k; o[3] = 61 * k; }
    o[4] = 0.93;
  });
  const sheet = surface(512, 4, (u, v, o) => { // corrugated sheet, ribs along v
    const rib = Math.sin(u * Math.PI * 2 * 14) * 0.5 + 0.5, rust = smooth(0.48, 0.68, fbm(u, v, 5, 5, 31) + (fbm(u, 0.3, 24, 2, 8) - 0.5) * 0.25);
    const n = fbm(u, v, 24, 3, 2), seam = v % 0.5 < 0.008 ? 1 : 0;
    o[0] = rib * 1.2 + rust * n * 0.3 - seam;
    const g = 128 + n * 26 - seam * 60;
    o[1] = lerp(g * 0.9, 92 + n * 44, rust); o[2] = lerp(g * 0.97, 58 + n * 26, rust); o[3] = lerp(g, 40 + n * 16, rust); o[4] = lerp(0.5, 0.95, rust);
  });
  const painted = surface(512, 1.6, (u, v, o) => { // neutral wear layer, tinted by vertex colour
    const n = fbm(u, v, 12, 4, 51), grime = fbm(u, v, 4, 4, 66), rust = smooth(0.62, 0.72, fbm(u, v, 9, 5, 71)), fine = fbm(u, v, 80, 1, 4);
    const c = 188 + n * 46 - grime * 52 + fine * 14;
    o[0] = n * 0.3 - rust * 0.6 + fine * 0.12; o[1] = lerp(c, 150, rust); o[2] = lerp(c, 92, rust); o[3] = lerp(c, 60, rust); o[4] = lerp(0.42 + grime * 0.25, 0.95, rust);
  });
  const ground = surface(512, 5, (u, v, o) => {
    const n = fbm(u, v, 8, 5, 91), f = fbm(u, v, 48, 3, 14), c = 118 + n * 90 + f * 60;
    o[0] = n + f * 0.7; o[1] = c; o[2] = c; o[3] = c * 0.96; o[4] = 0.96;
  });
  const stone = surface(256, 7, (u, v, o) => { const n = fbm(u, v, 6, 5, 61), f = fbm(u, v, 32, 3, 62), c = 150 + n * 90 + f * 40; o[0] = n * 0.9 + f * 0.5; o[1] = o[2] = o[3] = c; o[4] = 0.72 + f * 0.25; });
  // host rock with ore veins: [rock colour, ore colour, ore roughness, metalness, how much ore]
  const veins = ([hr, hg, hb], [r, g, b], ro, metalness, much) => std(surface(256, 6, (u, v, o) => {
    const n = fbm(u, v, 6, 5, 61), f = fbm(u, v, 32, 3, 62), warp = fbm(u, v, 3, 4, 90), line = Math.abs(fbm(u, v, 4, 4, 33) - 0.5) + (f - 0.5) * 0.05;
    const ore = Math.max(smooth(0.075 * much, 0.03 * much, line), smooth(0.66 - much * 0.06, 0.72 - much * 0.06, warp)), k = 0.55 + n * 0.6 + f * 0.3, q = 0.6 + f * 0.85;
    o[0] = n * 0.9 + f * 0.5 - ore * 0.12; o[1] = lerp(hr * k, r * q, ore); o[2] = lerp(hg * k, g * q, ore); o[3] = lerp(hb * k, b * q, ore); o[4] = lerp(0.92, ro, ore);
  }), { metalness });
  return {
    ores: { iron_ore: veins([112, 100, 94], [118, 70, 50], 0.6, 0.12, 0.95), copper_ore: veins([118, 112, 102], [62, 138, 110], 0.55, 0.1, 1), coal: veins([62, 60, 59], [26, 27, 31], 0.28, 0.05, 1.9), crystal: veins([98, 106, 118], [92, 168, 214], 0.2, 0.05, 0.7) },
    rock: std(stone), concrete: std(concrete), brick: std(brick), sheet: std(sheet, { metalness: 0.35, side: THREE.DoubleSide }),
    painted: std(painted, { metalness: 0.45 }), ground: std(ground),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fb8b4, roughness: 0.15, metalness: 0, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }),
  };
}

// ---------- geometry builder: many coloured primitives -> one buffer ----------
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color();
export class Geo {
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
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(out);
    return this;
  }
  box(w, h, d, x, y, z, color, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, d), x, y, z, color, rx, ry, rz); }
  cyl(rt, rb, h, x, y, z, color, seg = 14, rx = 0, rz = 0) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, color, rx, 0, rz); }
  build() {
    const g = mergeGeometries(this.parts), p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      const [a, b] = ay > ax && ay > az ? [p.getX(i), p.getZ(i)] : ax > az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
      uv[i * 2] = a / 4; uv[i * 2 + 1] = b / 4;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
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
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: this.u,
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); }',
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
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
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
    fragmentShader: 'varying float a; uniform float amount,light; void main(){ gl_FragColor=vec4(vec3(.62,.72,.85)*light*2.,a*amount*.4); }',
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
