// Mirrors space-impact.html into the inline <script type="text/html" id="tpl-space">
// template in nova-os.html. space-impact.html is the source of truth; run
// `node nova-os/.si-sync.js` after editing it. Same convention as .fw-sync.js:
// the game doc's final </script> is stored as __NOVA_SCRIPT_END__ so the
// template itself stays parseable (restored by readGameDoc at load time).
const fs = require('fs');
const dir = __dirname;
const TOKEN = '__NOVA_SCRIPT_END__';
const closeTag = '</scr' + 'ipt>';
const nwRaw = fs.readFileSync(dir + '/nova-os.html', 'utf8');
let si = fs
  .readFileSync(dir + '/space-impact.html', 'utf8')
  .replace(/\r\n/g, '\n')
  .replace(/\s+$/, '');
if (!si.endsWith('</html>')) {
  console.error('space-impact.html does not end with </html>');
  process.exit(2);
}
// tokenize the LAST closing script tag (the page's own game script)
const lastClose = si.lastIndexOf(closeTag);
if (lastClose < 0) {
  console.error('no closing script tag found in space-impact.html');
  process.exit(2);
}
const doc = si.slice(0, lastClose) + TOKEN + si.slice(lastClose + closeTag.length);
const openTag = '<script type="text/html" id="tpl-space">';
const i = nwRaw.indexOf(openTag);
if (i < 0) {
  console.error('template opening tag not found (was tpl-space ever added?)');
  process.exit(2);
}
const k = nwRaw.indexOf(closeTag, i + openTag.length);
if (k < 0) {
  console.error('template closing marker not found');
  process.exit(2);
}
// sanity: no other template-closing region may start inside ours
const nextTplAfter = nwRaw.indexOf('<script type="text/html"', i + openTag.length);
if (nextTplAfter !== -1 && nextTplAfter < k) {
  console.error('unexpected: another template starts before this one ends');
  process.exit(2);
}
const out =
  nwRaw.slice(0, i) + openTag + '\n' + doc + '\n' + closeTag + nwRaw.slice(k + closeTag.length);
fs.writeFileSync(dir + '/nova-os.html', out);
console.log('synced: replaced', k - i, 'chars with', 1 + doc.length, 'chars');
