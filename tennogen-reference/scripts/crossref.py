#!/usr/bin/env python3
"""Cross-reference TennoGen reference frames vs offline studio data."""
import json, sys

STUDIO = r"C:\Users\yan\Documents\deepseek-harness\default-workspace\studio"

def load(p):
    with open(p, 'r', encoding='utf-8') as f:
        return json.load(f)

def main():
    base = load(STUDIO + r"\warframe-base-meshes.json")
    fits = load(STUDIO + r"\armor-fitments.json")

    # 1) suits whose base mesh mentions a given codename
    import re
    codenames = ['Sapient', 'Gauss', 'Wisp', 'Medusa', 'Anima', 'Antimatter']
    print("=== warframe-base-meshes: suits matching codenames ===")
    for suit, mesh in base.get('suits', {}).items():
        for c in codenames:
            if c in mesh or c in suit:
                print(f"  {suit}  ->  {mesh}")
                break

    # 2) fitment entries (OverrideTable) referencing those body meshes
    print("\n=== armor-fitments: entries whose body mesh matches codenames ===")
    decos = fits.get('decos', {})
    seen = {}
    for deco, info in decos.items():
        for e in info.get('entries', []):
            m = e.get('mesh', '')
            for c in codenames:
                if c in m:
                    key = m
                    seen.setdefault(key, {'count': 0, 'sample_deco': deco, 'scales': set(), 'poses': set()})
                    seen[key]['count'] += 1
                    seen[key]['scales'].add(e.get('scale'))
                    if len(seen[key]['poses']) < 3:
                        seen[key]['poses'].add(tuple(round(x,4) for x in e.get('pos', [])))
                    break
    for m, d in sorted(seen.items()):
        print(f"  {m}: {d['count']} entries, scales={sorted(d['scales'])}, sample poses={list(d['poses'])[:3]}")

    print(f"\nTotal decos in fitments: {len(decos)}")

if __name__ == '__main__':
    main()
