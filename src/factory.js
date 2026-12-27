// Factory simulation. Knows nothing about rendering, so it can be fast-forwarded.
import { BUILDINGS, RECIPES, TECHS, DEPOSITS, ORE_TECH, GRID_POWER, CORE_POWER, WIRING_POWER, RESERVE, CELL, SINK, ONEWAY, PASSIVE } from './data.js';

export const DX = [0, 1, 0, -1], DZ = [1, 0, -1, 0]; // dir 0 = +z (south), 1 = +x, 2 = -z, 3 = -x
export const key = (i, j) => (i + 512) * 1024 + (j + 512);
export const toWorld = i => (i + 0.5) * CELL;
export const toCell = x => Math.floor(x / CELL);

export const HALL = { i0: -12, i1: 11, j0: -8, j1: 7 }; // cells covered by the hall
export const FLAT = { i: 34, j: 30 }; // buildable half extents in cells
export const SOUTH = { x0: -26, x1: -8, z0: 18, z1: 32 }; // southern hall, in metres
const TUNNEL = 6, ACCU = { size: 1200, flow: 40 }; // cells; kWs and kW per battery
const GAP = 0.3, MAST_RANGE = 12, MAST_LINK = 20;

const sum = o => Object.values(o).reduce((a, b) => a + b, 0);

export class Factory {
  constructor() {
    this.grid = new Map(); this.list = []; this.blocked = new Set(); this.core = new Set(); this.ore = new Map();
    this.stock = {}; this.delivered = {}; this.made = {}; this.tech = new Set(); this.research = null;
    this.gridOn = false; this.coreOn = false; this.daylight = 1;
    this.ext = new Set(); this.charge = 0; this.droneT = 0; this.droneN = 0; // finished extensions, stored energy in kWs
    this.power = { supply: 0, demand: 0, ratio: 0 };
    this.links = []; this.version = 0; this.nextId = 1; this.time = 0;
    this.on = () => {}; // events: core, tech, built
    for (const d of DEPOSITS) for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
      const wob = Math.sin((d.i + i) * 2.3 + (d.j + j) * 1.7) * 0.5;
      if (Math.hypot(i, j) <= d.r + wob) this.ore.set(key(d.i + i, d.j + j), d.ore);
    }
  }

  at(i, j) { return this.grid.get(key(i, j)); }
  has(t) { return !t || this.tech.has(t); }
  unlocked(type) { return this.has(BUILDINGS[type].tech); }
  recipes(type) { return (RECIPES[type] || []).filter(r => this.has(r.tech)); }

  // ---------- stock ----------
  add(type, n = 1) { this.stock[type] = (this.stock[type] || 0) + n; }
  canPay(cost, n = 1) { return Object.entries(cost).every(([k, v]) => (this.stock[k] || 0) >= v * n); }
  pay(cost, n = 1) { for (const k in cost) this.stock[k] -= cost[k] * n; }

  // ---------- building ----------
  // Returns null when the cell is fine, otherwise a German reason for the player.
  problem(type, i, j) {
    if (Math.abs(i + 0.5) > FLAT.i || Math.abs(j + 0.5) > FLAT.j) return 'Der Boden ist hier zu uneben';
    const k = key(i, j), old = this.grid.get(k);
    if (this.blocked.has(k) || this.core.has(k)) return 'Hier steht schon etwas';
    if (old && !(old.type === 'belt' && (type === 'belt' || ONEWAY.has(type)))) return 'Hier steht schon etwas';
    if (type === 'wind' && this.roofed(toWorld(i), toWorld(j))) return 'Windräder brauchen freien Himmel';
    if (type === 'drill' || type === 'deepdrill') {
      const o = this.ore.get(k);
      if (!o) return 'Bohrer brauchen eine Erzader';
      if (!this.has(ORE_TECH[o])) return 'Dafür fehlt noch der passende Bohrkopf (Forschung)';
    }
    if (type === 'dispenser' && ![0, 1, 2, 3].some(d => this.core.has(key(i + DX[d], j + DZ[d])))) return 'Die Kernausgabe muss direkt am Kern stehen';
    return null;
  }
  place(type, i, j, dir, extra = {}) {
    const k = key(i, j); let old = this.grid.get(k);
    if (old && old.type !== type) { this.remove(old); old = null; } // a splitter replaces the belt below it
    if (old) { old.dir = dir; this.changed(); return old; } // re-aim an existing belt
    const e = { id: this.nextId++, type, i, j, dir, x: toWorld(i), z: toWorld(j), status: 'idle', active: 0, spin: Math.random() * 6, t: 0, cd: 0 };
    if (type === 'belt') { e.items = []; e.curve = -1; } else { e.in = {}; e.out = {}; }
    if (type === 'drill' || type === 'deepdrill') e.ore = this.ore.get(k);
    if (type === 'tunnel') e.q = []; // items on their way: [type, cells travelled]
    if (type === 'sorter') { e.item = 'iron_ore'; e.next = 0; }
    if (type === 'splitter') e.next = 0;
    if (type === 'cross') e.lane = {}; // out direction -> [item, waiting time]
    if (type === 'assembler') e.recipe = 'gear';
    if (type === 'dispenser') e.item = 'plate';
    Object.assign(e, extra);
    this.grid.set(k, e); this.list.push(e);
    this.changed();
    return e;
  }
  remove(e) {
    this.grid.delete(key(e.i, e.j)); this.list.splice(this.list.indexOf(e), 1);
    if (e.items) for (const it of e.items) this.add(it.type);
    if (e.q) for (const [t] of e.q) this.add(t);
    if (e.lane) for (const d in e.lane) this.add(e.lane[d][0]);
    for (const b of [e.in, e.out]) if (b) for (const k in b) this.add(k, b[k]);
    const cost = BUILDINGS[e.type].cost;
    for (const k in cost) this.add(k, cost[k]);
    this.changed();
  }
  setRecipe(e, id) {
    if (e.recipe !== id) { this.empty(e); e.recipe = id; e.job = null; }
  }
  setItem(e, id) { if (e.item !== id) { this.empty(e); e.item = id; } }
  empty(e) { for (const b of [e.in, e.out]) for (const k in b) { this.add(k, b[k]); delete b[k]; } e.t = 0; }

  changed() {
    this.version++;
    const tunnels = this.list.filter(e => e.type === 'tunnel'); // pair each entrance with the next tunnel ahead that points the same way
    for (const e of tunnels) e.mate = e.role = null;
    const along = e => e.i * DX[e.dir] + e.j * DZ[e.dir], line = e => e.i * DZ[e.dir] + e.j * DX[e.dir];
    tunnels.sort((a, b) => along(a) - along(b));
    tunnels.forEach((a, n) => { if (a.role) return; const b = tunnels.slice(n + 1).find(q => !q.role && q.dir === a.dir && line(q) === line(a)); if (b && along(b) - along(a) <= TUNNEL) { a.role = 'in'; b.role = 'out'; a.mate = b; } });
    for (const e of this.list) if (e.type === 'belt') {
      const feeds = [];
      for (let k = 0; k < 4; k++) {
        if (k === e.dir) continue;
        const n = this.at(e.i + DX[k], e.j + DZ[k]);
        if (n && (n.type === 'cross' ? true : n.type === 'splitter' || n.type === 'sorter' ? n.dir !== k : n.role !== 'in' && !PASSIVE.has(n.type) && !SINK.has(n.type) && n.dir === (k + 2) % 4)) feeds.push(k);
      }
      e.curve = feeds.length === 1 && feeds[0] !== (e.dir + 2) % 4 ? feeds[0] : -1;
    }
    // power network: hall -> masts within reach -> further masts
    const masts = this.list.filter(e => e.type === 'mast');
    for (const m of masts) m.linked = false;
    this.links = [];
    const queue = [];
    const hx0 = HALL.i0 * CELL, hx1 = (HALL.i1 + 1) * CELL, hz0 = HALL.j0 * CELL, hz1 = (HALL.j1 + 1) * CELL;
    for (const m of masts) {
      const px = Math.max(hx0, Math.min(hx1, m.x)), pz = Math.max(hz0, Math.min(hz1, m.z));
      if (Math.hypot(m.x - px, m.z - pz) <= MAST_LINK) { m.linked = true; queue.push(m); if (px !== m.x || pz !== m.z) this.links.push([px, 8.5, pz, m.x, 4.7, m.z]); }
    }
    while (queue.length) {
      const a = queue.shift();
      for (const m of masts) if (!m.linked && Math.hypot(m.x - a.x, m.z - a.z) <= MAST_LINK) { m.linked = true; queue.push(m); this.links.push([a.x, 4.7, a.z, m.x, 4.7, m.z]); }
    }
    this.masts = masts.filter(m => m.linked);
    for (const e of this.list) e.powered = this.covered(e.x, e.z);
  }
  roofed(x, z) {
    return (x >= HALL.i0 * CELL && x <= (HALL.i1 + 1) * CELL && z >= HALL.j0 * CELL && z <= (HALL.j1 + 1) * CELL) || (this.ext.has('southhall') && x >= SOUTH.x0 && x <= SOUTH.x1 && z >= SOUTH.z0 && z <= SOUTH.z1);
  }
  covered(x, z) {
    if (this.roofed(x, z)) return true;
    return (this.masts || []).some(m => Math.hypot(m.x - x, m.z - z) <= MAST_RANGE);
  }

  // ---------- item flow ----------
  // Offer one item to cell (i,j); `from` is the direction from that cell back to the giver.
  give(i, j, from, type, ox, oz) {
    const k = key(i, j);
    if (this.core.has(k)) {
      if (!this.coreOn) return false;
      this.add(type); this.delivered[type] = (this.delivered[type] || 0) + 1; this.on('core', type);
      return true;
    }
    const e = this.grid.get(k);
    if (!e) return false;
    if (e.type === 'belt') {
      if (from === e.dir) return false;
      const p = from === (e.dir + 2) % 4 || from === e.curve ? 0 : 0.5;
      for (const it of e.items) if (Math.abs(it.p - p) < GAP) return false;
      const it = { type, p, x: ox, z: oz };
      let n = e.items.findIndex(q => q.p < p); if (n < 0) n = e.items.length;
      e.items.splice(n, 0, it);
      return true;
    }
    if (e.type === 'cross') { const out = (from + 2) % 4; if (e.lane[out]) return false; e.lane[out] = [type, 0]; return true; }
    if (e.type === 'exporter') { // pneumatic post: straight into the stock, counts as delivered
      if (!e.powered || !this.coreOn || this.power.ratio <= 0 || e.cd > 0) return false;
      this.add(type); this.delivered[type] = (this.delivered[type] || 0) + 1; e.sent = (e.sent || 0) + 1; e.last = type; e.cd = 0.12; e.t = 0.9; this.on('core', type); return true;
    }
    if (from === e.dir && e.type !== 'generator') return false;
    if (e.type === 'tunnel') { // only the entrance swallows items
      if (e.role !== 'in' || from !== (e.dir + 2) % 4 || (e.q.length && e.q[e.q.length - 1][1] < GAP)) return false;
      e.q.push([type, 0]); return true;
    }
    if (e.type === 'store') { if (sum(e.out) >= 200) return false; e.out[type] = (e.out[type] || 0) + 1; return true; }
    if (e.type === 'splitter' || e.type === 'sorter') {
      if (from !== (e.dir + 2) % 4 || sum(e.in) >= 1) return false;
      e.in[type] = 1; return true;
    }
    if (e.type === 'generator') {
      if (type !== 'coal' || (e.in.coal || 0) >= 5) return false;
      e.in.coal = (e.in.coal || 0) + 1; return true;
    }
    const rs = e.type === 'assembler' ? this.recipes('assembler').filter(r => r.id === e.recipe) : this.recipes(e.type);
    for (const r of rs) if (r.in[type]) {
      if ((e.in[type] || 0) >= r.in[type] * 2 + 1) return false;
      e.in[type] = (e.in[type] || 0) + 1; return true;
    }
    return false;
  }
  push(e, dir, type) { return this.give(e.i + DX[dir], e.j + DZ[dir], (dir + 2) % 4, type, e.x + DX[dir] * 0.95, e.z + DZ[dir] * 0.95); }

  // World position of progress p on a belt (straight or quarter arc).
  beltPos(e, p, out) {
    const dx = DX[e.dir], dz = DZ[e.dir];
    if (e.curve < 0) { out.x = e.x + dx * (p * 2 - 1); out.z = e.z + dz * (p * 2 - 1); return out; }
    const kx = DX[e.curve], kz = DZ[e.curve], a = p * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
    out.x = e.x + kx + dx - dx * c - kx * s; out.z = e.z + kz + dz - dz * c - kz * s;
    return out;
  }

  step(dt) {
    this.time += dt;
    // power balance (uses last frame's activity, which is accurate enough)
    let demand = 0, supply = this.gridOn ? GRID_POWER + (this.wiring ? WIRING_POWER : 0) + (this.ignited ? CORE_POWER + (this.tech.has('resonance') ? 200 : 0) : 0) + (this.ext.has('roofsolar') ? 60 * this.daylight : 0) : 0, accus = 0;
    const lean = this.tech.has('lean') ? 0.8 : 1;
    for (const e of this.list) {
      const p = BUILDINGS[e.type].power; if (e.type === 'accu' && e.powered) accus++;
      if (!p || !e.powered) continue;
      if (e.type === 'generator') {
        if (e.t <= 0 && (e.in.coal || 0) > 0) { e.in.coal--; e.t = 8; }
        if (e.t > 0) { e.t -= dt; supply -= p * (this.ext.has('cooling') ? 1.5 : 1); e.active = 1; e.status = 'ok'; } else { e.active = 0; e.status = 'noinput'; }
      } else if (e.type === 'solar') { e.active = this.daylight; supply -= p * this.daylight * (this.tech.has('solar2') ? 2 : 1); e.status = this.daylight > 0.05 ? 'ok' : 'idle'; } else if (e.type === 'wind') { const w = 1 + Math.sin(this.time * 0.13 + e.id) * 0.2; e.active = 1; e.status = 'ok'; supply -= p * w; } else if (e.active) demand += p * lean;
    }
    if (this.ext.has('hangar') && this.gridOn) demand += 15 * lean;
    const cap = accus * ACCU.size, flow = accus * ACCU.flow; this.charge = Math.min(this.charge, cap);
    if (this.gridOn && accus) {
      if (supply >= demand) this.charge = Math.min(cap, this.charge + Math.min(supply - demand, flow) * dt);
      else { const give = Math.min(demand - supply, flow, this.charge / dt); supply += give; this.charge -= give * dt; }
    }
    this.power = { supply, demand, ratio: demand <= 0 ? (supply > 0 ? 1 : 0) : Math.min(1, supply / demand), stored: this.charge, cap };
    const speed = dt * this.power.ratio * (this.tech.has('overclock') ? 1.5 : 1);
    if (this.ext.has('hangar') && this.gridOn) { // drones bring ore from every vein that has been opened up
      this.droneT += dt * this.power.ratio; if (this.droneT >= 1) { this.droneT -= 1; const open = Object.keys(ORE_TECH).filter(o => this.has(ORE_TECH[o])); this.add(open[this.droneN++ % open.length]); }
    }

    if (this.research && this.gridOn) {
      this.research.t += dt * (this.ext.has('labwing') ? 2 : 1);
      if (this.research.t >= TECHS[this.research.id].time) { const id = this.research.id; this.research = null; this.tech.add(id); this.version++; this.on('tech', id); }
    }

    const v = this.beltSpeed * dt * (this.gridOn ? 1 : 0);
    for (const e of this.list) {
      if (e.type === 'belt') {
        const its = e.items;
        let max = 1;
        for (let n = 0; n < its.length; n++) { const it = its[n]; it.p = Math.max(it.p, Math.min(max, it.p + v)); max = it.p - GAP; }
        if (its.length && its[0].p >= 1 && this.give(e.i + DX[e.dir], e.j + DZ[e.dir], (e.dir + 2) % 4, its[0].type, its[0].x, its[0].z)) its.shift();
        continue;
      }
      if (e.type === 'tunnel') {
        const far = e.mate ? Math.abs(e.mate.i - e.i) + Math.abs(e.mate.j - e.j) : 0; let max = far;
        for (const l of e.q) { l[1] = Math.max(l[1], Math.min(max, l[1] + v)); max = l[1] - GAP; }
        if (far && e.q.length && e.q[0][1] >= far && this.push(e.mate, e.dir, e.q[0][0])) e.q.shift();
        e.status = e.role ? 'ok' : 'noinput'; continue;
      }
      if (e.type === 'sorter') {
        const type = Object.keys(e.in)[0];
        if (type === e.item) { if (this.push(e, e.dir, type)) delete e.in[type]; } else if (type) for (let n = 0; n < 2; n++) if (this.push(e, (e.dir + [1, 3][(e.next + n) % 2]) % 4, type)) { delete e.in[type]; e.next = (e.next + n + 1) % 2; break; }
        e.status = type ? 'ok' : 'idle'; continue;
      }
      if (e.type === 'splitter') {
        const type = Object.keys(e.in)[0];
        if (type) for (let n = 0; n < 3; n++) {
          const d = (e.dir + [0, 1, 3][(e.next + n) % 3]) % 4;
          if (this.push(e, d, type)) { delete e.in[type]; e.next = (e.next + n + 1) % 3; break; }
        }
        continue;
      }
      if (e.type === 'cross') { for (const d in e.lane) { const l = e.lane[d]; l[1] += v; if (l[1] >= 0.35 && this.push(e, +d, l[0])) delete e.lane[d]; } continue; }
      if (e.type === 'mast') { e.status = e.linked ? 'ok' : 'nopower'; continue; }
      if (e.type === 'accu') { e.active = e.powered && this.charge > 1 ? 1 : 0; e.level = cap ? this.charge / cap : 0; e.status = !e.powered ? 'nopower' : e.level > 0.98 ? 'full' : 'ok'; continue; }
      if (e.type === 'generator' || e.type === 'solar' || e.type === 'wind') { if (!e.powered) { e.active = 0; e.status = 'nopower'; } continue; }

      if (e.type === 'exporter') { e.cd -= dt * this.power.ratio; e.t -= dt; e.active = e.powered && e.t > 0 ? 1 : 0; e.status = !e.powered || !this.gridOn ? 'nopower' : e.active ? 'ok' : 'noinput'; continue; }

      // producers: push finished goods out first
      e.cd -= dt;
      if (e.cd <= 0) for (const k in e.out) if (this.push(e, e.dir, k)) { if (--e.out[k] <= 0) delete e.out[k]; e.cd = e.type === 'store' ? 0.1 : 0.2; break; }
      if (e.type === 'store') { const n = sum(e.out); e.active = n > 0 ? 1 : 0; e.level = n / 200; e.status = n >= 200 ? 'full' : n ? 'ok' : 'noinput'; continue; }
      if (!e.powered || !this.gridOn) { e.active = 0; e.status = 'nopower'; continue; }
      const full = sum(e.out) >= 4;
      if (e.type === 'drill') {
        e.active = full ? 0 : 1; e.status = full ? 'full' : 'ok';
        if (!full) { e.t += speed * (this.tech.has('drill2') ? 1.6 : 1); if (e.t >= 2) { e.t = 0; this.make(e, e.ore, 1); } }
      } else if (e.type === 'deepdrill') {
        e.active = full ? 0 : 1; e.status = full ? 'full' : 'ok';
        if (!full) { e.t += speed * (this.tech.has('drill2') ? 1.6 : 1); if (e.t >= 2 / 3) { e.t -= 2 / 3; this.make(e, e.ore, 1); } }
      } else if (e.type === 'dispenser') {
        const ok = (this.stock[e.item] || 0) > (RESERVE[e.item] || 0);
        e.active = full || !ok ? 0 : 1; e.status = full ? 'full' : ok ? 'ok' : 'noinput';
        if (e.active) { e.t += speed; if (e.t >= (this.tech.has('dispense') ? 0.3 : 0.7)) { e.t = 0; this.stock[e.item]--; e.out[e.item] = (e.out[e.item] || 0) + 1; } }
      } else {
        const rs = this.recipes(e.type);
        if (!e.job && !full) {
          const r = rs.find(q => (e.type !== 'assembler' || q.id === e.recipe) && Object.entries(q.in).every(([k, n]) => (e.in[k] || 0) >= n));
          if (r) { for (const k in r.in) if ((e.in[k] -= r.in[k]) <= 0) delete e.in[k]; e.job = r.id; e.t = 0; }
        }
        if (e.job) {
          const r = rs.find(q => q.id === e.job);
          e.active = 1; e.status = 'ok'; e.t += speed;
          if (e.t >= r.time) { for (const k in r.out) this.make(e, k, r.out[k]); if (this.tech.has('yield') && (e.type === 'furnace' || e.type === 'arc') && (e.extra = (e.extra || 0) + 1) >= 4) { e.extra = 0; this.make(e, r.id, 1); } e.job = null; e.t = 0; }
        } else { e.active = 0; e.status = full ? 'full' : 'noinput'; }
      }
    }
  }
  get beltSpeed() { return this.tech.has('fastbelt2') ? 2.6 : this.tech.has('fastbelt') ? 1.8 : 1; }
  make(e, type, n) { e.out[type] = (e.out[type] || 0) + n; this.made[type] = (this.made[type] || 0) + n; }

  // ---------- research ----------
  techState(id) {
    if (this.tech.has(id)) return 'done';
    if (this.research?.id === id) return 'active';
    return (TECHS[id].req || []).every(r => this.tech.has(r)) ? 'open' : 'locked';
  }
  startResearch(id) {
    if (this.research || this.techState(id) !== 'open' || !this.canPay(TECHS[id].cost)) return false;
    this.pay(TECHS[id].cost); this.research = { id, t: 0 };
    return true;
  }

  // ---------- save ----------
  save() {
    return {
      stock: this.stock, delivered: this.delivered, made: this.made, tech: [...this.tech], research: this.research, gridOn: this.gridOn, coreOn: this.coreOn, charge: this.charge,
      list: this.list.map(e => ({ type: e.type, i: e.i, j: e.j, dir: e.dir, recipe: e.recipe, item: e.item, sent: e.sent, in: e.in, out: e.out, t: e.t, job: e.job, lane: e.lane, q: e.q, items: e.items?.map(q => [q.type, +q.p.toFixed(3)]) })),
    };
  }
  load(s) {
    this.stock = s.stock; this.delivered = s.delivered; this.made = s.made; this.tech = new Set(s.tech); this.research = s.research; this.gridOn = s.gridOn; this.coreOn = s.coreOn; const charge = s.charge || 0;
    for (const b of s.list) {
      if (!BUILDINGS[b.type]) continue;
      const { type, i, j, dir, items, ...rest } = b;
      for (const k in rest) if (rest[k] === undefined || rest[k] === null) delete rest[k];
      const e = this.place(type, i, j, dir, rest);
      if (items) e.items = items.map(([t, p]) => ({ type: t, p, x: e.x, z: e.z }));
    }
    this.changed(); this.charge = charge;
  }
}
