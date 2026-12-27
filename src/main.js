// Game: ties simulation, world, player, story and interface together.
import * as THREE from 'three';
import { JOBS, ONEWAY, PASSIVE, BUILDINGS, BUILD_ORDER, TECHS, ITEMS, LOGS, INTRO, BOOT, OUTRO, START_STOCK, ORE_TECH, INTAKE, SINK, REPAIRS, EXTENSIONS } from './data.js';
import { Backup, pack, unpack } from './backup.js';
import { Shared, WORLD } from './shared.js';
import { ACTIONS, SLOTS, CONTROL_PREFS, applyTouch, arrange } from './controls.js';
import { Geo, Sky, makeRain, Particles, makeBolt, lerp, clamp, smooth } from './gfx.js';
import { Factory, DX, DZ, key, toCell, toWorld } from './factory.js';
import { World, SPOTS, ROOF_HOLES, insideHall } from './world.js';
import { MachineView } from './machines.js';
import { Player, Arm } from './player.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { Debris } from './debris.js';
import { GOALS } from './story.js';
import { makeMaterials, weather } from './materials.js';
import { PLOTS } from './annex.js';
import { Post } from './post.js';

const SAVE = 'corefactory-save-v1', PREFS = 'corefactory-prefs-v1', DAY = 900; // seconds per day
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage may be blocked */ } };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

class Game {
  constructor() {
    const url = new URLSearchParams(location.search), coarse = matchMedia('(pointer: coarse)').matches;
    this.prefs = { vol: 0.7, music: 1, rain: 1, q: coarse ? 0 : 1, ...CONTROL_PREFS(), ...read(PREFS) };
    if (url.has('q')) this.prefs.q = clamp(+url.get('q') || 0, 0, 2);
    const q = this.quality = +this.prefs.q;
    this.canvas = document.getElementById('view');
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: q > 0, powerPreference: 'high-performance' });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.autoClear = false; r.shadowMap.enabled = true; r.shadowMap.type = q > 0 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap; r.shadowMap.autoUpdate = false;
    this.scale = 1; this.maxRatio = Math.min(devicePixelRatio || 1, [coarse ? 1.5 : 1, 1.35, 2][q]);
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0x000000, 0.004); this.cam = new THREE.PerspectiveCamera(72, 1, 0.08, 1400);

    Geo.fine = q > 0; this.mats = makeMaterials(q, ROOF_HOLES); this.post = q > 0 ? new Post(r, q, ROOF_HOLES) : null; this.factory = new Factory(); this.sky = new Sky(this.scene);
    this.world = new World(this.scene, this.mats, this.factory, q); this.particles = new Particles(this.scene);
    this.debris = new Debris(this.scene, this.mats.rock); this.view = new MachineView(this.scene, this.mats, this.factory, this.world, this.particles, this.debris, this.cam.position);
    this.rain = makeRain({ hx: 24, hz: 16 }, ROOF_HOLES); this.scene.add(this.rain);
    this.rain.userData.u.holes.value = weather.holes.value; if (this.post) this.post.aoU.holes.value = weather.holes.value; // one list, so a mended hole closes everywhere

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x5a4a38, 1); this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true;
    const s = this.sun.shadow; s.mapSize.setScalar([1024, 2048, 3072][q]); Object.assign(s.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 260 }); s.bias = -0.0004; s.normalBias = 0.06;
    this.lamp = new THREE.SpotLight(0xffe2b0, 0, 34, 0.62, 0.65, 1.3); this.lampOn = true; this.scene.add(this.hemi, this.sun, this.sun.target, this.lamp, this.lamp.target);
    this.buildEnv(); this.updateEnv(1, 0);

    this.audio = new Audio(); this.flags = {}; this.player = new Player(this); this.arm = new Arm(this.mats); this.input = new Input(this, this.canvas);
    this.hud = new Hud(this, this.view.makeIcons(r));
    this.applyPrefs(); this.backup = new Backup(SAVE, () => { if (this.state === 'menu' && this.hud.panelId === 'menu') this.hud.menu(true); });
    this.slot = SAVE; // where the running game is saved: the player's own game or the shared world
    this.shared = new Shared(this.backup.dev, () => { if (this.state === 'menu' && this.hud.panelId === 'menu') this.hud.menu(this.hasSave()); }); this.shared.lost = text => { this.hud.toast(text, true); if (this.state === 'pause' && this.hud.panelId === 'pause') this.hud.pause(this.prefs); };
    this.factory.on = (ev, id) => this.event(ev, id);
    this.reset(); this.state = 'menu'; this.hud.show(false); this.hud.menu(this.hasSave());
    addEventListener('resize', () => this.resize()); this.resize();
    addEventListener('pagehide', () => { this.save(); this.backup.push(); this.shared.push(true); });
    addEventListener('pointerdown', () => { this.audio.start(); if (this.cine) this.skip = true; });
    this.clock = performance.now(); this.slow = 0;
    const loop = now => { requestAnimationFrame(loop); const dt = Math.min(0.1, (now - this.clock) / 1000); this.clock = now; this.adapt(dt); this.frame(dt); };
    requestAnimationFrame(loop);
  }

  reset() {
    const f = this.factory;
    f.grid.clear(); f.list.length = 0; Object.assign(f, { stock: {}, delivered: {}, made: {}, tech: new Set(), research: null, gridOn: false, coreOn: false, charge: 0, droneT: 0, droneN: 0 }); f.ext.clear(); f.changed();
    this.flags = {}; this.found = []; this.goalIx = 0; this.hour = 2; this.storm = 1; this.flash = 0; this.nextBolt = 5; this.played = 0; this.t = this.t || 0; this.acc = 0; this.saveT = 0; this.shadowTick = 0;
    this.build = null; this.removing = false; this.tray = false; this.dir = 0; this.drag = null; this.cells = null; this.mineT = 0; this.cine = null; this.open = null; this.last = 'belt';
    const p = this.player; p.pos.set(-19, 0, -11.6); p.vel.set(0, 0, 0); p.yaw = Math.PI; p.pitch = 0; p.battery = 14;
    this.applyRepairs(); this.world.lit = 0; this.world.coreGlow = 0; this.world.city = 0; this.world.fuse.visible = true; for (const l of this.world.logs) l.mesh.visible = true;
    if (this.hud) { this.hud.fresh.clear(); this.hud.stockEls = {}; this.hud.last = {}; this.hud.sel = null; document.getElementById('stock').replaceChildren(); this.hud.fade(0); this.hud.flash(0); this.hud.boot(''); this.hud.cine(false); }
  }
  // ---------- restoring the hall ----------
  applyRepairs() { const done = this.flags.repair ||= {}; for (const id in JOBS) this.world.setRepair(id, done[id] || 0); this.jobsDone(); }
  jobsDone() { const f = this.factory, r = this.flags.repair; f.wiring = r.light >= 1; f.ext.clear(); for (const id in EXTENSIONS) if (r[id] >= 1) f.ext.add(id); f.changed(); }
  // why an extension cannot be started yet, or null
  jobProblem(id) {
    const j = JOBS[id], f = this.factory, r = this.flags.repair, p = this.player.pos, plot = PLOTS[id];
    if (!f.has(j.tech)) return `Zuerst erforschen: ${TECHS[j.tech].name}`;
    if (j.after && !(r[j.after] >= 1)) return `Zuerst fertigstellen: ${JOBS[j.after].name}`;
    if (plot && f.list.some(e => e.x > plot[0] && e.x < plot[1] && e.z > plot[2] && e.z < plot[3])) return 'Auf dem Bauplatz nördlich der Halle steht noch etwas';
    if (plot && p.x > plot[0] - 1 && p.x < plot[1] + 1 && p.z > plot[2] - 1 && p.z < plot[3] + 1) return 'Du stehst auf dem Bauplatz';
    return f.canPay(j.cost) ? null : 'Material fehlt';
  }
  startRepair(id) {
    const f = this.factory, r = this.flags.repair; if (r[id] !== undefined || this.jobProblem(id)) return false;
    f.pay(JOBS[id].cost); r[id] = 0; this.save(); return true;
  }
  repairs(dt) {
    const r = this.flags.repair;
    for (const id in r) if (r[id] < 1) {
      r[id] = Math.min(1, r[id] + dt / JOBS[id].time); this.world.setRepair(id, r[id]);
      if (Math.random() < dt * 14) { const [x, y, z] = this.world.repairSpot(id, r[id]); for (let k = 0; k < 4; k++) this.particles.emit(k ? 1 : 2, x, y, z, this.bright); }
      if (this.inside && !this.cine && Math.random() < dt * 1.6) this.audio.play('mine');
      if (r[id] < 1) continue;
      this.jobsDone(); const all = REPAIRS[id] && Object.keys(REPAIRS).every(q => r[q] >= 1);
      if (!this.cine) { this.audio.play('goal'); this.hud.toast(`Fertig: ${JOBS[id].name}`); this.hud.say(all ? 'Alles repariert. Ilse würde das Werk nicht wiedererkennen. Oder doch: genau so hat sie es gekannt.' : JOBS[id].say); } this.save();
    }
  }
  get goal() { return GOALS[this.goalIx]; }

  // Reflections and ambient light come from a tiny scene: the current sky, and inside the hall its windows, roof and lamps.
  buildEnv() {
    const s = this.envScene = new THREE.Scene(), E = this.envParts = {}, basic = (side = THREE.DoubleSide) => new THREE.MeshBasicMaterial({ side });
    const g = new THREE.SphereGeometry(40, 32, 20); this.envSky = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3); g.setAttribute('color', this.envSky); E.sky = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
    E.sun = new THREE.Mesh(new THREE.SphereGeometry(4, 12, 8), basic());
    E.room = new THREE.Mesh(new THREE.BoxGeometry(24, 11, 16), basic(THREE.BackSide)); E.room.position.y = 3.6; E.floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 16).rotateX(-Math.PI / 2), basic()); E.floor.position.y = -1.8;
    E.panes = new THREE.Group(); const pane = this.paneMat = basic(); for (const z of [-7.9, 7.9]) for (let x = -10; x <= 10; x += 4) { const m = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 0.05), pane); m.position.set(x, 3.4, z); E.panes.add(m); } for (const x of [-11.9, 11.9]) for (const z of [-5, 0, 5]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.4, 3.8), pane); m.position.set(x, 3.4, z); E.panes.add(m); } for (const z of [-3.5, 3.5]) { const m = new THREE.Mesh(new THREE.BoxGeometry(22, 0.05, 1.8), pane); m.position.set(0, 9, z); E.panes.add(m); }
    E.lamps = new THREE.Group(); const lm = this.envLamp = basic(); for (const x of [-9, -3, 3, 9]) for (const z of [-4.5, 4.5]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.7), lm); m.position.set(x, 6.4, z); E.lamps.add(m); }
    s.add(E.sky, E.sun, E.room, E.floor, E.panes, E.lamps); this.pmrem = new THREE.PMREMGenerator(this.renderer); this.envKey = '';
  }
  updateEnv(day, dt) {
    const eye = Math.round((this.eye ?? 0) * 3) / 3, lit = Math.round(this.world.lit * 4) / 4, key = [Math.round(this.hour * 5), eye, lit, Math.round(this.storm * 4)].join(); this.envAge = (this.envAge || 0) + dt;
    if (key === this.envKey || (this.envAge < 0.25 && this.envRT)) return; this.envKey = key; this.envAge = 0;
    const E = this.envParts, u = this.sky.u, H = u.horizon.value, Z = u.zenith.value, p = E.sky.geometry.attributes.position, c = this.envSky, G = [0.105, 0.1, 0.065].map(v => v * (0.05 + day));
    for (let k = 0; k < p.count; k++) { const y = p.getY(k) / 40, t = smooth(0, 0.7, y), b = smooth(-0.06, 0.02, y), q = (h, z, g) => lerp(g, lerp(h, z, t), b) * 1.25; c.setXYZ(k, q(H.r, Z.r, G[0]), q(H.g, Z.g, G[1]), q(H.b, Z.b, G[2])); } c.needsUpdate = true;
    const mean = new THREE.Color().copy(H).lerp(Z, 0.4), inside = eye > 0.5; E.sun.position.copy(u.sunDir.value).multiplyScalar(34); E.sun.material.color.setRGB(1, 0.85, 0.65).multiplyScalar((1 - this.storm) * day * 9); E.sun.visible = !inside;
    E.room.visible = E.floor.visible = E.panes.visible = E.lamps.visible = inside; E.room.material.color.copy(mean).multiply(new THREE.Color(0.2, 0.15, 0.12)).add(new THREE.Color(0.1, 0.062, 0.036).multiplyScalar(lit * 0.9)); E.floor.material.color.copy(mean).multiplyScalar(0.2).add(new THREE.Color(0.11, 0.08, 0.055).multiplyScalar(lit)); this.paneMat.color.copy(H).multiplyScalar(1.5); this.envLamp.color.setRGB(26, 18, 10).multiplyScalar(lit);
    const old = this.envRT; this.envRT = this.pmrem.fromScene(this.envScene, 0.02); this.scene.environment = this.envRT.texture; old?.dispose();
  }

  // ---------- settings, size, saving ----------
  applyPrefs() { this.audio.setVolume(+this.prefs.vol); this.audio.setMusic(+this.prefs.music); this.audio.setRain(+this.prefs.rain); this.input.sens = +this.prefs.sens; this.input.opt = this.prefs; this.input.binds.load(this.prefs); applyTouch(this.prefs); }
  setting(k, v) { this.prefs[k] = +v; write(PREFS, this.prefs); this.applyPrefs(); }
  capture(action) { // waits for the next key and gives it to the action
    this.input.capture = (code, key) => {
      const b = this.input.binds; let note = '';
      if (code !== 'Escape' || action === 'Escape') { note = b.refuse(action, code); if (note) return this.hud.controls({ wait: action, note }); const other = b.bind(action, code, key); if (other) note = `Getauscht: „${ACTIONS[other]}“ liegt jetzt auf ${b.name(other)}.`; }
      this.input.capture = null; write(PREFS, this.prefs); this.applyPrefs(); this.hud.controls({ note });
    };
    this.hud.controls({ wait: action });
  }
  resize() { const w = innerWidth, h = innerHeight; if (!w || !h) return; applyTouch(this.prefs); this.renderer.setPixelRatio(this.maxRatio * this.scale); this.renderer.setSize(w, h, false); this.post?.size(w * this.maxRatio * this.scale, h * this.maxRatio * this.scale); this.cam.aspect = this.arm.cam.aspect = w / h; this.cam.fov = w < h ? 86 : 72; this.cam.updateProjectionMatrix(); this.arm.cam.updateProjectionMatrix(); this.particles.m.material.uniforms.scale.value = h * this.maxRatio * this.scale * 0.7; }
  adapt(dt) { // lower the resolution when frames take too long, raise it again when there is room
    this.slow = lerp(this.slow || dt, dt, 0.07); this.adaptT = (this.adaptT || 0) + dt; if (this.adaptT < 2) return; this.adaptT = 0;
    if (this.capped) return;
    // a display or browser cap (e.g. 30 fps) is not a slow GPU: if fewer pixels did not help, go back and stop
    if (this.dropped && this.slow > this.dropped * 0.93) { this.capped = true; this.scale = 1; this.resize(); return; }
    this.dropped = 0; let s = this.scale;
    if (this.slow > 0.026 && s > 0.55) { this.dropped = this.slow; s = Math.max(0.55, s * 0.72); } else if (this.slow < 0.0175) s = Math.min(1, s * 1.08);
    if (Math.abs(s - this.scale) > 0.01) { this.scale = s; this.resize(); }
  }
  save() {
    if (this.state === 'menu' || this.cine || !this.flags.awake) return;
    const p = this.player; write(this.slot, { v: 1, flags: this.flags, found: this.found, goal: this.goalIx, hour: this.hour, storm: this.storm, played: this.played, battery: p.battery, pos: p.pos.toArray(), yaw: p.yaw, factory: this.factory.save() });
  }
  load() {
    const s = read(this.slot); if (!s) return this.start();
    this.reset(); s.flags.id ||= 'first'; Object.assign(this, { flags: s.flags, found: s.found, goalIx: Math.min(s.goal, GOALS.length - 1), hour: s.hour, storm: s.storm, played: s.played });
    this.applyRepairs(); this.factory.load(s.factory); const p = this.player; p.pos.fromArray(s.pos); p.yaw = s.yaw; p.battery = s.battery;
    this.world.lit = this.factory.gridOn ? 1 : 0; this.world.city = this.flags.done ? 1 : 0; this.world.fuse.visible = !(this.flags.fuse || this.flags.fuseIn); for (const l of this.world.logs) l.mesh.visible = !this.found.includes(l.id);
    this.resume();
  }

  hasSave(slot = SAVE) { return !!read(slot); }
  keepOld() { const s = read(this.slot); if (s) write(`${this.slot}-old`, s); } // the save before "new game" or a loaded copy
  async copySave() {
    this.save(); const s = read(this.slot); if (!s) return; const code = await pack(JSON.stringify(s)); let ok = true;
    try { await navigator.clipboard.writeText(code); } catch { ok = false; }
    this.hud.saves({ code, note: ok ? 'Kopiert. Füge den Text irgendwo ein, wo er sicher liegt.' : 'Markier den Text unten und kopier ihn selbst.' });
  }
  async loadCopy(code) {
    let s; try { s = await unpack(code); } catch { return this.hud.saves({ code, note: 'Das ist kein gültiger Spielstand. Es wurde nichts geändert.' }); }
    this.keepOld(); write(this.slot, s); this.load(); this.hud.toast('Spielstand geladen');
  }
  // ---------- shared world ----------
  async sharedDo(what, arg) {
    const S = this.shared, field = id => document.getElementById(id)?.value.trim() || '', WHY = { wrong: 'Das Passwort stimmt nicht.', wait: 'Zu viele Versuche. Warte zehn Minuten.', off: 'Die gemeinsame Welt ist auf dem Server ausgeschaltet.', save: 'Das ist kein gültiger Spielstand.', newer: 'Gerade hat jemand anders gespeichert. Versuch es noch einmal.' };
    if (this.worldBusy) return; this.worldBusy = true; let note = '';
    try {
      switch (what) {
        case 'play': { const r = await S.open(); this.slot = WORLD; if (r === 'empty') this.start(); else this.load(); return; }
        case 'copy': S.copy(); this.slot = WORLD; this.load(); return;
        case 'unlock': await S.unlock(field('key')); break;
        case 'lock': await S.push(); S.lock(); S.copy(); break;
        case 'text': { let ok = true; try { await unpack(field('code')); } catch { ok = false; } if (!ok) { note = WHY.save; break; } await S.replace(field('code')); note = 'Der Spielstand ist jetzt die gemeinsame Welt.'; break; }
        case 'own': await S.replace(JSON.stringify(read(SAVE))); note = 'Dein eigenes Spiel ist jetzt die gemeinsame Welt.'; break;
        case 'restart': await S.restart(); this.slot = WORLD; this.start(); return;
        case 'restore': await S.restore(+arg); note = 'Der ältere Stand ist wieder die gemeinsame Welt.'; break;
      }
    } catch (e) { this.slot = SAVE; if (e.code === 'wrong' && what !== 'unlock') S.lock(); note = WHY[e.code] || 'Der Server ist gerade nicht erreichbar.'; } finally { this.worldBusy = false; }
    if (this.state === 'menu') this.hud.world({ note });
  }

  // ---------- states ----------
  toggleTray() { if (this.state === 'play' && this.factory.coreOn) { this.tray = !this.tray; this.audio.play('ui'); } }
  resume() { if (this.input.touch) this.input.fullscreen(); this.input.use = false; this.state = 'play'; this.open = null; this.input.capture = null; this.hud.panel(null); this.hud.show(true); this.input.lock(); }
  pause() { if (this.state !== 'play') return; this.save(); this.state = 'pause'; this.drag = null; this.input.unlock(); this.hud.pause(this.prefs); this.backup.push(); this.shared.push(); }
  panel(fn) { this.state = 'panel'; this.drag = null; this.build = null; this.tray = false; this.input.fire = false; this.input.unlock(); fn(); this.audio.play('ui'); }
  command(cmd, arg) {
    this.audio.start(); this.audio.play('ui'); const f = this.factory, wait = this.input.capture; this.input.capture = null;
    if (wait && cmd === 'bind' && arg === this.hud.waiting) return wait('Mouse0'); // a second click on the same field means the left button
    switch (cmd) {
      case 'new': this.start(); break;
      case 'continue': this.load(); break;
      case 'ask-new': this.hud.askNew(); break;
      case 'controls': this.hud.controls(); break;
      case 'back': if (this.state === 'menu') this.hud.menu(this.hasSave()); else this.hud.pause(this.prefs); break;
      case 'saves': this.hud.saves(); break;
      case 'world': this.hud.world(); if (this.shared.editor) this.shared.refresh().then(() => { if (this.hud.panelId === 'world' && !document.getElementById('code')?.value) this.hud.world(); }).catch(e => { if (e.code === 'wrong') this.shared.lock(); if (this.hud.panelId === 'world') this.hud.world({ note: e.code === 'wrong' ? 'Das Passwort hat sich geändert.' : 'Der Server ist gerade nicht erreichbar.' }); }); break;
      case 'world-ask': this.hud.askWorld(arg); break;
      case 'world-do': this.sharedDo(...arg.split(':')); break;
      case 'copy-save': this.copySave(); break;
      case 'load-save': this.loadCopy(document.getElementById('code').value); break;
      case 'load-copy': this.loadCopy(this.hud.copies.find(c => c.id === arg).save); break;
      case 'bind': this.capture(arg); break;
      case 'reset-controls': Object.assign(this.prefs, CONTROL_PREFS()); write(PREFS, this.prefs); this.applyPrefs(); this.hud.controls({ note: 'Alles steht wieder wie am Anfang.' }); break;
      case 'arrange': this.hud.panel(null); arrange(this.prefs, () => { write(PREFS, this.prefs); this.hud.controls(); }); break;
      case 'menu': this.save(); this.shared.push(); this.slot = SAVE; this.state = 'menu'; this.hud.show(false); this.hud.menu(this.hasSave()); break;
      case 'resume': this.resume(); break;
      case 'tech': this.hud.sel = arg; this.hud.lab(); break;
      case 'research': if (f.startResearch(arg)) this.audio.play('build'); this.hud.lab(); break;
      case 'repair': if (this.startRepair(arg)) this.audio.play('build'); this.hud.restore(); break;
      case 'pick': this.resume(); this.build = null; this.select(arg); break;
      case 'recipe': f.setRecipe(this.open, arg); this.hud.machine(); break;
      case 'item': f.setItem(this.open, arg); this.hud.machine(); break;
      case 'scrap': f.remove(this.open); this.audio.play('remove'); this.resume(); break;
    }
  }
  start() {
    this.keepOld(); try { localStorage.removeItem(this.slot); } catch { /* ignore */ }
    this.reset(); this.flags.id = Date.now().toString(36); this.state = 'cine'; this.hud.panel(null); this.hud.show(false); this.hud.cine(true); this.input.lock(); this.input.fullscreen(); this.cine = { id: 'intro', t: 0, cap: -1 }; this.skip = false;
  }
  event(ev, id) {
    if (ev !== 'tech') return;
    this.audio.play('tech'); this.hud.toast(`Erforscht: ${TECHS[id].name}`);
    for (const t of BUILD_ORDER) if (BUILDINGS[t].tech === id) this.hud.fresh.add(t);
    this.hud.sel = null;
  }
  buildList() { return BUILD_ORDER.filter(t => this.factory.unlocked(t)); }

  key(code) {
    if (this.cine) { if (code === 'Space' || code === 'Escape' || code === 'Enter') this.skip = true; return; }
    if (this.state === 'panel') { if (['Escape', 'KeyE', 'KeyT', 'KeyJ', 'KeyG', 'KeyQ'].includes(code)) { this.input.use = false; this.resume(); } return; }
    if (this.state === 'pause') { if (code === 'Escape') this.resume(); return; }
    if (this.state !== 'play') return;
    const t = this.buildList()[SLOTS.indexOf(code)]; if (t) this.select(t);
    switch (code) {
      case 'KeyE': this.interact(); break;
      case 'KeyR': case 'WheelDown': this.rotate(1); break;
      case 'WheelUp': this.rotate(-1); break;
      case 'KeyB': this.select(this.build ? null : this.last); break;
      case 'KeyX': if (this.factory.coreOn) { this.build = null; this.drag = null; this.tray = false; this.removing = !this.removing; this.audio.play('ui'); } break;
      case 'KeyT': if (this.factory.coreOn) this.panel(() => this.hud.lab()); else this.hud.toast('Das Forschungspult braucht erst Strom und den Kern', true); break;
      case 'KeyG': if (this.factory.coreOn) this.panel(() => this.hud.restore()); else this.hud.toast('Erst muss der Kern wach sein, dann kannst du die Halle restaurieren', true); break;
      case 'KeyQ': if (this.factory.coreOn) this.panel(() => this.hud.catalog()); break;
      case 'KeyJ': this.panel(() => this.hud.tapes(LOGS, this.found)); break;
      case 'KeyF': this.lampOn = !this.lampOn; this.audio.play('ui'); break;
      case 'Escape': this.pause(); break;
    }
  }
  select(t) {
    if (this.state !== 'play' || (t && !this.factory.coreOn)) return;
    this.build = t && t !== this.build ? t : null; if (this.build) { this.last = t; this.hud.fresh.delete(t); } this.removing = false; this.drag = null; this.tray = false; this.audio.play('ui');
  }
  rotate(d) { if (!this.build) return; if (this.drag) this.drag.flip = !this.drag.flip; else this.dir = (this.dir - d + 4) % 4; this.audio.play('ui'); }
  secondary() { if (this.drag) this.drag = null; else { this.build = null; this.removing = false; } }

  // ---------- building ----------
  aimCell() {
    const o = this.cam.position, d = this.cam.getWorldDirection(V(0, 0, 0)); let t = d.y < -0.05 ? -o.y / d.y : 99; t = Math.min(t, 13 / Math.max(0.05, Math.hypot(d.x, d.z)));
    return { i: toCell(o.x + d.x * t), j: toCell(o.z + d.z * t) };
  }
  aimMachine(max = 6) {
    const o = this.cam.position, d = this.cam.getWorldDirection(V(0, 0, 0));
    for (let t = 0.4; t < max; t += 0.08) { const y = o.y + d.y * t; if (y < 0) return null; const e = this.factory.at(toCell(o.x + d.x * t), toCell(o.z + d.z * t)); if (e && y < BUILDINGS[e.type].h && ((e.type !== 'mast' && (e.type !== 'wind' || y < 1)) || Math.hypot(o.x + d.x * t - e.x, o.z + d.z * t - e.z) < 0.5)) return e; }
    return null;
  }
  planCells() {
    const c = this.aimCell(), f = this.factory, out = [];
    if (this.build === 'belt' && this.drag) {
      const { i, j, flip } = this.drag; let di = c.i - i, dj = c.j - j; const first = (Math.abs(di) >= Math.abs(dj)) !== flip; let x = i, z = j;
      const leg = ax => { const n = ax ? di : dj, dir = ax ? (n > 0 ? 1 : 3) : (n > 0 ? 0 : 2); for (let k = 0; k < Math.abs(n) && out.length < 60; k++) { out.push({ i: x, j: z, dir }); x += DX[dir]; z += DZ[dir]; } };
      leg(first); leg(!first); out.push({ i: x, j: z, dir: out.length ? out[out.length - 1].dir : this.dir });
      const end = out[out.length - 1], back = (end.dir + 2) % 4; // turn the last belt towards a core or machine right next to it
      const takes = d => { const a = end.i + DX[d], b = end.j + DZ[d], e = f.at(a, b); return f.core.has(key(a, b)) || (e && !(PASSIVE.has(e.type) || ONEWAY.has(e.type) ? e.dir !== d || PASSIVE.has(e.type) : !SINK.has(e.type) && e.dir === (d + 2) % 4 && e.type !== 'cross')); };
      if (out.length > 1 && !takes(end.dir)) { const d = [0, 1, 2, 3].find(q => q !== back && takes(q) && f.at(end.i + DX[q], end.j + DZ[q])?.type !== 'belt'); if (d !== undefined) end.dir = d; }
    } else {
      let dir = this.dir; // a splitter lines up with the belt it sits on or the one that leads to it
      if (ONEWAY.has(this.build)) { const on = f.at(c.i, c.j), by = [0, 1, 2, 3].map(d => f.at(c.i - DX[d], c.j - DZ[d])).find((b, d) => b?.type === 'belt' && b.dir === d); if (on?.type === 'belt') dir = on.dir; else if (by) dir = by.dir; }
      out.push({ i: c.i, j: c.j, dir });
    }
    const pi = toCell(this.player.pos.x), pj = toCell(this.player.pos.z);
    for (const q of out) { q.why = f.problem(this.build, q.i, q.j) || (this.build !== 'belt' && !ONEWAY.has(this.build) && q.i === pi && q.j === pj ? 'Du stehst im Weg' : null); q.ok = !q.why; }
    const fresh = out.filter(q => f.at(q.i, q.j)?.type !== this.build).length; if (!f.canPay(BUILDINGS[this.build].cost, fresh)) for (const q of out) { q.ok = false; q.why ||= 'Zu wenig Material'; }
    return out;
  }
  primary(down) {
    if (this.state !== 'play') return;
    if (this.removing) { if (down) { const e = this.aimMachine(9); if (e) { this.factory.remove(e); this.audio.play('remove'); } } return; }
    if (!this.build) { this.input.fire = down; return; }
    if (this.build === 'belt') {
      if (down) { const c = this.aimCell(); this.drag = { ...c, flip: false }; return; }
      if (!this.drag) return; const cells = this.planCells(); this.drag = null; this.commit(cells); if (cells.length > 1) this.dir = cells[cells.length - 1].dir; return;
    }
    if (down) this.commit(this.planCells());
  }
  commit(cells) {
    const bad = cells.find(c => !c.ok), f = this.factory; if (bad) { this.hud.toast(bad.why, true); this.audio.play('no'); return; }
    f.pay(BUILDINGS[this.build].cost, cells.filter(c => f.at(c.i, c.j)?.type !== this.build).length);
    for (const c of cells) { f.place(this.build, c.i, c.j, c.dir); if (cells.length < 6) for (let k = 0; k < 5; k++) this.particles.emit(2, toWorld(c.i) + Math.random() * 1.6 - 0.8, 0.2, toWorld(c.j) + Math.random() * 1.6 - 0.8, this.bright); }
    this.audio.play('build'); this.player.act = 1; this.player.battery = Math.max(0, this.player.battery - 0.12 * cells.length); this.hud.bar();
    const wrong = (b, e) => b?.type === 'belt' && ONEWAY.has(e?.type) && b.i + DX[b.dir] === e.i && b.j + DZ[b.dir] === e.j && b.dir !== e.dir;
    if (cells.some(c => { const e = f.at(c.i, c.j); return e && [0, 1, 2, 3].some(d => { const n = f.at(c.i + DX[d], c.j + DZ[d]); return wrong(e, n) || wrong(n, e); }); })) this.hud.toast('Verteiler, Sortierer und Tunnel nehmen nur auf der blauen Seite etwas an.', true);
    if (this.build === 'tunnel') { const e = f.at(cells[0].i, cells[0].j); this.hud.toast(e.role ? 'Tunnel verbunden' : 'Jetzt den zweiten Tunnel in gleicher Richtung setzen, höchstens 5 Felder dazwischen'); }
    const feeds = (b, e) => b?.type === 'belt' && e && INTAKE.has(e.type) && b.i + DX[b.dir] === e.i && b.j + DZ[b.dir] === e.j && b.dir === (e.dir + 2) % 4; // belt runs into an output chute
    for (const c of cells) { const e = f.at(c.i, c.j); if (e && (feeds(e, f.at(c.i + DX[c.dir], c.j + DZ[c.dir])) || feeds(f.at(c.i + DX[c.dir], c.j + DZ[c.dir]), e))) this.hud.toast('Hier ist der Auslass. Führ das Band zu einer blauen Öffnung.', true); }
    if (this.build === 'mast' && !f.at(cells[0].i, cells[0].j).linked) this.hud.toast('Dieser Mast ist zu weit weg vom Stromnetz (höchstens 20 m)', true);
  }

  // ---------- using things ----------
  things() {
    const f = this.factory, fl = this.flags, W = this.world, out = [];
    if (!fl.fuse && !fl.fuseIn) out.push({ pos: SPOTS.fuse, text: 'Hauptsicherung nehmen', use: () => { fl.fuse = true; W.fuse.visible = false; this.audio.play('pickup'); } });
    if (!fl.fuseIn) out.push({ pos: SPOTS.trafo, text: fl.fuse ? 'Sicherung einsetzen' : null, note: 'Hier fehlt die Hauptsicherung', use: () => { fl.fuseIn = true; fl.fuse = false; this.audio.play('lever'); for (let k = 0; k < 30; k++) this.particles.emit(1, 29.9, 1.4, -5); } });
    if (!f.gridOn) out.push({ pos: SPOTS.lever, text: fl.fuseIn ? 'Hauptschalter umlegen' : null, note: 'Der Schalter ist tot. Am Trafo fehlt eine Sicherung.', use: () => this.powerOn() });
    if (f.gridOn && (!fl.charged || this.player.battery < this.player.max - 3 || this.night > 0.5)) out.push({ pos: SPOTS.dock, r: 1, text: fl.charged ? (this.night > 0.5 ? 'Aufladen und bis zum Morgen ruhen' : 'Aufladen') : 'An die Ladestation gehen', use: () => { this.cine = { id: 'charge', t: 0, cap: -1, from: this.player.battery, hour: this.hour, first: !fl.charged }; this.state = 'cine'; this.skip = false; this.hud.show(false); this.audio.play('lever'); } });
    if (!f.coreOn) out.push({ pos: SPOTS.core, r: 2.6, text: fl.charged ? 'Kern wecken' : null, note: f.gridOn ? 'Der Kern braucht einen Startimpuls. Dafür musst du voll geladen sein.' : 'Der Kern schläft.', use: () => { f.coreOn = true; for (const k in START_STOCK) f.add(k, START_STOCK[k]); this.audio.play('core'); } });
    if (f.coreOn && !fl.done && this.goal.title === 'Zünde den Kern') out.push({ pos: SPOTS.core, r: 2.6, text: 'Kern zünden', use: () => { this.cine = { id: 'outro', t: 0, cap: -1 }; this.state = 'cine'; this.skip = false; this.hud.show(false); this.hud.cine(true); this.audio.play('core'); this.hour = 21.5; } });
    out.push({ pos: SPOTS.lab, r: 1, text: f.coreOn ? 'Forschungspult' : null, note: 'Der Bildschirm bleibt schwarz.', use: () => this.key('KeyT') });
    out.push({ pos: SPOTS.board, r: 0.8, text: f.coreOn ? 'Halle restaurieren und erweitern' : null, note: 'Ein alter Bauplan der Halle. Ohne Kern fehlt dir das Material.', use: () => this.key('KeyG') });
    for (const l of W.logs) if (l.mesh.visible) out.push({ pos: l.pos, text: 'Tonband anhören', use: () => { l.mesh.visible = false; this.found.push(l.id); this.audio.play('pickup'); this.panel(() => this.hud.tape(l)); } });
    return out;
  }
  look() { // what is under the crosshair?
    const o = this.cam.position, d = this.cam.getWorldDirection(V(0, 0, 0)); let best = null, score = 0;
    for (const t of this.things()) {
      const r = t.r || 0.35, to = t.pos.clone().sub(o), dist = to.length(); if (dist > 3 + r) continue;
      const off = to.dot(d) > 0 ? to.clone().addScaledVector(d, -to.dot(d)).length() : 9, s = (r + 0.35 - off) / (r + 0.35) + (r < 1 ? 0.5 : 0); if (off < r + 0.35 && s > score) { score = s; best = t; }
    }
    if (best) return { kind: 'thing', t: best };
    const e = this.aimMachine(4.5); if (e && e.type !== 'belt' && e.type !== 'splitter' && e.type !== 'cross' && e.type !== 'tunnel' && e.type !== 'mast') return { kind: 'machine', e }; if (e) return null;
    if (d.y < -0.08) { const t = -o.y / d.y; if (t < 4.6 && this.factory.coreOn) { const ore = this.factory.ore.get(key(toCell(o.x + d.x * t), toCell(o.z + d.z * t))); if (ore) return { kind: 'ore', ore, x: o.x + d.x * t, z: o.z + d.z * t }; } }
    return null;
  }
  interact() { const l = this.aim; if (!l) return; if (l.kind === 'thing' && l.t.text) l.t.use(); else if (l.kind === 'thing') { this.hud.toast(l.t.note, true); this.audio.play('no'); } else if (l.kind === 'machine') { this.open = l.e; this.panel(() => this.hud.machine()); } }
  powerOn() { this.factory.gridOn = true; this.audio.play('lever'); this.audio.play('power'); this.powerT = 0; this.particles.emit(1, 23.3, 2, -5); }
  mine(dt) {
    const l = this.aim, p = this.player; p.mining = !!l && l.kind === 'ore' && !this.build && !this.removing && (this.input.use || this.input.fire) && this.factory.has(ORE_TECH[l.ore]);
    if (!p.mining) { this.mineT = 0; return; }
    const y = 0.22; if (Math.random() < dt * 22) this.particles.emit(Math.random() < 0.3 ? 1 : 2, l.x, y, l.z, this.bright * 0.7, [0.75, 0.6, 0.48]); if (Math.random() < dt * 9) this.debris.emit(l.ore, l.x, y, l.z, 1, 1.6, 0.05);
    this.mineT += dt; if (this.mineT < (this.factory.tech.has('tool') ? 0.3 : 0.6)) return; this.mineT = 0;
    const broke = this.world.mineRock(key(toCell(l.x), toCell(l.z))); this.factory.add(l.ore, (broke ? 4 : 1) * (this.factory.tech.has('tool') ? 2 : 1)); p.act = 1; p.jolt = 0.012; this.audio.play(broke ? 'crumble' : 'mine');
    this.debris.emit(l.ore, l.x, y, l.z, broke ? 14 : 4, broke ? 3 : 2.3, broke ? 0.2 : 0.11); this.debris.emit(l.ore, l.x, y, l.z, broke ? 4 : 1, 2.2, 0.17, p.pos); for (let k = 0; k < (broke ? 14 : 4); k++) this.particles.emit(2, l.x + (Math.random() - 0.5) * 0.5, y, l.z + (Math.random() - 0.5) * 0.5, this.bright * 0.7, [0.75, 0.6, 0.48]);
  }

  // ---------- main update ----------
  frame(dt) { this.update(dt); this.render(); }
  simulate(seconds) { for (let t = 0; t < seconds; t += 1 / 30) this.tick(1 / 30); } // fast-forward for tests

  tick(dt) { // game time only, no input
    this.factory.step(dt); this.played += dt; this.repairs(dt);
    const [a, n] = this.goal.progress(this);
    if (a >= n && this.goalIx < GOALS.length - 1) { this.goalIx++; if (!this.cine) this.audio.play('goal'); if (this.goal.say) this.hud.say(this.goal.say); this.save(); }
    else if (!this.flags.hallHint && !this.cine && (this.factory.stock.plate || 0) >= REPAIRS.roof.cost.plate) { this.flags.hallHint = true; if (this.flags.repair.roof === undefined) this.hud.say(`Genug Platten für das Dach. Am Bauplan neben dem Tor${this.input.touch ? ' oder über „Halle“' : ` (oder mit ${this.input.name('KeyG')})`} kannst du die Halle restaurieren.`); }
  }

  update(dt) {
    this.t += dt; const f = this.factory, p = this.player, inp = this.input;
    const running = this.state === 'play' || this.state === 'panel' || this.state === 'cine';
    if (running) { this.acc = Math.min(0.2, this.acc + dt); while (this.acc >= 1 / 60) { this.acc -= 1 / 60; if (this.cine) f.step(1 / 60); else this.tick(1 / 60); } }
    f.ignited = !!this.flags.done;
    if (running && f.ext.has('cooling') && f.list.some(e => e.type === 'generator' && e.active) && Math.random() < dt * 9) this.particles.emit(0, -14 + (Math.random() - 0.5) * 4, 18, -30 + (Math.random() - 0.5) * 4, Math.min(1, this.bright * 1.3));
    if (this.powerT !== undefined && f.gridOn) { this.powerT += dt; this.world.lit = smooth(0.4, 2.6, this.powerT); if (this.powerT > 3) this.powerT = undefined; }
    const glow = this.flags.done ? 2.6 : f.coreOn ? 0.75 + Math.min(1, (f.delivered.core_cell || 0) / 10) * 0.8 : 0; this.world.coreGlow = lerp(this.world.coreGlow, glow, Math.min(1, dt * 0.8)); this.world.screenMat.color.setScalar(f.coreOn ? 1.5 : 0);

    if (this.state === 'play') {
      inp.poll(dt); if (this.flags.charged) { const night = this.sunY < -0.05; this.hour = (this.hour + dt * 24 / DAY * (night ? 2 : 1)) % 24; }
      p.update(dt, inp); p.camera(this.cam);
      this.cells = this.build ? this.planCells() : null; this.aim = this.build || this.removing ? null : this.look(); this.mine(dt); this.showPrompt();
      if (p.battery <= 0) { this.cine = { id: 'dead', t: 0 }; this.state = 'cine'; this.skip = false; this.build = null; this.removing = false; this.audio.play('off'); }
      this.saveT += dt; if (this.saveT > 15) { this.saveT = 0; this.save(); }
    } else { this.cells = null; if (this.state === 'menu') this.menuCam(); }
    inp.jumpPressed = false;
    if (this.cine) this.playCine(dt);
    this.view.showGhost(this.build, this.cells || []); this.view.showMark(this.removing && this.state === 'play' ? this.aimMachine(9) : null);

    this.light(dt); this.view.update(this.t, running ? dt : 0, this.bright); this.particles.update(dt); this.debris.update(dt); this.world.update(this.t, dt, this.night, this.sky.u.horizon.value, this.cam.position);
    this.hudT = (this.hudT || 0) - dt; if (this.hudT <= 0 && this.state !== 'menu') { this.hudT = 0.1; this.hud.update(); }
    if (this.state === 'play') this.waypoint();
    let near = 0; for (const e of f.list) if (e.active && BUILDINGS[e.type].power) near += 1 / (1 + ((e.x - this.cam.position.x) ** 2 + (e.z - this.cam.position.z) ** 2) / 40);
    this.audio.update(dt, { rain: this.storm, inside: this.inside, dry: (this.flags.repair?.roof || 0) >= 1, machines: near * 0.6 + (f.coreOn && this.inside ? 0.2 : 0), jet: p.jet && this.state === 'play', storm: this.storm, charged: !!this.flags.charged, hour: this.hour, menu: this.state === 'menu', finale: this.cine?.id === 'outro', done: !!this.flags.done });
  }

  showPrompt() {
    const a = this.aim, k = this.input.touch ? '' : `<kbd>${this.input.name('KeyE')}</kbd>`; let h = '';
    if (this.cells) { const bad = this.cells.find(c => !c.ok); h = bad ? `<em>${bad.why}</em>` : ''; } else if (a?.kind === 'thing') h = a.t.text ? `${k} ${a.t.text}` : `<small>${a.t.note}</small>`; else if (a?.kind === 'machine') { const s = { ok: 'läuft', noinput: 'wartet auf Material', full: 'Ausgang voll', nopower: 'kein Strom', idle: 'bereit' }[a.e.status]; h = `<b>${BUILDINGS[a.e.type].name}</b>, ${s}${this.input.touch ? '' : `<small>${k} öffnen</small>`}`; } else if (a?.kind === 'ore') h = this.factory.has(ORE_TECH[a.ore]) ? `<b>${ITEMS[a.ore].name}</b><small>${k || 'Knopf'} halten: von Hand abbauen</small>` : `<b>${ITEMS[a.ore].name}</b><small>Dafür fehlt noch der Bohrkopf</small>`;
    if (!this.input.touch && !this.input.locked && !this.input.noLock) h = 'Klick ins Bild, um dich umzusehen';
    this.hud.prompt(h, a && (a.kind !== 'thing' || a.t.text));
  }
  waypoint() {
    const t = this.goal.target; if (!t) return this.hud.waypoint(0, 0, 0, false);
    const v = V(t.x, t.y + 0.8, t.z), dist = v.distanceTo(this.cam.position); v.project(this.cam); const behind = v.z > 1; let x = behind ? -v.x : v.x, y = behind ? -1 : v.y; if (behind && Math.abs(x) < 0.9) x = x < 0 ? -0.9 : 0.9;
    this.hud.waypoint((clamp(x, -0.94, 0.94) * 0.5 + 0.5) * innerWidth, (0.5 - clamp(y, -0.5, 0.86) * 0.5) * innerHeight, dist, dist > 3.5);
  }

  // ---------- cutscenes ----------
  menuCam() { const a = this.t * 0.02 + 0.55; this.cam.position.set(Math.sin(a) * 62, 17, Math.cos(a) * 66); this.cam.lookAt(-14, 7, 0); }
  captions(list, t) { let n = -1; list.forEach((c, k) => { if (t >= c[0]) n = k; }); if (n < 0) return; const end = list[n + 1]?.[0] ?? list[n][0] + 6; this.hud.caption(t < end - 0.7 ? list[n][1] : ''); if (n !== this.cine.cap) { this.cine.cap = n; if (this.cine.id === 'outro' && list[n][1].includes('„')) this.audio.voice(30); } }
  bolt(x, y, z) { if (this.boltMesh) { this.scene.remove(this.boltMesh); this.boltMesh.geometry.dispose(); } this.boltMesh = makeBolt(V(x + 30, 170, z - 40), V(x, y, z), Math.random() * 1e6); this.boltT = 0.45; this.scene.add(this.boltMesh); this.flash = 1.6; }
  playCine(dt) {
    const c = this.cine, p = this.player, before = c.t; c.t += dt; const t = c.t, hit = q => before < q && t >= q;
    if (c.id === 'intro') {
      const S = 13.2, B = 15;
      if (this.skip && t < B - 0.2) { c.t = B; this.skip = false; this.hud.fade(1); this.hud.flash(0); if (t < S) this.audio.thunder(); return; }
      if (t < B) {
        const k = smooth(0, S, t); this.cam.position.set(lerp(-74, -46, k), lerp(26, 19, k), lerp(74, 34, k)); this.cam.lookAt(-14, lerp(9, 11, k), -8); this.captions(INTRO, t);
        if (hit(3.1)) { this.bolt(90, 10, -180); this.audio.thunder(0.7); } if (hit(S)) { this.bolt(-20.4, 16.2, -15.4); this.audio.thunder(); this.hud.caption(''); }
        this.hud.flash(Math.max(0, 1 - Math.abs(t - S - 0.15) * 3.2) * (t > S - 0.05 ? 1 : 0)); this.hud.fade(t < 1.5 ? 1 - t / 1.5 : smooth(S + 0.5, S + 1.1, t));
      } else {
        const n = (t - B) / 0.62, lines = Math.min(BOOT.length, Math.floor(n)); this.hud.cine(false); this.hud.flash(0); if (lines !== c.lines) { c.lines = lines; this.audio.play('boot'); }
        this.hud.boot(BOOT.slice(0, lines).join('\n') + (this.t % 0.8 < 0.4 ? ' _' : '')); p.pitch = -0.5; p.camera(this.cam);
        const end = B + BOOT.length * 0.62 + 1.6, open = smooth(end - 1.4, end, t); this.hud.fade(1 - open);
        if (t >= end || (this.skip && t > B + 0.3)) { this.hud.boot(''); this.hud.fade(0); p.pitch = 0; this.flags.awake = true; this.cine = null; this.resume(); this.hud.say(this.goal.say); this.save(); }
      }
    } else if (c.id === 'charge') {
      const T = c.first ? 9 : 3.5, k = clamp(t / T, 0, 1); p.pos.set(-19, 0.14, -13); p.vel.set(0, 0, 0); p.yaw = Math.PI; p.pitch = 0.02; p.camera(this.cam);
      p.battery = lerp(c.from, p.max, k); if (c.first || c.hour > 19 || c.hour < 6) { const from = c.hour > 12 ? c.hour - 24 : c.hour; this.hour = (lerp(from, 6.9, smooth(0, 1, k)) + 24) % 24; } if (c.first) this.storm = 1 - smooth(0.2, 0.8, k);
      this.hud.boot(`LADEN ${Math.round(p.battery / p.max * 100)} %`); if (Math.random() < dt * 6) this.particles.emit(1, -19 + (Math.random() - 0.5), 2.6, -12.4);
      if (k >= 1 || this.skip) { p.battery = p.max; this.storm = 0; this.hour = c.first || c.hour > 19 || c.hour < 6 ? 6.9 : c.hour; this.flags.charged = true; p.pos.set(-19, 0, -11.4); this.hud.boot(''); this.cine = null; this.audio.play('goal'); this.resume(); this.save(); }
    } else if (c.id === 'dead') {
      this.hud.fade(smooth(0, 1.4, t)); this.hud.boot(t > 1.2 ? (this.flags.charged ? 'AKKU LEER\nRÜCKHOLUNG ZUR LADESTATION …' : 'AKKU LEER\nWARTE AUF DEN NÄCHSTEN BLITZ …') : '');
      if (hit(3.4) && !this.flags.charged) this.audio.thunder();
      if (t > 4.4) { p.pos.set(-19, 0, -11.4); p.vel.set(0, 0, 0); p.yaw = Math.PI; p.pitch = 0; p.battery = this.flags.charged ? 40 : 14; this.hud.boot(''); this.hud.fade(0); this.cine = null; this.resume(); this.save(); }
    } else if (c.id === 'outro') {
      this.captions(OUTRO, t); if (hit(0.1)) { this.flags.done = true; this.flash = 1; }
      if (t < 4.6) { this.cam.position.set(11 - t, 3.4 + t * 0.5, 3 - t * 0.6); this.cam.lookAt(1, 4, -9); } else { const k = smooth(4.6, 34, t); this.cam.position.set(lerp(-20, 10, k), lerp(30, 40, k), lerp(40, 100, k)); this.cam.lookAt(0, lerp(-6, 4, k), 440); }
      this.world.city = smooth(5.2, 15, t); this.hud.fade(t > 4.2 && t < 5 ? 1 - Math.abs(t - 4.6) / 0.4 : 0);
      if (t > 38 || (this.skip && t > 1)) { this.world.city = 1; this.hud.fade(0); this.hud.cine(false); this.cine = null; this.hud.show(true); this.state = 'panel'; this.input.unlock(); this.hud.ending(this.played, this.found.length); this.audio.play('goal'); this.tick(0); this.save(); }
    }
    this.skip = false;
  }

  // ---------- light and weather ----------
  light(dt) {
    const a = (this.hour - 6) / 24 * Math.PI * 2, y = this.sunY = Math.sin(a), storm = this.storm, u = this.sky.u;
    const sun = V(Math.cos(a) * 0.85, y, 0.42).normalize(), day = smooth(-0.08, 0.28, y), dusk = Math.exp(-((y - 0.03) ** 2) / 0.022) * (1 - storm); this.night = 1 - smooth(-0.12, 0.1, y); this.factory.daylight = smooth(0, 0.35, y) * (1 - storm * 0.8);
    const C = (h, n, d) => [0, 1, 2].map(k => lerp(lerp(n[k], h[k], day), d[k], dusk * 0.75));
    const hz = C([0.56, 0.68, 0.78], [0.018, 0.028, 0.052], [0.86, 0.42, 0.22]), zn = C([0.13, 0.3, 0.62], [0.004, 0.008, 0.022], [0.2, 0.2, 0.36]); const gloom = 1 - storm * 0.35 * day;
    u.horizon.value.setRGB(...hz).multiplyScalar(gloom); u.zenith.value.setRGB(...zn).multiplyScalar(gloom); u.sunDir.value.copy(sun); u.night.value = this.night; u.storm.value = storm; u.time.value = this.t;

    // storm lightning
    if (storm > 0.4 && !(this.cine?.id === 'intro')) { this.nextBolt -= dt; if (this.nextBolt < 0) { this.nextBolt = 9 + Math.random() * 14; const an = Math.random() * 6.28, d = 160 + Math.random() * 160; this.bolt(Math.cos(an) * d, 0, Math.sin(an) * d); this.flash = 0.8; const late = d / 340; setTimeout(() => this.audio.thunder(0.6), late * 1000); } }
    this.flash = Math.max(0, this.flash - dt * 2.6); const fl = this.flash > 0 ? this.flash * (0.55 + 0.45 * Math.sin(this.t * 70)) : 0; u.flash.value = fl; if (this.boltMesh) { this.boltT -= dt; this.boltMesh.visible = this.boltT > 0 && this.boltT % 0.12 < 0.09; }

    const c = this.cam.position; this.inside = insideHall(c.x, c.z) && c.y < 10; this.eye = lerp(this.eye ?? 0, this.inside ? 1 : 0, Math.min(1, dt * 3));
    const moon = this.night > 0.5, dir = moon ? u.moonDir.value : sun, I = moon ? 0.55 * smooth(0.5, 1, this.night) * (1 - storm * 0.55) : 3.6 * smooth(-0.02, 0.22, y) * (1 - storm * 0.8);
    this.sun.intensity = I + fl * 5; this.sun.color.setRGB(moon ? 0.55 : 1, moon ? 0.7 : lerp(0.62, 0.95, smooth(0, 0.4, y)), moon ? 1 : lerp(0.34, 0.86, smooth(0, 0.4, y)));
    const tx = Math.round(c.x / 2) * 2, tz = Math.round(c.z / 2) * 2; this.sun.target.position.set(tx, 0, tz); this.sun.position.set(tx, 0, tz).addScaledVector(dir, 120);
    this.updateEnv(day, dt); weather.wet.value = storm;
    this.hemi.color.setRGB(0.62 + day * 0.33, 0.74 + day * 0.22, 1); const amb = lerp(0.14, 0.3, day) * lerp(1, 0.55, this.eye) + this.world.lit * this.eye * 0.1; this.hemi.intensity = amb + fl * 1.5;
    this.scene.environmentIntensity = lerp(1.5, 1, day); this.bright = clamp(day + 0.12 + this.world.lit * this.eye * 0.5, 0, 1);
    this.shaft ||= { dir: V(0, 1, 0), color: new THREE.Color() }; this.shaft.dir.copy(dir); this.shaft.dir.y = Math.max(0.05, dir.y); this.shaft.color.copy(this.sun.color); this.shaft.shaft = I > 0.02 ? Math.sqrt(I * (moon ? 0.0004 : 0.0011)) : 0;
    this.renderer.toneMappingExposure = lerp(1.25, 0.92, day) * lerp(1, 1.18, this.eye);
    this.scene.fog.color.copy(u.horizon.value); this.scene.fog.density = lerp(0.0032, 0.0075, storm);
    const r = this.rain.userData.u; this.rain.visible = storm > 0.02; r.cam.value.copy(c); r.time.value = this.t % 1000; r.amount.value = storm; r.light.value = 0.2 + day * 0.6 + fl;

    const p = this.player, d = this.cam.getWorldDirection(V(0, 0, 0)), on = this.lampOn && this.state !== 'menu' && !(this.cine?.id === 'intro' && this.cine.t < 15) && this.cine?.id !== 'outro' && (this.night > 0.2 || (this.inside && !this.factory.gridOn));
    const weak = !this.flags.charged ? 0.62 * (Math.sin(this.t * 13) * Math.sin(this.t * 3.1) > 0.86 ? 0.35 : 1) : 1; this.lamp.intensity = lerp(this.lamp.intensity, on ? 48 * weak : 0, Math.min(1, dt * 14)); this.lamp.position.copy(c).add(V(0.18 * Math.cos(p.yaw), -0.1, -0.18 * Math.sin(p.yaw))); this.lamp.target.position.copy(c).addScaledVector(d, 10); this.lamp.target.updateMatrixWorld();
  }

  render() {
    const r = this.renderer; this.shadowTick++; r.shadowMap.needsUpdate = this.shadowTick % [4, 2, 1][this.quality] === 0; r.setClearColor(0x000000, 1); r.clear(); if (this.post) this.post.render(this.scene, this.cam, this.shaft, this.t); else r.render(this.scene, this.cam);
    const vis = this.state !== 'menu' && !this.cine; this.arm.update(this.player, 1 / 60, this.bright * 0.9 + this.lamp.intensity / 260, this.removing ? 0xff3020 : this.build ? 0x4fffb8 : 0xff9a4a, vis, this.scene.environment);
    if (this.arm.up > 0.02 && this.state !== 'menu') { r.shadowMap.needsUpdate = false; r.clearDepth(); r.render(this.arm.scene, this.arm.cam); }
  }
}

window.game = new Game();
