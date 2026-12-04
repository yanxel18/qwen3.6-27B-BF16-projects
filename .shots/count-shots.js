const fs = require('fs');
const s = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const refs = s.match(/src="screenshots\//g) || [];
console.log('total img refs:', refs.length);
const files = new Set(s.match(/screenshots\/[A-Za-z0-9._-]+\.png/g) || []);
console.log('unique screenshot files:', files.size);
const lightbox = (s.match(/<figure class="shot /g) || []).length;
console.log('figure.shot (lightbox items):', lightbox);
