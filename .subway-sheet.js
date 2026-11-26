// Regenerates a player model-sheet page for subway-rush.html: extracts the
// EXACT player-rig IIFE from the game file and wraps it in a three-view
// (front / side / back) viewer so outfit changes can be eyeballed without
// playing the game. The skateboard is hidden in the sheet so the sneakers
// are visible. Output goes to %TEMP%\subway-model-sheet.html (open it in any
// browser; needs internet for the three.js CDN).
//
// Usage: node nova-os/.subway-sheet.js [path-to-subway-rush.html]
const fs = require('fs');
const os = require('os');
const path = require('path');
const dir = __dirname;
const srcPath = process.argv[2] || path.join(dir, 'subway-rush.html');
const src = fs.readFileSync(srcPath, 'utf8');
const s = src.indexOf('const player = (() => {');
if (s < 0) {
  console.error('player rig IIFE not found in', srcPath);
  process.exit(2);
}
const e = src.indexOf('})();', s);
if (e < 0) {
  console.error('player rig IIFE end not found');
  process.exit(2);
}
const rig = src.slice(s, e + '})();'.length);
const sheet = `<!doctype html><html><head><meta charset="utf-8">
<title>subway model sheet</title>
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/0.156.0/three.min.js"
 onerror="document.write('<script src=&quot;https://cdn.jsdelivr.net/npm/three@0.156.0/build/three.min.js&quot;><\\/script>')"></script>
<style>body{margin:0;background:#dfe5ec}canvas{display:block}
.lbl{position:absolute;top:14px;font:bold 26px system-ui;color:#3a4656}</style></head>
<body>
<div class="lbl" style="left:18px">FRONT</div>
<div class="lbl" style="left:518px">SIDE</div>
<div class="lbl" style="left:1018px">BACK</div>
<canvas id="c" width="1500" height="750"></canvas>
<script>
var r=new THREE.WebGLRenderer({canvas:document.getElementById('c'),antialias:true});
r.setSize(1500,750,false);
var scene=new THREE.Scene();scene.background=new THREE.Color(0xdfe5ec);
scene.add(new THREE.HemisphereLight(0xffffff,0x9aa4b2,0.9));
var dl=new THREE.DirectionalLight(0xffffff,0.8);dl.position.set(3,6,4);scene.add(dl);
var dl2=new THREE.DirectionalLight(0xffffff,0.35);dl2.position.set(-4,3,-5);scene.add(dl2);
var grid=new THREE.GridHelper(8,16,0xb9c2cd,0xcdd4dd);scene.add(grid);
${rig}
player.board.visible=false;
var views=[
 ['front',0,1.95,-4.6,0,1.35,0],
 ['side',4.6,1.8,0.001,0,1.35,0],
 ['back',0,2.1,4.8,0,1.5,0]
];
for(var i=0;i<3;i++){
 var v=views[i];
 r.setViewport(i*500,0,500,750);
 r.setScissorTest(true);
 r.setScissor(i*500,0,500,750);
 var cam=new THREE.PerspectiveCamera(32,500/750,0.1,50);
 cam.position.set(v[1],v[2],v[3]);
 cam.lookAt(v[4],v[5],v[6]);
 r.render(scene,cam);
}
document.title='SHEET:ok';
</script></body></html>`;
const out = path.join(os.tmpdir(), 'subway-model-sheet.html');
fs.writeFileSync(out, sheet);
console.log('model sheet written:', out, '(rig chars:', rig.length + ')');
