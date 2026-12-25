#!/usr/bin/env python3
"""Batch-download Warframe TennoGen reference packs and parse OBJ bounds.

Frame names -> https://www-static.warframe.com/uploads/steamworkshop/{name}.zip
Outputs consolidated JSON with per-frame body/helmet bounds (cm).
"""
import os, sys, json, zipfile, urllib.request
import numpy as np

BASE_URL = "https://www-static.warframe.com/uploads/steamworkshop/{}.zip"
ROOT = r"C:\Users\yan\Documents\deepseek-harness\default-workspace\tennogen-reference"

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
        'min': [round(x,4) for x in vmin],
        'max': [round(x,4) for x in vmax],
        'center': [round(x,4) for x in (vmin+vmax)/2],
        'size_cm': [round(x,4) for x in (vmax-vmin)],
        'size_m': [round(x/100,4) for x in (vmax-vmin)],
    }

def download(name):
    dest_dir = os.path.join(ROOT, name)
    os.makedirs(dest_dir, exist_ok=True)
    url = BASE_URL.format(name)
    zip_path = os.path.join(ROOT, name + '.zip')
    try:
        urllib.request.urlretrieve(url, zip_path)
    except Exception as e:
        return {'name': name, 'error': str(e)}
    with zipfile.ZipFile(zip_path) as z:
        z.extractall(dest_dir)
    os.remove(zip_path)
    res = {'name': name}
    for f in sorted(os.listdir(dest_dir)):
        if f.lower().endswith('.obj'):
            res[f[:-4]] = parse_obj(os.path.join(dest_dir, f))
    return res

def main(names):
    out = {}
    for n in names:
        r = download(n)
        out[n] = r
        status = 'ERR: ' + r.get('error', '') if 'error' in r else 'ok'
        print(f"{n}: {status}", flush=True)
    with open(os.path.join(ROOT, 'frame-dimensions.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, indent=2)
    print("wrote frame-dimensions.json")

if __name__ == '__main__':
    main(sys.argv[1:])
