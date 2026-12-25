// Extract FULL skeleton (hierarchy + rest transforms) from Warframe GLB exports,
// and cross-check against studio/universal-bones.json.
import { readFileSync, writeFileSync } from 'node:fs';

const STUDIO = 'C:/Users/yan/Documents/deepseek-harness/default-workspace/studio';
const files = process.argv.slice(2);

function parseGlb(path) {
  const buf = readFileSync(path);
  const jsonLen = buf.readUInt32LE(12);
  return JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
}

function nodeParentIndex(nodes) {
  const parent = new Array(nodes.length).fill(-1);
  nodes.forEach((n, i) => {
    for (const c of n.children || []) parent[c] = i;
  });
  return parent;
}

const universal = JSON.parse(readFileSync(STUDIO + '/universal-bones.json', 'utf8'));
const universalSet = new Set(universal);

const allOut = {};

for (const file of files) {
  const glb = parseGlb(file);
  const nodes = glb.nodes || [];
  const parent = nodeParentIndex(nodes);

  const out = { nodes: nodes.length, meshes: (glb.meshes || []).length, skins: (glb.skins || []).length, skeletons: [] };

  for (const skin of glb.skins || []) {
    const bones = (skin.joints || []).map((idx) => {
      const n = nodes[idx] || {};
      const p = parent[idx];
      const pname = p >= 0 ? (nodes[p].name || null) : null;
      return {
        name: n.name || null,
        index: idx,
        parent: pname,
        translation: n.translation || null,
        rotation: n.rotation || null,
        scale: n.scale || null,
        matrix: n.matrix || null,
        hasChildren: (n.children || []).length > 0,
      };
    });
    out.skeletons.push({
      skinName: skin.name || null,
      jointCount: bones.length,
      inverseBindMatricesPresent: !!skin.inverseBindMatrices,
      bones,
    });
  }
  allOut[file] = out;

  // cross-check vs universal
  const allNames = new Set();
  for (const s of out.skeletons) for (const b of s.bones) if (b.name) allNames.add(b.name);
  const missing = universal.filter((n) => !allNames.has(n));
  const extra = [...allNames].filter((n) => !universalSet.has(n) && !n.startsWith('_'));
  console.log(`\n=== ${file} ===`);
  console.log(`nodes=${nodes.length} skins=${out.skins.length} total-bone-names=${allNames.size}`);
  console.log(`universal(89) missing here: ${missing.length} -> ${missing.join(', ') || '(none)'}`);
  console.log(`extra (non-universal) names: ${extra.length} -> ${extra.slice(0, 40).join(', ')}${extra.length > 40 ? ' ...' : ''}`);

  // print first skeleton hierarchy (indented)
  const s0 = out.skeletons[0];
  if (s0) {
    console.log(`\n-- first skin hierarchy (${s0.jointCount} joints) --`);
    const byName = new Map(s0.bones.map((b) => [b.name, b]));
    const roots = s0.bones.filter((b) => b.parent === null || !byName.has(b.parent));
    const printTree = (b, depth) => {
      const kids = s0.bones.filter((k) => k.parent === b.name);
      const t = b.translation ? b.translation.map((x) => x.toFixed(3)).join(',') : '';
      console.log('  '.repeat(depth) + `${b.name}${t ? '  @[' + t + ']' : ''}`);
      for (const k of kids) printTree(k, depth + 1);
    };
    for (const r of roots) printTree(r, 0);
  }
}

writeFileSync('C:/Users/yan/Documents/deepseek-harness/default-workspace/tennogen-reference/skeleton-raw.json', JSON.stringify(allOut, null, 2));
console.log('\nwrote tennogen-reference/skeleton-raw.json');
