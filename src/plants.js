// Firs from generated needle textures and a meadow that follows the player.
import * as THREE from 'three';
import { rng, lerp } from './gfx.js';

function firTexture() { // left half: a whole tree from the side, right half: one branch from above
  const W = 1024, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), r = rng(5); c.lineCap = 'round';
  const tone = (l, warm) => `rgb(${Math.round((34 + warm * 26) * l)},${Math.round((50 + warm * 14) * l)},${Math.round(26 * l)})`;
  const twig = (x, y, a, len, l, dens = 1) => { // a twig with needles on both sides
    const n = Math.max(4, len / 2.6 * dens); c.strokeStyle = `rgb(${46 * l},${34 * l},${22 * l})`; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); c.stroke();
    for (let k = 0; k < n; k++) { const t = k / n, px = x + Math.cos(a) * len * t, py = y + Math.sin(a) * len * t, s = r() < 0.5 ? -1 : 1, b = a + s * (0.6 + r() * 0.5), q = (6 + r() * 6) * (1.1 - t * 0.55); c.strokeStyle = tone(l * (0.7 + r() * 0.7), r()); c.lineWidth = 1 + r() * 0.8; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(b) * q, py + Math.sin(b) * q); c.stroke(); }
  };
  c.fillStyle = '#3a2c20'; c.beginPath(); c.moveTo(251, 1020); c.lineTo(256, 40); c.lineTo(261, 1020); c.fill();
  for (let k = 0; k < 560; k++) { // back to front: inner branches dark, outer tips light
    const t = (k * 0.618034) % 1, y = 24 + t ** 0.9 * 930, reach = (14 + t * 215) * (0.55 + r() * 0.5), s = r() < 0.5 ? -1 : 1, front = k / 560, x = 256 + s * reach * r() * 0.5, a = Math.PI / 2 - s * (Math.PI / 2 - 0.12 - r() * 0.5 - t * 0.2);
    twig(x, y, a, reach * 0.62, 0.5 + front * 0.75, 1.5);
  }
  twig(256, 62, -Math.PI / 2, 56, 1.1);
  c.save(); c.translate(768, 0); // branch: stem from the bottom centre upwards
  c.strokeStyle = '#4a3828'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 1020); c.lineTo(0, 60); c.stroke();
  for (let k = 0; k < 74; k++) { const t = k / 74, y = 1000 - t * 920, s = k % 2 ? 1 : -1, len = (1 - t) ** 0.7 * 210 * (0.75 + r() * 0.4) + 26; twig(0, y, -Math.PI / 2 + s * (0.72 + r() * 0.25), len, 0.65 + r() * 0.5, 1.4); }
  c.restore();
  const im = c.getImageData(0, 0, W, H), d = im.data; for (let k = 0; k < d.length; k += 4) if (d[k + 3] < 8) { d[k] = 34; d[k + 1] = 48; d[k + 2] = 27; } // no dark fringe in the mip levels
  const t = new THREE.DataTexture(new Uint8Array(d.buffer.slice(0)), W, H); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

function firGeo(full) {
  const P = [], U = [], N = [], r = rng(9), v = new THREE.Vector3();
  const quad = (pts, uv) => { for (const k of [0, 1, 2, 0, 2, 3]) { P.push(...pts[k]); U.push(...uv[k]); v.set(pts[k][0], 0.9 + pts[k][1] * 0.02, pts[k][2]).normalize(); N.push(v.x, v.y, v.z); } };
  const planes = full ? 3 : 4;
  for (let k = 0; k < planes; k++) { const a = k * Math.PI / planes, x = Math.cos(a) * 2.35, z = Math.sin(a) * 2.35; quad([[-x, 0, -z], [x, 0, z], [x, 9, z], [-x, 9, -z]], [[0.002, 0.998], [0.498, 0.998], [0.498, 0.002], [0.002, 0.002]]); }
  if (full) for (let l = 0; l < 11; l++) for (let k = 0; k < 5; k++) { // drooping branches fill the volume
    const t = l / 11, a = k * 1.2566 + l * 0.9 + r() * 0.4, L = lerp(2.5, 0.5, t) * (0.85 + r() * 0.3), w = L * 0.42, y = 1.1 + t * 7.1, d = -0.3 - r() * 0.25, roll = (r() - 0.5) * 0.9, c = Math.cos(a), s = Math.sin(a);
    const at = (f, o) => [c * f * L - s * o * w, y + f * L * d + o * w * roll - Math.abs(o) * 0.1, s * f * L + c * o * w]; quad([at(0, -1), at(0, 1), at(1, 1), at(1, -1)], [[0.52, 0.99], [0.98, 0.99], [0.98, 0.03], [0.52, 0.03]]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return g;
}

export function firs(quality, n) {
  const m = new THREE.MeshStandardMaterial({ map: firTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.92, envMapIntensity: 0.7, alphaToCoverage: quality > 0 });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'); };
  return new THREE.InstancedMesh(firGeo(quality > 0), m, n);
}

// Grass tufts live in a square tile that wraps around the camera, so a few thousand look like a whole meadow.
export function meadow(quality, field, mask) {
  const N = [0, 20000, 46000][quality], T = [0, 38, 54][quality]; if (!N) return null;
  const pos = [], tip = [], r = rng(31), B = 5;
  for (let k = 0; k < B; k++) { // curved blades, two segments each
    const a = k * 2.4, d = 0.03 + r() * 0.07, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.2 + r() * 0.24, b = 0.05 + r() * 0.14, w = 0.0075 + r() * 0.005, dx = Math.cos(a + 0.5), dz = Math.sin(a + 0.5), nx = -dz * w, nz = dx * w;
    const p = (t, s) => { pos.push(x + dx * b * t * t + nx * s * (1 - t * 0.55), h * t, z + dz * b * t * t + nz * s * (1 - t * 0.55)); tip.push(t); };
    p(0, -1); p(0, 1); p(0.55, 1); p(0, -1); p(0.55, 1); p(0.55, -1); p(0.55, -1); p(0.55, 1); p(1, 0);
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  const off = new Float32Array(N * 4); for (let k = 0; k < N; k++) off.set([r() * T, r() * T, r() * 6.283, r()], k * 4); g.setAttribute('off', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = N;
  const u = { time: { value: 0 }, eye: { value: new THREE.Vector3() }, field: { value: field }, mask: { value: mask } }, mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute vec4 off; attribute float tip; uniform float time; uniform vec3 eye; uniform sampler2D field,mask; varying vec3 tint;\n' + s.vertexShader.replace('#include <begin_vertex>', `
      vec2 gp=mod(off.xy-eye.xz,${T}.)-${T / 2}.+eye.xz; vec4 fd=texture2D(field,(gp+300.)/600.*(200./201.)+.5/201.);
      float far=smoothstep(${(T * 0.3).toFixed(1)},${(T * 0.5).toFixed(1)},distance(gp,eye.xz)), sc=(.55+off.w*.85)*step(off.w*.8+.12,fd.a)*texture2D(mask,(gp+128.)/256.).r*(1.-far);
      float cs=cos(off.z), sn=sin(off.z); vec3 transformed=position*sc; transformed.xz=mat2(cs,-sn,sn,cs)*transformed.xz; float gust=sin(time*1.4+gp.x*.22+gp.y*.13)*.6+sin(time*3.3+gp.x*.9+off.z)*.25; transformed.x+=gust*tip*tip*.09*sc; transformed+=vec3(gp.x,fd.r-.02,gp.y);
      float dry=fract(off.w*7.3); tint=mix(vec3(.15,.18,.055),vec3(.36,.30,.14),dry*dry*.9)*(.45+.95*tip);`);
    s.fragmentShader = 'varying vec3 tint;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=tint;').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;');
  };
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.userData = { u, full: N };
  return m;
}
