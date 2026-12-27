// Pooled rock chips that fly, bounce, come to rest and shrink away.
import * as THREE from 'three';
import { rockGeo, ORE_LOOK, height } from './world.js';

export class Debris {
  constructor(scene, mat, n = 140) {
    this.n = n; this.i = 0; this.o = new THREE.Object3D(); this.list = Array.from({ length: n }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), s: 0, to: null }));
    const g = rockGeo(1, 1); // tinted per chip
    this.m = new THREE.InstancedMesh(g, mat, n); this.m.frustumCulled = false; this.m.castShadow = true; scene.add(this.m);
    this.col = Object.fromEntries(Object.entries(ORE_LOOK).map(([k, c]) => [k, c.map(q => new THREE.Color(q).multiplyScalar(1.25))])); this.hide();
  }
  hide() { this.o.scale.setScalar(0); this.o.updateMatrix(); for (let k = 0; k < this.n; k++) { this.m.setMatrixAt(k, this.o.matrix); this.m.setColorAt(k, this.col.coal[0]); } }
  // power: launch speed; to: chips fly to this moving point (the player) after a moment
  emit(ore, x, y, z, count, power = 2.4, size = 0.12, to = null) {
    for (let k = 0; k < count; k++) {
      const i = this.i = (this.i + 1) % this.n, q = this.list[i], a = Math.random() * 6.3, h = power * (0.3 + Math.random() * 0.6);
      q.p.set(x + Math.cos(a) * 0.12, y, z + Math.sin(a) * 0.12); q.v.set(Math.cos(a) * h, power * (0.7 + Math.random() * 0.7), Math.sin(a) * h); q.r.set(a, h, a * 2); q.w.set(h * 4, a, -h * 3); q.s = size * (0.45 + Math.random()); q.life = to ? 0.75 + Math.random() * 0.2 : 1.8 + Math.random(); q.to = to;
      this.m.setColorAt(i, this.col[ore][Math.random() < 0.6 ? 1 : 0]);
    }
    this.m.instanceColor.needsUpdate = true;
  }
  update(dt) {
    let any = false;
    for (let k = 0; k < this.n; k++) {
      const q = this.list[k]; if (q.life <= 0) continue; any = true; q.life -= dt;
      if (q.to && q.life < 0.3) q.p.lerp(this.o.position.copy(q.to).setY(q.to.y + 1), Math.min(1, dt * 11));
      else { q.v.y -= 11 * dt; q.p.addScaledVector(q.v, dt); const f = height(q.p.x, q.p.z) + q.s * 0.3; if (q.p.y < f) { q.p.y = f; q.v.y *= -0.3; q.v.x *= 0.55; q.v.z *= 0.55; q.w.multiplyScalar(0.5); } }
      q.r.addScaledVector(q.w, dt); this.o.position.copy(q.p); this.o.rotation.set(q.r.x, q.r.y, q.r.z); this.o.scale.setScalar(q.life <= 0 ? 0 : q.s * Math.min(1, q.life * 4)); this.o.updateMatrix(); this.m.setMatrixAt(k, this.o.matrix);
    }
    this.m.visible = any; if (any) this.m.instanceMatrix.needsUpdate = true;
  }
}
