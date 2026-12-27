// Extensions of the factory building: geometry, colliders and moving parts. Costs and texts live in EXTENSIONS (data.js).
import { Geo, lerp } from './gfx.js';
import { DEPOSITS, CELL } from './data.js';
import { SOUTH } from './factory.js';

const FRAME = 0x24514a, WALL = 0xcfc4a8, DARK = 0x2b3133, ORANGE = 0xb8521f, PANEL = 0x14284a, STEEL = 0x8c938f;
// Building plots in metres [x0, x1, z0, z1]; nothing else may stand there.
export const PLOTS = { labwing: [12, 24, -24, -16], cooling: [-20, -8, -36, -24], hangar: [2, 10, -28, -20] };
const PAD = [6, -24];

export function buildAnnexes(w) {
  const all = w.annex = {}, make = (id, parts, cols, box) => {
    const meshes = parts.map(([geo, mat, cast]) => { const m = w.put(geo, mat, cast ?? true); m.visible = false; return m; });
    all[id] = { meshes, cols, box, made: null };
  };
  { // southern hall: an open roof with its own power
    const { x0, x1, z0, z1 } = SOUTH, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0, g = new Geo(), roof = new Geo(), glass = new Geo(), lamp = new Geo(), floor = new Geo().box(W, 0.04, D, cx, 0, cz, 0xffffff), cols = [];
    for (let x = x0; x <= x1; x += 6) {
      for (const z of [z0, z1]) { g.box(0.3, 6.6, 0.3, x, 3.3, z, FRAME).box(0.6, 0.08, 0.6, x, 0.06, z, DARK); for (let k = 0; k < 3; k++) g.box(0.34, 0.2, 0.34, x, 0.4 + k * 0.4, z, k % 2 ? 0x1d1c1a : 0xd9a21b); cols.push([x, z, 0.32, 0.32, 6.6]); }
      g.box(0.2, 0.3, D, x, 6.5, cz, FRAME).box(0.14, 0.14, D, x, 5.9, cz, FRAME); for (let z = z0 + 1; z < z1; z += 2) g.box(0.08, 0.95, 0.08, x, 6.2, z, FRAME, z % 4 < 2 ? 0.9 : -0.9);
    }
    for (const z of [z0, cz, z1]) g.box(W, 0.22, 0.22, cx, 6.7, z, FRAME);
    for (let x = x0; x < x1; x += 2) for (let z = z0; z < z1; z += 2) (z === 22 || z === 26 ? glass : roof).box(1.99, 0.07, 1.99, x + 1, 6.86, z + 1, 0xffffff);
    g.box(W + 0.4, 0.5, 0.12, cx, 6.75, z1 + 0.1, ORANGE).box(W + 0.4, 0.5, 0.12, cx, 6.75, z0 - 0.1, ORANGE);
    for (const x of [-23, -17, -11]) for (const z of [21, 29]) { g.cyl(0.02, 0.02, 0.9, x, 6.2, z, DARK, 5).cyl(0.12, 0.5, 0.3, x, 5.7, z, FRAME, 16); lamp.cyl(0.36, 0.36, 0.05, x, 5.55, z, 0xffffff, 16); }
    cols.push([cx, cz, W, D, 0.1, 6.82]);
    make('southhall', [[floor, 'newFloor', false], [g, 'newPaint'], [roof, 'newSheet'], [glass, 'glass', false], [lamp, w.lampMat, false]], cols, [x0, x1, z0, z1, 6.8]);
  }
  { // laboratory wing behind the research desk
    const g = new Geo().box(11.6, 0.3, 7.2, 18, 0.15, -20.1, DARK), glass = new Geo(), light = new Geo();
    g.box(11.4, 1.3, 7, 18, 0.95, -20.1, WALL).box(11.4, 1.1, 7, 18, 3.75, -20.1, WALL).box(11.8, 0.25, 7.4, 18, 4.4, -20.1, FRAME).box(10.6, 1.8, 6.2, 18, 2.4, -20.1, 0x1c2a2c);
    for (let k = 0; k <= 6; k++) g.box(0.16, 1.7, 0.16, 12.4 + k * 1.87, 2.4, -23.55, FRAME); for (const x of [12.35, 23.65]) for (let k = 0; k <= 3; k++) g.box(0.16, 1.7, 0.16, x, 2.4, -23.5 + k * 2.2, FRAME);
    for (let k = 0; k < 6; k++) glass.box(1.7, 1.65, 0.04, 13.33 + k * 1.87, 2.4, -23.55, 0xffffff); for (const x of [12.35, 23.65]) for (let k = 0; k < 3; k++) glass.box(0.04, 1.65, 2, x, 2.4, -22.4 + k * 2.2, 0xffffff);
    light.box(10, 0.1, 0.06, 18, 3.05, -23.25, 0xffffff).box(0.06, 0.1, 5.6, 12.66, 3.05, -20.1, 0xffffff).box(0.06, 0.1, 5.6, 23.34, 3.05, -20.1, 0xffffff);
    g.cyl(0.12, 0.16, 2, 21.5, 5.4, -21, STEEL, 10).cyl(1.3, 0.25, 0.5, 21.5, 6.6, -21.2, WALL, 24, -0.7).cyl(0.04, 0.04, 1, 21.5, 7, -21.7, ORANGE, 6, -0.7).box(1.6, 0.7, 1.2, 14.6, 4.85, -19.5, STEEL).box(1, 0.5, 1, 17.2, 4.75, -20.8, STEEL);
    make('labwing', [[g, 'newPaint'], [glass, 'glass', false], [light, w.dockMat, false]], [[18, -20.1, 11.6, 7.2, 4.5]], [12, 24, -24, -16, 5]);
  }
  { // cooling tower
    const g = new Geo(), R = [5.2, 4.7, 4.25, 3.9, 3.65, 3.5, 3.45, 3.5, 3.65, 3.8], cx = -14, cz = -30;
    for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; g.box(0.22, 1.7, 0.22, cx + Math.sin(a) * 5.1, 0.8, cz + Math.cos(a) * 5.1, 0xa9a498, 0, a); }
    for (let k = 0; k < R.length - 1; k++) g.cyl(R[k + 1], R[k], 1.8, cx, 2.4 + k * 1.8, cz, k === 7 ? ORANGE : 0xc9c4b6, 30); g.cyl(3.6, 3.6, 0.1, cx, 17.76, cz, 0x15181a, 30);
    g.tube([[cx + 4.6, 1, cz + 1], [cx + 5.6, 1, cz + 3], [cx + 5.4, 0.8, cz + 5], [cx + 4, 0.3, cz + 5.8]], 0.25, 0xb4632c, 10);
    make('cooling', [[g, 'newPaint']], [[cx, cz, 9.4, 9.4, 17]], [-19, -9, -35, -25, 17]);
  }
  { // drone hangar
    const [cx, cz] = PAD, g = new Geo().box(7.8, 0.4, 7.8, cx, 0.2, cz, STEEL).box(7.9, 0.1, 7.9, cx, 0.36, cz, DARK), light = new Geo();
    g.box(7.4, 2.6, 0.2, cx, 1.7, cz - 3.6, WALL).box(0.2, 2.6, 3, cx - 3.6, 1.7, cz - 2.1, WALL).box(0.2, 2.6, 3, cx + 3.6, 1.7, cz - 2.1, WALL).box(7.7, 0.2, 3.4, cx, 3.1, cz - 2.1, ORANGE); for (const x of [-1.2, 1.2]) g.box(0.12, 2.6, 0.12, cx + x, 1.7, cz - 0.6, FRAME);
    for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12; light.box(0.4, 0.03, 0.1, cx + Math.cos(a) * 1.6, 0.43, cz + 1.7 + Math.sin(a) * 1.6, 0xffffff, 0, -a + Math.PI / 2); }
    g.box(0.9, 1, 0.9, cx - 2.6, 0.9, cz - 2.8, 0x6b5a3a).box(0.9, 0.8, 0.9, cx - 1.5, 0.8, cz - 2.9, 0x6b5a3a).cyl(0.4, 0.4, 1.1, cx + 2.6, 0.95, cz - 2.8, ORANGE, 14).cyl(0.05, 0.05, 3, cx + 3.5, 4.6, cz - 3.4, STEEL, 6);
    make('hangar', [[g, 'newPaint'], [light, w.dockMat, false]], [[cx, cz, 7.8, 7.8, 0.4], [cx, cz - 2.1, 7.4, 3.2, 3.2]], [2, 10, -28, -20, 3.2]);
    const drone = new Geo().box(0.5, 0.2, 0.7, 0, 0, 0, ORANGE).box(0.3, 0.12, 0.3, 0, 0.14, 0.05, DARK).box(1.5, 0.06, 0.08, 0, 0.08, 0, DARK, 0, 0.78).box(1.5, 0.06, 0.08, 0, 0.08, 0, DARK, 0, -0.78).box(0.36, 0.3, 0.36, 0, -0.3, 0, 0x6b5a3a);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) drone.cyl(0.05, 0.05, 0.14, a * 0.53, 0.14, b * 0.53, STEEL, 8).cyl(0.34, 0.34, 0.012, a * 0.53, 0.22, b * 0.53, 0x9aa5a2, 18);
    w.drones = DEPOSITS.map((d, k) => { const m = k ? w.drones0.clone() : (w.drones0 = drone.mesh(w.mats.newPaint)); m.visible = false; w.scene.add(m); return { m, k, ore: d.ore, x: (d.i + 0.5) * CELL, z: (d.j + 0.5) * CELL }; });
  }
  { // charging arch inside the south gate
    const g = new Geo(), light = new Geo(), cols = [];
    for (const x of [-6, 6]) { g.box(0.36, 5, 0.5, x, 2.5, 14, 0x51605c).box(0.6, 0.3, 0.7, x, 0.15, 14, DARK); light.box(0.06, 3.6, 0.12, x - Math.sign(x) * 0.2, 2.3, 14, 0xffffff); cols.push([x, 14, 0.36, 0.5, 5]); }
    g.box(12.4, 0.4, 0.6, 0, 5.1, 14, ORANGE); light.box(11, 0.06, 0.14, 0, 4.88, 14, 0xffffff);
    make('gate', [[g, 'newPaint'], [light, w.dockMat, false]], cols, [-6, 6, 13.8, 14.2, 5]);
  }
  { // solar panels on the hall roof, between the skylights
    const g = new Geo(), cols = []; for (const z of [-13.4, -10.4, -2, 1.2, 10.8, 13.8]) cols.push(z < -12 ? [2.2, z, 40.4, 1.8, 1.1, 10.2] : [0, z, 44.8, 1.8, 1.1, 10.2]);
    for (const z of [-13.4, -10.4, -2, 1.2, 10.8, 13.8]) for (let x = -21; x <= 21; x += 3) { if (x < -18 && z < -12) continue; g.box(2.8, 0.06, 1.9, x, 10.95, z, STEEL, 0.36).box(2.66, 0.04, 1.76, x, 10.99, z + 0.012, PANEL, 0.36).box(0.06, 0.9, 0.06, x, 10.7, z - 0.6, DARK); }
    make('roofsolar', [[g, 'newPaint']], cols, [-22, 22, -14, 14, 11]);
  }
}

export function setAnnex(w, id, v) { // v: 0 not there .. 1 finished; the parts appear one after the other
  const a = w.annex[id], n = a.meshes.length;
  a.meshes.forEach((m, k) => { const p = Math.max(0, Math.min(1, v * n - k)), c = m.geometry.attributes.position.count; m.visible = p > 0; m.geometry.setDrawRange(0, Math.floor(c / 3 * p) * 3); });
  if (v > 0 && !a.made) { a.made = a.cols.map(c => w.col(...c)); if (PLOTS[id]) w.block(...PLOTS[id]); if (id === 'southhall') w.south = true; w.refreshMask?.call(w); }
  if (!v && a.made) { a.made.forEach(c => w.delCol(c)); a.made = null; if (PLOTS[id]) w.block(...PLOTS[id], true); if (id === 'southhall') w.south = false; w.refreshMask(); }
}
export function annexSpot(w, id, v) { const [x0, x1, z0, z1, h] = w.annex[id].box, r = Math.random; return [lerp(x0, x1, r()), id === 'roofsolar' ? h : Math.max(0.2, h * v * r()), lerp(z0, z1, r())]; }

export function flyDrones(w, t) { // each drone shuttles between the pad and one vein
  const on = w.f.ext.has('hangar') && w.f.gridOn;
  for (const d of w.drones) {
    d.m.visible = on && w.f.has(d.need); if (!d.m.visible) continue;
    const p = (t / 26 + d.k * 0.21) % 1, out = p < 0.5, q = out ? p * 2 : 2 - p * 2, s = Math.min(1, Math.max(0, (q - 0.12) / 0.76)), e = s * s * (3 - 2 * s), lift = Math.min(1, q / 0.12, (1 - q) / 0.12);
    const x = lerp(PAD[0], d.x, e), z = lerp(PAD[1] + 1.7, d.z, e);
    d.m.position.set(x, 0.9 + (12.5 + d.k * 0.9) * lift * lift * (3 - 2 * lift) + Math.sin(t * 2 + d.k) * 0.12, z); d.m.rotation.y = Math.atan2((d.x - PAD[0]) * (out ? 1 : -1), (d.z - PAD[1]) * (out ? 1 : -1)); d.m.rotation.x = lift * 0.12;
  }
}
