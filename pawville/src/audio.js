/* ============================================================
   Pawville — audio.js
   Procedural Web Audio synthesizer. Unlocked on first pointer
   gesture; every SFX is generated (no samples). Voice pitch
   presets scale oscillator base frequency 0.8x - 1.45x.
   ============================================================ */
(function () {
  'use strict';
  window.PAW = window.PAW || {};

  let ctx = null;
  let master = null;
  let muted = false;
  let voiceScale = 1; // set from pet voice preset

  const VOICE_PITCH = { soft: 0.8, cozy: 0.95, bright: 1.2, squeaky: 1.45 };

  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  function ready() {
    return ctx && master && !muted;
  }

  function tone(o) {
    if (!ready()) return;
    const t0 = ctx.currentTime + (o.delay || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type || 'sine';
    const f = (o.freq || 440) * voiceScale;
    osc.frequency.setValueAtTime(f, t0);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f * o.slide), t0 + (o.dur || 0.15));
    const vol = (o.vol == null ? 0.25 : o.vol);
    const atk = o.attack == null ? 0.006 : o.attack;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.15));
    osc.connect(g); g.connect(master);
    osc.start(t0);
    osc.stop(t0 + (o.dur || 0.15) + 0.05);
  }

  function noise(o) {
    if (!ready()) return;
    const t0 = ctx.currentTime + (o.delay || 0);
    const dur = o.dur || 0.12;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = o.filterType || 'lowpass';
    filt.frequency.value = (o.filterFreq || 900) * voiceScale;
    const g = ctx.createGain();
    g.gain.setValueAtTime(o.vol == null ? 0.2 : o.vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt); filt.connect(g); g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  const SFX = {
    pop()      { tone({ freq: 520, slide: 1.5, type: 'triangle', dur: 0.09, vol: 0.22 }); },
    click()    { tone({ freq: 340, slide: 1.25, type: 'square', dur: 0.05, vol: 0.08 }); },
    coin()     { tone({ freq: 988, type: 'triangle', dur: 0.09, vol: 0.2 }); tone({ freq: 1319, type: 'triangle', dur: 0.16, vol: 0.2, delay: 0.08 }); },
    chime()    { tone({ freq: 880, type: 'sine', dur: 0.3, vol: 0.18 }); tone({ freq: 1320, type: 'sine', dur: 0.4, vol: 0.12, delay: 0.06 }); },
    crunch()   { noise({ dur: 0.09, vol: 0.3, filterFreq: 750 }); noise({ dur: 0.07, vol: 0.22, filterFreq: 500, delay: 0.07 }); },
    bubble()   { tone({ freq: 260 + Math.random() * 240, slide: 2.4, type: 'sine', dur: 0.14, vol: 0.14 }); },
    bounce()   { tone({ freq: 180, slide: 2.2, type: 'sine', dur: 0.12, vol: 0.24 }); },
    swoosh()   { noise({ dur: 0.18, vol: 0.12, filterType: 'highpass', filterFreq: 1200 }); },
    splash()   { noise({ dur: 0.3, vol: 0.16, filterType: 'highpass', filterFreq: 900 }); tone({ freq: 500, slide: 0.5, dur: 0.2, vol: 0.1, delay: 0.05 }); },
    scrub()    { noise({ dur: 0.1, vol: 0.07, filterFreq: 1600 }); },
    chirp()    { tone({ freq: 950, slide: 1.5, type: 'sine', dur: 0.09, vol: 0.16 }); tone({ freq: 1250, slide: 1.3, type: 'sine', dur: 0.08, vol: 0.12, delay: 0.09 }); },
    purr()     { tone({ freq: 82, type: 'triangle', dur: 0.5, vol: 0.2, attack: 0.08 }); tone({ freq: 61, type: 'sine', dur: 0.5, vol: 0.14, attack: 0.1 }); },
    sad()      { tone({ freq: 440, slide: 0.62, type: 'sine', dur: 0.35, vol: 0.14 }); },
    fanfare()  {
      const notes = [523, 659, 784, 1047];
      notes.forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.22, vol: 0.2, delay: i * 0.11 }));
      tone({ freq: 1319, type: 'triangle', dur: 0.5, vol: 0.16, delay: 0.46 });
    },
    levelup()  { SFX.fanfare(); },
    sparkle()  { [1568, 2093, 2637].forEach((f, i) => tone({ freq: f, type: 'sine', dur: 0.12, vol: 0.09, delay: i * 0.05 })); },
    thud()     { tone({ freq: 120, slide: 0.5, type: 'sine', dur: 0.14, vol: 0.3 }); },
    buzz()     { tone({ freq: 110, type: 'square', dur: 0.18, vol: 0.1 }); },
    yip()      { tone({ freq: 700, slide: 1.6, type: 'square', dur: 0.07, vol: 0.08 }); tone({ freq: 900, slide: 1.4, type: 'square', dur: 0.06, vol: 0.07, delay: 0.08 }); },
  };

  function play(name) {
    if (!ready()) return;
    const fn = SFX[name];
    if (fn) {
      try { fn(); } catch (e) { /* audio is best-effort */ }
    }
  }

  function setMuted(m) {
    muted = !!m;
    if (master) master.gain.value = muted ? 0 : 0.5;
  }

  function isMuted() { return muted; }

  function setVoice(preset) {
    voiceScale = VOICE_PITCH[preset] || 1;
  }

  PAW.audio = {
    unlock, play, setMuted, isMuted, setVoice,
    VOICE_PITCH,
    get ready() { return ready(); },
  };
})();