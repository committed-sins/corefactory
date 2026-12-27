// Keyboard, mouse (pointer lock with a fallback) and touch controls, merged into one state object.
export class Input {
  constructor(game, canvas) {
    this.g = game; this.keys = new Set(); this.canvas = canvas; this.mx = 0; this.my = 0; this.jump = false; this.jumpPressed = false; this.sprint = false; this.use = false; this.fire = false;
    this.touch = new URLSearchParams(location.search).has('touch') || matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1 && innerWidth < 900; this.stick = null; this.tjump = false; this.sens = 1; this.locked = false; this.noLock = false;
    addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code); if (e.code === 'Space') this.jumpPressed = true; if (e.code === 'KeyE') this.use = true; game.key(e.code);
    });
    addEventListener('keyup', e => { this.keys.delete(e.code); if (e.code === 'KeyE') this.use = false; });
    addEventListener('blur', () => { this.keys.clear(); this.use = this.fire = false; });
    canvas.addEventListener('mousedown', e => {
      if (this.touch) return; game.audio.start();
      if (game.state === 'play' && !this.locked && !this.noLock) { this.lock(); return; }
      if (e.button === 0) { this.fire = true; game.primary(true); } else if (e.button === 2) game.secondary();
    });
    addEventListener('mouseup', e => { if (e.button === 0 && this.fire) { this.fire = false; game.primary(false); } });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (!this.touch && (this.locked || (this.noLock && game.state === 'play'))) this.look(e.movementX, e.movementY, 0.0021); });
    addEventListener('wheel', e => { if (game.state === 'play') game.rotate(e.deltaY > 0 ? 1 : -1); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === canvas; if (this.locked) this.everLocked = true; if (was && !this.locked && game.state === 'play') game.pause(); });
    // Browsers refuse a new lock right after Esc, so only give up when it has never worked.
    document.addEventListener('pointerlockerror', () => { this.fails = (this.fails || 0) + 1; if (!this.everLocked && this.fails > 1) this.noLock = true; });
    this.bindTouch();
  }
  look(dx, dy, k) { const p = this.g.player; if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return; p.yaw -= dx * k * this.sens; p.pitch = Math.max(-1.5, Math.min(1.5, p.pitch - dy * k * this.sens)); }
  lock() { if (this.touch || this.noLock || this.locked) return; try { this.canvas.requestPointerLock()?.catch?.(() => {}); } catch { this.noLock = true; } }
  unlock() { if (document.pointerLockElement) { this.locked = false; document.exitPointerLock(); } }
  bindTouch() {
    if (!this.touch) return; document.body.classList.add('touch');
    const looks = new Map();
    this.canvas.addEventListener('pointerdown', e => { this.g.audio.start(); if (this.g.state !== 'play') return; if (e.clientX < innerWidth * 0.4 && !this.stick) this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY }; else looks.set(e.pointerId, [e.clientX, e.clientY]); });
    addEventListener('pointermove', e => {
      if (this.stick?.id === e.pointerId) { this.stick.dx = Math.max(-1, Math.min(1, (e.clientX - this.stick.x) / 55)); this.stick.dy = Math.max(-1.3, Math.min(1, (e.clientY - this.stick.y) / 55)); } else if (looks.has(e.pointerId)) { const l = looks.get(e.pointerId); this.look(e.clientX - l[0], e.clientY - l[1], 0.0055); l[0] = e.clientX; l[1] = e.clientY; }
    });
    const end = e => { if (this.stick?.id === e.pointerId) this.stick = null; looks.delete(e.pointerId); }; addEventListener('pointerup', end); addEventListener('pointercancel', end);
    const hold = (id, down, up) => { const b = document.getElementById(id); b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('on'); down(); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { if (b.classList.contains('on')) { b.classList.remove('on'); up?.(); } }); };
    hold('tUse', () => { this.use = true; this.g.key('KeyE'); }, () => { this.use = false; }); hold('tJump', () => { this.tjump = true; this.jumpPressed = true; }, () => { this.tjump = false; });
    hold('tFire', () => this.g.primary(true), () => this.g.primary(false)); hold('tRot', () => this.g.rotate(1)); hold('tDel', () => this.g.key('KeyX')); hold('tLab', () => this.g.key('KeyT')); hold('tBuild', () => this.g.key('KeyB')); hold('tPause', () => this.g.pause());
  }
  poll(dt) {
    const k = this.keys, h = (a, b) => (k.has(a) || k.has(b) ? 1 : 0);
    this.mx = h('KeyD') - h('KeyA'); this.my = h('KeyW', 'ArrowUp') - h('KeyS', 'ArrowDown'); this.jump = k.has('Space') || this.tjump; this.sprint = k.has('ShiftLeft') || k.has('ShiftRight');
    if (this.stick?.dx !== undefined) { this.mx = this.stick.dx; this.my = -this.stick.dy; this.sprint = this.stick.dy < -1.15; }
    if (this.noLock) this.look((h('ArrowRight') - h('ArrowLeft')) * dt * 900, 0, 0.0021); else this.mx += h('ArrowRight') - h('ArrowLeft');
  }
}
