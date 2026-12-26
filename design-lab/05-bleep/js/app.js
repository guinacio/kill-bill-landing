(function (B) {
  'use strict';
  const T = B.tuning;
  const root = document.documentElement;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  B.still = still.matches;
  still.addEventListener('change', () => { B.still = still.matches; });

  const bars = [];
  const passes = $$('.pass');
  const ui = { next: $('#next'), sound: $('#sound'), all: $('#all'), tally: $('.tally'), say: $('#say'), hint: $('.hint'), codaDown: $('.coda-down'), codaText: $('.coda-down span'), find: $('#find') };
  let phase = 'barred';               // barred | leaving | honest

  const down = () => bars.filter((b) => b.state === 'down');
  const say = (text) => { ui.say.textContent = ''; setTimeout(() => { ui.say.textContent = text; }, 60); };
  const many = (n) => (n === 1 ? '1 bar' : n + ' bars');

  /* ---------- the pet name ----------
     Small and lower case it rides at the end of the bar's own line and is pushed along by the word coming out.
     Its real place is the empty line below, at full size, with a capital. */

  const kid = {
    grown: 0,                         // 0 a pet name, 1 a surname
    capital: false,
    mount() {
      this.el = $('.kid');
      this.first = document.createElement('span');
      this.el.replaceChildren(this.first, 'iddo.');
      this.first.textContent = 'k';
      const css = getComputedStyle(this.el);
      this.small = parseFloat(css.getPropertyValue('--kid-small')) || 0.17;
      this.lead = this.el.parentNode.offsetHeight;
      const line = this.el.parentNode, p = bars[0].pieces[0];
      const width = this.el.offsetWidth * this.small;
      this.gap = line.offsetHeight * 0.05;
      this.beside = p.el.offsetLeft + p.full + this.gap + width <= line.offsetWidth + 2;
      this.far = line.offsetWidth - width;
      this.follow();
    },
    follow() {
      if (!this.el || this.grown === 1) { if (this.el) this.paint(1, true); return; }
      const p = bars[0].pieces[0];
      if (!p) return;
      this.x = this.beside ? p.el.offsetLeft + p.el.offsetWidth + this.gap : this.far;
      this.y = this.beside ? -this.lead : 0;
      this.paint(this.grown, this.capital);
    },
    paint(p, capital) {
      this.grown = p; this.capital = capital;
      const letter = capital ? 'K' : 'k';
      if (this.first.textContent !== letter) this.first.textContent = letter;
      const rest = 1 - p;
      this.el.style.transform = p === 1 ? 'none' : `translate(${this.x * rest}px, ${this.y * rest}px) scale(${this.small + (1 - this.small) * p})`;
    },
    async become() {
      if (B.still) { this.paint(1, true); return; }
      const t0 = performance.now();
      await new Promise((done) => {
        const step = (now) => {
          const t = Math.min(1, (now - t0) / T.grow);
          const dip = 0.18, q = (t - dip) / (1 - dip);
          /* it gathers itself, goes past its size, and comes back to the rule */
          const e = t < dip ? -0.035 * Math.sin((t / dip) * Math.PI) : 1 - Math.pow(1 - q, 3) + 0.09 * Math.sin(q * Math.PI) * q;
          this.paint(t === 1 ? 1 : e, q > T.capitalAt);
          t < 1 ? requestAnimationFrame(step) : done();
        };
        requestAnimationFrame(step);
      });
    }
  };

  /* ---------- state ---------- */

  function refresh() {
    const n = down().length;
    root.classList.toggle('barred', phase !== 'honest');
    root.classList.toggle('honest', phase === 'honest');
    ui.next.hidden = phase !== 'barred';
    ui.next.textContent = many(n) + ' down';
    ui.next.setAttribute('aria-label', many(n) + ' down. Go to the next one.');
    ui.all.textContent = phase === 'barred' ? 'Lift every bar' : 'Put the bars back';
    ui.all.setAttribute('aria-disabled', String(phase === 'leaving'));
    ui.tally.childNodes.forEach((m, i) => m.classList.toggle('gone', bars[i].state !== 'down'));
    ui.hint.hidden = phase !== 'barred';
    $('.note').hidden = phase !== 'honest';
    ui.codaDown.hidden = phase !== 'barred';
    ui.codaText.textContent = n === bars.length ? 'That was the broadcast version.' : many(n) + (n === 1 ? ' is' : ' are') + ' still down.';
    ui.find.textContent = n === bars.length ? 'Now lift the bars' : 'Find the next one';
    $('.coda-free').hidden = phase !== 'honest';
  }

  const on = {
    move(bar) { if (bar.index === 0) kid.follow(); },
    lift() { B.tone.stop(); },
    drop(bar) {
      if (phase !== 'barred') return;
      if (bar.heldFor < bar.holdMs) ui.hint.textContent = 'Longer.';
      bleep(bar, 260);
    },
    keep(bar) { window.KBCinema?.cue('uncover', false);
      bar.retire();
      const n = down().length;
      ui.hint.textContent = n ? 'That one stays off.' : '';
      refresh();
      if (n) say(`Uncovered: ${bar.text}. ${many(n)} left.`);
      else letGo();
    }
  };

  async function letGo() {
    if (phase !== 'barred') return;
    phase = 'leaving'; window.KBCinema?.cue('uncover', false);
    refresh();
    await wait(T.beat);
    let cut = false;
    if (B.still) {
      bars.forEach((b) => { b.free(false); b.retire(); });
      window.scrollTo(0, 0);
    } else {
      cut = await B.release.fly({
        bars,
        top: $('.strip').offsetHeight,
        uncover: () => { bars.forEach((b) => { b.free(true); b.retire(); }); refresh(); }
      });
      if (!cut) await wait(T.afterDrop);
    }
    await kid.become();
    phase = 'honest';
    refresh();
    /* whoever finished by keyboard is still on the last words, a page below */
    if (document.activeElement.className === 'word') { const h = $('h1'); h.tabIndex = -1; h.focus({ preventScroll: true }); }
    say('Every bar is off. The first sentence reads: Her name is Beatrix Kiddo.');
  }

  function putBack() {
    phase = 'barred';
    kid.grown = 0; kid.capital = false;
    bars.forEach((b) => b.reset());
    layout();
    const vh = window.innerHeight;
    let i = 0;
    for (const b of bars) {
      const r = b.pieces[0].el.getBoundingClientRect();
      if (!B.still && r.bottom > 0 && r.top < vh) b.shut(120 + 70 * i++);
    }
    ui.hint.textContent = 'Hold the bar.';
    refresh();
    say('The bars are back.');
  }

  function layout() {
    kid.el = null;                    // the setting below replaces it
    B.transcript.layout(sets, bars);
    kid.mount();
    const under = bars[0].pieces[0].el;
    ui.hint.style.left = under.offsetLeft + under.closest('.set').offsetLeft + 'px';
    B.transcript.number(passes);
  }

  /* ---------- the hand ---------- */

  let gripped = null, pointerAt = 0;
  let heldKey = '';                   // the key holding a bar, until it comes up again

  const barOf = (target) => { const p = target.closest && target.closest('.piece'); return p && p.bar.state === 'down' ? p.bar : null; };
  const grip = (bar) => { gripped = bar; bar.press(); };
  const drop = () => { if (gripped) { gripped.release(); gripped = null; } };

  function hands(area) {
    area.addEventListener('pointerdown', (e) => {
      const bar = barOf(e.target);
      if (!bar || e.button > 0 || phase !== 'barred') return;
      pointerAt = performance.now();
      e.target.closest('.piece').setPointerCapture(e.pointerId);
      grip(bar);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) area.addEventListener(type, () => { pointerAt = performance.now(); drop(); });
    area.addEventListener('contextmenu', (e) => { if (barOf(e.target)) e.preventDefault(); });
    /* A bar that lifts hands its focus to the words while the key is still down, and a space that repeats there
       would scroll the page away. So the key belongs to the bar until it is let go, wherever focus has gone. */
    window.addEventListener('keydown', (e) => {
      if (!(e.key === ' ' || e.key === 'Enter')) return;
      if (e.key === heldKey && e.repeat) { e.preventDefault(); return; }
      if (!e.target.bar) return;
      e.preventDefault();
      heldKey = e.key;
      if (!e.repeat && phase === 'barred') grip(e.target.bar);
    });
    window.addEventListener('keyup', (e) => { if (e.key === heldKey) { e.preventDefault(); heldKey = ''; drop(); } });
    window.addEventListener('blur', () => { heldKey = ''; drop(); });
    /* A click with no press behind it comes from assistive tech or a script, which cannot hold. It lifts for good. */
    area.addEventListener('click', (e) => {
      const bar = barOf(e.target);
      if (bar && phase === 'barred' && performance.now() - pointerAt > 700) bar.keep();
    });
  }

  /* ---------- the bleep: sounds while a bar that is down is being read ---------- */

  const bleep = (bar, atMost) => {
    const b = T.bleepFor;
    B.tone.blip(Math.min(atMost || b.max, b.max, b.base + b.perLetter * bar.text.length));
  };

  function ears(area) {
    let under = null;
    area.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse' || phase !== 'barred') return;
      const bar = barOf(e.target);
      if (bar === under) return;
      under = bar;
      if (!bar) B.tone.stop();
      else if (!bar.held) bleep(bar);
    });
    area.addEventListener('focusin', (e) => { if (e.target.bar && e.target.matches(':focus-visible')) bleep(e.target.bar); });

    /* Scrolling: a bar bleeps as it crosses the line the eye is on. */
    let lastY = window.scrollY, lastT = 0;
    window.addEventListener('scroll', () => {
      const now = performance.now(), y = window.scrollY, dt = now - lastT;
      const speed = Math.abs(y - lastY) / Math.max(1, dt) * 1000;
      const eye = window.innerHeight * T.readLine, a = lastY, b = y;
      lastY = y; lastT = now;
      if (!B.tone.on || phase !== 'barred' || dt > 400 || speed > T.readSpeed) return;
      for (const bar of bars) {
        if (bar.state !== 'down' || bar.held) continue;
        const p = bar.pieces[0], top = p.el.getBoundingClientRect().top + p.height / 2;
        if ((top <= eye) !== (top + b - a <= eye)) { bleep(bar, 900); break; }
      }
    }, { passive: true });
  }

  /* ---------- the strip ---------- */

  function controls() {
    for (const b of bars) {
      const m = document.createElement('i');
      m.style.flexGrow = Math.max(6, b.text.length);
      ui.tally.append(m);
    }
    ui.sound.addEventListener('click', () => {
      const now = !B.tone.on;
      B.tone.set(now);
      ui.sound.setAttribute('aria-checked', String(now));
      ui.sound.querySelector('.switch-word').textContent = now ? 'on' : 'off';
      if (now) B.tone.blip(300);
    });
    ui.all.addEventListener('click', () => { if (phase === 'barred') letGo(); else if (phase === 'honest') putBack(); });
    /* From where the last press left the page, the next bar in order. From anywhere else, the first one in view or below. */
    let last = null;                  // { index, y, at } of the bar this button went to
    const seek = () => {
      const left = down();
      if (!left.length) return;
      const vh = window.innerHeight, under = $('.strip').offsetHeight + 8;
      const following = last && (performance.now() - last.at < 900 || Math.abs(window.scrollY - last.y) < vh * 0.2);
      const next = left.find((b) => (following ? b.index > last.index : b.pieces[0].el.getBoundingClientRect().top > under)) || left[0];
      const y = window.scrollY + next.pieces[0].el.getBoundingClientRect().top - vh * 0.4;
      const top = Math.max(0, Math.min(y, root.scrollHeight - vh));
      window.scrollTo({ top, behavior: B.still ? 'auto' : 'smooth' });
      next.button.focus({ preventScroll: true });
      last = { index: next.index, y: top, at: performance.now() };
    };
    ui.next.addEventListener('click', seek);
    ui.find.addEventListener('click', seek);
  }

  /* ---------- start ---------- */

  let sets = [];

  async function start() {
    const font = document.fonts ? Promise.all(['400', '500', '700'].map((w) => document.fonts.load(w + ' 40px Archivo'))) : null;
    await Promise.race([font, wait(2500)]);
    sets = $$('.set').map((el) => B.transcript.parse(el, (text, el) => {
      const bar = new B.Bar(text, bars.length, on, el);
      bars.push(bar);
      return bar;
    }));
    $('.strip-tools').hidden = false;
    controls();
    root.classList.add('barred');
    layout();
    refresh();
    root.classList.remove('setting');
    hands($('#transcript'));
    ears($('#transcript'));

    /* The censor is a moment late, as they are live. */
    if (!B.still && window.scrollY < 40) { bars[0].shut(160); }

    let width = window.innerWidth, timer = 0;
    window.addEventListener('resize', () => {
      if (window.innerWidth === width && root.clientWidth < 700) return;   // a phone's address bar, not a new page
      clearTimeout(timer);
      timer = setTimeout(() => { width = window.innerWidth; drop(); layout(); }, 120);
    });
  }

  start();
})(window.Bleep);
