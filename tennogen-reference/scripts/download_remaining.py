#!/usr/bin/env python3
"""Download remaining TennoGen reference packs (skip already-extracted frames)."""
import os, sys, zipfile, urllib.request

BASE_URL = "https://www-static.warframe.com/uploads/steamworkshop/{}.zip"
ROOT = r"C:\Users\yan\Documents\deepseek-harness\default-workspace\tennogen-reference"

def already_done(name):
    d = os.path.join(ROOT, name)
    if not os.path.isdir(d):
        return False
    # has any .obj anywhere?
    for _, _, files in os.walk(d):
        if any(f.lower().endswith('.obj') for f in files):
            return True
    return False

def main(names):
    ok, skipped, failed = [], [], []
    for n in names:
        if already_done(n):
            skipped.append(n)
            print(f"{n}: skip (exists)", flush=True)
            continue
        url = BASE_URL.format(n)
        zip_path = os.path.join(ROOT, n + '.zip')
        dest = os.path.join(ROOT, n)
        os.makedirs(dest, exist_ok=True)
        try:
            urllib.request.urlretrieve(url, zip_path)
            with zipfile.ZipFile(zip_path) as z:
                z.extractall(dest)
            os.remove(zip_path)
            ok.append(n)
            print(f"{n}: ok", flush=True)
        except Exception as e:
            failed.append((n, str(e)))
            print(f"{n}: FAIL {e}", flush=True)
    print(f"\nok={len(ok)} skipped={len(skipped)} failed={len(failed)}")
    if failed:
        print("FAILED:", failed)

if __name__ == '__main__':
    main(sys.argv[1:])
