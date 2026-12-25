/* Pure geometry. A cut is stored as points in the unit square, so it survives a resize;
   everything else works in sheet pixels. */
(function (root) {
  'use strict';

  const SAMPLES = 28;          // points kept along a fitted stroke
  const MAX_BOW = 0.62;        // how far a stroke may bend, relative to its chord
  const STRAIGHT_BELOW = 0.12; // strokes shorter than this share of the diagonal come out straight
  const BENDS_FROM = 0.38;

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
  const unit = (v) => { const l = Math.hypot(v.x, v.y) || 1; return { x: v.x / l, y: v.y / l }; };

  /* Fit one clean curve to a hand-drawn stroke. It always starts and ends where the hand did.
     In the frame of its own chord the curve is a cubic offset, d = t(t-1)(p + q(2t-1)), so it can bow
     or lean into an S but can never cross itself: any stroke divides the sheet in exactly two. */
  function fit(points, W, H) {
    const a = points[0], b = points[points.length - 1];
    const chord = sub(b, a), L = Math.hypot(chord.x, chord.y);
    if (L < 1) return null;
    const u = unit(chord), v = { x: -u.y, y: u.x };
    let e11 = 1e-3, e22 = 1e-3, e12 = 0, r1 = 0, r2 = 0;
    for (const p of points) {
      const t = ((p.x - a.x) * u.x + (p.y - a.y) * u.y) / L;
      if (t <= 0 || t >= 1) continue;
      const d = ((p.x - a.x) * v.x + (p.y - a.y) * v.y) / L;
      const f1 = t * (t - 1), f2 = f1 * (2 * t - 1);
      e11 += f1 * f1; e22 += f2 * f2; e12 += f1 * f2; r1 += f1 * d; r2 += f2 * d;
    }
    const det = e11 * e22 - e12 * e12;
    const trust = smooth((L / Math.hypot(W, H) - STRAIGHT_BELOW) / (BENDS_FROM - STRAIGHT_BELOW));
    const p = det ? clamp((r1 * e22 - r2 * e12) / det, -MAX_BOW, MAX_BOW) * trust : 0;
    const q = det ? clamp((r2 * e11 - r1 * e12) / det, -MAX_BOW, MAX_BOW) * trust : 0;
    const pts = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const t = i / SAMPLES, d = t * (t - 1) * (p + q * (2 * t - 1)) * L;
      pts.push({ x: a.x + u.x * L * t + v.x * d, y: a.y + u.y * L * t + v.y * d });
    }
    return pts;
  }

  const toUnit = (pts, W, H) => ({ pts: pts.map((p) => [p.x / W, p.y / H]) });
  const straight = (x0, y0, x1, y1) => ({ pts: [[x0, y0], [x1, y1]] });

  /* The stored cut in pixels, continued along its end tangents far past the sheet. */
  function extend(cut, W, H) {
    const P = cut.pts.map(([x, y]) => ({ x: x * W, y: y * H }));
    const n = P.length, R = 2 * (W + H);
    const t0 = unit(sub(P[0], P[1])), t1 = unit(sub(P[n - 1], P[n - 2]));
    const line = [{ x: P[0].x + t0.x * R, y: P[0].y + t0.y * R }, ...P, { x: P[n - 1].x + t1.x * R, y: P[n - 1].y + t1.y * R }];
    const u = unit(sub(P[n - 1], P[0]));
    let up = { x: u.y, y: -u.x };
    if (up.y > 0.001 || (Math.abs(up.y) <= 0.001 && up.x < 0)) up = { x: -up.x, y: -up.y };
    return { line, dir: u, up, R };
  }

  /* The two sides of a cut as polygons reaching well past the sheet. 'over' is the upper one. */
  function sides(cut, W, H) {
    const { line, dir, up, R } = extend(cut, W, H);
    const far = R * 2, first = line[0], last = line[line.length - 1];
    const close = (s) => [...line,
      { x: last.x + up.x * far * s, y: last.y + up.y * far * s },
      { x: first.x + up.x * far * s, y: first.y + up.y * far * s }];
    return { over: close(1), under: close(-1), line, dir, up };
  }

  /* Sutherland-Hodgman against an axis-aligned rectangle. */
  function clipToRect(poly, r) {
    const edges = [
      [(p) => p.x >= r.x, (a, b) => at(a, b, (r.x - a.x) / (b.x - a.x))],
      [(p) => p.x <= r.x + r.w, (a, b) => at(a, b, (r.x + r.w - a.x) / (b.x - a.x))],
      [(p) => p.y >= r.y, (a, b) => at(a, b, (r.y - a.y) / (b.y - a.y))],
      [(p) => p.y <= r.y + r.h, (a, b) => at(a, b, (r.y + r.h - a.y) / (b.y - a.y))]
    ];
    function at(a, b, t) { return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
    let out = poly;
    for (const [inside, cross] of edges) {
      const src = out; out = [];
      for (let i = 0; i < src.length; i++) {
        const cur = src[i], prev = src[(i + src.length - 1) % src.length];
        if (inside(cur)) { if (!inside(prev)) out.push(cross(prev, cur)); out.push(cur); }
        else if (inside(prev)) out.push(cross(prev, cur));
      }
      if (!out.length) break;
    }
    return out;
  }

  /* Area, centre of mass and squared radius of gyration of a uniform flat piece. */
  function mass(poly) {
    let A = 0, cx = 0, cy = 0, J = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], k = p.x * q.y - q.x * p.y;
      A += k; cx += (p.x + q.x) * k; cy += (p.y + q.y) * k;
      J += k * (p.x * p.x + p.x * q.x + q.x * q.x + p.y * p.y + p.y * q.y + q.y * q.y);
    }
    A /= 2;
    if (Math.abs(A) < 1) return null;
    cx /= 6 * A; cy /= 6 * A;
    return { area: Math.abs(A), c: { x: cx, y: cy }, r2: Math.max(1, J / (12 * A) - cx * cx - cy * cy) };
  }

  /* Halfway along the part of the line that lies on the sheet: what a piece pivots about as it lets go. */
  function middle(line, W, H) {
    let first = null, last = null;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 12));
      for (let k = 0; k <= n; k++) {
        const x = a.x + (b.x - a.x) * k / n, y = a.y + (b.y - a.y) * k / n;
        if (x >= 0 && x <= W && y >= 0 && y <= H) { first = first || { x, y }; last = { x, y }; }
      }
    }
    return first ? { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2 } : { x: W / 2, y: H / 2 };
  }

  /* Every rigid piece a cut makes out of a sheet, which may already be in several regions. */
  function pieces(cut, W, H, regions) {
    const s = sides(cut, W, H), out = [];
    for (const side of ['under', 'over']) for (const r of regions) {
      const poly = clipToRect(s[side], r), m = poly.length > 2 && mass(poly);
      if (m) out.push({ side, poly, ...m });
    }
    return { pieces: out, mid: middle(s.line, W, H), ...s };
  }

  /* 0 to 179, measured the way a protractor on the page would. */
  function angle(cut, W, H) {
    const { dir } = extend(cut, W, H);
    return Math.round((Math.atan2(-dir.y, dir.x) * 180 / Math.PI + 360) % 180) % 180;
  }

  const path = (pts) => pts.length ? 'M' + pts.map((p) => p.x.toFixed(2) + ' ' + p.y.toFixed(2)).join('L') : '';
  const polygon = (pts) => 'polygon(' + pts.map((p) => p.x.toFixed(2) + 'px ' + p.y.toFixed(2) + 'px').join(',') + ')';

  root.OneCut = Object.assign(root.OneCut || {}, {
    geo: { fit, toUnit, straight, extend, sides, pieces, angle, path, polygon, clamp, smooth }
  });
})(window);
