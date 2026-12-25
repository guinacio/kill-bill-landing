/* One bar: a rigid lid hinged along the top of the words it covers. The words are pressed to the narrow end of
   the width axis. Held open, they widen; once they are wider than the lid it can no longer close, and it stays off. */
(function (B) {
  'use strict';
  const T = B.tuning;
  const moving = new Set();
  let last = 0;

  function frame(now) {
    const dt = Math.min(0.032, (now - last) / 1000 || 0.016);
    last = now;
    for (const bar of Array.from(moving)) {
      const more = bar.step(dt);
      bar.paint();
      if (!more) moving.delete(bar);
    }
    if (moving.size) requestAnimationFrame(frame);
  }
  function wake(bar) {
    if (!moving.size) { last = performance.now(); requestAnimationFrame(frame); }
    moving.add(bar);
  }

  class Bar {
    /* on: { lift, drop(quick), keep }  callbacks, each given the bar */
    constructor(text, index, on, set) {
      this.text = text.replace(/^[\s,.:;]+|[\s,;]+$/g, '');
      this.index = index;
      this.on = on;
      /* a passage may be set narrower than normal; that is then what its words go back to */
      this.natural = parseFloat(getComputedStyle(set).fontStretch) || 100;
      this.pieces = [];
      const h = T.hold;
      this.holdMs = Math.min(h.max, Math.max(h.min, h.base + h.perLetter * text.length));
      this.reset();
    }

    reset() {
      this.state = 'down';            // down | kept | free
      this.held = false;
      this.angle = 0; this.spin = 0;
      this.grown = 0;                 // 0..1, how far the word has pushed out
      this.stretch = T.pressed; this.push = 0;
      this.heldFor = 0; this.letGo = false;
    }

    /* pieces: one per printed line the bar crosses; the first carries the real button */
    clearPieces() { this.hadFocus = !!this.button && document.activeElement === this.button; this.pieces = []; this.button = null; }
    addPiece(text, line) {
      const el = document.createElement('span'); el.className = /^[,.:;]/.test(text) ? 'piece tight' : 'piece';
      const word = document.createElement('span'); word.className = 'word'; word.textContent = text;
      const lid = document.createElement('span'); lid.className = 'lid';
      el.append(word, lid);
      el.bar = this;
      if (!this.pieces.length && this.state === 'down') {
        this.button = document.createElement('button');
        this.button.type = 'button';
        this.button.className = 'hold';
        this.button.setAttribute('aria-label', 'Censored. Hold to lift.');
        this.button.bar = this;
        el.prepend(this.button);
      }
      const piece = { el, word, lid, line, bar: this, width: 0, height: 0 };
      this.pieces.push(piece);
      return piece;
    }
    measureNatural() { for (const p of this.pieces) p.full = p.el.getBoundingClientRect().width; }
    squash() { for (const p of this.pieces) p.word.style.fontStretch = T.pressed + '%'; }
    measure() {
      for (const p of this.pieces) {
        p.width = p.word.getBoundingClientRect().width - p.lid.offsetLeft;
        p.height = p.lid.offsetHeight;
        p.lid.style.width = p.width + 'px';
        /* Enough perspective to come out of the page, never so much that a long bar swings over its neighbours. */
        const over = Math.max(10, p.height * 0.13);
        p.depth = p.height * (1 + p.width / (2 * over));
      }
      if (this.hadFocus && this.button) this.button.focus({ preventScroll: true });
    }

    press() {
      if (this.state !== 'down' || this.held) return;
      this.held = true; this.letGo = false; this.heldFor = 0;
      this.spin = Math.max(this.spin, 620);
      this.on.lift(this);
      wake(this);
    }
    release() { if (this.held) { this.letGo = true; wake(this); } }

    keep() {
      if (this.state !== 'down') return;
      this.state = 'kept';
      this.held = false;
      this.push = T.popVelocity;
      if (this.angle < T.openAngle) this.spin = Math.max(this.spin, 700);
      wake(this);
      this.on.keep(this);
    }
    /* The lid has been taken away by someone else. */
    free(animate) {
      const wide = this.state !== 'down';
      this.state = 'free'; this.held = false; this.angle = 0; this.spin = 0;
      if (animate && !wide) { this.push = T.popVelocity; wake(this); }
      else { this.stretch = this.natural; this.push = 0; }
      this.paint();
    }
    /* Falls shut from where a kept lid stands. */
    shut(delay) {
      this.reset();
      this.angle = T.parkAngle; this.grown = 1; this.stretch = this.natural;
      this.paint();
      setTimeout(() => wake(this), delay || 0);
    }

    step(dt) {
      if (this.state === 'free') return this.settleWord(dt);
      if (this.state === 'kept' || this.held) {
        const to = this.state === 'kept' ? T.parkAngle : T.openAngle;
        this.spin += ((to - this.angle) * T.liftSpring - this.spin * T.liftDamp) * dt;
        this.angle += this.spin * dt;
        if (this.state === 'kept') {
          const word = this.settleWord(dt);
          return word || Math.abs(to - this.angle) > 0.2 || Math.abs(this.spin) > 2;
        }
        this.heldFor += dt * 1000;
        if (this.letGo && this.heldFor > T.minLift) { this.held = false; this.on.drop(this); return true; }
        if (this.angle > 40) this.grown = Math.min(1, this.grown + dt * 1000 / this.holdMs);
        this.stretch = T.pressed + (this.natural - T.pressed) * this.grown;
        if (this.grown >= 1) this.keep();
        return true;
      }
      /* falling */
      this.spin -= T.gravity * dt;
      this.angle += this.spin * dt;
      this.grown = Math.min(this.grown, Math.max(0, this.angle / T.squashFrom));
      if (this.angle <= 0) {
        this.angle = 0; this.grown = 0;
        if (this.spin < -260) { this.land(-this.spin); this.spin = -this.spin * T.bounce; }
        else { this.spin = 0; this.stretch = T.pressed; return false; }
      }
      this.stretch = T.pressed + (this.natural - T.pressed) * this.grown;
      return true;
    }

    settleWord(dt) {
      this.push += ((this.natural - this.stretch) * T.popSpring - this.push * T.popDamp) * dt;
      this.stretch += this.push * dt;
      if (Math.abs(this.push) < 3 && Math.abs(this.natural - this.stretch) < 0.15) { this.stretch = this.natural; this.push = 0; return false; }
      return true;
    }

    /* The line takes the weight. */
    land(speed) {
      if (B.still) return;
      for (const p of this.pieces) {
        const dip = Math.min(9, p.height * 0.035 + 0.8) * Math.min(1, speed / 900);
        p.line.animate([{ transform: `translateY(${dip}px)` }, { transform: `translateY(${-dip * 0.3}px)`, offset: 0.55 }, { transform: 'none' }], { duration: 170, easing: 'ease-out' });
      }
    }

    paint() {
      const free = this.state === 'free';
      /* Without motion the lid is simply open or shut and the word takes its room in four steps. */
      const angle = B.still ? (this.angle > 20 ? T.parkAngle : 0) : this.angle;
      const stretch = B.still ? T.pressed + Math.floor((this.stretch - T.pressed + 0.01) / 9.5) * 9.5 : this.stretch;
      for (const p of this.pieces) {
        p.word.style.fontStretch = stretch.toFixed(2) + '%';
        p.lid.style.display = free ? 'none' : '';
        p.lid.style.transform = angle ? `perspective(${p.depth}px) rotateX(${angle.toFixed(2)}deg)` : 'none';
        p.el.classList.toggle('open', free || angle > 0);
        p.el.classList.toggle('up', this.held);
      }
      if (this.on.move) this.on.move(this);
      this.expose(this.state !== 'down' || this.held);
    }

    expose(seen) {
      if (this.exposed === seen && this.pieces.every((p) => p.word.hasAttribute('aria-hidden') !== seen)) return;
      this.exposed = seen;
      for (const p of this.pieces) seen ? p.word.removeAttribute('aria-hidden') : p.word.setAttribute('aria-hidden', 'true');
    }

    /* Once a bar is off there is nothing left to press. Keyboard focus moves onto the words. */
    retire() {
      if (!this.button) return;
      const focused = document.activeElement === this.button;
      this.button.remove();
      this.button = null;
      if (focused) { const w = this.pieces[0].word; w.tabIndex = -1; w.focus({ preventScroll: true }); }
    }
  }

  B.Bar = Bar;
})(window.Bleep);
