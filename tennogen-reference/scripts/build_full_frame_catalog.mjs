// Build the complete frame-specific bone catalog from export-all/ GLBs.
// For each frame, find the base body (full skeleton, fewest extra bones),
// and diff its bone names against the universal 86.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'C:/Users/yan/Documents/deepseek-harness/default-workspace';
const universal = JSON.parse(readFileSync(BASE + '/tennogen-reference/skeleton-hierarchy.json', 'utf8')).bones;
const uniSet = new Set(Object.keys(universal));
const ROOT = BASE + '/tennogen-reference/export-all';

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
    try { if (statSync(p).isDirectory()) walk(p, out); else if (e.toLowerCase().endsWith('.glb')) out.push(p); } catch {}
  }
  return out;
}

const catalog = {};
const report = [];
for (const frame of readdirSync(ROOT).sort()) {
  const dir = join(ROOT, frame);
  if (!statSync(dir).isDirectory()) continue;
  const glbs = walk(dir, []);
  // candidates: full skeletons (>= 80 GAME_/ATT_ bones)
  const full = [];
  for (const g of glbs) {
    const names = boneNames(g);
    if (names.size >= 80) {
      const missing = [...uniSet].filter((n) => !names.has(n));
      const extra = [...names].filter((n) => !uniSet.has(n));
      full.push({ g, names, missing: missing.length, extra });
    }
  }
  if (!full.length) { report.push(`${frame}: no full body skeleton`); continue; }
  // base body = minimal MISSING universal bones (body has 0, helmet has 5), tie-break fewest extras
  full.sort((a, b) => a.missing - b.missing || a.extra.length - b.extra.length);
  const base = full[0];
  const extra = base.extra.slice().sort();
  const missing = [...uniSet].filter((n) => !base.names.has(n));
  const gname = base.g.split('\\').pop();
  catalog[frame] = {
    baseBody: gname,
    boneCount: base.names.size,
    extra,
    missing,
  };
  report.push(`${frame.padEnd(18)} ${gname.padEnd(32)} bones=${String(base.names.size).padStart(3)} extra=${extra.length}${extra.length ? ' -> ' + extra.join(',') : ''}`);
}

console.log(report.join('\n'));
console.log(`\nframes catalogued: ${Object.keys(catalog).length}`);
writeFileSync(BASE + '/tennogen-reference/frame-specific-bones-full.json', JSON.stringify(catalog, null, 2));
console.log('wrote frame-specific-bones-full.json');
