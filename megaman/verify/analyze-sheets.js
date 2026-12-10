// MEGA-CORE 10 — reference-sheet cell analyzer.
// Decodes every reference/*.png with pure Node (zlib), finds the opaque
// sprite cells (connected components, merged), and prints a row/column grid
// report plus a JSON dump so the SheetArt manifest can be written by hand.
// Usage: node megaman/verify/analyze-sheets.js
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const REF = path.resolve(__dirname, '..', 'reference');

/* ---------------- minimal PNG decoder (8-bit, non-interlaced) -------- */
function decodePng (buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a png');
  let off = 8;
  let ihdr = null;
  const idat = [];
  let plte = null;
  let trns = null;
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.slice(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      ihdr = {
        w: data.readUInt32BE(0), h: data.readUInt32BE(4),
        depth: data[8], color: data[9], interlace: data[12]
      };
    } else if (type === 'PLTE') plte = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (!ihdr) throw new Error('no IHDR');
  if (ihdr.depth !== 8) throw new Error('bit depth ' + ihdr.depth + ' unsupported');
  const chan = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ihdr.color];
  if (!chan) throw new Error('color type ' + ihdr.color + ' unsupported');
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const bpp = chan;                       // 8-bit => bytes per pixel
  const out = Buffer.alloc(ihdr.w * ihdr.h * 4);

  // unfilter one scanline of `stride` bytes into `cur`, given `prev`
  function unfilter (filter, line, stride, prev, cur) {
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
      }
      cur[x] = v & 0xff;
    }
  }

  function put (x, y, cur, px) {
    let r, g, bl, al = 255;
    if (ihdr.color === 6) {
      r = cur[px * 4]; g = cur[px * 4 + 1]; bl = cur[px * 4 + 2]; al = cur[px * 4 + 3];
    } else if (ihdr.color === 2) {
      r = cur[px * 3]; g = cur[px * 3 + 1]; bl = cur[px * 3 + 2];
      // color-key transparency; some encoders store the 8-bit triple in the
      // low byte of each 16-bit tRNS sample, others in the high byte
      if (trns && trns.length >= 6 &&
          ((r === (trns.readUInt16BE(0) >> 8) &&
            g === (trns.readUInt16BE(2) >> 8) &&
            bl === (trns.readUInt16BE(4) >> 8)) ||
           (r === trns[1] && g === trns[3] && bl === trns[5]))) al = 0;
    } else if (ihdr.color === 3) {
      const i = cur[px] * 3;
      r = plte[i]; g = plte[i + 1]; bl = plte[i + 2];
      if (trns && cur[px] < trns.length) al = trns[cur[px]];
    } else if (ihdr.color === 0) {
      r = g = bl = cur[px];
    } else {
      r = g = bl = cur[px * 2]; al = cur[px * 2 + 1];
    }
    const o = (y * ihdr.w + x) * 4;
    out[o] = r; out[o + 1] = g; out[o + 2] = bl; out[o + 3] = al;
  }

  let p = 0;
  if (!ihdr.interlace) {
    const stride = ihdr.w * bpp;
    let prev = Buffer.alloc(stride);
    for (let y = 0; y < ihdr.h; y++) {
      const filter = raw[p++];
      const line = raw.slice(p, p + stride); p += stride;
      const cur = Buffer.alloc(stride);
      unfilter(filter, line, stride, prev, cur);
      for (let x = 0; x < ihdr.w; x++) put(x, y, cur, x);
      prev = cur;
    }
  } else {
    // Adam7: passes in order, each with its own grid + filter chain
    const A = [
      [0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4],
      [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2], [0, 0, 1, 1]
    ];
    for (let pass = 0; pass < 8; pass++) {
      const [xoff, yoff, xstep, ystep] = A[pass];
      const cols = Math.ceil((ihdr.w - xoff) / xstep);
      const rows = Math.ceil((ihdr.h - yoff) / ystep);
      if (cols <= 0 || rows <= 0) continue;
      const stride = cols * bpp;
      let prev = Buffer.alloc(stride);
      for (let ry = 0; ry < rows; ry++) {
        const filter = raw[p++];
        const line = raw.slice(p, p + stride); p += stride;
        const cur = Buffer.alloc(stride);
        unfilter(filter, line, stride, prev, cur);
        for (let rx = 0; rx < cols; rx++) {
          put(xoff + rx * xstep, yoff + ry * ystep, cur, rx);
        }
        prev = cur;
      }
    }
  }
  return { w: ihdr.w, h: ihdr.h, data: out };
}

/* ---------------- cell detection ------------------------------------- */
function cells (img, alphaMin, gap) {
  const { w, h, data } = img;
  const seen = new Uint8Array(w * h);
  const boxes = [];
  const stack = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (seen[i] || data[i * 4 + 3] <= alphaMin) continue;
      // flood fill (4-connected)
      stack.length = 0; stack.push(x, y); seen[i] = 1;
      let x0 = x, x1 = x, y0 = y, y1 = y;
      while (stack.length) {
        const cy = stack.pop(), cx = stack.pop();
        if (cx < x0) x0 = cx; if (cx > x1) x1 = cx;
        if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
        for (let d = 0; d < 4; d++) {
          const nx = cx + [1, -1, 0, 0][d], ny = cy + [0, 0, 1, -1][d];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const ni = ny * w + nx;
          if (seen[ni] || data[ni * 4 + 3] <= alphaMin) continue;
          seen[ni] = 1; stack.push(nx, ny);
        }
      }
      boxes.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
    }
  }
  // merge boxes that touch within `gap` px on both axes
  let merged = true;
  while (merged) {
    merged = false;
    outer:
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const ax2 = a.x + a.w, ay2 = a.y + a.h;
        const bx2 = b.x + b.w, by2 = b.y + b.h;
        const ox = Math.min(ax2, bx2) - Math.max(a.x, b.x);
        const oy = Math.min(ay2, by2) - Math.max(a.y, b.y);
        const near = ox > -gap && oy > -gap;
        const overlap = ox > 0 && oy > 0;
        if (near || overlap) {
          boxes[i] = {
            x: Math.min(a.x, b.x), y: Math.min(a.y, b.y),
            w: Math.max(ax2, bx2) - Math.min(a.x, b.x),
            h: Math.max(ay2, by2) - Math.min(a.y, b.y)
          };
          boxes.splice(j, 1);
          merged = true;
          break outer;
        }
      }
    }
  }
  // group into rows by vertical overlap
  boxes.sort((a, b) => a.y - b.y || a.x - b.x);
  const rows = [];
  boxes.forEach((b) => {
    for (const r of rows) {
      if (b.y < r.y + r.h + gap && r.y < b.y + b.h + gap) { r.items.push(b); return; }
    }
    rows.push({ y: b.y, h: b.h, items: [b] });
  });
  rows.forEach((r) => r.items.sort((a, b) => a.x - b.x));
  rows.sort((a, b) => a.y - b.y);
  return rows;
}

/* ---------------- main ------------------------------------------------ */
const files = [];
(function walk (dir) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.png$/i.test(e.name)) files.push(p);
  });
})(REF);
files.sort();

const report = {};
files.forEach((f) => {
  const rel = path.relative(REF, f).replace(/\\/g, '/');
  const img = decodePng(fs.readFileSync(f));
  const rows = cells(img, 24, 2);
  report[rel] = { w: img.w, h: img.h, rows: rows.map((r) => ({
    y: r.y,
    cells: r.items.map((b) => [b.x, b.y, b.w, b.h])
  })) };
  console.log('\n== ' + rel + '  ' + img.w + 'x' + img.h + '  rows=' + rows.length);
  rows.forEach((r, ri) => {
    console.log('  row' + ri + ' y=' + r.y + ' (' + r.items.length + '): ' +
      r.items.map((b) => b.x + ',' + b.y + ' ' + b.w + 'x' + b.h).join(' | '));
  });
});

const out = path.resolve(__dirname, 'sheet-cells.json');
fs.writeFileSync(out, JSON.stringify(report, null, 1));
console.log('\nwrote ' + out);

/* Debug: ASCII alpha map of one sheet (DEBUG_SHEET=path/relative.png [step]). */
if (process.env.DEBUG_SHEET) {
  const target = path.isAbsolute(process.env.DEBUG_SHEET)
    ? process.env.DEBUG_SHEET : path.join(REF, process.env.DEBUG_SHEET);
  const img = decodePng(fs.readFileSync(target));
  const step = parseInt(process.env.DEBUG_STEP || '4', 10);
  console.log('\n== ASCII ' + target + ' ' + img.w + 'x' + img.h + ' step=' + step);
  let opaque = 0, faint = 0;
  for (let y = 0; y < img.h; y += step) {
    let line = '';
    for (let x = 0; x < img.w; x += step) {
      const a = img.data[(y * img.w + x) * 4 + 3];
      if (a > 128) { line += '#'; opaque++; }
      else if (a > 24) { line += '+'; faint++; }
      else line += '.';
    }
    console.log(String(y).padStart(4) + ' ' + line);
  }
  console.log('opaque-ish=' + opaque + ' faint-ish=' + faint);
}