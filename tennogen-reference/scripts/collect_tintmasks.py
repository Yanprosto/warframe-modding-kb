#!/usr/bin/env python3
"""Collect tint-mask channel stats for all extracted frames -> tint-masks.json."""
import os, json
import numpy as np
from PIL import Image

ROOT = r"C:\Users\yan\Documents\deepseek-harness\default-workspace\tennogen-reference"
SKIP = {'__pycache__'}

def mask_stats(path):
    im = Image.open(path).convert('RGBA')
    a = np.asarray(im, dtype=np.uint8)
    h, w, _ = a.shape
    out = {'size': [w, h]}
    for i, n in enumerate(['R', 'G', 'B', 'A']):
        ch = a[:, :, i]
        out[n] = round(float((ch > 0).mean()), 4)  # nonzero fraction
    # dominant (full-coverage) channels: frac >= 0.99
    out['full_channels'] = [n for n in ['R','G','B','A'] if out[n] >= 0.99]
    return out

def main():
    out = {}
    for name in sorted(os.listdir(ROOT)):
        d = os.path.join(ROOT, name)
        if not os.path.isdir(d) or name in SKIP:
            continue
        masks = []
        for root, dirs, files in os.walk(d):
            for f in files:
                if 'TintMask' in f and f.lower().endswith('.png'):
                    masks.append(os.path.join(root, f))
        if not masks:
            continue
        frame = {}
        for m in masks:
            key = os.path.basename(m)
            frame[key] = mask_stats(m)
        out[name] = frame
        print(f"{name}: {len(masks)} tint masks")
    with open(os.path.join(ROOT, 'tint-masks.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, indent=2, sort_keys=True)
    print(f"\nFrames with tint masks: {len(out)}")

if __name__ == '__main__':
    main()
