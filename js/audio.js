'use strict';
// Synthesized sound effects and a soft generative soundtrack (WebAudio, no files).

const SFX = {
  ctx: null, master: null, music: null, enabled: true, musicOn: true, last: {}, noiseBuf: null,
  musicT: 0, musicStep: 0, mood: 'meadow',

  init() {
    const s = Store.get('embervale.settings', {});
    this.enabled = s.sfx !== false; this.musicOn = s.music !== false;
  },
  saveSettings() { Store.set('embervale.settings', { sfx: this.enabled, music: this.musicOn }); },

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(this.ctx.destination);
      this.music = this.ctx.createGain(); this.music.gain.value = this.musicOn ? 0.16 : 0; this.music.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 0.6;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { this.ctx = null; }
  },

  tone(type, f0, f1, dur, vol, delay, dest) {
    const c = this.ctx, t = c.currentTime + (delay || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, vol, freq, q, delay, type) {
    const c = this.ctx, t = c.currentTime + (delay || 0);
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq || 1000; f.Q.value = q || 1;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.05);
  },

  play(name) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = performance.now();
    if (this.last[name] && now - this.last[name] < 45) return;
    this.last[name] = now;
    switch (name) {
      case 'hit': this.noise(0.12, 0.35, 900, 0.8); this.tone('square', 140, 60, 0.08, 0.08); break;
      case 'crit': this.noise(0.2, 0.5, 700, 0.6); this.tone('sawtooth', 220, 50, 0.18, 0.12); break;
      case 'spellhit': this.noise(0.15, 0.2, 2200, 1.5); break;
      case 'hurt': this.tone('sawtooth', 180, 90, 0.12, 0.08); break;
      case 'whiff': this.noise(0.12, 0.15, 3000, 2, 0, 'highpass'); break;
      case 'swing': this.noise(0.1, 0.12, 2600, 1.5, 0, 'highpass'); break;
      case 'bow': this.tone('triangle', 600, 200, 0.12, 0.12); this.noise(0.08, 0.1, 4000, 2); break;
      case 'throw': this.noise(0.25, 0.12, 1500, 1); break;
      case 'cast_fire': case 'cast_meteor': this.noise(0.35, 0.25, 500, 0.7); this.tone('sawtooth', 120, 300, 0.3, 0.05); break;
      case 'cast_frost': this.tone('sine', 1800, 900, 0.3, 0.08); this.noise(0.2, 0.1, 5000, 3); break;
      case 'cast_holy': this.tone('sine', 880, 1320, 0.3, 0.08); this.tone('sine', 1320, 1760, 0.3, 0.05, 0.05); break;
      case 'cast_shadow': this.tone('sawtooth', 220, 110, 0.35, 0.06); this.tone('sine', 110, 80, 0.4, 0.1); break;
      case 'cast_arcane': this.tone('triangle', 660, 1320, 0.25, 0.08); break;
      case 'cast_nature': this.tone('triangle', 440, 660, 0.25, 0.08); this.noise(0.2, 0.08, 1200, 2); break;
      case 'cast_web': this.noise(0.2, 0.1, 2000, 4); break;
      case 'channel': this.tone('sine', 330, 495, 0.25, 0.04); break;
      case 'heal': for (let i = 0; i < 3; i++) this.tone('sine', 660 * Math.pow(1.25, i), 0, 0.35, 0.06, i * 0.07); break;
      case 'charge': this.noise(0.3, 0.3, 400, 0.5); break;
      case 'blink': this.tone('sine', 400, 1600, 0.2, 0.08); break;
      case 'summon': case 'shift': this.tone('triangle', 200, 600, 0.5, 0.08); this.noise(0.4, 0.08, 800, 1); break;
      case 'aggro': this.tone('square', 220, 330, 0.1, 0.05); break;
      case 'slam': this.noise(0.5, 0.5, 120, 0.5, 0, 'lowpass'); this.tone('sine', 80, 30, 0.5, 0.4); break;
      case 'nova': this.noise(0.6, 0.4, 600, 0.5); this.tone('sawtooth', 300, 60, 0.6, 0.12); break;
      case 'roar': this.tone('sawtooth', 120, 70, 0.6, 0.15); this.noise(0.6, 0.2, 400, 0.6); break;
      case 'die': this.tone('triangle', 300, 80, 0.3, 0.08); break;
      case 'bossdie': this.tone('sawtooth', 200, 40, 1.2, 0.18); this.noise(1.0, 0.3, 300, 0.5); break;
      case 'target': this.tone('sine', 1200, 0, 0.05, 0.03); break;
      case 'jump': this.tone('sine', 300, 520, 0.12, 0.05); break;
      case 'potion': this.tone('sine', 500, 900, 0.15, 0.08); this.tone('sine', 700, 1100, 0.15, 0.06, 0.08); break;
      case 'equip': this.noise(0.12, 0.2, 2500, 3); this.tone('square', 300, 200, 0.06, 0.04); break;
      case 'coin': this.tone('square', 1568, 0, 0.08, 0.05); this.tone('square', 2093, 0, 0.12, 0.05, 0.06); break;
      case 'loot': this.tone('triangle', 900, 1200, 0.1, 0.06); break;
      case 'levelup': [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone('triangle', f, 0, 0.5, 0.1, i * 0.09)); this.tone('sine', 262, 0, 1.2, 0.08); break;
      case 'questaccept': this.tone('triangle', 587, 0, 0.18, 0.08); this.tone('triangle', 880, 0, 0.25, 0.08, 0.1); break;
      case 'questdone': [784, 988, 1175, 1568].forEach((f, i) => this.tone('triangle', f, 0, 0.35, 0.08, i * 0.08)); break;
      case 'death': [392, 330, 262, 196].forEach((f, i) => this.tone('triangle', f, 0, 0.6, 0.1, i * 0.25)); break;
      case 'whoosh': this.noise(0.3, 0.12, 800, 0.7); break;
      case 'door': this.tone('square', 90, 60, 0.25, 0.08); this.noise(0.25, 0.1, 400, 1); break;
      case 'gather': this.noise(0.4, 0.08, 1500, 2); break;
      case 'talk': this.tone('sine', 440, 520, 0.1, 0.05); break;
      case 'click': this.tone('square', 900, 0, 0.03, 0.03); break;
      case 'open': this.tone('triangle', 500, 700, 0.08, 0.05); break;
      case 'close': this.tone('triangle', 700, 500, 0.08, 0.05); break;
      case 'error': this.tone('square', 200, 160, 0.12, 0.05); break;
    }
  },

  // ---------------- soundtrack: slow pentatonic plucks over a drone, per mood
  setMood(mood) { this.mood = mood; },
  setMusic(on) { this.musicOn = on; if (this.music) this.music.gain.value = on ? 0.16 : 0; this.saveSettings(); },
  setSfx(on) { this.enabled = on; this.saveSettings(); },
  updateMusic(dt) {
    if (!this.ctx || !this.musicOn || this.ctx.state !== 'running') return;
    this.musicT -= dt;
    if (this.musicT > 0) return;
    const M = {
      meadow: { root: 262, scale: [0, 2, 4, 7, 9, 12, 14], tempo: 0.55, wave: 'triangle' },
      savanna: { root: 220, scale: [0, 3, 5, 7, 10, 12], tempo: 0.5, wave: 'triangle' },
      forest: { root: 196, scale: [0, 2, 3, 7, 8, 12], tempo: 0.7, wave: 'sine' },
      graveyard: { root: 185, scale: [0, 1, 5, 7, 8, 12], tempo: 0.8, wave: 'sine' },
      beach: { root: 294, scale: [0, 2, 4, 7, 9, 12, 16], tempo: 0.5, wave: 'triangle' },
      swamp: { root: 165, scale: [0, 3, 5, 6, 10, 12], tempo: 0.8, wave: 'sine' },
      volcanic: { root: 147, scale: [0, 1, 4, 5, 7, 8, 12], tempo: 0.45, wave: 'sawtooth' },
      snow: { root: 247, scale: [0, 2, 5, 7, 9, 12, 14], tempo: 0.75, wave: 'sine' },
      cave: { root: 131, scale: [0, 3, 7, 10, 12], tempo: 0.9, wave: 'sine' },
      town: { root: 262, scale: [0, 4, 7, 9, 12, 16], tempo: 0.45, wave: 'triangle' },
      combat: { root: 196, scale: [0, 3, 5, 7, 10, 12], tempo: 0.28, wave: 'square' },
    }[this.mood] || { root: 220, scale: [0, 2, 4, 7, 9], tempo: 0.6, wave: 'sine' };
    this.musicT = M.tempo * (Math.random() < 0.25 ? 2 : 1);
    this.musicStep++;
    const n = M.scale[Math.floor(Math.random() * M.scale.length)];
    const f = M.root * Math.pow(2, n / 12) * (Math.random() < 0.2 ? 2 : 1);
    if (Math.random() < 0.8) this.tone(M.wave, f, 0, M.tempo * 2.2, M.wave === 'square' || M.wave === 'sawtooth' ? 0.05 : 0.14, 0, this.music);
    if (this.musicStep % 8 === 0) this.tone('sine', M.root / 2, 0, M.tempo * 8, 0.12, 0, this.music);
  },
};
