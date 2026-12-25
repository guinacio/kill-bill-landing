/* The fall. Each piece is a rigid body with its own mass properties. The whole path is worked out up front
   and handed to the compositor as keyframes, so a busy main thread cannot make the paper stutter. */
(function (root) {
  'use strict';
  const { smooth, clamp } = root.OneCut.geo;

  /* Lengths are in sheet heights, so a phone and a 27-inch screen fall in the same time. */
  const T = {
    HOLD: 340,          // ms of complete stillness after the line
    SLIP: 620,          // ms in which the upper piece creeps along the cut
    SLIP_ACCEL: 0.34,   // heights/s^2 down the slope of the cut
    PART: 0.045,        // heights/s^2 the pieces open away from each other
    GRAVITY: 2.9,       // heights/s^2 once the paper lets go
    LET_GO: 420,        // ms over which gravity takes hold
    LEAD: 150,          // ms the lower piece leaves before the upper one
    STAGGER: 70,        // ms between pieces of the same side
    TORQUE: 0.2,        // share of the true gravity torque that reaches the paper; the rest is air
    MAX_SPIN: 2.4,      // rad/s^2
    MAX_TIME: 2600,
    SHADE: { contact: 0.5, soft: 0.42 },
    STEP: 1000 / 60,
    RESTORE_RATE: 2.1
  };

  function track(piece, order, cut, W, H) {
    const { dir, up } = cut;
    const down = dir.y > 0.02 ? dir : dir.y < -0.02 ? { x: -dir.x, y: -dir.y } : dir;
    const steep = 0.45 + 0.55 * Math.abs(down.y);
    const over = piece.side === 'over', away = over ? 1 : -1;
    const late = T.SLIP + (over ? T.LEAD : 0) + order * T.STAGGER;
    const chordX = cut.mid.x;
    const spin = clamp(T.TORQUE * T.GRAVITY * H * (piece.c.x - chordX) / (piece.r2 + 0.02 * H * H), -T.MAX_SPIN, T.MAX_SPIN);
    const frames = [];
    let x = 0, y = 0, a = 0, vx = 0, vy = 0, va = 0;
    for (let t = 0; t <= T.MAX_TIME; t += T.STEP) {
      frames.push({ x, y, a, t });
      const dt = T.STEP / 1000;
      const g = smooth((t - late) / T.LET_GO);
      const creep = (over ? 1 : 0) * T.SLIP_ACCEL * steep * (1 - g) * H;
      const part = T.PART * H * away;
      vx += (down.x * creep + up.x * part) * dt;
      vy += (down.y * creep + up.y * part + g * T.GRAVITY * H) * dt;
      va += spin * g * dt;
      x += vx * dt; y += vy * dt; a += va * dt;
      if (gone(piece, x, y, a, W, H)) { frames.push({ x, y, a, t: t + T.STEP }); break; }
    }
    return frames;
  }

  function gone(piece, x, y, a, W, H) {
    const s = Math.sin(a), k = Math.cos(a);
    let top = Infinity, left = Infinity, right = -Infinity;
    for (const p of piece.poly) {
      const dx = p.x - piece.c.x, dy = p.y - piece.c.y;
      const px = piece.c.x + dx * k - dy * s + x, py = piece.c.y + dx * s + dy * k + y;
      top = Math.min(top, py); left = Math.min(left, px); right = Math.max(right, px);
    }
    return top > H + 10 || right < -10 || left > W + 10;
  }

  const at = (f, dx, dy) => `translate(${(f.x + dx).toFixed(2)}px,${(f.y + dy).toFixed(2)}px) rotate(${f.a.toFixed(5)}rad)`;

  /* Animate one piece and its two shadows. A contact shadow is tight and shows at once; the soft one
     grows and slides away from the light as the paper lifts. */
  function animate(piece, frames, H, reverse) {
    const total = frames[frames.length - 1].t, unit = H / 850;
    const offs = (f) => f.t / total;
    const lift = (f) => smooth((f.t - T.SLIP * 0.4) / 900);
    const timing = { duration: total, delay: reverse ? 0 : T.HOLD, fill: 'both', easing: 'linear', direction: reverse ? 'reverse' : 'normal' };
    const run = (el, keys) => { const an = el.animate(keys, timing); if (reverse) an.playbackRate = T.RESTORE_RATE; return an; };
    return [
      run(piece.el, frames.map((f) => ({ offset: offs(f), transform: at(f, 0, 0) }))),
      run(piece.contact, frames.map((f) => ({ offset: offs(f), transform: at(f, 2 * unit, 3 * unit), opacity: T.SHADE.contact * smooth(f.t / 160) * (1 - lift(f)) }))),
      run(piece.soft, frames.map((f) => { const l = lift(f); return { offset: offs(f), transform: at(f, (4 + 26 * l) * unit, (8 + 46 * l) * unit), opacity: T.SHADE.soft * l }; }))
    ];
  }

  function play(set, cut, W, H, reverse) {
    const count = { over: 0, under: 0 };
    const anims = [];
    for (const piece of set) anims.push(...animate(piece, track(piece, count[piece.side]++, cut, W, H), H, reverse));
    return anims;
  }

  Object.assign(root.OneCut, { motion: { play, T } });
})(window);
