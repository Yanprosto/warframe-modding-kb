#!/usr/bin/env python3
"""Rebuild frame-dimensions.json by walking all extracted frame dirs recursively."""
import os, json
import numpy as np

ROOT = r"C:\Users\yan\Documents\deepseek-harness\default-workspace\tennogen-reference"
SKIP = {'__pycache__'}

def parse_obj(path):
    verts = []
    with open(path, 'r', encoding='utf-8', errors='replace') as f:
        for line in f:
            if line.startswith('v '):
                p = line.split()
                verts.append((float(p[1]), float(p[2]), float(p[3])))
    v = np.array(verts, dtype=np.float64)
    if v.size == 0:
        return {'vertices': 0}
    vmin, vmax = v.min(axis=0), v.max(axis=0)
    return {
        'vertices': int(v.shape[0]),
        'center': [round(x,4) for x in (vmin+vmax)/2],
        'size_cm': [round(x,4) for x in (vmax-vmin)],
        'size_m': [round(x/100,4) for x in (vmax-vmin)],
    }

def main():
    out = {}
    for name in sorted(os.listdir(ROOT)):
        d = os.path.join(ROOT, name)
        if not os.path.isdir(d) or name in SKIP or name.startswith('.'):
            continue
        objs = []
        for root, dirs, files in os.walk(d):
            for f in files:
                if f.lower().endswith('.obj'):
                    objs.append(os.path.join(root, f))
        if not objs:
            out[name] = {'__no_obj__': True}
            continue
        frame = {}
        for o in objs:
            key = os.path.relpath(o, d).replace('\\', '/')[:-4]
            frame[key] = parse_obj(o)
        out[name] = frame
        print(f"{name}: {len(objs)} obj")
    with open(os.path.join(ROOT, 'frame-dimensions.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, indent=2, sort_keys=True)
    print(f"\nTotal frames: {len(out)}")

if __name__ == '__main__':
    main()
