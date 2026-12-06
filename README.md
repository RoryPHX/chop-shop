# Chop Shop

**Cut one picture into a swipe-through post for X, or line up to 20 pictures as one post.** A free tool from
**[Phoenix Motorworx](https://phoenix-motorworx.com)**.

▶ **Use it now: <https://phoenix-motorworx.com/chop-shop>**
· Home: <https://phoenix-motorworx.com>

## What it does

**Chop one**
- Drop in one picture and cut it into 2 to 20 equal strips, vertical or horizontal, so each photo in your X
  post is a thin slice of the same picture and the swipe makes it move.
- Padding and fill (black, white or transparent) so the first and last strips can be mostly empty.
- Swipe preview, then download a ZIP of numbered PNGs (`01.png` to `NN.png`), long edge 2048 px.

**Build a set**
- *Separate pictures:* add up to 20, drag or use the arrow buttons to reorder, sort by name, reverse. Frame as
  is, 1:1, 4:5 or 16:9 (centre crop).
- *One big picture:* slice it into 2 to 20 pieces, **Even** widths or **Reveal** (thin at the edges, wide in
  the middle).
- PNG or JPG (92%), with a warning for anything over X's 5 MB limit.
- Post layout: **one post (up to 20)** or **a thread of 4s**, post text with a 280-character counter,
  optional `1/5` numbering, and a mock X preview. The ZIP holds numbered files plus `post-text.txt`.

**Private by design.** Everything runs in your browser. Your pictures never leave the page: no uploads, no
analytics, no cookies, no storage, no network requests. It works offline.

## Run it

Open `release/chop-shop.html` in any current browser (double-click it). That is the whole app: one file.

## Build and test

```bash
python3 scripts/build.py          # src/ + vendor/  ->  release/chop-shop.html (Python 3, no packages)
pip install playwright pillow && playwright install chromium
python3 tests/make_fixtures.py    # generates the test pictures (not stored in the repo)
python3 tests/test_regression.py  # modes, ZIP contents, widths, mobile overflow
python3 tests/test_polish.py      # keyboard, messages, drag-and-drop, huge pictures
```

The test suites also generate the fixtures themselves if they are missing.

Layout: `src/` (page, styles, scripts), `src/brand/` (brand art, not Apache-2.0), `vendor/` (JSZip),
`licenses/`, `tests/`, `release/` (built file). The display font is already inlined (base64) in
`release/chop-shop.html`; the OFL 1.1 notice and Open Window copyright line are in the page CSS and in
`licenses/OFL-1.1-MetalMania-PMWDisplay.txt`.

## What is not in this repository, and why

This public repo is **text files only**, so it can be published with tools that do not accept binaries.
These files are omitted on purpose (they exist in the local full checkout used to build and ship the site):

| Omitted | Why |
|---|---|
| `vendor/PMWDisplay-subset.woff2` | Binary font file. The same subset is already inlined as a `data:font/woff2;base64,…` URI in `release/chop-shop.html`, so the tool still runs from that one file with no extra download. The SIL OFL 1.1 text and the original copyright line travel with it, word for word. `scripts/build.py` will reuse that inlined copy when the `.woff2` file is not present. |
| `tests/fixtures/*.png` and `*.jpg` (21 pictures) | Binary test placeholders. `tests/make_fixtures.py` redraws them (same names and pixel sizes the tests expect) before a test run. |
| `docs/screenshot-build-a-set.jpg` | Binary screenshot of the generated test pictures, not required to run the tool. |

`vendor/jszip.min.js` is minified JavaScript and **is** in the repo; some `file` probes may label it binary, but it is UTF-8 text with no null bytes.

## License

Code: **Apache License 2.0** (`LICENSE`, `NOTICE`). Third-party parts keep their own licenses (`THIRD_PARTY_LICENSES.md`): JSZip (MIT),
pako (MIT), and the display font, a modified subset of Metal Mania (SIL OFL 1.1).

**The brand is not open.** The Phoenix Motorworx and Chop Shop names and the art in `src/brand/` are reserved
(`BRAND.md`). Fork freely, but rename and re-art your fork.

Contributing: `CONTRIBUTING.md`. Security: `SECURITY.md`.
