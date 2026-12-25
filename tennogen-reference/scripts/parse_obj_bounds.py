#!/usr/bin/env python3
"""Parse Warframe TennoGen reference .obj files and report mesh bounds.

OBJ units are centimetres (stated in the file header).
Outputs per-mesh: vertex count, min/max per axis, center, size, and (if present)
face/vertex-normal info counts. JSON to stdout.
"""
import sys, os, json
import numpy as np

def parse_obj(path):
    verts = []
    with open(path, 'r', encoding='utf-8', errors='replace') as f:
        for line in f:
            line = line.strip()
            if line.startswith('v '):
                parts = line.split()
                verts.append([float(parts[1]), float(parts[2]), float(parts[3])])
    v = np.array(verts, dtype=np.float64)
    if v.size == 0:
        return {'file': os.path.basename(path), 'vertices': 0}
    vmin = v.min(axis=0)
    vmax = v.max(axis=0)
    center = (vmin + vmax) / 2.0
    size = vmax - vmin
    return {
        'file': os.path.basename(path),
        'vertices': int(v.shape[0]),
        'min': [round(x, 5) for x in vmin],
        'max': [round(x, 5) for x in vmax],
        'center': [round(x, 5) for x in center],
        'size': [round(x, 5) for x in size],
    }

def main(dirs):
    out = {}
    for d in dirs:
        if not os.path.isdir(d):
            continue
        objs = sorted(f for f in os.listdir(d) if f.lower().endswith('.obj'))
        key = os.path.basename(os.path.normpath(d))
        out[key] = [parse_obj(os.path.join(d, f)) for f in objs]
    print(json.dumps(out, indent=2))

if __name__ == '__main__':
    main(sys.argv[1:])
