/*
 * The display word, drawn from the outlines in glyphs.js. Each point of each outline has its own weight,
 * so a beat travels through a letter as a swelling, and each point is pushed by the presses like the lines.
 */
(function (FS) {
  'use strict';
  const MASTERS = [100, 400, 900], STEP = 11; // px between points on a curve or a long side

  const lerp3 = (a, w) => {
    const i = w <= MASTERS[1] ? 0 : 1, t = (w - MASTERS[i]) / (MASTERS[i + 1] - MASTERS[i]);
    return a[i] + (a[i + 1] - a[i]) * t;
  };

  // Split every outline into short pieces once per size: [a0,a1,a2, b0,b1,b2] = x and y at each master.
  function trace(glyph, size) {
    return glyph.c.map((masters) => {
      const pts = [], mid = masters[1], at = (m, i) => masters[m][i];
      for (let i = 2; i < mid.length; i += 4) {
        const x0 = mid[i - 2], y0 = mid[i - 1], len = (Math.hypot(mid[i] - x0, mid[i + 1] - y0) + Math.hypot(mid[i + 2] - mid[i], mid[i + 3] - mid[i + 1])) * size / 1000;
        const n = Math.max(1, Math.ceil(len / STEP));
        for (let k = 1; k <= n; k++) {
          const t = k / n, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t, p = [];
          for (const axis of [0, 1]) for (let m = 0; m < 3; m++) p.push(a * at(m, i - 2 + axis) + b * at(m, i + axis) + c * at(m, i + 2 + axis));
          pts.push(p);
        }
      }
      return pts;
    });
  }

  // Centre and half size of a contour at each master.
  function box(contour) {
    const side = (o) => [0, 1, 2].map((m) => { const v = contour.map((p) => p[o + m]); return [Math.min(...v), Math.max(...v)]; });
    const x = side(0), y = side(3);
    return { x: x.map((a) => (a[0] + a[1]) / 2), y: y.map((a) => (a[0] + a[1]) / 2), r: x.map((a, m) => Math.max(a[1] - a[0], y[m][1] - y[m][0]) / 2) };
  }

  class Word {
    constructor(canvas, palette) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.palette = palette; }

    size(w, h, scale) { this.w = w; this.h = h; this.scale = scale; this.canvas.width = Math.round(w * scale); this.canvas.height = Math.round(h * scale); }

    // em: font size in px. at: x of the dot of the i, y of the baseline. The word grows around the dot.
    set(em, at) {
      this.em = em; this.at = at; this.traces = {};
      for (const ch of 'Five.') this.traces[ch] = trace(FS.glyphs[ch], em);
      const top = this.traces.i.map((c) => Math.max(...c.map((p) => p[4])));
      this.dot = top[0] > top[1] ? 0 : 1;
      this.boxes = { i: box(this.traces.i[this.dot]), '.': box(this.traces['.'][0]) };
    }
    dotY() { return this.at[1] - this.boxes.i.y[1] * this.em / 1000; }
    dotRadius(weight) { return lerp3(this.boxes['.'].r, weight) * this.em / 1000; }

    // Left edge of each letter for a base weight, with the dot of the i held at the anchor.
    origins(weight) {
      const k = this.em / 1000, adv = [...'Five'].map((c) => lerp3(FS.glyphs[c].adv, weight));
      const i = this.at[0] - lerp3(this.boxes.i.x, weight) * k;
      return { F: i - adv[0] * k, i, v: i + adv[1] * k, e: i + (adv[1] + adv[2]) * k, y: this.at[1] };
    }

    /* base: weight at rest. swell(x, y): extra weight at a place. points: diamonds nobody has pressed yet.
       dabs: presses to fill in here, when there is no shader to draw their prints. */
    draw({ base, swell, presses, points, reach, dabs }) {
      const g = this.ctx, k = this.em / 1000, s = this.scale;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, this.canvas.width, this.canvas.height);
      g.setTransform(s, 0, 0, s, 0, 0);
      const o = this.origins(base);
      const put = (path, contour, ch, ox, oy) => {
        const adv = FS.glyphs[ch].adv, restAdv = lerp3(adv, base);
        let first = true;
        for (const p of contour) {
          const rx = ox + lerp3(p, base) * k, ry = oy - lerp3([p[3], p[4], p[5]], base) * k;
          const w = Math.min(900, Math.max(100, base + swell(rx, ry)));
          const x = ox + (lerp3(p, w) - (lerp3(adv, w) - restAdv) / 2) * k, y = oy - lerp3([p[3], p[4], p[5]], w) * k;
          const q = FS.paper.push(x, y, presses, reach);
          if (first) { path.moveTo(q[0], q[1]); first = false; } else path.lineTo(q[0], q[1]);
        }
        path.closePath();
      };
      const ink = new Path2D(), red = new Path2D();
      for (const ch of 'Five') this.traces[ch].forEach((c, i) => { if (ch !== 'i' || i !== this.dot) put(ink, c, ch, o[ch], o.y); });
      for (const pt of points) {
        if (pt.tittle) { put(red, this.traces.i[this.dot], 'i', o.i, o.y); continue; }
        const b = this.boxes['.']; put(red, this.traces['.'][0], '.', pt.x - lerp3(b.x, base) * k, pt.y + lerp3(b.y, base) * k);
      }
      for (const p of dabs) { FS.paper.outline(p).forEach((q, i) => (i ? red.lineTo(...q) : red.moveTo(...q))); red.closePath(); }
      g.fillStyle = this.palette.ink; g.fill(ink);
      g.fillStyle = this.palette.cinnabar; g.fill(red);
    }
  }
  FS.Word = Word;
})(window.FS = window.FS || {});
