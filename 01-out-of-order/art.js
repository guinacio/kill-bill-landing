/* Ten frame studies. Each is a function of u, the position along the strip (0 first frame, 1 last),
   drawn with four inks: B clear base, Y yellow, R vermilion, S snow. The palette decides what the
   inks look like, so one drawing serves the film texture, the negative and the positive.
   Every study works at 40 px and at 500 px: `px` is one device-independent hairline for the size. */
(function () {
  'use strict';
  const OOO = (window.OOO = window.OOO || {});
  const TAU = Math.PI * 2;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);
  const span = (x, a, b) => clamp((x - a) / (b - a));

  OOO.random = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const disc = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); g.fill(); };
  const ring = (g, c, x, y, r, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.arc(x, y, Math.max(0.1, r), 0, TAU); g.stroke(); };
  const poly = (g, c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill(); };
  const line = (g, c, x1, y1, x2, y2, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };

  const studies = {
    /* A field divided. The second rule comes in from the right and is past the first before it moves. */
    1: { caption: 'A field divided by two rules. The second one arrives first.', draw(g, w, h, u, P, px) {
      const t = ease(u), lean = lerp(0.34, -0.12, t) * w;
      const x = lerp(0.98, 0.1, t) * w;
      poly(g, P.Y, [[x + lean / 2, 0], [w * 1.6, 0], [w * 1.6, h], [x - lean / 2, h]]);
      const first = 0.34 * w, crossed = x < first;
      rect(g, crossed ? P.B : P.S, first - px * 1.2, 0, px * 2.4, h);
      const lead = x - lerp(0.16, 0.05, t) * w, tw = w * 0.035;
      poly(g, P.R, [[lead + lean / 2, 0], [lead + lean / 2 + tw, 0], [lead - lean / 2 + tw, h], [lead - lean / 2, h]]);
      for (let i = 1; i < 12; i++) rect(g, P.B, x + (w - x) * Math.pow(i / 12, 1.7) + lean * 0.2, h * 0.5 - h * 0.028, px, h * 0.056);
    } },

    /* A white field closes to a line, is held for four marks, and opens somewhere else. */
    2: { caption: 'A white field shuts to a line, is held for four marks, and opens again.', draw(g, w, h, u, P, px) {
      const shut = 1 - ease(span(u, 0.06, 0.38)), open = ease(span(u, 0.78, 1));
      const hh = Math.max(px * 1.4, h * (0.8 * shut + 0.52 * open)), y = lerp(0.5, 0.44, open) * h;
      g.save();
      g.beginPath(); g.rect(w * 0.07, y - hh / 2, w * 0.86, hh); g.clip();
      rect(g, P.S, 0, 0, w, h);
      disc(g, P.R, lerp(0.67, 0.27, open) * w, y + h * 0.05, h * 0.17);
      for (let i = 0; i < 5; i++) rect(g, P.B, w * (0.12 + i * 0.018), y - hh / 2, px * 0.6, h * 0.04);
      g.restore();
      const marks = Math.floor(span(u, 0.36, 0.76) * 4 + 0.35);
      for (let i = 0; i < marks; i++) rect(g, P.S, w * (0.38 + i * 0.075), y - h * 0.17, px * 1.7, h * 0.12);
    } },

    /* Rings from one point. The only study in a drawn line: it is redrawn, and wavers, every frame. */
    3: { caption: 'Rings from one point. The line is drawn by hand, again, for every frame.', draw(g, w, h, u, P, px, i) {
      const rnd = OOO.random(311 + i * 97), cx = w * 0.36, cy = h * 0.58, count = 1 + Math.floor(u * 9.99);
      g.lineCap = 'round';
      for (let k = count; k >= 1; k--) {
        const r = h * (0.07 + 0.112 * k) * (1 + (rnd() - 0.5) * 0.05), phase = rnd() * TAU, wob = 0.016 + 0.01 * rnd();
        const steps = 56;
        let px0 = null;
        for (let s = 0; s <= steps + 3; s++) {
          const a = phase + (s / steps) * TAU;
          const rr = r * (1 + wob * Math.sin(a * 3 + phase) + wob * 0.7 * Math.sin(a * 7 + phase * 2)) + s * 0.012 * px;
          const p = [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
          if (px0) line(g, k === count ? P.Y : P.S, px0[0], px0[1], p[0], p[1], px * (0.7 + 1.5 * Math.abs(Math.sin(a * 0.5 + phase))));
          px0 = p;
        }
      }
      disc(g, P.R, cx, cy, h * (0.05 + 0.035 * u));
    } },

    /* A slack edge is pulled until it is straight. Earlier positions stay as hairlines. */
    4: { caption: 'A slack line, pulled until it is straight.', draw(g, w, h, u, P, px) {
      const y0 = h * 0.14, y1 = h * 0.74, chord = lerp(y0, y1, 0.42), sagAt = (t) => 1.3 * Math.pow(1 - t, 1.5) * h;
      const curve = (sag) => { g.moveTo(-1, y0); g.quadraticCurveTo(w * 0.42, chord + sag, w + 1, y1); };
      g.fillStyle = P.S; g.beginPath(); curve(sagAt(ease(u))); g.lineTo(w + 1, h + 1); g.lineTo(-1, h + 1); g.closePath(); g.fill();
      g.lineWidth = px * 0.75; g.strokeStyle = P.S;
      for (let k = 0; k < 12; k++) { const t = k / 12; if (t < u) { g.strokeStyle = P.B; g.beginPath(); curve(sagAt(ease(t))); g.stroke(); } }
      g.strokeStyle = P.Y; g.lineWidth = px * lerp(1.4, 4.4, ease(u)); g.beginPath(); curve(sagAt(ease(u))); g.stroke();
      disc(g, P.R, w * 0.955, h * 0.715, h * 0.045);
    } },

    /* Eighty-eight cells, then fewer. The colour goes out partway and comes back for the last one. */
    5: { caption: 'Eighty-eight cells, then one. The colour goes out partway.', draw(g, w, h, u, P, px) {
      const cols = 11, rows = 8, mx = w * 0.05, my = h * 0.07, cw = (w - mx * 2) / cols, ch = (h - my * 2) / rows, gap = Math.max(px * 0.8, cw * 0.13);
      const rnd = OOO.random(88), rank = [];
      for (let i = 0; i < 88; i++) rank.push(rnd() * 0.7 + 0.3 * Math.hypot((i % cols) - 7, Math.floor(i / cols) - 4) / 8);
      const order = rank.map((r, i) => [r, i]).sort((a, b) => b[0] - a[0]).map((p) => p[1]);
      const lastCell = 4 * cols + 7;
      order.splice(order.indexOf(lastCell), 1); order.push(lastCell);
      const gone = Math.round(87 * Math.pow(span(u, 0.04, 1), 1.15));
      const grey = u > 0.42 && u < 0.97;
      order.forEach((cell, k) => {
        const x = mx + (cell % cols) * cw, y = my + Math.floor(cell / cols) * ch;
        if (k < gone) { if (gone - k < 9) { g.lineWidth = px * 0.6; g.strokeStyle = grey ? P.S : P.Y; g.strokeRect(x + gap, y + gap, cw - gap * 2, ch - gap * 2); } return; }
        rect(g, cell === lastCell && u > 0.97 ? P.R : grey ? P.S : P.Y, x + gap / 2, y + gap / 2, cw - gap, ch - gap);
      });
    } },

    /* A lit opening that the view backs away from. White only. */
    6: { caption: 'A lit opening. The view backs away from it and does not come back.', draw(g, w, h, u, P, px) {
      const cx = w * 0.56, cy = h * 0.56, s = Math.pow(0.16, ease(u)) * 1.02;
      for (let k = 9; k >= 1; k--) {
        const q = s * Math.pow(1.42, k);
        if (q > 1.25) continue;
        g.strokeStyle = P.S; g.lineWidth = px * (0.5 + 0.9 * (1 - k / 10));
        g.strokeRect(cx - cx * q, cy - cy * q, w * q, h * q);
      }
      rect(g, P.S, cx - cx * s, cy - cy * s, w * s, h * s);
      const bar = Math.max(px * 0.8, w * 0.045 * s);
      rect(g, P.B, cx - cx * s + w * s * 0.3, cy - cy * s, bar, h * s * 0.82);
      rect(g, P.B, cx - cx * s + w * s * 0.72, cy - cy * s, bar, h * s * 0.82);
    } },

    /* Strata laid down from above until one seam of light is left. */
    7: { caption: 'Layer after layer from above, until one seam of light is left.', draw(g, w, h, u, P, px) {
      const seam = h * 0.8, total = 8, laid = Math.round(u * total);
      const edge = (k, x) => { const t = k / total, amp = h * 0.05 * (1 - t * 0.72); return seam * t + amp * (Math.sin(x * 4.1 + k * 1.9) + 0.45 * Math.sin(x * 9.5 + k * 3.1)); };
      const trace = (k) => { for (let x = 0; x <= 24; x++) g.lineTo((w * x) / 24, laid ? edge(k, x / 24) : 0); };
      const floor = lerp(h * 1.02, seam + h * 0.053, ease(span(u, 0.35, 1)));
      g.fillStyle = P.Y; g.beginPath(); trace(laid); g.lineTo(w, floor); g.lineTo(0, floor); g.closePath(); g.fill();
      g.strokeStyle = P.Y;
      for (let k = 1; k < laid; k++) { g.lineWidth = px * lerp(2.1, 0.7, k / total); g.beginPath(); trace(k); g.stroke(); }
      if (u > 0.98) rect(g, P.R, w * 0.62, seam + h * 0.012, w * 0.07, floor - seam - h * 0.012);
    } },

    /* One stroke, repeated from the same point. The count doubles until the marks close up. */
    8: { caption: 'The same stroke, again. The count doubles until it is solid.', draw(g, w, h, u, P, px) {
      const count = Math.round(Math.pow(2, u * 7)), ox = w * 0.06, oy = h * 0.92, reach = w * 0.98;
      const a0 = -0.02 * TAU, a1 = -0.235 * TAU;
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0.42 : i / (count - 1), a = lerp(a0, a1, t);
        const r = reach * (0.93 + 0.07 * Math.sin(i * 2.4)), half = 0.013 + 0.004 * Math.sin(i * 5.1);
        g.fillStyle = i === Math.floor(count * 0.42) ? P.R : P.S;
        g.beginPath(); g.moveTo(ox, oy);
        g.quadraticCurveTo(ox + Math.cos(a - half * 2) * r * 0.6, oy + Math.sin(a - half * 2) * r * 0.6, ox + Math.cos(a) * r, oy + Math.sin(a) * r);
        g.quadraticCurveTo(ox + Math.cos(a + half * 2) * r * 0.6, oy + Math.sin(a + half * 2) * r * 0.6, ox, oy);
        g.fill();
      }
      disc(g, P.Y, ox, oy, h * 0.055);
    } },

    /* Two equal discs in a frame too small for both. */
    9: { caption: 'Two equal discs in a frame too small for both. One goes out.', draw(g, w, h, u, P, px) {
      const r = h * 0.47, near = ease(span(u, 0, 0.55)), gap = lerp(0.62, 0.2, near) * w;
      const lx = w * 0.5 - gap / 2, rx = w * 0.5 + gap / 2, y = h * 0.52, out = ease(span(u, 0.55, 0.95));
      disc(g, P.Y, lx, y, r);
      if (out < 1) {
        disc(g, P.S, rx, y, r);
        g.save(); g.beginPath(); g.arc(rx, y, r, 0, TAU); g.clip();
        disc(g, P.R, lx, y, r);
        disc(g, P.B, rx, y, r * out);
        g.restore();
        if (out > 0.02) { g.save(); g.beginPath(); g.arc(rx, y, r * out, 0, TAU); g.clip(); disc(g, P.Y, lx, y, r); g.restore(); }
      }
      if (u > 0.5) for (let k = 0; k < 3; k++) ring(g, P.S, rx, y, r + k * h * 0.045, px * (0.9 - k * 0.2));
    } },

    /* A disc and its double close on the horizon from either side, and there is only the horizon. */
    10: { caption: 'Two discs face each other across a horizon until there is only the horizon.', draw(g, w, h, u, P, px) {
      const y = h * 0.55, r = h * 0.4, t = ease(u), d = lerp(0.62, -1.06, t) * r, x = w * 0.6;
      g.save(); g.beginPath(); g.rect(0, 0, w, y); g.clip(); disc(g, P.R, x, y - d, r); g.restore();
      g.save(); g.beginPath(); g.rect(0, y, w, h); g.clip(); disc(g, P.S, x, y + d, r);
      for (let k = 1; k < 7; k++) ring(g, P.B, x, y + d, r * (k / 7), px * 0.6);
      g.restore();
      rect(g, P.Y, 0, y - px * 1.1, w, px * 2.2);
      const five = Math.min(5, Math.floor(u * 5.99));
      for (let k = 0; k < five; k++) rect(g, P.Y, w * (0.07 + k * 0.05), y - h * 0.075, px * 1.2, h * 0.075);
    } },
  };

  OOO.study = {
    caption: (n) => studies[n].caption,
    /* `i` is the frame number, used where a study is redrawn by hand. */
    draw(g, n, x, y, w, h, u, palette, i = 0) {
      g.save();
      g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip();
      rect(g, palette.B, 0, 0, w, h);
      studies[n].draw(g, w, h, clamp(u), palette, Math.max(0.7, w / 130), i);
      g.restore();
    },
  };
})();
