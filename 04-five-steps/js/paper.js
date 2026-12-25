/*
 * Wet paper. A press opens a hole of radius R and pushes everything around it outward, the way a finger
 * would: a grain at distance r ends up at sqrt(r^2 + R^2). Presses are applied one after the other, so a
 * later one also bends the prints of the earlier ones, and the order you choose changes the drawing.
 * felt() lets the push die away, so the far end of the drawing stays put.
 *
 * push() moves the paper forward (used for the letters), pull() finds where a place on screen came from
 * (used for heights here and, in the same words, in the shader).
 */
(function (FS) {
  'use strict';

  // A fingertip is not a circle. s is the press's own seed.
  const lobe = (angle, s) => 1 + 0.10 * Math.cos(2 * (angle - s)) + 0.035 * Math.sin(3 * angle + s * 5) + 0.02 * Math.sin(5 * angle + s * 9);

  const GLSL = `
  float lobe(vec2 d, float s){
    float a = atan(d.y, d.x);
    return 1. + .10*cos(2.*(a-s)) + .035*sin(3.*a+s*5.) + .02*sin(5.*a+s*9.);
  }
  float felt(float r, float reach){ return 1. - smoothstep(.25*reach, reach, r); }`;

  const felt = (r, reach) => { const t = Math.min(1, Math.max(0, (r / reach - 0.25) / 0.75)); return 1 - t * t * (3 - 2 * t); };

  // The edge of the hole, as points: for drawing a print without the shader.
  const outline = (p, n = 40) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI, R = p.r * lobe(a, p.seed); return [p.x + R * Math.cos(a), p.y + R * Math.sin(a)]; });

  // The ring that runs out through the paper after a press lands.
  const ring = (r, p) => p.wave * Math.exp(-(((r - p.front) / p.width) ** 2)) * Math.sin((r - p.front) / p.width * 2.4);

  function push(x, y, presses, reach) {
    for (const p of presses) {
      if (p.r < 0.05) continue;
      const dx = x - p.x, dy = y - p.y, r = Math.hypot(dx, dy) || 1e-3;
      const R = p.r * lobe(Math.atan2(dy, dx), p.seed);
      let to = Math.sqrt(r * r + R * R);
      for (let i = 0; i < 3 && to > reach * 0.25; i++) to = Math.sqrt(r * r + R * R * felt(to, reach));
      const k = (to + ring(to, p)) / r;
      x = p.x + dx * k; y = p.y + dy * k;
    }
    return [x, y];
  }

  function pull(x, y, presses, reach) {
    for (let i = presses.length - 1; i >= 0; i--) {
      const p = presses[i];
      if (p.r < 0.05) continue;
      const dx = x - p.x, dy = y - p.y, r = Math.hypot(dx, dy) || 1e-3;
      const R = p.r * lobe(Math.atan2(dy, dx), p.seed);
      const k = Math.sqrt(Math.max(r * r - R * R * felt(r, reach), 0)) / r;
      x = p.x + dx * k; y = p.y + dy * k;
    }
    return [x, y];
  }

  // A dent that only holds the lines apart, around a point nobody has pressed.
  const rest = (x, y, r) => ({ x, y, r, seed: 0.8, front: 0, wave: 0, width: 30, level: 999, stain: 0, print: 0 });

  // A diamond of type, w wide: the lines bend towards going round it and pass behind it.
  const MARK = 0.35;
  const mark = (x, y, w) => ({ ...rest(x, y, w * MARK), print: -1 });

  FS.paper = { push, pull, outline, rest, mark, MARK, GLSL };
})(window.FS = window.FS || {});
