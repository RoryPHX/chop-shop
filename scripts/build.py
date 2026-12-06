#!/usr/bin/env python3
# Chop Shop. Copyright 2026 Phoenix Motorworx. Licensed under the Apache License, Version 2.0 (see LICENSE).
# SPDX-License-Identifier: Apache-2.0
"""Build the single-file tool: release/chop-shop.html.

Reads src/ and vendor/, inlines the CSS, font (base64), JSZip and the three
scripts into one self-contained HTML file. Standard library only. The font is
read from vendor/PMWDisplay-subset.woff2 when that file exists, otherwise from
the data URI already in release/chop-shop.html (this repo is text-only).

    python3 scripts/build.py            # writes release/chop-shop.html
    python3 scripts/build.py out.html   # writes somewhere else
"""
import base64
import hashlib
import json
import os
import sys
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(*parts):
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as f:
        return f.read()


def once(text, marker, value):
    if text.count(marker) != 1:
        sys.exit("build: expected exactly one %s, found %d" % (marker, text.count(marker)))
    return text.replace(marker, value)


def load_font_b64():
    """Prefer the binary subset if present; otherwise reuse the copy already inlined in the built page.

    The public repo is text-only, so it ships the font as a data URI inside release/chop-shop.html
    (SIL OFL 1.1 notice stays in the CSS). A private checkout may still have vendor/PMWDisplay-subset.woff2.
    """
    import re
    font_path = os.path.join(ROOT, "vendor", "PMWDisplay-subset.woff2")
    if os.path.isfile(font_path):
        with open(font_path, "rb") as f:
            return base64.b64encode(f.read()).decode("ascii")
    built = os.path.join(ROOT, "release", "chop-shop.html")
    if os.path.isfile(built):
        html = open(built, encoding="utf-8").read()
        m = re.search(r"url\(data:font/woff2;base64,([A-Za-z0-9+/=]+)\) format\(\"woff2\"\)", html)
        if m:
            return m.group(1)
    sys.exit("build: font missing (no vendor/PMWDisplay-subset.woff2 and no inlined font in release/chop-shop.html)")



def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "release", "chop-shop.html")

    font_b64 = load_font_b64()

    css = read("src", "styles.css")
    font_ref = 'url("../vendor/PMWDisplay-subset.woff2") format("woff2")'
    css = once(css, font_ref, "url(data:font/woff2;base64," + font_b64 + ") format(\"woff2\")")

    page = read("src", "index.template.html")
    page = once(page, "@@STYLES@@", css.rstrip("\n"))
    # Brand art lives in src/brand/ (all rights reserved, see BRAND.md); the build inlines it.
    badge = read("src", "brand", "badge.svg").strip()
    page = once(page, "@@BRAND_BADGE@@", badge)
    favicon = read("src", "brand", "favicon.svg").strip()
    page = once(page, "@@BRAND_FAVICON@@", "data:image/svg+xml," + urllib.parse.quote(favicon, safe="/:=;,()'"))
    page = once(page, "@@JSZIP@@", read("vendor", "jszip.min.js").rstrip("\n"))
    page = once(page, "@@COMMON_JS@@", read("src", "common.js").rstrip("\n"))
    page = once(page, "@@CHOP_JS@@", read("src", "chop.js").rstrip("\n"))
    set_js = once(read("src", "set.js"), "@@BRAND_AVATAR@@", json.dumps(read("src", "brand", "avatar.svg").strip()))
    page = once(page, "@@SET_JS@@", set_js.rstrip("\n"))

    if page.lower().count("</script") != 4:
        sys.exit("build: a stray </script> inside inlined code would break the page")

    os.makedirs(os.path.dirname(out), exist_ok=True)
    data = page.encode("utf-8")
    with open(out, "wb") as f:
        f.write(data)
    print("%s  %d bytes  sha256 %s" % (out, len(data), hashlib.sha256(data).hexdigest()))


if __name__ == "__main__":
    main()
