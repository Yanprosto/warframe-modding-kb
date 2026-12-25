#!/usr/bin/env python3
"""Build a data-derived index: character codename -> suits + base meshes,
from studio/warframe-base-meshes.json (no display-name guessing)."""
import os, json, collections

STUDIO = r"C:\Users\yan\Documents\deepseek-harness\default-workspace\studio"
OUT = r"C:\Users\yan\Documents\deepseek-harness\default-workspace\tennogen-reference\codename-index.json"

def codename_of(mesh):
    # /Lotus/Characters/Tenno/<codename>/.../_skel.fbx
    parts = mesh.split('/')
    if 'Tenno' in parts:
        i = parts.index('Tenno')
        if i + 1 < len(parts):
            return parts[i + 1]
    return None

def main():
    with open(os.path.join(STUDIO, 'warframe-base-meshes.json'), 'r', encoding='utf-8') as f:
        data = json.load(f)
    suits = data['suits']
    idx = collections.defaultdict(lambda: {'suits': [], 'meshes': set()})
    for suit, mesh in suits.items():
        c = codename_of(mesh)
        if c is None:
            continue
        idx[c]['suits'].append(suit)
        idx[c]['meshes'].add(mesh)
    out = {c: {'suits': sorted(v['suits']), 'base_meshes': sorted(v['meshes'])} for c, v in sorted(idx.items())}
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(out, f, indent=2)
    print(f"codenames: {len(out)}")
    # print compact summary
    for c, v in out.items():
        print(f"{c:20s} suits={len(v['suits']):2d}  meshes={v['base_meshes'][0] if v['base_meshes'] else ''}")

if __name__ == '__main__':
    main()
