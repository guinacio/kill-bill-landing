/* The bleep: a plain 1 kHz sine, opened and closed fast enough to be hard and slow enough not to click. */
(function (B) {
  'use strict';
  const T = B.tuning;
  let ctx = null, gain = null, on = false, sounding = false, timer = 0;

  function open() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      const osc = ctx.createOscillator();
      osc.frequency.value = T.bleepHz;
      gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(gain).connect(ctx.destination);
      osc.start();
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function level(to, seconds) {
    const t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(to, t + seconds);
  }

  B.tone = {
    get on() { return on; },
    set(value) { on = value; if (on) open(); else this.stop(); },
    start() {
      if (!on || !ctx) return;
      clearTimeout(timer);
      if (!sounding) { sounding = true; level(T.bleepLevel, 0.004); }
    },
    stop() {
      clearTimeout(timer);
      if (sounding) { sounding = false; level(0, 0.012); }
    },
    blip(ms) { this.start(); timer = setTimeout(() => this.stop(), ms); }
  };

  document.addEventListener('visibilitychange', () => { if (document.hidden) B.tone.stop(); });
})(window.Bleep);
