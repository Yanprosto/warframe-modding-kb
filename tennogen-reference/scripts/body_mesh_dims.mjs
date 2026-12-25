// Batch: compute mesh bounds for all body GLBs across export-all/ (base/deluxe/prime/protoframe).
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'C:/Users/yan/Documents/deepseek-harness/default-workspace';
const ROOT = BASE + '/tennogen-reference/export-all';

function glbBounds(path) {
  const buf = readFileSync(path);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  const binDataOff = 20 + jsonLen + 8;
  const bufViews = json.bufferViews || [];
  const accs = json.accessors || [];
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity], vt = 0;
  for (const mesh of json.meshes || []) for (const prim of mesh.primitives || []) {
    const pi = prim.attributes && prim.attributes.POSITION;
    if (pi === undefined) continue;
    const acc = accs[pi], bv = bufViews[acc.bufferView];
    if (acc.componentType !== 5126) continue;
    const off = binDataOff + (bv.byteOffset || 0) + (acc.byteOffset || 0);
    for (let i = 0; i < acc.count; i++) {
      const x = buf.readFloatLE(off + i * 12), y = buf.readFloatLE(off + i * 12 + 4), z = buf.readFloatLE(off + i * 12 + 8);
      if (x < mn[0]) mn[0] = x; if (y < mn[1]) mn[1] = y; if (z < mn[2]) mn[2] = z;
      if (x > mx[0]) mx[0] = x; if (y > mx[1]) mx[1] = y; if (z > mx[2]) mx[2] = z;
      vt++;
    }
  }
  if (!vt) return null;
  return { verts: vt, size: mx.map((m, i) => +(m - mn[i]).toFixed(4)), center: mn.map((m, i) => +((m + mx[i]) / 2).toFixed(4)) };
}

function walk(d, out) {
  for (const e of readdirSync(d)) {
    const p = join(d, e);
    try { if (statSync(p).isDirectory()) walk(p, out); else if (e.endsWith('.glb')) out.push(p); } catch {}
  }
  return out;
}

const isBody = (name) => /Body/i.test(name) && !/Helmet|Cloth|Dangle|Skirt|Flap|Extras|Deco|Reference|Ring|Pelt|Proxy/i.test(name) && /_skel\.glb$/.test(name);

const out = {};
let n = 0;
for (const frame of readdirSync(ROOT).sort()) {
  const dir = join(ROOT, frame);
  if (!statSync(dir).isDirectory()) continue;
  for (const g of walk(dir, [])) {
    const name = g.split('\\').pop();
    if (!isBody(name)) continue;
    const r = glbBounds(g);
    if (!r) continue;
    out[frame + '/' + name.replace('.glb', '')] = r;
    n++;
  }
}
console.log(`body meshes measured: ${n}`);
writeFileSync(BASE + '/tennogen-reference/body-mesh-dimensions.json', JSON.stringify(out, null, 2));
console.log('wrote body-mesh-dimensions.json');
