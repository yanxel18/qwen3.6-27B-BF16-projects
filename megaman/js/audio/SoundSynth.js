/* MEGA-CORE 10 — SoundSynth.js
 * Native Web Audio chiptune engine. Square / triangle / sawtooth / noise
 * channels synthesize every SFX and loop every stage track. No audio files.
 */
(function () {
  'use strict';

  var ctx = null;
  var master = null;
  var musicGain = null;
  var sfxGain = null;
  var currentTrack = null;
  var seqTimer = null;
  var nextNoteTime = 0;
  var step = 0;
  var muted = false;

  function ensure () {
    if (ctx) return true;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 6;
      comp.connect(ctx.destination);
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(comp);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.5;
      musicGain.connect(master);
      sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.9;
      sfxGain.connect(master);
      return true;
    } catch (e) { return false; }
  }

  function resume () {
    if (ensure() && ctx.state === 'suspended') ctx.resume();
  }

  /* ---- primitives ---------------------------------------------------- */

  function tone (opts) {
    if (!ensure() || muted) return;
    var t0 = ctx.currentTime + (opts.at || 0);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = opts.type || 'square';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slide), t0 + opts.dur);
    var vol = opts.vol || 0.2;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (opts.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    osc.connect(g);
    g.connect(opts.bus || sfxGain);
    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.02);
  }

  var noiseBuf = null;
  function getNoiseBuf () {
    if (noiseBuf) return noiseBuf;
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.2, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  function noise (opts) {
    if (!ensure() || muted) return;
    var t0 = ctx.currentTime + (opts.at || 0);
    var src = ctx.createBufferSource();
    src.buffer = getNoiseBuf();
    src.loop = true;
    var f = ctx.createBiquadFilter();
    f.type = opts.filter || 'lowpass';
    f.frequency.setValueAtTime(opts.freq || 2000, t0);
    if (opts.freqSlide) f.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqSlide), t0 + opts.dur);
    f.Q.value = opts.q || 1;
    var g = ctx.createGain();
    var vol = opts.vol || 0.2;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (opts.attack || 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    src.connect(f); f.connect(g); g.connect(opts.bus || sfxGain);
    src.start(t0);
    src.stop(t0 + opts.dur + 0.02);
  }

  /* ---- note names ---------------------------------------------------- */

  var NOTE_IDX = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
  function freq (name) {
    if (!name || name === '-' || name === '.') return 0;
    var m = /^([A-G]#?)(\d)$/.exec(name);
    if (!m) return 0;
    var midi = NOTE_IDX[m[1]] + (parseInt(m[2], 10) + 1) * 12;
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /* ---- SFX library --------------------------------------------------- */

  var SFX = {
    jump: function () { tone({ type: 'square', freq: 220, slide: 660, dur: 0.14, vol: 0.16 }); },
    land: function () { noise({ freq: 500, freqSlide: 120, dur: 0.07, vol: 0.12 }); },
    shoot: function () {
      tone({ type: 'square', freq: 880, slide: 220, dur: 0.09, vol: 0.13 });
      noise({ filter: 'highpass', freq: 3000, dur: 0.04, vol: 0.05 });
    },
    vulcan: function () { tone({ type: 'square', freq: 1200, slide: 500, dur: 0.05, vol: 0.08 }); },
    charge_full: function () {
      tone({ type: 'sawtooth', freq: 300, slide: 1200, dur: 0.35, vol: 0.1 });
      tone({ type: 'square', freq: 600, slide: 2400, dur: 0.35, vol: 0.06, at: 0.05 });
    },
    charge_tier: function () { tone({ type: 'triangle', freq: 1000, slide: 1800, dur: 0.12, vol: 0.14 }); },
    charge_shot: function () {
      tone({ type: 'sawtooth', freq: 400, slide: 100, dur: 0.25, vol: 0.2 });
      noise({ freq: 1800, freqSlide: 300, dur: 0.2, vol: 0.16 });
    },
    slash: function () {
      noise({ filter: 'bandpass', freq: 2600, freqSlide: 900, q: 2, dur: 0.12, vol: 0.18 });
      tone({ type: 'square', freq: 1400, slide: 500, dur: 0.08, vol: 0.08 });
    },
    hurt: function () {
      tone({ type: 'square', freq: 330, slide: 90, dur: 0.28, vol: 0.22 });
      noise({ freq: 900, freqSlide: 200, dur: 0.2, vol: 0.14 });
    },
    enemy_hit: function () {
      tone({ type: 'square', freq: 500, slide: 200, dur: 0.06, vol: 0.12 });
      noise({ filter: 'highpass', freq: 2000, dur: 0.04, vol: 0.08 });
    },
    clink: function () {
      tone({ type: 'triangle', freq: 2400, slide: 1800, dur: 0.07, vol: 0.16 });
      tone({ type: 'triangle', freq: 3200, dur: 0.05, vol: 0.1, at: 0.02 });
    },
    explode: function () {
      noise({ freq: 1600, freqSlide: 90, dur: 0.4, vol: 0.26 });
      tone({ type: 'triangle', freq: 160, slide: 40, dur: 0.35, vol: 0.2 });
    },
    big_explode: function () {
      noise({ freq: 2200, freqSlide: 60, dur: 0.8, vol: 0.32 });
      tone({ type: 'sawtooth', freq: 120, slide: 30, dur: 0.7, vol: 0.24 });
      tone({ type: 'triangle', freq: 80, slide: 25, dur: 0.8, vol: 0.2, at: 0.05 });
    },
    shockwave: function () {
      tone({ type: 'triangle', freq: 90, slide: 35, dur: 0.5, vol: 0.28 });
      noise({ freq: 400, freqSlide: 80, dur: 0.45, vol: 0.18 });
    },
    pickup_hp: function () {
      tone({ type: 'square', freq: 660, dur: 0.07, vol: 0.12 });
      tone({ type: 'square', freq: 990, dur: 0.1, vol: 0.12, at: 0.07 });
    },
    pickup_energy: function () {
      tone({ type: 'square', freq: 520, dur: 0.06, vol: 0.11 });
      tone({ type: 'square', freq: 780, dur: 0.09, vol: 0.11, at: 0.06 });
    },
    bolt: function () { tone({ type: 'square', freq: 1320, dur: 0.05, vol: 0.09 }); },
    heart_tank: function () {
      [523, 659, 784, 1047].forEach(function (f, i) {
        tone({ type: 'square', freq: f, dur: 0.12, vol: 0.13, at: i * 0.09 });
      });
    },
    armor_get: function () {
      [392, 523, 659, 784, 1047].forEach(function (f, i) {
        tone({ type: 'triangle', freq: f, dur: 0.14, vol: 0.14, at: i * 0.1 });
      });
    },
    one_up: function () {
      [660, 880, 1100, 1320, 1760].forEach(function (f, i) {
        tone({ type: 'square', freq: f, dur: 0.1, vol: 0.12, at: i * 0.07 });
      });
    },
    teleport: function () {
      tone({ type: 'sawtooth', freq: 200, slide: 1600, dur: 0.22, vol: 0.14 });
      tone({ type: 'sawtooth', freq: 1600, slide: 200, dur: 0.22, vol: 0.1, at: 0.18 });
    },
    switch_char: function () {
      tone({ type: 'square', freq: 440, slide: 880, dur: 0.1, vol: 0.13 });
      tone({ type: 'square', freq: 880, slide: 440, dur: 0.1, vol: 0.1, at: 0.09 });
    },
    menu_move: function () { tone({ type: 'square', freq: 700, dur: 0.05, vol: 0.09 }); },
    menu_open: function () {
      tone({ type: 'square', freq: 520, slide: 880, dur: 0.08, vol: 0.09 });
    },
    menu_select: function () {
      tone({ type: 'square', freq: 880, dur: 0.06, vol: 0.12 });
      tone({ type: 'square', freq: 1320, dur: 0.1, vol: 0.12, at: 0.06 });
    },
    menu_back: function () { tone({ type: 'square', freq: 500, slide: 300, dur: 0.1, vol: 0.1 }); },
    boss_warn: function () {
      for (var i = 0; i < 4; i++) {
        tone({ type: 'square', freq: i % 2 ? 620 : 880, dur: 0.16, vol: 0.16, at: i * 0.18 });
      }
    },
    weakness: function () {
      tone({ type: 'sawtooth', freq: 1200, slide: 300, dur: 0.3, vol: 0.2 });
      noise({ filter: 'bandpass', freq: 1500, q: 3, dur: 0.25, vol: 0.16 });
    },
    freeze: function () {
      [1800, 2200, 2600, 3200].forEach(function (f, i) {
        tone({ type: 'triangle', freq: f, dur: 0.09, vol: 0.1, at: i * 0.05 });
      });
    },
    laser: function () { tone({ type: 'sawtooth', freq: 1600, slide: 200, dur: 0.2, vol: 0.14 }); },
    hover: function () { noise({ filter: 'bandpass', freq: 800, q: 0.7, dur: 0.1, vol: 0.05 }); },
    subtank: function () {
      [330, 440, 550, 660, 880].forEach(function (f, i) {
        tone({ type: 'triangle', freq: f, dur: 0.12, vol: 0.12, at: i * 0.06 });
      });
    },
    gameover: function () {
      [392, 330, 262, 196].forEach(function (f, i) {
        tone({ type: 'square', freq: f, dur: 0.3, vol: 0.14, at: i * 0.28 });
      });
    },
    door: function () {
      noise({ freq: 700, freqSlide: 100, dur: 0.35, vol: 0.24 });
      tone({ type: 'triangle', freq: 110, slide: 45, dur: 0.3, vol: 0.2 });
    },
    checkpoint: function () {
      tone({ type: 'triangle', freq: 784, dur: 0.1, vol: 0.13 });
      tone({ type: 'triangle', freq: 1047, dur: 0.16, vol: 0.13, at: 0.09 });
    },
    yoku: function () { tone({ type: 'square', freq: 1000, slide: 1400, dur: 0.06, vol: 0.08 }); },
    bomb_drop: function () { tone({ type: 'triangle', freq: 300, slide: 120, dur: 0.12, vol: 0.1 }); },
    ice_break: function () { noise({ filter: 'highpass', freq: 2500, dur: 0.15, vol: 0.16 }); },
    weapon_get: function () {
      [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) {
        tone({ type: 'square', freq: f, dur: 0.13, vol: 0.13, at: i * 0.11 });
      });
    }
  };

  function sfx (name) {
    if (muted || !ensure()) return;
    var fn = SFX[name];
    if (fn) { try { fn(); } catch (e) { /* never let audio break the game */ } }
  }

  /* ---- music sequencer ------------------------------------------------ */
  /* Track format: { bpm, lead:[...], bass:[...], drum:'k-s-h.' , leadType, bassType }
   * 16th-note steps; '-' rest, '.' sustain previous. */

  var TRACKS = {
    title: {
      bpm: 132, leadType: 'square', bassType: 'triangle',
      lead: ['C5', '-', 'E5', '-', 'G5', '-', 'E5', '-', 'A5', '-', 'G5', '-', 'E5', '-', 'C5', '-',
             'D5', '-', 'F5', '-', 'A5', '-', 'F5', '-', 'C5', '-', 'D5', '-', 'E5', '-', '-', '-'],
      bass: ['C3', '-', '-', '-', 'G2', '-', '-', '-', 'A2', '-', '-', '-', 'E2', '-', '-', '-',
             'F2', '-', '-', '-', 'C3', '-', '-', '-', 'A2', '-', '-', '-', 'G2', '-', '-', '-'],
      drum: 'k-h-s-h-k-h-s-h-k-h-s-h-k-h-s-h'
    },
    select: {
      bpm: 148, leadType: 'square', bassType: 'triangle',
      lead: ['E5', 'G5', 'A5', 'G5', 'E5', 'G5', 'A5', 'C6', 'B5', 'A5', 'G5', 'E5', 'D5', 'E5', 'G5', '-',
             'A5', 'C6', 'D6', 'C6', 'A5', 'G5', 'E5', 'G5', 'A5', 'G5', 'E5', 'D5', 'C5', 'D5', 'E5', '-'],
      bass: ['A2', 'A2', 'E3', 'A2', 'F2', 'F2', 'C3', 'F2', 'G2', 'G2', 'D3', 'G2', 'A2', 'A2', 'E3', 'A2',
             'F2', 'F2', 'C3', 'F2', 'G2', 'G2', 'D3', 'G2', 'A2', 'E3', 'A2', 'C3', 'A2', 'A2', 'A2', '-'],
      drum: 'k-s-k-s-k-s-k-s-k-s-k-s-k-s-k-sh'
    },
    shop: {
      bpm: 108, leadType: 'triangle', bassType: 'triangle',
      lead: ['C5', '.', 'E5', 'G5', '.', 'E5', 'C5', '.', 'D5', '.', 'F5', 'A5', '.', 'F5', 'D5', '.',
             'E5', '.', 'G5', 'C6', '.', 'G5', 'E5', '.', 'F5', 'E5', 'D5', 'C5', '.', '.', '.', '-'],
      bass: ['C3', '-', 'G2', '-', 'C3', '-', 'G2', '-', 'D3', '-', 'A2', '-', 'D3', '-', 'A2', '-',
             'E3', '-', 'B2', '-', 'E3', '-', 'B2', '-', 'F2', '-', 'C3', '-', 'G2', '-', '-', '-'],
      drum: 'k-------s-------k-------s---h---'
    },
    s1: {
      bpm: 152, leadType: 'square', bassType: 'square',
      lead: ['E4', 'G4', 'A4', 'B4', 'A4', 'G4', 'E4', 'G4', 'A4', '-', 'C5', 'B4', 'A4', 'G4', 'E4', '-',
             'D5', 'C5', 'B4', 'A4', 'G4', 'A4', 'B4', 'C5', 'B4', 'A4', 'G4', 'E4', 'D4', 'E4', '-', '-'],
      bass: ['E2', 'E2', 'E3', 'E2', 'C2', 'C2', 'C3', 'C2', 'D2', 'D2', 'D3', 'D2', 'E2', 'E3', 'E2', 'B2',
             'E2', 'E2', 'E3', 'E2', 'C2', 'C2', 'C3', 'C2', 'G2', 'G2', 'G3', 'G2', 'B2', 'B2', 'B2', 'B2'],
      drum: 'k-h-k-h-s-h-k-h-k-h-k-h-s-h-k-ss'
    },
    s2: {
      bpm: 140, leadType: 'triangle', bassType: 'square',
      lead: ['C5', '-', 'G4', 'A4', 'G4', '-', 'E4', '-', 'F4', 'G4', 'A4', '-', 'G4', '-', '-', '-',
             'C5', 'D5', 'E5', '-', 'D5', 'C5', 'A4', '-', 'G4', 'A4', 'G4', 'E4', 'C4', '-', '-', '-'],
      bass: ['A2', '-', 'E3', '-', 'A2', '-', 'E3', '-', 'F2', '-', 'C3', '-', 'F2', '-', 'C3', '-',
             'A2', '-', 'E3', '-', 'A2', '-', 'E3', '-', 'G2', '-', 'D3', '-', 'G2', '-', 'D3', '-'],
      drum: 'k-----h-k-----h-s-----h-k-----hk'
    },
    s3: {
      bpm: 160, leadType: 'square', bassType: 'square',
      lead: ['A4', 'A4', 'C5', 'A4', 'E5', '-', 'D5', 'C5', 'A4', '-', 'E4', 'A4', 'C5', '-', 'B4', 'A4',
             'F5', 'E5', 'C5', 'A4', 'G4', 'B4', 'D5', 'F5', 'E5', '-', 'C5', 'A4', 'E5', '-', '-', '-'],
      bass: ['A2', 'A2', 'A3', 'A2', 'F2', 'F2', 'F3', 'F2', 'C3', 'C3', 'C4', 'C3', 'E3', 'E3', 'E4', 'E3',
             'A2', 'A2', 'A3', 'A2', 'F2', 'F2', 'F3', 'F2', 'G2', 'G2', 'G3', 'G2', 'E3', 'E3', 'E3', 'E3'],
      drum: 'kk-h-s-hkk-h-s-hkk-h-s-hkk-h-sk'
    },
    s4: {
      bpm: 144, leadType: 'square', bassType: 'triangle',
      lead: ['G4', 'A4', 'B4', 'D5', 'B4', 'A4', 'G4', '-', 'E4', 'G4', 'A4', 'C5', 'A4', 'G4', 'E4', '-',
             'D5', '-', 'C5', 'B4', 'D5', '-', 'B4', 'A4', 'G4', 'A4', 'B4', 'C5', 'D5', '-', '-', '-'],
      bass: ['G2', '-', 'D3', '-', 'G2', '-', 'D3', '-', 'C3', '-', 'G3', '-', 'C3', '-', 'G3', '-',
             'E3', '-', 'B2', '-', 'E3', '-', 'B2', '-', 'C3', '-', 'D3', '-', 'G2', '-', '-', '-'],
      drum: 'k-h-h-k-s-h-h-k-k-h-h-s-h-h-s-s'
    },
    s5: {
      bpm: 128, leadType: 'square', bassType: 'square',
      lead: ['D4', 'F4', 'G4', 'A4', 'G4', 'F4', 'D4', '-', 'C4', 'D4', 'F4', 'A4', 'G4', '-', '-', '-',
             'A4', 'A4', 'C5', 'A4', 'G4', 'F4', 'G4', 'A4', 'G4', 'F4', 'D4', 'C4', 'D4', '-', '-', '-'],
      bass: ['D2', 'D2', 'A2', 'D2', 'F2', 'F2', 'C3', 'F2', 'G2', 'G2', 'D3', 'G2', 'A2', 'A2', 'E3', 'A2',
             'D2', 'D2', 'A2', 'D2', 'F2', 'F2', 'C3', 'F2', 'G2', 'A2', 'D2', 'A2', 'D2', '-', '-', '-'],
      drum: 'k---s---k---s---k---s---k---s-sc'
    },
    s6: {
      bpm: 136, leadType: 'triangle', bassType: 'square',
      lead: ['E4', '-', 'B4', 'C5', 'B4', 'A4', 'B4', '-', 'G4', 'A4', 'B4', '-', 'E5', '-', 'D5', 'B4',
             'C5', '-', 'B4', 'A4', 'G4', 'A4', 'B4', 'C5', 'B4', '-', 'A4', 'G4', 'E4', '-', '-', '-'],
      bass: ['E2', '-', 'B2', '-', 'E2', '-', 'B2', '-', 'C3', '-', 'G2', '-', 'C3', '-', 'G2', '-',
             'A2', '-', 'E3', '-', 'A2', '-', 'E3', '-', 'B2', '-', 'F3', '-', 'B2', '-', '-', '-'],
      drum: 'k-----s-----k---h---k-----s-----h---h-'
    },
    s7: {
      bpm: 168, leadType: 'sawtooth', bassType: 'square',
      lead: ['E5', '-', 'E5', 'D5', 'E5', 'G5', '-', 'E5', 'D5', 'C5', 'D5', '-', 'B4', '-', '-', '-',
             'A5', '-', 'A5', 'G5', 'A5', 'C6', '-', 'A5', 'G5', 'F5', 'G5', '-', 'E5', '-', '-', '-'],
      bass: ['E2', 'E2', 'E2', 'E3', 'E2', 'E2', 'E2', 'E3', 'C2', 'C2', 'C2', 'C3', 'C2', 'C2', 'C2', 'C3',
             'A2', 'A2', 'A2', 'A3', 'A2', 'A2', 'A2', 'A3', 'B2', 'B2', 'B2', 'B3', 'B2', 'B2', 'B2', 'B3'],
      drum: 'k-sk-skk-sk-skk-sk-skk-sk-skk-ss'
    },
    s8: {
      bpm: 146, leadType: 'triangle', bassType: 'triangle',
      lead: ['G4', 'B4', 'D5', 'G5', 'D5', 'B4', 'G4', '-', 'A4', 'C5', 'E5', 'A5', 'E5', 'C5', 'A4', '-',
             'B4', 'D5', 'G5', 'B5', 'G5', 'D5', 'B4', 'D5', 'C5', 'A4', 'G4', 'E4', 'D4', '-', '-', '-'],
      bass: ['G2', '-', 'D3', '-', 'G2', '-', 'D3', '-', 'A2', '-', 'E3', '-', 'A2', '-', 'E3', '-',
             'B2', '-', 'F3', '-', 'B2', '-', 'F3', '-', 'C3', '-', 'G3', '-', 'D3', '-', '-', '-'],
      drum: 'k-h-s-h-k-h-s-h-k-h-s-h-k-h-s-sh'
    },
    fortress: {
      bpm: 156, leadType: 'sawtooth', bassType: 'square',
      lead: ['D4', 'D4', 'F4', 'D4', 'A4', '-', 'G4', 'F4', 'D4', 'E4', 'F4', 'E4', 'D4', '-', '-', '-',
             'D5', 'C5', 'A4', 'G4', 'F4', 'G4', 'A4', 'C5', 'D5', '-', 'A4', 'F4', 'D4', '-', '-', '-'],
      bass: ['D2', 'D2', 'D3', 'D2', 'A2', 'A2', 'A3', 'A2', 'Bb2', 'Bb2', 'Bb3', 'Bb2', 'A2', 'A2', 'A3', 'A2',
             'D2', 'D2', 'D3', 'D2', 'F2', 'F2', 'F3', 'F2', 'G2', 'G2', 'G3', 'G2', 'A2', 'A2', 'A2', 'A2'],
      drum: 'kk-s-k-kk-s-k-kk-s-k-kk-s-k-sk'
    },
    boss: {
      bpm: 172, leadType: 'square', bassType: 'square',
      lead: ['A4', 'A4', 'C5', 'E5', 'A5', '-', 'G5', 'E5', 'F5', 'E5', 'D5', 'C5', 'B4', 'C5', 'D5', 'E5',
             'F5', 'F5', 'A5', 'C6', 'A5', 'F5', 'E5', 'D5', 'C5', 'D5', 'E5', 'F5', 'E5', 'D5', 'C5', 'B4'],
      bass: ['A2', 'A2', 'A2', 'A2', 'F2', 'F2', 'F2', 'F2', 'C3', 'C3', 'C3', 'C3', 'G2', 'G2', 'G2', 'G2',
             'A2', 'A2', 'A2', 'A2', 'F2', 'F2', 'F2', 'F2', 'G2', 'G2', 'G2', 'G2', 'E2', 'E2', 'E2', 'E2'],
      drum: 'kk-skk-skk-skk-skk-skk-skk-sksk'
    },
    victory: {
      bpm: 150, leadType: 'square', bassType: 'triangle',
      lead: ['C5', 'C5', 'C5', 'E5', 'G5', '-', 'E5', 'G5', 'C6', '-', '-', '-', 'G5', 'E5', 'C5', '-',
             'D5', 'E5', 'F5', 'G5', 'A5', 'G5', 'F5', 'E5', 'D5', '-', 'C5', '-', '-', '-', '-'],
      bass: ['C3', 'C3', 'G2', 'G2', 'C3', 'C3', 'G2', 'G2', 'C3', '-', 'G2', '-', 'C3', 'G2', 'C3', '-',
             'F2', 'F2', 'C3', 'C3', 'G2', 'G2', 'D3', 'D3', 'G2', '-', 'C3', '-', '-', '-', '-'],
      drum: 'k-h-s-hk-h-s-hk-h-s-hk-h-s-hkkk'
    },
    gameover: {
      bpm: 96, leadType: 'triangle', bassType: 'triangle',
      lead: ['E4', '-', '-', '-', 'D4', '-', '-', '-', 'C4', '-', '-', '-', 'B3', '-', '-', '-',
             'C4', '-', '-', '-', 'D4', '-', '-', '-', 'E4', '-', '-', '-', '-', '-', '-', '-'],
      bass: ['A2', '-', '-', '-', 'G2', '-', '-', '-', 'F2', '-', '-', '-', 'E2', '-', '-', '-',
             'F2', '-', '-', '-', 'G2', '-', '-', '-', 'A2', '-', '-', '-', '-', '-', '-', '-'],
      drum: '--------------------------------'
    }
  };

  function scheduleStep (track, s, t) {
    var spb = 60 / track.bpm / 4; // 16th duration
    var lead = track.lead[s % track.lead.length];
    var bass = track.bass[s % track.bass.length];
    var drum = track.drum[s % track.drum.length];
    if (lead && lead !== '-' && lead !== '.') {
      tone({ type: track.leadType || 'square', freq: freq(lead), dur: spb * 1.7, vol: 0.075, at: t - ctx.currentTime, bus: musicGain });
    }
    if (bass && bass !== '-' && bass !== '.') {
      tone({ type: track.bassType || 'triangle', freq: freq(bass), dur: spb * 1.8, vol: 0.09, at: t - ctx.currentTime, bus: musicGain });
    }
    if (drum === 'k') tone({ type: 'triangle', freq: 150, slide: 45, dur: 0.09, vol: 0.16, at: t - ctx.currentTime, bus: musicGain });
    else if (drum === 's') { noise({ freq: 1800, dur: 0.07, vol: 0.09, at: t - ctx.currentTime, bus: musicGain }); tone({ type: 'triangle', freq: 240, dur: 0.05, vol: 0.07, at: t - ctx.currentTime, bus: musicGain }); }
    else if (drum === 'h') noise({ filter: 'highpass', freq: 6000, dur: 0.03, vol: 0.05, at: t - ctx.currentTime, bus: musicGain });
  }

  function music (trackName) {
    if (!ensure()) return;
    if (currentTrack === trackName) return;
    stopMusic();
    var track = TRACKS[trackName];
    if (!track) return;
    currentTrack = trackName;
    step = 0;
    nextNoteTime = ctx.currentTime + 0.06;
    seqTimer = setInterval(function () {
      if (!ctx || ctx.state !== 'running') return;
      var spb = 60 / track.bpm / 4;
      while (nextNoteTime < ctx.currentTime + 0.14) {
        scheduleStep(track, step, nextNoteTime);
        nextNoteTime += spb;
        step++;
      }
    }, 30);
  }

  function stopMusic () {
    if (seqTimer) { clearInterval(seqTimer); seqTimer = null; }
    currentTrack = null;
  }

  function setMuted (m) {
    muted = !!m;
    if (master) master.gain.value = muted ? 0 : 0.55;
  }

  window.SoundSynth = {
    init: resume,
    resume: resume,
    sfx: sfx,
    music: music,
    stopMusic: stopMusic,
    setMuted: setMuted,
    isMuted: function () { return muted; },
    trackNames: function () { return Object.keys(TRACKS); }
  };
})();