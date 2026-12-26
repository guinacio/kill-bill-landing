/*
 * The ground everything stands on: one height function over the whole drawing, chart and steps together.
 * The same data is read by JavaScript (to find a height under a finger or a paragraph) and by the shader
 * (to draw the lines), so there is one source for the drawing.
 *
 * u runs 0..1 across the screen, v runs downward, one unit per screen: 0..1 is the chart, 1..2 the first step.
 * Heights are in contour intervals: a line is drawn wherever the height is a whole number.
 */
(function (FS) {
  'use strict';

  // [centre u, centre v, radius u, radius v, turn, height, folds]
  // folds > 0 turns a mound into a set of parallel ridges running across its own short axis.
  const FORMS = [
    // chart: two masses, the long valley between them, folds coming off it, a hollow, one flank falling away
    [0.83, 0.13, 0.17, 0.25, 0.55, 26, 0],
    [1.02, 0.62, 0.16, 0.26, 0.10, -20, 0],
    [0.575, 0.34, 0.050, 0.46, 0.40, -17, 0],
    [0.35, 0.72, 0.19, 0.25, -0.35, 19, 0],
    [0.735, 0.60, 0.17, 0.17, 0.30, 6.5, 3.6],
    [0.475, 0.90, 0.030, 0.050, 0.3, -13, 0],
    [0.80, 0.98, 0.20, 0.15, -0.2, 14, 0],
    [0.10, 1.02, 0.15, 0.20, 0.3, -12, 0],
    // the steps: slower ground, less and less of it
    [0.83, 1.30, 0.13, 0.16, 0.35, 15, 0],
    [0.30, 1.60, 0.11, 0.13, -0.3, -11, 0],
    [0.58, 1.86, 0.08, 0.10, 0.5, 8, 0],
    [0.78, 2.22, 0.13, 0.20, 0.4, 12, 0],
    [0.14, 2.86, 0.14, 0.16, -0.4, -10, 0],
    [0.55, 3.20, 0.13, 0.16, 0.3, -8, 0],
  ];

  // One row per screen: [slope, axis, line weight, how many lines have run out].
  // slope: intervals across one screen width. axis: where line zero runs, the one line that lasts.
  const SCREENS = [
    [13, 0.44, 0.92, -0.3],
    [44, 0.55, 0.85, -0.3],
    [40, 0.52, 1.25, 0.40],
    [32, 0.36, 2.0, 0.78],
    [25, 0.50, 3.6, 1.86],
    [26, 0.66, 6.5, 2.85],
    [26, 0.66, 6.5, 2.85],
  ];

  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  function screenAt(v) {
    const t = Math.min(Math.max(v - 0.5, 0), SCREENS.length - 1.001), i = Math.floor(t), f = smooth(0.2, 0.8, t - i);
    return SCREENS[i].map((a, n) => a + (SCREENS[i + 1][n] - a) * f);
  }

  // Keep in step with height() in GLSL below.
  function height(u, v) {
    const wu = u + 0.014 * Math.sin(6.3 * v + 1.3) + 0.009 * Math.sin(12.1 * v + 5 * u) + 0.004 * Math.sin(27 * v - 9 * u + 2);
    const wv = v + 0.018 * Math.sin(5.2 * u + 0.7) + 0.009 * Math.sin(13.7 * u + 4 * v) + 0.005 * Math.sin(29 * u + 11 * v);
    const s = screenAt(v);
    let h = s[0] * (wu - s[1]);
    for (const [cu, cv, ru, rv, turn, amp, folds] of FORMS) {
      const c = Math.cos(turn), n = Math.sin(turn), du = wu - cu, dv = wv - cv;
      const x = (du * c + dv * n) / ru, y = (dv * c - du * n) / rv;
      h += amp * Math.exp(-(x * x + y * y)) * (folds ? Math.sin(folds * y) : 1);
    }
    return h;
  }

  // The height h at x, y once the clearings are cut. Keep in step with the same passage in field.js.
  function cleared(h, x, y, boxes) {
    let open = 1, sum = 0, level = 0;
    for (const b of boxes) {
      const round = Math.min(b.hw, b.hh, b.soft), dx = Math.abs(x - b.x) - b.hw + round, dy = Math.abs(y - b.y) - b.hh + round;
      const t = Math.min(1, Math.max(0, (Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - round) / b.soft));
      const near = (1 - t) / (t + 0.004); sum += near; level += near * b.level; open *= t * t * t * (t * (t * 6 - 15) + 10);
    }
    return sum ? h + (level / sum - h) * (1 - open) : h;
  }

  const GLSL = `
  uniform vec4 uFormA[${FORMS.length}];
  uniform vec4 uFormB[${FORMS.length}];
  uniform vec4 uScreen[${SCREENS.length}];
  vec4 screenAt(float v){
    float t = clamp(v - .5, 0., ${(SCREENS.length - 1.001).toFixed(3)}); int i = int(floor(t));
    return mix(uScreen[i], uScreen[i + 1], smoothstep(.2, .8, t - float(i)));
  }
  float height(vec2 p, vec4 s){
    float u = p.x, v = p.y;
    float wu = u + .014*sin(6.3*v+1.3) + .009*sin(12.1*v+5.*u) + .004*sin(27.*v-9.*u+2.);
    float wv = v + .018*sin(5.2*u+.7) + .009*sin(13.7*u+4.*v) + .005*sin(29.*u+11.*v);
    float h = s.x * (wu - s.y);
    for (int i = 0; i < ${FORMS.length}; i++) {
      vec4 a = uFormA[i], b = uFormB[i];
      vec2 d = vec2(wu, wv) - a.xy;
      vec2 q = vec2(d.x*b.x + d.y*b.y, d.y*b.x - d.x*b.y) * a.zw;
      float e = dot(q, q);
      if (e < 9.) h += b.z * exp(-e) * (b.w > 0. ? sin(b.w * q.y) : 1.);
    }
    return h;
  }`;

  const uniforms = () => ({
    a: new Float32Array(FORMS.flatMap((f) => [f[0], f[1], 1 / f[2], 1 / f[3]])),
    b: new Float32Array(FORMS.flatMap((f) => [Math.cos(f[4]), Math.sin(f[4]), f[5], f[6]])),
    screens: new Float32Array(SCREENS.flat()),
  });

  // Where the last line comes down on the last screen depends on the screen's shape. Low screens come in many
  // proportions, so there it is a share of the screen and not of the drawing.
  const LAST_AXIS = { wide: () => 0.66, tall: () => 0.57, low: (crop) => 0.5 + 0.25 * crop };
  const shape = (s, crop) => { for (const i of [5, 6]) SCREENS[i][1] = LAST_AXIS[s](crop); };

  FS.terrain = { height, cleared, shape, GLSL, uniforms };
})(window.FS = window.FS || {});
