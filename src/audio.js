// All effects are synthesised with Web Audio. Only the music in src/music.js plays files.
import { Music } from './music.js';
// Rain as what it is: thousands of single drops of very different loudness over a soft wash.
// Everything wraps around the end of the buffer, so the loop has no seam.
const RATE = 32000, LEN = RATE * 7;
function wash(out, amount, dull) { // pink-ish noise, run twice so the filter state matches at the seam
  let a = 0, b = 0, c = 0; for (let pass = 0, seed = 1; pass < 2; pass++) { seed = 1; for (let i = 0; i < LEN; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; const w = seed / 2147483648; a = a * 0.997 + w * 0.03; b = b * 0.96 + w * 0.09; c = c * dull + w * (1 - dull); if (pass) out[i] += (a + b * 0.8 + c * 0.7) * amount; } }
}
function drops(outs, count, { lo, hi, len, gain, noisy }) {
  for (let n = 0; n < count; n++) {
    const at = Math.random() * LEN | 0, f = lo * (hi / lo) ** Math.random() * 2 * Math.PI / RATE, size = Math.min(1, 0.07 / (0.06 + Math.random())), l = len * (0.5 + Math.random()) * RATE | 0, pan = Math.random(), g = gain * size, gl = g * Math.sqrt(1 - pan), gr = g * Math.sqrt(pan); let ph = Math.random() * 6;
    for (let i = 0; i < l; i++) { const env = Math.min(1, i / 12) * Math.exp(-5.5 * i / l), s = (Math.sin(ph) * (1 - noisy) + (Math.random() * 2 - 1) * noisy) * env; ph += f * (1 + 0.25 * i / l); const k = (at + i) % LEN; outs[0][k] += s * gl; outs[1][k] += s * gr; }
  }
}
function rainBuffer(roof) {
  const o = [new Float32Array(LEN), new Float32Array(LEN)];
  wash(o[0], roof ? 0.16 : 0.2, roof ? 0.9 : 0.55); wash(o[1], roof ? 0.16 : 0.2, roof ? 0.9 : 0.55); const half = o[1].slice(LEN / 2), first = o[1].slice(0, LEN / 2); o[1].set(half); o[1].set(first, LEN / 2); // decorrelate left and right
  if (roof) { drops(o, 2600, { lo: 260, hi: 900, len: 0.035, gain: 0.2, noisy: 0.35 }); drops(o, 1500, { lo: 900, hi: 2600, len: 0.016, gain: 0.1, noisy: 0.5 }); drops(o, 40, { lo: 170, hi: 420, len: 0.13, gain: 0.2, noisy: 0.12 }); } else { drops(o, 9000, { lo: 1400, hi: 6500, len: 0.006, gain: 0.13, noisy: 0.75 }); drops(o, 700, { lo: 500, hi: 1500, len: 0.022, gain: 0.15, noisy: 0.4 }); }
  let peak = 0; for (const c of o) for (const v of c) peak = Math.max(peak, Math.abs(v)); for (const c of o) for (let i = 0; i < LEN; i++) c[i] *= 0.8 / peak;
  return o;
}

export class Audio {
  constructor() { this.rainData = [rainBuffer(false), rainBuffer(true)]; this.ctx = null; this.vol = 0.7; this.music = 1; this.wet = 0; this.rainVol = 1; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const c = this.ctx; this.out = c.createGain(); this.out.gain.value = this.vol; const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
    const n = c.sampleRate * 3, b = this.noise = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.out); s.start(); return { g: g.gain, f: fl.frequency }; };
    [this.rain, this.roof] = this.rainData.map((d, k) => { const buf = c.createBuffer(2, LEN, RATE); d.forEach((q, ch) => buf.copyToChannel(q, ch)); const s = c.createBufferSource(), g = c.createGain(), soft = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = k ? 1700 : 2600; soft.Q.value = 0.3; s.buffer = buf; s.loop = true; g.gain.value = 0; s.connect(soft).connect(g).connect(this.out); s.start(); return g.gain; });
    this.wind = loop('lowpass', 320, 1.2); this.jet = loop('bandpass', 900, 0.8);
    this.motor = [48, 96.6, 145].map((f, k) => { const o = c.createOscillator(); o.type = k ? 'triangle' : 'sawtooth'; o.frequency.value = f; const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 260; const g = c.createGain(); g.gain.value = 0; o.connect(fl).connect(g).connect(this.out); o.start(); return { g: g.gain, k: [0.05, 0.035, 0.02][k] }; });
    this.score = new Music(c, this.out); this.score.setVolume(this.music);
    document.addEventListener('visibilitychange', () => { this.score.sleep(document.hidden); if (document.hidden) c.suspend(); else c.resume(); });
  }
  setVolume(v) { this.vol = v; if (this.ctx) this.out.gain.value = v; }
  setRain(v) { this.rainVol = v; }
  setMusic(v) { this.music = v; this.score?.setVolume(v); }
  tone(f, t, { type = 'sine', gain = 0.15, to = f, at = 0, attack = 0.005 } = {}) {
    if (!this.ctx) return; const c = this.ctx, s = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(Math.max(1, to), s + t);
    g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(gain, s + attack); g.gain.exponentialRampToValueAtTime(0.0001, s + t); o.connect(g).connect(this.out); o.start(s); o.stop(s + t + 0.05);
  }
  burst(f, t, { type = 'lowpass', gain = 0.3, to = f, at = 0, q = 1, attack = 0.004 } = {}) {
    if (!this.ctx) return; const c = this.ctx, s = c.currentTime + at, n = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    n.buffer = this.noise; n.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, s); fl.frequency.exponentialRampToValueAtTime(Math.max(20, to), s + t);
    g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(gain, s + attack); g.gain.exponentialRampToValueAtTime(0.0001, s + t); n.connect(fl).connect(g).connect(this.out); n.start(s, Math.random() * 2); n.stop(s + t + 0.05);
  }
  step(inside, metal) { const r = 0.9 + Math.random() * 0.2; this.burst(metal ? 1500 : inside ? 620 * r : 380 * r, 0.09, { gain: inside ? 0.16 : 0.12 }); this.tone((metal ? 190 : 92) * r, 0.1, { type: 'triangle', gain: metal ? 0.09 : 0.06, to: 60 }); this.burst(3200, 0.05, { type: 'bandpass', gain: 0.02, at: 0.03, q: 5 }); }
  thunder(d = 0) { this.burst(1800, 0.5, { gain: 0.5 * (1 - d * 0.7), to: 200 }); this.burst(170, 4.5, { gain: 0.9 * (1 - d * 0.5), to: 40, attack: 0.05 + d * 0.5 }); this.burst(90, 6, { gain: 0.6, to: 30, at: 0.7, attack: 0.6 }); }
  play(id) {
    switch (id) {
      case 'jump': this.burst(900, 0.18, { gain: 0.08, to: 300 }); this.tone(140, 0.18, { type: 'triangle', gain: 0.07, to: 260 }); break;
      case 'land': this.burst(300, 0.16, { gain: 0.3 }); break;
      case 'ui': this.tone(880, 0.06, { type: 'square', gain: 0.025 }); break;
      case 'no': this.tone(170, 0.16, { type: 'square', gain: 0.045, to: 120 }); break;
      case 'build': this.burst(1200, 0.08, { gain: 0.25 }); this.tone(150, 0.2, { type: 'triangle', gain: 0.22, to: 70 }); this.tone(1250, 0.12, { gain: 0.04, at: 0.05 }); break;
      case 'remove': this.burst(2000, 0.18, { gain: 0.16, to: 300 }); this.tone(320, 0.18, { type: 'triangle', gain: 0.1, to: 90 }); break;
      case 'mine': this.burst(2600, 0.07, { type: 'bandpass', gain: 0.3, q: 2 }); this.tone(230 + Math.random() * 60, 0.09, { type: 'triangle', gain: 0.14, to: 90 }); break;
      case 'crumble': this.burst(900, 0.5, { gain: 0.4, to: 120 }); for (let k = 0; k < 7; k++) this.burst(500 + Math.random() * 1600, 0.06, { type: 'bandpass', gain: 0.22, q: 2, at: 0.05 + Math.random() * 0.45 }); break;
      case 'pickup': this.tone(520, 0.09, { type: 'triangle', gain: 0.12 }); this.tone(780, 0.16, { type: 'triangle', gain: 0.12, at: 0.08 }); break;
      case 'goal': [523, 659, 784, 1046].forEach((f, k) => this.tone(f, 0.5, { type: 'triangle', gain: 0.1, at: k * 0.1 })); break;
      case 'tech': [392, 494, 587, 784].forEach((f, k) => this.tone(f, 0.7, { gain: 0.11, at: k * 0.09 })); break;
      case 'lever': this.burst(700, 0.12, { gain: 0.6 }); this.tone(85, 0.4, { type: 'square', gain: 0.14, to: 45 }); break;
      case 'power': this.tone(28, 3.4, { type: 'sawtooth', gain: 0.22, to: 96, attack: 1 }); for (let k = 0; k < 7; k++) { this.burst(1500, 0.07, { gain: 0.35, at: 0.35 + k * 0.28 }); this.tone(110, 0.25, { type: 'square', gain: 0.05, at: 0.35 + k * 0.28, to: 100 }); } break;
      case 'boot': this.tone(1200, 0.05, { type: 'square', gain: 0.03 }); break;
      case 'core': this.tone(40, 7, { type: 'sawtooth', gain: 0.18, to: 160, attack: 2 }); [196, 247, 294, 392, 494].forEach((f, k) => this.tone(f, 6, { gain: 0.09, at: 1 + k * 0.5, attack: 1.4 })); break;
      case 'off': this.tone(300, 1.6, { type: 'triangle', gain: 0.16, to: 30 }); break;
    }
  }
  voice(n) { for (let k = 0; k < Math.min(9, n / 6); k++) this.tone(300 + Math.random() * 380, 0.07, { type: 'square', gain: 0.02, at: k * 0.075 }); }
  update(dt, s) { // s: {rain, machines, jet, inside} and what the music needs
    if (!this.ctx) return; const t = this.ctx.currentTime, to = (p, v) => p.setTargetAtTime(v, t, 0.25);
    const gust = 0.82 + 0.13 * Math.sin(t * 0.31) + 0.08 * Math.sin(t * 0.83 + 2); // showers swell and fade
    this.wet = s.rain > 0.2 ? Math.min(1, this.wet + dt / 40) : 0; // steady rain steps back after a while, as it does for the ear
    const rain = s.rain * gust * this.rainVol * (1 - 0.4 * this.wet); to(this.rain, rain * (s.inside ? 0.06 : 0.3)); to(this.roof, rain * (s.inside ? 0.17 : 0.02));
    if (s.rain > 0.2 && s.inside && !s.dry && Math.random() < dt * 0.4) { const f = 700 + Math.random() * 900, v = Math.min(1, this.rainVol); this.tone(f, 0.09, { gain: 0.015 * v, to: f * 1.7 }); this.tone(f * 0.6, 0.16, { gain: 0.007 * v, to: f, at: 0.05 }); } // leaks in the roof
    to(this.wind.g, (s.inside ? 0.05 : 0.13) * (0.7 + 0.3 * Math.sin(t * 0.37)) * (1 + s.rain * 0.4 * this.rainVol)); to(this.wind.f, 260 + 120 * Math.sin(t * 0.23)); this.jet.g.setTargetAtTime(s.jet ? 0.2 : 0, t, 0.05);
    for (const m of this.motor) to(m.g, m.k * Math.min(1.6, s.machines));
    this.score.update(dt, s);
  }
}
