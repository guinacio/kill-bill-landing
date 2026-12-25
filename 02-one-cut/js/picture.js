/* The last sheet. All five lines are laid through the whole stack at once, and crossing any line takes
   you exactly one sheet deeper. Neighbouring areas therefore always differ by one sheet, so no two
   touching areas share a paper: whatever the visitor draws, the picture holds together. */
(function (root) {
  'use strict';
  const { sides, path, angle } = root.OneCut.geo;

  const DISPLAY = '"Dela Gothic One"', TEXT = '"Zen Kaku Gothic New", sans-serif';
  const FONTS = [`20px ${DISPLAY}`, `700 20px ${TEXT}`];
  const BAND = { wide: 0.165, tall: 0.26 }; // caption band, as a share of the sheet's width

  /* Paint a sheet's papers and giant letters from its live layout, so the picture can never
     drift from the page. Reads elements marked data-field (boxes that crop) and data-ink (letters). */
  function paintSheet(ctx, sheet, box) {
    ctx.fillStyle = getComputedStyle(sheet).getPropertyValue('--paper');
    ctx.fillRect(0, 0, box.W, box.H);
    const face = sheet.querySelector('.face');
    for (const field of sheet.querySelectorAll('[data-field]')) {
      const o = offset(field, face), bg = getComputedStyle(field).backgroundColor;
      ctx.save();
      // Snapped to device pixels: two papers meeting on half a pixel would leave a dark hairline.
      const k = ctx.getTransform().a, snap = (v) => Math.round(v * k) / k;
      const x = snap(o.x), y = snap(o.y);
      ctx.beginPath(); ctx.rect(x, y, snap(o.x + field.offsetWidth) - x, snap(o.y + field.offsetHeight) - y); ctx.clip();
      if (!/, 0\)$|transparent/.test(bg)) { ctx.fillStyle = bg; ctx.fill(); }
      for (const el of field.querySelectorAll('[data-ink]')) paintInk(ctx, el, face);
      ctx.restore();
    }
    for (const el of sheet.querySelectorAll('[data-ink]')) if (!el.closest('[data-field]')) paintInk(ctx, el, face);
  }

  function offset(el, until) {
    let x = 0, y = 0;
    for (let e = el; e && e !== until; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
    return { x, y };
  }

  function paintInk(ctx, el, face) {
    const s = getComputedStyle(el), em = parseFloat(s.fontSize), track = parseFloat(s.letterSpacing) || 0;
    const o = offset(el, face);
    ctx.save();
    ctx.translate(o.x, o.y);
    if (s.transform !== 'none') {
      const [ox, oy] = s.transformOrigin.split(' ').map(parseFloat), m = new DOMMatrix(s.transform);
      ctx.translate(ox, oy); ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f); ctx.translate(-ox, -oy);
    }
    ctx.font = `${em}px ${DISPLAY}`;
    ctx.fillStyle = s.getPropertyValue('--restored').trim() || s.color;
    const f = ctx.measureText('H'), lh = parseFloat(s.lineHeight) || em;
    const base = (lh - f.fontBoundingBoxAscent - f.fontBoundingBoxDescent) / 2 + f.fontBoundingBoxAscent;
    let x = 0;
    for (const ch of el.textContent) { ctx.fillText(ch, x, base); x += ctx.measureText(ch).width + track; }
    ctx.restore();
  }

  function trace(ctx, poly) {
    ctx.beginPath();
    poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
  }

  /* cuts: five stored cuts. sheets: the six sheet elements. box: the visible part of a sheet, W by H,
     in CSS pixels; full is its height with the margin, which is what cuts are measured against.
     A generator, so a large picture can be painted in small steps between frames. */
  function* paint(cuts, sheets, box, date, longSide) {
    const wide = box.W >= box.H, unit = Math.max(box.W, box.H) / 1000;
    const band = Math.round((wide ? BAND.wide * box.W : BAND.tall * box.W * 1.25));
    const total = { W: box.W + (wide ? 0 : band), H: box.H + (wide ? band : 0) };
    const scale = longSide / Math.max(total.W, total.H);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(total.W * scale); canvas.height = Math.round(total.H * scale);
    const ctx = canvas.getContext('2d', { willReadFrequently: true }); // it will be read back as a PNG
    const last = getComputedStyle(sheets[5]);
    ctx.scale(scale, scale);
    ctx.fillStyle = last.getPropertyValue('--paper'); ctx.fillRect(0, 0, total.W, total.H);

    const S = cuts.map((c) => sides(c, box.W, box.full));
    for (const mask of areas(S, box)) {
      const depth = S.filter((_, i) => mask >> i & 1).length;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, box.W, box.H); ctx.clip();
      S.forEach((s, i) => { trace(ctx, mask >> i & 1 ? s.under : s.over); ctx.clip(); });
      paintSheet(ctx, sheets[depth], box);
      ctx.restore();
      yield;
    }
    for (const s of S) { castShadow(ctx, s, box, unit); yield; }
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, box.W, box.H); ctx.clip();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.3 * unit;
    for (const s of S) ctx.stroke(new Path2D(path(s.line)));
    ctx.restore();
    caption(ctx, { cuts, box, band, wide, unit, date, ink: last.color });
    return canvas;
  }

  /* Which combinations of sides actually occur on the sheet, found by sampling: at most 16 of 32. */
  function areas(S, box) {
    const found = new Set(), probe = document.createElement('canvas').getContext('2d');
    const under = S.map((s) => new Path2D(path(s.under) + 'Z')), n = 72;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = (i + 0.5) / n * box.W, y = (j + 0.5) / n * box.H;
      found.add(under.reduce((m, p, k) => m | (probe.isPointInPath(p, x, y) ? 1 << k : 0), 0));
    }
    return found;
  }

  /* The upper side of each line throws one shadow onto everything below it. Blurred small, drawn large. */
  function castShadow(ctx, s, box, unit) {
    const shrink = 5, c = document.createElement('canvas'), x = c.getContext('2d'), far = 20000;
    c.width = Math.ceil(box.W / shrink); c.height = Math.ceil(box.H / shrink);
    for (const [blur, dx, dy, alpha] of [[34, 8, 16, 0.5], [6, 1.5, 3, 0.4]]) {
      x.save();
      x.shadowColor = `rgba(8,4,3,${alpha})`; x.shadowBlur = blur * unit / shrink;
      x.shadowOffsetX = far + dx * unit / shrink; x.shadowOffsetY = dy * unit / shrink;
      x.translate(-far, 0); x.scale(1 / shrink, 1 / shrink);
      trace(x, s.over); x.fill();
      x.restore();
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, box.W, box.H); ctx.clip();
    trace(ctx, s.under); ctx.clip();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(c, 0, 0, box.W, box.H);
    ctx.restore();
  }

  const two = (n) => String(n).padStart(2, '0');
  const stamp = (d) => `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()}`;
  const angles = (cuts, box) => cuts.map((c) => angle(c, box.W, box.full) + '°');

  function caption(ctx, { cuts, box, band, wide, unit, date, ink }) {
    const m = 24 * unit;
    ctx.save();
    ctx.fillStyle = ink;
    ctx.textBaseline = 'alphabetic';
    if (!wide) { ctx.translate(box.W, box.H); ctx.rotate(-Math.PI / 2); } else ctx.translate(0, box.H);
    const run = wide ? box.W : box.H;
    const small = band * (wide ? 0.128 : 0.125);
    const lines = ['One Cut', 'after Kill Bill', angles(cuts, box).join('  ')];
    ctx.font = `700 ${small}px ${TEXT}`;
    const side = Math.max(...lines.map((l) => ctx.measureText(l).width));
    ctx.font = `100px ${DISPLAY}`;
    const text = stamp(date), room = run - 3.2 * m - side;
    const em = Math.min(room / ctx.measureText(text).width, band * 0.62 / 72.6) * 100;
    ctx.font = `${em}px ${DISPLAY}`;
    const base = band * 0.5 + em * 0.363;
    ctx.fillText(text, m - em * 0.04, base);
    ctx.font = `700 ${small}px ${TEXT}`;
    ctx.textAlign = 'right';
    lines.forEach((l, i) => ctx.fillText(l, run - m + (l.endsWith('°') ? small * 0.3 : 0), base - (lines.length - 1 - i) * small * 1.42));
    ctx.restore();
  }

  function paintNow(...args) {
    const work = paint(...args);
    for (;;) { const step = work.next(); if (step.done) return step.value; }
  }

  /* Resolves to null when keepGoing says the picture is no longer wanted. */
  async function paintGently(keepGoing, ...args) {
    const work = paint(...args);
    for (;;) {
      if (!keepGoing()) return null;
      const step = work.next();
      if (step.done) return step.value;
      await new Promise((r) => setTimeout(r, 12));
    }
  }

  Object.assign(root.OneCut, { picture: { FONTS, paintNow, paintGently, stamp, angles } });
})(window);
