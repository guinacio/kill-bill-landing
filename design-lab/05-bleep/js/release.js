/* The release. Every bar on the page comes off its line and they stack into one wall in front of the paper, the paper
   runs back to line 1 behind it, and then the whole wall falls out of the picture. */
(function (B) {
  'use strict';
  const T = B.tuning;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const inOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  const out = (p) => 1 - Math.pow(1 - p, 4);

  function bricks(bars) {
    const vh = window.innerHeight, list = [];
    for (const bar of bars) for (const p of bar.pieces) {
      const r = p.el.getBoundingClientRect();
      list.push({
        el: document.createElement('i'),
        w: p.width, h: p.height, depth: p.depth,
        x0: r.left + p.lid.offsetLeft,
        y0: clamp(r.top + p.lid.offsetTop, -p.height - 40, vh + 40),
        lid: bar.state === 'down' ? 0 : T.parkAngle
      });
    }
    return list;
  }

  /* Packs the bars into the frame at the largest common scale that fits: each goes to the highest place it can,
     on a coarse grid of columns, and a few dozen orders are tried because the first is rarely the tightest. */
  const UNIT = 10, GAP = 6, ORDERS = 36;

  function tryPack(order, scale, cols, height) {
    const floor = new Array(cols).fill(0), spots = [];
    for (const b of order) {
      const need = Math.ceil((b.w * scale + GAP) / UNIT);
      if (need > cols) return null;
      let best = Infinity, at = 0;
      for (let c = 0; c + need <= cols; c++) {
        let y = 0;
        for (let i = c; i < c + need && y < best; i++) if (floor[i] > y) y = floor[i];
        if (y < best) { best = y; at = c; }
      }
      const bottom = best + b.h * scale + GAP;
      if (bottom > height + GAP) return null;
      for (let i = at; i < at + need; i++) floor[i] = bottom;
      spots.push([b, at * UNIT, best]);
    }
    return spots;
  }

  function stack(list, left, top, width, height) {
    const cols = Math.floor((width + GAP) / UNIT);
    let seed = 7, scale = 0.15, won = null;
    const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < ORDERS; n++) {
      const loose = n / ORDERS;
      const order = list.map((b) => [b, b.h * b.w * (1 + (noise() - 0.5) * 2 * loose)]).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
      for (let step = 0.16; step > 0.004;) {
        const spots = scale + step <= T.wallScale && tryPack(order, scale + step, cols, height);
        if (spots) { scale += step; won = spots; } else step /= 2;
      }
    }
    if (!won) won = list.map((b, i) => [b, 0, (i / list.length) * height]);
    for (const [b, x, y] of won) { b.x1 = left + x; b.y1 = top + y; }
    return scale;
  }

  /* -> Promise, resolved when the last bar has left the picture. Any wheel, touch or key cuts it short. */
  function fly({ bars, top, uncover }) {
    return new Promise((done) => {
      const vh = window.innerHeight, margin = 8;
      const list = bricks(bars);
      const scale = stack(list, margin, top + margin, document.documentElement.clientWidth - 2 * margin, vh - top - 2 * margin);
      const layer = document.createElement('div');
      layer.className = 'flight';
      layer.setAttribute('aria-hidden', 'true');
      list.forEach((b, i) => {
        b.el.style.width = b.w + 'px';
        b.el.style.height = b.h + 'px';
        b.tilt = (((i * 7) % 9) - 4) * T.dropTilt / 4;
        layer.append(b.el);
      });

      const startY = window.scrollY;
      const travel = startY > 4 ? Math.min(T.rewind.max, T.rewind.base + startY * T.rewind.perPx) : 0;
      let dropAt = Math.max(T.gather, travel ? T.rewind.after + travel : 0) + T.hang;
      let cut = false, falling = false, t0 = 0, scrolled = startY;

      const place = (b, x, y, k, tilt, lid) => {
        /* scaled about the middle of its top edge, so take the shrinkage back out of x */
        b.el.style.transform = `translate3d(${x - b.w * (1 - k) / 2}px,${y}px,0) scale(${k}) rotate(${tilt}deg)` + (lid > 0.5 ? ` perspective(${b.depth}px) rotateX(${lid}deg)` : '');
      };
      list.forEach((b) => place(b, b.x0, b.y0, 1, 0, b.lid));
      document.body.append(layer);
      uncover();
      B.tone.start();

      const hurry = (e) => { if (!cut && t0 && !e.repeat) { cut = true; dropAt = Math.min(dropAt, performance.now() - t0); } };
      const events = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
      events.forEach((e) => window.addEventListener(e, hurry, { passive: true }));

      const tick = (now) => {
        if (!t0) t0 = now;
        const t = now - t0;
        if (travel && !cut && t > T.rewind.after) {
          const y = startY * (1 - inOut(clamp((t - T.rewind.after) / travel, 0, 1)));
          if (Math.abs(y - scrolled) > 0.5 || y === 0) { scrolled = y; window.scrollTo(0, y); }
        }
        const g = out(clamp(t / T.gather, 0, 1));
        let left = 0;
        if (t >= dropAt && !falling) { falling = true; B.tone.stop(); }
        for (const b of list) {
          const x = b.x0 + (b.x1 - b.x0) * g, k = 1 + (scale - 1) * g;
          let y = b.y0 + (b.y1 - b.y0) * g, tilt = 0;
          const fall = (t - dropAt - (1 - b.y1 / vh) * T.dropSpread) / 1000;
          if (fall > 0) { y += 0.5 * T.dropGravity * fall * fall; tilt = b.tilt * Math.min(1, fall * 3.5); }
          if (y < vh + 60 || t < dropAt) left++;
          place(b, x, y, k, tilt, b.lid * (1 - clamp(t / 160, 0, 1)));
        }
        if (left) requestAnimationFrame(tick);
        else {
          events.forEach((e) => window.removeEventListener(e, hurry));
          layer.remove();
          done(cut);
        }
      };
      requestAnimationFrame(tick);
    });
  }

  B.release = { fly };
})(window.Bleep);
