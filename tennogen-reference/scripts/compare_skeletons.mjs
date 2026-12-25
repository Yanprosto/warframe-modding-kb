// Compare exported frame skeletons against the universal 86-bone set.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const universal = JSON.parse(readFileSync('C:/Users/yan/Documents/deepseek-harness/default-workspace/tennogen-reference/skeleton-hierarchy.json', 'utf8'));
const uniSet = new Set(Object.keys(universal.bones));
const ROOT = 'C:/Users/yan/Documents/deepseek-harness/default-workspace/tennogen-reference/export-more';

function boneNames(glbPath) {
  const buf = readFileSync(glbPath);
  const jsonLen = buf.readUInt32LE(12);
  const glb = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  const names = new Set();
  for (const skin of glb.skins || []) for (const j of skin.joints || []) {
    const n = glb.nodes[j];
    if (n && n.name && /^(GAME_|ATT_)/.test(n.name)) names.add(n.name);
  }
  return names;
}

function walk(dir, out) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (e.toLowerCase().endsWith('.glb')) out.push(p);
  }
  return out;
}

for (const frame of readdirSync(ROOT)) {
  const dir = join(ROOT, frame);
  if (!statSync(dir).isDirectory()) continue;
  const glbs = walk(dir, []);
  // pick body glbs (prefer *Body*_skel, else largest)
  const bodies = glbs.filter((g) => /Body/.test(g) || /_skel\.glb$/.test(g) && !/Helmet|Cloth|Dangle|Skirt|Flap|Extras/.test(g));
  for (const b of bodies.slice(0, 3)) {
    const names = boneNames(b);
    const extra = [...names].filter((n) => !uniSet.has(n));
    const missing = [...uniSet].filter((n) => !names.has(n));
    console.log(`${frame.padEnd(10)} ${b.split('\\').pop().padEnd(40)} bones=${String(names.size).padStart(3)} extra=${extra.length} missing=${missing.length}`);
    if (extra.length) console.log(`    EXTRA: ${extra.join(', ')}`);
  }
}
