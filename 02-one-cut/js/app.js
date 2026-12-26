(function (root) {
  'use strict';
  const { geo, motion, picture } = root.OneCut;

  const TAP = 7;               // px of travel below which a press is a tap, not a stroke
  const TAP_FORGET = 7000;     // ms a first tapped point waits for its second
  const TRAIL = 130;           // ms of pointer path that stays visible while hovering
  const TEXT_MARGIN = 22;      // px a drag may leave a paragraph before it stops being a selection
  const COMMAND_GAP = 380;     // ms between cuts made by key or button, so a double press is one cut
  const SLASH_FADE = 260;
  const REDUCED_HOLD = 1100;   // ms the drawn line stays on the sheet when motion is reduced
  const SCREEN_PICTURE = 1600, PRINT_SIZE = 2400; // px, long side of the picture shown first and of the file
  const PRINT_DELAY = 2600;    // ms: the large picture waits until the paper has landed
  const AIM = { turn: 4, move: 0.035 };

  /* The cut each sheet asks for, in sheet units. Together they also make our own version of the last sheet. */
  const DEFAULTS = {
    wide: [null, [1, 0.06, 0, 0.62], [0.60, 0, 0.34, 1], [0, 0.97, 1, 0.42], [0.52, 1, 1, 0.34], [0, 0.72, 1, 0.24]],
    tall: [null, [0, 0.12, 1, 0.50], [0.84, 0, 0.20, 1], [0, 0.60, 1, 0.90], [0.10, 1, 1, 0.60], [0, 0.72, 1, 0.40]]
  };
  const MARGIN = ['#c9c8c3', '#a92a11', '#3d3836', '#c9c8c3', '#a92a11', '#3d3836']; // unlit cut edge, by paper
  const after = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (id) => document.getElementById(id);

  const stage = $('stage'), slug = $('slug'), say = $('say');
  const sheets = [...stage.querySelectorAll('.sheet')];
  const links = [...slug.querySelectorAll('.index a')];
  const cutButton = $('cut'), backButton = $('back');
  const YOURS = sheets.length - 1;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  const state = {
    at: 0,
    cuts: Array(YOURS + 1).fill(null),  // stored cut per sheet, null while the sheet is whole
    drawn: Array(YOURS + 1).fill(false),
    path: [],                           // sheets cut, in order: what "put it back" undoes
    before: null,                       // the finished run a cut on the last sheet cleared
    aim: null, dot: null, stroke: null, falls: [], lastCommand: 0, picture: null
  };

  const falls = Object.assign(document.createElement('div'), { className: 'falls' });
  falls.setAttribute('aria-hidden', 'true');
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'ink'); svg.setAttribute('aria-hidden', 'true');
  const shape = (cls, parent = svg) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', cls); parent.append(p); return p; };
  const trailPath = shape('trail'), litPath = shape('lit'), linePath = shape('line');
  const tip = Object.assign(document.createElement('p'), { className: 'tip' });
  tip.setAttribute('aria-hidden', 'true');
  document.body.append(falls, svg, tip);

  const size = () => ({ W: stage.clientWidth, H: stage.clientHeight });
  const cssNumber = (el, name) => parseFloat(getComputedStyle(el).getPropertyValue(name));

  /* The first sheet's default cut finishes the nick already in the paper, wherever the CSS put it. */
  function defaultCut(i) {
    const { W, H } = size(), set = DEFAULTS[W >= H ? 'wide' : 'tall'][i];
    if (set) return geo.straight(...set);
    const y0 = cssNumber(sheets[0], '--nick-y0') / 100, y1 = cssNumber(sheets[0], '--nick-y1') / 100, x = cssNumber(sheets[0], '--nick-x') / 100;
    const mouth = cssNumber(sheets[0], '--nick-w') / 200;
    return geo.straight(0, y0 + mouth, 1, y0 + mouth + (y1 - y0 - mouth) / x);
  }

  // ---- what is on the table ----------------------------------------------------------------------

  /* arriving: the sheet was uncovered by a cut, so it may act out its subject once (see the CSS). */
  function show(i, announce, arriving = false) {
    state.at = i;
    sheets.forEach((s, k) => {
      const on = k === i, under = k === i + 1;
      s.classList.toggle('is-live', on);
      s.classList.toggle('is-under', under);
      s.classList.toggle('is-arriving', on && arriving);
      s.inert = !on;
    });
    const paper = sheets[i].className.match(/paper-\w/)[0];
    slug.className = 'slug ' + paper;
    svg.setAttribute('class', 'ink on-' + sheets[i].id);
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(sheets[i]).backgroundColor;
    const { W, H } = size();
    links.forEach((a, k) => {
      const li = a.parentNode, cut = state.cuts[k];
      li.classList.toggle('is-cut', !!cut);
      if (cut) li.style.setProperty('--turn', -geo.angle(cut, W, H) + 'deg');
      if (k === i) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
    });
    backButton.disabled = !state.path.length && !state.before;
    cutButton.querySelector('.long').textContent = i === YOURS ? 'Cut to start again' : 'Cut it';
    cutButton.querySelector('.short').textContent = i === YOURS ? 'Again' : 'Cut';
    clearMarks();
    if (announce) say.textContent = `${announce} Sheet ${i + 1} of ${sheets.length}: ${sheets[i].querySelector('h1 .vh, h2').textContent}`;
  }

  /* A sheet that was cut and put back keeps a faint seam. */
  function seam(i) {
    sheets[i].querySelector(':scope > .seam')?.remove();
    const cut = state.cuts[i];
    if (!cut) return;
    const { W, H } = size();
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('class', 'seam'); s.setAttribute('aria-hidden', 'true');
    shape('', s).setAttribute('d', geo.path(geo.extend(cut, W, H).line));
    sheets[i].append(s);
  }

  // ---- paper -------------------------------------------------------------------------------------

  function regionsOf(sheet, W, H) {
    const parts = [...sheet.querySelectorAll('[data-region]')];
    return parts.length ? parts.map((p) => ({ x: p.offsetLeft, y: p.offsetTop, w: p.offsetWidth, h: p.offsetHeight })) : [{ x: 0, y: 0, w: W, h: H }];
  }

  function copyOf(i) {
    const sheet = sheets[i].cloneNode(true), nav = slug.cloneNode(true);
    // Cloning leaves a canvas blank, and the picture is one until its file has been printed.
    const canvases = sheet.querySelectorAll('canvas');
    sheets[i].querySelectorAll('canvas').forEach((c, k) => canvases[k].getContext('2d').drawImage(c, 0, 0));
    sheet.className = sheets[i].className.replace(/is-\w+/g, '') + ' is-copy is-cut';
    nav.className = 'slug is-copy ' + sheets[i].className.match(/paper-\w/)[0];
    for (const root of [sheet, nav]) {
      root.inert = true;
      for (const el of [root, ...root.querySelectorAll('*')]) for (const a of ['id', 'aria-labelledby', 'aria-describedby', 'aria-live', 'role', 'href']) el.removeAttribute(a);
    }
    return [sheet, nav];
  }

  /* The box a piece needs. Layers no bigger than their paper are what keeps four of them cheap to move. */
  function boxOf(poly, pad) {
    const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
    const x = Math.floor(Math.min(...xs)) - pad, y = Math.floor(Math.min(...ys)) - pad;
    return { x, y, w: Math.ceil(Math.max(...xs)) + pad - x, h: Math.ceil(Math.max(...ys)) + pad - y };
  }
  function place(el, box, c) {
    el.style.cssText = `left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px;transform-origin:${c.x - box.x}px ${c.y - box.y}px`;
    return el;
  }

  /* Shadows are drawn small and scaled up: soft anyway, and nearly free to move. */
  function shadow({ poly, c }, blur, shrink) {
    const box = boxOf(poly, Math.ceil(blur * 2.5)), el = document.createElement('canvas'), x = el.getContext('2d'), far = 10000;
    el.width = Math.ceil(box.w / shrink); el.height = Math.ceil(box.h / shrink); el.className = 'shadow';
    x.shadowColor = '#000'; x.shadowBlur = blur * 2 / shrink; x.shadowOffsetX = far;
    x.translate(-box.x / shrink - far, -box.y / shrink); x.scale(1 / shrink, 1 / shrink);
    x.beginPath(); poly.forEach((p, k) => (k ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y))); x.closePath(); x.fill();
    return place(el, box, c);
  }

  function build(i, cut) {
    const { W, H } = size(), made = geo.pieces(cut, W, H, regionsOf(sheets[i], W, H));
    const group = Object.assign(document.createElement('div'), { className: 'fall' });
    const u = Math.max(0.75, Math.min(W, H) / 900);
    for (const p of made.pieces) {
      const box = boxOf(p.poly, 0);
      p.soft = shadow(p, 24 * u, 8); p.contact = shadow(p, 5 * u, 3);
      p.el = place(Object.assign(document.createElement('div'), { className: 'piece' }), box, p.c);
      const clip = Object.assign(document.createElement('div'), { className: 'clip' });
      clip.style.cssText = `left:${-box.x}px;top:${-box.y}px;width:${W}px;height:${H}px`;
      clip.style.clipPath = geo.polygon(p.poly);
      const edge = document.createElementNS(NS, 'svg');
      edge.setAttribute('class', 'edge');
      const e = shape('', edge);
      e.setAttribute('d', geo.path(made.line));
      e.style.stroke = p.side === 'under' ? '#fff' : MARGIN[i];
      clip.append(...copyOf(i), edge);
      p.el.append(clip);
    }
    for (const k of ['soft', 'contact', 'el']) for (const p of made.pieces) group.append(p[k]);
    const slash = document.createElementNS(NS, 'svg');
    slash.setAttribute('class', 'slash on-' + sheets[i].id);
    for (const cls of ['line', 'lit']) shape(cls, slash).setAttribute('d', geo.path(made.line));
    group.append(slash);
    made.slash = slash;
    return { ...made, group, W, H };
  }

  function drop(i, cut) {
    const set = build(i, cut);
    falls.prepend(set.group);
    const anims = motion.play(set.pieces, set, set.W, set.H, false);
    // The line is there for exactly as long as the stillness, then the gap itself takes over.
    anims.push(set.slash.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SLASH_FADE, delay: motion.T.HOLD, fill: 'both' }));
    abandon();
    const fall = { group: set.group, anims, done: false };
    state.falls.push(fall);
    Promise.all(anims.map((a) => a.finished)).then(() => end(fall), () => {});
    return fall;
  }

  function end(fall) {
    if (fall.done) return;
    fall.done = true;
    fall.group.remove();
    fall.anims.forEach((a) => a.cancel());
    state.falls = state.falls.filter((f) => f !== fall);
  }
  const settle = () => state.falls.slice().forEach((f) => { end(f); f.then?.(); });

  // ---- cutting -----------------------------------------------------------------------------------

  function cutSheet(cut, by, next) {
    window.KBCinema?.cue('slice');
    settleRestores();
    const i = state.at;
    state.before = null;
    if (i === YOURS) return startAgain(cut);
    state.cuts[i] = cut; state.drawn[i] = by === 'hand';
    state.path.push(i);
    const to = next ?? i + 1;
    seam(i);
    if (calm.matches) return swapStill(i, cut, to);
    drop(i, cut);
    show(to, 'Cut.', true);
    if (to === YOURS) setTimeout(makePicture, 40);
  }

  function startAgain(cut) {
    const run = { cuts: state.cuts.slice(), drawn: state.drawn.slice(), path: state.path.slice(), cut };
    const clear = () => {
      state.cuts.fill(null); state.drawn.fill(false); state.path = [];
      sheets.forEach((_, k) => seam(k));
      state.before = run;
    };
    if (calm.matches) return swapStill(YOURS, cut, 0, clear);
    drop(YOURS, cut); clear(); show(0, 'Cut. A new stack.');
  }

  /* Reduced motion: the line is drawn, the sheet waits with it, then the next sheet is simply there. */
  function swapStill(i, cut, to, then) {
    const { W, H } = size(), line = geo.path(geo.extend(cut, W, H).line);
    sheets[i].classList.add('is-cut');
    linePath.setAttribute('d', line); litPath.setAttribute('d', line);
    state.busy = true;
    setTimeout(() => {
      state.busy = false;
      sheets[i].classList.remove('is-cut');
      linePath.setAttribute('d', ''); litPath.setAttribute('d', '');
      then?.();
      show(to, 'Cut.');
      if (to === YOURS) makePicture();
    }, REDUCED_HOLD);
  }

  function restore(i) {
    settle();
    clearMarks();
    let run = null;
    if (i === undefined) {
      if (state.path.length) i = state.path.pop();
      else if (state.before) { run = state.before; i = YOURS; } else return;
    } else state.path = state.path.filter((k) => k < i);
    if (run) { state.cuts = run.cuts; state.drawn = run.drawn; state.path = run.path; state.before = null; sheets.forEach((_, k) => k < YOURS && seam(k)); }
    const cut = run ? run.cut : state.cuts[i] || defaultCut(i);
    for (let k = i; k <= YOURS; k++) if (!run) state.cuts[k] = null;
    const arrive = () => { show(i, 'Put back.'); if (i === YOURS) makePicture(); };
    if (!cut || calm.matches) return arrive();
    const set = build(i, cut);
    set.slash.remove();
    falls.append(set.group);
    const anims = motion.play(set.pieces, set, set.W, set.H, true);
    const fall = { group: set.group, anims, done: false, restoring: true, then: arrive };
    state.falls.push(fall);
    Promise.all(anims.map((a) => a.finished)).then(() => { if (!fall.done) { end(fall); arrive(); } }, () => {});
  }
  const settleRestores = () => state.falls.filter((f) => f.restoring).forEach((f) => { end(f); f.then(); });

  function goTo(i) {
    if (i === state.at) return;
    if (i > state.at) cutSheet(defaultCut(state.at), 'default', i); else restore(i);
  }

  function command(fn) {
    if (state.busy || performance.now() - state.lastCommand < COMMAND_GAP) return;
    state.lastCommand = performance.now();
    settleRestores();                   // a command means the sheet that is coming back, not the one under it
    fn();
  }
  const cutByKey = () => command(() => {
    const aim = state.aim; state.aim = null;
    cutSheet(aim ? aimed(aim) : defaultCut(state.at), aim ? 'hand' : 'default');
  });

  // ---- the hand ----------------------------------------------------------------------------------

  const local = (e) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  function drawStroke() {
    const s = state.stroke, { W, H } = size();
    s.fit = geo.fit(s.points, W, H);
    const d = s.fit ? geo.path(s.fit) : '';
    linePath.setAttribute('d', d); litPath.setAttribute('d', d);
  }

  function clearMarks() {
    state.dot = null; state.aim = null;
    clearTimeout(state.dotTimer);
    tip.classList.remove('is-on');
    if (!state.stroke && !state.falls.length) { linePath.setAttribute('d', ''); litPath.setAttribute('d', ''); }
  }

  function begin(e, points) {
    state.stroke = { id: e.pointerId, points, fit: null, selecting: false };
    document.documentElement.classList.add('is-cutting');
    getSelection()?.removeAllRanges();
    try { stage.setPointerCapture(e.pointerId); } catch {}
    trail.length = 0; trailPath.setAttribute('d', '');
  }

  stage.addEventListener('pointerdown', (e) => {
    if (state.stroke) { if (e.pointerId !== state.stroke.id) abandon(); return; }
    if (state.busy || e.button || e.target.closest('a,button')) return;
    settleRestores();
    const p = local(e), words = e.pointerType === 'mouse' && e.target.closest('.text');
    if (words) { state.stroke = { id: e.pointerId, points: [p], selecting: words.getBoundingClientRect() }; return; }
    begin(e, [p]);
  });
  // Without this a mouse drag over the giant letters would select them instead of cutting them.
  stage.addEventListener('mousedown', (e) => { if (!e.target.closest('a,button,.text')) e.preventDefault(); });
  stage.addEventListener('dragstart', (e) => e.preventDefault());

  addEventListener('pointermove', (e) => {
    const s = state.stroke;
    if (!s) { if (e.pointerType === 'mouse') hover(e); return; }
    if (e.pointerId !== s.id) return;
    const more = e.getCoalescedEvents?.() || [];
    for (const c of more.length ? more : [e]) s.points.push(local(c));
    if (s.selecting) {
      const r = s.selecting, m = TEXT_MARGIN;
      if (e.clientX > r.left - m && e.clientX < r.right + m && e.clientY > r.top - m && e.clientY < r.bottom + m) return;
      begin(e, s.points);
    }
    drawStroke();
  });

  addEventListener('pointerup', (e) => {
    const s = state.stroke;
    if (!s || e.pointerId !== s.id) return;
    state.stroke = null;
    document.documentElement.classList.remove('is-cutting');
    if (s.selecting) return;
    const p = local(e), a = s.points[0];
    s.points.push(p);
    if (Math.hypot(p.x - a.x, p.y - a.y) < TAP) return tap(p);
    const { W, H } = size(), pts = geo.fit(s.points, W, H);
    state.dot = null; tip.classList.remove('is-on');
    cutSheet(geo.toUnit(pts, W, H), 'hand');
  });
  addEventListener('pointercancel', (e) => { if (state.stroke?.id === e.pointerId) abandon(); });

  stage.addEventListener('contextmenu', () => state.stroke && abandon());
  addEventListener('blur', () => state.stroke && abandon());
  // touch-action already says this; older iOS needs to hear it twice or it drags the whole page along.
  stage.addEventListener('touchmove', (e) => { if (state.stroke && e.touches.length === 1 && e.cancelable) e.preventDefault(); }, { passive: false });

  function abandon() {
    state.stroke = null;
    document.documentElement.classList.remove('is-cutting');
    linePath.setAttribute('d', ''); litPath.setAttribute('d', '');
  }

  /* A tap marks one end of a line; a second tap marks the other. Nobody has to be able to drag. */
  function tap(p) {
    const { W, H } = size();
    if (state.dot && Math.hypot(p.x - state.dot.x, p.y - state.dot.y) > TAP * 2) {
      const pts = [state.dot, p];
      clearMarks();
      return cutSheet(geo.toUnit(pts, W, H), 'hand');
    }
    clearMarks();
    state.dot = p;
    const a = defaultCut(state.at), { dir } = geo.extend(a, W, H), r = 17;
    const d = geo.path([{ x: p.x - dir.x * r, y: p.y - dir.y * r }, { x: p.x + dir.x * r, y: p.y + dir.y * r }]);
    linePath.setAttribute('d', d); litPath.setAttribute('d', d);
    tip.textContent = 'One end. Now pull, or tap the other.';
    tip.classList.add('is-on');
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.transform = `translate(${geo.clamp(p.x + 20, 10, W - w - 10)}px,${geo.clamp(p.y + 20, 10, H - h - 80)}px)`;
    state.dotTimer = setTimeout(clearMarks, TAP_FORGET);
  }

  /* While the pointer only hovers, it leaves a line that fades at once: it draws, press and it stays. */
  const trail = [];
  let trailing = false;
  function hover(e) {
    if (calm.matches) return;
    if (!(e.target instanceof Element) || !e.target.closest('.stage') || e.target.closest('a,button,.text')) { trail.length = 0; return; }
    trail.push({ ...local(e), t: performance.now() });
    if (!trailing) { trailing = true; requestAnimationFrame(fade); }
  }
  function fade(now) {
    while (trail.length && now - trail[0].t > TRAIL) trail.shift();
    trailPath.setAttribute('d', trail.length > 1 ? geo.path(trail) : '');
    if (trail.length) requestAnimationFrame(fade); else trailing = false;
  }

  // ---- keys --------------------------------------------------------------------------------------

  function aimed({ x, y, turn }) {
    const { W, H } = size(), r = turn * Math.PI / 180, L = Math.max(W, H), cx = x * W, cy = y * H;
    return geo.straight((cx - Math.cos(r) * L) / W, (cy - Math.sin(r) * L) / H, (cx + Math.cos(r) * L) / W, (cy + Math.sin(r) * L) / H);
  }

  function steer(key) {
    settleRestores();
    const { W, H } = size();
    if (!state.aim) {
      const c = defaultCut(state.at).pts, mid = [(c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2];
      state.aim = { x: mid[0], y: mid[1], turn: -geo.angle(defaultCut(state.at), W, H) };
    } else {
      if (key === 'ArrowLeft') state.aim.turn -= AIM.turn;
      if (key === 'ArrowRight') state.aim.turn += AIM.turn;
      if (key === 'ArrowUp') state.aim.y = Math.max(0.04, state.aim.y - AIM.move);
      if (key === 'ArrowDown') state.aim.y = Math.min(0.96, state.aim.y + AIM.move);
    }
    const cut = aimed(state.aim), d = geo.path(geo.extend(cut, W, H).line);
    linePath.setAttribute('d', d); litPath.setAttribute('d', d);
    say.textContent = `Line at ${geo.angle(cut, W, H)} degrees, ${Math.round(state.aim.y * 100)} percent down. Enter cuts.`;
  }

  let cutKey = '';                      // a key that has cut must not also press the control it was over
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const onControl = e.target.closest?.('a,button');
    if (e.key === 'Backspace') { e.preventDefault(); if (!e.repeat) command(() => restore()); }
    else if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && (!onControl || state.aim)) { e.preventDefault(); cutKey = e.key; cutByKey(); }
    else if (e.key.startsWith('Arrow') && !state.busy) { e.preventDefault(); steer(e.key); }
    else if (e.key === 'Escape') { abandon(); clearMarks(); }
    else if (/^[1-6]$/.test(e.key) && !e.repeat) command(() => goTo(+e.key - 1));
  });
  addEventListener('keyup', (e) => { if (e.key === cutKey) { e.preventDefault(); cutKey = ''; } });
  cutButton.addEventListener('click', cutByKey);
  backButton.addEventListener('click', () => command(() => restore()));
  slug.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    e.preventDefault();
    command(() => goTo(links.indexOf(a)));
  });

  // ---- the last sheet ----------------------------------------------------------------------------

  const allCuts = () => Array.from({ length: YOURS }, (_, k) => state.cuts[k] || defaultCut(k));

  function makePicture() {
    const { W, H } = size(), cuts = allCuts(), date = new Date();
    const hands = state.drawn.slice(0, YOURS).filter(Boolean).length;
    $('yours-text').textContent = 'Your lines, all at once, through the whole stack. Cross any one of them and you are a sheet deeper. ' +
      (hands === YOURS ? 'Nobody else has this one.' : hands ? `You drew ${hands} of the five; the rest are ours.` : 'These five are ours. Draw your own and nobody else will have them.');
    const box = { W, H: H - slug.offsetHeight, full: H };
    const canvas = picture.paintNow(cuts, sheets, box, date, Math.min(SCREEN_PICTURE, Math.max(W, H) * Math.min(devicePixelRatio, 2)));
    const label = `Abstract composition in white, vermilion and black paper, divided by lines at ${picture.angles(cuts, box).join(', ')}. Dated ${picture.stamp(date)}.`;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label);
    $('picture').replaceChildren(canvas);
    sheets[YOURS].style.setProperty('--shape', canvas.width / canvas.height);
    $('save-note').textContent = '';
    if (state.picture) URL.revokeObjectURL(state.picture.url);
    state.picture = null;
    const wanted = () => canvas.isConnected;
    state.printing = after(PRINT_DELAY)
      .then(() => picture.paintGently(wanted, cuts, sheets, box, date, PRINT_SIZE))
      .then((big) => big && new Promise((r) => big.toBlob(r, 'image/png')))
      .then((blob) => blob && wanted() && mount(blob, canvas, label, date));
  }

  /* An image takes the canvas's place, so a long press or a right click can save it as well. */
  function mount(blob, canvas, label, date) {
    const img = new Image();
    img.alt = label; img.draggable = false;
    const day = picture.stamp(date).split('.').reverse().join('-');
    state.picture = { blob, url: URL.createObjectURL(blob), name: `one-cut-${day}.png` };
    img.src = state.picture.url;
    return img.decode().then(() => canvas.isConnected && canvas.replaceWith(img), () => {});
  }

  $('save').addEventListener('click', async () => {
    const note = $('save-note');
    if (!state.picture) { note.textContent = 'Printing.'; await state.printing; }
    const pic = state.picture;
    const byHand = 'If no file arrives, press and hold the picture, or take a screenshot.';
    if (!pic) { note.textContent = byHand; return; }
    try {
      const file = new File([pic.blob], pic.name, { type: 'image/png' });
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    } catch (err) { if (err.name === 'AbortError') return; }
    try {
      const a = Object.assign(document.createElement('a'), { href: pic.url, download: pic.name });
      document.body.append(a); a.click(); a.remove();
    } catch {}
    note.textContent = 'Sent to your downloads. ' + byHand;
  });

  // ---- start -------------------------------------------------------------------------------------

  /* A tile of paper tooth, made once. */
  function grain() {
    const n = 180, c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = c.height = n;
    const d = x.createImageData(n, n);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = Math.random();
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v > 0.5 ? 255 : 0;
      d.data[i + 3] = Math.abs(v - 0.5) * 20;
    }
    x.putImageData(d, 0, 0);
    document.documentElement.style.setProperty('--grain', `url(${c.toDataURL()})`);
  }

  let resizing;
  addEventListener('resize', () => {
    settle();
    abandon();
    sheets.forEach((_, k) => sheets[k].querySelector(':scope > .seam') && seam(k));
    clearTimeout(resizing);
    resizing = setTimeout(() => { if (state.at === YOURS) makePicture(); }, 160);
  });
  // Two fingers zoom; once zoomed in, one finger has to be able to pan.
  visualViewport?.addEventListener('resize', () => stage.classList.toggle('is-zoomed', visualViewport.scale > 1.05));

  grain();
  const start = Math.max(0, sheets.findIndex((s) => '#' + s.id === location.hash));
  show(start);
  // Opened straight at the last sheet: a canvas does not wait for fonts the way the page does.
  if (start === YOURS) Promise.all(picture.FONTS.map((f) => document.fonts.load(f))).then(makePicture);
})(window);
