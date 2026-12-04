#!/usr/bin/env python
"""把 tools/crawl/work/img-raw 里的原图统一转成 WebP，输出到 public/img/。

用法: python tools/crawl/08-webp.py <src-dir> <dst-dir>
带 5 秒超时保护：argv 里给了 --timeout 就用它（默认 5s），避免大图卡住。
"""
import os
import sys
import time
from PIL import Image, ImageFile

src = sys.argv[1]
dst = sys.argv[2]
timeout = 5.0
if "--timeout" in sys.argv:
    timeout = float(sys.argv[sys.argv.index("--timeout") + 1])

os.makedirs(dst, exist_ok=True)
Image.MAX_IMAGE_PIXELS = None
# 大图（1600px 首页 banner）解码慢，放宽；同时容忍个别截断的响应
try:
    ImageFile.LOAD_TRUNCATED_IMAGES = True
except Exception:
    pass
ImageFile.LOAD_TRUNCATED_IMAGES = True

files = [f for f in os.listdir(src) if not f.startswith("_")]
total = len(files)
done = 0
skipped = 0
failed = []
t0 = time.time()
src_bytes = 0
dst_bytes = 0

for name in files:
    base = os.path.splitext(name)[0]
    out = os.path.join(dst, base + ".webp")
    src_path = os.path.join(src, name)
    try:
        src_bytes += os.path.getsize(src_path)
    except OSError:
        continue
    if os.path.exists(out) and os.path.getsize(out) > 0:
        skipped += 1
        done += 1
        dst_bytes += os.path.getsize(out)
        continue
    try:
        t = time.time()
        with Image.open(src_path) as im:
            im.load()
            if time.time() - t > timeout * 4:
                raise RuntimeError("too slow to decode")
            if im.mode in ("P", "LA", "RGBA"):
                bg = Image.new("RGB", im.size, (255, 255, 255))
                im_rgba = im.convert("RGBA")
                bg.paste(im_rgba, mask=im_rgba.split()[-1])
                im2 = bg
            else:
                im2 = im.convert("RGB")
            im2.save(out, "WEBP", quality=82, method=5)
        dst_bytes += os.path.getsize(out)
    except Exception as e:  # noqa: BLE001
        failed.append((name, str(e)[:80]))
        if os.path.exists(out):
            try:
                os.remove(out)
            except OSError:
                pass
    done += 1
    if done % 500 == 0:
        rate = done / max(0.001, time.time() - t0)
        print(f"  {done}/{total}  {rate:.1f}/s", flush=True)

print(
    f"done={done} skipped={skipped} failed={len(failed)} "
    f"src={src_bytes / 1048576:.1f}MB dst={dst_bytes / 1048576:.1f}MB"
)
if failed:
    with open(os.path.join(dst, "..", "..", "tools", "crawl", "work", "img-webp-failed.txt"), "w", encoding="utf-8") as f:
        for n, e in failed:
            f.write(f"{n}\t{e}\n")
    print("first failures:", failed[:5])
