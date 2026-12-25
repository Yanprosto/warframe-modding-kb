// Priority 2: cross-check fitment scale vs authoritative body heights.
// Derives display->codename from prime suit names (data-derived, no hand dict),
// then compares armor-fitments scales against reference body heights.
import { readFileSync } from 'node:fs';

const BASE = 'C:/Users/yan/Documents/deepseek-harness/default-workspace';
const read = (p) => JSON.parse(readFileSync(BASE + p, 'utf8'));

const codenameIdx = read('/tennogen-reference/codename-index.json');
const dims = read('/tennogen-reference/frame-dimensions.json');
const fits = read('/studio/armor-fitments.json');
const baseMeshes = read('/studio/warframe-base-meshes.json').suits;

// 1) display -> codename, from prime suit names (e.g. /Lotus/Powersuits/Runner/GaussPrime -> Gauss)
const displayToCodename = {};
for (const [codename, info] of Object.entries(codenameIdx)) {
  for (const suit of info.suits) {
    const seg = suit.split('/').pop();                 // e.g. "GaussPrime" or "Runner"
    const m = seg.match(/^(.+?)Prime$/);
    if (m) { displayToCodename[m[1]] = codename; break; }
  }
}
// direct matches (codename already == display)
for (const cn of Object.keys(codenameIdx)) if (!Object.values(displayToCodename).includes(cn)) {
  // if a frame-dimensions key matches this codename directly, map it
  if (dims[cn]) displayToCodename[cn] = cn;
}

// 2) codename -> base mesh (from base_meshes), and base mesh -> reference height (m)
const codenameToBaseMesh = {};
for (const [cn, info] of Object.entries(codenameIdx)) {
  codenameToBaseMesh[cn] = info.base_meshes[0] || null;
}
const meshToHeight = {};
for (const [display, cn] of Object.entries(displayToCodename)) {
  if (!dims[display]) continue;
  const mesh = codenameToBaseMesh[cn];
  if (!mesh) continue;
  // find height from the largest body obj in that display's dims
  const bodies = Object.values(dims[display] || {}).filter((d) => d.size_m);
  if (!bodies.length) continue;
  const h = Math.max(...bodies.map((b) => b.size_m[1]));
  meshToHeight[mesh] = h;
}

console.log('display->codename mapped:', Object.keys(displayToCodename).length);
console.log('base mesh -> height mapped:', Object.keys(meshToHeight).length);

// 3) for each deco, collect fitment scale on base bodies -> check correlation with height
const decos = fits.decos || fits;   // armor-fitments.json is {decos:{...}}
const decoMap = decos.decos || decos;
const byBody = {};   // mesh -> {scales:[], height}
let entryCount = 0, matchedEntry = 0;
for (const [deco, info] of Object.entries(decoMap)) {
  for (const e of info.entries || []) {
    entryCount++;
    const m = e.mesh, s = e.scale;
    if (!meshToHeight[m]) continue;
    matchedEntry++;
    byBody[m] = byBody[m] || { scales: [], height: meshToHeight[m] };
    byBody[m].scales.push(s);
  }
}
console.log(`fitment entries total=${entryCount}, on base bodies=${matchedEntry}`);
console.log('\nBase body -> height (m) | fitment scale (min/median/max) | n');
const rows = Object.entries(byBody).sort((a, b) => a[1].height - b[1].height);
for (const [mesh, d] of rows) {
  const s = d.scales.sort((a, b) => a - b);
  const med = s[Math.floor(s.length / 2)];
  console.log(`  ${mesh.split('/').pop().padEnd(34)} ${d.height.toFixed(2)}m  [${s[0].toFixed(2)} / ${med.toFixed(2)} / ${s[s.length-1].toFixed(2)}]  n=${s.length}`);
}

// correlation: height vs median scale
const xs = rows.map((r) => r[1].height), ys = rows.map((r) => { const s = r[1].scales.sort((a,b)=>a-b); return s[Math.floor(s.length/2)]; });
const mx = xs.reduce((a,b)=>a+b,0)/xs.length, my = ys.reduce((a,b)=>a+b,0)/ys.length;
let cov=0,vx=0; for(let i=0;i<xs.length;i++){cov+=(xs[i]-mx)*(ys[i]-my);vx+=(xs[i]-mx)**2;}
console.log(`\ncorrelation(height, median scale) = ${(cov/Math.sqrt(vx*ys.reduce((a,b)=>a+(b-my)**2,0))).toFixed(3)} over ${xs.length} base bodies`);
