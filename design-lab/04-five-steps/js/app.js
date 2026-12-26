/*
 * Three ways to be on this page:
 *   chart  the five points, waiting to be pressed
 *   walk   the last press has landed; step 0 is still the chart, then five steps, then nothing
 *   read   an ordinary document with everything in it: no scripts, reduced motion, too small a screen,
 *          Escape, or by choice
 * The browser's history holds one entry for each, so Back always leads out.
 */
(function (FS) {
  'use strict';
  const root = document.documentElement, $ = (id) => document.getElementById(id);
  const css = getComputedStyle(root), styled = (n) => css.getPropertyValue('--' + n).trim();
  const palette = { ink: styled('ink'), cinnabar: styled('cinnabar'), slip: styled('slip'), ground: styled('celadon') };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const screens = [...document.querySelectorAll('.screen')], points = [...document.querySelectorAll('.point')];
  const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];
  const LAST = 5, STOP_TOP = 0.082, STOP_LEAN = 0.006;   // the full stop's upper corner, in em from its centre

  const sound = new FS.Sound();
  const stage = new FS.Stage({ lines: $('lines'), type: $('type'), world: $('world'), palette, sound });
  if (!stage.field) root.classList.add('no-field');
  let mode = '', step = 0;

  /* ---- history: every entry can be rebuilt from its state ---- */

  const entry = () => ({ mode, step, order: stage.order() });
  const record = (push, hash) => { try { history[push ? 'pushState' : 'replaceState'](entry(), '', hash == null ? location.pathname + location.search : hash); } catch (e) { try { history[push ? 'pushState' : 'replaceState'](entry(), ''); } catch (e2) { /* a frame without history */ } } };

  const linked = () => screens.some((x) => '#' + x.id === location.hash && x.id !== 'chart');
  const canWalk = () => !calm.matches && styled('room') === 'yes';
  const reached = (n) => screens[Math.max(1, n)];

  function show(s) {
    const walking = !!s && s.mode === 'walk';
    // A page that has ended begins again when it is reloaded.
    if (walking && !mode && s.step === LAST && performance.getEntriesByType('navigation')[0]?.type === 'reload') return canWalk() ? chart() : read();
    if (walking ? !canWalk() : s && s.mode === 'read' || linked() || !canWalk()) return read(s ? s.order : [], walking ? reached(s.step) : null);
    if (walking) walkAt(s.step, s.order); else chart();
  }
  addEventListener('popstate', (e) => show(e.state));

  /* ---- modes ---- */

  function enter(next) {
    mode = next; root.classList.remove('chart-mode', 'walk-mode', 'read-mode', 'still', 'released'); root.classList.add(next + '-mode');
    stage.off = next === 'read'; stage.audible = next !== 'read';
    if (next !== 'read') { document.querySelectorAll('.drawing').forEach((c) => c.remove()); scrollTo(0, 0); }
  }

  function chart() {
    enter('chart'); step = 0; stage.reset(); measure(); land(0, 1); chrome(); stage.enter();
  }

  function walkAt(n, order) {
    enter('walk'); step = n; root.classList.add('released'); measure(); stage.settle(order, true); sign(); measure();
    for (let i = 1; i <= LAST; i++) land(i, i === n ? 1 : 0);
    stage.jump(n); chrome();
  }

  function read(order = [], at) {
    enter('read'); step = 0; measure(); stage.settle(order, false);
    root.classList.toggle('released', stage.done.length === LAST);
    $('world').style.transform = ''; for (let i = 1; i <= LAST; i++) land(i, 1);
    chrome(); stills(); if (at) at.scrollIntoView({ block: 'start' });
  }

  /* ---- what the page says about where you are ---- */

  function count(walking) {
    const left = LAST - step;
    $('tally').textContent = walking ? '.'.repeat(left) : '';
    $('left').textContent = walking ? `${COUNT[left]} step${left === 1 ? '' : 's'} left` : '';
  }

  function chrome() {
    const walking = mode === 'walk';
    count(walking && step > 0);
    $('step').hidden = !walking || step === LAST;
    $('leave').textContent = walking ? 'Leave the walk' : 'Read it without pressing';
    $('leave').href = '#' + reached(step).id;
    screens.forEach((s, i) => { s.inert = mode !== 'read' && i !== step; });
    points.forEach((b, i) => { b.setAttribute('aria-pressed', String(!!stage.points[i].press)); b.disabled = walking || (mode === 'read' && stage.done.length === LAST); });
  }
  const say = (t) => { $('say').textContent = t; };

  // The visitor's order and depth, written into the fourth step.
  function sign() {
    const order = stage.order(), marks = [...document.querySelectorAll('.mark')];
    marks.forEach((m, i) => {
      const at = order.findIndex((o) => o.i === i), p = stage.points[i];
      m.querySelector('b').textContent = at < 0 ? i + 1 : at + 1;
      if (at >= 0) m.style.setProperty('--depth', (1 + 0.42 * (1 - Math.exp(-Math.max(0, order[at].held - 0.14) / 0.62))).toFixed(3)); else m.style.removeProperty('--depth');
      if (p.x) { m.style.left = (p.x / stage.w * 100).toFixed(2) + '%'; m.style.top = (p.y / stage.h * 100).toFixed(2) + '%'; }
    });
    $('order').textContent = order.length === LAST ? 'The places are invented. The order is yours, and so is the depth.' : 'The places are invented. The order would have been yours.';
  }

  const land = (n, x) => { if (screens[n]) screens[n].style.setProperty('--land', x.toFixed(3)); };

  /* ---- measuring: what the lines have to go around ---- */

  function boxes(screen, n, top) {
    const o = screen.getBoundingClientRect(), h = screen.offsetHeight, w = o.width, pad = (2 + n * 3) * stage.large;
    const own = 'quiet' + stage.shape[0].toUpperCase() + stage.shape.slice(1), softness = (el) => el.dataset[own] || el.dataset.quiet || 0;
    const quiet = (from) => [...from.querySelectorAll('[data-quiet], [data-quiet-tall], [data-quiet-low]')].filter((el) => +softness(el));
    const list = quiet(screen);
    if (mode !== 'read') list.push(...quiet(document.querySelector('.hud')).filter((el) => (el.classList.contains('count') ? n > 0 : n < 3 || stage.shape !== 'wide')));
    const all = list.map((el) => {
      const b = el.getBoundingClientRect(), hud = !!el.closest('.hud'), z = hud ? { left: 0, top: 0 } : o; if (!b.width || !b.height) return null;
      const soft = softness(el) * (n < LAST ? 1 + n * 0.22 : 1) * stage.large, off = 240;
      let l = b.left - z.left - pad, r = b.right - z.left + pad, t = b.top - z.top - pad, d = b.bottom - z.top + pad;
      const x = (l + r) / 2, y = (t + d) / 2;
      // A clearing that touches the edge of the screen runs on past it, or the lines would frame it.
      if (l < 60) l -= off; if (r > w - 60) r += off; if (t < 60 && n === 0) t -= off; else if (hud && t < 60 && stage.shape !== 'tall') t = -10;
      return { hud, x: (l + r) / 2, y: (t + d) / 2 + top, hw: (r - l) / 2, hh: (d - t) / 2, soft, level: Math.floor(stage.heightAt(x, y + top, h)) + 0.5 };
    }).filter(Boolean);
    // Clearings one above the other that touch are one clearing and need one level, or lines are caught between them.
    // So are the controls and the text close below them on tall screens.
    all.forEach((c, i) => {
      const near = all.slice(0, i).find((b) => Math.abs(b.y - c.y) - b.hh - c.hh < (c.hud ? 40 : 0) && Math.abs(b.x - c.x) < b.hw + c.hw - 2 * pad);
      if (near) c.level = near.level;
    });
    // Line zero comes down between the counter and the controls to its full stop, not round the far side of either.
    if (n === LAST) for (const c of all) if (c.hud) c.level = c.x > w / 2 ? Math.max(c.level, 0.5) : Math.min(c.level, -0.5);
    return all;
  }

  // Type the lines must part around: the fourth step's five marks and the last step's full stop.
  function marks(top, scope) {
    const o = scope.getBoundingClientRect();
    return [...scope.querySelectorAll('.mark')].map((m) => { const b = m.getBoundingClientRect(); return FS.paper.mark((b.left + b.right) / 2 - o.left, (b.top + b.bottom) / 2 - o.top + top, b.width); });
  }

  // The last line runs into the full stop, wherever this screen's shape has put that line.
  function endOfLine(n, w, h, warps, clear) {
    const stop = $('stop'), em = parseFloat(getComputedStyle(stop).fontSize), y = stop.offsetTop - em * STOP_TOP;
    const at = (x) => { const p = FS.paper.pull(x, n * h + y, warps, stage.reach); return FS.terrain.cleared(stage.heightAt(p[0], p[1], h), x, n * h + y, clear); };
    let a = -w, b = 2 * w; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (at(m) < 0) a = m; else b = m; }
    stop.style.left = (a - em * STOP_LEAN).toFixed(1) + 'px'; return [a, n * h + y];
  }

  // What the lines bend around and run into on the last two steps. The marks are as large as the presses were deep.
  function posts(w = stage.w, h = stage.h) { stage.marks = marks(4 * h, $('points')); stage.end = endOfLine(LAST, w, h, stage.marks, stage.quiet); }

  function measure() {
    const w = mode === 'read' ? root.clientWidth : innerWidth, h = mode === 'read' ? $('chart').offsetHeight : $('stage').clientHeight;
    const was = $('world').style.transform; $('world').style.transform = 'none'; root.classList.add('measuring');
    const lead = document.querySelector('.lead'); stage.top = lead.offsetTop + lead.offsetHeight;
    stage.layout(w, h, styled('shape')); sign();
    if (mode !== 'read') {
      stage.quiet = screens.flatMap((s, i) => boxes(s, i, i * h));
      posts(w, h);
    }
    $('world').style.transform = was; root.classList.remove('measuring'); dots(stage.dotSize()); describe();
  }

  function dots(size) {
    points.forEach((b, i) => { const p = stage.points[i], d = Math.max(64, size * 2.5); b.style.transform = `translate(${(p.x - d / 2).toFixed(1)}px,${(p.y - d / 2).toFixed(1)}px)`; b.style.width = b.style.height = d.toFixed(1) + 'px'; });
  }

  // Where each point is, in words, for people who cannot see the chart.
  function describe() {
    const third = (x, words) => words[Math.min(2, Math.floor(x * 3))];
    points.forEach((b, i) => { const p = stage.points[i]; b.setAttribute('aria-label', `Point ${COUNT[i + 1].toLowerCase()}, ${third(p.y / stage.h, ['top', 'middle', 'bottom'])} ${third(p.x / stage.w, ['left', 'centre', 'right'])}`); });
  }

  // Plain page: each section gets its own part of the drawing, once.
  function stills() {
    if (mode !== 'read') return;
    measure();
    const w = root.clientWidth, tall = screens.map((s) => s.offsetHeight), top = tall.map((_, n) => tall.slice(0, n).reduce((a, b) => a + b, 0));
    // A section is drawn as if all were as tall as itself. drop is what that is wrong by for something on section k.
    const drop = (n, k) => top[k] - top[n] + (n * tall[n] - k * tall[k]), on = (n, k, list) => list.map((b) => ({ ...b, y: b.y + drop(n, k) }));
    // A clearing or a mark near an edge bends lines on the next screen too, so neighbours are drawn with each other's.
    const clear = screens.map((s, n) => boxes(s, n, n * tall[n])), posts = marks(4 * tall[4], $('points'));
    screens.forEach((s, n) => {
      const h = tall[n], c = s.querySelector('.drawing') || s.appendChild(Object.assign(document.createElement('canvas'), { className: 'drawing' }));
      c.setAttribute('aria-hidden', 'true');
      const quiet = [n - 1, n, n + 1].flatMap((k) => (clear[k] ? on(n, k, clear[k]) : [])), bends = on(n, 4, posts);
      stage.still(c, n, w, h, { quiet, marks: bends, end: n === LAST ? endOfLine(n, w, h, bends, quiet) : null, drop: drop(n, 0) });
    });
    drawn = proportions();
  }
  // What the stills were drawn for. Any change to it moves the points, so any change draws them again.
  const proportions = () => [devicePixelRatio, root.clientWidth, ...screens.map((s) => s.offsetHeight)].join();
  let drawn = '';

  /* ---- pressing ---- */

  const said = () => { const n = stage.done.length; say(n < LAST ? `Point ${n} of five pressed.` : ''); };

  points.forEach((b, i) => {
    let byHand = false, downAt = 0;
    const down = () => { if (mode === 'chart' && stage.press(i)) { window.KBCinema?.cue('stamp', false); b.setAttribute('aria-pressed', 'true'); said(); } };
    b.addEventListener('pointerdown', (e) => { if (e.button) return; byHand = true; downAt = performance.now(); if (mode === 'chart') { b.setPointerCapture(e.pointerId); down(); } });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => stage.lift(i));
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') stage.hover(i, true); });
    b.addEventListener('pointerleave', () => stage.hover(i, false));
    b.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && mode === 'chart') { e.preventDefault(); if (!e.repeat) { byHand = true; down(); } } });
    b.addEventListener('keyup', () => stage.lift(i));
    b.addEventListener('blur', () => stage.lift(i));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    b.addEventListener('click', () => {
      if (mode === 'read') return pressStill(i, byHand ? (performance.now() - downAt) / 1000 : 0);
      if (!byHand) { down(); stage.lift(i); }   // assistive tools click without pressing
      byHand = false;
    });
  });

  // Without motion a press still has its result: the drawing with your print in it.
  function pressStill(i, held) {
    if (stage.points[i].press) return; window.KBCinema?.cue('stamp', false);
    stage.settle([...stage.order(), { i, held: Math.min(held, 1.7) }], false);
    const full = stage.done.length === LAST; root.classList.toggle('released', full);
    said(); if (full) say('Five points pressed. Five steps left. They are below.');
    chrome(); stills(); record(false);
  }

  const paper = $('chart');
  paper.addEventListener('pointerdown', (e) => { if (mode === 'chart' && !e.button && !e.target.closest('button, a') && stage.letGoAt == null && !stage.held) { stage.missAt(e.clientX, e.clientY); } });
  addEventListener('pointermove', (e) => stage.missMove(e.clientX, e.clientY));
  for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, () => stage.missUp());

  /* ---- the second in which nothing moves, and after ---- */

  stage.on = {
    land, dots,
    stop: () => { root.classList.add('still'); },
    letgo: () => {
      mode = 'walk'; step = 0; root.classList.remove('still', 'chart-mode'); root.classList.add('walk-mode', 'released');
      sign(); posts(); record(true); chrome();
      say('The page has stopped. Five steps left. Scroll, swipe, press Space, or use the Step button. Escape leaves.');
      $('step').focus({ preventScroll: true });
    },
    arrive: (n) => { window.KBCinema?.cue('stamp', false); step = n; record(false); chrome(); if (n === LAST) { $('again').focus({ preventScroll: true }); } say(`${screens[n].querySelector('h2').textContent}. ${$('left').textContent}.`); },
  };

  /* ---- walking ---- */

  function move(dir) {
    if (stage.held || stage.step) return;
    if (mode === 'chart') return stage.nudge(dir);
    if (step === LAST) return;                    // there is no more page, and it does not pretend
    if (dir < 0) { stage.nudge(dir); say('There are no steps back. Escape leaves the walk.'); return; }
    step += 1;
    count(true); screens[step].inert = false; stage.stepTo(step);
  }
  // Leaving puts you in the ordinary page at the step you had reached, with the rest above and below it.
  function leave() {
    if (mode === 'read' || stage.held) return;
    const at = reached(step), order = mode === 'walk' ? stage.order() : [];
    stage.sleep(); sound.cut(); say(''); read(order, at); record(true, '#' + at.id); at.focus({ preventScroll: true });
  }

  new FS.Gestures($('stage'), { active: () => mode !== 'read', move, leave: () => { if (mode === 'walk') leave(); } });
  $('step').addEventListener('click', () => move(1));
  $('leave').addEventListener('click', (e) => { if (mode === 'read') return; e.preventDefault(); leave(); });
  $('again').addEventListener('click', () => {
    if (canWalk()) chart(); else { read(); scrollTo(0, 0); }
    record(true); say(''); points[0].focus({ preventScroll: true });
  });
  $('sound').addEventListener('click', (e) => { const on = sound.toggle(); e.currentTarget.setAttribute('aria-pressed', String(on)); e.currentTarget.textContent = on ? 'Sound on' : 'Sound off'; });

  /* ---- start ---- */

  function resize() {
    // No room for the walk any more (a phone turned, a large zoom): the same place in the plain page. The history
    // entry still says where the visitor was, so with room again they are back there.
    if (mode !== 'read' && !canWalk()) return read(stage.order(), mode === 'walk' ? reached(step) : null);
    if (mode === 'read' && canWalk() && (history.state ? history.state.mode !== 'read' : !linked())) return show(history.state);
    if (mode === 'read') { if (proportions() !== drawn) stills(); return; }
    measure(); if (!stage.step) stage.camera.y = step * stage.h; stage.redraw();
  }
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { sound.cut(); stage.sleep(); } else if (mode !== 'read') stage.wake(); });
  calm.addEventListener('change', resize);

  show(history.state);
  if (mode !== 'read') record(false, location.hash || null);
  document.fonts.ready.then(() => { if (mode === 'read') stills(); else { measure(); stage.redraw(); } });
})(window.FS);
