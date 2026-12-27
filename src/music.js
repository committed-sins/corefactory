// The score: recorded CC0 pieces (see music/CREDITS.md), chosen by what is going on in the world.
// Pieces are loaded when their turn comes, never looped, and separated by silence so that rain and machines get their turn.
const SETS = {
  menu: ['the-world-fell-silent'],
  dark: ['dirty-rain', 'outpost'],
  morning: ['morning', 'synthwave-4k', 'lifewave-2k'],
  day: ['afternoon', 'lifewave-2k', 'synthwave-4k'],
  night: ['night', 'the-world-fell-silent', 'outpost'],
  finale: ['synthwave-421k'],
};
const AFTER = ['synthwave-421k']; // joins the day once the core burns
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

export function moodOf({ menu, finale, storm, charged, hour }) {
  if (finale) return 'finale'; if (menu) return 'menu';
  if (!charged || storm > 0.5) return 'dark';
  return hour < 5.5 || hour > 19.5 ? 'night' : hour < 11 ? 'morning' : 'day';
}

export class Music {
  constructor(ctx, out) {
    this.ctx = ctx; this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(out);
    this.decks = [0, 1].map(() => { // two players, so that pieces can blend
      const el = document.createElement('audio'), g = ctx.createGain(); el.preload = 'auto'; g.gain.value = 0;
      ctx.createMediaElementSource(el).connect(g).connect(this.out);
      el.src = SILENT; el.play().catch(() => {}); // phones only allow later playback on players started by a tap
      return { el, g: g.gain, track: null };
    });
    this.deck = 0; this.mood = null; this.wait = 1.5; this.recent = [];
  }
  get track() { return this.decks[this.deck].track; }
  setVolume(v) { this.level = v; this.out.gain.setTargetAtTime(v * 0.85, this.ctx.currentTime, 0.2); if (!v) this.stop(0.3); }
  stop(fade) {
    const d = this.decks[this.deck]; if (!d.track) return; d.track = null; d.g.setTargetAtTime(0, this.ctx.currentTime, fade / 3);
    const id = d.id; setTimeout(() => { if (d.id === id) d.el.pause(); }, fade * 1000 + 200);
  }
  play(name) {
    this.stop(4); this.deck ^= 1; const d = this.decks[this.deck], id = d.id = (d.id || 0) + 1, t = this.ctx.currentTime; d.track = name;
    this.recent = [...this.recent, name].slice(-2); d.g.cancelScheduledValues(t); d.g.setValueAtTime(1, t);
    const over = gap => { if (d.id === id && d.track) { d.track = null; this.wait = gap; } };
    d.el.onended = () => over(14 + Math.random() * 22); d.el.onerror = () => over(20);
    // fetched whole: Safari refuses to stream from servers without range requests, such as tools/serve.py
    fetch(`music/${name}.mp3`).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(b => {
      if (d.id !== id || d.track !== name) return; if (d.url) URL.revokeObjectURL(d.url);
      d.el.src = d.url = URL.createObjectURL(b); if (!document.hidden) return d.el.play();
    }).catch(e => { if (e.name !== 'AbortError') over(20); });
  }
  update(dt, s) {
    const mood = moodOf(s), was = this.mood; this.mood = mood; if (!this.level) return;
    // the big moments change the music at once, dusk and dawn wait for the piece to end
    if (was && mood !== was && (was === 'dark' || was === 'menu' || mood === 'menu' || mood === 'finale') && !(mood === 'night' && was === 'menu' && this.track)) { this.stop(mood === 'finale' ? 2 : 5); this.wait = mood === 'finale' ? 0.2 : 2.5; }
    if (this.track || (this.wait -= dt) > 0) return;
    const set = s.done && (mood === 'day' || mood === 'morning') ? [...SETS[mood], ...AFTER] : SETS[mood], fresh = set.filter(n => !this.recent.includes(n)), from = fresh.length ? fresh : set;
    this.play(from[mood === 'dark' ? 0 : Math.random() * from.length | 0]);
  }
  sleep(hidden) { for (const d of this.decks) if (d.track) { if (hidden) d.el.pause(); else d.el.play().catch(() => {}); } }
}
