// Forward-kinematics: compute world-space positions of every bone from a
// canonical skeleton JSON (build_skeleton_canonical.mjs output).
// Also reports L/R mirror pairs and the mirror transform.
import { readFileSync, writeFileSync } from 'node:fs';

const src = process.argv[2];
const out = process.argv[3];

const sk = JSON.parse(readFileSync(src, 'utf8'));
const bones = sk.bones;

// quaternion ops (glTF order [x,y,z,w])
function qmul(a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}
function qrotate(q, v) {
  const [qx, qy, qz, qw] = q, [x, y, z] = v;
  // v' = v + 2w*(qxyz x v) + 2*(qxyz x (qxyz x v))
  const cx = qy * z - qz * y, cy = qz * x - qx * z, cz = qx * y - qy * x; // qxyz x v
  const cx2 = qy * cz - qz * cy, cy2 = qz * cx - qx * cz, cz2 = qx * cy - qy * cx; // qxyz x (qxyz x v)
  return [x + 2 * qw * cx + 2 * cx2, y + 2 * qw * cy + 2 * cy2, z + 2 * qw * cz + 2 * cz2];
}

// topological order: parents before children
const names = Object.keys(bones);
const order = [];
const visited = new Set();
function visit(n) {
  if (visited.has(n) || !bones[n]) return;
  const p = bones[n].parent;
  if (p && bones[p] && !visited.has(p)) visit(p);
  visited.add(n);
  order.push(n);
}
for (const n of names) visit(n);

// world transform per bone
const world = {}; // name -> {pos:[..], rot:[..]}
for (const n of order) {
  const b = bones[n];
  const localT = b.translation || [0, 0, 0];
  const localR = b.rotation || [0, 0, 0, 1];
  if (b.parent && bones[b.parent]) {
    const pw = world[b.parent];
    world[n] = {
      pos: pw.pos.map((p, i) => p + qrotate(pw.rot, localT)[i]),
      rot: qmul(pw.rot, localR),
    };
  } else {
    world[n] = { pos: [...localT], rot: [...localR] };
  }
}

// L/R mirror pairs: same name with L1/R1 swapped, same parent
const mirrorPairs = [];
for (const n of order) {
  let m = null;
  if (n.includes('_L1_')) m = n.replace('_L1_', '_R1_');
  else if (n.includes('_R1_')) m = n.replace('_R1_', '_L1_');
  if (!m || !bones[m]) continue;
  // parents must also be L/R mirrors (or both null)
  const pn = bones[n].parent, pm = bones[m].parent;
  const parentMirror = (pn === null && pm === null) || (pn && pm && pn.replace(/_L1_/,'_R1_') === pm);
  if (parentMirror && n.includes('_L1_')) mirrorPairs.push([n, m]);
}

const result = {
  source: sk.source,
  units: sk.units,
  boneCount: order.length,
  world: Object.fromEntries(order.map((n) => [n, {
    pos: world[n].pos.map((x) => +x.toFixed(6)),
    parent: bones[n].parent,
  }])),
  mirrorPairs: mirrorPairs.map(([l, r]) => {
    const lp = world[l].pos, rp = world[r].pos;
    return {
      L: l, R: r,
      L_pos: lp.map((x) => +x.toFixed(6)),
      R_pos: rp.map((x) => +x.toFixed(6)),
      // mirror should be: X sign-flipped, Y/Z equal
      X_mirror_ok: Math.abs(lp[0] + rp[0]) < 1e-4,
      Y_equal: Math.abs(lp[1] - rp[1]) < 1e-4,
      Z_equal: Math.abs(lp[2] - rp[2]) < 1e-4,
    };
  }),
};

if (out) writeFileSync(out, JSON.stringify(result, null, 2));
console.log(`world positions computed for ${order.length} bones`);
console.log(`mirror pairs: ${mirrorPairs.length}`);
// print a few key bones
for (const n of ['GAME_C1_ROOT', 'GAME_C1_HIP1', 'GAME_C1_SPINE5', 'GAME_C1_HEAD1', 'ATT_L1_SHOULDERARMOUR', 'ATT_R1_SHOULDERARMOUR', 'GAME_L1_LEG1', 'GAME_R1_LEG1', 'GAME_L1_ARM3', 'GAME_L1_WEAPON1']) {
  if (world[n]) console.log(`  ${n.padEnd(26)} pos=[${world[n].pos.map((x) => x.toFixed(4)).join(', ')}]`);
}
if (out) console.log(`wrote ${out}`);
