// Replay the GrnAmphis fitment calibration from skeleton data.
// Native: armor attaches to ATT_R1_LEG2ARMOUR; OverrideTable fitment for
// GaussDeluxeII = LocalPosition [0.17,-0.05,0.07], LocalRotation quat.
// Hypothesis: fitment ≈ bone-position delta (base vs deluxe) in local axes.
import { readFileSync } from 'node:fs';

const BASE = 'C:/Users/yan/Documents/deepseek-harness/default-workspace/tennogen-reference/export-all/Sapient/Lotus/Characters/Tenno/Sapient';
const baseGlb = BASE + '/SapientBody_skel.glb';
const deluxeGlb = BASE + '/GaussDeluxeII/GaussDeluxeIIBody_skel.glb';

function parseGlb(p) {
  const b = readFileSync(p);
  const jl = b.readUInt32LE(12);
  return JSON.parse(b.toString('utf8', 20, 20 + jl));
}
function qmul(a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz];
}
function qconj(q) { return [-q[0], -q[1], -q[2], q[3]]; }
function qrotate(q, v) {
  const [qx, qy, qz, qw] = q, [x, y, z] = v;
  const cx = qy*z-qz*y, cy = qz*x-qx*z, cz = qx*y-qy*x;
  const cx2 = qy*cz-qz*cy, cy2 = qz*cx-qx*cz, cz2 = qx*cy-qy*cx;
  return [x+2*qw*cx+2*cx2, y+2*qw*cy+2*cy2, z+2*qw*cz+2*cz2];
}

function fk(glbPath) {
  const glb = parseGlb(glbPath);
  const nodes = glb.nodes || [];
  const parent = new Array(nodes.length).fill(-1);
  nodes.forEach((n, i) => { for (const c of n.children || []) parent[c] = i; });
  // collect joints from the largest skin
  let joints = [];
  for (const s of glb.skins || []) if (s.joints.length > joints.length) joints = s.joints;
  const bones = {}; // name -> {idx, parent, translation, rotation}
  for (const idx of joints) {
    const n = nodes[idx]; if (!n || !n.name || !/^(GAME_|ATT_)/.test(n.name)) continue;
    bones[n.name] = { idx, parent: parent[idx] >= 0 ? (nodes[parent[idx]].name || null) : null, translation: n.translation || [0,0,0], rotation: n.rotation || [0,0,0,1] };
  }
  // topological order
  const order = []; const vis = new Set();
  const visit = (n) => { if (vis.has(n) || !bones[n]) return; const p = bones[n].parent; if (p && bones[p] && !vis.has(p)) visit(p); vis.add(n); order.push(n); };
  for (const n of Object.keys(bones)) visit(n);
  const world = {};
  for (const n of order) {
    const b = bones[n];
    if (b.parent && bones[b.parent]) {
      const pw = world[b.parent];
      world[n] = { pos: pw.pos.map((p,i)=>p+qrotate(pw.rot, b.translation)[i]), rot: qmul(pw.rot, b.rotation) };
    } else world[n] = { pos: [...b.translation], rot: [...b.rotation] };
  }
  return world;
}

const Wbase = fk(baseGlb);
const Wdeluxe = fk(deluxeGlb);

console.log('Native calibration (GrnAmphis R on GaussDeluxeII):');
console.log('  LocalPosition = [0.17, -0.05, 0.07]');
console.log('  LocalRotation = [-0.078204, -0.057913, -0.176567, 0.979466]\n');

const target = [0.17, -0.05, 0.07];
for (const [bone, sign] of [['ATT_R1_LEG2ARMOUR', 1], ['ATT_L1_LEG2ARMOUR', -1], ['ATT_R1_SHOULDERARMOUR', 1], ['ATT_C1_CHESTARMOUR', 0]]) {
  const bp = Wbase[bone], dp = Wdeluxe[bone];
  if (!bp || !dp) { console.log(`${bone}: missing`); continue; }
  // world delta (deluxe - base)
  const dw = dp.pos.map((v, i) => v - bp.pos[i]);
  // transform world delta into BASE bone local axes (fitment is authored relative to base bone)
  const dl = qrotate(qconj(bp.rot), dw);
  console.log(`${bone}`);
  console.log(`  base    world pos = [${bp.pos.map(x=>x.toFixed(4)).join(', ')}]`);
  console.log(`  deluxe  world pos = [${dp.pos.map(x=>x.toFixed(4)).join(', ')}]`);
  console.log(`  delta world     = [${dw.map(x=>x.toFixed(4)).join(', ')}]  |d|=${Math.hypot(...dw).toFixed(4)}`);
  console.log(`  delta base-local= [${dl.map(x=>x.toFixed(4)).join(', ')}]`);
  if (bone === 'ATT_R1_LEG2ARMOUR') {
    console.log(`  TARGET (native)  = [${target.join(', ')}]  |d|=${Math.hypot(...target).toFixed(4)}`);
    const err = dl.map((x, i) => x - target[i]);
    console.log(`  ERR delta_local - target = [${err.map(x=>x.toFixed(4)).join(', ')}]  |err|=${Math.hypot(...err).toFixed(4)}`);
  }
  console.log();
}
