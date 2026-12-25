/* The beat, synthesised: two soft low knocks. Silent until the visitor asks, and it stops the instant the picture does. */
(function (FS) {
  'use strict';
  class Sound {
    constructor() { this.on = false; this.live = []; }
    toggle() {
      this.on = !this.on;
      if (this.on && !this.ctx) {
        const A = window.AudioContext || window.webkitAudioContext;
        if (!A) { this.on = false; return false; }
        this.ctx = new A();
        this.out = this.ctx.createDynamicsCompressor();
        this.out.connect(this.ctx.destination);
      }
      if (this.ctx) this.on ? this.ctx.resume() : this.cut();
      return this.on;
    }
    knock(at, from, to, level, length) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + length * 0.6);
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + 0.018); g.gain.exponentialRampToValueAtTime(0.0001, at + length);
      o.connect(g).connect(this.out); o.start(at); o.stop(at + length + 0.02);
      const pair = { o, g }; this.live.push(pair); o.onended = () => { this.live = this.live.filter((x) => x !== pair); };
    }
    // weight 0..1: a step deeper into the walk sounds lower and longer
    beat(weight) {
      if (!this.on || !this.ctx) return;
      const t = this.ctx.currentTime + 0.005, low = 1 - 0.25 * weight;
      this.knock(t, 92 * low, 41 * low, 0.85, 0.24 + 0.25 * weight);
      this.knock(t + 0.27, 74 * low, 36 * low, 0.42, 0.20 + 0.2 * weight);
    }
    cut() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      for (const { o, g } of this.live) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0, t); try { o.stop(t); } catch (e) { /* already over */ } }
      this.live = [];
    }
  }
  FS.Sound = Sound;
})(window.FS = window.FS || {});
