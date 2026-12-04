#!/usr/bin/env python
"""只对指定哈希列表的图做「限宽 + 降质」重编码（食谱图 1200x900 -> 800px/q72）。

用法: python tools/crawl/14-optimize.py <raw_dir> <out_dir> <hash-list.txt> [--max-width 800] [--quality 72]
"""
import os
import sys
import time
from PIL import Image, ImageFile

Image.MAX_IMAGE_PIXELS = None
ImageFile.LOAD_TRUNCATED_IMAGES = True

raw = sys.argv[1]
out = sys.argv[2]
lst = sys.argv[3]
max_w = int(sys.argv[sys.argv.index("--max-width") + 1]) if "--max-width" in sys.argv else 800
quality = int(sys.argv[sys.argv.index("--quality") + 1]) if "--quality" in sys.argv else 72

hashes = [l.strip() for l in open(lst, encoding="utf-8") if l.strip()]
raw_files = {}
for f in os.listdir(raw):
    if f.startswith("_"):
        continue
    stem = os.path.splitext(f)[0]
    if stem in set(hashes):
        raw_files[stem] = f

print(f"目标 {len(hashes)} 个，找到原始文件 {len(raw_files)} 个", flush=True)
before = 0
after = 0
done = 0
failed = 0
t0 = time.time()

for stem, fname in raw_files.items():
    src = os.path.join(raw, fname)
    dst = os.path.join(out, stem + ".webp")
    try:
        before += os.path.getsize(src)
        before += os.path.getsize(dst) if os.path.exists(dst) else 0
    except OSError:
        pass
    try:
        with Image.open(src) as im:
            im.load()
            w, h = im.size
            if w > max_w:
                nh = max(1, int(h * (max_w / float(w))))
                im = im.resize((max_w, nh), Image.LANCZOS)
            if im.mode not in ("RGB",):
                im = im.convert("RGB")
            im.save(dst, "WEBP", quality=quality, method=5)
        after += os.path.getsize(dst)
    except Exception as e:  # noqa: BLE001
        failed += 1
        print("  FAIL", fname, str(e)[:60], flush=True)
    done += 1
    if done % 500 == 0:
        print(f"  {done}/{len(raw_files)}  {done / max(0.001, time.time() - t0):.1f}/s", flush=True)

print(f"done={done} failed={failed} before={before/1048576:.0f}MB after={after/1048576:.0f}MB "
      f"saved={(before-after)/1048576:.0f}MB")
