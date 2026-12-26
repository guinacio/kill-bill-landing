/* Original score and foley for the gallery and its five designs. Off until the visitor turns it on; the choice is remembered.
   Every page carries its own control in its own markup: a button with data-sound="all", "music" or "effects",
   and an optional data-sound-word inside it that reads "off" or "on". This file only makes them work. */
(() => {
  'use strict';
  const script = document.currentScript, base = new URL('.', script.src);
  const theme = script.dataset.theme || 'gallery';
  const score = theme === 'seam' || theme === 'steps' ? 'long-horizon' : 'paper-and-steel';
  const hello = { cut: 'slice', seam: 'turn', steps: 'stamp', bleep: 'uncover' }[theme] || 'splice';
  const PREF = 'kb-cinema-preferences-v3';
  const prefs = { music: false, effects: false };
  try { const saved = JSON.parse(localStorage.getItem(PREF) || '{}'); for (const k in prefs) prefs[k] = saved[k] === true; } catch {}
  const save = () => { try { localStorage.setItem(PREF, JSON.stringify(prefs)); } catch {} };
  let music = null, active = null, starting = false;
  const makeAudio = (name, volume, loop = false) => {
    const a = new Audio(); a.preload = 'none'; a.volume = volume; a.loop = loop; a.src = new URL(name + '.ogg', base).href;
    return a;
  };

  function cue(name) {
    if (!prefs.effects || document.hidden) return;
    active?.pause();
    active = makeAudio(name, .64);
    active.play().catch(() => {});
  }
  async function startMusic() {
    if (!prefs.music || document.hidden || starting || (music && !music.paused)) return;
    music ||= makeAudio(score, .52, true);
    starting = true;
    try { await music.play(); if (!prefs.music || document.hidden) music.pause(); }
    catch {} // the browser wants a gesture first; the next one tries again
    finally { starting = false; }
  }
  function paint() {
    for (const el of document.querySelectorAll('[data-sound]')) {
      const kind = el.dataset.sound, on = kind === 'all' ? prefs.music || prefs.effects : prefs[kind];
      el.setAttribute(el.getAttribute('role') === 'switch' ? 'aria-checked' : 'aria-pressed', String(on));
      const word = el.querySelector('[data-sound-word]');
      if (word) word.textContent = on ? 'on' : 'off';
    }
    // Controls are hidden in the markup, so a page without scripts never shows a dead one.
    for (const el of document.querySelectorAll('[data-sound], [data-sound-slot]')) el.hidden = false;
  }
  // The pulse (Five Steps) and the bleep (Bleep) are the pages' own sounds; they follow the effects switch.
  const tell = (byUser) => document.dispatchEvent(new CustomEvent('kb-sound', { detail: { on: prefs.effects, byUser } }));

  document.addEventListener('click', (e) => {
    const control = e.target.closest?.('[data-sound]');
    if (!control) return;
    const kind = control.dataset.sound;
    if (kind === 'all') prefs.music = prefs.effects = !(prefs.music || prefs.effects);
    else prefs[kind] = !prefs[kind];
    save(); paint();
    if (!prefs.music) music?.pause();
    if (!prefs.effects) { active?.pause(); active = null; }
    tell(true);
    if (kind !== 'music') cue(hello);
    startMusic();
  });
  // A remembered "on" starts with the visitor's first gesture, before the page reacts to it.
  function unlock(e) {
    if (!e.isTrusted || document.hidden || e.target.closest?.('[data-sound]')) return;
    if (prefs.effects) tell(false);
    startMusic();
  }
  for (const type of ['pointerdown', 'pointerup', 'keydown', 'click']) document.addEventListener(type, unlock, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { music?.pause(); active?.pause(); }
    else startMusic();
  });
  addEventListener('pagehide', () => { music?.pause(); active?.pause(); });

  window.KBCinema = {
    cue,
    get state() {
      return {
        music: !!music && !music.paused, musicWanted: prefs.music, effects: prefs.effects, track: score,
        musicTime: music?.currentTime || 0, musicReady: music?.readyState || 0, musicVolume: music?.volume || 0,
        musicLoop: !!music?.loop, musicError: music?.error?.message || null,
        effectTime: active?.currentTime || 0, effectDuration: active?.duration || 0,
        effectReady: active?.readyState || 0, effectPaused: active?.paused ?? true
      };
    }
  };
  paint();
  startMusic();
})();
