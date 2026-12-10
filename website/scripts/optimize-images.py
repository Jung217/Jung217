"""
optimize-images.py
壓縮 public/gallery 底下的照片，並產生 grid 用的縮圖。

1. 原圖（燈箱放大用）：長邊超過 FULL_MAX_EDGE 就等比縮小，以 JPEG 品質 FULL_QUALITY、
   4:4:4 不降色度取樣、progressive 重新編碼，保留 EXIF 與 ICC。
   只有新檔比舊檔小 MIN_SAVING 以上才覆寫，所以重複執行不會一再重壓同一張。
2. 縮圖（grid / 卡片用）：public/thumbs/<與 public 相同的相對路徑>.webp，
   長邊 THUMB_MAX_EDGE。縮圖已存在且比原圖新就略過。

用法（在 website/ 底下）：python scripts/optimize-images.py
需要 Pillow：pip install Pillow
"""

import io
import os
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image, ImageOps

FULL_MAX_EDGE = 2560
FULL_QUALITY = 90
MIN_SAVING = 0.15
THUMB_MAX_EDGE = 1200
THUMB_QUALITY = 82

PUBLIC_DIR = Path("public")
GALLERY_DIR = PUBLIC_DIR / "gallery"
THUMB_DIR = PUBLIC_DIR / "thumbs"
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def thumb_path_for(src: Path) -> Path:
    return (THUMB_DIR / src.relative_to(PUBLIC_DIR)).with_suffix(".webp")


def optimize_full(path: Path) -> tuple[int, int]:
    """回傳 (原大小, 新大小)；沒覆寫時兩者相同。"""
    original_bytes = path.stat().st_size
    if path.suffix.lower() not in {".jpg", ".jpeg"}:
        return original_bytes, original_bytes

    with Image.open(path) as im:
        im.load()
        exif = im.info.get("exif", b"")
        icc = im.info.get("icc_profile")
        out = im.convert("RGB") if im.mode != "RGB" else im.copy()

    if max(out.size) > FULL_MAX_EDGE:
        out.thumbnail((FULL_MAX_EDGE, FULL_MAX_EDGE), Image.LANCZOS)

    buf = io.BytesIO()
    save_kwargs = dict(quality=FULL_QUALITY, subsampling=0, optimize=True, progressive=True, exif=exif)
    if icc:
        save_kwargs["icc_profile"] = icc
    out.save(buf, "JPEG", **save_kwargs)
    new_bytes = len(buf.getvalue())

    if new_bytes > original_bytes * (1 - MIN_SAVING):
        return original_bytes, original_bytes

    tmp = path.with_name(path.name + ".tmp")
    tmp.write_bytes(buf.getvalue())
    os.replace(tmp, path)
    return original_bytes, new_bytes


def make_thumb(path: Path) -> bool:
    target = thumb_path_for(path)
    if target.exists() and target.stat().st_mtime >= path.stat().st_mtime:
        return False

    with Image.open(path) as im:
        im = ImageOps.exif_transpose(im)
        im = im.convert("RGB") if im.mode not in ("RGB", "RGBA") else im
        im.thumbnail((THUMB_MAX_EDGE, THUMB_MAX_EDGE), Image.LANCZOS)
        target.parent.mkdir(parents=True, exist_ok=True)
        im.save(target, "WEBP", quality=THUMB_QUALITY, method=6)
    return True


def process(path_str: str) -> tuple[str, int, int, bool]:
    path = Path(path_str)
    before, after = optimize_full(path)
    made = make_thumb(path)
    return path_str, before, after, made


def main() -> int:
    if not GALLERY_DIR.is_dir():
        print("請在 website/ 底下執行", file=sys.stderr)
        return 1

    files = sorted(str(p) for p in GALLERY_DIR.rglob("*") if p.suffix.lower() in IMAGE_EXTS)
    total_before = total_after = changed = thumbs = 0

    with ProcessPoolExecutor() as pool:
        for i, (path, before, after, made) in enumerate(pool.map(process, files, chunksize=4), 1):
            total_before += before
            total_after += after
            changed += before != after
            thumbs += made
            if before != after:
                print(f"[{i}/{len(files)}] {path}: {before / 1e6:.1f}MB -> {after / 1e6:.2f}MB", flush=True)

    print(f"\n原圖：{len(files)} 張，重壓 {changed} 張，{total_before / 1e6:.0f}MB -> {total_after / 1e6:.0f}MB")
    print(f"縮圖：新產生 {thumbs} 張（{THUMB_DIR}）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
