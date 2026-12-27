// All sound is synthesised with Web Audio; there are no audio files.
export class Audio {
  constructor() { this.ctx = null; this.vol = 0.7; this.music = true; this.hum = 0; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const c = this.ctx; this.out = c.createGain(); this.out.gain.value = this.vol; const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
    const n = c.sampleRate * 3, b = this.noise = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.out); s.start(); return { g: g.gain, f: fl.frequency }; };
    this.rain = loop('bandpass', 2600, 0.35); this.wind = loop('lowpass', 320, 1.2); this.jet = loop('bandpass', 900, 0.8);
    this.motor = [48, 96.6, 145].map((f, k) => { const o = c.createOscillator(); o.type = k ? 'triangle' : 'sawtooth'; o.frequency.value = f; const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 260; const g = c.createGain(); g.gain.value = 0; o.connect(fl).connect(g).connect(this.out); o.start(); return { g: g.gain, k: [0.05, 0.035, 0.02][k] }; });
    this.nextChord = c.currentTime + 3; this.chord = 0;
  }
  setVolume(v) { this.vol = v; if (this.ctx) this.out.gain.value = v; }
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
  update(dt, s) { // s: {rain, wind, machines, jet, inside, calm}
    if (!this.ctx) return; const t = this.ctx.currentTime, to = (p, v) => p.setTargetAtTime(v, t, 0.25);
    to(this.rain.g, s.rain * (s.inside ? 0.1 : 0.16)); to(this.rain.f, s.inside ? 1100 : 2700); to(this.wind.g, (s.inside ? 0.05 : 0.13) * (0.7 + 0.3 * Math.sin(t * 0.37)) * (1 + s.rain)); to(this.wind.f, 260 + 120 * Math.sin(t * 0.23)); this.jet.g.setTargetAtTime(s.jet ? 0.2 : 0, t, 0.05);
    for (const m of this.motor) to(m.g, m.k * Math.min(1.6, s.machines));
    if (this.music && t > this.nextChord) { // slow pads, a different one every few seconds
      const ch = s.calm ? [[220, 261.6, 329.6], [174.6, 220, 261.6], [130.8, 196, 329.6], [196, 246.9, 293.7]] : [[110, 164.8, 220], [103.8, 155.6, 246.9], [98, 146.8, 233.1]], c = ch[this.chord++ % ch.length];
      c.forEach((f, k) => { this.tone(f, 9, { gain: 0.028, attack: 3, at: k * 0.3 }); this.tone(f * 1.004, 9, { type: 'triangle', gain: 0.012, attack: 3.4, at: k * 0.3 }); });
      if (s.calm && Math.random() < 0.8) for (let k = 0; k < 3; k++) this.tone(c[(k * 2) % 3] * 2, 2.6, { gain: 0.03, at: 1 + k * 0.9 + Math.random() * 0.3 });
      this.nextChord = t + 7.5;
    }
  }
}
