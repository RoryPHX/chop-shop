# Test fixtures

These pictures are **generated**, not stored in the repository (the public repo is text-only).

    python3 tests/make_fixtures.py

That writes numbered gradient placeholders at the exact pixel sizes the tests assert
(`pic-01-1200x1600.png` … `pic-20-900x1600.png`, plus `big-panorama-3376x1440.png`).
The test suites call this themselves if any file is missing.
