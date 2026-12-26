/* Every number worth turning. Times in seconds unless a name says ms. */
(function (FS) {
  'use strict';
  FS.tuning = {
    // Indexed by how many points have been pressed.
    pulse: { bpm: [56, 66, 80, 98, 122], weight: [120, 240, 380, 540, 700], swell: [150, 160, 170, 180, 190], speed: 1500, enter: 1.0 },
    weightFull: 900, weightGone: 100,
    desk: 1138,           // px, geometric mean of the sides of the 1440x900 view this was drawn on

    // Three compositions; style.css decides which one a screen gets. low is a phone on its side, or a zoomed window.
    // The word: size as a share of the view, where the dot of its i sits, where its baseline is.
    word: {
      wide: { em: (w, h) => Math.min(w * 0.60, h * 0.96), dot: 0.292, base: 0.978 },
      tall: { em: (w, h) => Math.min(w * 0.77, h * 0.58), dot: 0.32, base: 0.962 },
      low: { em: (w, h) => Math.min(w * 0.36, h * 0.88), dot: 0.655, base: 0.965 },
    },
    // The other four points, as shares of the view; on tall screens, of what is left below the text.
    // The first point is the dot of the i.
    points: {
      wide: [[0.618, 0.205], [0.862, 0.335], [0.703, 0.655], [0.925, 0.800]],
      tall: [[0.67, 0.08], [0.90, 0.28], [0.31, 0.16], [0.85, 0.55]],
      low: [[0.56, 0.30], [0.915, 0.37], [0.83, 0.84], [0.34, 0.82]],
    },
    heart: { wide: [0.47, 0.52], tall: [0.45, 0.50], low: [0.66, 0.60] },
    // How much of the drawing a screen shows across, and how many of its lines.
    crop: (w, h) => { const c = Math.min(1.12, Math.max(0.52, w / h / 1.6)); return [c, w < 700 || h <= 520 ? 0.72 : 1]; },

    press: {
      radius: 0.057,      // of the geometric mean of the view's sides
      reach: 0.66,        // the push is gone this far out, same measure
      land: 0.17,         // time for the finger to go in
      deeper: 0.85,       // how much wider a long hold makes the print
      deeperTime: 0.62,
      holdFrom: 0.14,     // a tap is not a hold
      longest: 1.7,       // the fifth press lands by itself after this
      relax: 0.07,        // wet paper gives a little back
      miss: 0.62,         // size of a press beside the points; it closes again
      missClose: 0.16,
      wave: { height: 17, speed: 620, fade: 0.34, width: 30, spread: 70 },
      stain: 0.9,         // time constant of the cinnabar running
      hover: 1.32,
    },

    stop: { after: 0.27, still: 1000 /* ms, nothing moves */ },
    release: { weight: 1.15, tide: 2.6, sink: 2.35, ink: 0.86 },

    // One entry per step: each takes longer than the one before.
    steps: [0.80, 0.90, 1.02, 1.18, 1.45],
    gait: { back: 0.013, sway: 0.028, roll: 0.013, plant: 0.60, landing: 0.34, swell: 0.85 },
    gesture: { wheel: 6, wheelGap: 220 /* ms */, stall: 450 /* ms */, flick: 2.2, swipe: 26 /* px */, refuse: 0.022, refuseTime: 0.42 },
  };
})(window.FS = window.FS || {});
