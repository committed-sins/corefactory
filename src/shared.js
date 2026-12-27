// One special world on the server (tools/server.mjs), open to whoever knows its password. It is played from its own place in
// localStorage, next to the player's own game, and saved back to the server.
import { pack, unpack } from './backup.js';
export const WORLD = 'corefactory-world-v1';
const STATE = 'corefactory-world-state', KEY = 'corefactory-world-key';
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* storage may be blocked */ } };
const EVERY = 30000;

export class Shared {
  constructor(dev, changed) {
    this.dev = dev; this.changed = changed; this.on = false; this.info = null; this.key = get(KEY); this.live = false; this.busy = null; this.error = '';
    let s = null; try { s = JSON.parse(get(STATE)); } catch { /* start fresh */ }
    this.rev = s?.rev ?? -1; this.synced = s?.synced ?? ''; this.own = !!s?.own; // the server version the local world is based on, what the server has of it, and whether it was played as the world or as a copy
    if (!self.claude?.use && location.protocol.startsWith('http')) this.probe();
    setInterval(() => this.push(), EVERY);
  }
  get editor() { return this.on && !!this.key; }
  get spare() { return !this.own && !!get(WORLD); } // a copy left over after somebody else saved first
  note() { set(STATE, JSON.stringify({ rev: this.rev, synced: this.synced, own: this.own })); }
  mark(text) { return `${text.length}:${[...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)}`; }
  async call(method, path = '', body, keepalive = false) {
    const headers = {}; if (this.key) headers['x-world-key'] = encodeURIComponent(this.key); if (body) headers['content-type'] = 'application/json';
    const r = await fetch(`api/world${path}${path.includes('?') ? '&' : '?'}dev=${encodeURIComponent(this.dev)}`, { method, headers, body: body && JSON.stringify(body), keepalive, cache: 'no-store' });
    let d = null; try { d = await r.json(); } catch { /* not our server */ }
    if (!r.ok || !d) throw Object.assign(new Error(d?.error || `http ${r.status}`), { code: d?.error || 'offline', status: r.status });
    return d;
  }
  async probe() { // other web servers have no world; then the menu does not mention it
    try { this.on = (await this.call('GET', '/status')).world === true; } catch { return; }
    if (this.on) this.changed();
  }
  async unlock(key) {
    const old = this.key; this.key = key;
    try { this.info = await this.call('GET', '?info'); set(KEY, key); } catch (e) { this.key = old; throw e; }
  }
  async refresh() { this.info = await this.call('GET', '?info'); }
  lock() { this.key = this.info = null; set(KEY, null); }
  // Brings the server's world into localStorage. Resolves to what happened: 'mine' = the newer local state was kept.
  async open() {
    await this.busy;
    const d = await this.call('GET'), text = get(WORLD); this.info = d;
    if (this.editor && this.own && text && !d.empty && (d.rev === this.rev || d.mine) && this.mark(text) !== this.synced) { this.rev = d.rev; this.note(); this.live = true; this.push(); return 'mine'; }
    if (text) set(`${WORLD}-old`, text);
    this.rev = d.rev;
    if (d.empty) { set(WORLD, null); this.synced = ''; } else { const t = JSON.stringify(await unpack(d.save)); set(WORLD, t); this.synced = this.mark(t); }
    this.live = this.own = this.editor; this.note(); return d.empty ? 'empty' : 'server';
  }
  copy() { this.live = this.own = false; this.note(); }
  // Saves the local world to the server if it changed. Resolves when a running save is through.
  push(leaving = false) {
    if (this.busy) return this.busy; const text = get(WORLD); if (!this.live || !this.editor || !text) return Promise.resolve();
    const mark = this.mark(text); if (mark === this.synced) return Promise.resolve();
    return this.busy = (async () => {
      try {
        const d = await this.call('PUT', '', { rev: this.rev, save: await pack(text) }, leaving);
        this.info = d; this.rev = d.rev; this.synced = mark; this.error = ''; this.note();
      } catch (e) {
        this.error = e.code || 'offline';
        if (e.code === 'newer') { this.copy(); this.lost?.('Jemand anders hat die gemeinsame Welt gespeichert. Du spielst jetzt auf einer Kopie weiter.'); }
        else if (e.code === 'wrong') { this.copy(); this.lock(); this.lost?.('Das Passwort für die gemeinsame Welt stimmt nicht mehr. Du spielst jetzt auf einer Kopie weiter.'); }
      }
      this.busy = null;
    })();
  }
  async replace(code) { this.live = false; await this.busy; const save = await pack(JSON.stringify(await unpack(code))); this.info = await this.call('GET', '?info'); this.info = await this.call('PUT', '', { rev: this.info.rev, save, replace: true }); this.forget(); }
  async restart() { this.live = false; await this.busy; this.info = await this.call('POST', '/restart'); this.forget(); this.rev = this.info.rev; this.live = this.own = true; this.note(); }
  async restore(rev) { this.live = false; await this.busy; this.info = await this.call('POST', '/restore', { rev }); this.forget(); }
  copies() { return this.call('GET', '/copies'); }
  forget() { const t = get(WORLD); if (t) set(`${WORLD}-old`, t); set(WORLD, null); this.synced = ''; this.rev = -1; this.copy(); }
}
