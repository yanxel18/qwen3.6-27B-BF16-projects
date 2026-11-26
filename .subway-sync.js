// Mirrors subway-rush.html into the inline <script type="text/html" id="tpl-subway">
// template in nova-os.html. subway-rush.html is the source of truth; run
// `node nova-os/.subway-sync.js` after editing it.
//
// subway-rush.html is special among the embedded games: it loads three.js
// from a CDN, so the page contains TWO literal closing script tags (the CDN
// loader tag and the final game script). Every internal closing tag is stored
// as __NOVA_SCRIPT_END__; readGameDoc restores ALL occurrences (split/join) at
// load time. The template's own terminator stays a real closing tag and is
// located via the "</html>\n</script>" sequence so a stray internal tag can
// never truncate the template.
const fs = require('fs');
const dir = __dirname;
const TOKEN = '__NOVA_SCRIPT_END__';
const closeTag = '</scr' + 'ipt>';
function die(msg) {
  console.error(msg);
  process.exit(2);
}
const nwRaw = fs.readFileSync(dir + '/nova-os.html', 'utf8');
let sub = fs
  .readFileSync(dir + '/subway-rush.html', 'utf8')
  .replace(/\r\n/g, '\n')
  .replace(/\s+$/, '');
if (!sub.endsWith('</html>')) die('subway-rush.html does not end with </html>');
if (!sub.includes(closeTag)) die('no closing script tag found in subway-rush.html');
// tokenize EVERY literal closing script tag (CDN loader + game script);
// readGameDoc turns them all back at load time
const doc = sub.split(closeTag).join(TOKEN);
if (doc.includes(closeTag)) die('internal closing tag survived tokenization');
const openTag = '<script type="text/html" id="tpl-subway">';
const i = nwRaw.indexOf(openTag);
if (i < 0) die('template opening tag not found (was tpl-subway ever added?)');
// the template truly ends at the first "</html>\n</script>" after the opener
const endMarker = '</html>\n' + closeTag;
const e = nwRaw.indexOf(endMarker, i);
if (e < 0) die('template terminator (</html>\\n</script>) not found');
if (nwRaw.indexOf('</html>', i) !== e)
  die('unexpected </html> before the template terminator');
const k = e + '</html>\n'.length; // index of the terminating </script>
const out =
  nwRaw.slice(0, i) + openTag + '\n' + doc + '\n' + closeTag + nwRaw.slice(k + closeTag.length);
// post-check: between the new opener and its terminator there must be no
// literal closing tag left (only the terminator itself)
const cStart = out.indexOf(openTag);
const cEnd = out.indexOf(endMarker, cStart) + '</html>\n'.length;
const inner = out.slice(cStart, cEnd);
if (inner.includes(closeTag)) die('post-check failed: literal </script> inside template');
fs.writeFileSync(dir + '/nova-os.html', out);
console.log(
  'synced: template body',
  cEnd - cStart - openTag.length - closeTag.length - 2,
  'chars;',
  (inner.match(new RegExp(TOKEN, 'g')) || []).length,
  'tokens restored at load',
);
