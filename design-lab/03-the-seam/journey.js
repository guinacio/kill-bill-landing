/* The journey: scroll position is the only truth. It sets how far each world has travelled, where the
   seam stands and at what angle. Dragging the seam writes the scroll position back. */
(async function () {
  'use strict';
  const { RAD, clamp, mix, ease } = window.SEAM_MATH;
  const $ = (id) => document.getElementById(id), root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), touch = matchMedia('(pointer: coarse)');
  const canvas = $('sheet'), hand = $('hand'), slip = $('slip'), track = $('track');
  const cover = document.querySelector('.cover'), act1 = document.querySelector('.act-1'), turn = document.querySelector('.turn'),
    act2 = document.querySelector('.act-2'), finale = document.querySelector('.finale');

  const PAN_FROM = 0.5;       // view heights into Volume 2 at which its first line reaches the left edge; .anchor in the CSS agrees
  const BAND_FOOT = 16, BAND_MAX = 0.64;      // Volume 2's band: px under its longest note, and the most of the view it may take
  const AIR = [0.12, 0.07];   // bare stock above and below a note, in view heights
  const TUNE = {
    follow: 0.075,            // seconds the picture takes to catch up with the hand
    glide: 0.42,              // seconds a teleport takes to look like nothing happened
    phonePan: 1700,           // where the lake starts on a phone, so a peak stands in the narrow window
    panPerScroll: 1.25,       // sideways px per px scrolled in Volume 2
    restMis: [1.7, -1.3],     // plates are never perfectly in register, css px
    slipMis: 0.006,           // extra misregistration per px/s of travel
    maxMis: 11,
    snapDeg: 5,               // let go this close to upright or level and the seam settles there
    intermission: 15 * 60,    // seconds, and a quarter turn
  };

  /* How fast the seam turns along the turn section: quick, then almost at rest for the intermission, then quick. */
  const TURN = (() => {
    const pace = [[0, 0], [0.09, 1], [0.27, 1], [0.41, 0.13], [0.59, 0.13], [0.73, 1], [0.91, 1], [1, 0]], N = 400, lut = [0];
    const at = (p) => { let i = 1; while (i < pace.length - 1 && p > pace[i][0]) i++; const [a, b] = [pace[i - 1], pace[i]]; return mix(a[1], b[1], ease(a[0], b[0], p)); };
    for (let i = 1; i <= N; i++) lut.push(lut[i - 1] + at((i - 0.5) / N));
    const deg = lut.map((v) => (v / lut[N]) * 90);
    return {
      angle(p) { const x = clamp(p, 0, 1) * N, i = Math.min(N - 1, x | 0); return mix(deg[i], deg[i + 1], x - i); },
      progress(a) { let lo = 0, hi = N; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (deg[m] <= a) lo = m; else hi = m; } return (lo + clamp((a - deg[lo]) / (deg[hi] - deg[lo] || 1), 0, 1)) / N; },
    };
  })();

  let V = null;               // measurements, see measure()
  let press = null, dirty = true, calmNow = calm.matches, snowOn = !calmNow;

  /* Everything a frame writes inline belongs to the layout it was written for. A new layout starts without it. */
  function wipe() {
    $('cover-band').style.clipPath = track.style.transform = '';
    for (const p of track.querySelectorAll('p')) p.style.transform = '';
    root.style.removeProperty('--band-top'); root.style.removeProperty('--band-h');
  }
  /* The same landmarks in every layout, as scroll positions in order: a place in one layout can be found in another. */
  function landmarks(v) {
    const { H } = v, read = (top) => top - H * 0.3;
    const list = [0, v.y1, ...v.trunks.map((t) => read(t[1] + H * AIR[0])), v.y2, v.y2 + v.turnLen, v.y3,
      ...v.notes.map((n) => (v.panned ? v.y3 + H * PAN_FROM + n.x / TUNE.panPerScroll : read(n.top))), v.y4 - H, v.y5 - H, v.y5 + document.querySelector('.colophon').offsetHeight - H];
    return list.reduce((out, y) => (out.push(Math.max(y, out.length ? out[out.length - 1] : 0)), out), []);
  }
  function carry(from, to, y) {
    let i = 0; while (i < from.length - 2 && y >= from[i + 1]) i++;
    return mix(to[i], to[i + 1], clamp((y - from[i]) / Math.max(1, from[i + 1] - from[i]), 0, 1));
  }

  function measure() {
    const W = root.clientWidth, probe = window.innerHeight, was = V && V.marks;
    // a phone's toolbar changes the height while scrolling: keep the first height until the width changes
    const H = V && touch.matches && V.W === W && Math.abs(V.H - probe) < 160 ? V.H : probe;
    root.style.setProperty('--h', H + 'px');
    const phone = W < 700, stack = W < 900;
    wipe();
    // Volume 2 lies on one band. The band is as deep as its longest note; if that would bury the picture, the notes go in ordinary flow
    let panned = !calmNow;
    act2.classList.toggle('panned', panned);
    const css = (n) => parseFloat(getComputedStyle(root).getPropertyValue(n));
    let band = css('--band-top'), bandH = css('--band-h');
    if (panned) {
      const need = (Math.max(...[...track.querySelectorAll('p')].map((p) => p.offsetTop + p.offsetHeight)) + BAND_FOOT) / H;
      if (need > BAND_MAX) act2.classList.toggle('panned', panned = false);
      else if (need > bandH) {
        bandH = need; band = Math.min(band, 0.985 - bandH);
        root.style.setProperty('--band-h', bandH.toFixed(4)); root.style.setProperty('--band-top', band.toFixed(4));
      }
    }
    if (panned) {
      act2.style.setProperty('--run', Math.round(H * (PAN_FROM + 0.95) + (track.scrollWidth - W * 0.1) / TUNE.panPerScroll) + 'px');
    }
    const top = (e) => e.getBoundingClientRect().top + scrollY;
    const y1 = top(act1), y2 = top(turn), y3 = top(act2), y4 = top(finale), y5 = y4 + finale.offsetHeight;
    const line = $('cover-band').getBoundingClientRect(), box = slip.getBoundingClientRect();
    // every note in Volume 1 hangs on its own tall strip of bare stock, longer than the text at both ends
    const trunks = [...act1.querySelectorAll('.note')].map((e) => { const r = e.getBoundingClientRect(), t = r.top + scrollY; return [r.left, t - H * AIR[0], r.right, t + r.height + H * AIR[1]]; });
    const g = phone ? 6 : 10;
    const wide = Math.max(W, H * 1.55);
    const notes = [...track.children].map((n) => { const p = n.querySelector('p:last-of-type'); return { p, top: top(n), x: n.offsetLeft, w: n.offsetWidth, pw: p.offsetWidth, pad: parseFloat(getComputedStyle(n).paddingLeft) }; });
    V = { W, H, phone, stack, wide, g, y1, y2, y3, y4, y5, turnLen: turn.offsetHeight - H, trunks, notes, trackW: track.scrollWidth,
      panned, band, bandH, slip: [box.width, box.height], tight: phone || (H - box.height) / 2 < 44,      // tight: no room for the mark beside the open slip
      line: [line.left, line.top + scrollY, line.right, line.bottom + scrollY] };
    V.keys = keyframes(V);
    const sh = canvas.parentNode.clientHeight;
    V.sheetH = Math.max(sh, probe);
    if (press) press.resize(W, V.sheetH, devicePixelRatio || 1);
    dirty = true;
    V.marks = landmarks(V);
    if (was && was.some((y, i) => Math.abs(y - V.marks[i]) > 0.5)) { lastY = carry(was, V.marks, shown === null ? scrollY : lastY); go(lastY); if (shown !== null) shown = lastY; away = null; }
  }

  /* Where everything stands at each stop. Between stops every value eases over. */
  function keyframes(v) {
    const { W, H, phone, stack, y1, y2, y3, y4, y5, g } = v;
    const coverX = stack ? 0.5 : 0.462, word = phone ? W * coverX - g - 12 : stack ? W * 0.36 : Math.min(W * 0.27, H * 0.5);
    const base = { word, topK: -0.035, floorK: stack ? (v.line[1] - H * 0.075) / H : 0.925, topB: phone ? 0.115 : 0.125, floorB: (v.line[1] - 5) / H, na: phone ? -0.1 : 0.055, nb: 1.1, margin: phone ? 14 : W * 0.024 };
    const at = (y, o) => ({ y, ...base, px: 0.5, py: 0.5, hz: 0.6, ky: 0, kx: 0, by: 0, bx: 0, ...o });
    const far = W / H * 1.06, wide = v.wide / H;      // sideways shifts are in view heights
    const tall = { px: phone ? 0.865 : stack ? 0.8 : 0.735, py: 0.5, hz: 0.6, na: phone ? -0.02 : 0.02, nb: phone ? 0.74 : 0.655 };
    const lowHz = Math.min(phone ? 0.40 : 0.44, v.panned ? v.band - 0.03 : 1), low = { px: 0.5, py: Math.min(phone ? 0.25 : 0.265, lowHz - 0.14), hz: lowHz };
    const level = { px: 0.5, py: phone ? 0.44 : 0.47, hz: phone ? 0.60 : 0.63 };
    const turned = { floorB: 0.965, topK: -0.02, hz: 0.6, na: 0.012, nb: 0.985 };
    return [
      at(0, { px: coverX }),
      at(H * 0.92, { ...tall, ky: -1.05, bx: -0.9 }),
      at(H * 0.93, { ...tall, ky: 1.1, bx: far }),
      at(Math.max(H, y2 - H * 0.85), { ...tall, ky: 1.1, bx: far }),
      at(y2, { ...turned, hz: 0.6 }),
      at(y3 - H, { ...turned, ...level }),
      at(y3 - H * 0.02, { ...turned, ...low, kx: -wide * 1.05, bx: -wide * 1.05 }),
      at(y3, { ...turned, ...low, kx: wide * 1.05, bx: wide * 1.05 }),
      at(y4 - H * 0.95, { ...turned, ...low, kx: wide * 1.05, bx: wide * 1.05 }),
      at(y4 + H * 0.05, { ...turned, ...level, py: phone ? 0.42 : 0.455 }),
      at(y5 - H, { ...turned, ...level, py: phone ? 0.42 : 0.455, kx: -(v.wide - W) / H, bx: -(v.wide - W) / H }),
    ];
  }
  /* Less motion: the picture holds still and changes only between sections, like slides. */
  function stillAt(y) {
    const { H, y2, y3, y4, keys } = V, pick = y < H * 0.5 ? 0 : y < y2 - H * 0.45 ? 2 : y < y3 - H * 0.55 ? 4 : y < y4 - H * 0.6 ? 7 : 9;
    const s = { ...keys[pick], deg: [0, 0, 0, 0, 45, 45, 45, 90, 90, 90][pick], climb: pick * 260, pan: pick * 180, still: pick };
    if (manual !== null) {
      s.deg = manual;
      if (!pick) for (const n of ['px', 'py', 'topK', 'floorK', 'topB', 'floorB', 'na', 'nb']) s[n] = mix(s[n], keys[4][n], ease(0, 12, manual));
    }
    return s;
  }
  function stateAt(y) {
    if (calmNow) return stillAt(y);
    const k = V.keys; let i = 1; while (i < k.length - 1 && y > k[i].y) i++;
    const a = k[i - 1], b = k[i], raw = clamp((y - a.y) / Math.max(1, b.y - a.y), 0, 1), t = raw * raw * (3 - 2 * raw), s = {};
    for (const n in a) s[n] = mix(a[n], b[n], n === 'ky' || n === 'bx' || n === 'kx' ? raw : t);
    s.deg = TURN.angle((y - V.y2) / V.turnLen);
    // travel: the forest falls past while upright, the lake slides past while level, neither ever stops
    const { y1, y2, y3, H } = V, down = Math.min(y, y2), over = clamp(y - y2, 0, y3 - H - y2), along = Math.max(0, y - (y3 - H));
    s.climb = down * 0.86 + over * 0.30 + along * 0.05;
    s.pan = down * 0.16 + over * 0.34 + along * TUNE.panPerScroll;
    return s;
  }

  // --- per frame ---------------------------------------------------------------------------
  const boxes = { boxes: new Float32Array(32), weights: new Float32Array(16) }, strips = new Float32Array(32), bands = new Float32Array(8);
  const OFF = [-9e3, -9e3, -8e3, -8e3];
  let shown = null, lastY = 0, mis = [...TUNE.restMis], misV = [0, 0], fall = 0, clock = 0, last = 0, away = null, climbBase = 0, panBase = 0, curtain = 0;
  let slow = 0, hush = 1, grip = null;
  let nowDeg = 0, pivot = [0, 0], houseStart = 0, manual = null;      // manual: the angle set by hand when motion is reduced

  function frame(t) {
    requestAnimationFrame(frame);
    const real = Math.min(0.4, (t - last) / 1000 || 0.016), dt = Math.min(0.033, real); last = t;
    if (document.hidden || !V) return;
    if (snowOn) clock += dt;
    const y = scrollY;
    if (shown === null) shown = y;
    const before = shown; lastY = y;
    if (calmNow && Math.abs(y - before) > 2) manual = null;
    shown += (y - shown) * (calmNow ? 1 : 1 - Math.exp(-real / TUNE.follow));
    if (Math.abs(y - shown) < 0.05) shown = y;
    const speed = (shown - before) / dt;
    if (!snowOn && shown === before && !dirty && !away && hush === 1 && Math.abs(misV[0]) < 0.01) { tick(); return; }
    dirty = false;

    slow = real > 0.028 && real < 0.2 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 45 && press) { slow = 0; if (press.ease()) press.resize(V.W, V.sheetH, devicePixelRatio || 1); }

    let s = stateAt(shown);
    s.climb += climbBase; s.pan += panBase + (V.phone ? TUNE.phonePan : 0);
    if (away) {                                        // after a teleport: ease from the picture you had
      away.t += dt / TUNE.glide; const k = ease(0, 1, away.t);
      for (const n in s) if (n !== 'deg' && n !== 'climb' && n !== 'pan') s[n] = mix(away.s[n], s[n], k);
      if (away.t >= 1) away = null;
    }
    const { W, H } = V, foot = (V.y5 - y) / H, whole = s.still === 9 ? 1 : ease(0, 0.42, 1 - foot);      // 1: both words fit the page
    if (whole > 0) { s.kx *= 1 - whole; s.bx *= 1 - whole; }
    if (foot < 1) {                                    // the colophon pushes the floor up; seam and letters make room
      const f = Math.max(foot, 0.3);
      s.floorB = Math.min(s.floorB, f - 0.022); s.py = Math.min(s.py, f * 0.47); s.hz = Math.min(s.hz, s.py + (f - s.py) * 0.38);
    }
    nowDeg = s.deg; pivot = [s.px * W, s.py * H];
    const theta = s.deg * RAD;

    // the rust plate lags behind the indigo one and settles back
    const push = clamp(speed * TUNE.slipMis, -TUNE.maxMis, TUNE.maxMis), up = Math.cos(theta), side = Math.sin(theta);
    const want = calmNow ? TUNE.restMis : [TUNE.restMis[0] - push * side, TUNE.restMis[1] - push * up];
    for (const i of [0, 1]) { misV[i] += ((want[i] - mis[i]) * 260 - misV[i] * 17) * dt; mis[i] += misV[i] * dt; }
    fall += (Math.min(Math.abs(speed) / 1500, 1.6) - fall) * Math.min(1, dt * 9);

    window.layoutLetters({ w: W, h: H, wide: mix(V.wide, W, whole) }, { x: pivot[0], y: pivot[1], theta },
      { word: s.word, gap: V.g, topK: s.topK * H, floorK: s.floorK * H, topB: s.topB * H, floorB: s.floorB * H, margin: s.margin },
      { kx: s.kx * H, ky: s.ky * H, bx: s.bx * H, by: s.by * H }, boxes);

    // bare stock: the cover column and its line, then the trunks, all in page coordinates
    curtain = Math.max(0, curtain - dt / 0.22);
    const put = (arr, i, r) => arr.set(r, i * 4), rel = (r) => [r[0], r[1] - y, r[2], r[3] - y];
    const line = curtain ? [mix(W, V.line[0], curtain * curtain), V.line[1], V.line[2], V.line[3]] : rel(V.line);   // on a teleport the band draws back to the edge
    const byHand = calmNow && manual > 1;                // turned by hand in place: the cover text makes way
    if (byHand) line.fill(-9e3);
    root.classList.toggle('turned', !!byHand);
    put(strips, 0, V.stack ? line : OFF);
    for (let i = 0; i < 7; i++) put(strips, i + 1, V.trunks[i] ? rel(V.trunks[i]) : OFF);
    put(bands, 0, [line[0], line[1], W + 99, line[3]]);
    if (!V.stack && y < H) $('cover-band').style.clipPath = `inset(0 0 0 ${Math.max(0, pivot[0] + V.g - V.line[0]).toFixed(1)}px)`;

    let tx = OFF[0];
    if (V.panned) {
      tx = (V.y3 + H * PAN_FROM - shown) * TUNE.panPerScroll;
      track.style.transform = `translate3d(${tx.toFixed(1)}px,0,0)`;
      for (const n of V.notes) {                       // the text waits while its long title goes by
        const hold = clamp(-(tx + n.x), 0, Math.max(0, n.w - n.pw - n.pad * 2));
        if (n.hold !== hold) { n.hold = hold; n.p.style.transform = `translate3d(${hold.toFixed(1)}px,0,0)`; }
      }
      const bt = (y < V.y3 ? V.y3 - y : Math.min(0, V.y4 - y - H)) + V.band * H;            // where the sticky view stands
      put(bands, 1, tx < W && tx + V.trackW > 0 ? [tx, bt, tx + V.trackW, bt + V.bandH * H] : OFF);
    } else put(bands, 1, OFF);

    hush = grip && grip.moved ? Math.max(0, hush - dt / 0.12) : Math.min(1, hush + dt / 0.5);      // shut while the seam is in your hand
    turnings(s);
    if (press) press.draw({ time: clock, theta, pivot, climb: s.climb, pan: s.pan, horizon: s.hz * H, mis, fall, near: [s.na * W, s.nb * W], trunk: V.phone ? 0.62 : 1, dial, pitch: V.phone ? 3.4 : 4, letters: boxes, strips, bands });
    else flat(theta);
    tick();
  }

  function flat(theta) {
    const n = [Math.cos(theta), Math.sin(theta)], d = [Math.sin(theta), -Math.cos(theta)], R = 4000, [x, y] = pivot;
    const pt = (a, b) => `${(x + d[0] * a - n[0] * b).toFixed(1)}px ${(y + d[1] * a - n[1] * b).toFixed(1)}px`;
    canvas.parentNode.style.setProperty('--forest', `polygon(${pt(R, 0)},${pt(R, R)},${pt(-R, R)},${pt(-R, 0)})`);
  }

  // --- the handle, the dial, the slip, the clock --------------------------------------------------
  const dial = [0, 0, 0], tag = $('hand-tag'), SLOT = [0.385, 0.43, 0.57, 0.615];      // when the slip opens and shuts, along the turn
  let tagText = '';
  const minutes = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  function turnings(s) {
    const { W, H, phone } = V, sin = Math.sin(nowDeg * RAD), cos = Math.cos(nowDeg * RAD), p = (shown - V.y2) / V.turnLen;
    const open = calmNow ? 1 : hush * ease(SLOT[0], SLOT[1], p) * (1 - ease(SLOT[2], SLOT[3], p)), [bw, bh] = V.slip;

    // the intermission is a slot that opens in the seam itself, square to it
    if (open > 0) {
      const top = (H - bh) / 2 + (scrollY < V.y2 ? V.y2 - scrollY : Math.min(0, V.y3 - H - scrollY)), cx = pivot[0] - (W - bw) / 2, cy = pivot[1] - top, far = bw + bh, half = open * (bw * Math.abs(cos) + bh * Math.abs(sin)) * 0.56;
      const pt = (a, b) => `${(cx + sin * a + cos * b).toFixed(1)}px ${(cy - cos * a + sin * b).toFixed(1)}px`;
      slip.style.setProperty('--slot', open === 1 ? 'none' : `polygon(${pt(far, half)},${pt(far, -half)},${pt(-far, -half)},${pt(-far, half)})`);
    } else slip.style.setProperty('--slot', 'inset(50%)');
    slip.style.pointerEvents = open > 0.5 && !grip ? 'auto' : 'none';
    hand.classList.toggle('aside', open > 0.02 && !grip);      // the seam runs under the slip: no grabbing it through the page

    // the register mark rides the seam and steps outside the slip when it opens
    const base = phone ? mix(H * 0.43, W * 0.34, ease(12, 70, nowDeg)) : H * 0.437;
    const exit = Math.min(bw / 2 / Math.max(sin, 1e-3), bh / 2 / Math.max(cos, 1e-3)) + 40;
    const edge = Math.min((pivot[1] - 38) / Math.max(cos, 1e-3), (W - 38 - pivot[0]) / Math.max(sin, 1e-3));      // never off the page
    const reach = Math.min(edge, mix(base, Math.max(base, exit), calmNow && !(shown > V.y2 - H * 0.45 && shown < V.y3 - H * 0.55) ? 0 : ease(0, 1, open))), hx = pivot[0] + sin * reach, hy = pivot[1] - cos * reach;
    hand.style.transform = `translate3d(${hx.toFixed(2)}px,${hy.toFixed(2)}px,0)`;
    hand.style.setProperty('--turn', nowDeg.toFixed(2) + 'deg');
    hand.style.setProperty('--mx', mis[0].toFixed(1) + 'px'); hand.style.setProperty('--my', mis[1].toFixed(1) + 'px');
    const inNotes = (calmNow && shown > H * 0.5 && shown < V.y2 - H * 0.45) || (!V.panned && shown > V.y3 - H * 0.55 && shown < V.y4 - H * 0.6);
    hand.classList.toggle('stowed', (V.tight && open > 0.4 && p > 0 && p < 1) || inNotes || hy > V.y5 - scrollY - 30);      // out of sight, still in reach of the keyboard
    const text = nowDeg > 0.3 && nowDeg < 89.7 ? minutes(nowDeg / 90 * TUNE.intermission) : shown < H * 0.5 ? 'Turn the seam' : '';
    if (text !== tagText) { tagText = text; tag.textContent = text; tag.hidden = !text; }
    tag.classList.toggle('flip', hx > W - (nowDeg > 0.3 ? 110 : 160));
    if (open > 0) slip.style.setProperty('--wdth', mix(50, 150, nowDeg / 90).toFixed(1));

    // the dial: a quarter of a clock face, fifteen minutes, with the house hand on real time
    const near = calmNow ? +(nowDeg > 0.5 && nowDeg < 89.5) : ease(V.y2 - H * 0.5, V.y2, shown) * (1 - ease(V.y3 - H, V.y3 - H * 0.6, shown));
    if (near > 0 && !houseStart) houseStart = performance.now();
    dial[0] = phone ? W * 0.40 : H * 0.462; dial[1] = near;
    dial[2] = houseStart ? clamp((performance.now() - houseStart) / 1000 / TUNE.intermission, 0, 1) * 90 * RAD : 0;
  }

  let lastSec = -1;
  function tick() {
    if (!houseStart) return;
    const gone = (performance.now() - houseStart) / 1000, left = Math.max(0, Math.ceil(TUNE.intermission - gone));
    if (left === lastSec) return; lastSec = left;
    $('clock').textContent = minutes(left);
    const you = Math.floor(nowDeg / 6), min = Math.floor(gone / 60);
    $('pace').textContent = left === 0 ? 'You sat through all of it. The house is impressed.'
      : you > min + 1 ? `By the seam you are at minute ${you}. The house is at minute ${min}. Nobody has to wait for it.` : 'Nobody has to wait for it.';
  }

  let said = '';
  function announce() {
    const d = Math.round(nowDeg), m = Math.round(d / 6);
    const text = d <= 1 ? 'Upright. Volume 1.' : d >= 89 ? 'Level. Volume 2.' : `${d} degrees, minute ${m} of 15.`;
    if (text !== said) { said = text; hand.setAttribute('aria-valuenow', d); hand.setAttribute('aria-valuetext', text); }
  }
  setInterval(announce, 250);

  // --- turning it by hand -----------------------------------------------------------------------
  const yFor = (deg) => V.y2 + TURN.progress(clamp(deg, 0, 90)) * V.turnLen;
  const go = (y) => scrollTo({ top: y, behavior: 'instant' });
  /* Outside the turn the seam is already at 0 or 90, so jumping to that end of the turn changes nothing
     you can see. The worlds keep their place; only the frame eases across. */
  function enterTurn() {
    if (shown >= V.y2 - 1 && shown <= V.y3 - V.H + 1) return;
    const s0 = stateAt(shown), end = shown < V.y2 ? V.y2 : V.y3 - V.H, s1 = stateAt(end);
    if (scrollY < V.y1 * 0.6) curtain = 1;
    climbBase += s0.climb - s1.climb; panBase += s0.pan - s1.pan;
    away = { t: 0, s: s0 }; shown = end; go(end);
  }
  function turnTo(deg) { window.KBCinema?.cue('turn', false); if (calmNow) { manual = deg; dirty = true; return; } enterTurn(); go(yFor(deg)); dirty = true; }

  const pointerDeg = (e) => Math.atan2(e.clientX - pivot[0], -(e.clientY - pivot[1])) / RAD;
  hand.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault(); hand.focus({ preventScroll: true }); hand.setPointerCapture(e.pointerId);
    grip = { id: e.pointerId, off: pointerDeg(e) - nowDeg, from: scrollY, deg: nowDeg, v: 0, t: e.timeStamp, moved: false };
    root.classList.add('turning');
  });
  hand.addEventListener('pointermove', (e) => {
    if (!grip || e.pointerId !== grip.id) return;
    let d = pointerDeg(e) - grip.off; d = ((d + 540) % 360) - 180;
    if (!grip.moved && Math.abs(d - grip.deg) < 0.6) return;
    if (!grip.moved) { grip.moved = true; if (!calmNow) enterTurn(); }
    d = clamp(d, 0, 90);
    const dt = Math.max(1, e.timeStamp - grip.t); grip.v = mix(grip.v, (d - grip.deg) / dt, 0.5); grip.t = e.timeStamp; grip.deg = d;
    if (calmNow) { manual = d; dirty = true; } else go(yFor(d));
  });
  const letGo = (e) => {
    if (!grip || e.pointerId !== grip.id) return;
    const g = grip; grip = null; root.classList.remove('turning');
    if (!g.moved) return; window.KBCinema?.cue('turn', false);
    const aim = clamp(g.deg + clamp(g.v, -0.35, 0.35) * 110, 0, 90);
    settle(g.deg, aim < TUNE.snapDeg ? 0 : aim > 90 - TUNE.snapDeg ? 90 : aim);
  };
  hand.addEventListener('pointerup', letGo); hand.addEventListener('pointercancel', letGo);

  // the seam has weight: it runs on a little and comes to rest
  function settle(from, to) {
    if (calmNow) { manual = to; dirty = true; return; }
    if (Math.abs(to - from) < 0.2) { go(yFor(to)); return; }
    const t0 = performance.now(), len = 260 + Math.abs(to - from) * 9;
    let stop = false; const quit = () => { stop = true; };
    addEventListener('wheel', quit, { once: true, passive: true }); addEventListener('touchstart', quit, { once: true, passive: true }); addEventListener('keydown', quit, { once: true });
    (function step() {
      if (stop || grip) return;
      const k = clamp((performance.now() - t0) / len, 0, 1);
      go(yFor(mix(from, to, 1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(step);
    })();
  }
  hand.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 6, ArrowDown: 6, ArrowLeft: -6, ArrowUp: -6, PageDown: 30, PageUp: -30 }[e.key];
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? 90 : step ? clamp(Math.round((nowDeg + step) / 6) * 6, 0, 90) : null;
    if (to === null) return;
    e.preventDefault(); turnTo(to);
  });

  // someone tabbing into the booth from elsewhere is taken to the intermission; coming back to the window is not tabbing
  let asleep = false;
  addEventListener('blur', () => { asleep = true; }); addEventListener('focus', () => setTimeout(() => { asleep = false; }));
  slip.addEventListener('focusin', () => { if (asleep) return; const p = (scrollY - V.y2) / V.turnLen; if (calmNow || (p >= SLOT[1] && p <= SLOT[2])) return; go(yFor(45)); });

  // --- house rules --------------------------------------------------------------------------------
  const still = $('still');
  function hold(on) { snowOn = !on; still.textContent = on ? 'Let it snow' : 'Hold the snow'; dirty = true; }
  still.addEventListener('click', () => hold(snowOn));
  if (calmNow) hold(true);
  calm.addEventListener('change', () => { calmNow = calm.matches; manual = null; hold(calmNow); measure(); });
  addEventListener('resize', measure);

  measure();
  requestAnimationFrame(frame);
  document.fonts.ready.then(measure);
  try { press = await window.createPress(canvas, window.SEAM_PLATES); } catch (err) { console.info('The Seam: no press, using flat plates.', err); }
  if (press) {
    canvas.addEventListener('webglcontextlost', () => { press = null; root.classList.remove('printed'); root.classList.add('no-press'); measure(); });
    measure();
    mis = calmNow ? [...TUNE.restMis] : [26, -15];      // the second plate comes down off register and settles
    root.classList.add('printed'); window.SEAM_PLATES = null;
  } else { root.classList.add('no-press'); measure(); }
  dirty = true;
})();
