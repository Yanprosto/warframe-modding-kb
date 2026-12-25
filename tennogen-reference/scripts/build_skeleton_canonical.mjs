// Build canonical skeleton hierarchy + rest-pose JSON from a Warframe GLB export.
// Excludes mesh nodes (nodes with a `mesh` property); bones = pure joint nodes.
import { readFileSync, writeFileSync } from 'node:fs';

const src = process.argv[2];
const out = process.argv[3] || 'skeleton-hierarchy.json';

const buf = readFileSync(src);
const jsonLen = buf.readUInt32LE(12);
const glb = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
const nodes = glb.nodes || [];

const parentIdx = new Array(nodes.length).fill(-1);
nodes.forEach((n, i) => { for (const c of n.children || []) parentIdx[c] = i; });

// choose the skin with the most joints
let best = null;
for (const s of glb.skins || []) {
  if (!best || (s.joints || []).length > best.joints.length) best = s;
}
const joints = best ? best.joints : [];

const bones = {};
const order = [];
const excluded = [];
for (const idx of joints) {
  const n = nodes[idx] || {};
  if (!n.name) continue;
  if (!/^(GAME_|ATT_)/.test(n.name)) { excluded.push(n.name); continue; }
  const p = parentIdx[idx];
  const pname = p >= 0 ? (nodes[p].name || null) : null;
  bones[n.name] = {
    parent: pname,
    translation: n.translation ? n.translation.map((x) => +x.toFixed(6)) : null,
    rotation: n.rotation ? n.rotation.map((x) => +x.toFixed(6)) : null,
    scale: n.scale ? n.scale.map((x) => +x.toFixed(6)) : null,
    childCount: (n.children || []).length,
  };
  order.push(n.name);
}

const result = {
  source: src.split('/').pop(),
  units: 'meters',
  boneCount: order.length,
  skinJointCount: joints.length,
  excludedNonBones: excluded,
  bones,
};

writeFileSync(out, JSON.stringify(result, null, 2));
console.log(`bones=${order.length} (skin joints=${joints.length}, excluded=${JSON.stringify(excluded)}) -> ${out}`);
// print parent-only tree summary (depth-limited) for sanity
const roots = order.filter((b) => !bones[b].parent);
for (const r of roots.slice(0, 1)) {
  const walk = (b, d) => {
    if (d > 2) return;
    console.log('  '.repeat(d) + b);
    for (const c of order) if (bones[c].parent === b) walk(c, d + 1);
  };
  walk(r, 0);
}
