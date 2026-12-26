/*
 * One gesture, one step. A trackpad flick is a run of wheel events that swells, fades and may go on for two
 * seconds; all of it counts once. The next step needs a pause, or a clear new push on top of the fading one.
 * When the page misses frames the browser adds the waiting events together, so a late event can be large
 * without anyone having pushed: size is only believed when the rate, px per ms, has risen too.
 */
(function (FS) {
  'use strict';
  const G = FS.tuning.gesture;

  const REST = { sum: 0, peak: 0, low: Infinity, slowest: Infinity, spent: false };

  // Zoomed in, a drag or a wheel means "let me see the rest of this", so it moves the view and never the walk.
  const zoomed = () => !!window.visualViewport && visualViewport.scale > 1.01;

  class Gestures {
    // active(): should input move the page at all. move(dir): +1 forward, -1 back. leave(): the visitor wants out.
    constructor(el, { active, move, leave }) {
      Object.assign(this, { active, move, leave, last: -1e9 }, REST);
      addEventListener('wheel', (e) => this.wheel(e), { passive: false });
      addEventListener('keydown', (e) => this.key(e));
      this.once();
      if (window.visualViewport) visualViewport.addEventListener('resize', () => el.classList.toggle('zoomed', zoomed()));
      let from = null;
      el.addEventListener('touchstart', (e) => { from = e.touches.length === 1 && active() && !zoomed() ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
      el.addEventListener('touchmove', (e) => {
        if (!from || e.touches.length !== 1) return;
        const dx = from[0] - e.touches[0].clientX, dy = from[1] - e.touches[0].clientY, d = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
        if (Math.abs(d) < G.swipe) return;
        from = null; move(Math.sign(d));
      }, { passive: true });
    }

    wheel(e) {
      if (e.ctrlKey || !this.active() || zoomed()) return;   // ctrl + wheel is zoom, and stays zoom
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
      const d = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * unit, size = Math.abs(d), now = e.timeStamp;   // when the hand moved, not when we got to it
      const gap = now - this.last, rate = size / Math.max(gap, 8); this.last = now;
      const fading = this.low < this.peak * 0.45, faster = rate > this.slowest * G.flick;
      const pause = gap > G.wheelGap && !(fading && !faster && gap < G.stall);
      const again = this.spent && fading && faster && this.peak > 24 && size > 24 && size > this.low * G.flick;
      if (pause || again) Object.assign(this, REST); else this.slowest = Math.min(this.slowest, rate);
      if (size >= this.peak) { this.peak = size; this.low = size; } else this.low = Math.min(this.low, size);
      this.sum += d;
      if (!this.spent && Math.abs(this.sum) >= G.wheel) { this.spent = true; this.move(Math.sign(this.sum)); }
    }

    // A key held down is one gesture too. It acts once, on the control it went down on: its repeats press
    // nothing, and neither does letting go of it after focus has moved on, as it does at the stop and at the end.
    once() {
      const presses = (e) => (e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('button, a');
      let on = null;
      addEventListener('keydown', (e) => { if (!e.repeat) on = e.target; else if (presses(e)) e.preventDefault(); }, true);
      addEventListener('keyup', (e) => { if (presses(e) && e.target !== on) e.preventDefault(); }, true);
    }

    key(e) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (e.key === 'Escape') { this.leave(); return; }
      if (!this.active() || zoomed()) return;
      const onControl = e.target.closest && e.target.closest('button, a');
      const dir = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[e.key] || (!onControl && (e.key === ' ' || e.key === 'Enter') ? (e.shiftKey ? -1 : 1) : 0);
      if (!dir) return;
      e.preventDefault(); if (!e.repeat) this.move(dir);
    }
  }
  FS.Gestures = Gestures;
})(window.FS = window.FS || {});
