#!/usr/bin/env python3
"""Copy the Command Center web app into the Android assets. Everything is bundled (three.js + Earth textures): fully offline."""
import pathlib, shutil
here = pathlib.Path(__file__).resolve().parent
cc = here.parent
assets = here / "app/src/main/assets"
if assets.exists():
    shutil.rmtree(assets)
assets.mkdir(parents=True)
for f in ("index.html", "status.json", "status.js", "three-bundle.js", "earth-lo.js"):   # phones use the small (1024px) Earth textures
    shutil.copy(cc / f, assets / f)
print("assets ready:", sum(1 for _ in assets.rglob('*') if _.is_file()), "files,", sum(p.stat().st_size for p in assets.rglob('*') if p.is_file()) // 1024, "KB")
