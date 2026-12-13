/* ============================================================
   Pawville — palette.js
   HSL color harmony: 18 curated swatches, custom HSL sliders,
   5-stop tonal ramp derivation, SVG gradient stop helpers and
   contrast checks so features stay legible on Snow/Charcoal.
   ============================================================ */
(function () {
  'use strict';
  window.PAW = window.PAW || {};

  const SWATCHES = [
    { name: 'Cream',    h: 42,  s: 60, l: 88 },
    { name: 'Apricot',  h: 28,  s: 85, l: 72 },
    { name: 'Matcha',   h: 96,  s: 38, l: 62 },
    { name: 'Lavender', h: 268, s: 48, l: 76 },
    { name: 'Cocoa',    h: 24,  s: 45, l: 38 },
    { name: 'Slate',    h: 215, s: 18, l: 52 },
    { name: 'Coral',    h: 12,  s: 78, l: 66 },
    { name: 'Sky',      h: 200, s: 70, l: 64 },
    { name: 'Honey',    h: 38,  s: 82, l: 60 },
    { name: 'Berry',    h: 330, s: 58, l: 52 },
    { name: 'Mint',     h: 160, s: 48, l: 68 },
    { name: 'Charcoal', h: 270, s: 12, l: 25 },
    { name: 'Peach',    h: 20,  s: 90, l: 78 },
    { name: 'Indigo',   h: 248, s: 45, l: 44 },
    { name: 'Butter',   h: 50,  s: 88, l: 74 },
    { name: 'Sage',     h: 130, s: 22, l: 60 },
    { name: 'Plum',     h: 290, s: 38, l: 42 },
    { name: 'Snow',     h: 40,  s: 30, l: 92 },
  ];

  // Pack-unlocked extra swatches (economy.js references these by pack id).
  const PACK_SWATCHES = {
    'pastel-trio': [
      { name: 'Pastel Pink',  h: 340, s: 55, l: 84 },
      { name: 'Pastel Blue',  h: 210, s: 55, l: 82 },
      { name: 'Pastel Lilac', h: 270, s: 45, l: 84 },
    ],
    'sunset-gradient': [
      { name: 'Sunset Coral', h: 14,  s: 85, l: 64 },
      { name: 'Sunset Gold',  h: 36,  s: 90, l: 62 },
      { name: 'Sunset Dusk',  h: 280, s: 40, l: 48 },
    ],
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrapHue = (h) => ((h % 360) + 360) % 360;

  /* Derive the 5-stop tonal ramp from a base HSL without muddy grays. */
  function rampFor(base) {
    const h = wrapHue(num(base.h, 38));
    const s = clamp(num(base.s, 60), 0, 100);
    const l = clamp(num(base.l, 60), 4, 96);
    return {
      highlight: { h: wrapHue(h - 6), s: clamp(s - 6, 0, 100), l: clamp(l + 14, 4, 96) },
      base:      { h: h,               s: s,                   l: l },
      midShadow: { h: wrapHue(h + 10), s: clamp(s + 8, 0, 100), l: clamp(l - 12, 2, 96) },
      deepShadow:{ h: wrapHue(h + 16), s: clamp(s + 12, 0, 100), l: clamp(l - 24, 2, 96) },
      outline:   { h: wrapHue(h + 8), s: 28, l: 16 }, // hue-matched dark ink, never #000
    };
  }

  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }

  function css(c) {
    return 'hsl(' + wrapHue(c.h).toFixed(1) + ' ' + clamp(c.s, 0, 100).toFixed(1) + '% ' + clamp(c.l, 0, 100).toFixed(1) + '%)';
  }

  function cssA(c, a) {
    return 'hsl(' + wrapHue(c.h).toFixed(1) + ' ' + clamp(c.s, 0, 100).toFixed(1) + '% ' + clamp(c.l, 0, 100).toFixed(1) + '% / ' + a + ')';
  }

  // Approximate relative luminance of an HSL color (0..1).
  function luminance(c) {
    const s = clamp(c.s, 0, 100) / 100;
    const l = clamp(c.l, 0, 100) / 100;
    const k = (n) => (n + c.h / 30) % 12;
    const f = (n) => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    const lin = (v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    return 0.2126 * lin(f(0)) + 0.7152 * lin(f(8)) + 0.0722 * lin(f(4));
  }

  /* Contrast check: face ink, nose & mouth line stay legible on any coat.
     Light coats get dark hue-matched ink; dark coats get a soft light ink
     so outlines and features never disappear into the fur. */
  function faceInk(ramp) {
    const lum = luminance(ramp.base);
    const h = ramp.base.h;
    if (lum > 0.42) {
      return {
        dark: true,
        ink: css(ramp.outline),                       // L16 hue-matched ink
        nose: css(ramp.deepShadow),
        line: css(ramp.outline),
        stroke: css(ramp.outline),
      };
    }
    return {
      dark: false,
      ink: 'hsl(' + wrapHue(h + 8).toFixed(1) + ' 26% 88%)',
      nose: 'hsl(' + wrapHue(h + 22).toFixed(1) + ' 58% 76%)',
      line: 'hsl(' + wrapHue(h + 8).toFixed(1) + ' 24% 84%)',
      stroke: 'hsl(' + wrapHue(h + 8).toFixed(1) + ' 24% 40%)', // visible rim on dark coats
    };
  }

  // Iris palettes: 4 gradient options.
  const IRIS = {
    amber:  { light: '#FFE1A0', mid: '#E89A25', dark: '#9A5B12', css: ['#FFE1A0', '#E89A25', '#9A5B12'] },
    ocean:  { light: '#B5E4FF', mid: '#4E9BE0', dark: '#1F4E8C', css: ['#B5E4FF', '#4E9BE0', '#1F4E8C'] },
    moss:   { light: '#D8EFA8', mid: '#79A83D', dark: '#3E5F1E', css: ['#D8EFA8', '#79A83D', '#3E5F1E'] },
    violet: { light: '#EAD2FF', mid: '#9A6AD8', dark: '#4E2E8C', css: ['#EAD2FF', '#9A6AD8', '#4E2E8C'] },
  };

  function irisStops(eyeColor) {
    const p = IRIS[eyeColor] || IRIS.amber;
    return [
      { offset: '0%', color: p.css[0] },
      { offset: '55%', color: p.css[1] },
      { offset: '100%', color: p.css[2] },
    ];
  }

  // 3-stop fur gradient (head/body) derived from the ramp.
  function furGradientStops(ramp) {
    return [
      { offset: '0%', color: css(ramp.highlight) },
      { offset: '52%', color: css(ramp.base) },
      { offset: '100%', color: css(ramp.midShadow) },
    ];
  }

  function swatchForPack(packId) {
    return PACK_SWATCHES[packId] || [];
  }

  function allSwatches(ownedPacks) {
    let list = SWATCHES.slice();
    (ownedPacks || []).forEach((p) => { list = list.concat(swatchForPack(p)); });
    return list;
  }

  PAW.palette = {
    SWATCHES, PACK_SWATCHES, IRIS,
    rampFor, css, cssA, luminance, faceInk,
    irisStops, furGradientStops,
    swatchForPack, allSwatches,
  };
})();