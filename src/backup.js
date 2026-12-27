// Copies of the save outside this browser. localStorage belongs to one browser and can be wiped, so when the game runs
// as an artifact with a database, every save also goes there: one entry per device, game and day. Elsewhere this does nothing.
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage may be blocked */ } };
const day = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
export async function pack(text) { // gzip and base64: a large factory shrinks to a tenth
  if (!self.CompressionStream) return text;
  return 'CF1:' + b64(new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()));
}
export async function unpack(code) { // returns the save as an object or throws
  let text = code.trim();
  if (text.startsWith('CF1:')) text = await new Response(new Blob([Uint8Array.from(atob(text.slice(4).replace(/\s/g, '')), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  const s = JSON.parse(text); if (s?.v !== 1 || !s.flags || !Array.isArray(s.pos) || !Array.isArray(s.factory?.list) || !Array.isArray(s.found)) throw new Error('not a save'); return s;
}

export class Backup {
  constructor(key, restored) {
    this.key = key; this.restored = restored; this.db = null; this.at = 0; this.error = ''; this.sent = ''; this.busy = false;
    this.dev = read('corefactory-device') || Math.random().toString(36).slice(2, 8); write('corefactory-device', this.dev);
    const use = self.claude?.use; if (!use) return;
    Promise.resolve(use.call(self.claude, 'db')).then(db => { this.db = db; if (db) { this.fetchLost(); this.push(); setInterval(() => this.push(), 60000); } }).catch(() => {});
  }
  async fetchLost() { // some browsers forget localStorage on restart: bring the newest copy back when there is no save at all
    if (read(this.key)) return;
    try { const [c] = await this.list(); if (!c) return; const s = await unpack(c.save); if (read(this.key)) return; const text = JSON.stringify(s); write(this.key, text); this.sent = text; this.restored?.(); } catch (e) { this.error = e?.code || String(e); }
  }
  async push() { // sends what is in localStorage, untouched, if it changed
    const text = read(this.key); if (!this.db || this.busy || !text || text === this.sent) return; this.busy = true;
    try {
      const s = JSON.parse(text), now = new Date();
      await this.db.doc(`saves/${this.dev}_${s.flags?.id || 'first'}_${day(now)}`).set({ save: await pack(text), at: now.toISOString(), played: Math.round(s.played || 0), buildings: s.factory?.list?.length || 0, tech: s.factory?.tech?.length || 0 });
      this.sent = text; this.at = Date.now(); this.error = '';
    } catch (e) { this.error = e?.code || String(e); }
    this.busy = false;
  }
  async list() { const q = await this.db.collection('saves').orderBy('at', 'desc').limit(12).get(); return q.docs.map(d => ({ id: d.id, ...d.data() })); }
}
