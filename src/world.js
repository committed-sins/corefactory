// Static world: factory hall, yard, hills, city on the horizon. Also owns colliders and ground height.
import * as THREE from 'three';
import { Geo, clamp, lerp, smooth, rng, fbm, glowTexture } from './gfx.js';
import { firs, meadow } from './plants.js';
import { HALL, FLAT, SOUTH, key, toWorld, toCell } from './factory.js';
import { LOGS, TECHS } from './data.js';
import { buildAnnexes, setAnnex, annexSpot, flyDrones } from './annex.js';
import { ORE_TECH } from './data.js';
import { mend, weather } from './materials.js';

const HX = 24, HZ = 16, HY = 10.2;
export const ROOF_HOLES = [[-20, -16, -16, -12], [-12, -8, 0, 4], [8, 12, 4, 8], [12, 16, 4, 8], [0, 4, -4, 0]]; // x0,x1,z0,z1
export const SPOTS = {
  dock: new THREE.Vector3(-19, 1.3, -13), fuse: new THREE.Vector3(-22.9, 1.35, -5), trafo: new THREE.Vector3(29.9, 1.4, -5),
  lever: new THREE.Vector3(23.5, 1.5, -5), core: new THREE.Vector3(1, 1.6, -9), lab: new THREE.Vector3(18, 1.4, -15), board: new THREE.Vector3(12, 1.7, 15.8),
};
export const insideHall = (x, z, m = 0) => Math.abs(x) < HX + m && Math.abs(z) < HZ + m;

export function height(x, z) {
  const d = Math.hypot(Math.max(Math.abs(x) - FLAT.i * 2 - 1, 0), Math.max(Math.abs(z) - FLAT.j * 2 - 1, 0));
  if (d <= 0) return 0;
  const s = smooth(0, 70, d), n = fbm(x / 512 + 0.5, z / 512 + 0.5, 7, 4, 17), f = fbm(x / 512 + 0.5, z / 512 + 0.5, 40, 2, 3);
  const south = smooth(60, 190, z) * smooth(260, 60, Math.abs(x));
  const lookout = 17 * Math.exp(-((x + 60) ** 2 + (z + 92) ** 2) / 700) * smooth(0, 34, d); // hill with the radio mast
  return s * (n * 46 - 8 + f * 3) * (1 - south) - 22 * south + lookout;
}

const M4 = new THREE.Matrix4(), V3 = new THREE.Vector3();
// A lump of grey host rock with ore running through it in bands.
export const ORE_LOOK = { iron_ore: [0x6b5a52, 0x96563a], copper_ore: [0x6a665c, 0x3f8a6e], coal: [0x2b2a2a, 0x121316], crystal: [0x59626e, 0x3c79a8], quartz: [0x968c7a, 0xe0d4b8] };
export function rockGeo(variant, detail) {
  const g = new THREE.IcosahedronGeometry(0.5, detail), p = g.attributes.position, col = [], uv = [], s = variant * 3.7 + 1;
  const wave = (x, y, z) => Math.sin(x * 5.1 + s) * Math.sin(y * 6.3 + s * 2) * Math.sin(z * 4.7 + s * 3) + 0.5 * Math.sin(x * 11 + z * 9 + s) * Math.sin(y * 12 - s);
  for (let k = 0; k < p.count; k++) { // displaced by position only, so shared corners stay closed
    const x = p.getX(k), y = p.getY(k), z = p.getZ(k), d = 1 + wave(x, y, z) * 0.24, cut = Math.min(1, 0.4 / Math.max(0.01, Math.abs(x * Math.cos(s) + z * Math.sin(s)) * d)); // two flat broken faces
    p.setXYZ(k, x * d * cut * 1.15, y * d * 0.78, z * d * cut);
  }
  const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3();
  for (let k = 0; k < p.count; k += 3) { // veins come from the texture, projected along each face's main axis
    A.fromBufferAttribute(p, k); B.fromBufferAttribute(p, k + 1).sub(A); D.fromBufferAttribute(p, k + 2).sub(A); B.cross(D); const ax = Math.abs(B.x), ay = Math.abs(B.y), az = Math.abs(B.z), j = 0.88 + 0.24 * Math.abs(Math.sin(k * 12.9 + s));
    for (let q = k; q < k + 3; q++) { const [u, v] = ay > ax && ay > az ? [p.getX(q), p.getZ(q)] : ax > az ? [p.getZ(q), p.getY(q)] : [p.getX(q), p.getY(q)]; col.push(j, j, j); uv.push(u * 0.8 + s * 0.3, v * 0.8 + s * 0.7); }
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  const sum = new Map(), nn = g.attributes.normal, id = k => `${p.getX(k).toFixed(3)},${p.getY(k).toFixed(3)},${p.getZ(k).toFixed(3)}`; // blend flat and smooth normals: worn but still angular
  for (let k = 0; k < p.count; k++) { const t = sum.get(id(k)) || sum.set(id(k), new THREE.Vector3()).get(id(k)); t.x += nn.getX(k); t.y += nn.getY(k); t.z += nn.getZ(k); }
  for (let k = 0; k < p.count; k++) { const t = sum.get(id(k)), l = t.length() || 1; A.set(nn.getX(k) * 0.45 + t.x / l * 0.55, nn.getY(k) * 0.45 + t.y / l * 0.55, nn.getZ(k) * 0.45 + t.z / l * 0.55).normalize(); nn.setXYZ(k, A.x, A.y, A.z); }
  return g;
}
function gemGeo() { // cluster of six-sided crystals
  const g = new Geo();
  for (const [x, z, h, r, rx, rz] of [[0, 0, 1.1, 0.15, 0, 0.05], [0.2, 0.05, 0.7, 0.11, 0.1, -0.4], [-0.18, 0.1, 0.62, 0.1, 0.3, 0.42], [0.02, -0.2, 0.5, 0.09, -0.5, 0.1], [0.1, 0.2, 0.36, 0.07, 0.6, -0.1]]) {
    const q = new THREE.CylinderGeometry(r, r * 0.8, h, 6).translate(0, h / 2, 0), t = new THREE.ConeGeometry(r, r * 1.9, 6).translate(0, h + r * 0.95, 0); g.add(q, x, 0, z, 0xffffff, rx, 0, rz).add(t, x, 0, z, 0xffffff, rx, 0, rz);
  }
  return g.build();
}

export class World {
  constructor(scene, mats, factory, quality) {
    this.scene = scene; this.mats = mats; this.f = factory; this.quality = quality;
    this.hash = new Map(); this.cols = new Set(); this.animated = [];
    this.lit = 0; // 0 dark .. 1 hall lights on
    this.coreGlow = 0; this.city = 0;
    this.buildHall(); this.buildInterior(); this.buildYard(); buildAnnexes(this); for (const d of this.drones) d.need = ORE_TECH[d.ore]; this.buildTerrain(); this.buildCity(); this.buildLogs();
    this.buildGrass(); this.refreshMask();
  }

  // ---------- colliders (axis aligned boxes in a 4 m hash) ----------
  addCol(x0, x1, z0, z1, y0, y1, extra) {
    const c = { x0, x1, z0, z1, y0, y1, ...extra };
    this.cols.add(c);
    for (let i = Math.floor(x0 / 4); i <= Math.floor(x1 / 4); i++) for (let j = Math.floor(z0 / 4); j <= Math.floor(z1 / 4); j++) {
      const k = key(i, j); if (!this.hash.has(k)) this.hash.set(k, new Set()); this.hash.get(k).add(c);
    }
    return c;
  }
  lid(x, z) { return this.addCol(x, x + 4, z, z + 4, HY - 0.05, HY + 0.05); } // one roof tile
  delCol(c) { this.cols.delete(c); for (const s of this.hash.values()) s.delete(c); }
  near(x, z, r = 1) {
    const out = new Set();
    for (let i = Math.floor((x - r) / 4); i <= Math.floor((x + r) / 4); i++) for (let j = Math.floor((z - r) / 4); j <= Math.floor((z + r) / 4); j++) {
      const s = this.hash.get(key(i, j)); if (s) for (const c of s) out.add(c);
    }
    return out;
  }
  col(cx, cz, w, d, h, y0 = 0) { return this.addCol(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, y0, y0 + h); }
  block(x0, x1, z0, z1, free = false) { for (let i = toCell(x0 + 0.01); i <= toCell(x1 - 0.01); i++) for (let j = toCell(z0 + 0.01); j <= toCell(z1 - 0.01); j++) this.f.blocked[free ? 'delete' : 'add'](key(i, j)); }
  put(geo, mat, cast = true) { const m = geo.mesh(this.mats[mat] || mat, cast); this.scene.add(m); return m; }

  // ---------- hall ----------
  buildHall() {
    const brick = new Geo(), sheet = new Geo(), steel = new Geo(), glass = new Geo(), floor = new Geo(), panes = new Geo(), skylights = new Geo(), r = rng(4);
    this.patches = []; // roof holes: the hanging scraps and the new tile that replaces them
    const RUST = 0x7a4a34, STEEL = 0x55605f, WALL = 0xd8cfc4;
    floor.box(HX * 2 + 0.8, 0.3, HZ * 2 + 0.8, 0, -0.13, 0, 0xb9b4aa);
    // walls: openings are [from, to, height] along the wall axis
    const wall = (alongX, fixed, half, opens) => {
      const put = (g, len, h, a, y, col, t = 0.4) => alongX ? g.box(len, h, t, a, y, fixed, col) : g.box(t, h, len, fixed, y, a, col);
      let run = null;
      const close = end => { if (run !== null) { alongX ? this.addCol(run, end, fixed - 0.25, fixed + 0.25, 0, HY) : this.addCol(fixed - 0.25, fixed + 0.25, run, end, 0, HY); run = null; } };
      for (let a = -half; a < half; a += 2) {
        const o = opens.find(q => a >= q[0] && a < q[1]), m = a + 1;
        if (o) {
          close(a);
          put(sheet, 2, HY - o[2], m, (HY + o[2]) / 2, 0xffffff, 0.25); put(steel, 2, 0.35, m, o[2], RUST, 0.6);
          if (alongX) this.addCol(a, a + 2, fixed - 0.2, fixed + 0.2, o[2], HY); else this.addCol(fixed - 0.2, fixed + 0.2, a, a + 2, o[2], HY);
          continue;
        }
        if (run === null) run = a;
        put(brick, 2, 3.2, m, 1.6, WALL); put(steel, 2, 0.14, m, 3.27, 0x8b8578, 0.6);
        put(sheet, 2, HY - 7, m, (HY + 7) / 2, 0xffffff, 0.2);
        for (const y of [3.4, 4.6, 5.8, 6.95]) put(steel, 2, 0.07, m, y, STEEL, 0.1);
        for (const q of [0, 1]) {
          put(steel, 0.07, 3.6, a + q, 5.2, STEEL, 0.1);
          for (const y of [4, 5.2, 6.4]) put(r() < 0.62 ? glass : panes, 0.92, 1.12, a + q + 0.5, y, 0xffffff, 0.02);
        }
      }
      close(half);
      for (const o of opens) for (const e of [o[0], o[1]]) put(steel, 0.35, o[2], e, o[2] / 2, 0xb8521f, 0.65);
      for (let a = -half; a <= half; a += 8) if (!opens.some(q => a > q[0] && a < q[1])) put(steel, 0.4, HY, a, HY / 2, RUST, 0.75);
    };
    wall(true, HZ + 0.2, HX, [[-6, 6, 6]]);
    wall(true, -HZ - 0.2, HX, []);
    wall(false, HX + 0.2, HZ, [[-2, 0, 3.2]]);
    wall(false, -HX - 0.2, HZ, [[2, 6, 4.6]]);
    // roof tiles with holes and skylight strips
    for (let x = -HX; x < HX; x += 4) for (let z = -HZ; z < HZ; z += 4) {
      const hole = ROOF_HOLES.findIndex(h => h[0] === x && h[2] === z);
      if (hole >= 0) {
        const scrap = new Geo(); for (let k = 0; k < 3; k++) scrap.box(0.9 + r(), 0.05, 0.8 + r(), x + 0.4 + r() * 0.5 + (k % 2) * 2.6, HY - 0.25, z + 0.5 + r() * 3, 0xffffff, 0.5 - r(), r(), 0.5 - r());
        const tile = this.put(new Geo().box(4, 0.1, 4, x + 2, HY, z + 2, 0xffffff), 'hallSheet'); tile.visible = false; this.patches[hole] = { scrap: this.put(scrap, 'hallSheet'), tile };
        continue;
      }
      this.lid(x, z); // skylights are shut too, only the holes let the robot through
      if (z === -8 || z === 4) {
        for (let q = 0; q < 4; q++) { steel.box(0.06, 0.1, 4, x + q, HY, z + 2, STEEL); (r() < 0.75 ? glass : skylights).box(0.94, 0.02, 4, x + q + 0.5, HY, z + 2, 0xffffff); }
        steel.box(4, 0.1, 0.08, x + 2, HY, z, STEEL); steel.box(4, 0.1, 0.08, x + 2, HY, z + 4, STEEL);
      } else sheet.box(4, 0.1, 4, x + 2, HY, z + 2, 0xffffff);
    }
    // columns sit on cell corners so they never block a cell
    const cols = [];
    for (const x of [-16, -8, 0, 8, 16]) {
      for (const z of [-6, 6]) if (!(x === 0 && z === -6)) cols.push([x, z]);
      steel.box(0.25, 0.25, HZ * 2, x, 9.95, 0, RUST); steel.box(0.2, 0.2, HZ * 2, x, 8.7, 0, RUST); this.addCol(x - 0.12, x + 0.12, -HZ, HZ, 8.6, 10.07);
      for (let z = -HZ; z < HZ; z += 2) steel.box(0.09, 1.75, 0.09, x, 9.3, z + 1, RUST, (z / 2) % 2 ? 0.95 : -0.95);
    }
    for (const [x, z] of cols) {
      steel.box(0.1, 9, 0.38, x - 0.14, 4.5, z, STEEL).box(0.1, 9, 0.38, x + 0.14, 4.5, z, STEEL).box(0.28, 9, 0.08, x, 4.5, z, STEEL).box(0.6, 0.06, 0.6, x, 0.05, z, RUST);
      for (let k = 0; k < 4; k++) steel.box(0.42, 0.18, 0.42, x, 0.3 + k * 0.36, z, k % 2 ? 0x1d1c1a : 0xd9a21b);
      this.col(x, z, 0.42, 0.42, 9);
    }
    for (const z of [-HZ + 0.4, HZ - 0.4]) steel.box(HX * 2, 0.4, 0.3, 0, 7.4, z, STEEL);
    // gantry crane and hanging hook
    this.crane = this.put(new Geo().box(0.7, 0.8, HZ * 2 - 0.8, 0, 7.9, 0, 0xb8521f), 'hallSteel');
    this.trolley = this.put(new Geo().box(1.6, 0.7, 1.6, 0, 7.4, 0, 0x3b4346).cyl(0.03, 0.03, 3, 0, 5.6, 0, 0x222222, 6).box(0.35, 0.5, 0.25, 0, 4, 0, 0xb8521f), 'hallSteel'); this.craneT = 0;
    // pipes along the north wall
    for (const [y, rad, c] of [[6.6, 0.22, 0x8a4c33], [6.05, 0.14, 0x4f6a63], [5.7, 0.1, 0x8b8578]]) steel.cyl(rad, rad, HX * 2 - 1, 0, y, -HZ + 0.5, c, 10, 0, Math.PI / 2);
    // lightning rod above the dock
    steel.cyl(0.05, 0.09, 6, -20.4, HY + 3, -15.4, 0x9a8f7c, 8); steel.cyl(0.04, 0.04, 8.4, -20.4, 6, -15.4, 0xb4632c, 6);
    this.put(floor, 'concrete', false).renderOrder = 2; // big surfaces late: what stands in front saves their pixels
    this.put(brick, 'hallBrick'); this.put(sheet, 'hallSheet'); this.put(steel, 'hallSteel'); this.put(glass, 'glass', false);
    this.newPanes = [panes, skylights].map(g => { const m = this.put(g, 'glass', false); m.visible = false; return m; });
    // painted markings
    const mark = new Geo();
    for (const s of [-1, 1]) { mark.box(0.12, 0.004, 30, s * 6.2, 0.024, 1, 0xd0a030); }
    for (let k = 0; k < 24; k++) mark.box(0.25, 0.004, 0.9, -5.8 + k * 0.5, 0.024, 15.2, k % 2 ? 0x23211d : 0xd0a030, 0, 0.5);
    this.put(mark, 'marks', false);
    // pendant lamps
    this.lampMat = new THREE.MeshStandardMaterial({ color: 0x3a372f, emissive: 0xffd9a0, emissiveIntensity: 0 });
    const shade = new Geo(), bulb = new Geo(); this.hallLights = [];
    for (const x of [-18, -6, 6, 18]) for (const z of [-9, 9]) {
      shade.cyl(0.02, 0.02, 1.4, x, 8, z, 0x222222, 5).cyl(0.12, 0.62, 0.35, x, 7.2, z, 0x3f5a50, 18); bulb.cyl(0.42, 0.42, 0.05, x, 7.03, z, 0xffffff, 18);
    }
    this.put(shade, 'painted', false);
    const b = new THREE.Mesh(bulb.build(), this.lampMat); this.scene.add(b);
    for (const x of this.quality > 1 ? [-16, 0, 16] : [-12, 12]) for (const z of this.quality ? [-8, 8] : [0]) { const l = new THREE.PointLight(0xffd3a0, 0, 30, 1.6); l.position.set(x, 6.6, z); this.scene.add(l); this.hallLights.push(l); }
    // sign above the gate
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 160;
    const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 160); c.font = '700 118px Bahnschrift, "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.fillStyle = '#fff'; c.fillText('KERNWERK 9', 512, 122);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    this.signMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffa040, emissiveIntensity: 0, roughness: 0.8 });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(11, 1.7, 0.2), this.signMat); sign.position.set(0, 8.4, HZ + 0.55); this.scene.add(sign);
  }

  // ---------- restoration ----------
  setRepair(id, v) { // v: 0 ruined .. 1 restored
    if (this.annex[id]) return setAnnex(this, id, v);
    const some = (m, n) => { const c = m.geometry.attributes.position.count, one = c / m.geometry.userData.boxes; m.visible = n > 0; m.geometry.setDrawRange(0, Math.round(m.geometry.userData.boxes * n) * one); };
    if (mend[id]) mend[id].value = v;
    if (id === 'roof') {
      this.patches.forEach((p, k) => { const shut = v * 1.02 >= (k + 1) / this.patches.length, h = ROOF_HOLES[k]; p.tile.visible = shut; p.scrap.visible = !shut; if (shut && !p.col) p.col = this.lid(h[0], h[2]); else if (!shut && p.col) { this.delCol(p.col); p.col = null; } if (shut) weather.holes.value[k].set(999, 999, 999, 999); else weather.holes.value[k].set(...h); });
      some(this.newPanes[1], v); weather.dry.value = v;
    }
    if (id === 'windows') some(this.newPanes[0], v);
    if (id === 'light') this.bright = v;
    if (id === 'crane') this.craneOn = v >= 1;
    if (id === 'crane' && !v) this.craneT = 0;
  }
  // where sparks fly while a job is at v
  repairSpot(id, v) {
    if (this.annex[id]) return annexSpot(this, id, v);
    const r = Math.random, x = lerp(-HX, HX, v), side = r() < 0.5 ? -1 : 1;
    if (id === 'roof') { const h = ROOF_HOLES[Math.min(4, Math.floor(v * 5))]; return [h[0] + r() * 4, HY - 0.2, h[2] + r() * 4]; }
    if (id === 'windows') return [x, 3.6 + r() * 3.2, side * (HZ - 0.1)];
    if (id === 'floor') return [x, 0.1, (r() - 0.5) * 2 * HZ];
    if (id === 'walls') return [x, r() * 9, side * (HZ - 0.3)];
    if (id === 'light') return [[-18, -6, 6, 18][Math.min(3, Math.floor(v * 4))], 7, side * 9];
    return [this.crane.position.x + r() - 0.5, 7.6, this.trolley.position.z + r() - 0.5];
  }

  crate(g, x, z, s = 1.4, h = 0.9, y = 0, ry = 0) {
    g.box(s, h, s, x, y + h / 2, z, 0x6b5a3a, 0, ry);
    for (const q of [-1, 1]) g.box(s * 1.03, 0.09, 0.1, x + Math.sin(ry) * q * s * 0.42, y + h * 0.99, z + Math.cos(ry) * q * s * 0.42, 0x3d3424, 0, ry);
    this.col(x, z, s, s, h, y);
  }

  // ---------- fixed installations ----------
  buildInterior() {
    const g = new Geo(), M = 'painted';
    // dock
    g.cyl(1, 1.05, 0.14, -19, 0.07, -13, 0x4a5254, 24).box(1.5, 2.7, 0.35, -19, 1.35, -13.85, 0x51605c).box(1.7, 0.3, 0.6, -19, 2.75, -13.7, 0xb8521f);
    for (const s of [-1, 1]) g.box(0.14, 0.14, 1, -19 + s * 0.85, 1.5, -13.4, 0x8a4c33).cyl(0.08, 0.08, 2.6, -19 + s * 0.6, 1.3, -14.1, 0xb4632c, 8);
    g.cyl(0.05, 0.05, 2, -19.9, 2.4, -14.7, 0xb4632c, 6, 0.5, 0.6);
    this.block(-20, -18, -16, -12); this.col(-19, -13.9, 1.7, 0.5, 3);
    this.dockMat = new THREE.MeshStandardMaterial({ color: 0x112018, emissive: 0x58ffb0, emissiveIntensity: 0.6 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.05, 8, 40), this.dockMat); ring.rotation.x = Math.PI / 2; ring.position.set(-19, 0.17, -13); this.scene.add(ring);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.05), this.dockMat); strip.position.set(-19, 2.2, -13.65); this.scene.add(strip);
    this.dockLight = new THREE.PointLight(0x58ffb0, 2, 7, 1.8); this.dockLight.position.set(-19, 1.6, -12.6); this.scene.add(this.dockLight);
    // shelves
    for (const z of [-5, -1]) {
      for (const y of [0.3, 1.15, 2]) g.box(0.8, 0.06, 1.9, -23.3, y, z, 0x5c5f58);
      for (const [a, b] of [[-0.35, -0.9], [0.35, -0.9], [-0.35, 0.9], [0.35, 0.9]]) g.box(0.07, 2.4, 0.07, -23.3 + a, 1.2, z + b, 0x7a4a34);
      this.col(-23.3, z, 0.9, 1.9, 2.4); this.block(-24, -22, z - 1, z + 1);
      const r = rng(z + 20);
      for (let k = 0; k < 7; k++) { const y = [0.33, 1.18, 2.03][k % 3], h = 0.15 + r() * 0.3, zz = z - 0.75 + r() * 1.5; if (z === -5 && y > 1 && y < 2 && Math.abs(zz - z) < 0.45) continue; g.box(0.3 + r() * 0.2, h, 0.2 + r() * 0.2, -23.3, y + h / 2, zz, [0x5a6f68, 0x8a5a33, 0x44484a][k % 3], 0, r()); }
    }
    this.fuse = new Geo().cyl(0.09, 0.09, 0.34, 0, 0, 0, 0xe8e2d0, 14, 0, Math.PI / 2).cyl(0.1, 0.1, 0.08, -0.17, 0, 0, 0xb8521f, 14, 0, Math.PI / 2).cyl(0.1, 0.1, 0.08, 0.17, 0, 0, 0xb8521f, 14, 0, Math.PI / 2).mesh(this.mats.painted);
    this.fuse.position.copy(SPOTS.fuse).setY(1.29); this.fuse.rotation.y = 1.2; this.scene.add(this.fuse);
    // main switch
    g.box(0.35, 1.9, 1.5, 23.75, 1.35, -5, 0x4f5f5a).box(0.1, 1.6, 1.2, 23.55, 1.4, -5, 0x2b3130).box(0.12, 0.25, 0.5, 23.5, 2.5, -5, 0xb8521f);
    this.col(23.75, -5, 0.5, 1.6, 2.4); this.block(22, 24, -6, -4);
    this.lever = new Geo().box(0.08, 0.9, 0.08, 0, 0.45, 0, 0x9a9a92).box(0.12, 0.16, 0.42, 0, 0.9, 0, 0xb3331f).mesh(this.mats.painted);
    this.lever.position.set(23.42, 1.35, -5); this.lever.rotation.z = 0.5; this.scene.add(this.lever); this.leverOn = 0;
    // lab desk
    g.box(3.4, 0.08, 1.1, 18, 1.03, -15, 0x6b6459).box(0.1, 1, 1, 16.4, 0.5, -15, 0x4a5254).box(0.1, 1, 1, 19.6, 0.5, -15, 0x4a5254).box(1.5, 0.95, 0.35, 18, 1.75, -15.35, 0x3f4a47).box(1.2, 0.06, 0.4, 18, 1.1, -14.75, 0x22282a).box(0.6, 1.4, 0.7, 16.4, 1.8, -15.3, 0x51605c);
    this.col(18, -15, 3.6, 1.2, 2.2); this.block(16, 20, -16, -14);
    const cv = this.screenCanvas = document.createElement('canvas'); cv.width = 256; cv.height = 160;
    this.screenTex = new THREE.CanvasTexture(cv); this.screenTex.colorSpace = THREE.SRGBColorSpace;
    this.screenMat = new THREE.MeshBasicMaterial({ map: this.screenTex, color: 0x000000 });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.8), this.screenMat); scr.position.set(18, 1.76, -15.16); this.scene.add(scr);
    const x = cv.getContext('2d'); x.fillStyle = '#04120c'; x.fillRect(0, 0, 256, 160); x.fillStyle = '#7dffbe'; x.font = '18px Consolas, monospace';
    ['FORSCHUNGSPULT', '--------------', `> PLÄNE: ${Object.keys(TECHS).length}`, '> BEREIT _'].forEach((t, k) => x.fillText(t, 16, 34 + k * 28)); this.screenTex.needsUpdate = true;
    // blueprint of the hall next to the gate: this is where the restoration starts
    g.box(2.1, 1.35, 0.07, 12, 1.7, 15.94, 0x6b5a3a);
    const bp = document.createElement('canvas'); bp.width = 512; bp.height = 320; const q = bp.getContext('2d'); q.fillStyle = '#1d3f5e'; q.fillRect(0, 0, 512, 320); q.strokeStyle = 'rgba(200,225,240,.18)'; for (let k = 0; k < 512; k += 20) { q.strokeRect(k, -1, 20, 330); q.strokeRect(-1, k, 520, 20); }
    q.strokeStyle = '#d8e8f2'; q.lineWidth = 3; q.strokeRect(56, 130, 400, 120); q.beginPath(); for (let k = 0; k <= 5; k++) { q.moveTo(56 + k * 80, 130); q.lineTo(56 + k * 80, 250); } q.moveTo(56, 205); q.lineTo(456, 205); q.moveTo(40, 130); q.lineTo(472, 130); q.stroke(); q.strokeRect(206, 185, 100, 65); q.strokeRect(80, 60, 20, 70); q.strokeRect(116, 76, 18, 54);
    q.fillStyle = '#d8e8f2'; q.font = '700 30px Bahnschrift, "Arial Narrow", sans-serif'; q.fillText('KERNWERK 9', 170, 50); q.font = '20px Bahnschrift, "Arial Narrow", sans-serif'; q.fillText('BAUPLAN: INSTANDSETZUNG UND ANBAU', 86, 290);
    const bt = new THREE.CanvasTexture(bp); bt.colorSpace = THREE.SRGBColorSpace; this.boardMat = new THREE.MeshStandardMaterial({ map: bt, emissiveMap: bt, emissive: 0xffffff, emissiveIntensity: 0.03, roughness: 0.9 });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.18), this.boardMat); board.position.set(12, 1.7, 15.89); board.rotation.y = Math.PI; this.scene.add(board);
    // clutter, all on blocked cells along the walls
    const clutter = [[-15, -15], [-13, -15], [21, 13], [23, 13], [23, 11], [-23, 13], [-23, 11], [-21, 13], [9, 15], [-9, 15], [-7, -15], [23, -13]];
    const r = rng(9);
    clutter.forEach(([cx, cz], n) => {
      this.block(cx - 1, cx + 1, cz - 1, cz + 1);
      if (n === 0) return this.crate(g, cx, cz);
      if (n % 3 === 0) for (const [a, b] of [[-0.4, -0.4], [0.45, -0.3], [0, 0.45]]) { const c = [0x8a3b24, 0x3d5a66, 0xa8562a][(n + (a > 0 ? 1 : 0)) % 3]; g.cyl(0.36, 0.36, 1.05, cx + a, 0.53, cz + b, c, 16).cyl(0.375, 0.375, 0.05, cx + a, 0.7, cz + b, c, 16).cyl(0.375, 0.375, 0.05, cx + a, 0.35, cz + b, c, 16); } else { this.crate(g, cx, cz, 1.3, 1.1, 0, r() * 0.3); if (n % 2) this.crate(g, cx + 0.1, cz, 0.8, 0.7, 1.1, r()); return; }
      this.col(cx, cz, 1.6, 1.6, 1.05);
    });
    // scrapped sister unit slumped against the wall
    g.box(0.6, 0.7, 0.4, -9, 0.55, -15.4, 0x8a7a4a, -0.25).box(0.36, 0.3, 0.34, -9, 1.05, -15.2, 0x6c6a5e, 0.5, 0.3).cyl(0.07, 0.07, 0.8, -9.4, 0.4, -15, 0x44484a, 8, 1.1, 0.2).cyl(0.08, 0.08, 0.9, -8.8, 0.12, -14.7, 0x44484a, 8, 1.5).cyl(0.08, 0.08, 0.9, -9.2, 0.12, -14.7, 0x44484a, 8, 1.5);
    this.block(-10, -8, -16, -14); this.col(-9, -15.3, 1, 0.8, 1.1);
    // the core
    const cx = 1, cz = -9;
    g.box(5.9, 0.5, 5.9, cx, 0.25, cz, 0x4a5254).cyl(2.1, 2.5, 0.7, cx, 0.85, cz, 0x59655f, 28).cyl(1.6, 1.9, 0.5, cx, 1.4, cz, 0xb8521f, 28).cyl(1.9, 1.5, 0.9, cx, 6.1, cz, 0x59655f, 28).cyl(0.7, 0.9, 3.4, cx, 8.2, cz, 0x4a5254, 18);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + 0.39; g.cyl(0.09, 0.09, 4.4, cx + Math.cos(a) * 1.55, 3.8, cz + Math.sin(a) * 1.55, 0x8a4c33, 8); }
    for (let k = 0; k < 4; k++) for (const o of [-2, 0, 2]) {
      const a = k * Math.PI / 2, sx = Math.sin(a), sz = Math.cos(a), px = cx + sx * 2.75 + sz * o, pz = cz + sz * 2.75 - sx * o;
      g.box(1.2, 0.5, 0.42, px, 0.62, pz, 0xb8521f, 0, a).box(0.95, 0.3, 0.46, px, 0.58, pz, 0x0d0e0e, 0, a);
    }
    this.col(cx, cz, 5.9, 5.9, 0.95); this.col(cx, cz, 3.6, 3.6, 10);
    for (let i = -1; i <= 1; i++) for (let j = -6; j <= -4; j++) this.f.core.add(key(i, j));
    this.coreMat = new THREE.MeshStandardMaterial({ color: 0x0b1614, emissive: 0x4fffd0, emissiveIntensity: 0, roughness: 0.3 });
    this.coreCol = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 4.1, 24), this.coreMat); this.coreCol.position.set(cx, 3.7, cz); this.scene.add(this.coreCol);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 4.1, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x9fd8cc, transparent: true, opacity: 0.16, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide })); tube.position.copy(this.coreCol.position); this.scene.add(tube);
    this.rings = [2.5, 3.7, 4.9].map(y => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.07, 8, 36), this.coreMat); m.position.set(cx, y, cz); m.rotation.x = Math.PI / 2; this.scene.add(m); return m; });
    this.coreLight = new THREE.PointLight(0x4fffd0, 0, 24, 1.6); this.coreLight.position.set(cx, 3.6, cz + 2.4); this.scene.add(this.coreLight);
    this.coreSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x4fffd0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); this.coreSprite.scale.set(9, 11, 1); this.coreSprite.position.set(cx, 3.8, cz); this.scene.add(this.coreSprite);
    this.put(g, M);
  }

  // ---------- yard ----------
  buildYard() {
    const g = new Geo(), b = new Geo(), s = new Geo(), con = new Geo();
    // transformer station
    con.box(6, 0.2, 6, 33, 0.02, -5, 0xa9a498); this.block(28, 36, -8, -2);
    g.box(2.2, 2.2, 1.6, 33, 1.2, -5, 0x5a6f68); for (let k = 0; k < 7; k++) g.box(0.08, 1.7, 2.3, 32.1 + k * 0.3, 1.15, -5, 0x4f625c);
    for (const o of [-0.6, 0, 0.6]) { for (let k = 0; k < 4; k++) g.cyl(0.13, 0.16, 0.1, 33 + o, 2.4 + k * 0.17, -5, 0x7d3b22, 12); g.cyl(0.03, 0.03, 1, 33 + o, 2.7, -5, 0xb4632c, 6); }
    g.box(0.45, 1.3, 0.9, 30.2, 1.35, -5, 0xb8521f).box(0.12, 1.4, 0.12, 30.2, 0.4, -5, 0x44484a).box(0.06, 0.9, 0.6, 29.96, 1.4, -5, 0x22282a);
    this.col(33, -5, 2.4, 2.4, 3); this.col(30.2, -5, 0.6, 1, 2.1);
    for (const [x, z] of [[30, -8], [33, -8], [36, -8], [36, -5], [36, -2], [33, -2]]) g.box(0.08, 2, 0.08, x, 1, z, 0x7a4a34);
    for (const [x, z, w, d] of [[33, -8, 6, 0.03], [36, -5, 0.03, 6], [34.5, -2, 3, 0.03]]) { for (const y of [0.5, 1, 1.5, 1.95]) g.box(w, 0.03, d, x, y, z, 0x8b8578); this.col(x, z, Math.max(w, 0.1), Math.max(d, 0.1), 2); }
    this.trafoLamp = new THREE.MeshBasicMaterial({ color: 0xff2a10 }); const tl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), this.trafoLamp); tl.position.set(29.95, 1.98, -5); this.scene.add(tl);
    // pylons and lines
    const py = [[34, -5, 3.4], [64, -15, 15], [104, -32, 15], [160, -52, 15], [230, -70, 15]].map(([x, z, h]) => ({ x, z, h, y: height(x, z) }));
    for (const p of py.slice(1)) {
      for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(0.13, p.h * 1.01, 0.13, p.x + a * 0.75, p.y + p.h / 2, p.z + c * 0.75, 0x5c5f58, -c * 0.075, 0, a * 0.075);
      for (let k = 0; k < 6; k++) { const w = 2.4 - k * 0.3; g.box(w, 0.08, w, p.x, p.y + 1.5 + k * 2.3, p.z, 0x5c5f58); }
      g.box(0.25, 0.25, 6.5, p.x, p.y + p.h - 1, p.z, 0x5c5f58); this.col(p.x, p.z, 2.4, 2.4, p.h, p.y); this.block(p.x - 2, p.x + 2, p.z - 2, p.z + 2);
    }
    const lines = [];
    for (let k = 0; k < py.length - 1; k++) for (const o of [-2.8, 0, 2.8]) {
      const a = py[k], c = py[k + 1], oa = k ? o : o * 0.2;
      for (let q = 0; q < 14; q++) for (const t of [q / 14, (q + 1) / 14]) lines.push(lerp(a.x, c.x, t), lerp(a.y + a.h - (k ? 1.2 : 0.2), c.y + c.h - 1.2, t) - Math.sin(t * Math.PI) * 2.4, lerp(a.z + oa, c.z + o, t));
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)); this.scene.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x15181a })));
    // chimneys, silos, water tower
    for (const [x, z, h] of [[-31, -21, 30], [-24.9, -21, 24]]) { b.cyl(1.2, 1.9, h, x, h / 2, z, 0xd8cfc4, 22); g.cyl(1.35, 1.35, 0.5, x, h, z, 0x3b3b38, 22); this.col(x, z, 3.4, 3.4, h); this.block(x - 2, x + 2, z - 2, z + 2); }
    for (const x of [-37, -43]) { s.cyl(2.3, 2.3, 9, x, 5, -17, 0xffffff, 24); s.cyl(0.3, 2.35, 1.4, x, 10.2, -17, 0xffffff, 24); this.col(x, -17, 4.4, 4.4, 10); this.block(x - 3, x + 3, -20, -14); }
    for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(0.25, 10, 0.25, 41 + a * 1.9, 5, 15 + c * 1.9, 0x7a4a34); s.cyl(2.9, 2.9, 4, 41, 12, 15, 0xffffff, 24); s.cyl(0.2, 3.1, 1.6, 41, 14.8, 15, 0xffffff, 24); g.cyl(0.2, 0.2, 10, 41, 5, 15, 0x4a5254, 8);
    for (let y = 2; y < 10; y += 3) g.box(4, 0.12, 0.12, 41, y, 13.1, 0x7a4a34).box(4, 0.12, 0.12, 41, y, 16.9, 0x7a4a34); this.block(38, 44, 12, 18); this.col(41, 15, 4.2, 4.2, 14);
    // containers and a truck wreck
    for (const [x, z, w, d, c, y] of [[15, 49, 6, 2.4, 0x7d3b22, 0], [15, 49, 6, 2.4, 0x3d5a66, 2.5], [-29, 27, 2.4, 6, 0x4f625c, 0], [47, 29, 6, 2.4, 0xa8562a, 0]]) {
      g.box(w, 2.5, d, x, y + 1.27, z, c); const n = Math.round(Math.max(w, d) / 0.4);
      for (let k = 0; k < n; k++) { const o = -Math.max(w, d) / 2 + 0.2 + k * 0.4; w > d ? g.box(0.14, 2.2, d + 0.08, x + o, y + 1.27, z, c) : g.box(w + 0.08, 2.2, 0.14, x, y + 1.27, z + o, c); }
      this.col(x, z, w, d, 2.5, y); this.block(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
    }
    g.box(2.2, 1.7, 1.8, 8, 1.5, 28, 0x3d5a66).box(1.8, 0.7, 0.1, 8, 1.8, 27.08, 0x15181a).box(2.2, 0.35, 6.5, 8, 0.75, 30.5, 0x44403a).box(2.3, 0.9, 4, 8, 1.35, 31.6, 0x6b5a3a);
    for (const [x, z] of [[7, 28.2], [9, 28.2], [7, 32.4], [9, 32.4]]) g.cyl(0.5, 0.5, 0.35, x, 0.45, z, 0x1b1b1a, 16, 0, Math.PI / 2);
    this.col(8, 30.4, 2.4, 6.8, 1.9); this.block(6, 10, 26, 34);
    // crates that carry the tapes
    for (const [x, z] of [[33, -9], [-35, 13], [-13, 33], [41, -25]]) { this.crate(g, x, z); this.block(x - 1, x + 1, z - 1, z + 1); }
    // fence and gate arch
    for (let x = -66; x <= 66; x += 4) for (const z of [-58, 58]) if (Math.abs(x) > 6 && Math.sin(x * 1.7 + z) > -0.75) { g.box(0.09, 2.2, 0.09, x, 1.1, z, 0x7a4a34, 0, 0, Math.sin(x * 3.1) * 0.08); if (Math.sin(x * 2.9) > -0.6) for (const y of [0.6, 1.2, 1.8]) g.box(4, 0.03, 0.03, x + 2, y, z, 0x8b8578); }
    for (const x of [-5, 5]) { b.box(1.1, 5.4, 1.1, x, 2.7, 58, 0xd8cfc4); this.col(x, 58, 1.1, 1.1, 5.4); } g.box(11, 0.7, 0.3, 0, 5.6, 58, 0xb8521f); this.block(-6, 6, 57, 60);
    // radio mast on the north-western hill
    const mx = -60, mz = -88, my = height(mx, mz) - 0.4;
    for (const [a, c] of [[-1, -1], [1, -1], [0, 1]]) g.box(0.12, 26, 0.12, mx + a * 0.6, my + 13, mz + c * 0.6, 0xa33a22, -c * 0.02, 0, a * 0.02);
    for (let y = 1; y < 26; y += 1.6) g.box(1.2, 0.07, 1.2, mx, my + y, mz, 0xb9b4aa, 0, y); this.col(mx, mz, 1.6, 1.6, 26, my);
    this.mastLamp = new THREE.MeshBasicMaterial({ color: 0x200400 }); const ml = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), this.mastLamp); ml.position.set(mx, my + 26.3, mz); this.scene.add(ml);
    this.put(g, 'painted'); this.put(b, 'brick'); this.put(s, 'sheet'); this.put(con, 'concrete', false);
  }

  // ---------- terrain, ore, trees ----------
  groundColor(x, z, out) {
    const n = fbm(x / 128 + 1, z / 128 + 1, 8, 4, 33), n2 = fbm(x / 128 + 1, z / 128 + 1, 24, 3, 7);
    const h = height(x, z), slope = Math.hypot(height(x + 1, z) - h, height(x, z + 1) - h);
    const grass = [0.19 + n2 * 0.08, 0.2 + n * 0.11, 0.075], dirt = [0.27, 0.205, 0.14], rock = [0.27, 0.26, 0.25], road = [0.17, 0.165, 0.16];
    let d = smooth(0.5, 0.64, n + n2 * 0.12);
    d = Math.max(d, smooth(9, 0, Math.max(Math.abs(x) - HX, Math.abs(z) - HZ)) * 0.9);
    const o = this.f.ore.get(key(toCell(x), toCell(z))); this.green = clamp((1 - d) * (1 - smooth(0.4, 0.7, slope)) + 0.12, 0, 1);
    for (let k = 0; k < 3; k++) {
      let v = lerp(grass[k], dirt[k], d); v = lerp(v, rock[k], smooth(0.45, 0.8, slope));
      v = lerp(v, road[k], smooth(5, 3.6, Math.abs(x + Math.sin(z * 0.05) * 1.2)) * smooth(14, 18, z) * (0.6 + n2 * 0.4));
      if (o) v = lerp(v, { iron_ore: [0.2, 0.115, 0.08], copper_ore: [0.1, 0.25, 0.19], coal: [0.03, 0.03, 0.035], crystal: [0.12, 0.2, 0.26], quartz: [0.42, 0.37, 0.27] }[o][k], 0.75);
      out[k] = v;
    }
    return out;
  }
  buildTerrain() {
    this.slabs = [];
    const S = 600, N = 200, g = new THREE.PlaneGeometry(S, S, N, N).rotateX(-Math.PI / 2), p = g.attributes.position;
    const col = new Float32Array(p.count * 3), uv = g.attributes.uv, c = [0, 0, 0], F = new Float32Array(p.count * 4);
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), z = p.getZ(k); p.setY(k, height(x, z)); this.groundColor(x, z, c); col.set(c.map(v => v * 1.7), k * 3); uv.setXY(k, x / 4, z / 4); F.set([p.getY(k), 0, 0, this.green], k * 4);
    }
    this.field = new THREE.DataTexture(Uint16Array.from(F, THREE.DataUtils.toHalfFloat), N + 1, N + 1, THREE.RGBAFormat, THREE.HalfFloatType); this.field.magFilter = this.field.minFilter = THREE.LinearFilter; this.field.needsUpdate = true; // height and grass density for the meadow
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.mats.ground); m.renderOrder = 4; m.receiveShadow = true; this.scene.add(m);

    // ore rocks; the hall vein breaks through the floor, so give it a dirt patch
    const r = rng(77), dirt = new Geo(), o = new THREE.Object3D(); this.rocks = new Map();
    const place = (im, n, k, x, y, z, rx, ry, rz, s) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(n, o.matrix); if (!this.rocks.has(k)) this.rocks.set(k, { list: [], wear: 0 }); this.rocks.get(k).list.push({ im, n, m: o.matrix.clone(), big: s > 0.75 }); };
    for (const ore of ['iron_ore', 'copper_ore', 'coal', 'crystal', 'quartz']) {
      const cells = [...this.f.ore].filter(q => q[1] === ore), glow = ore === 'crystal', N = cells.length;
      const kinds = [0, 1, 2].map(v => { const im = new THREE.InstancedMesh(rockGeo(v, this.quality ? 2 : 1), this.mats.ores[ore], N * 3); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.count = 0; this.scene.add(im); return im; });
      const add = (k, x, z, s, sink) => { const im = kinds[Math.floor(r() * 3)]; if (im.count < N * 3) place(im, im.count++, k, x, s * sink, z, (r() - 0.5) * 0.5, r() * 6.3, (r() - 0.5) * 0.5, s); };
      let gems = null, gn = 0;
      if (glow) { this.crystalMat = new THREE.MeshStandardMaterial({ color: 0x4aa8e8, emissive: 0x1478e0, emissiveIntensity: 1, roughness: 0.12, metalness: 0.1, flatShading: true }); gems = new THREE.InstancedMesh(gemGeo(), this.crystalMat, N * 2); gems.castShadow = true; gems.frustumCulled = false; this.scene.add(gems); }
      for (const [k] of cells) {
        const i = Math.floor(k / 1024) - 512, j = (k % 1024) - 512, x = toWorld(i), z = toWorld(j);
        if (insideHall(x, z)) { // broken slabs around the hole in the floor
          dirt.cyl(1.35, 1.6, 0.06, x, 0.02, z, 0x4a3529, 9);
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!this.f.ore.has(key(i + di, j + dj))) this.slabs.push([x + di * 1.25 + (r() - 0.5) * 0.7, z + dj * 1.25 + (r() - 0.5) * 0.7, r()]);
        }
        // one half-buried boulder, a few lumps and gravel
        add(k, x + (r() - 0.5) * 0.5, z + (r() - 0.5) * 0.5, 0.8 + r() * 0.55, 0.12);
        for (let q = 0; q < 5; q++) { const a = r() * 6.3, d = 0.6 + r() * 0.55; add(k, x + Math.cos(a) * d, z + Math.sin(a) * d, q < 2 ? 0.3 + r() * 0.25 : 0.1 + r() * 0.13, 0.22); }
        if (gems) for (let q = 0; q < 2; q++) place(gems, gn++, k, x + (r() - 0.5) * 1.1, 0.1, z + (r() - 0.5) * 1.1, (r() - 0.5) * 0.4, r() * 6, (r() - 0.5) * 0.4, 0.55 + r() * 0.75);
      }
    }
    const slab = new Geo(); for (const [x, z, q] of this.slabs) slab.box(0.7 + q * 0.7, 0.13, 0.6 + q * 0.4, x, 0.08 + q * 0.06, z, 0xb9b4aa, (q - 0.5) * 0.6, q * 6, (0.5 - q) * 0.5);
    this.put(slab, 'concrete');
    this.put(dirt, 'ground', false);

    // trees: firs and dead trunks on the hills
    const dead = new Geo().cyl(0.07, 0.24, 5, 0, 2.5, 0, 0x5c5246, 7); for (let k = 0; k < 7; k++) dead.cyl(0.02, 0.06, 1.7, Math.sin(k * 2.2) * 0.6, 2.4 + k * 0.4, Math.cos(k * 2.2) * 0.6, 0x5c5246, 5, Math.cos(k * 2.2) * 0.9, -Math.sin(k * 2.2) * 0.9);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), spots = [[], []];
    for (let k = 0; k < 2600 && spots[0].length < 520; k++) {
      const x = (r() - 0.5) * 360, z = (r() - 0.5) * 340, y = height(x, z);
      if ((Math.abs(x) < 72 && Math.abs(z) < 64) || (Math.abs(x) < 12 && z > 0) || Math.hypot(x + 60, z + 88) < 26 || fbm(x / 512 + 0.5, z / 512 + 0.5, 20, 2, 55) < 0.45) continue;
      spots[r() < 0.14 ? 1 : 0].push([x, y - 0.2, z, 0.75 + r() * 0.8]);
    }
    [null, dead].forEach((t, n) => {
      const im = n ? new THREE.InstancedMesh(t.build(), mat, spots[n].length) : firs(this.quality, spots[0].length), o = new THREE.Object3D();
      spots[n].forEach(([x, y, z, s], k) => { o.position.set(x, y, z); o.rotation.y = x; o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(k, o.matrix); if (!n) im.setColorAt(k, new THREE.Color().setHSL(0.24 + (k * 0.37 % 1) * 0.07, 0.18, 0.72 + (k * 0.61 % 1) * 0.26)); if (Math.abs(x) < 125 && Math.abs(z) < 125) this.col(x, z, 0.5, 0.5, 5, y); });
      im.castShadow = this.quality > 1; im.frustumCulled = false; this.scene.add(im);
    });
  }

  buildGrass() {
    this.mask = new Uint8Array(128 * 128); this.maskTex = new THREE.DataTexture(this.mask, 128, 128, THREE.RedFormat); this.maskTex.magFilter = THREE.LinearFilter; this.maskTex.needsUpdate = true;
    this.grass = meadow(this.quality, this.field, this.maskTex); if (this.grass) { this.grass.renderOrder = 3; this.scene.add(this.grass); }
  }
  refreshMask() { if (!this.mask) return; // hide grass under buildings, roads and fixed props
    for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) {
      const ci = i - 64, cj = j - 64, k = key(ci, cj), hall = ci >= HALL.i0 - 1 && ci <= HALL.i1 + 1 && cj >= HALL.j0 - 1 && cj <= HALL.j1 + 1;
      const south = this.south && toWorld(ci) > SOUTH.x0 && toWorld(ci) < SOUTH.x1 && toWorld(cj) > SOUTH.z0 && toWorld(cj) < SOUTH.z1;
      this.mask[j * 128 + i] = hall || south || (this.f.blocked.has(k) && cj < -7) || (cj > 7 && Math.abs(ci + 0.5) < 2) || this.f.ore.has(k) || this.f.grid.has(k) ? 0 : 255;
    }
    this.maskTex.needsUpdate = true;
    if (this.rocks) for (const [k, c] of this.rocks) { const e = this.f.grid.get(k), hide = !!e; if (c.hide !== hide) { c.hide = hide; this.drawRocks(c); } }
  }
  drawRocks(c) { // hidden under buildings, boulders shrink while they are mined by hand
    for (const q of c.list) { M4.copy(q.m); const s = c.hide ? 0 : q.big ? 1 - c.wear : 1; M4.scale(V3.set(s, s, s)); q.im.setMatrixAt(q.n, M4); q.im.instanceMatrix.needsUpdate = true; }
  }
  mineRock(k) { // one hit; true when the boulder finally breaks
    const c = this.rocks.get(k); if (!c) return false; c.wear += 0.09; const broke = c.wear > 0.62; if (broke) c.wear = 0.62; this.worn ||= new Set(); this.worn.add(c); c.rest = broke ? 6 : 10; this.drawRocks(c);
    if (broke) c.wear = 0.6; return broke && !c.done && (c.done = true);
  }

  // ---------- Talstadt on the southern horizon ----------
  buildCity() {
    const r = rng(12), n = 170, o = new THREE.Object3D(), pts = [], ord = [];
    this.cityMat = new THREE.MeshBasicMaterial({ fog: false });
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.cityMat, n);
    for (let k = 0; k < n; k++) {
      const x = (r() - 0.5) * 420, z = 430 + r() * 120, near = 1 - Math.min(1, Math.abs(x) / 210), w = 8 + r() * 14, h = 10 + r() * 20 + near * near * r() * 62;
      o.position.set(x, -26 + h / 2 - 20, z); o.scale.set(w, h + 40, w); o.updateMatrix(); im.setMatrixAt(k, o.matrix);
      for (let q = 0; q < h * 0.5; q++) { pts.push(x + (r() - 0.5) * w * 0.85, -22 + r() * (h - 6), z - w / 2 - 1); ord.push(clamp(Math.abs(x) / 230 + r() * 0.35, 0, 1)); }
    }
    im.frustumCulled = false; this.scene.add(im);
    const plain = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a4028, roughness: 1 })); plain.position.y = -22.6; this.scene.add(plain); // valley floor beyond the terrain
    ord[0] = 0;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('ord', new THREE.Float32BufferAttribute(ord, 1));
    this.cityU = { on: { value: 0 }, time: { value: 0 }, dim: { value: 1 } };
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.cityU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float ord; uniform float on,time; varying float a; void main(){ a=smoothstep(ord,ord+.03,on*1.05); a*=.75+.25*sin(time*2.+ord*400.); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=3.2; }',
      fragmentShader: 'varying float a; uniform float dim; void main(){ if(a<.02)discard; gl_FragColor=vec4(1.,.78,.42,a*dim); }',
    }));
    m.frustumCulled = false; this.scene.add(m);
  }

  buildLogs() {
    this.logMat = new THREE.MeshStandardMaterial({ color: 0x2a1c10, emissive: 0xffa93a, emissiveIntensity: 0.8 });
    this.logs = LOGS.map(l => {
      const y = l.onGround ? height(l.x, l.z) + 0.08 : l.y + 0.04, m = new THREE.Group();
      const body = new Geo().box(0.3, 0.08, 0.2, 0, 0, 0, 0x3a3f3e).cyl(0.05, 0.05, 0.09, -0.07, 0.01, 0, 0xd8cfc4, 10).cyl(0.05, 0.05, 0.09, 0.07, 0.01, 0, 0xd8cfc4, 10).mesh(this.mats.painted);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.03), this.logMat); led.position.set(0.1, 0.05, 0.08);
      m.add(body, led); m.position.set(l.x, y, l.z); m.rotation.y = l.x; this.scene.add(m);
      return { ...l, mesh: m, pos: new THREE.Vector3(l.x, y, l.z) };
    });
  }

  update(t, dt, night, horizon, eye) {
    if (this.worn) for (const c of this.worn) { c.rest -= dt; if (c.rest < 0) { c.wear = Math.max(0, c.wear - dt * 0.05); if (c.wear < 0.3) c.done = false; this.drawRocks(c); if (!c.wear) this.worn.delete(c); } }
    const flick = this.lit > 0.02 && this.lit < 0.95 ? (Math.random() < 0.5 ? 0.2 : 1) : 1;
    this.lampMat.emissiveIntensity = this.lit * 3.2 * flick * (1 + 0.5 * (this.bright || 0)); this.signMat.emissiveIntensity = this.lit * 1.6;
    for (const l of this.hallLights) l.intensity = this.lit * flick * lerp(26, 48, night) * [2.4, 1.4, 1][this.quality] * (1 + 0.45 * (this.bright || 0));
    if (this.craneOn && this.lit > 0.5) this.craneT += dt; this.crane.position.x = this.trolley.position.x = -12 + Math.sin(this.craneT * 0.11) * 2.3; this.trolley.position.z = 8 * Math.cos(this.craneT * 0.17);
    flyDrones(this, t);
    this.boardMat.emissiveIntensity = 0.03 + this.lit * 0.04;
    this.leverOn = lerp(this.leverOn, this.f.gridOn ? 1 : 0, Math.min(1, dt * 7)); this.lever.rotation.z = lerp(0.5, 2.5, this.leverOn);
    this.trafoLamp.color.set(this.f.gridOn ? 0x30ff70 : 0xff2a10);
    const g = this.coreGlow * (0.88 + Math.sin(t * 2.1) * 0.12);
    this.coreMat.emissiveIntensity = g * 1.5; this.coreLight.intensity = g * 22; this.coreSprite.material.opacity = Math.min(0.5, g * 0.16);
    this.rings.forEach((m, k) => { m.rotation.z += dt * (0.3 + g); m.rotation.x = Math.PI / 2 + Math.sin(t * (0.6 + k * 0.2) + k) * 0.22 * Math.min(1, g); });
    this.dockMat.emissiveIntensity = (this.f.gridOn ? 2 : 0.5) * (0.8 + Math.sin(t * 3) * 0.2); this.dockLight.intensity = this.f.gridOn ? 5 : 1.6;
    this.logMat.emissiveIntensity = 1.2 + Math.sin(t * 4) * 1.1; this.crystalMat.emissiveIntensity = lerp(0.25, 0.95, night);
    this.mastLamp.color.set(this.city > 0 && t % 1.6 < 0.8 ? 0xff3010 : 0x200400);
    this.cityMat.color.copy(horizon).multiplyScalar(0.5); this.cityU.on.value = this.city; this.cityU.time.value = t; this.cityU.dim.value = 0.35 + night * 0.65;
    if (this.grass) { const u = this.grass.userData.u; u.time.value = t; u.eye.value.copy(eye); this.grass.geometry.instanceCount = this.grass.userData.full * (insideHall(eye.x, eye.z) ? 0.35 : 1); }
  }
}
