// Extract mesh AABB bounds from Warframe GLB exports (binary POSITION accessors).
// Output: per-GLB min/max/size/center in meters.
import { readFileSync } from 'node:fs';

function glbBounds(path) {
  const buf = readFileSync(path);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  // BIN chunk follows JSON chunk (4-byte aligned)
  const binChunkOff = 20 + jsonLen;
  const binDataOff = binChunkOff + 8; // skip chunk length + type

  const bufViews = json.bufferViews || [];
  const accs = json.accessors || [];
  let allMin = [Infinity, Infinity, Infinity], allMax = [-Infinity, -Infinity, -Infinity];
  let vertTotal = 0;

  for (const mesh of json.meshes || []) {
    for (const prim of mesh.primitives || []) {
      const posIdx = prim.attributes && prim.attributes.POSITION;
      if (posIdx === undefined) continue;
      const acc = accs[posIdx];
      const bv = bufViews[acc.bufferView];
      const byteOffset = binDataOff + (bv.byteOffset || 0) + (acc.byteOffset || 0);
      const count = acc.count;
      const isFloat = acc.componentType === 5126;
      if (!isFloat) continue; // only float32 VEC3 expected
      vertTotal += count;
      for (let i = 0; i < count; i++) {
        const x = buf.readFloatLE(byteOffset + i * 12);
        const y = buf.readFloatLE(byteOffset + i * 12 + 4);
        const z = buf.readFloatLE(byteOffset + i * 12 + 8);
        if (x < allMin[0]) allMin[0] = x; if (y < allMin[1]) allMin[1] = y; if (z < allMin[2]) allMin[2] = z;
        if (x > allMax[0]) allMax[0] = x; if (y > allMax[1]) allMax[1] = y; if (z > allMax[2]) allMax[2] = z;
      }
    }
  }
  if (vertTotal === 0) return null;
  const size = allMax.map((m, i) => m - allMin[i]);
  const center = allMin.map((m, i) => (m + allMax[i]) / 2);
  return { verts: vertTotal, min: allMin.map((x) => +x.toFixed(4)), max: allMax.map((x) => +x.toFixed(4)), size: size.map((x) => +x.toFixed(4)), center: center.map((x) => +x.toFixed(4)) };
}

for (const p of process.argv.slice(2)) {
  const r = glbBounds(p);
  if (!r) { console.log(`${p.split('/').pop().padEnd(40)} (no POSITION data)`); continue; }
  console.log(`${p.split('/').pop().padEnd(40)} size=[${r.size.join(', ')}] m  center=[${r.center.join(', ')}]  verts=${r.verts}`);
}
