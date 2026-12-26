/*
 * The stage holds the clock, the camera, the five points and the presses, and draws one frame of all of it.
 * It knows nothing about modes, history or copy: app.js tells it what to do and it calls back when the
 * page has stopped, let go, or finished a step.
 */
(function (FS) {
  'use strict';
  const T = FS.tuning, clamp = (x) => Math.min(1, Math.max(0, x));
  const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const out3 = (x) => 1 - (1 - clamp(x)) ** 3;
  const toward = (a, b, dt, tau) => b + (a - b) * Math.exp(-dt / tau);

  // cubic-bezier(.68, 0, .18, 1) as a function: leaves slowly, arrives and stops
  function stride(x) {
    let t = x;
    for (let i = 0; i < 7; i++) { const u = 1 - t, f = 3 * u * u * t * 0.68 + 3 * u * t * t * 0.18 + t * t * t - x, d = 3 * u * u * 0.68 + 6 * u * t * (0.18 - 0.68) + 3 * t * t * (1 - 0.18); t = clamp(t - f / Math.max(d, 0.05)); }
    return t * t * (3 - 2 * t);
  }

  class Stage {
    constructor({ lines, type, world, palette, sound }) {
      this.world = world; this.sound = sound;
      this.field = FS.Field.create(lines, palette);
      this.word = new FS.Word(type, palette);
      this.pulse = new FS.Pulse();
      this.pulse.onbeat = () => { if (this.audible) sound.beat(this.step ? 0.3 + this.step.to * 0.14 : 0); };
      this.camera = { x: 0, y: 0, roll: 0 };
      this.quiet = []; this.marks = []; this.end = null; this.top = 0;   // where the chart's text ends
      this.lag = 0; this.frozen = null; this.on = {};
      this.reset();
      if (this.field) this.field.onrestore = () => this.redraw();
    }

    /* ---- state ---- */

    reset() {
      this.thaw();
      this.done = []; this.miss = null; this.step = null; this.lean = null; this.stopAt = null;
      this.points = (this.points || [0, 1, 2, 3, 4].map((i) => ({ i, tittle: i === 0 }))).map((p) => ({ ...p, press: null, hover: 0, over: false }));
      this.base = T.weightGone; this.letGoAt = null; this.audible = true;
      this.enterAt = null; this.entered = false;
      this.pulse.stop(); this.pulse.last = this.pulse.before = -10;
      Object.assign(this.camera, { x: 0, y: 0, roll: 0 });
      if (this.w) this.place();
    }

    // Seconds of the page's own time. It does not pass during the stop, whatever hands do meanwhile.
    clock() { return this.frozen ? this.frozen.at : performance.now() / 1000 - this.lag; }
    get held() { return !!this.frozen; }

    // Draw the lines outward from the heart, then start the pulse.
    enter() { this.enterAt = this.clock(); this.pulse.start(this.enterAt + T.pulse.enter * 0.8, T.pulse.bpm[0]); this.wake(); }

    // The chart as it stands after the fifth press, without the drama: for reloads, history and still pages.
    settle(order, hollow) {
      const t = this.clock(); this.reset(); this.entered = true;
      order.forEach(({ i, held }) => this.put(this.points[i], t - 60, held));
      this.letGoAt = hollow ? t - 60 : null;
      this.base = order.length === 5 ? (hollow ? T.weightGone : T.weightFull) : T.pulse.weight[order.length];
    }

    order() { return this.done.map((p) => ({ i: p.point.i, held: +this.heldFor(p, this.clock()).toFixed(2) })); }

    /* ---- measures ---- */

    layout(w, h, shape) {
      this.w = w; this.h = h; this.full = Math.min(2, window.devicePixelRatio || 1); this.moving = this.moving || this.full;
      this.shape = shape;
      this.unit = Math.sqrt(w * h); this.reach = T.press.reach * this.unit;
      this.large = Math.max(1, this.unit / T.desk);   // lines and clearings grow on screens larger than the one they were drawn on
      this.crop = T.crop(w, h);
      FS.terrain.shape(this.shape, this.crop[0]);
      if (this.field) { this.field.size(w, h, this.full); this.field.survey(); }
      this.word.size(w, h, this.full);
      const f = T.word[this.shape];
      this.word.set(f.em(w, h), [f.dot * w, f.base * h]);
      this.place();
    }

    place() {
      const f = T.word[this.shape], top = this.shape === 'tall' ? this.top : 0;
      this.points.forEach((p, i) => {
        const at = i ? T.points[this.shape][i - 1] : null;
        p.x = at ? at[0] * this.w : f.dot * this.w; p.y = at ? top + at[1] * (this.h - top) : this.word.dotY();
        if (p.press) { p.press.x = p.x; p.press.y = p.y; this.findLine(p.press); }
      });
      const hp = T.heart[this.shape]; this.heart = [hp[0] * this.w, hp[1] * this.h];
    }

    heightAt(x, y, h = this.h) { return FS.terrain.height(0.5 + (x / this.w - 0.5) * this.crop[0], y / h) * this.crop[1]; }
    dotSize() { return this.word.dotRadius(Math.min(this.base, 560)); }
    pressRadius() { return Math.max(T.press.radius * this.unit, this.dotSize() * 1.35); }

    // Which line runs through a press: the one the cinnabar will follow.
    findLine(p) {
      const before = this.done.slice(0, Math.max(0, this.done.indexOf(p))).map((q) => ({ ...this.shapePress(q, this.clock()), wave: 0 }));
      const [x, y] = FS.paper.pull(p.x, p.y, before, this.reach);
      p.level = Math.round(this.heightAt(x, y));
    }

    /* ---- hands ---- */

    put(point, t, held = 0) {
      const p = { point, x: point.x, y: point.y, t0: t, downAt: t, before: held, upAt: t, print: 1, seed: 0.9 + point.i * 1.37 + this.done.length * 0.83 };
      point.press = p; this.done.push(p); this.findLine(p); return p;
    }

    press(i) {
      const point = this.points[i];
      if (this.held || this.letGoAt != null || this.done.length === 5 && !point.press) return false;
      const t = this.clock();
      if (point.press) { point.press.downAt = t; point.press.upAt = null; this.wake(); return false; } // press the same place deeper
      const p = this.put(point, t - 1 / 60); p.upAt = null; p.from = this.restRadius(point);
      const n = this.done.length;
      if (n < 5) this.pulse.flinch(t, T.pulse.bpm[n]);
      else { this.pulse.stop(); this.stopAt = t + T.stop.after; }
      this.wake(); return true;
    }
    lift(i) { const p = this.points[i].press; if (p && p.upAt == null) { const t = this.clock(); p.before = this.heldFor(p, t); p.upAt = t; } }
    hover(i, over) { this.points[i].over = over; this.wake(); }

    missAt(x, y) { const t = this.clock(); this.miss = { x, y, t0: t - 1 / 60, downAt: t, before: 0, upAt: null, print: 0.012, seed: (x * 0.013 + y * 0.007) % 6, level: 999, miss: true }; this.wake(); }
    missMove(x, y) { if (this.miss && this.miss.upAt == null) { this.miss.x = x; this.miss.y = y; this.wake(); } }
    missUp() { if (this.miss && this.miss.upAt == null) this.miss.upAt = this.clock(); }

    // Scrolling the chart before it is finished: the paper gives a little and the points beat.
    nudge(dir) { if (this.held) return; this.lean = { t0: this.clock(), dir }; if (this.pulse.bpm && this.clock() - this.pulse.last > 0.35) this.pulse.strike(this.clock()); this.wake(); }

    stepTo(to) {
      this.step = { from: to - 1, to, t0: this.clock() - 1 / 60, length: T.steps[to - 1], foot: to % 2 ? 1 : -1, planted: false }; this.lean = null;
      this.on.land(to, 0); this.wake();
    }
    jump(n) { this.step = null; Object.assign(this.camera, { x: 0, y: n * this.h, roll: 0 }); this.on.land(n, 1); this.redraw(); }

    /* ---- one press at time t ---- */

    heldFor(p, t) { return p.before + (p.upAt == null ? t - p.downAt : 0); }
    // The clearing around a point nobody has pressed: it breathes with the point.
    restRadius(point, extra = 0) { return this.word.dotRadius(Math.min(900, Math.min(this.base, 560) + extra)) * (1.2 + (T.press.hover - 1) * point.hover); }
    swellAt(t, x, y) { return this.letGoAt != null || this.done.length === 5 ? 0 : T.pulse.swell[Math.min(this.done.length, 4)] * this.pulse.at(t, Math.hypot(x - this.heart[0], y - this.heart[1]) / T.pulse.speed); }

    shapePress(p, t) {
      const K = T.press, age = t - p.t0, land = out3(age / K.land), held = this.heldFor(p, t);
      const depth = 1 - Math.exp(-Math.max(0, held - K.holdFrom) / K.deeperTime);
      let r = this.pressRadius0(p) * (1 + K.deeper * depth);
      if (p.miss) r *= K.miss * (p.upAt == null ? 1 : Math.exp(-(t - p.upAt) / K.missClose));
      else if (p.upAt != null) r *= 1 - K.relax * (1 - Math.exp(-(t - p.upAt) / 0.09));
      const from = p.from || 0;
      p.r = from + (r - from) * land;
      const w = K.wave, u = this.unit / T.desk;
      p.front = p.r * 0.7 + w.speed * u * age; p.wave = age > 2.4 ? 0 : w.height * u * (p.miss ? 0.5 : 1) * land * Math.exp(-age / w.fade); p.width = (w.width + w.spread * age) * u;
      p.stain = p.miss ? 0 : (1 - Math.exp(-age / K.stain)) * (0.72 + 0.55 * depth);
      return p;
    }
    pressRadius0(p) { return p.size || (p.size = this.pressRadius()); }

    /* ---- frame ---- */

    wake() { if (!this.raf) this.raf = requestAnimationFrame(() => this.tick()); }
    sleep() { cancelAnimationFrame(this.raf); this.raf = 0; }
    redraw() { if (this.held) this.draw(this.clock(), true); else { this.dirty = true; this.wake(); } }

    tick() {
      this.raf = 0;
      if (this.held || this.off) return;
      const t = this.clock(), gap = t - (this.seen || t), dt = Math.min(0.05, gap); this.seen = t;
      this.pulse.tick(t);
      let busy = !this.pulse.quiet(t) || this.dirty; this.dirty = false;
      const n = this.done.length;

      // weight of the word at rest
      let goal = this.entered || this.enterAt != null ? T.pulse.weight[Math.min(n, 4)] : T.weightGone;
      if (n === 5) goal = T.weightFull;
      if (this.letGoAt != null) {
        const x = (t - this.letGoAt) / T.release.weight;
        this.base = T.weightFull + (T.weightGone - T.weightFull) * smooth(x); if (x < 1.05) busy = true;
      } else { this.base = toward(this.base, goal, dt, n === 5 ? 0.06 : 0.1); if (Math.abs(this.base - goal) > 0.5) busy = true; else this.base = goal; }

      for (const p of this.points) { const g = p.over && !p.press ? 1 : 0; if (Math.abs(p.hover - g) > 0.004) { p.hover = toward(p.hover, g, dt, 0.05); busy = true; } else p.hover = g; }
      for (const p of this.done) if (t - p.t0 < 5 || p.upAt == null) busy = true;
      if (this.miss) { busy = true; if (this.miss.upAt != null && t - this.miss.upAt > 0.9) this.miss = null; }
      if (this.enterAt != null) { busy = true; if (t - this.enterAt > T.pulse.enter * 1.3) { this.enterAt = null; this.entered = true; } }

      if (this.step) { busy = true; this.walk(t); }
      else if (this.lean) {
        const x = (t - this.lean.t0) / T.gesture.refuseTime; busy = true;
        const y = Math.round(this.camera.y / this.h) * this.h;
        this.camera.y = y + (x >= 1 ? 0 : this.lean.dir * T.gesture.refuse * this.h * Math.sin(Math.PI * x) * (1 - x * 0.5)); if (x >= 1) this.lean = null;
      }
      if (this.letGoAt != null && t - this.letGoAt < T.release.tide) busy = true;

      const last = this.stopAt != null && t >= this.stopAt && (this.done[4].upAt != null || t - this.done[4].t0 > T.press.longest);
      if (busy || last) this.pace(gap);
      if (busy || last || this.sharpen) this.draw(t, last || !busy);
      this.sharpen = busy && this.moving < this.full;
      if (last) { this.hold(); return; }
      if (busy || this.sharpen || this.pulse.bpm) this.wake();
    }

    // If this machine cannot keep up at full resolution, draw moving frames coarser and still ones sharp.
    // A gap longer than half a second is a sleeping tab, not a slow one.
    pace(gap) {
      if (gap > 0.5) return;
      this.slow = gap > 0.024 ? (this.slow || 0) + 1 : Math.max(0, (this.slow || 0) - 2);
      if (this.slow > 20 && this.moving > 1) { this.moving = Math.max(1, this.moving - 0.5); this.slow = 0; }
    }

    hold() {
      const stop = { at: this.clock(), from: performance.now() };
      this.frozen = stop; this.stopAt = null; this.sleep(); this.sound.cut(); this.on.stop();
      const wait = () => { if (performance.now() - stop.from < T.stop.still) stop.raf = requestAnimationFrame(wait); else { this.thaw(); this.letGo(); } };
      stop.raf = requestAnimationFrame(wait);
    }
    // Time goes on from where it stood. Leaving the chart during the stop calls the stop off.
    thaw() {
      if (!this.frozen) return;
      cancelAnimationFrame(this.frozen.raf);
      this.lag += (performance.now() - this.frozen.from) / 1000; this.frozen = null;
    }

    letGo() {
      this.lift(this.done[4].point.i);
      this.letGoAt = this.clock(); this.on.letgo(); this.wake();
    }

    walk(t) {
      const s = this.step, G = T.gait, x = clamp((t - s.t0) / s.length), c = this.camera;
      const arc = Math.sin(Math.PI * smooth(x));
      c.y = this.h * (s.from + stride(x) - G.back * Math.sin(Math.PI * clamp(x / 0.24)));
      c.x = this.w * G.sway * s.foot * arc; c.roll = G.roll * s.foot * arc;
      const land = clamp((t - s.t0 - s.length * G.plant) / G.landing);
      if (land > 0 && !s.planted) { s.planted = true; this.heart = [this.w * (0.5 + 0.22 * s.foot), this.h * (s.to + 1.02)]; this.pulse.strike(t); }
      this.on.land(s.to, out3(land));
      if (x >= 1 && land >= 1) { Object.assign(c, { x: 0, y: s.to * this.h, roll: 0 }); this.step = null; this.on.arrive(s.to); }
    }

    draw(t, sharp) {
      const c = this.camera, scale = sharp ? this.full : this.moving, near = c.y < this.h * 1.2;
      this.world.style.transform = c.x || c.y || c.roll ? `rotate(${-c.roll}rad) translate3d(${-c.x}px,${-c.y}px,0)` : 'none';
      const done = this.done.map((p) => this.shapePress(p, t)), miss = this.miss ? [this.shapePress(this.miss, t)] : [];
      const waiting = this.points.filter((p) => !p.press);
      if (near) {
        this.word.draw({
          base: this.base, presses: [...done, ...miss], points: waiting, reach: this.reach, swell: (x, y) => this.swellAt(t, x, y), dabs: this.field ? [] : done,
        });
        if (this.on.dots) this.on.dots(this.dotSize());
      }
      if (!this.field) return;
      if (this.field.scale !== scale) this.field.size(this.w, this.h, scale);
      const tide = this.letGoAt == null ? 0 : T.release.sink * out3((t - this.letGoAt) / T.release.tide);
      const far = Math.hypot(this.w, this.h) * 1.05, enter = this.enterAt == null ? (this.entered ? 1 : 0) : out3((t - this.enterAt) / T.pulse.enter / 1.25);
      this.field.draw({
        camera: c, crop: this.crop,
        presses: c.y < this.h * 2 ? [...done, ...waiting.map((p) => FS.paper.rest(p.x, p.y, this.restRadius(p, this.swellAt(t, p.x, p.y)))), ...miss] : this.marks, reach: this.reach,
        quiet: this.quiet.filter((b) => Math.abs(b.y - c.y - this.h / 2) < this.h * 0.55 + b.hh + b.soft),
        beat: [t - this.pulse.last, t - this.pulse.before, this.step || c.y ? T.gait.swell : 1], heart: [...this.heart, T.pulse.speed],
        slack: tide, heavy: this.large ** 0.7, reveal: [c.y ? 1e6 : far * enter, 220, 1 - (1 - T.release.ink) * (this.letGoAt == null ? 0 : smooth((t - this.letGoAt) / 1.2))],
        end: this.end, thread: this.letGoAt == null ? 0 : smooth((t - this.letGoAt) / T.release.tide),
      });
    }

    /* ---- stills, for the plain page ---- */

    // drop: how far the chart's prints lie from where this section's own height would put them
    still(canvas, n, w, h, { quiet, marks, end, drop }) {
      const t = this.clock(), f = this.field, done = this.done.map((p) => this.shapePress(p, t)), waiting = this.points.filter((p) => !p.press);
      if (n === 0) this.word.draw({ base: this.base, presses: done, points: waiting, reach: this.reach, swell: () => 0, dabs: f ? [] : done });
      if (!f) return;
      f.size(w, h, Math.min(this.full, 1.5));
      const presses = n < 2 ? [...done, ...waiting.map((p) => FS.paper.rest(p.x, p.y, this.restRadius(p)))].map((p) => ({ ...p, y: p.y + drop })) : marks;
      f.draw({ camera: { x: 0, y: n * h, roll: 0 }, crop: this.crop, presses, reach: this.reach, quiet, beat: [9, 9, 0], heart: [0, 0, 1], slack: 0, heavy: this.large ** 0.7, reveal: [1e6, 1, 1], end, thread: this.done.length === 5 || n ? 1 : 0 });
      canvas.width = f.canvas.width; canvas.height = f.canvas.height;
      canvas.getContext('2d').drawImage(f.canvas, 0, 0);
    }
  }
  FS.Stage = Stage;
})(window.FS = window.FS || {});
