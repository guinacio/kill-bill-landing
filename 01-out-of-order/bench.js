/* The bench: layout, the block and its timeline, strips under the hand, notes, and one draw per change.
   Coordinates are (u, v): u runs along the row of slots, v runs along a strip towards its foot.
   On a wide screen that is x, y; when the bench is turned it is y, x. */
(function () {
  'use strict';
  const OOO = window.OOO, { FILM, STORY, cut, film, LOOSE } = OOO;
  const $ = (id) => document.getElementById(id);

  const TUNE = {
    bFrom: -0.95, bTo: 11.1,            /* where the light starts and stops, in slots */
    lead: 0.95, land: 0.2,              /* a strip travels while the light is this far before / past its slot */
    msSlot: 92, msDistance: 78,         /* block time per slot, plus per slot of distance fetched */
    msMax: 2600,                        /* cap on the whole pull */
    wind: 0.2, windBack: 0.15,          /* the beat before it goes: seconds, and slots drawn back */
    pull: 0.085, pullNear: 0.045,       /* how far a fetched strip is drawn towards you, share of the glass */
    slide: [300, 27], fetch: [1000, 58], foot: [380, 23], lift: [520, 36], bend: [250, 12], turn: [300, 21], solid: [160, 26],
    whip: 0.05, whipMax: 58,            /* how much a moving strip trails behind itself */
    dragStart: 6, band: 120,
    gateFrames: 24, gateFps: 13,
  };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');

  const el = { bench: $('bench'), canvas: $('glass'), rail: $('rail'), strips: $('strips'), state: $('state'), remark: $('remark'), tally: $('tally'), how: $('how'), undo: $('undo'), live: $('live'), pull: $('track-pull'), push: $('track-push') };
  const state = { order: FILM.slice(), developed: false, open: 0, b: TUNE.bFrom, blockV: 0, play: 0, wind: 0, line: null, blockDrag: false, drag: null, hover: 0, moves: 0, carry: 0, lamp: 1, focusAmt: 0, focus: [0, 0] };
  const strips = OOO.chapters.map((c) => ({ n: c.n, u: 0, v: 0, rot: 0, bend: 0, lift: 0, solid: 0, pivot: 300, vel: { u: 0, v: 0, rot: 0, bend: 0, lift: 0, solid: 0 } }));
  const byN = (n) => strips[n - 1];
  const tapes = new Map();
  let L = null, renderer = null, raf = 0, prev = 0;

  /* ---------- layout ---------- */

  const LEAST = { row: 560, col: 320 }; /* below this the bench keeps its height and the page scrolls */
  const FOLD = 4;                       /* the least a folded strip still shows of itself */
  function layout() {
    const w = el.bench.clientWidth, view = document.body.clientHeight;
    /* which way round is asked of the whole window: a scroll bar coming or going must not turn the bench */
    const row = window.innerWidth / Math.max(view, LEAST.row) < 0.95, h = Math.max(view, row ? LEAST.row : LEAST.col);
    const l = { w, h, view, row, dpr: Math.min(2, window.devicePixelRatio || 1) };
    if (!row) {
      l.margin = Math.max(14, w * 0.013);
      l.start = l.margin; l.pitch = (w - l.margin * 2) / 10; l.W = l.pitch * 0.925;
      l.short = h < 780; l.low = h < 560; l.bezel = l.low ? clamp(h * 0.375, 149, 180) : l.short ? 180 : 214; l.glass = h - l.bezel; l.foot = l.glass - clamp(h * 0.088, l.low ? 36 : 44, 96);
      const p = l.W * film.STOCK.pitch;
      l.geom = { row, W: l.W, pitch: p, tail: p * 1.42, numeral: p * 4 };
      l.geom.frames = clamp(Math.round((l.foot - l.geom.tail - l.geom.numeral * 0.9) / p), 3, 9);
    } else {
      l.top = clamp(h * 0.075, 58, 84); l.bottom = clamp(h * 0.19, 168, 196); l.bezel = clamp(w * 0.17, 66, 116);
      l.start = l.top + 5; l.pitch = (h - l.top - l.bottom - 10) / 10; l.W = l.pitch * 0.925;
      l.glass = w - l.bezel; l.foot = l.glass - clamp(w * 0.115, 42, 80);
      const image = l.W * (film.STOCK.imageTo - film.STOCK.imageFrom);
      l.geom = { row, W: l.W, pitch: image * (w > 600 ? 1.5 : 1.02), tail: image * 1.04, numeral: image * (w > 600 ? 2.6 : 2) };
      l.geom.frames = clamp(Math.round((l.foot - l.geom.tail - l.geom.numeral * 0.84) / l.geom.pitch), 3, 9);
    }
    const g = l.geom;
    g.lead = Math.ceil((l.glass * 0.42) / g.pitch);
    g.L = g.tail + g.frames * g.pitch + g.numeral + g.lead * g.pitch;
    l.span = l.pitch * 10; l.slot = (i) => l.start + (i + 0.5) * l.pitch;
    l.pivot = l.foot * 0.46;
    l.block = row ? { across: 46, along: 96 } : l.low ? { across: 105, along: 44 } : { across: 124, along: 52 };
    l.railFrom = l.start + (row ? l.block.along : l.block.across) / 2 + 2; l.railTo = l.start + l.span - (row ? l.block.along : l.block.across) / 2 - 2;
    l.tiny = row && h < 760; l.terse = row || l.pitch < 84;
    l.gap = row ? 14 : l.low ? 16 : 26;
    if (row) l.panel = l.tiny ? l.span * 0.87 : clamp(l.span * 0.715, 360, w > 600 ? 520 : 480);
    else {
      /* a note takes the width it reads best at; on a narrow bench it takes what the other nine can spare by folding up */
      const spare = l.span - 3 * (l.W + l.gap) - 7 * FOLD;
      l.panel = Math.min(Math.max(600, l.glass * 0.86), Math.max(w * 0.45, Math.min(600, spare)));
      /* and is set by the room it got: beside its frame study if it is wide, with a small one at its foot if it is not */
      l.side = l.short && l.panel >= 560 && l.glass >= 330; l.slim = l.short && !l.side;
    }
    return l;
  }

  function applyLayout() {
    L = layout();
    const css = el.bench.style, set = (k, v) => css.setProperty(k, typeof v === 'number' ? v.toFixed(2) + 'px' : v);
    const kinds = { row: L.row, col: !L.row, short: L.short, low: L.low, side: L.side, slim: L.slim, tiny: L.tiny, roomy: L.row && L.w > 600 };
    Object.keys(kinds).forEach((k) => el.bench.classList.toggle(k, !!kinds[k]));
    set('--w', L.w); set('--h', L.h); set('--glass', L.glass); set('--bezel', L.bezel); set('--pitch', L.pitch); set('--start', L.start); set('--foot', L.foot); set('--film', L.W);
    set('--top', L.top || 0); set('--bottom', L.bottom || 0); set('--panel', L.panel); set('--block-a', L.block.across); set('--block-b', L.block.along); set('--span', L.span);
    FILM.forEach((n, i) => { const d = el.ledger.children[i].style; d.left = L.row ? '' : (L.start + i * L.pitch).toFixed(1) + 'px'; d.top = L.row ? L.slot(i).toFixed(1) + 'px' : ''; });
    el.pull.textContent = L.row ? 'Pull down for story order' : 'Pull the block across to put them in the order they happened';
    el.push.textContent = L.row ? 'Push up for film order' : 'Push it back for the order the films play them';
    el.canvas.style.width = L.w + 'px'; el.canvas.style.height = L.h + 'px';
    renderer.resize(L, L.geom);
    renderer.setBench(paintBench());
    paintStrips();
    settle();
    wake();
  }
  function paintStrips() { OOO.chapters.forEach((c) => renderer.setStrip(c.n, (palette) => film.paint(c, L.geom, palette, L.dpr))); }

  /* Opal glass, a dark bezel with an engraved scale, and what falls on any light table: dust. */
  function paintBench() {
    const c = document.createElement('canvas'); c.width = Math.round(L.w * L.dpr); c.height = Math.round(L.h * L.dpr);
    const g = c.getContext('2d'); g.scale(L.dpr, L.dpr);
    const { w, h, row, glass } = L, gw = row ? glass : w, gh = row ? h : glass;
    g.fillStyle = '#0e1118'; g.fillRect(0, 0, w, h);
    const y0 = row ? L.top : 0, y1 = row ? h - L.bottom : gh;
    const lamp = g.createRadialGradient(gw * 0.52, lerp(y0, y1, 0.55), Math.min(gw, y1 - y0) * 0.15, gw * 0.52, lerp(y0, y1, 0.55), Math.hypot(gw, y1 - y0) * 0.62);
    lamp.addColorStop(0, '#fbfbf7'); lamp.addColorStop(0.55, '#f1f3ef'); lamp.addColorStop(1, '#c3cacb');
    g.fillStyle = lamp; g.fillRect(0, y0, gw, y1 - y0);
    const rnd = OOO.random(41);
    g.lineCap = 'round';
    for (let i = 0; i < 46; i++) { const x = rnd() * gw, y = lerp(y0, y1, rnd()), s = 0.4 + rnd() * 0.9; g.fillStyle = `rgba(20,24,34,${0.12 + rnd() * 0.3})`; g.beginPath(); g.ellipse(x, y, s, s * (0.5 + rnd()), rnd() * 3, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(20,24,34,.32)'; g.lineWidth = 0.7;
    for (let i = 0; i < (row ? 0 : 3); i++) { const x = gw * (0.2 + rnd() * 0.7), y = y1 - 8 - rnd() * 10; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 12 * rnd(), y - 12, x + 20, y + 5 * rnd(), x + 26 + rnd() * 14, y - 4); g.stroke(); }
    /* the bezel stands a little proud of the glass */
    const at = (u, v, du, dv) => (row ? g.fillRect(v, u, dv, du) : g.fillRect(u, v, du, dv));
    for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(14,17,24,${0.16 - i * 0.017})`; at(row ? y0 : 0, glass - 1 - i, row ? y1 - y0 : w, 1); }
    g.fillStyle = '#39404f'; at(row ? y0 : 0, glass, row ? y1 - y0 : w, 1);
    g.fillStyle = '#e9e7de';
    for (let i = 0; i < 10; i++) if (!row) at(L.slot(i) - 1, glass, 2, L.low ? 6 : 11);
    for (let i = 0; i <= 10; i++) { const vol = i === 5; if (row && !vol) continue; g.fillStyle = vol ? '#e9e7de' : '#69707f'; at(L.start + i * L.pitch - 0.5, glass, 1, vol ? (row ? 20 : L.low ? 20 : L.short ? 34 : 52) : 5); }
    return c;
  }

  /* ---------- where every strip should be ---------- */

  function loosePose(order) {
    /* strips that are joined lie as one: they take the lie of the first in their run */
    const lead = {}; order.forEach((c, i) => { lead[c] = i && cut.holds(order[i - 1], c) ? lead[order[i - 1]] : c; });
    return lead;
  }

  function targets() {
    const out = {}, line = state.line, glass = L.row ? L.glass * 0.55 : L.glass;
    const place = (n, u, tidy, o = {}) => {
      const lie = LOOSE[o.lie || n], k = 1 - tidy;
      out[n] = Object.assign({ u: u + lie.u * L.pitch * k, v: L.foot + clamp(lie.v * glass, -L.foot, L.glass - L.foot - 6) * k, rot: (lie.r * Math.PI / 180) * k * (L.row ? 0.6 : 1), bow: lie.bow * L.pitch * k * (L.row ? 0.6 : 1), lift: 0, solid: 0, spring: TUNE.slide }, o);
    };
    if (line) {
      const tidyTo = state.b;
      const slot = {}; line.from.forEach((c, i) => { slot[c] = i; });
      const u = {}, lift = {}, near = {}, tidy = {};
      FILM.forEach((c) => { u[c] = slot[c]; lift[c] = 0; tidy[c] = 0; });
      line.fetch.forEach((f, k) => {
        const t = (tidyTo - (k - TUNE.lead)) / (TUNE.lead + TUNE.land), e = smooth(t), row = line.steps[k], before = k ? line.steps[k - 1] : line.from;
        row.forEach((c, i) => { const d = i - before.indexOf(c); if (d) u[c] += d * (c === f.chapter ? e : smooth(t * 1.25 - 0.12)); });
        if (f.distance) { lift[f.chapter] = smooth(t / 0.24) * (1 - smooth((t - 0.76) / 0.24)); near[f.chapter] = f.distance === 1; }
        tidy[f.chapter] = smooth((t - 0.35) / 0.6);
      });
      const lie = loosePose(line.from);
      FILM.forEach((c) => place(c, L.start + (u[c] + 0.5) * L.pitch, tidy[c], { lie: lie[c], lift: lift[c], spring: TUNE.fetch }));
      FILM.forEach((c) => { out[c].v += lift[c] * glass * (near[c] ? TUNE.pullNear : TUNE.pull); });
    } else if (state.open) {
      const at = state.order.indexOf(state.open), n = 10, gap = L.gap, left = at, right = n - 1 - at;
      const groups = (left ? 1 : 0) + (right ? 1 : 0), room = L.span - L.W * (1 + groups) - L.panel - gap * (1 + groups);
      const fold = Math.max(FOLD, room / Math.max(1, n - 1 - groups));
      const over = Math.max(0, L.W * (1 + groups) + fold * (n - 1 - groups) + L.panel + gap * (1 + groups) - L.span); /* a small bench lets the folded strips slide off its edges */
      let x = L.start - (left ? over / groups : 0); const pos = [];
      for (let i = 0; i < left; i++) pos[i] = x + i * fold + L.W / 2;
      if (left) x = pos[left - 1] + L.W / 2 + gap;
      pos[at] = x + L.W / 2; x += L.W + gap;
      state.panelAt = x; x += L.panel + gap;
      for (let i = 0; i < right; i++) pos[at + 1 + i] = x + i * fold + L.W / 2;
      state.order.forEach((c, i) => place(c, pos[i], 1, c === state.open ? { lift: 0 } : { solid: 1 }));
      out[state.open].v += L.row ? 10 : 16;
    } else {
      const lie = loosePose(state.order);
      state.order.forEach((c, i) => place(c, L.slot(i), state.developed ? (cutIsTidy(i) ? 1 : 0.35) : 0, { lie: lie[c] }));
    }
    if (state.drag) { const d = state.drag; Object.assign(out[d.n], { u: d.u, v: d.v, rot: 0, bow: 0, lift: 0.85, held: true }); }
    else if (state.hover && !state.open && !line) out[state.hover].v += L.row ? 5 : 9;
    return out;
  }
  const cutIsTidy = (i) => { const o = state.order; return (i > 0 && cut.holds(o[i - 1], o[i])) || (i < 9 && cut.holds(o[i], o[i + 1])); };

  /* ---------- motion ---------- */

  function spring(s, key, to, k, dt) {
    const steps = Math.max(1, Math.ceil(dt / 0.004)), h = dt / steps;
    for (let i = 0; i < steps; i++) { s.vel[key] += ((to - s[key]) * k[0] - s.vel[key] * k[1]) * h; s[key] += s.vel[key] * h; }
  }

  function step(dt) {
    let busy = false;
    if (state.play && !state.blockDrag) busy = playBlock(dt) || busy;
    const to = targets(), quick = still.matches;
    strips.forEach((s) => {
      const t = to[s.n];
      if (quick) { Object.assign(s, { u: t.u, v: t.v, rot: t.rot, bend: t.bow, lift: t.held ? t.lift : 0, solid: t.solid, pivot: L.pivot }); return; }
      if (t.held) {
        s.vel.u = s.vel.u * 0.6 + ((t.u - s.u) / dt) * 0.4; s.u = t.u; s.v = t.v; s.vel.v = 0; s.pivot += (state.drag.pivot - s.pivot) * Math.min(1, dt * 18);
      } else { spring(s, 'u', t.u, t.spring, dt); spring(s, 'v', t.v, TUNE.foot, dt); s.pivot += (L.pivot - s.pivot) * Math.min(1, dt * 6); }
      const trail = clamp(-s.vel.u * TUNE.whip, -TUNE.whipMax, TUNE.whipMax) * (L.row ? 0.6 : 1);
      spring(s, 'bend', t.bow + trail, TUNE.bend, dt);
      spring(s, 'rot', t.rot + clamp(s.vel.u * 0.000022, -0.05, 0.05), TUNE.turn, dt);
      spring(s, 'lift', t.lift, TUNE.lift, dt); spring(s, 'solid', t.solid, TUNE.solid, dt);
      if (Math.abs(s.vel.u) > 1 || Math.abs(s.vel.v) > 1 || Math.abs(s.vel.bend) > 1.5 || Math.abs(s.vel.rot) > 0.002 || Math.abs(s.vel.lift) > 0.01 || Math.abs(s.vel.solid) > 0.01 || Math.abs(t.u - s.u) > 0.3 || Math.abs(t.v - s.v) > 0.3) busy = true;
    });
    busy = tapeStep(dt) || busy;
    const f = state.open ? 1 : 0;
    if (Math.abs(f - state.focusAmt) > 0.004) { state.focusAmt += (f - state.focusAmt) * (quick ? 1 : Math.min(1, dt * 9)); busy = true; } else state.focusAmt = f;
    if (state.open) state.focus = [state.panelAt - L.W, state.panelAt + L.panel];
    busy = lampStep(dt) || busy;
    return busy || !!state.play || state.blockDrag || !!state.drag;
  }

  /* Tape goes on by itself wherever two strips that belong together lie together. */
  function tapeStep(dt) {
    const near = strips.slice().sort((a, b) => a.u - b.u), wanted = new Set(); let busy = false;
    if (!state.open) near.forEach((s, i) => {
      const n = near[i + 1];
      if (n && cut.holds(s.n, n.n) && s.lift < 0.1 && n.lift < 0.1 && Math.abs(n.u - s.u - L.pitch) < L.pitch * 0.075 && Math.abs(s.v - n.v) < 14) wanted.add(s.n + '|' + n.n);
    });
    wanted.forEach((k) => { if (!tapes.has(k)) tapes.set(k, { on: 0, wait: still.matches ? 0 : 0.045 }); });
    tapes.forEach((t, k) => {
      if (wanted.has(k)) { if (t.wait > 0) { t.wait -= dt; busy = true; } else if (t.on < 1) { t.on = still.matches ? 1 : Math.min(1, t.on + dt / 0.13); busy = true; } }
      else { t.on -= dt / 0.1; busy = true; if (t.on <= 0 || still.matches) tapes.delete(k); }
    });
    return busy;
  }

  let strike = still.matches ? 1 : 0; /* the tube catches once when the page opens */
  function lampStep(dt) {
    if (strike >= 1) { state.lamp = 1 - 0.16 * Math.sin(Math.PI * state.wind / TUNE.wind); return false; } /* and dips when the block is loaded */
    strike = Math.min(1, strike + dt / 0.75);
    state.lamp = strike < 0.22 ? 0.5 + strike : strike < 0.38 ? 0.58 : lerp(0.66, 1, smooth((strike - 0.38) / 0.62));
    return true;
  }

  function settle() { const to = targets(); strips.forEach((s) => { const t = to[s.n]; Object.assign(s, { u: t.u, v: t.v, rot: t.rot, bend: t.bow, lift: 0, solid: t.solid, pivot: L.pivot }); Object.keys(s.vel).forEach((k) => { s.vel[k] = 0; }); }); }

  /* ---------- drawing ---------- */

  const uAt = (b) => L.start + b * L.pitch;
  const blockAt = () => lerp(L.railFrom, L.railTo, (state.b - TUNE.bFrom) / (TUNE.bTo - TUNE.bFrom));

  function draw() {
    const dev = state.line || state.play || state.blockDrag ? uAt(state.b) : state.developed ? 1e5 : -1e5;
    const lines = [];
    if (state.focusAmt < 0.98) strips.forEach((s) => {
      const from = L.slot(OOO.chapter(s.n).filmAt), d = s.u - from, far = Math.abs(d) / L.pitch;
      if (far < 0.35) return;
      const v0 = s.v + 5 + s.lift * 4, v1 = L.glass - 1, points = [];
      for (let i = 0; i <= 26; i++) { const t = i / 26; points.push([lerp(s.u, from, lerp(t, smooth(t), 0.4)), lerp(Math.min(v0, v1 - 6), v1, t)]); }
      lines.push({ points, width: (L.row ? 0.9 : 1.7) + Math.min(6, far) * (L.row ? 0.24 : 0.42), alpha: Math.min(1, (far - 0.35) * 2) * (1 - state.focusAmt) });
    });
    const list = [];
    tapes.forEach((t, k) => {
      if (t.wait > 0) return;
      const [a, b] = k.split('|').map(Number), A = byN(a), B = byN(b), up = L.geom.tail + L.geom.pitch * (0.5 + ((a * 7) % 3) * 0.06), rot = (A.rot + B.rot) / 2;
      list.push({ u: (A.u + B.u) / 2 + up * Math.sin(rot), v: (A.v + B.v) / 2 - up, w: L.pitch * 0.5, h: L.pitch * 0.215, rot: rot + (((a * 13) % 7) - 3) * 0.012, on: smooth(t.on) });
    });
    const moving = (state.line || state.play) ? clamp((state.b - TUNE.bFrom) * 1.4, 0, 1) * clamp((TUNE.bTo - state.b) * 1.4, 0, 1) : 0;
    const order = strips.slice().sort((a, b) => a.u - b.u);
    renderer.draw({ strips: order, tapes: list, lines, dev, band: TUNE.band * (L.pitch / 140), lamp: state.lamp, focus: state.focus, focusAmt: state.focusAmt, light: { u: dev, width: 26, alpha: moving * 0.55 } });
    order.forEach((s, i) => {
      const x = L.row ? s.v : s.u, y = L.row ? s.u : s.v;
      s.button.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${(s.rot * (L.row ? -1 : 1)).toFixed(4)}rad)`;
      s.button.style.zIndex = s.lift > 0.1 ? 20 : i;
    });
    const at = blockAt();
    el.block.style.transform = L.row ? `translate(0, ${at.toFixed(2)}px)` : `translate(${at.toFixed(2)}px, 0)`;
    const share = (state.b - TUNE.bFrom) / (TUNE.bTo - TUNE.bFrom);
    el.pull.style.opacity = share < 0.5 ? 1 - share * 2.4 : 0; el.push.style.opacity = share > 0.5 ? (share - 0.58) * 2.4 : 0;
  }

  function tick(now) {
    raf = 0;
    const dt = Math.min(0.05, prev ? (now - prev) / 1000 : 0.016); prev = now;
    const busy = step(dt);
    draw();
    if (busy) raf = requestAnimationFrame(tick); else prev = 0;
  }
  function wake() { if (!raf) raf = requestAnimationFrame(tick); }

  /* ---------- the block ---------- */

  function thread() { /* put the current cut on the rail so the block has something to move through */
    if (state.line) return;
    close(false);
    state.line = state.developed ? cut.insertion(FILM, state.order) : cut.insertion(state.order, STORY);
    const ms = state.line.fetch.map((f) => TUNE.msSlot + TUNE.msDistance * f.distance), sum = ms.reduce((a, b) => a + b, 0), k = Math.min(1, TUNE.msMax / sum);
    state.line.ms = ms.map((x) => x * k);
  }
  const endOf = (dir) => (dir > 0 ? TUNE.bTo : TUNE.bFrom), resting = (dir) => Math.abs(endOf(dir) - state.b) <= 0.02;
  function playBlock(dt) {
    const dir = state.play, line = state.line;
    if (!line) return false;
    if (state.wind > 0) { state.wind = Math.max(0, state.wind - dt); state.b = endOf(-dir) - dir * TUNE.windBack * smooth(1 - state.wind / TUNE.wind); return true; }
    /* `left` is signed: a pull called off while it was being drawn back comes to its stop from behind */
    const k = clamp(Math.floor(state.b + TUNE.lead), 0, 9), left = endOf(dir) - state.b;
    const want = Math.sign(left) * Math.min((1000 / line.ms[k]) * (dir < 0 ? 1.2 : 1), Math.abs(left) * 11 + 0.5);
    const past = dir * left < 0 && dir * state.blockV > 0;
    if (past || resting(dir)) { finish(dir > 0); return true; }
    state.blockV += (want - state.blockV) * Math.min(1, dt * 13);
    state.b = clamp(state.b + state.blockV * dt, TUNE.bFrom - TUNE.windBack, TUNE.bTo + TUNE.windBack);
    ledger();
    return true;
  }
  /* Send the block to one end from wherever it is. It is drawn back first only when it leaves from the other end at rest. */
  function pullBlock(dir) {
    window.KBCinema?.cue('splice');
    thread();
    if (still.matches || resting(dir)) finish(dir > 0);
    else if (state.play !== dir) {
      if (!state.play) state.blockV = 0;
      state.wind = !state.play && resting(-dir) ? TUNE.wind : 0;
      state.play = dir;
      el.block.setAttribute('aria-pressed', String(dir > 0));
    }
    wake();
  }
  function finish(done) {
    const line = state.line;
    state.play = 0; state.wind = 0; state.blockV = 0; state.line = null; state.b = done ? TUNE.bTo : TUNE.bFrom;
    state.developed = done;
    const unmoved = cut.same(state.order, done ? line.to : line.from);
    state.order = (done ? line.to : line.from).slice();
    el.block.setAttribute('aria-pressed', String(done));
    commit({ by: 'block', quiet: unmoved }); /* solved by hand, or put back where it was: the last remark stands */
    if (cut.same(state.order, FILM) || cut.same(state.order, STORY)) state.moves = 0;
    state.carry = 0;
  }
  const rowAt = (line, b) => { const k = Math.floor(b - TUNE.land); return k < 0 ? line.from : line.steps[Math.min(9, k)]; };

  /* ---------- words ---------- */

  const called = (n) => (n === 10 ? 'Last Chapter' : `Chapter ${cut.NAMES[n]}`);
  const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'last'];
  let ledgerKey = '';
  function ledger() {
    const row = state.line ? rowAt(state.line, state.b) : state.order, key = row.join();
    if (key === ledgerKey) return; ledgerKey = key;
    row.forEach((c, i) => {
      const d = i - (c - 1), out = el.ledger.children[c - 1].lastChild;
      out.textContent = d ? (L.terse ? (d > 0 ? '+' : '\u2212') + Math.abs(d) : `${Math.abs(d)} ${d > 0 ? 'later' : 'earlier'}`) : '';
    });
  }
  function commit(ctx) {
    const o = state.order, asFilm = cut.same(o, FILM), story = cut.same(o, STORY), j = cut.joins(o);
    ledger();
    el.state.textContent = story ? 'The ten chapters, as they happened, by our reading.' : asFilm ? 'The ten chapters, as the films play them.' : 'The ten chapters, as you play them.';
    el.tally.textContent = j === 9 ? 'All 9 joins hold.' : `${j || 'None'} of 9 joins hold${j === 1 ? 's' : ''}.`.replace('None of 9 joins hold', 'None of the 9 joins hold');
    el.undo.hidden = cut.same(o, state.developed ? STORY : FILM);
    el.pull.setAttribute('aria-hidden', String(state.developed)); el.push.setAttribute('aria-hidden', String(!state.developed)); /* the rail says one thing at a time, seen or heard */
    o.forEach((c, i) => byN(c).button.setAttribute('aria-label', `${called(c)}, ${OOO.chapter(c).title}. ${ORD[i]} of ten.`));
    /* reading order follows the bench; the focused strip is never detached */
    const held = document.activeElement && document.activeElement.closest('#strips > li'), items = o.map((c) => byN(c).item), pin = held ? items.indexOf(held) : -1;
    items.forEach((li, i) => { if (li !== held) { if (pin > -1 && i < pin) el.strips.insertBefore(li, held); else el.strips.appendChild(li); } });
    if (ctx.quiet) return;
    clearTimeout(remarkTimer);
    const speak = () => { el.remark.textContent = cut.remark(o, Object.assign({ moves: state.moves }, ctx)); if (ctx.by !== 'start') say(`${ctx.lead || ''}${el.tally.textContent} ${el.remark.textContent}`); };
    if (ctx.wait) remarkTimer = setTimeout(speak, ctx.wait); else speak();
  }
  let sayTimer = 0, remarkTimer = 0;
  function say(text) { clearTimeout(sayTimer); sayTimer = setTimeout(() => { el.live.textContent = text; }, 120); }

  /* ---------- the hand ---------- */

  /* One hand on the bench at a time. The first pointer down holds what it touched; every other pointer is
     ignored until it lets go, and a hold ends exactly once, however it ends. What can be held says when it
     is `free` to be taken, and hears `lift`, `move` and `drop` (meant, or taken away), or `tap` if it never moved. */
  let hand = null;
  function holdable(target, on) {
    let skip = false;
    const point = (e) => { const top = el.bench.getBoundingClientRect().top; return L.row ? { u: e.clientY - top, v: e.clientX } : { u: e.clientX, v: e.clientY - top }; };
    const mine = (e) => hand && hand.target === target && hand.id === e.pointerId;
    const end = (e) => {
      if (!mine(e)) return;
      const { live } = hand; hand = null;
      if (!live) return;
      skip = true; setTimeout(() => { skip = false; }, 60); /* the click that follows a drag is not a press */
      on.drop(e.type === 'pointerup');
    };
    target.addEventListener('pointerdown', (e) => { if (hand || e.button || !on.free()) return; target.setPointerCapture(e.pointerId); hand = { target, id: e.pointerId, from: point(e), live: false }; });
    target.addEventListener('pointermove', (e) => {
      if (!mine(e)) return;
      const p = point(e);
      if (!hand.live) { if (on.reach(p.u - hand.from.u, p.v - hand.from.v) < TUNE.dragStart) return; hand.live = true; on.lift(hand.from); }
      on.move(p);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => target.addEventListener(type, end));
    target.addEventListener('click', (e) => { if (!skip && !hand) on.tap(e); });
  }

  /* ---------- strips under the hand ---------- */

  function reorder(n, to, lead) {
    const from = state.order.indexOf(n); if (from === to) return false;
    state.order = cut.move(state.order, n, to);
    if (state.carry !== n) { state.moves += 1; state.carry = n; } /* one strip walked along with the arrows is one move */
    after(n, lead); return true;
  }
  function after(n, lead) {
    commit({ by: 'hand', moved: n, lead, wait: lead ? 450 : 0 });
    if (!state.developed && cut.same(state.order, STORY)) pullBlock(1); /* earned: the light runs by itself */
  }

  function lift(s, p) {
    const du = state.open ? 0 : s.u - p.u; close(false);
    state.drag = { n: s.n, du, dv: s.v - p.v, u: s.u, v: s.v, pivot: clamp(s.v - p.v, 40, L.geom.L), from: state.order.indexOf(s.n), start: state.order.slice() };
    s.button.classList.add('held'); el.bench.classList.add('dragging');
  }
  function carry(s, p) {
    const d = state.drag;
    d.u = clamp(p.u + d.du, L.start + L.W * 0.3, L.start + L.span - L.W * 0.3);
    const v = p.v + d.dv - L.foot; d.v = L.foot + v / (1 + Math.abs(v) / (L.row ? 90 : 220));
    const at = clamp(Math.round((d.u - L.start) / L.pitch - 0.5), 0, 9);
    if (at !== state.order.indexOf(s.n)) state.order = cut.move(state.order, s.n, at);
    wake();
  }
  function lay(s, meant) {
    const d = state.drag; state.drag = null; s.button.classList.remove('held'); el.bench.classList.remove('dragging');
    if (!meant) state.order = d.start;
    else if (state.order.indexOf(s.n) !== d.from) { state.moves += 1; state.carry = 0; after(s.n); }
    wake();
  }
  function onKey(e, s) {
    const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key], ends = { Home: 0, End: 9 }[e.key];
    if (by === undefined && ends === undefined) return;
    e.preventDefault();
    if (state.line || hand) return;
    close(false);
    const at = state.order.indexOf(s.n), to = clamp(ends === undefined ? at + by : ends, 0, 9);
    if (reorder(s.n, to, `${called(s.n)}, now ${ORD[to]} of ten. `)) wake();
  }

  /* ---------- reading a strip ---------- */

  const gate = { canvas: null, at: 0, playing: 0, last: 0 };
  function open(n) {
    if (state.line) return;
    if (state.open === n) { close(true); return; }
    if (state.open) hideNote();
    state.open = n; state.hover = 0;
    const s = byN(n), note = $('note-' + n);
    s.button.setAttribute('aria-expanded', 'true');
    targets(); /* fixes panelAt */
    el.bench.style.setProperty('--panel-at', state.panelAt.toFixed(1) + 'px');
    note.classList.add('open'); el.bench.classList.add('reading');
    note.insertBefore(gate.canvas, note.firstChild); $('study-line').textContent = OOO.study.caption(n); note.appendChild(el.foot);
    sizeGate();
    gate.canvas.setAttribute('aria-label', `Frame study: ${OOO.study.caption(n)}`);
    gate.at = still.matches ? Math.round(TUNE.gateFrames * 0.6) : 0; gate.playing = !still.matches; gate.last = 0; drawGate();
    if (gate.playing) requestAnimationFrame(runGate);
    wake();
  }
  function hideNote() { const n = state.open; if (!n) return; byN(n).button.setAttribute('aria-expanded', 'false'); $('note-' + n).classList.remove('open'); el.bench.classList.remove('reading'); gate.playing = false; }
  function close(focus) { if (!state.open) return; const s = byN(state.open); hideNote(); state.open = 0; if (focus) s.button.focus({ preventScroll: true }); wake(); }

  function sizeGate() {
    const c = gate.canvas, w = c.clientWidth, h = c.clientHeight;
    c.width = Math.round(w * L.dpr); c.height = Math.round(h * L.dpr);
  }
  /* One frame under the glass with its neighbours above and below; the film is pulled down a frame at a time. */
  function drawGate() {
    const c = gate.canvas, g = c.getContext('2d'), pal = state.developed ? film.POSITIVE : film.NEGATIVE, n = state.open; if (!n) return;
    const w = c.width / L.dpr, h = c.height / L.dpr, S = film.STOCK, W = Math.min(w / 0.96, h / (S.pitch * 1.03)), x0 = Math.min(-W * 0.02, w - W * 0.98), p = W * S.pitch, fh = p * S.frame, last = TUNE.gateFrames - 1;
    g.setTransform(L.dpr, 0, 0, L.dpr, 0, 0); g.fillStyle = pal.B; g.fillRect(0, 0, w, h);
    const k0 = Math.floor(gate.at), part = gate.at - k0, pull = smooth(part / 0.45);
    for (let k = k0 - 1; k <= k0 + 2; k++) {
      const y = (h - fh) / 2 + (k0 - k + pull) * p;
      if (k >= 0 && k <= last) OOO.study.draw(g, n, x0 + W * S.imageFrom, y, W * (S.imageTo - S.imageFrom), fh, k / last, pal, k);
      const hy = y + fh + (p - fh) / 2;
      g.fillStyle = '#f4f5f1'; g.fillRect(x0 + W * S.holeFrom, hy - (W * S.holeAlong) / 2, W * S.holeAcross, W * S.holeAlong);
      if (k >= 0 && k <= last) { g.save(); g.translate(x0 + W * (S.holeFrom + S.holeAcross / 2), y + fh / 2); g.rotate(-Math.PI / 2); g.fillStyle = pal.Y; g.font = `500 condensed ${(W * 0.036).toFixed(1)}px ${film.FAMILY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${OOO.chapter(n).code.slice(0, 2).join(' ')}  ${String(k + 1).padStart(2, '0')}`, 0, 0); g.restore(); }
    }
    c.setAttribute('aria-valuenow', String(k0 + 1)); c.setAttribute('aria-valuetext', `Frame ${k0 + 1} of ${TUNE.gateFrames}`);
  }
  function runGate(now) {
    if (!gate.playing || !state.open) return;
    const dt = gate.last ? Math.min(0.05, (now - gate.last) / 1000) : 0; gate.last = now;
    gate.at = Math.min(TUNE.gateFrames - 1, gate.at + dt * TUNE.gateFps); drawGate();
    if (gate.at < TUNE.gateFrames - 1) requestAnimationFrame(runGate); else gate.playing = false;
  }
  function scrubGate(t) { gate.playing = false; gate.at = Math.round(clamp(t, 0, 1) * (TUNE.gateFrames - 1)); drawGate(); }

  /* ---------- build ---------- */

  const make = (tag, props, parent) => { const n = Object.assign(document.createElement(tag), props); if (parent) parent.appendChild(n); return n; };

  function build() {
    el.ledger = make('div', { id: 'ledger' }); el.ledger.setAttribute('aria-hidden', 'true');
    FILM.forEach((n) => { const d = make('p', {}, el.ledger); make('b', { textContent: String(n) }, d); make('span', {}, d); });
    el.bench.insertBefore(el.ledger, el.rail);
    el.vols = make('div', { id: 'vols', innerHTML: '<p>October 2003, 111 minutes <b>Volume&nbsp;1</b></p><p><b>Volume&nbsp;2</b> April 2004, 137 minutes</p>' });
    el.bench.insertBefore(el.vols, el.rail);

    el.block = make('button', { id: 'block', type: 'button', innerHTML: '<svg viewBox="0 0 124 52" aria-hidden="true" focusable="false"><path class="body" d="M5 0h114l5 5v42l-5 5H5l-5-5V5z"/><path class="slot" d="M81 0h1.500v52H81z"/><path class="grip" d="M97 15v22M102.500 15v22M108 15v22"/><circle class="pin" cx="8" cy="8" r="2"/><circle class="pin" cx="8" cy="44" r="2"/></svg><span>Splice</span>' }, el.rail);
    el.block.setAttribute('aria-label', 'Splice into story order'); el.block.setAttribute('aria-pressed', 'false');

    strips.forEach((s) => {
      s.item = el.strips.querySelector(`[data-ch="${s.n}"]`);
      s.button = make('button', { type: 'button', className: 'strip' });
      s.button.setAttribute('aria-expanded', 'false'); s.button.setAttribute('aria-controls', 'note-' + s.n); s.button.setAttribute('aria-describedby', 'how-keys');
      s.item.insertBefore(s.button, s.item.firstChild);
      holdable(s.button, { free: () => !state.line, reach: Math.hypot, lift: (p) => lift(s, p), move: (p) => carry(s, p), drop: (meant) => lay(s, meant), tap: () => open(s.n) });
      s.button.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !hand) { state.hover = s.n; wake(); } });
      s.button.addEventListener('pointerleave', () => { if (state.hover === s.n) { state.hover = 0; wake(); } });
      s.button.addEventListener('keydown', (e) => onKey(e, s));
    });
    make('p', { id: 'how-keys', className: 'sr', textContent: 'Arrow keys move this strip along the bench. Enter opens its note.' }, el.bench);

    gate.canvas = make('canvas', { className: 'gate', tabIndex: 0 });
    gate.canvas.setAttribute('role', 'slider'); gate.canvas.setAttribute('aria-valuemin', '1'); gate.canvas.setAttribute('aria-valuemax', String(TUNE.gateFrames));
    gate.canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) { const r = gate.canvas.getBoundingClientRect(); scrubGate((e.clientX - r.left) / r.width); } });
    gate.canvas.addEventListener('pointerdown', (e) => { const r = gate.canvas.getBoundingClientRect(); scrubGate((e.clientX - r.left) / r.width); });
    gate.canvas.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); scrubGate((Math.round(gate.at) + d) / (TUNE.gateFrames - 1)); } });
    el.foot = make('div', { className: 'note-foot' });
    make('p', { id: 'study-line' }, el.foot);
    make('button', { type: 'button', className: 'lay', textContent: 'Lay it back' }, el.foot).addEventListener('click', () => close(true));
    document.body.appendChild(el.holder = make('div', { hidden: true })); el.holder.append(gate.canvas, el.foot);

    blockEvents();
    el.undo.addEventListener('click', () => { state.order = (state.developed ? STORY : FILM).slice(); state.moves = 0; state.carry = 0; commit({ by: 'undo' }); el.block.focus({ preventScroll: true }); wake(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(true); });
    el.canvas.addEventListener('pointerdown', () => close(false));
    /* the body is one screen tall and as wide as the bench, so it also tells when a scroll bar has come or gone */
    let timer = 0; new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(() => { if (el.bench.clientWidth !== L.w || document.body.clientHeight !== L.view) { ledgerKey = ''; close(false); applyLayout(); ledger(); } }, 80); }).observe(document.body);
    document.addEventListener('visibilitychange', () => { prev = 0; });
  }

  function blockEvents() {
    let off = 0, was = 0, dir = 0; /* dir is the way the block last went, not the way the hand did: against a stop they differ */
    holdable(el.block, {
      free: () => true, reach: Math.abs,
      lift(p) { thread(); was = blockAt(); off = was - p.u; dir = 0; state.play = 0; state.wind = 0; state.blockV = 0; state.blockDrag = true; el.block.classList.add('held'); },
      move(p) {
        const at = clamp(p.u + off, L.railFrom, L.railTo);
        if (Math.abs(at - was) > 2) { dir = Math.sign(at - was); was = at; }
        state.b = lerp(TUNE.bFrom, TUNE.bTo, (at - L.railFrom) / (L.railTo - L.railFrom));
        ledger(); wake();
      },
      drop() { state.blockDrag = false; el.block.classList.remove('held'); pullBlock(dir || (state.b > 5 ? 1 : -1)); },
      tap(e) { if (e.detail < 2) pullBlock(state.play ? -state.play : state.developed ? -1 : 1); }, /* a double click is one pull */
    });
    el.block.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); if (!hand && (state.play || (d > 0) !== state.developed)) pullBlock(d); } });
  }

  /* One small tug on the block so it reads as something that slides. */
  function hint() {
    if (still.matches || state.line || state.moves || state.open || hand) return;
    el.block.classList.add('tug'); setTimeout(() => el.block.classList.remove('tug'), 900);
  }

  function start() {
    try { renderer = OOO.createGL(el.canvas); } catch (err) { renderer = null; }
    if (!renderer) { const c = el.canvas.cloneNode(); el.canvas.replaceWith(c); el.canvas = c; renderer = OOO.create2D(c); }
    el.canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    el.canvas.addEventListener('webglcontextrestored', () => { renderer = OOO.createGL(el.canvas); applyLayout(); });
    document.documentElement.classList.add('js');
    build(); applyLayout(); commit({ by: 'start' });
    document.documentElement.classList.add('ready');
    setTimeout(hint, 1700);
  }
  const faces = ['800 semi-expanded', '800 condensed', '500 condensed'].map((f) => document.fonts.load(`${f} 40px ${film.FAMILY}`, 'KB10'));
  Promise.race([Promise.all(faces), new Promise((r) => setTimeout(r, 1500))]).catch(() => {}).then(() => {
    const early = !document.fonts.check(`800 40px ${film.FAMILY}`);
    start();
    if (early) Promise.all(faces).then(() => { paintStrips(); wake(); }, () => {});
  });
  OOO.bench = { state, strips, TUNE, pullBlock, open, close };
})();
