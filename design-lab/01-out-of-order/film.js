/* Paints one strip of film. The stock is single-perforation 16 mm with a widescreen gate:
   one hole to a frame, on one edge, so the edge code gets one word per gap.
   All ratios below are shares of the film width (15.95 mm). */
(function () {
  'use strict';
  const OOO = (window.OOO = window.OOO || {});
  const FAMILY = '"Martian Mono"';

  const STOCK = {
    pitch: 7.62 / 15.95, frame: 7.41 / 7.62,
    imageFrom: 2.93 / 15.95, imageTo: 15.45 / 15.95,
    holeFrom: 0.902 / 15.95, holeAcross: 1.829 / 15.95, holeAlong: 1.27 / 15.95, holeRadius: 0.25 / 15.95,
  };

  /* Ink colours as seen on the bench. For WebGL the texture stores ink amounts instead: see INKS. */
  const NEGATIVE = { B: '#f7ca10', Y: '#161410', R: '#a91b18', S: '#0e1218' };
  const POSITIVE = { B: '#0c0b0b', Y: '#ffc905', R: '#e8311a', S: '#f6f5f0' };
  const INKS = { B: '#000', Y: '#f00', R: '#0f0', S: '#00f' };

  /* Stretch a glyph to fill a box exactly. In the upright layout the numerals come out squeezed about
     two to one, as a scope picture sits on film before the projector lens widens it. */
  function fill(g, text, font, x, y, w, h, colour) {
    g.save();
    g.font = font; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = colour;
    const m = g.measureText(text), left = -m.actualBoundingBoxLeft, bw = m.actualBoundingBoxRight + m.actualBoundingBoxLeft;
    const bh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    g.translate(x, y); g.scale(w / bw, h / bh);
    g.fillText(text, -left, m.actualBoundingBoxAscent);
    g.restore();
  }

  function hole(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
    g.fill();
  }

  /* geom: { row, W, L, pitch, tail, numeral, frames, lead } in CSS pixels. The foot is the bottom edge
     (or the right edge when the bench is turned). `at` measures from the foot. */
  function paint(chapter, geom, palette, dpr) {
    const { row, W, L, pitch, tail, numeral, frames, lead } = geom;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round((row ? L : W) * dpr); canvas.height = Math.round((row ? W : L) * dpr);
    const g = canvas.getContext('2d');
    g.scale(canvas.width / (row ? L : W), canvas.height / (row ? W : L));
    const i0 = STOCK.imageFrom * W, iw = (STOCK.imageTo - STOCK.imageFrom) * W;
    /* box(at, len): the picture area whose foot end is `at` from the foot */
    const box = (at, len) => (row ? [L - at - len, i0, len, iw] : [i0, L - at - len, iw, len]);
    g.fillStyle = palette.B; g.fillRect(0, 0, row ? L : W, row ? W : L);

    const line = pitch * (1 - STOCK.frame);
    const frame = (at, u, i) => { const b = box(at + line / 2, pitch - line); OOO.study.draw(g, chapter.n, b[0], b[1], b[2], b[3], u, palette, i); };
    for (let k = 0; k < frames; k++) frame(tail + k * pitch, frames > 1 ? (frames - 1 - k) / (frames - 1) : 1, frames - 1 - k);
    for (let k = 0; k < lead; k++) frame(tail + frames * pitch + numeral + k * pitch, 0, 50 + k);

    const nb = box(tail + frames * pitch, numeral), two = chapter.n > 9, inset = W * 0.035;
    if (row && two) { nb[0] += nb[2] * 0.42; nb[2] *= 0.58; } /* keep the 1 of 10 on the glass */
    fill(g, String(chapter.n), `800 ${two ? 'condensed' : 'semi-expanded'} 200px ${FAMILY}`, nb[0] + (row ? inset : 0), nb[1] + (row ? 0 : inset), nb[2] - (row ? inset * 2 : 0), nb[3] - (row ? 0 : inset * 2), palette.Y);
    g.fillStyle = palette.B;
    if (!row) for (let k = 1; k < Math.round(numeral / pitch); k++) g.fillRect(nb[0], nb[1] + k * pitch - line / 2, nb[2], line);

    /* tail: fogged leader, edge to edge, with the letter left clear */
    g.fillStyle = palette[chapter.tail];
    if (row) g.fillRect(L - tail, 0, tail, W); else g.fillRect(0, L - tail, W, tail);
    const pad = W * 0.115;
    const lb = box(pad, tail - pad * 2);
    if (row) fill(g, chapter.letter, `800 semi-expanded 200px ${FAMILY}`, lb[0], lb[1] + W * 0.05, lb[2], lb[3] - W * 0.1, palette.B);
    else fill(g, chapter.letter, `800 semi-expanded 200px ${FAMILY}`, lb[0] + W * 0.03, lb[1], lb[2] - W * 0.09, lb[3], palette.B);

    /* edge code and perforations share the free edge */
    const words = ['KILL', 'BILL'].concat(chapter.code), size = W * 0.066, mid = (STOCK.holeFrom + STOCK.holeAcross / 2) * W;
    g.font = `500 condensed ${size}px ${FAMILY}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const holes = [];
    for (let at = tail, k = 0; at < L + pitch; at += pitch, k++) {
      holes.push(at);
      const c = at + pitch / 2, word = words[k % words.length];
      g.fillStyle = palette.Y;
      if (row) g.fillText(word, L - c, mid); else { g.save(); g.translate(mid, L - c); g.rotate(-Math.PI / 2); g.fillText(word, 0, 0); g.restore(); }
    }
    for (let at = tail - pitch; at > pitch * 0.2; at -= pitch) holes.push(at);
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
    const ha = STOCK.holeAcross * W, hl = STOCK.holeAlong * W, hf = STOCK.holeFrom * W, hr = STOCK.holeRadius * W;
    holes.forEach((at) => (row ? hole(g, L - at - hl / 2, hf, hl, ha, hr) : hole(g, hf, L - at - hl / 2, ha, hl, hr)));
    g.globalCompositeOperation = 'source-over';
    return canvas;
  }

  OOO.film = { STOCK, NEGATIVE, POSITIVE, INKS, FAMILY, paint };
})();
