# Chop Shop. Copyright 2026 Phoenix Motorworx. Licensed under the Apache License, Version 2.0 (see LICENSE).
# SPDX-License-Identifier: Apache-2.0
"""Checks for keyboard use, messages, drag-and-drop safety, huge pictures and export snapshots.

    TOOL=release/chop-shop.html python3 tests/test_polish.py
    AXE=/path/to/axe.min.js python3 tests/test_polish.py   # adds an axe-core accessibility pass
"""
import io, os, sys, zipfile, struct, zlib
from playwright.sync_api import sync_playwright
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); TI = HERE + '/fixtures'
import make_fixtures as _fix; _fix.ensure()  # generated placeholders; binaries are not in the repo
TOOL = os.path.abspath(os.environ.get('TOOL', ROOT + '/release/chop-shop.html'))
OUT = os.environ.get('OUT', HERE + '/out'); os.makedirs(OUT + '/screenshots', exist_ok=True)
CHROME = os.environ.get('CHROME'); AXE = os.environ.get('AXE')
URL = 'file://' + TOOL
pics = sorted(os.path.join(TI, f) for f in os.listdir(TI) if f.startswith('pic-'))
big = TI + '/big-panorama-3376x1440.png'
res = []
def ok(name, cond, detail=''):
    res.append((name, bool(cond), str(detail))); print(('PASS' if cond else 'FAIL'), name, str(detail)[:160])

# fixtures made on the fly: a text file, a broken PNG, and a 17000 x 20 PNG (over the canvas side limit)
junk = OUT + '/not-a-picture.txt'; open(junk, 'w').write('hello')
broken = OUT + '/broken.png'; open(broken, 'wb').write(b'\x89PNG\r\n\x1a\n' + b'garbage' * 20)
def wide_png(path, w, h):
    raw = b''.join(b'\x00' + b'\xff' * (w * 3) for _ in range(h))
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))
huge = OUT + '/huge-17000x20.png'; wide_png(huge, 17000, 20)

def seg(pg, id, val): pg.click(f'#{id} button[data-value="{val}"]')
def dims(z, n): return Image.open(io.BytesIO(z.read(n))).size
def active(pg): return pg.evaluate('document.activeElement && (document.activeElement.id || document.activeElement.getAttribute("aria-label") || document.activeElement.tagName)')

with sync_playwright() as pw:
    b = pw.chromium.launch(**({'executable_path': CHROME} if CHROME else {}), args=['--no-sandbox'])
    def newpg(vp=(1280, 900), mobile=False):
        ctx = b.new_context(viewport={'width': vp[0], 'height': vp[1]}, accept_downloads=True, is_mobile=mobile, has_touch=mobile)
        pg = ctx.new_page(); errs = []; reqs = []
        pg.on('console', lambda m: errs.append(m.text) if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: errs.append('pageerror ' + str(e)))
        pg.on('request', lambda r: reqs.append(r.url) if not r.url.startswith(('file:', 'data:', 'blob:')) else None)
        pg.goto(URL); pg.wait_for_timeout(400); pg.errs = errs; pg.reqs = reqs; return pg

    # ---- page basics
    pg = newpg()
    ok('has meta description', pg.locator('meta[name=description]').count() == 1)
    ok('has noscript fallback', '<noscript>' in open(TOOL, encoding='utf-8').read())
    ok('footer links back to phoenix-motorworx.com', pg.get_attribute('.credits a', 'href') == 'https://phoenix-motorworx.com')
    ok('no network requests on load', not pg.reqs, pg.reqs)
    ok('CSP meta present', pg.locator('meta[http-equiv="Content-Security-Policy"]').count() == 1)
    r = pg.evaluate("fetch('https://example.invalid/x').then(() => 'allowed', e => 'blocked')")
    ok('CSP blocks outgoing fetch()', r == 'blocked', r)
    ok('title keeps the brand', pg.title() == 'Chop Shop · Phoenix Motorworx', pg.title())

    # ---- keyboard: file pickers are focusable, and the drop zone shows a focus ring
    for sel, mode in (('#file-input', 'chop'), ('#set-files', 'set'), ('#set-one', 'one')):
        pg = newpg()
        if mode != 'chop': seg(pg, 'mode-seg', 'set')
        if mode == 'one': seg(pg, 'set-source', 'one')
        pg.focus(sel)
        ok(f'picker {sel} can take keyboard focus', active(pg) == sel.lstrip('#'), active(pg))
        ring = pg.evaluate(f'getComputedStyle(document.querySelector("{sel}").closest(".drop")).outlineStyle')
        ok(f'drop zone for {sel} shows a focus ring', ring != 'none', ring)
        pg.context.close()
    pg = newpg(); seen = []
    for _ in range(3):
        pg.keyboard.press('Tab'); seen.append(pg.evaluate('document.activeElement.id || document.activeElement.textContent.trim()'))
    # tab order from the top: mode radio (one stop), then the picker, then the slider
    ok('Tab order: mode radio, then picker, then Strips slider', seen[1:] == ['file-input', 'count'], seen)
    pg.context.close()

    # ---- keyboard: arrow keys still work in sliders when a picture is loaded
    pg = newpg(); pg.set_input_files('#file-input', big); pg.wait_for_timeout(900)
    pg.focus('#count'); pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(300)
    ok('slider: ArrowLeft lowers Strips 20 -> 19 with a picture loaded', pg.input_value('#count') == '19', pg.input_value('#count'))
    pg.focus('#padding'); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(300)
    ok('slider: ArrowRight raises Padding 20 -> 21', pg.input_value('#padding') == '21', pg.input_value('#padding'))
    pg.click('h1'); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(200)
    ok('swipe arrows still work from the page body', pg.locator('#swipe-cap').inner_text().startswith('02'), pg.locator('#swipe-cap').inner_text())
    pg.focus('#dir-seg button[data-value="vertical"]'); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(500)
    chk = pg.get_attribute('#dir-seg button[aria-checked="true"]', 'data-value')
    ok('radio group: ArrowRight moves Vertical -> Horizontal and focus follows', chk == 'horizontal' and pg.evaluate('document.activeElement.dataset.value') == 'horizontal', chk)
    tabs = pg.evaluate('[...document.querySelectorAll("#dir-seg button")].map(b=>b.tabIndex)')
    ok('radio group: one tab stop (roving tabindex)', sorted(tabs) == [-1, 0], tabs)
    ok('no console errors (keyboard session)', not pg.errs, pg.errs); pg.context.close()

    # ---- messages instead of alert()
    pg = newpg(); dialogs = []; pg.on('dialog', lambda d: (dialogs.append(d.message), d.dismiss()))
    pg.set_input_files('#file-input', junk); pg.wait_for_timeout(300)
    ok('chop: non-picture shows a notice', pg.is_visible('#cs-notice') and 'not a picture' in pg.inner_text('#cs-notice'), pg.inner_text('#cs-notice'))
    pg.set_input_files('#file-input', broken); pg.wait_for_timeout(500)
    ok('chop: unreadable picture shows a notice', pg.is_visible('#cs-notice') and 'Could not read' in pg.inner_text('#cs-notice'), pg.inner_text('#cs-notice'))
    pg.click('#cs-notice-close'); ok('notice can be dismissed', not pg.is_visible('#cs-notice'))
    pg.set_input_files('#file-input', huge); pg.wait_for_timeout(600)
    ok('chop: 17000 px wide picture is refused with a notice', pg.is_visible('#cs-notice') and 'too big' in pg.inner_text('#cs-notice') and pg.locator('#film .strip').count() == 0, pg.inner_text('#cs-notice'))
    ok('chop: download stays disabled after refusal', pg.is_disabled('#download'))
    pg.set_input_files('#file-input', big); pg.wait_for_timeout(800)
    ok('chop: a good picture clears the notice and works', not pg.is_visible('#cs-notice') and pg.locator('#film .strip').count() == 20)
    pg.fill('#padding', '100'); pg.dispatch_event('#padding', 'input'); pg.wait_for_timeout(500)
    seg(pg, 'mode-seg', 'set')
    pg.set_input_files('#set-files', [junk, pics[0]]); pg.wait_for_timeout(900)
    ok('set: non-picture alongside a picture is skipped with a notice', pg.locator('#set-list > *').count() == 1 and 'skipped' in pg.inner_text('#cs-notice'), pg.inner_text('#cs-notice'))
    pg.set_input_files('#set-files', [broken]); pg.wait_for_timeout(700)
    ok('set: unreadable picture is named in a notice', 'broken.png' in pg.inner_text('#cs-notice') and pg.locator('#set-list > *').count() == 1, pg.inner_text('#cs-notice'))
    ok('no alert() dialogs were used', not dialogs, dialogs)
    ok('no console errors (messages session)', [e for e in pg.errs if 'Failed to load resource' not in e] == [], pg.errs); pg.context.close()

    # ---- keyboard reorder keeps focus
    pg = newpg(); seg(pg, 'mode-seg', 'set'); pg.set_input_files('#set-files', pics[:5]); pg.wait_for_timeout(1500)
    pg.focus('#set-list > :nth-child(1) button[data-role="next"]'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    lbl = pg.evaluate('document.activeElement.getAttribute("aria-label")')
    ok('Later: focus stays on the moved picture', lbl and lbl.startswith('Later: 02 pic-01'), lbl)
    pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    lbl = pg.evaluate('document.activeElement.getAttribute("aria-label")')
    ok('Later twice: focus still follows it', lbl and lbl.startswith('Later: 03 pic-01'), lbl)
    pg.focus('#set-list > :nth-child(3) button[data-role="remove"]'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    ok('Remove: focus lands inside the list, not on the page top', pg.evaluate('!!document.activeElement.closest("#set-list")'), active(pg))
    ok('Remove: 4 pictures left', pg.locator('#set-list > *').count() == 4)
    pg.click('#set-clear'); pg.wait_for_timeout(300)
    ok('Clear all: list empty and nothing crashed', pg.locator('#set-list > *').count() == 0 and not pg.errs, pg.errs); pg.context.close()

    # ---- dropping a picture outside the drop zone must not navigate the page
    pg = newpg()
    prevented = pg.evaluate('''() => {
      const dt = new DataTransfer(); dt.items.add(new File(['x'], 'x.png', {type: 'image/png'}));
      const ev = new DragEvent('drop', {bubbles: true, cancelable: true, dataTransfer: dt});
      document.querySelector('h1').dispatchEvent(ev); return ev.defaultPrevented; }''')
    ok('drop outside a drop zone is cancelled (page keeps its work)', prevented)
    ok('page URL unchanged', pg.url == URL); pg.context.close()

    # ---- export is frozen when you click: edits while the zip builds do not mix pictures up
    pg = newpg(); seg(pg, 'mode-seg', 'set'); pg.set_input_files('#set-files', pics); pg.wait_for_timeout(2500)
    with pg.expect_download(timeout=60000) as d:
        pg.click('#set-download'); pg.click('#set-reverse')
    z = zipfile.ZipFile(d.value.path())
    ok('reversing during export does not change what is zipped (01 is still pic 1)', dims(z, '01.png') == (1200, 1600) and dims(z, '02.png') == (1600, 1200), (dims(z, '01.png'), dims(z, '02.png')))
    ok('download button comes back', not pg.is_disabled('#set-download') and pg.inner_text('#set-download') == 'Download set zip'); pg.context.close()

    # ---- zip name is made safe
    pg = newpg(); png = open(big, 'rb').read()
    pg.set_input_files('#file-input', {'name': 'my pic (final) ../x?.png', 'mimeType': 'image/png', 'buffer': png}); pg.wait_for_timeout(900)
    with pg.expect_download(timeout=60000) as d: pg.click('#download')
    ok('chop zip name is filename-safe', d.value.suggested_filename == 'chop-shop-my-pic-final-x-20-vertical.zip', d.value.suggested_filename)
    pg.context.close()

    # ---- optional axe-core pass
    if AXE:
        axe_src = open(AXE, encoding='utf-8').read()
        states = [('chop empty', lambda p: None), ('chop loaded', lambda p: (p.set_input_files('#file-input', big), p.wait_for_timeout(900))),
                  ('set loaded', lambda p: (seg(p, 'mode-seg', 'set'), p.set_input_files('#set-files', pics[:9]), p.wait_for_timeout(1500))),
                  ('set thread', lambda p: (seg(p, 'mode-seg', 'set'), p.set_input_files('#set-files', pics[:9]), seg(p, 'set-layout', 'thread-of-4s'), p.wait_for_timeout(1500))),
                  ('set one big', lambda p: (seg(p, 'mode-seg', 'set'), seg(p, 'set-source', 'one'), p.set_input_files('#set-one', big), p.wait_for_timeout(1800)))]
        for vp in ((1280, 900), (390, 844)):
            for name, prep in states:
                pg = newpg(vp, vp[0] < 500); prep(pg); pg.add_script_tag(content=axe_src)
                r = pg.evaluate('axe.run(document, {runOnly: ["wcag2a","wcag2aa","wcag21a","wcag21aa","best-practice"]}).then(r => r.violations.map(v => ({id: v.id, impact: v.impact, n: v.nodes.length, sample: v.nodes[0].target.join(" ")})))')
                bad = [v for v in r if v['impact'] in ('serious', 'critical')]
                ok(f'axe {vp[0]}px {name}: no serious/critical violations', not bad, bad)
                minor = [v for v in r if v['impact'] not in ('serious', 'critical')]
                if minor: print('   (note) axe minor/moderate:', minor)
                pg.context.close()
    b.close()
f = [r for r in res if not r[1]]
print(f'\n{len(res)-len(f)}/{len(res)} passed')
open(OUT + '/test-polish-results.txt', 'w').write('\n'.join(('PASS ' if c else 'FAIL ') + n + ('  ' + d[:300] if d else '') for n, c, d in res) + f'\n\n{len(res)-len(f)}/{len(res)} passed\n')
sys.exit(1 if f else 0)
