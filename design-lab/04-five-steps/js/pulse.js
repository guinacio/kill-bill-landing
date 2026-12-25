/* One beat: two swellings, the second smaller. Zero at rest, about one at the top. */
(function (FS) {
  'use strict';
  const A = { rise: 0.075, late: 0.27, lateRise: 0.085, lateAmount: 0.5 };
  const bump = (t, k) => (t <= 0 ? 0 : (t / k) * Math.exp(1 - t / k));
  const beat = (t) => bump(t, A.rise) + A.lateAmount * bump(t - A.late, A.lateRise);
  const f = (n) => n.toFixed(3);
  const GLSL = `
  float bump(float t, float k){ return t <= 0. ? 0. : t/k * exp(1. - t/k); }
  float beat(float t){ return bump(t, ${f(A.rise)}) + ${f(A.lateAmount)} * bump(t - ${f(A.late)}, ${f(A.lateRise)}); }`;

  class Pulse {
    constructor() { this.bpm = 0; this.last = -10; this.before = -10; this.next = Infinity; this.onbeat = null; }
    start(now, bpm) { this.bpm = bpm; this.next = now; }
    // A press makes the page flinch: a beat at once, then the new rate.
    flinch(now, bpm) { this.bpm = bpm; this.strike(now); }
    strike(now) { this.before = this.last; this.last = now; this.next = this.bpm ? now + 60 / this.bpm : Infinity; if (this.onbeat) this.onbeat(); }
    stop() { this.bpm = 0; this.next = Infinity; }
    tick(now) { if (now >= this.next) this.strike(now); }
    // delay: seconds the beat needs to travel to a place
    at(now, delay) { return Math.max(beat(now - this.last - delay), beat(now - this.before - delay)); }
    quiet(now) { return now - this.last > 1.6; }
  }
  FS.Pulse = Pulse; FS.beat = beat; FS.beatGLSL = GLSL;
})(window.FS = window.FS || {});
