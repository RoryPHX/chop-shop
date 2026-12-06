#!/usr/bin/env python3
# Chop Shop. Copyright 2026 Phoenix Motorworx. Licensed under the Apache License, Version 2.0 (see LICENSE).
# SPDX-License-Identifier: Apache-2.0
"""Write the generated test pictures used by test_regression.py and test_polish.py.

The public repo does not include binary images. This script draws numbered
gradient placeholders at the sizes the tests expect. Standard library + Pillow.

    python3 tests/make_fixtures.py
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "fixtures")

# Filename encodes size and format; tests sort by name and assert these pixel sizes.
FILES = [
    "big-panorama-3376x1440.png",
    "pic-01-1200x1600.png",
    "pic-02-1600x1200.png",
    "pic-03-1000x1000.jpg",
    "pic-04-1800x1012.png",
    "pic-05-900x1600.png",
    "pic-06-1200x1600.jpg",
    "pic-07-1600x1200.png",
    "pic-08-1000x1000.png",
    "pic-09-1800x1012.jpg",
    "pic-10-900x1600.png",
    "pic-11-1200x1600.png",
    "pic-12-1600x1200.jpg",
    "pic-13-1000x1000.png",
    "pic-14-1800x1012.png",
    "pic-15-900x1600.jpg",
    "pic-16-1200x1600.png",
    "pic-17-1600x1200.png",
    "pic-18-1000x1000.jpg",
    "pic-19-1800x1012.png",
    "pic-20-900x1600.png",
]


def _size_of(name):
    stem, ext = os.path.splitext(name)
    # last token is WxH
    wh = stem.rsplit("-", 1)[-1]
    w, h = wh.split("x")
    return int(w), int(h), ext.lstrip(".").lower()


def generate(out_dir=OUT):
    from PIL import Image, ImageDraw, ImageFont

    os.makedirs(out_dir, exist_ok=True)
    written = []
    for i, name in enumerate(FILES):
        w, h, fmt = _size_of(name)
        # Distinct hue per file so reorder tests can tell shots apart by size alone
        # (tests only assert pixel size, but a visible number helps debugging).
        hue = (i * 23) % 360
        img = Image.new("RGB", (w, h), _hsl(hue, 0.55, 0.42))
        d = ImageDraw.Draw(img)
        # subtle gradient
        for y in range(0, h, 8):
            shade = int(20 + 40 * (y / max(h - 1, 1)))
            d.line([(0, y), (w, y)], fill=_hsl(hue, 0.55, 0.30 + shade / 255))
        label = os.path.splitext(name)[0]
        # oval + label, same idea as the original placeholders
        pad_x, pad_y = w // 8, h // 8
        d.ellipse([pad_x, pad_y, w - pad_x, h - pad_y], outline=(255, 255, 255), width=max(4, min(w, h) // 80))
        try:
            font = ImageFont.load_default()
        except Exception:
            font = None
        text = label.split("-")[1] if label.startswith("pic-") else "PANO"
        # default font is small; scale by drawing a larger box of text via multiple passes
        tw, th = d.textbbox((0, 0), text, font=font)[2:]
        d.text(((w - tw) // 2, (h - th) // 2), text, fill=(255, 255, 255), font=font)
        path = os.path.join(out_dir, name)
        if fmt == "jpg":
            img.save(path, "JPEG", quality=92)
        else:
            img.save(path, "PNG")
        written.append(path)
    return written


def _hsl(h, s, l):
    # h 0-360, s/l 0-1 -> RGB 0-255. Tiny local converter, no extra deps.
    h = (h % 360) / 360
    if s == 0:
        v = int(round(l * 255)); return (v, v, v)
    q = l * (1 + s) if l < 0.5 else l + s - l * s
    p = 2 * l - q

    def t(x):
        if x < 0: x += 1
        if x > 1: x -= 1
        if x < 1 / 6: return p + (q - p) * 6 * x
        if x < 1 / 2: return q
        if x < 2 / 3: return p + (q - p) * (2 / 3 - x) * 6
        return p
    r, g, b = t(h + 1 / 3), t(h), t(h - 1 / 3)
    return (int(round(r * 255)), int(round(g * 255)), int(round(b * 255)))


def ensure():
    """Create any missing fixture file. Safe to call at the start of a test run."""
    missing = [n for n in FILES if not os.path.isfile(os.path.join(OUT, n))]
    if missing:
        generate()


if __name__ == "__main__":
    paths = generate()
    print("wrote %d fixtures to %s" % (len(paths), OUT))
