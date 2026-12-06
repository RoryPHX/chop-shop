# Third-party licenses

Everything that is not original Chop Shop code or art. The built page (`release/chop-shop.html`) carries these
notices inside it too.

| What | Where | Version | Licence | Copyright | Full text |
|---|---|---|---|---|---|
| JSZip | `vendor/jszip.min.js` (inlined into the page) | 3.10.2, unmodified from npm `jszip@3.10.2` `dist/jszip.min.js` | MIT or GPLv3 (dual). **Used under MIT.** | (c) 2009-2016 Stuart Knightley, David Duponchel, Franz Buchinger, Antonio Afonso | `licenses/JSZIP-LICENSE.markdown` |
| pako (bundled inside JSZip) | inside `vendor/jszip.min.js` | 1.0.x line (JSZip 3.10.2 dependency) | MIT | (c) 2014-2017 Vitaly Puzrin, Andrei Tuputcyn | `licenses/PAKO-LICENSE.txt` |
| PMW Display (display font) | `vendor/PMWDisplay-subset.woff2` (inlined as base64) | Version 1.002, a trimmed subset of Metal Mania | SIL Open Font License 1.1. A Modified Version; the Reserved Font Name "Metal Mania" is **not** used for it. | (c) 2012 Open Window | `licenses/OFL-1.1-MetalMania-PMWDisplay.txt` |

Notes:

- The OFL requires the copyright line and licence text to travel with the font. They do: in the CSS comment of
  the built page and in `licenses/`. The OFL does not allow selling the font on its own; it is not sold.
- No other fonts, images, icons or scripts are used. Body text uses the visitor's system font stack. The page
  makes no network requests.
- Test pictures are not stored in this (text-only) repo. `tests/make_fixtures.py` generates plain
  gradients with numbers, covered by the Apache-2.0 license.
- Dev-only, not in the repo: the optional accessibility test loads `axe-core` (MPL-2.0) from your own
  machine when you point `AXE=` at it.
