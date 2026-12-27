// Keyboard, mouse (pointer lock with a fallback) and touch controls, merged into one state object.
// Touch: left thumb = dynamic stick (push fully forward to sprint), right thumb = swipe to look.
// The big action button also looks around while it is held, so one thumb can draw a belt.
import { Bindings } from './controls.js';
const $ = id => document.getElementById(id);
const DEAD = 0.15;

class Stick {
  constructor(el) { this.el = el; this.knob = el.firstElementChild; this.id = null; this.x = this.y = 0; }
  start(e) {
    this.id = e.pointerId; this.ox = e.clientX; this.oy = e.clientY; this.x = this.y = 0; this.r = Math.min(70, Math.max(45, Math.min(innerWidth, innerHeight) * 0.13));
    Object.assign(this.el.style, { width: `${this.r * 2}px`, height: `${this.r * 2}px`, left: `${this.ox - this.r}px`, top: `${this.oy - this.r}px` }); this.el.classList.add('on'); this.draw();
  }
  move(e) { let dx = e.clientX - this.ox, dy = e.clientY - this.oy; const k = Math.min(1, this.r / (Math.hypot(dx, dy) || 1)); this.x = dx * k / this.r; this.y = dy * k / this.r; this.draw(); }
  end() { this.id = null; this.x = this.y = 0; this.el.classList.remove('on', 'run'); }
  get sprint() { return this.y < -0.92 && Math.abs(this.x) < 0.45; }
  draw() { this.knob.style.transform = `translate(${this.x * this.r}px, ${this.y * this.r}px)`; this.el.classList.toggle('run', this.sprint); }
}

export class Input {
  constructor(game, canvas) {
    this.g = game; this.keys = new Set(); this.canvas = canvas; this.mx = 0; this.my = 0; this.jump = false; this.jumpPressed = false; this.sprint = false; this.use = false; this.fire = false;
    this.stick = new Stick($('stick')); this.looks = new Map(); this.tjump = false; this.sens = 1; this.opt = {}; this.binds = new Bindings(); this.binds.load({}); this.capture = null; this.running = false; this.locked = false; this.noLock = false;
    this.setTouch(new URLSearchParams(location.search).has('touch') || matchMedia('(pointer: coarse)').matches);
    addEventListener('keydown', e => {
      if (this.capture) { e.preventDefault(); if (!e.repeat) this.capture(e.code, e.key); return; }
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
      else if (game.state === 'play' && this.binds.bound(e.code) && !e.ctrlKey && !e.metaKey) e.preventDefault(); // e.g. ' opens the search in Firefox
      if (!e.repeat) this.press(e.code);
    });
    addEventListener('keyup', e => this.lift(e.code));
    addEventListener('mousedown', e => { if (this.capture && e.button) { e.preventDefault(); e.stopPropagation(); this.capture(`Mouse${e.button}`); } }, true);
    addEventListener('blur', () => this.release());
    canvas.addEventListener('mousedown', e => {
      if (this.touch) return; game.audio.start();
      if (game.state === 'play' && !this.locked && !this.noLock) { this.lock(); return; }
      if (e.button) e.preventDefault(); this.press(`Mouse${e.button}`);
    });
    addEventListener('mouseup', e => { if (this.touch) return; if (e.button > 2 && game.state === 'play') e.preventDefault(); this.lift(`Mouse${e.button}`); });
    addEventListener('contextmenu', e => { if (e.target.tagName !== 'TEXTAREA') e.preventDefault(); });
    addEventListener('mousemove', e => { if (!this.touch && (this.locked || (this.noLock && game.state === 'play'))) this.look(e.movementX, e.movementY, 0.0021); });
    addEventListener('wheel', e => {
      if (!e.deltaY) return; const w = e.deltaY > 0 ? 'WheelDown' : 'WheelUp';
      if (this.capture) { if (e.target.closest?.('.wait')) this.capture(w); } else if (game.state === 'play') { this.press(w); this.lift(w); }
    }, { passive: true });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === canvas; if (this.locked) this.everLocked = true; if (was && !this.locked && game.state === 'play') game.pause(); });
    // Browsers refuse a new lock right after Esc, so only give up when it has never worked.
    document.addEventListener('pointerlockerror', () => { this.fails = (this.fails || 0) + 1; if (!this.everLocked && this.fails > 1) this.noLock = true; });
    this.bindTouch();
  }
  press(code) {
    const a = this.g.cine ? code : this.binds.action(code); if (!a) return; // cutscenes always skip with the real space bar
    this.keys.add(a); if (a === 'Space') this.jumpPressed = true; if (a === 'KeyE') this.use = true; if (a === 'ShiftLeft') this.running = !this.running;
    if (a === 'Mouse0') { if (this.g.state === 'play') { this.fire = true; this.g.primary(true); } } else if (a === 'Mouse2') { if (this.g.state === 'play') this.g.secondary(); } else this.g.key(a);
  }
  lift(code) { const a = this.binds.action(code); this.keys.delete(code); this.keys.delete(a); if (a === 'KeyE') this.use = false; if (a === 'Mouse0' && this.fire) { this.fire = false; this.g.primary(false); } }
  name(action) { return this.binds.name(action, this.touch); }
  setTouch(on) { this.touch = on; document.body.classList.toggle('touch', on); }
  look(dx, dy, k) { const p = this.g.player; if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return; p.yaw -= dx * k * this.sens; p.pitch = Math.max(-1.5, Math.min(1.5, p.pitch - dy * k * this.sens * (this.opt.inv ? -1 : 1))); }
  lock() { if (this.touch || this.noLock || this.locked) return; try { this.canvas.requestPointerLock()?.catch?.(() => {}); } catch { this.noLock = true; } }
  unlock() { this.release(); if (document.pointerLockElement) { this.locked = false; document.exitPointerLock(); } }
  release() { this.keys.clear(); this.running = false; this.use = this.fire = this.tjump = false; this.looks.clear(); this.stick.end(); }
  fullscreen() { // phones: hide the browser bars and turn to landscape where the browser allows it
    const el = document.documentElement; if (!this.touch || document.fullscreenElement || !el.requestFullscreen) return;
    el.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {});
  }

  bindTouch() {
    const g = this.g, cv = this.canvas, track = e => {
      const l = this.looks.get(e.pointerId); if (!l) return;
      this.look(e.clientX - l[0], e.clientY - l[1], 2.6 / Math.max(innerWidth, innerHeight)); l[0] = e.clientX; l[1] = e.clientY;
    };
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !this.touch) { this.setTouch(true); if (document.pointerLockElement) document.exitPointerLock(); } }, true);
    cv.addEventListener('pointerdown', e => {
      if (!this.touch || g.state !== 'play') return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
      if ((this.opt.lefty ? innerWidth - e.clientX : e.clientX) < innerWidth * 0.4 && this.stick.id === null) this.stick.start(e); else this.looks.set(e.pointerId, [e.clientX, e.clientY]);
    });
    cv.addEventListener('pointermove', e => { if (e.pointerId === this.stick.id) this.stick.move(e); else track(e); });
    const end = e => { if (e.pointerId === this.stick.id) this.stick.end(); this.looks.delete(e.pointerId); };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

    const btn = (id, down, up) => {
      const b = $(id);
      b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); g.audio.start(); try { b.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } b.classList.add('on'); down(e); });
      const fin = e => { if (!b.classList.contains('on')) return; b.classList.remove('on'); up?.(e); };
      b.addEventListener('pointerup', fin); b.addEventListener('pointercancel', fin);
      return b;
    };
    btn('tAct', e => {
      this.looks.set(e.pointerId, [e.clientX, e.clientY]);
      if (g.build || g.removing) { this.placing = true; g.primary(true); } else { this.use = true; g.key('KeyE'); }
    }, e => { this.looks.delete(e.pointerId); this.use = false; if (this.placing) { this.placing = false; g.primary(false); } }).addEventListener('pointermove', track);
    btn('tJump', () => { this.tjump = true; this.jumpPressed = true; }, () => { this.tjump = false; });
    btn('tRot', () => g.rotate(1)); btn('tDone', () => { g.drag = null; g.secondary(); g.tray = false; });
    btn('tBuild', () => g.toggleTray()); btn('tDel', () => g.key('KeyX')); btn('tLab', () => g.key('KeyT')); btn('tHall', () => g.key('KeyG')); btn('tPause', () => g.pause());
    $('goal').addEventListener('click', () => { g.hud.goalOpen = g.hud.goalOpen > g.t ? 0 : g.t + 1e6; });
    // iOS only unlocks sound at the end of a tap and ignores user-scalable=no
    addEventListener('touchend', () => { if (g.audio.ctx?.state === 'suspended') g.audio.ctx.resume(); }, { passive: true });
    addEventListener('gesturestart', e => e.preventDefault());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.release(); g.pause(); g.audio.ctx?.suspend(); } else g.audio.ctx?.resume(); });
  }

  poll(dt) {
    const k = this.keys, h = (a, b) => (k.has(a) || k.has(b) ? 1 : 0), s = this.stick;
    this.mx = h('KeyD') - h('KeyA'); this.my = h('KeyW', 'ArrowUp') - h('KeyS', 'ArrowDown'); this.jump = k.has('Space') || this.tjump; this.sprint = this.opt.run ? this.running : k.has('ShiftLeft');
    if (this.noLock) this.look((h('ArrowRight') - h('ArrowLeft')) * dt * 900, 0, 0.0021); else this.mx += h('ArrowRight') - h('ArrowLeft');
    const moving = !!(this.mx || this.my); if (this.moved && !moving) this.running = false; this.moved = moving; // toggled sprint ends when you stop
    if (s.id !== null) { const m = Math.hypot(s.x, s.y), q = m < DEAD ? 0 : (m - DEAD) / (1 - DEAD) / m; this.mx = s.x * q; this.my = -s.y * q; this.sprint = s.sprint; }
  }
}
