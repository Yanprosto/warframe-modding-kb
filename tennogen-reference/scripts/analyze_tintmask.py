#!/usr/bin/env python3
"""Characterize Warframe tint-mask PNG channels (RGBA = tint channels)."""
import sys
import numpy as np
from PIL import Image

def analyze(path):
    im = Image.open(path).convert('RGBA')
    a = np.asarray(im, dtype=np.uint8)
    h, w, _ = a.shape
    out = {'file': path.split('\\')[-1], 'size': [w, h]}
    names = ['R', 'G', 'B', 'A']
    for i, n in enumerate(names):
        ch = a[:, :, i]
        uniq = np.unique(ch)
        out[n] = {
            'nonzero_frac': round(float((ch > 0).mean()), 4),
            'mean': round(float(ch.mean()), 2),
            'max': int(ch.max()),
            'unique_count': int(len(uniq)),
        }
    # count distinct pixels overall (mask complexity)
    flat = a.reshape(-1, 4)
    out['distinct_rgba'] = int(len(np.unique(flat, axis=0)))
    return out

if __name__ == '__main__':
    for p in sys.argv[1:]:
        print(analyze(p))
