// First-person robot: movement, collisions, battery and the visible arm.
import * as THREE from 'three';
import { Geo, clamp, lerp } from './gfx.js';
import { height, insideHall, SPOTS } from './world.js';
import { DX, DZ, toCell } from './factory.js';

const R = 0.34, TALL = 1.75, EYE = 1.58, STEP = 0.5;

export class Player {
  constructor(game) {
    this.g = game; this.pos = new THREE.Vector3(-19, 0, -11.6); this.vel = new THREE.Vector3(); this.yaw = Math.PI; this.pitch = 0;
    this.ground = true; this.battery = 14; this.bob = 0; this.eye = EYE; this.step = 0; this.jet = false; this.sway = 0; this.act = 0; this.stepY = 0;
  }
  get max() { const t = this.g.factory.tech; return t.has('battery2') ? 400 : t.has('battery') ? 200 : 100; }

  blockedAt(x, z, y, tall = TALL) {
    for (const c of this.g.world.near(x, z)) if (x + R > c.x0 && x - R < c.x1 && z + R > c.z0 && z - R < c.z1 && c.y1 > y + STEP && c.y0 < y + tall) return c;
    return null;
  }
  floorAt(x, z, y) {
    let f = height(x, z);
    for (const c of this.g.world.near(x, z)) if (x + R * 0.8 > c.x0 && x - R * 0.8 < c.x1 && z + R * 0.8 > c.z0 && z - R * 0.8 < c.z1 && c.y1 <= y + STEP && c.y1 > f) f = c.y1;
    return f;
  }

  update(dt, inp) {
    const g = this.g, low = this.battery < 5 && !g.factory.gridOn, sprint = inp.sprint && !low && inp.my > 0.1;
    const sp = (sprint ? 7.4 : 4.3) * (g.flags.charged ? 1 : 0.72) * (g.factory.tech.has('legs') ? 1.25 : 1);
    const len = Math.max(1, Math.hypot(inp.mx, inp.my)), mx = inp.mx / len, my = inp.my / len, s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const wx = (-s * my + c * mx) * sp, wz = (-c * my - s * mx) * sp, k = 1 - Math.exp(-dt * (this.ground ? 11 : 3));
    this.vel.x += (wx - this.vel.x) * k; this.vel.z += (wz - this.vel.z) * k;

    // belts carry the player along
    let cx = 0, cz = 0;
    const e = this.ground && g.factory.gridOn && g.factory.at(toCell(this.pos.x), toCell(this.pos.z));
    if (e && e.type === 'belt' && this.pos.y > 0.2 && this.pos.y < 0.7) { const v = g.factory.tech.has('fastbelt') ? 3.6 : 2; cx = DX[e.dir] * v; cz = DZ[e.dir] * v; }

    const steps = Math.max(1, Math.ceil(Math.hypot(this.vel.x + cx, this.vel.z + cz) * dt / 0.2));
    for (let n = 0; n < steps; n++) {
      const nx = this.pos.x + (this.vel.x + cx) * dt / steps, nz = this.pos.z + (this.vel.z + cz) * dt / steps;
      const stuck = this.blockedAt(this.pos.x, this.pos.z, this.pos.y);
      if (stuck) { // a machine was built around us: slide out on the shortest side
        const o = [[stuck.x0 - R - 0.01, this.pos.z], [stuck.x1 + R + 0.01, this.pos.z], [this.pos.x, stuck.z0 - R - 0.01], [this.pos.x, stuck.z1 + R + 0.01]];
        o.sort((a, b) => Math.hypot(a[0] - this.pos.x, a[1] - this.pos.z) - Math.hypot(b[0] - this.pos.x, b[1] - this.pos.z));
        const free = o.find(q => !this.blockedAt(q[0], q[1], this.pos.y)) || o[0]; this.pos.x = free[0]; this.pos.z = free[1]; break;
      }
      const climb = (x, z) => height(x, z) - height(this.pos.x, this.pos.z) > 1.3 * Math.hypot(x - this.pos.x, z - this.pos.z) + 0.001;
      if (!this.blockedAt(nx, this.pos.z, this.pos.y) && !climb(nx, this.pos.z)) this.pos.x = nx; else this.vel.x = 0;
      if (!this.blockedAt(this.pos.x, nz, this.pos.y) && !climb(this.pos.x, nz)) this.pos.z = nz; else this.vel.z = 0;
    }
    const lim = 118; this.pos.x = clamp(this.pos.x, -lim, lim); this.pos.z = clamp(this.pos.z, -lim, lim);

    // vertical
    const floor = this.floorAt(this.pos.x, this.pos.z, this.pos.y);
    if (inp.jumpPressed && this.ground) { this.vel.y = 5.4; this.ground = false; g.audio.play('jump'); }
    this.jet = !this.ground && inp.jump && this.vel.y < 3 && g.factory.tech.has('jets') && this.battery > 1;
    if (this.jet) { this.vel.y = Math.min(4, this.vel.y + 26 * dt); this.battery -= dt * 3; }
    const before = this.pos.y;
    if (this.ground && this.vel.y <= 0 && floor > this.pos.y - 0.55) { this.stepY += this.pos.y - floor; this.pos.y = floor; this.vel.y = 0; } else {
      this.vel.y -= 14 * dt; this.pos.y += this.vel.y * dt; this.ground = false;
      if (this.vel.y > 0) for (const q of g.world.near(this.pos.x, this.pos.z)) if (this.pos.x + R > q.x0 && this.pos.x - R < q.x1 && this.pos.z + R > q.z0 && this.pos.z - R < q.z1 && q.y0 >= before + TALL - 0.1 && this.pos.y + TALL > q.y0) { this.pos.y = q.y0 - TALL; this.vel.y = 0; }
      if (this.pos.y <= floor && this.vel.y <= 0) { this.pos.y = floor; if (this.vel.y < -4) g.audio.play('land'); this.vel.y = 0; this.ground = true; }
    }
    if (Math.abs(this.stepY) > 0.6) this.stepY = 0;
    this.stepY = lerp(this.stepY, 0, Math.min(1, dt * 12));

    const v = Math.hypot(this.vel.x, this.vel.z);
    if (this.ground && v > 0.5) {
      this.bob += dt * v * 1.55; const n = Math.floor(this.bob / Math.PI);
      if (n !== this.step) { this.step = n; g.audio.step(insideHall(this.pos.x, this.pos.z), this.pos.y > 0.3); }
    }
    this.sway = lerp(this.sway, inp.mx, Math.min(1, dt * 6));

    // battery: moving and working drain it, the dock and connected masts recharge it. A full one lasts about ten minutes of walking.
    const rate = this.charging = g.flags.charged ? this.charger() : 0, was = this.battery;
    if (rate) this.battery += dt * rate; else if (g.flags.charged) this.battery -= dt * (0.03 + v * 0.03 * (sprint ? 1.6 : 1) + (this.mining ? 0.25 : 0)); else this.battery -= dt * (0.028 + v * 0.022 * (sprint ? 1.5 : 1));
    if (!rate && g.factory.tech.has('skin') && !g.inside) this.battery += dt * 0.6 * g.factory.daylight;
    this.battery = clamp(this.battery, 0, this.max);
    if (g.flags.charged && was > this.max * 0.2 && this.battery <= this.max * 0.2) { g.hud.toast('Akku bei 20 %. Lade an der Ladestation oder direkt neben einem Strommast.', true); g.audio.play('no'); }
  }

  charger() { // charge per second at the spot where the robot stands
    const f = this.g.factory, p = this.pos; if (!f.gridOn) return 0;
    if (Math.hypot(p.x - SPOTS.dock.x, p.z - SPOTS.dock.z) < 2.4) return 12;
    if (f.ext.has('gate') && Math.abs(p.x) < 6 && Math.abs(p.z - 14) < 1.8) return 12;
    return f.list.some(e => e.type === 'mast' && e.linked && Math.hypot(p.x - e.x, p.z - e.z) < 2.6) ? 6 : 0;
  }
  camera(cam) {
    const m = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 4) * (this.ground ? 1 : 0);
    cam.position.set(this.pos.x, this.pos.y + EYE + this.stepY + Math.abs(Math.sin(this.bob)) * 0.05 * m, this.pos.z);
    this.jolt = (this.jolt || 0) * 0.8; cam.rotation.set(this.pitch - this.jolt, this.yaw, -this.sway * 0.012 + Math.sin(this.bob) * 0.004 * m, 'YXZ');
  }
}

// Old robot hand holding a build tool, drawn in its own pass so it never clips into walls.
export class Arm {
  constructor(mats) {
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(52, 1, 0.01, 10);
    const y = 0xbb521c, d = 0x2b3133, s = 0x8c938f, g = new Geo();
    g.cyl(0.055, 0.075, 0.42, 0, 0, 0.12, y, 16, Math.PI / 2).cyl(0.045, 0.045, 0.12, 0, 0, -0.14, d, 14, Math.PI / 2).cyl(0.062, 0.062, 0.03, 0, 0, -0.1, s, 14, Math.PI / 2);
    g.box(0.115, 0.05, 0.13, 0, 0.005, -0.25, y).cyl(0.012, 0.012, 0.4, 0.06, 0.035, 0.1, 0xb4632c, 8, Math.PI / 2).cyl(0.012, 0.012, 0.4, -0.06, 0.03, 0.1, d, 8, Math.PI / 2);
    for (let k = 0; k < 3; k++) g.box(0.026, 0.028, 0.08, -0.04 + k * 0.04, 0.012, -0.345, s).box(0.025, 0.065, 0.028, -0.04 + k * 0.04, -0.018, -0.392, d);
    g.box(0.03, 0.032, 0.08, -0.075, -0.012, -0.275, s, 0, 0.5);
    g.cyl(0.03, 0.036, 0.22, 0.01, -0.052, -0.36, d, 14, Math.PI / 2).cyl(0.04, 0.04, 0.03, 0.01, -0.052, -0.46, s, 14, Math.PI / 2);
    this.m = new THREE.Group(); this.m.add(g.mesh(mats.arm, false));
    this.tip = new THREE.MeshBasicMaterial({ color: 0x4fffb8 }); const t = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 14), this.tip); t.rotation.x = Math.PI / 2; t.position.set(0.01, -0.052, -0.482); this.m.add(t);
    this.bit = new Geo().cyl(0.005, 0.026, 0.24, 0, 0, -0.12, 0xb9bfbc, 6, -Math.PI / 2).box(0.056, 0.012, 0.016, 0, 0, -0.05, d, 0, 0, 0.4).box(0.046, 0.012, 0.016, 0, 0, -0.09, d, 0, 0, 1.4).box(0.036, 0.012, 0.016, 0, 0, -0.13, d, 0, 0, 2.4).mesh(mats.arm, false); this.bit.position.set(0.005, -0.03, -0.54); this.m.add(this.bit);
    this.scene.add(this.m); this.hemi = new THREE.HemisphereLight(0xffffff, 0x443322, 1); this.key = new THREE.DirectionalLight(0xffffff, 1); this.key.position.set(-1, 2, 1.5); this.scene.add(this.hemi, this.key); this.kick = 0; this.up = 0; this.work = 0;
  }
  update(p, dt, light, color, visible, env) {
    this.up = lerp(this.up, visible ? 1 : 0, Math.min(1, dt * 6)); this.kick = lerp(this.kick, p.act, Math.min(1, dt * 14)); p.act = Math.max(0, p.act - dt * 5);
    const m = Math.min(1, Math.hypot(p.vel.x, p.vel.z) / 4);
    this.m.position.set(0.3 + Math.sin(p.bob) * 0.009 * m - p.sway * 0.012, -0.25 + Math.abs(Math.cos(p.bob)) * 0.011 * m - (1 - this.up) * 0.35 - clamp(p.vel.y, -4, 4) * 0.005, -0.52 - this.kick * 0.07);
    // while mining the arm leans into the rock, hammers fast and jerks back with every hit
    this.work = lerp(this.work, p.mining ? 1 : 0, Math.min(1, dt * 9)); this.t = (this.t || 0) + dt; const buzz = this.work * Math.sin(this.t * 95) * 0.006;
    this.m.position.x -= this.work * 0.1; this.m.position.y += this.work * 0.08 + buzz; this.m.position.z -= this.work * 0.2 - this.work * this.kick * 0.12 + buzz;
    this.m.rotation.set(0.1 + this.kick * 0.12 - this.work * 0.12, 0.16 + this.work * 0.1, -0.12 + p.sway * 0.05); this.bit.rotation.z = this.t * 30 * (this.work > 0.1 ? 1 : 0); this.bit.scale.z = 0.35 + this.work * 0.65;
    this.hemi.intensity = 0.25 + light * 1.5; this.key.intensity = 0.2 + light * 2.2; this.tip.color.set(color); this.scene.environment = env; this.scene.environmentIntensity = 0.1 + light * 0.4;
  }
}
