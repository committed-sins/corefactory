// Draws the factory with instancing: one InstancedMesh per machine part, belt shape and item type.
import * as THREE from 'three';
import { Geo } from './gfx.js';
import { BUILDINGS, ITEMS, INTAKE, SINK, ONEWAY, PASSIVE } from './data.js';
import { DX, DZ } from './factory.js';
import { ORE_LOOK } from './world.js';

const DARK = 0x2b3133, STEEL = 0x8c938f, YEL = 0xcf5a1e, TEAL = 0x3f7f78, INLET = 0x2f8fd0, RED = 0x7a2a20, CREAM = 0xcfc4a8, COPPER = 0xb4632c;

// Models face +z (output side). `parts` are animated separately: anim(e, time, object).
const smoothT = v => v * v * (3 - 2 * v);
const ORE_TINT = Object.fromEntries(Object.entries(ORE_LOOK).map(([k, c]) => [k, new THREE.Color(c[0]).lerp(new THREE.Color(c[1]), 0.6).multiplyScalar(1.5)]));

function models() {
  const base = g => { // common foot with a yellow output chute
    g.box(1.84, 0.16, 1.84, 0, 0.08, 0, DARK).box(0.8, 0.12, 0.3, 0, 0.3, 0.84, YEL).box(0.08, 0.3, 0.34, -0.4, 0.38, 0.82, YEL).box(0.08, 0.3, 0.34, 0.4, 0.38, 0.82, YEL);
    return g;
  };
  const intake = (g, sides = [Math.PI / 2, Math.PI, -Math.PI / 2]) => { // blue feed openings on the sides that accept items
    for (const a of sides) {
      const s = Math.sin(a), c = Math.cos(a), at = (w, h, d, t, y, r, col, rx = 0) => g.box(w, h, d, s * r + c * t, y, c * r - s * t, col, rx, a);
      at(0.74, 0.5, 0.3, 0, 0.56, 0.74, 0x0b0d0e); at(0.1, 0.62, 0.34, -0.42, 0.55, 0.8, INLET); at(0.1, 0.62, 0.34, 0.42, 0.55, 0.8, INLET); at(0.94, 0.1, 0.4, 0, 0.88, 0.8, INLET); at(0.74, 0.06, 0.3, 0, 0.3, 0.82, STEEL);
    }
    return g;
  };
  const m = {};
  // drill rig: open frame, driven head on guide rails, feed conveyor lifting the ore to the chute
  const drill = new Geo().box(1.84, 0.12, 0.26, 0, 0.06, 0.79, DARK).box(1.84, 0.12, 0.26, 0, 0.06, -0.79, DARK).box(0.26, 0.12, 1.4, 0.79, 0.06, 0, DARK).box(0.26, 0.12, 1.4, -0.79, 0.06, 0, DARK);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) drill.box(0.13, 2.2, 0.13, a * 0.7, 1.15, b * 0.7, YEL, -b * 0.1, 0, a * 0.1).box(0.3, 0.1, 0.3, a * 0.8, 0.15, b * 0.8, STEEL);
  drill.box(1.35, 0.07, 0.08, 0, 1.25, -0.72, DARK).box(1.35, 0.07, 0.08, 0, 1.25, 0.68, DARK).box(1.5, 0.06, 0.06, 0, 0.72, -0.76, STEEL, 0, 0, 0.6);
  for (const a of [-0.36, 0.36]) drill.box(0.08, 2, 0.12, a, 1.35, -0.12, STEEL);
  drill.tube([[0.42, 2.6, 0.2], [0.72, 2.75, 0.3], [0.86, 2.3, 0.35], [0.8, 1.2, 0.5], [0.84, 0.4, 0.72]], 0.03, 0x1b1c1c).box(0.34, 0.42, 0.16, -0.8, 1.05, 0.62, 0x5d6663).box(0.2, 0.12, 0.02, -0.8, 1.13, 0.71, 0x14181a).cyl(0.02, 0.02, 0.03, -0.86, 0.97, 0.71, 0xb03020, 10, Math.PI / 2).cyl(0.02, 0.02, 0.03, -0.76, 0.97, 0.71, 0x2f8a4a, 10, Math.PI / 2);
  for (const a of [-1, 1]) for (const b of [-1, 1]) drill.bolts([[a * 0.88, 0.21, b * 0.88], [a * 0.72, 0.21, b * 0.88], [a * 0.88, 0.21, b * 0.72], [a * 0.58, 2.34, b * 0.58], [a * 0.3, 2.34, b * 0.58]]);
  drill.box(1.3, 0.16, 1.3, 0, 2.25, 0, YEL).box(0.6, 0.34, 0.5, 0, 2.45, -0.1, TEAL).cyl(0.1, 0.1, 0.5, 0.42, 2.42, 0.2, DARK, 10).cyl(0.035, 0.035, 1.5, 0.52, 1.7, -0.45, COPPER, 8, 0.15);
  drill.box(0.5, 0.1, 0.85, 0, 0.27, 0.52, DARK, -0.3).box(0.06, 0.2, 0.9, -0.28, 0.33, 0.52, YEL, -0.3).box(0.06, 0.2, 0.9, 0.28, 0.33, 0.52, YEL, -0.3).box(0.46, 0.1, 0.3, 0.72, 0.95, -0.55, TEAL);
  const bit = new Geo().cyl(0.085, 0.085, 1.25, 0, 0.1, 0, 0x6d7472, 10).cyl(0.13, 0.02, 0.26, 0, -0.62, 0, 0x4b5150, 8);
  for (let k = 0; k < 30; k++) { const a = k * 0.55, y = -0.62 + k * 0.034, w = Math.min(1, 0.45 + k * 0.05); bit.box(0.17 * w, 0.025, 0.13, Math.sin(a) * 0.15 * w, y, Math.cos(a) * 0.15 * w, k % 5 ? 0x8c938f : 0xb9bfbc, 0, a - Math.PI / 2, 0.24); }
  const stroke = e => { const p = Math.min(1, e.t / 2); return p < 0.62 ? smoothT(p / 0.62) : 1 - smoothT((p - 0.62) / 0.38); }; // down while cutting, up to clear the hole
  const head = new Geo().box(0.95, 0.3, 0.42, 0, 0, 0, YEL).cyl(0.2, 0.24, 0.3, 0, 0.26, 0, DARK, 14).cyl(0.14, 0.14, 0.2, 0, -0.22, 0, STEEL, 12).box(0.16, 0.36, 0.3, -0.4, 0, 0, DARK).box(0.16, 0.36, 0.3, 0.4, 0, 0, DARK);
  const hole = new Geo().cyl(0.36, 0.36, 0.02, 0, 0.03, 0, 0x120e0c, 14), rubble = new Geo(); for (let k = 0; k < 26; k++) { const a = k * 2.4, d = 0.42 + (k % 5) * 0.055, q = 0.07 + (k % 4) * 0.035; rubble.add(new THREE.DodecahedronGeometry(q, 0), Math.cos(a) * d, 0.05 + (0.62 - d) * 0.18, Math.sin(a) * d, [0xffffff, 0xc9c2ba, 0xa39a92][k % 3], k, a); }
  const shake = e => (e.active ? Math.sin(e.spin * 9 + e.id) * 0.006 * stroke(e) : 0);
  m.drill = { body: drill, parts: [
    { geo: bit, anim: (e, t, o) => { o.position.set(shake(e), 1.12 - stroke(e) * 0.62, 0); o.rotation.y = -e.spin * 2.2; } },
    { geo: head, anim: (e, t, o) => o.position.set(shake(e), 1.98 - stroke(e) * 0.62, shake(e)) },
    { geo: hole, anim: () => {} },
    { geo: rubble, ore: true, anim: () => {} },
    { geo: new Geo().add(new THREE.IcosahedronGeometry(0.15, 0), 0, 0, 0, 0xffffff).add(new THREE.IcosahedronGeometry(0.1, 0), 0.13, -0.04, 0.05, 0xc9c2ba), ore: true, anim: (e, t, o) => { const p = (e.t / 2 - 0.6) / 0.4; if (p <= 0 || !e.active) { o.scale.setScalar(0); return; } o.position.set(0, 0.24 + p * 0.27, 0.2 + p * 0.68); o.rotation.set(p * 2, e.id, p); } }] };

  const furnace = intake(base(new Geo())).box(1.6, 1.4, 1.45, 0, 0.86, -0.1, 0x8a5a44).box(1.7, 0.14, 1.55, 0, 1.6, -0.1, DARK).cyl(0.2, 0.26, 1, -0.45, 2.1, -0.45, DARK, 14).cyl(0.26, 0.26, 0.1, -0.45, 2.55, -0.45, STEEL, 14).box(0.72, 0.34, 0.1, 0, 0.56, 0.64, DARK).box(0.9, 0.09, 0.2, 0, 0.78, 0.68, STEEL).box(0.5, 0.08, 0.03, 0, 1.2, 0.635, DARK).box(0.5, 0.08, 0.03, 0, 1.34, 0.635, DARK).cyl(0.28, 0.28, 0.35, 0.4, 1.8, -0.3, TEAL, 16);
  for (const y of [0.98, 1.44]) furnace.box(1.65, 0.07, 1.5, 0, y, -0.1, 0x3a3f3f); for (const x of [-0.7, -0.35, 0, 0.35, 0.7]) furnace.bolts([[x, 0.98, 0.665, 'z'], [x, 1.44, 0.665, 'z'], [x, 0.98, -0.865, 'z'], [x, 1.44, -0.865, 'z']]); for (const z of [-0.65, -0.3, 0.05, 0.4]) furnace.bolts([[0.84, 1.44, z, 'x'], [-0.84, 1.44, z, 'x']]);
  furnace.tube([[0.4, 1.95, -0.3], [0.4, 2.2, -0.3], [0.2, 2.32, -0.38], [-0.2, 2.3, -0.45], [-0.42, 2.25, -0.45]], 0.05, COPPER, 9).tube([[0.62, 1.66, 0.35], [0.62, 1.85, 0.35], [0.8, 1.85, 0.5], [0.92, 1.6, 0.55], [0.9, 1.1, 0.55]], 0.03, STEEL).cyl(0.09, 0.09, 0.05, 0.55, 1.24, 0.66, 0xd8d2c4, 18, Math.PI / 2).cyl(0.1, 0.1, 0.03, 0.55, 1.24, 0.645, DARK, 18, Math.PI / 2).box(0.012, 0.06, 0.01, 0.56, 1.26, 0.69, 0xa02818, 0, 0, -0.6); for (const y of [1.75, 2.1, 2.4]) furnace.cyl(0.25, 0.25, 0.035, -0.45, y, -0.45, 0x54504a, 14);
  m.furnace = { body: furnace, parts: [{ geo: new Geo().box(0.56, 0.2, 0.06, 0, 0, 0, 0xffffff), glow: 0xff6a1a, anim: (e, t, o) => { o.position.set(0, 0.54, 0.68); } }], smoke: [-0.45, 2.7, -0.45] };

  const press = intake(base(new Geo())).box(0.3, 2.1, 0.9, -0.7, 1.2, 0, TEAL).box(0.3, 2.1, 0.9, 0.7, 1.2, 0, TEAL).box(1.8, 0.5, 1, 0, 2.15, 0, TEAL).box(1.1, 0.4, 1, 0, 0.4, 0, STEEL).cyl(0.2, 0.2, 0.3, 0, 2.5, 0, STEEL, 14).box(0.32, 0.12, 0.92, -0.7, 0.9, 0, YEL).box(0.32, 0.12, 0.92, 0.7, 0.9, 0, YEL);
  for (const s of [-1, 1]) { press.box(0.1, 1.5, 0.12, s * 0.7, 1.45, 0.47, YEL).cyl(0.07, 0.07, 1.1, s * 0.46, 1.4, -0.28, 0xa9afab, 12); for (const y of [1.98, 2.1, 2.22, 2.34]) press.bolts([[s * 0.75, y, 0.51, 'z'], [s * 0.55, y, 0.51, 'z']], 0.026); }
  press.box(0.5, 0.3, 0.45, 0.45, 2.5, -0.15, 0x3b4346).cyl(0.13, 0.13, 0.4, -0.5, 2.55, 0, 0x3b4346, 16, 0, Math.PI / 2).tube([[-0.3, 2.55, 0], [-0.1, 2.62, 0.1], [0.05, 2.6, 0.12], [0.02, 2.5, 0.1]], 0.03, COPPER).tube([[0.45, 2.65, 0.05], [0.7, 2.75, 0.3], [0.9, 2.4, 0.42], [0.88, 1.6, 0.42]], 0.028, 0x1b1c1c).box(0.3, 0.12, 0.02, 0, 2.16, 0.51, CREAM).box(0.24, 0.02, 0.01, 0, 2.18, 0.522, 0x222222);
  m.press = { body: press, parts: [{ geo: new Geo().cyl(0.14, 0.14, 1, 0, 0.6, 0, STEEL, 12).box(0.95, 0.3, 0.8, 0, 0, 0, DARK).box(0.97, 0.08, 0.82, 0, -0.1, 0, YEL), anim: (e, t, o) => { o.position.y = 0.95 + Math.abs(Math.sin(e.spin * 0.5)) ** 0.5 * 0.55; } }] };

  const asm = intake(base(new Geo())).box(1.7, 0.75, 1.7, 0, 0.5, 0, CREAM).box(1.72, 0.12, 1.72, 0, 0.72, 0, RED).cyl(0.42, 0.5, 0.2, 0, 0.97, -0.3, DARK, 18).box(0.7, 0.06, 0.5, 0, 0.92, 0.5, STEEL).box(0.3, 0.7, 0.2, -0.68, 1.2, -0.7, DARK);
  asm.box(0.24, 0.34, 0.02, -0.68, 1.32, -0.59, 0x14181a).tube([[-0.68, 0.9, -0.7], [-0.5, 0.95, -0.55], [-0.35, 1.02, -0.45]], 0.03, 0x1b1c1c).box(0.34, 0.2, 0.3, 0.6, 0.88, 0.55, 0x5a5f5c).box(0.3, 0.02, 0.26, 0.6, 0.985, 0.55, 0x1c1e1f); for (let k = 0; k < 8; k++) asm.bolts([[Math.sin(k * 0.785) * 0.45, 1.075, Math.cos(k * 0.785) * 0.45 - 0.3]], 0.024); for (const s of [-1, 1]) for (const y of [0.25, 0.62]) asm.bolts([[s * 0.76, y, 0.86, 'z'], [s * 0.55, y, 0.86, 'z']]);
  m.assembler = { body: asm, parts: [{ geo: new Geo().cyl(0.17, 0.2, 0.5, 0, 0.25, 0, YEL, 14).box(0.18, 0.8, 0.2, 0, 0.8, 0.12, YEL, 0.3).box(0.15, 0.15, 0.75, 0, 1.12, 0.55, YEL, 0.35).cyl(0.05, 0.05, 0.4, 0, 0.85, 0.85, STEEL, 8).box(0.24, 0.06, 0.1, 0, 0.66, 0.85, DARK), anim: (e, t, o) => { o.position.set(0, 1.02, -0.3); o.rotation.y = Math.sin(e.spin * 0.5) * 1.3; o.rotation.x = Math.max(0, Math.cos(e.spin)) * 0.07; } }] };

  const disp = base(new Geo()).box(1.5, 1.1, 1.3, 0, 0.7, -0.15, TEAL).box(1.6, 0.12, 1.4, 0, 1.3, -0.15, YEL).box(0.8, 0.55, 0.1, 0, 0.62, 0.52, DARK).cyl(0.35, 0.45, 0.3, 0, 1.5, -0.2, STEEL, 16);
  for (let k = 0; k < 6; k++) disp.box(0.03, 0.4, 0.02, -0.76, 0.75, -0.55 + k * 0.16, DARK); disp.tube([[0.4, 1.35, -0.5], [0.45, 1.75, -0.55], [0.2, 1.8, -0.4], [0, 1.66, -0.25]], 0.04, COPPER).box(0.46, 0.18, 0.03, 0.4, 0.98, 0.51, CREAM); for (const x of [-0.68, 0.68]) disp.bolts([[x, 0.3, 0.505, 'z'], [x, 0.7, 0.505, 'z'], [x, 1.15, 0.505, 'z']]);
  m.dispenser = { body: disp, parts: [{ geo: new Geo().box(0.5, 0.06, 0.03, 0, 0, 0, 0xffffff), glow: 0x4fffd0, anim: (e, t, o) => o.position.set(0, 1.08, 0.52) }] };

  // exporter: four intakes under a glass pneumatic tube that shoots capsules towards the core
  const exp = intake(new Geo().box(1.84, 0.16, 1.84, 0, 0.08, 0, DARK).box(1.4, 0.95, 1.4, 0, 0.6, 0, 0x5d6663).box(1.56, 0.12, 1.56, 0, 1.12, 0, YEL), [0, Math.PI / 2, Math.PI, -Math.PI / 2]).cyl(0.42, 0.55, 0.28, 0, 1.3, 0, STEEL, 20).cyl(0.34, 0.34, 0.1, 0, 2.62, 0, STEEL, 20).cyl(0.2, 0.3, 0.2, 0, 2.76, 0, DARK, 18);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; exp.cyl(0.03, 0.03, 1.25, Math.cos(a) * 0.31, 2.02, Math.sin(a) * 0.31, STEEL, 8); }
  exp.cyl(0.33, 0.33, 0.04, 0, 2.02, 0, STEEL, 20).box(0.3, 0.2, 0.12, 0.45, 1.28, 0.62, DARK);
  m.exporter = { body: exp, parts: [
    { geo: new Geo().cyl(0.17, 0.17, 0.3, 0, 0, 0, YEL, 14).cyl(0.18, 0.18, 0.05, 0, 0.13, 0, CREAM, 14).cyl(0.18, 0.18, 0.05, 0, -0.13, 0, CREAM, 14), anim: (e, t, o) => { const p = e.t > 0 ? 1 - ((e.t / 0.45) % 1) : 0; o.position.y = 1.5 + p * p * 1.05; } },
    { geo: new Geo().cyl(0.36, 0.36, 0.05, 0, 0, 0, 0xffffff, 20), glow: 0x3fc8ff, anim: (e, t, o) => { o.position.y = 1.46; } }] };

  const gen = base(new Geo()).cyl(0.55, 0.55, 1.5, -0.25, 0.95, -0.05, 0x3b4346, 20, Math.PI / 2).cyl(0.58, 0.58, 0.08, -0.25, 0.95, -0.4, YEL, 20, Math.PI / 2).cyl(0.58, 0.58, 0.08, -0.25, 0.95, 0.35, YEL, 20, Math.PI / 2).cyl(0.16, 0.2, 1.1, -0.25, 1.85, -0.5, DARK, 14).box(0.5, 0.7, 1, 0.6, 0.5, -0.1, TEAL).box(0.5, 0.36, 0.06, -0.25, 0.8, 0.73, DARK);
  for (let k = 0; k < 9; k++) gen.cyl(0.575, 0.575, 0.012, -0.25, 0.95, -0.3 + k * 0.07, 0x4d5659, 20, Math.PI / 2); for (let k = 0; k < 14; k++) { const a = k * Math.PI / 7; gen.bolts([[-0.25 + Math.cos(a) * 0.5, 0.95 + Math.sin(a) * 0.5, 0.71, 'z']], 0.024); } gen.tube([[-0.25, 1.5, 0.3], [-0.1, 1.75, 0.3], [0.3, 1.7, 0.2], [0.6, 1.3, 0.1], [0.6, 0.85, 0]], 0.05, COPPER, 9); for (let k = 0; k < 5; k++) gen.box(0.02, 0.05, 0.8, 0.86, 0.35 + k * 0.08, -0.1, DARK);
  m.generator = { body: gen, parts: [
    { geo: new Geo().add(new THREE.TorusGeometry(0.5, 0.07, 8, 24), 0, 0, 0, STEEL, 0, Math.PI / 2).box(0.06, 0.95, 0.08, 0, 0, 0, STEEL).box(0.06, 0.08, 0.95, 0, 0, 0, STEEL), anim: (e, t, o) => { o.position.set(0.9, 1.05, -0.1); o.rotation.x = e.spin * 1.6; } },
    { geo: new Geo().box(0.4, 0.26, 0.05, 0, 0, 0, 0xffffff), glow: 0xff7a22, anim: (e, t, o) => o.position.set(-0.25, 0.8, 0.76) }], smoke: [-0.25, 2.5, -0.5] };

  const blast = intake(base(new Geo())).cyl(0.55, 0.85, 2.6, 0, 1.45, -0.05, 0x6f4a3a, 20).cyl(0.35, 0.55, 0.8, 0, 3.15, -0.05, DARK, 20).cyl(0.45, 0.35, 0.3, 0, 3.7, -0.05, STEEL, 20); for (const [y, r] of [[0.6, 0.83], [1.3, 0.75], [2, 0.67], [2.65, 0.59]]) blast.cyl(r, r, 0.1, 0, y, -0.05, YEL, 20);
  blast.cyl(0.1, 0.1, 2.6, 0.78, 1.8, -0.4, COPPER, 10).cyl(0.1, 0.1, 0.7, 0.5, 3.05, -0.3, COPPER, 10, 0, 1.2).box(0.6, 0.4, 0.3, 0, 0.65, 0.68, DARK);
  for (const [y, r] of [[0.6, 0.86], [1.3, 0.78], [2, 0.7]]) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; blast.add(new THREE.SphereGeometry(0.026, 6, 4), Math.sin(a) * r, y, Math.cos(a) * r - 0.05, 0x7d817c); }
  for (let k = 0; k < 9; k++) blast.box(0.34, 0.03, 0.03, -0.8 + k * 0.03, 0.4 + k * 0.28, 0.32, STEEL); for (const z of [0.16, 0.48]) blast.box(0.035, 2.6, 0.035, -0.68, 1.5, z, STEEL, 0, 0, -0.107); blast.tube([[0.5, 1.1, 0.6], [0.75, 1, 0.55], [0.85, 0.7, 0.35], [0.85, 0.3, 0.2]], 0.06, COPPER, 9);
  m.blast = { body: blast, parts: [{ geo: new Geo().box(0.42, 0.24, 0.05, 0, 0, 0, 0xffffff), glow: 0xffa030, anim: (e, t, o) => o.position.set(0, 0.65, 0.84) }], smoke: [0, 3.95, -0.05] };

  const mast = new Geo().box(0.7, 0.2, 0.7, 0, 0.1, 0, 0x8b8578).cyl(0.07, 0.12, 4.8, 0, 2.4, 0, 0x5c4a36, 10).box(1.5, 0.1, 0.1, 0, 4.5, 0, 0x5c4a36).box(0.1, 0.1, 1.5, 0, 4.5, 0, 0x5c4a36); for (const [a, b] of [[-0.65, 0], [0.65, 0], [0, -0.65], [0, 0.65]]) mast.cyl(0.06, 0.08, 0.2, a, 4.65, b, 0x7d3b22, 8);
  m.mast = { body: mast, parts: [] };

  // splitter: one blue entry at the back, three orange exits, a turning switch plate shows the next direction
  const split = new Geo().box(1.8, 0.2, 1.8, 0, 0.1, 0, DARK).box(1.15, 0.36, 1.15, 0, 0.36, 0, 0x5d6663).box(1.24, 0.07, 1.24, 0, 0.56, 0, DARK);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, s = Math.sin(a), c = Math.cos(a), col = k === 2 ? INLET : YEL, at = (w, h, d, t, y, r, q) => split.box(w, h, d, s * r + c * t, y, c * r - s * t, q, 0, a); at(1.05, 0.05, 0.4, 0, 0.33, 0.78, 0x1c1e1f); at(0.12, 0.34, 0.44, -0.62, 0.37, 0.76, col); at(0.12, 0.34, 0.44, 0.62, 0.37, 0.76, col); at(1.36, 0.08, 0.16, 0, 0.58, 0.66, col); split.bolts([[s * 0.66 + c * 0.6, 0.63, c * 0.66 - s * 0.6], [s * 0.66 - c * 0.6, 0.63, c * 0.66 + s * 0.6]]); }
  m.splitter = { body: split, parts: [{ geo: new Geo().cyl(0.36, 0.38, 0.06, 0, 0, 0, STEEL, 20).box(0.1, 0.05, 0.4, 0, 0.05, 0.02, CREAM).box(0.09, 0.05, 0.22, 0.07, 0.05, 0.16, CREAM, 0, -0.75).box(0.09, 0.05, 0.22, -0.07, 0.05, 0.16, CREAM, 0, 0.75), anim: (e, t, o) => { const to = [0, 1, -1][e.next] * Math.PI / 2; e.turn = (e.turn ?? to) + (to - (e.turn ?? to)) * 0.25; o.position.y = 0.63; o.rotation.y = e.turn; } }] };

  const cross = new Geo().box(1.9, 0.3, 1.9, 0, 0.15, 0, DARK).box(0.9, 0.3, 1.5, 0, 0.44, 0, TEAL).box(1.5, 0.3, 0.9, 0, 0.44, 0, TEAL).box(0.7, 0.05, 0.14, 0, 0.61, 0, CREAM).box(0.14, 0.05, 0.7, 0, 0.61, 0, CREAM);
  m.cross = { body: cross, parts: [] };

  const solar = new Geo().box(0.5, 0.12, 0.5, 0, 0.06, 0, DARK).cyl(0.07, 0.07, 0.9, 0, 0.5, 0, STEEL, 10).box(1.9, 0.07, 1.7, 0, 1, 0, STEEL, 0.4); for (let a = -1; a <= 1; a++) for (const b of [-0.4, 0.4]) solar.box(0.57, 0.03, 0.74, a * 0.61, 1.045 - b * 0.39, b * 0.92 + 0.02, 0x14284a, 0.4);
  m.solar = { body: solar, parts: [] };

  // tunnel: a hood over a ramp; blue goes down, orange comes up again
  const tun = new Geo().box(1.84, 0.14, 1.84, 0, 0.07, 0, DARK).box(1.7, 0.5, 1, 0, 0.42, 0, 0x5d6663).box(1.5, 0.1, 0.9, 0, 0.7, 0, TEAL);
  for (const [z, col] of [[-1, INLET], [1, YEL]]) { tun.box(1.1, 0.4, 0.44, 0, 0.36, z * 0.55, 0x0b0d0e).box(0.14, 0.52, 0.5, -0.62, 0.38, z * 0.68, col).box(0.14, 0.52, 0.5, 0.62, 0.38, z * 0.68, col).box(1.38, 0.1, 0.5, 0, 0.66, z * 0.68, col).box(1, 0.05, 0.4, 0, 0.2, z * 0.8, 0x1c1e1f, z * 0.25); tun.bolts([[-0.62, 0.72, z * 0.8], [0.62, 0.72, z * 0.8]]); }
  for (let k = 0; k < 4; k++) tun.box(0.12, 0.02, 0.6, -0.5 + k * 0.33, 0.76, 0, k % 2 ? 0x1d1c1a : 0xd9a21b, 0, 0.5);
  m.tunnel = { body: tun, parts: [] };

  // sorter: like the splitter, with a scanner bridge and a flap that points at the way the last item took
  const sort = new Geo().box(1.8, 0.2, 1.8, 0, 0.1, 0, DARK).box(1.15, 0.3, 1.15, 0, 0.33, 0, CREAM).box(1.3, 0.1, 0.3, 0, 1.02, -0.25, TEAL).box(0.12, 0.6, 0.26, -0.6, 0.74, -0.25, TEAL).box(0.12, 0.6, 0.26, 0.6, 0.74, -0.25, TEAL).box(0.4, 0.14, 0.34, 0, 1.12, -0.25, DARK);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, s = Math.sin(a), c = Math.cos(a), col = k === 2 ? INLET : k ? 0xd9a21b : YEL, at = (w, h, d, t, y, r, q) => sort.box(w, h, d, s * r + c * t, y, c * r - s * t, q, 0, a); at(1.05, 0.05, 0.4, 0, 0.33, 0.78, 0x1c1e1f); at(0.12, 0.34, 0.44, -0.62, 0.37, 0.76, col); at(0.12, 0.34, 0.44, 0.62, 0.37, 0.76, col); }
  m.sorter = { body: sort, parts: [
    { geo: new Geo().box(0.08, 0.16, 0.8, 0, 0, 0.1, STEEL).cyl(0.09, 0.09, 0.2, 0, 0, -0.3, DARK, 10), anim: (e, t, o) => { const type = Object.keys(e.in)[0], to = !type || type === e.item ? 0 : e.next ? -0.7 : 0.7; e.turn = (e.turn || 0) + (to - (e.turn || 0)) * 0.3; o.position.set(0, 0.58, 0.05); o.rotation.y = e.turn; } },
    { geo: new Geo().box(0.9, 0.04, 0.05, 0, 0, 0, 0xffffff), glow: 0xff3a5a, always: true, anim: (e, t, o) => o.position.set(0, 0.95, -0.25) }] };

  // buffer store: hopper with a window that shows how full it is
  const store = intake(base(new Geo())).box(1.6, 1.3, 1.5, 0, 1.45, -0.05, TEAL).box(1.72, 0.12, 1.62, 0, 2.14, -0.05, DARK).box(1.72, 0.12, 1.62, 0, 0.86, -0.05, YEL).box(0.5, 1.1, 0.06, 0, 1.48, 0.7, 0x0d1112).box(0.08, 1.2, 0.1, -0.29, 1.48, 0.72, CREAM).box(0.08, 1.2, 0.1, 0.29, 1.48, 0.72, CREAM).box(0.7, 0.16, 0.7, 0, 2.26, -0.05, STEEL);
  for (const x of [-0.55, 0.55]) for (const z of [-0.6, 0.5]) store.box(0.14, 0.7, 0.14, x, 0.5, z, DARK); for (const x of [-0.74, 0.74]) store.bolts([[x, 1.05, 0.71, 'z'], [x, 1.5, 0.71, 'z'], [x, 1.95, 0.71, 'z']]); for (let k = 0; k < 4; k++) store.box(0.04, 1.2, 0.06, -0.82, 1.48, -0.6 + k * 0.36, DARK).box(0.04, 1.2, 0.06, 0.82, 1.48, -0.6 + k * 0.36, DARK);
  m.store = { body: store, parts: [{ geo: new Geo().box(0.44, 1, 0.04, 0, 0.5, 0, 0xffffff), glow: 0xffa63a, always: true, anim: (e, t, o) => { o.position.set(0, 0.96, 0.725); o.scale.y = Math.max(0.01, (e.level || 0) * 1.04); } }] };

  // arc furnace: round vessel, three electrodes that dip into the melt
  const arc = intake(base(new Geo())).cyl(0.8, 0.72, 1.1, 0, 1.05, -0.05, 0x4b4f50, 26).cyl(0.84, 0.84, 0.12, 0, 0.62, -0.05, YEL, 26).cyl(0.84, 0.84, 0.12, 0, 1.52, -0.05, YEL, 26).cyl(0.55, 0.8, 0.26, 0, 1.72, -0.05, 0x8a5a44, 26).box(0.7, 0.36, 0.16, 0, 0.58, 0.66, DARK).box(0.24, 2.6, 0.3, -0.76, 1.5, -0.74, TEAL).box(1.1, 0.14, 0.16, -0.3, 2.78, -0.6, TEAL, 0, -0.5);
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; arc.box(0.07, 0.8, 0.05, Math.sin(a) * 0.78, 1.06, Math.cos(a) * 0.78 - 0.05, 0x3a3f3f, 0, a); } for (const x of [-0.2, 0, 0.2]) arc.tube([[-0.7, 2.5, -0.7], [-0.4 + x, 2.95, -0.5], [x, 2.7, -0.15]], 0.035, COPPER);
  m.arc = { body: arc, parts: [
    { geo: new Geo().cyl(0.08, 0.08, 1.1, 0, 0, 0.16, 0x25282a, 12).cyl(0.08, 0.08, 1.1, -0.17, 0, -0.12, 0x25282a, 12).cyl(0.08, 0.08, 1.1, 0.17, 0, -0.12, 0x25282a, 12).cyl(0.32, 0.32, 0.08, 0, 0.42, -0.02, STEEL, 18), anim: (e, t, o) => o.position.set(0, 2.2 - (e.heat || 0) * 0.18 + (e.active ? Math.sin(e.spin * 3) * 0.02 : 0), -0.05) },
    { geo: new Geo().cyl(0.4, 0.4, 0.05, 0, 0, 0, 0xffffff, 20), glow: 0xa8c4ff, anim: (e, t, o) => o.position.set(0, 1.85, -0.05) },
    { geo: new Geo().box(0.54, 0.2, 0.05, 0, 0, 0, 0xffffff), glow: 0xff7a1a, anim: (e, t, o) => o.position.set(0, 0.56, 0.76) }], smoke: [0.35, 2.3, -0.3] };

  // deep drill: tall derrick around a thick rotating string
  const deep = base(new Geo()); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) deep.box(0.15, 3.3, 0.15, a * 0.6, 1.75, b * 0.6, YEL, -b * 0.13, 0, a * 0.13).box(0.34, 0.12, 0.34, a * 0.8, 0.2, b * 0.8, STEEL);
  for (const [y, w] of [[0.9, 1.45], [1.7, 1.24], [2.5, 1.02]]) for (const s of [-1, 1]) deep.box(w, 0.08, 0.08, 0, y, s * w * 0.5, DARK).box(0.08, 0.08, w, s * w * 0.5, y, 0, DARK);
  deep.box(1, 0.18, 1, 0, 3.4, 0, DARK).cyl(0.22, 0.22, 0.3, 0, 3.58, 0, TEAL, 16).box(0.5, 0.6, 0.4, -0.62, 0.5, -0.5, TEAL).cyl(0.2, 0.2, 0.7, 0.62, 0.5, -0.5, STEEL, 14).tube([[0.62, 0.9, -0.5], [0.8, 1.6, -0.5], [0.5, 2.9, -0.3], [0.12, 3.3, 0]], 0.05, 0x1b1c1c);
  const string = new Geo().cyl(0.13, 0.13, 2.9, 0, 0, 0, 0x6d7472, 14); for (let k = 0; k < 34; k++) { const a = k * 0.6; string.box(0.2, 0.03, 0.15, Math.sin(a) * 0.2, -1.4 + k * 0.05, Math.cos(a) * 0.2, k % 4 ? STEEL : 0xb9bfbc, 0, a - Math.PI / 2, 0.24); }
  m.deepdrill = { body: deep, parts: [
    { geo: string, anim: (e, t, o) => { o.position.set(0, 1.75 + Math.sin(e.spin * 0.7) * 0.1, 0); o.rotation.y = -e.spin * 1.8; } },
    { geo: new Geo().box(0.8, 0.34, 0.5, 0, 0, 0, YEL).cyl(0.26, 0.26, 0.4, 0, 0.1, 0, DARK, 16).box(0.14, 0.44, 0.34, -0.42, 0, 0, DARK).box(0.14, 0.44, 0.34, 0.42, 0, 0, DARK), anim: (e, t, o) => o.position.set(0, 2.55 + Math.sin(e.spin * 0.7) * 0.22, 0) },
    { geo: rubble, ore: true, anim: (e, t, o) => o.position.set(0, 0.14, 0) }] };

  // wind turbine
  const wind = new Geo().cyl(0.75, 0.85, 0.3, 0, 0.15, 0, 0x8b8578, 20).cyl(0.13, 0.3, 6.8, 0, 3.6, 0, 0xd9d4c6, 18).cyl(0.315, 0.32, 0.3, 0, 0.8, 0, YEL, 18).box(0.44, 0.44, 1.1, 0, 7.05, -0.05, 0xd9d4c6).box(0.46, 0.1, 0.5, 0, 7.1, -0.36, YEL).box(0.3, 0.8, 0.04, 0, 1.1, 0.29, DARK);
  const rotor = new Geo().cyl(0.17, 0.22, 0.3, 0, 0, 0, YEL, 16, Math.PI / 2); for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3; rotor.box(0.26, 1.3, 0.05, Math.sin(a) * 0.8, Math.cos(a) * 0.8, 0, CREAM, 0, 0, -a).box(0.17, 1.2, 0.035, Math.sin(a) * 2, Math.cos(a) * 2, 0, CREAM, 0, 0, -a); }
  m.wind = { body: wind, parts: [{ geo: rotor, anim: (e, t, o) => { o.position.set(0, 7.05, 0.64); o.rotation.z = -e.spin * 0.45; } }] };

  // battery bank
  const accu = new Geo().box(1.8, 0.18, 1.8, 0, 0.09, 0, DARK).box(1.6, 0.14, 1.5, 0, 1.76, 0, DARK).box(0.2, 1.5, 1.4, 0.72, 0.95, 0, TEAL).box(0.2, 1.5, 1.4, -0.72, 0.95, 0, TEAL).box(1.3, 1.4, 0.1, 0, 0.95, -0.65, 0x3b4346); for (const x of [-0.36, 0, 0.36]) for (const z of [-0.3, 0.2]) accu.cyl(0.16, 0.16, 1.4, x, 0.95, z, z > 0 ? 0x4b5659 : 0x3b4346, 16).cyl(0.17, 0.17, 0.08, x, 1.5, z, COPPER, 16);
  accu.box(1.3, 0.05, 0.05, 0, 1.86, -0.3, COPPER).box(1.3, 0.05, 0.05, 0, 1.86, 0.2, COPPER);
  m.accu = { body: accu, parts: [{ geo: new Geo().box(0.1, 1, 0.04, -0.36, 0.5, 0, 0xffffff).box(0.1, 1, 0.04, 0, 0.5, 0, 0xffffff).box(0.1, 1, 0.04, 0.36, 0.5, 0, 0xffffff), glow: 0x4fffb0, always: true, anim: (e, t, o) => { o.position.set(0, 0.32, 0.375); o.scale.y = Math.max(0.01, (e.level || 0) * 1.15); } }] };
  return m;
}

function itemGeos() {
  const g = {}, ore = c => new Geo().add(new THREE.IcosahedronGeometry(0.17, 0), 0, 0.13, 0, c).add(new THREE.IcosahedronGeometry(0.11, 0), 0.12, 0.09, 0.08, c, 1, 1);
  const ingot = c => { const q = new THREE.CylinderGeometry(0.13, 0.19, 0.14, 4, 1); q.rotateY(Math.PI / 4); q.scale(1.5, 1, 0.8); return new Geo().add(q, 0, 0.07, 0, c); };
  g.iron_ore = ore(0xa0583a); g.copper_ore = ore(0x46a884); g.coal = ore(0x202226);
  g.iron_ingot = ingot(0xb9bfc2); g.copper_ingot = ingot(0xd9824a);
  g.crystal = new Geo().add(new THREE.OctahedronGeometry(0.16, 0).scale(0.7, 1.5, 0.7), 0, 0.24, 0, 0x8fe2ff);
  g.plate = new Geo().box(0.42, 0.045, 0.34, 0, 0.03, 0, 0xc9d0d2).box(0.42, 0.045, 0.34, 0.02, 0.08, 0.01, 0xb2babd);
  g.wire = new Geo(); for (let k = 0; k < 3; k++) g.wire.add(new THREE.TorusGeometry(0.15, 0.035, 6, 16), 0, 0.05 + k * 0.05, 0, 0xe08a4a, Math.PI / 2);
  g.gear = new Geo().cyl(0.15, 0.15, 0.09, 0, 0.06, 0, 0xc2a24a, 16).cyl(0.06, 0.06, 0.12, 0, 0.06, 0, 0x3a3a38, 10); for (let k = 0; k < 8; k++) g.gear.box(0.07, 0.09, 0.08, Math.sin(k * Math.PI / 4) * 0.18, 0.06, Math.cos(k * Math.PI / 4) * 0.18, 0xc2a24a, 0, k * Math.PI / 4);
  g.circuit = new Geo().box(0.38, 0.03, 0.3, 0, 0.03, 0, 0x2f8f56).box(0.12, 0.05, 0.12, 0, 0.06, 0, 0x181a1c).box(0.05, 0.05, 0.08, 0.13, 0.06, 0.06, 0xd9b24a).box(0.05, 0.07, 0.05, -0.12, 0.07, -0.07, 0xc9d0d2);
  g.steel = new Geo().box(0.44, 0.04, 0.2, 0, 0.02, 0, 0x7f95a8).box(0.44, 0.14, 0.05, 0, 0.11, 0, 0x7f95a8).box(0.44, 0.04, 0.2, 0, 0.19, 0, 0x7f95a8);
  g.motor = new Geo().cyl(0.14, 0.14, 0.3, 0, 0.15, 0, 0xb84a30, 14, 0, Math.PI / 2).cyl(0.04, 0.04, 0.48, 0, 0.15, 0, 0xc9d0d2, 8, 0, Math.PI / 2).box(0.3, 0.05, 0.3, 0, 0.025, 0, 0x2b3133);
  g.quartz = ore(0xe6dcc2); g.glass = new Geo().box(0.42, 0.34, 0.035, 0, 0.2, 0, 0xa9e2dc, -0.25).box(0.42, 0.34, 0.035, 0, 0.2, 0.09, 0xc8f0ea, -0.25).box(0.4, 0.05, 0.24, 0, 0.025, 0.03, 0x6b5a3a);
  g.chip = new Geo().box(0.34, 0.03, 0.34, 0, 0.03, 0, 0x1d3f7a).box(0.2, 0.05, 0.2, 0, 0.065, 0, 0xc9d0d2).box(0.1, 0.02, 0.1, 0, 0.1, 0, 0x7dffe0); for (let k = 0; k < 5; k++) g.chip.box(0.03, 0.02, 0.42, -0.12 + k * 0.06, 0.02, 0, 0xd9b24a).box(0.42, 0.02, 0.03, 0, 0.02, -0.12 + k * 0.06, 0xd9b24a);
  g.frame = new Geo(); for (const a of [-0.18, 0.18]) { for (const b of [-0.13, 0.13]) g.frame.box(0.05, 0.3, 0.05, a, 0.16, b, 0xd0762f); for (const y of [0.03, 0.29]) g.frame.box(0.05, 0.05, 0.3, a, y, 0, 0xd0762f).box(0.4, 0.05, 0.05, 0, y, a * 0.72, 0xd0762f); }
  g.core_cell = new Geo().cyl(0.13, 0.13, 0.32, 0, 0.19, 0, 0x7dffe0, 14).cyl(0.16, 0.16, 0.06, 0, 0.04, 0, 0xe0651f, 14).cyl(0.16, 0.16, 0.06, 0, 0.35, 0, 0xe0651f, 14);
  return g;
}

function chevronTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#2a2b2b'; x.fillRect(0, 0, 128, 128); for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? '#303232' : '#262727'; x.fillRect(0, k * 16, 128, 15); }
  x.strokeStyle = 'rgba(232,120,60,.6)'; x.lineWidth = 9; x.beginPath(); x.moveTo(40, 80); x.lineTo(64, 50); x.lineTo(88, 80); x.stroke();
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// Belt surface + rails. shape: 0 straight, 1 fed from local +x, -1 fed from local -x. Flow leaves at +z.
function beltGeo(shape) {
  const P = [], U = [], rails = new Geo(), N = shape ? 10 : 1, top = 0.36, hw = 0.62;
  const at = (p, off) => { // off: lateral offset, positive = local +x on a straight belt
    if (!shape) return [off, p * 2 - 1];
    const a = p * Math.PI / 2, rad = 1 + off; // arc around the corner (shape, 1)
    return [shape - shape * Math.sin(a) * rad, 1 - Math.cos(a) * rad];
  };
  for (let k = 0; k < N; k++) {
    const a = k / N, b = (k + 1) / N, A = at(a, -hw), B = at(a, hw), C = at(b, hw), D = at(b, -hw);
    const flip = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0, q = flip ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5], cols = shape ? 6 : 1;
    const mix = (p, r, t) => [p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t];
    for (let m = 0; m < cols; m++) { // several strips across keep the arrows in shape on curves
      const u = m / cols, w = (m + 1) / cols, A1 = mix(A, B, u), B1 = mix(A, B, w), C1 = mix(D, C, w), D1 = mix(D, C, u);
      const quad = [[A1, u, a], [B1, w, a], [C1, w, b], [A1, u, a], [C1, w, b], [D1, u, b]];
      for (const n of q) { P.push(quad[n][0][0], top, quad[n][0][1]); U.push(quad[n][1], quad[n][2] * 2); }
    }
    for (const o of [-0.7, 0.7]) {
      const s = at(a, o), e = at(b, o), len = Math.hypot(e[0] - s[0], e[1] - s[1]) + (shape ? 0.02 : 0);
      rails.box(0.12, 0.26, len, (s[0] + e[0]) / 2, 0.31, (s[1] + e[1]) / 2, YEL, 0, Math.atan2(e[0] - s[0], e[1] - s[1]));
    }
  }
  if (!shape) { for (let k = 0; k < 4; k++) { const z = -0.75 + k * 0.5; rails.cyl(0.055, 0.055, 1.3, 0, 0.27, z, 0x6f7673, 8, 0, Math.PI / 2).bolts([[0.765, 0.33, z, 'x'], [-0.765, 0.33, z, 'x']], 0.024); } rails.box(1.5, 0.05, 0.05, 0, 0.12, -0.7, DARK).box(1.5, 0.05, 0.05, 0, 0.12, 0.7, DARK); }
  if (!shape) rails.box(1.3, 0.12, 1.98, 0, 0.26, 0, DARK).box(0.1, 0.24, 0.1, -0.7, 0.1, -0.7, DARK).box(0.1, 0.24, 0.1, 0.7, 0.1, -0.7, DARK).box(0.1, 0.24, 0.1, -0.7, 0.1, 0.7, DARK).box(0.1, 0.24, 0.1, 0.7, 0.1, 0.7, DARK);
  else rails.box(1.1, 0.12, 1.1, shape * 0.3, 0.26, 0.3, DARK).box(0.1, 0.24, 0.1, -shape * 0.2, 0.1, -0.2, DARK).box(0.1, 0.24, 0.1, shape * 0.7, 0.1, 0.7, DARK);
  const s = new THREE.BufferGeometry();
  s.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); s.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); s.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, n) => (n % 3 === 1 ? 1 : 0)), 3));
  return { surface: s, rails: rails.build() };
}

// InstancedMesh that grows on demand.
class Pool {
  constructor(scene, geo, mat, cast = true, cap = 32) { Object.assign(this, { scene, geo, mat, cast, cap: 0, n: 0 }); this.grow(cap); }
  grow(cap) {
    const old = this.mesh, m = new THREE.InstancedMesh(this.geo, this.mat, cap);
    m.frustumCulled = false; m.castShadow = this.cast; m.receiveShadow = true; m.count = 0;
    if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); if (old.instanceColor) { m.setColorAt(0, new THREE.Color()); m.instanceColor.array.set(old.instanceColor.array); } this.scene.remove(old); old.dispose(); }
    this.mesh = m; this.cap = cap; this.scene.add(m);
  }
  begin() { this.n = 0; }
  push(matrix, color) { if (this.n >= this.cap) this.grow(this.cap * 2); this.mesh.setMatrixAt(this.n, matrix); if (color) this.mesh.setColorAt(this.n, color); this.n++; }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
}

const NOLAMP = new Set(['splitter', 'sorter', 'cross', 'solar', 'wind', 'accu']);
const LAMP = { ok: new THREE.Color(0.2, 2.4, 0.7), noinput: new THREE.Color(2.6, 1.5, 0.1), full: new THREE.Color(0.3, 0.9, 3), nopower: new THREE.Color(2.8, 0.15, 0.08), idle: new THREE.Color(0.25, 0.25, 0.25) };

export class MachineView {
  constructor(scene, mats, factory, world, particles, debris, eye) {
    Object.assign(this, { scene, f: factory, world, particles, debris, eye, version: -1, cols: new Map(), smokeT: 0 });
    this.paint = mats.painted;
    this.models = models(); this.itemGeo = {}; this.glowMats = [];
    for (const type in this.models) {
      const m = this.models[type]; m.pool = new Pool(scene, m.geo = m.body.build(), this.paint);
      for (const p of m.parts) { p.g = p.geo.build(); p.pool = new Pool(scene, p.g, p.glow ? new THREE.MeshBasicMaterial() : this.paint, !p.glow); if (p.glow) p.col = new THREE.Color(p.glow); }
    }
    this.lamps = new Pool(scene, new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial(), false);
    this.beltTex = chevronTexture(); this.beltMat = new THREE.MeshStandardMaterial({ map: this.beltTex, roughness: 0.85 });
    this.belts = [0, 1, -1].map(s => { const g = beltGeo(s); return { s: new Pool(scene, g.surface, this.beltMat, false), r: new Pool(scene, g.rails, this.paint), g }; });
    this.itemMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.45 }); this.glowMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, emissive: 0x38b8ff, emissiveIntensity: 0.7 });
    this.items = {}; const ig = itemGeos();
    for (const id in ITEMS) this.items[id] = new Pool(scene, this.itemGeo[id] = ig[id].build(), id === 'crystal' || id === 'core_cell' ? this.glowMat : this.itemMat, true, 64);
    this.wires = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x101214 })); this.wires.frustumCulled = false; scene.add(this.wires);
    this.o = new THREE.Object3D(); this.root = new THREE.Object3D(); this.root.add(this.o); this.buildGhost();
  }

  buildGhost() {
    this.ghostMat = new THREE.MeshBasicMaterial({ color: 0x55ffb0, transparent: true, opacity: 0.4, depthWrite: false });
    this.ghost = new Pool(this.scene, this.belts[0].g.rails, this.ghostMat, false, 128); this.ghost.mesh.renderOrder = 5;
    const arrow = new THREE.Shape([[-0.3, -0.3], [0, 0.25], [0.3, -0.3], [0, -0.12]].map(p => new THREE.Vector2(...p)));
    this.arrows = new Pool(this.scene, new THREE.ShapeGeometry(arrow).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd060, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthTest: false }), false, 128);
    this.inArrows = new Pool(this.scene, new THREE.ShapeGeometry(arrow).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5cc8ff, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthTest: false }), false, 128);
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.strokeStyle = 'rgba(140,255,205,.8)'; x.lineWidth = 1.5; x.strokeRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 14);
    this.gridMesh = new THREE.Mesh(new THREE.PlaneGeometry(28, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.22, depthWrite: false })); this.gridMesh.visible = false; this.scene.add(this.gridMesh);
    this.reach = new THREE.Mesh(new THREE.RingGeometry(11.85, 12, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.6, depthWrite: false })); this.reach.visible = false; this.scene.add(this.reach);
    this.mark = new THREE.Mesh(new THREE.BoxGeometry(1.98, 1, 1.98), new THREE.MeshBasicMaterial({ color: 0xff4020, transparent: true, opacity: 0.3, depthWrite: false })); this.mark.visible = false; this.scene.add(this.mark);
  }
  splitPorts(i, j, dir) { // blue in at the back, yellow out on the other three sides
    const o = this.o; o.scale.setScalar(1);
    for (let n = 0; n < 4; n++) { const d = (dir + n) % 4, back = n === 2; o.position.set(i * 2 + 1 + DX[d] * 1.35, 0.5, j * 2 + 1 + DZ[d] * 1.35); o.rotation.set(0, (back ? d + 2 : d) * Math.PI / 2, 0); o.updateMatrix(); (back ? this.inArrows : this.arrows).push(o.matrix); }
  }
  ports(i, j, dir, out, all = false) { // blue arrows into the three intakes, optionally the yellow one out of the chute
    const o = this.o; o.scale.setScalar(1);
    for (let n = out || all ? 0 : 1; n < 4; n++) { const d = (dir + n) % 4; o.position.set(i * 2 + 1 + DX[d] * 1.35, 0.5, j * 2 + 1 + DZ[d] * 1.35); o.rotation.set(0, (n || all ? d + 2 : d) * Math.PI / 2, 0); o.updateMatrix(); (n || all ? this.inArrows : this.arrows).push(o.matrix); }
  }
  // cells: [{i,j,dir,ok}]
  showGhost(type, cells) {
    this.ghost.begin(); this.arrows.begin(); this.inArrows.begin();
    const on = !!(type && cells.length);
    this.gridMesh.visible = on; this.reach.visible = on && type === 'mast';
    if (on) {
      this.ghost.geo = type === 'belt' ? this.belts[0].g.rails : this.models[type].geo;
      if (this.ghost.mesh.geometry !== this.ghost.geo) this.ghost.mesh.geometry = this.ghost.geo;
      this.ghostMat.color.set(cells.every(c => c.ok) ? 0x55ffb0 : 0xff5030);
      const o = this.o;
      for (const c of cells) {
        o.position.set(c.i * 2 + 1, 0.02, c.j * 2 + 1); o.rotation.set(0, c.dir * Math.PI / 2, 0); o.scale.setScalar(1.01); o.updateMatrix(); this.ghost.push(o.matrix);
        if (type === 'splitter' || type === 'sorter') this.splitPorts(c.i, c.j, c.dir); else if (type === 'tunnel') { o.position.set(c.i * 2 + 1 - DX[c.dir] * 1.35, 0.5, c.j * 2 + 1 - DZ[c.dir] * 1.35); o.updateMatrix(); this.inArrows.push(o.matrix); } else if (INTAKE.has(type) || SINK.has(type)) this.ports(c.i, c.j, c.dir, false, SINK.has(type));
        if (type !== 'cross' && type !== 'splitter' && type !== 'sorter' && !PASSIVE.has(type) && !SINK.has(type)) { const k = type === 'belt' ? 0 : 1.35; o.position.set(c.i * 2 + 1 + DX[c.dir] * k, 0.5, c.j * 2 + 1 + DZ[c.dir] * k); o.updateMatrix(); this.arrows.push(o.matrix); }
      }
      const l = cells[cells.length - 1]; if (type === 'belt') for (const e of this.f.list) if ((e.type === 'splitter' || e.type === 'sorter') && Math.abs(e.i - l.i) + Math.abs(e.j - l.j) < 6) this.splitPorts(e.i, e.j, e.dir); else if ((INTAKE.has(e.type) || SINK.has(e.type)) && Math.abs(e.i - l.i) + Math.abs(e.j - l.j) < 6) this.ports(e.i, e.j, e.dir, true, SINK.has(e.type));
      o.scale.setScalar(1);
      this.gridMesh.position.set(l.i * 2, 0.045, l.j * 2); this.reach.position.set(l.i * 2 + 1, 0.06, l.j * 2 + 1);
    }
    this.ghost.end(); this.arrows.end(); this.inArrows.end();
  }
  showMark(e) { this.mark.visible = !!e; if (e) { const h = BUILDINGS[e.type].h; this.mark.scale.y = h; this.mark.position.set(e.x, h / 2, e.z); } }

  rebuild() {
    this.version = this.f.version;
    const o = this.o; o.scale.setScalar(1);
    for (const b of this.belts) { b.s.begin(); b.r.begin(); }
    for (const t in this.models) this.models[t].pool.begin();
    const seen = new Set();
    for (const e of this.f.list) {
      o.position.set(e.x, 0.02, e.z); o.rotation.set(0, e.dir * Math.PI / 2, 0); o.updateMatrix();
      seen.add(e.id);
      if (e.type === 'belt') {
        // local +x of a belt facing `dir` points to direction dir+1... for dir 0 (+z) local +x is +x = dir 1
        const b = this.belts[e.curve < 0 ? 0 : e.curve === (e.dir + 1) % 4 ? 1 : 2]; b.s.push(o.matrix); b.r.push(o.matrix);
      } else this.models[e.type].pool.push(o.matrix);
      if (!this.cols.has(e.id)) { const w = e.type === 'mast' ? 0.5 : e.type === 'wind' ? 0.9 : 1.8; this.cols.set(e.id, this.world.addCol(e.x - w / 2, e.x + w / 2, e.z - w / 2, e.z + w / 2, 0, BUILDINGS[e.type].h)); }
    }
    for (const [id, c] of this.cols) if (!seen.has(id)) { this.world.delCol(c); this.cols.delete(id); }
    for (const b of this.belts) { b.s.end(); b.r.end(); }
    for (const t in this.models) this.models[t].pool.end();
    const pts = [];
    for (const [ax, ay, az, bx, by, bz] of this.f.links) for (let q = 0; q < 10; q++) for (const t of [q / 10, (q + 1) / 10]) pts.push(ax + (bx - ax) * t, ay + (by - ay) * t - Math.sin(t * Math.PI) * 0.7, az + (bz - az) * t);
    this.wires.geometry.dispose(); this.wires.geometry = new THREE.BufferGeometry(); this.wires.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.world.refreshMask();
  }

  update(t, dt, light) {
    if (this.version !== this.f.version) this.rebuild();
    const f = this.f, o = this.o, root = this.root, ratio = f.power.ratio, tmp = { x: 0, z: 0 };
    if (f.gridOn) this.beltTex.offset.y = (this.beltTex.offset.y - dt * f.beltSpeed * 2) % 1;
    for (const k in this.items) this.items[k].begin();
    for (const k in this.models) for (const p of this.models[k].parts) p.pool.begin();
    this.lamps.begin();
    this.smokeT -= dt; const puff = this.smokeT <= 0; if (puff) this.smokeT = 0.22;
    const speed = dt * f.beltSpeed * 3.2, col = this.tmpCol ||= new THREE.Color();
    for (const e of f.list) {
      if (e.type === 'belt') {
        for (const it of e.items) {
          f.beltPos(e, it.p, tmp); // glide towards the exact spot so side merges look smooth
          const dx = tmp.x - it.x, dz = tmp.z - it.z, d = Math.hypot(dx, dz), k = d > 3 || d <= speed ? 1 : speed / d;
          it.x += dx * k; it.z += dz * k;
          o.position.set(it.x, 0.375, it.z); o.rotation.set(0, e.dir * Math.PI / 2 + 0.2, 0); o.updateMatrix(); this.items[it.type].push(o.matrix);
        }
        continue;
      }
      const m = this.models[e.type], act = e.type === 'generator' || e.type === 'wind' ? 1 : ratio;
      if (e.active) e.spin += dt * 5 * act;
      root.position.set(e.x, 0.02, e.z); root.rotation.y = e.dir * Math.PI / 2; root.updateMatrix();
      e.heat = (e.heat || 0) + ((e.active ? 1 : 0) - (e.heat || 0)) * Math.min(1, dt * 1.5);
      for (const p of m.parts) {
        o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1); p.anim(e, t, o); o.updateMatrix(); o.scale.setScalar(1); o.matrix.premultiply(root.matrix);
        p.pool.push(o.matrix, p.glow ? col.copy(p.col).multiplyScalar(0.06 + (p.always ? 0.7 : e.heat) * (2.1 + Math.sin(t * 9 + e.id) * 0.35)) : p.ore ? ORE_TINT[e.ore] : undefined);
      }
      if (!NOLAMP.has(e.type)) { o.position.set(e.type === 'mast' ? 0 : 0.78, e.type === 'mast' ? 4.75 : 0.5, e.type === 'mast' ? 0 : 0.9); o.rotation.set(0, 0, 0); o.updateMatrix(); o.matrix.premultiply(root.matrix); this.lamps.push(o.matrix, LAMP[e.status]); }
      if (m.smoke && e.active && puff) { const v = new THREE.Vector3(...m.smoke).applyMatrix4(root.matrix); this.particles.emit(0, v.x, v.y, v.z, light); }
      if ((e.type === 'deepdrill' || (e.type === 'drill' && e.t < 1.25)) && e.active && (e.x - this.eye.x) ** 2 + (e.z - this.eye.z) ** 2 < 900) { // only nearby rigs throw dust and chips
        const c = ORE_TINT[e.ore]; if (Math.random() < dt * 12) this.particles.emit(2, e.x + (Math.random() - 0.5) * 0.5, 0.12, e.z + (Math.random() - 0.5) * 0.5, light * 0.75, [0.45 + c.r, 0.42 + c.g, 0.4 + c.b]);
        if (Math.random() < dt * 5) this.debris.emit(e.ore, e.x, 0.12, e.z, 1, 1.7, 0.08);
      }
      if (e.type === 'assembler' && e.active && Math.random() < dt * 1.6) this.particles.emit(1, e.x, 1.1, e.z);
    }
    for (const k in this.items) this.items[k].end();
    for (const k in this.models) for (const p of this.models[k].parts) p.pool.end();
    this.lamps.end();
  }

  // Render each item and building once into a small picture for the HUD.
  makeIcons(renderer) {
    const S = 96, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.01, 50), rt = new THREE.WebGLRenderTarget(S, S, { samples: 4 });
    scene.add(new THREE.HemisphereLight(0xffffff, 0x665544, 2.6)); const d = new THREE.DirectionalLight(0xffffff, 3.4); d.position.set(2, 4, 3); scene.add(d);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), out = {}, buf = new Uint8Array(S * S * 4), cv = document.createElement('canvas'); cv.width = cv.height = S; const ctx = cv.getContext('2d');
    const shot = (id, geos) => {
      const g = new THREE.Group(); geos.forEach(q => g.add(new THREE.Mesh(q, mat))); scene.add(g);
      const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
      cam.position.copy(c).add(new THREE.Vector3(0.75, 0.62, 1).normalize().multiplyScalar(r / Math.sin(0.245) * 0.93)); cam.lookAt(c);
      renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, S, S, buf); renderer.setRenderTarget(null); scene.remove(g);
      const im = ctx.createImageData(S, S);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = ((S - 1 - y) * S + x) * 4, b = (y * S + x) * 4; for (let k = 0; k < 3; k++) { const v = buf[a + k] / 255; im.data[b + k] = 255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); } im.data[b + 3] = buf[a + 3]; }
      ctx.putImageData(im, 0, 0); out[id] = cv.toDataURL();
    };
    for (const id in this.itemGeo) shot(id, [this.itemGeo[id]]);
    for (const id in this.models) shot(id, id === 'drill' ? [this.models.drill.geo, this.models.drill.parts[0].g.clone().translate(0, 0.9, 0), this.models.drill.parts[1].g.clone().translate(0, 1.76, 0)] : [this.models[id].geo]);
    shot('belt', [this.belts[0].g.rails]);
    rt.dispose();
    return out;
  }
}
