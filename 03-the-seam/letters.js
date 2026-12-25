/* KILL stands in the forest, BILL lies on the lake. Every letter is a column that fills the space
   between the edge of the page and the seam, redrawn for its box: stems and bars keep their weight,
   which carries Anybody's width axis well past both of its ends. */
(function () {
  'use strict';
  const RAD = Math.PI / 180;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // Letter widths in stems, read off Anybody Black at the narrow and the wide end of its axis.
  const NARROW = { K: 2.62, I: 1, L: 1.62, B: 2.2 };
  const WIDE = { K: 3.5, I: 1, L: 2.7, B: 3.35 };
  const GAP = [0.42, 0.2];       // between letters, in stems, narrow and wide
  const BAR = 0.265;             // horizontal stroke, share of letter height
  const BAR_MAX = 0.86;          // and never heavier than this share of the stem
  const LAST_LETTER = 0.18;           // least height of the letter in the seam's tight corner once it has turned, share of view height

  /* view: { w, h, wide } wide = width of the page once it lies down (a phone shows part of it)
     seam: { x, y, theta } ; frame: { word, gap, topK, floorK, topB, floorB, margin } ; shift: { kx, ky, bx, by } */
  function layoutLetters(view, seam, frame, shift, out) {
    const { theta, x: px, y: py } = seam, sin = Math.sin(theta), cos = Math.cos(theta), deg = theta / RAD;
    const spread = ease(0, 55, deg), widen = ease(4, 88, deg), g = frame.gap;
    const seamY = (x) => (sin < 1e-3 ? (x < px ? 1e6 : -1e6) : py - (x - px) * cos / sin);
    const least = (full) => mix(full, LAST_LETTER * view.h, ease(0, 48, deg));
    const pageW = mix(view.w, view.wide, spread);
    const floorK = mix(frame.floorK, view.h * 1.4, ease(0, 40, deg)), topB = mix(frame.topB, -view.h * 0.4, ease(0, 40, deg));
    const reach = (h) => (cos < 1e-3 ? 1e6 : ((h) * sin - g) / cos);          // how far along the seam a letter of that height still fits

    const kR = Math.min(px + reach(py - frame.topK - least(frame.floorK - frame.topK)), pageW - frame.margin);
    const kL = mix(px - g - frame.word, frame.margin, spread);
    const bL = Math.max(px - reach(frame.floorB - least(frame.floorB - frame.topB) - py), frame.margin);
    const bR = mix(px + g + frame.word, pageW - frame.margin, spread);

    const set = (letters, x0, x1, base, place) => {
      const w = letters.map((c) => mix(NARROW[c], WIDE[c], widen));
      const gap = mix(GAP[0], GAP[1], widen), stem = (x1 - x0) / (w.reduce((a, b) => a + b, 0) + gap * 3);
      let x = x0;
      letters.forEach((c, i) => {
        const lw = w[i] * stem, [y0, y1] = place(x, x + lw), j = base + i;
        const dx = base ? shift.bx : shift.kx, dy = base ? shift.by : shift.ky;
        out.boxes.set([x + dx, y0 + dy, x + lw + dx, Math.max(y1, y0) + dy], j * 4);
        out.weights.set([stem, Math.min(BAR * Math.max(y1 - y0, 0), BAR_MAX * stem)], j * 2);
        x += lw + gap * stem;
      });
    };
    const rise = sin < 1e-3 ? 0 : g / sin;
    set(['K', 'I', 'L', 'L'], kL, kR, 0, (x0, x1) => [frame.topK, Math.min(floorK, seamY(x1) - rise)]);
    set(['B', 'I', 'L', 'L'], bL, bR, 4, (x0) => [Math.max(topB, seamY(x0) + rise), frame.floorB]);
    return out;
  }
  window.SEAM_MATH = { RAD, clamp, mix, ease };
  window.layoutLetters = layoutLetters;
})();
