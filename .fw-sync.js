const fs = require('fs');
const dir = __dirname;
const TOKEN = '__NOVA_SCRIPT_END__';
const nwRaw = fs.readFileSync(dir + '/nova-os.html', 'utf8');
const fw = fs
  .readFileSync(dir + '/firewall.html', 'utf8')
  .replace(/\r\n/g, '\n')
  .replace(/\s+$/, '');
if (!fw.endsWith('</html>')) {
  console.error('firewall.html does not end with </html>');
  process.exit(2);
}
const doc = fw.replace('</scr' + 'ipt>', TOKEN);
const openTag = '<script type="text/html" id="tpl-firewall">';
const i = nwRaw.indexOf(openTag);
if (i < 0) {
  console.error('template opening tag not found');
  process.exit(2);
}
const endMarker = '</html>\n</scr' + 'ipt>';
const k = nwRaw.indexOf(endMarker, i + openTag.length);
if (k < 0) {
  console.error('template closing marker not found');
  process.exit(2);
}
// sanity: exactly one other template-closing before ours belongs to subway, etc.
const nextTplAfter = nwRaw.indexOf('<script type="text/html"', i + openTag.length);
if (nextTplAfter !== -1 && nextTplAfter < k) {
  console.error('unexpected: another template starts before this one ends');
  process.exit(2);
}
const out =
  nwRaw.slice(0, i) +
  openTag +
  '\n' +
  doc +
  '\n</scr' +
  'ipt>' +
  nwRaw.slice(k + endMarker.length);
fs.writeFileSync(dir + '/nova-os.html', out);
console.log('synced: replaced', k - i, 'chars with', 1 + doc.length, 'chars');
