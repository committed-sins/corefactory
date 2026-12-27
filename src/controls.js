// Key bindings and touch layout. An action is named by its default key code; everything else in the game only knows
// that name, so rebinding means translating the pressed code before anyone sees it.
export const SLOTS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal', 'BracketLeft'];
export const ACTIONS = {
  KeyW: 'vorwärts', KeyS: 'rückwärts', KeyA: 'links', KeyD: 'rechts', ShiftLeft: 'rennen', Space: 'springen, Sprungdüsen',
  KeyE: 'benutzen, öffnen, von Hand abbauen', KeyR: 'drehen', KeyB: 'letztes Gebäude wieder wählen', KeyX: 'abbauen', KeyQ: 'alle Gebäude mit Erklärung',
  KeyT: 'Forschung', KeyG: 'Halle restaurieren und erweitern', KeyJ: 'gefundene Tonbänder', KeyF: 'Lampe', Escape: 'Pause',
  Mouse0: 'bauen, abreißen', Mouse2: 'Bauen beenden', WheelUp: 'links herum drehen', WheelDown: 'rechts herum drehen',
  ...Object.fromEntries(SLOTS.map((s, n) => [s, `Gebäude ${n + 1}`])),
};
const HELD = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft', 'Space', 'KeyE', 'Mouse0']; // a wheel cannot be held down
// what the player can set, and the values "reset" goes back to
export const CONTROL_PREFS = () => ({ sens: 1, inv: 0, run: 0, size: 1, alpha: 1, lefty: 0, keys: {}, names: {}, layout: {} });
const NAMES = {
  Space: 'Leertaste', ShiftLeft: 'Umschalt', ShiftRight: 'Umschalt rechts', Enter: 'Eingabe', Tab: 'Tab', Backspace: 'Rücktaste', CapsLock: 'Feststelltaste', Backquote: '^',
  ArrowUp: 'Pfeil hoch', ArrowDown: 'Pfeil runter', ArrowLeft: 'Pfeil links', ArrowRight: 'Pfeil rechts', Mouse1: 'Mittlere Maustaste', Mouse3: 'Maustaste 4', Mouse4: 'Maustaste 5',
  Escape: 'Esc', Mouse0: 'Linksklick', Mouse2: 'Rechtsklick', WheelUp: 'Mausrad hoch', WheelDown: 'Mausrad runter',
  Delete: 'Entf', Insert: 'Einfg', Home: 'Pos1', End: 'Ende', PageUp: 'Bild hoch', PageDown: 'Bild runter',
};
const TOUCH_NAMES = { KeyE: 'Benutzen', KeyT: 'Forschung', KeyG: 'Halle', KeyX: 'Abriss', Space: 'Sprung', KeyR: 'Drehen' };
const SIGNS = { Minus: 'ß-', Equal: '´=', BracketLeft: 'Ü[', BracketRight: '+]', Semicolon: 'Ö;', Quote: "Ä'", Backslash: '#\\', Slash: '-/', Comma: ',,', Period: '..' }; // German, English
const SYSTEM = /^(Control|Alt|Meta|OS|F\d|ContextMenu|PrintScreen)/;
const german = () => (navigator.language || 'de').startsWith('de');

export class Bindings {
  constructor() { this.keys = {}; this.names = {}; navigator.keyboard?.getLayoutMap?.().then(m => { this.layout = m; }).catch(() => {}); }
  load(prefs) {
    this.keys = prefs.keys || {}; this.names = prefs.names || {};
    // swapped mouse buttons and a reversed wheel were separate settings once
    if (prefs.swap) Object.assign(this.keys, { Mouse0: 'Mouse2', Mouse2: 'Mouse0' });
    if (prefs.wheel) Object.assign(this.keys, { WheelUp: 'WheelDown', WheelDown: 'WheelUp' });
    delete prefs.swap; delete prefs.wheel;
    this.back = Object.fromEntries(Object.keys(ACTIONS).map(a => [this.code(a), a]));
  }
  code(action) { return this.keys[action] || action; }
  // pressed code to action; Esc always pauses because the browser frees the mouse with it. A default key that was given away does nothing, unknown keys pass through
  action(code) { return this.back[code] || (code === 'Escape' ? code : ACTIONS[code] ? null : code === 'ShiftRight' ? 'ShiftLeft' : code); }
  bound(code) { return !!this.back[code]; }
  name(action, touch) { return touch ? TOUCH_NAMES[action] || '' : this.label(this.code(action)); }
  label(code) {
    if (NAMES[code]) return NAMES[code]; const n = this.layout?.get(code) || this.names[code]; if (n) return n === 'ß' ? n : n.toUpperCase();
    if (SIGNS[code]) return SIGNS[code][german() ? 0 : 1]; if (code.startsWith('Digit')) return code[5];
    const k = /^Key(.)$/.exec(code)?.[1]; if (k) return german() ? { Y: 'Z', Z: 'Y' }[k] || k : k;
    return code.replace('Numpad', 'Num ');
  }
  refuse(action, code) {
    const old = this.code(action), other = this.back[code], wheel = c => c.startsWith('Wheel');
    if (other && other !== action && old === 'Escape') return `Hier liegt schon „${ACTIONS[other]}“. Nimm für die Pause eine freie Taste.`;
    if ((wheel(code) && HELD.includes(action)) || (wheel(old) && HELD.includes(other))) return 'Das Mausrad lässt sich nicht gedrückt halten. Nimm dafür bitte eine Taste.';
    return SYSTEM.test(code) ? 'Diese Taste braucht der Browser selbst. Nimm bitte eine andere.' : '';
  }
  // returns the action that got the old key in exchange, so no action is ever left without one
  bind(action, code, key) {
    const old = this.code(action), other = this.back[code]; if (other === action) return null;
    if (key?.length === 1 && key !== ' ') this.names[code] = key;
    const put = (a, c) => { if (a === c) delete this.keys[a]; else this.keys[a] = c; };
    put(action, code); if (other) put(other, old); this.load(this); return other || null;
  }
}

// ---------- touch buttons: size, side and free placement ----------
const PAIRS = { tAct: ['tAct'], tJump: ['tJump'], tBuild: ['tBuild', 'tRot'], tDel: ['tDel', 'tDone'], tLab: ['tLab'], tHall: ['tHall'], tPause: ['tPause'] };
const el = id => document.getElementById(id), lim = (v, a, b) => Math.max(a, Math.min(b, v));

export function applyTouch(p) {
  const b = document.body; b.classList.toggle('lefty', !!p.lefty); b.style.setProperty('--k', Math.min(p.size, Math.max(0.8, Math.min(innerWidth, innerHeight) / 325))); b.style.setProperty('--a', p.alpha);
  for (const id in PAIRS) for (const t of PAIRS[id]) { const at = p.layout?.[id]; Object.assign(el(t).style, at ? { left: `${at[0] * 100}%`, top: `${at[1] * 100}%`, right: 'auto', bottom: 'auto', translate: '-50% -50%' } : { left: '', top: '', right: '', bottom: '', translate: '' }); }
}

// Lets the player drag the buttons around until done() is called. Positions are fractions of the screen, stored for the right-handed layout.
export function arrange(prefs, done) {
  const root = el('arrange'), off = new AbortController(), o = { capture: true, signal: off.signal }; let drag = null;
  document.body.classList.add('arrange'); root.hidden = false; const was = el('touch').hasAttribute('data-off'); el('touch').removeAttribute('data-off');
  const stop = e => { e.preventDefault(); e.stopPropagation(); };
  addEventListener('pointerdown', e => { const t = e.target.closest?.('#touch button'); if (!t) return; stop(e); const r = t.getBoundingClientRect(); drag = { id: t.id, p: e.pointerId, dx: r.x + r.width / 2 - e.clientX, dy: r.y + r.height / 2 - e.clientY, w: r.width / 2, h: r.height / 2 }; }, o);
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.p) return; stop(e); const x = lim(e.clientX + drag.dx, drag.w, innerWidth - drag.w) / innerWidth, y = lim(e.clientY + drag.dy, drag.h, innerHeight - drag.h) / innerHeight;
    prefs.layout[drag.id] = [prefs.lefty ? 1 - x : x, y]; applyTouch(prefs);
  }, o);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (drag?.p === e.pointerId) { stop(e); drag = null; } }, o);
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.a === 'reset') { prefs.layout = {}; applyTouch(prefs); return; }
    off.abort(); root.hidden = true; document.body.classList.remove('arrange'); el('touch').toggleAttribute('data-off', was); done();
  }, { signal: off.signal });
}
