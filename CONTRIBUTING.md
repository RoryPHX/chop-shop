# Contributing

Bug fixes and small improvements are welcome.

- **Brand:** this is the branded Phoenix Motorworx tool. Keep the look and wording. Please don't open PRs that
  rebrand it or remove the Phoenix Motorworx credit; fork under your own name for that (see `BRAND.md`).
- **Edit `src/`, never `release/`.** `python3 scripts/build.py` inlines everything into `release/chop-shop.html`.
- **No network, no tracking, no new dependencies** unless there is a strong reason. The page must keep working
  offline from one file. Any new third-party file needs its licence added to `THIRD_PARTY_LICENSES.md`.
- **Tests** (Python 3, Playwright with Chromium, Pillow):

  ```bash
  pip install playwright pillow && playwright install chromium
  python3 scripts/build.py
  python3 tests/make_fixtures.py        # optional; the test suites also do this if pictures are missing
  python3 tests/test_regression.py      # modes, zip contents, widths, no overflow at 360/390/1280
  python3 tests/test_polish.py          # keyboard, messages, drag-and-drop, big pictures, export snapshot
  # optional accessibility pass: npm pack axe-core, unpack it, then
  AXE=/path/to/axe.min.js python3 tests/test_polish.py
  ```

  Set `CHROME=/path/to/chrome` to use an installed browser. Results go to `tests/out/` (git-ignored).
- Only X-ready output: PNG or JPG files, long edge 2048 px, numbered `01..NN`.

## License of contributions

By submitting a contribution you agree it is licensed under the Apache License 2.0 (section 5 of `LICENSE`),
the same as the rest of the code. Brand art in `src/brand/` is not open for contribution.
