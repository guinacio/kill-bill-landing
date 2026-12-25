/* Plain canvas stand-in for browsers without WebGL: same scene, no bending and no filtering. */
(function () {
  'use strict';
  const OOO = (window.OOO = window.OOO || {});
  OOO.create2D = function (canvas) {
    const g = canvas.getContext('2d');
    let view = null, geom = null, bench = null;
    const films = {};
    const swap = (u, v) => (view.row ? [v, u] : [u, v]);
    function strip(s, scene) {
      const { W, L } = geom, sign = view.row ? -1 : 1;
      const paint = (film) => {
        const [x, y] = swap(s.u, s.v - s.pivot);
        g.translate(x, y); g.rotate(s.rot * sign);
        if (view.row) g.drawImage(film, s.pivot - L, -W / 2, L, W); else g.drawImage(film, -W / 2, s.pivot - L, W, L);
      };
      g.save(); g.shadowColor = `rgba(0,0,0,${0.18 + s.lift * 0.3})`; g.shadowBlur = (6 + s.lift * 30) * view.dpr; paint(films[s.n].neg); g.restore();
      if (scene.dev > s.u - W) { g.save(); g.beginPath(); const e = Math.max(0, scene.dev); if (view.row) g.rect(0, 0, view.w, e); else g.rect(0, 0, e, view.h); g.clip(); paint(films[s.n].pos); g.restore(); }
    }
    return {
      kind: '2d',
      resize(v, q) { view = v; geom = q; canvas.width = Math.round(v.w * v.dpr); canvas.height = Math.round(v.h * v.dpr); },
      setBench(c) { bench = c; },
      setStrip(n, paint) { films[n] = { neg: paint(OOO.film.NEGATIVE), pos: paint(OOO.film.POSITIVE) }; },
      draw(scene) {
        g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); g.drawImage(bench, 0, 0, view.w, view.h);
        g.strokeStyle = '#d92a14'; g.lineCap = 'round';
        scene.lines.forEach((l) => { g.globalAlpha = l.alpha; g.lineWidth = l.width * 1.3; g.beginPath(); l.points.forEach((p, i) => { const q = swap(p[0], p[1]); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.stroke(); });
        g.globalAlpha = 1;
        scene.strips.slice().sort((a, b) => (a.lift > 0.12 ? a.lift : 0) - (b.lift > 0.12 ? b.lift : 0)).forEach((s) => strip(s, scene));
        scene.tapes.forEach((t) => { g.save(); const [x, y] = swap(t.u, t.v); g.translate(x, y); g.rotate(view.row ? -t.rot : t.rot); g.globalAlpha = t.on * 0.55; g.fillStyle = '#f4f1e2'; const [w, h] = swap(t.w, t.h); g.fillRect(-w / 2, -h / 2, w, h); g.restore(); });
      },
    };
  };
})();
