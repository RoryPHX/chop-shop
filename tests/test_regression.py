# Chop Shop. Copyright 2026 Phoenix Motorworx. Licensed under the Apache License, Version 2.0 (see LICENSE).
# SPDX-License-Identifier: Apache-2.0
import sys, io, zipfile, hashlib, json, os, re
from playwright.sync_api import sync_playwright
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__)); TI=HERE+'/fixtures'
ROOT=os.path.dirname(HERE)
import make_fixtures as _fix; _fix.ensure()  # generated placeholders; binaries are not in the repo
# TOOL: the built page to test. BASELINE: optional older build; when set, "Chop one" output must be byte-identical to it.
TOOL=os.path.abspath(os.environ.get('TOOL',ROOT+'/release/chop-shop.html'))
BASELINE=os.environ.get('BASELINE')
OUT=os.environ.get('OUT',HERE+'/out'); os.makedirs(OUT+'/screenshots',exist_ok=True)
CHROME=os.environ.get('CHROME')
NEW='file://'+TOOL; OLD=('file://'+os.path.abspath(BASELINE)) if BASELINE else None
pics=sorted(os.path.join(TI,f) for f in os.listdir(TI) if f.startswith('pic-'))
big=TI+'/big-panorama-3376x1440.png'
res=[]; 
def ok(name,cond,detail=''):
    res.append((name,bool(cond),str(detail))); print(('PASS' if cond else 'FAIL'),name,detail)
def seg(pg,id,val): pg.click(f'#{id} button[data-value="{val}"]')
def dl(pg,btn):
    with pg.expect_download(timeout=60000) as d: pg.click(btn)
    p=d.value.path(); return d.value.suggested_filename, zipfile.ZipFile(p)
def dims(z,n): return Image.open(io.BytesIO(z.read(n))).size
with sync_playwright() as pw:
    b=pw.chromium.launch(**({'executable_path':CHROME} if CHROME else {}),args=['--no-sandbox'])
    def newpg(url,vp=(1280,900),mobile=False):
        ctx=b.new_context(viewport={'width':vp[0],'height':vp[1]},accept_downloads=True,device_scale_factor=2 if mobile else 1,is_mobile=mobile,has_touch=mobile)
        pg=ctx.new_page(); errs=[]; reqs=[]
        pg.on('console',lambda m: errs.append(m.text) if m.type in('error','warning') else None)
        pg.on('pageerror',lambda e: errs.append('pageerror '+str(e)))
        pg.on('request',lambda r: reqs.append(r.url) if not r.url.startswith(('file:','data:','blob:')) else None)
        pg.goto(url); pg.wait_for_timeout(400); pg.errs=errs; pg.reqs=reqs; return pg
    # ---- 1. old mode regression: same input, old vs new, byte-identical zips
    zs={}
    for tag,url in((('old',OLD),) if OLD else ())+(('new',NEW),):
        pg=newpg(url); pg.set_input_files('#file-input',big); pg.wait_for_timeout(800)
        name,z=dl(pg,'#download'); zs[tag]=(name,{n:hashlib.sha256(z.read(n)).hexdigest() for n in z.namelist()}); ok(f'{tag} chop-one: no console errors',not pg.errs,pg.errs); pg.context.close()
    ok('chop-one 20 files',len(zs['new'][1])==20)
    if OLD:
        ok('chop-one zip name same',zs['old'][0]==zs['new'][0],zs['new'][0])
        ok('chop-one 20 files, byte-identical to baseline',zs['old'][1]==zs['new'][1])
    # chop-one with other settings
    for tag,url in((('old',OLD),) if OLD else ())+(('new',NEW),):
        pg=newpg(url); pg.set_input_files('#file-input',pics[0]); pg.wait_for_timeout(400)
        pg.fill('#count','7'); pg.dispatch_event('#count','input'); seg(pg,'dir-seg','horizontal'); seg(pg,'fill-seg','white'); pg.wait_for_timeout(600)
        name,z=dl(pg,'#download'); zs[tag]=(name,{n:hashlib.sha256(z.read(n)).hexdigest() for n in z.namelist()}); pg.context.close()
    if OLD: ok('chop-one 7 horizontal white identical to baseline',zs['old']==zs['new'],zs['new'][0])
    # ---- 2. set mode separate 20
    pg=newpg(NEW); seg(pg,'mode-seg','set')
    ok('set mode visible, chop hidden',pg.is_visible('#set-mode') and not pg.is_visible('#chop-mode'))
    pg.screenshot(path=OUT+'/screenshots/set-empty-desktop.png',full_page=True)
    pg.set_input_files('#set-files',pics); pg.wait_for_timeout(2500)
    n=pg.locator('#set-list > *').count(); ok('20 tiles after adding 20',n==20,n)
    pg.fill('#set-text','GM from the shop. Twenty pictures, one post.'); 
    pg.wait_for_timeout(500)
    pg.screenshot(path=OUT+'/screenshots/set-20-desktop.png',full_page=True)
    name,z=dl(pg,'#set-download'); names=z.namelist()
    ok('one-post zip name',name=='chop-shop-set-20-one-post.zip',name)
    exp=[f'{i:02d}.png' for i in range(1,21)]+['post-text.txt']
    ok('one-post files 01..20.png + post-text.txt',sorted(names)==sorted(exp),names)
    d1=dims(z,'01.png'); ok('as-is: pic1 1200x1600 -> long edge 1600 (no upscale)',d1==(1200,1600),d1)
    d4=dims(z,'04.png'); ok('as-is: pic4 1800x1012 kept',d4==(1800,1012),d4)
    ok('post-text content','Twenty pictures' in z.read('post-text.txt').decode(),z.read('post-text.txt').decode()[:80])
    # reorder: later on first tile, reverse, sort
    pg.click('#set-reverse'); pg.wait_for_timeout(500)
    name,z=dl(pg,'#set-download'); ok('reverse: 01 is now pic 20 (900x1600)',dims(z,'01.png')==(900,1600) and dims(z,'02.png')==(1800,1012) and dims(z,'05.png')==(1200,1600),(dims(z,'01.png'),dims(z,'02.png'),dims(z,'05.png')))
    pg.click('#set-sort'); pg.wait_for_timeout(500)
    name,z=dl(pg,'#set-download'); ok('sort by name restores order',dims(z,'01.png')==(1200,1600) and dims(z,'02.png')==(1600,1200))
    # move tile 1 later via button
    tile0=pg.locator('#set-list > *').nth(0); btns=tile0.locator('button').all_inner_texts(); print('tile buttons',btns)
    tile0.locator('button[aria-label*="ater" i]').first.click(); pg.wait_for_timeout(500)
    name,z=dl(pg,'#set-download'); ok('Later button swaps 1<->2',dims(z,'01.png')==(1600,1200) and dims(z,'02.png')==(1200,1600),(dims(z,'01.png'),dims(z,'02.png')))
    # drag reorder: drag tile 3 onto tile 1
    pg.locator('#set-list > *').nth(2).drag_to(pg.locator('#set-list > *').nth(0)); pg.wait_for_timeout(500)
    name,z=dl(pg,'#set-download'); ok('drag tile 3 to front',dims(z,'01.png')==(1000,1000),dims(z,'01.png'))
    # remove
    pg.locator('#set-list > *').nth(0).locator('button[aria-label*="emove" i]').first.click(); pg.wait_for_timeout(400)
    ok('remove -> 19 tiles',pg.locator('#set-list > *').count()==19)
    # frame 4:5 + jpg
    seg(pg,'set-frame','4:5'); seg(pg,'set-format','jpg'); pg.wait_for_timeout(1500)
    name,z=dl(pg,'#set-download'); jn=[x for x in z.namelist() if x.endswith('.jpg')]
    ok('19 jpgs',len(jn)==19,len(jn)); ds={dims(z,x) for x in jn}; ok('4:5 frame uniform ratio',all(abs(w/h-0.8)<0.01 for w,h in ds) and max(max(d) for d in ds)<=2048,ds)
    # over limit
    pg.set_input_files('#set-files',pics[:6]); pg.wait_for_timeout(1500)
    ok('over-20 capped at 20',pg.locator('#set-list > *').count()==20); msg=pg.inner_text('#set-limit-msg'); ok('limit message shown',msg.strip()!='' and '20' in msg,msg)
    # thread
    seg(pg,'set-frame','asis'); seg(pg,'set-format','png'); seg(pg,'set-layout','thread-of-4s'); pg.wait_for_timeout(1500)
    ok('numbering checkbox visible in thread',pg.is_visible('#set-numbering'))
    pg.screenshot(path=OUT+'/screenshots/set-thread-desktop.png',full_page=True)
    name,z=dl(pg,'#set-download'); names=z.namelist()
    ok('thread zip name',name=='chop-shop-set-20-thread-of-4s.zip',name)
    folders=sorted({x.split('/')[0] for x in names if '/' in x}); ok('5 post folders',folders==[f'post-{i}' for i in range(1,6)],folders)
    ok('global numbering post-2 has 05..08',sorted(x for x in names if x.startswith('post-2/') and x.endswith('.png'))==[f'post-2/0{i}.png' for i in range(5,9)],[x for x in names if x.startswith('post-2/')])
    ok('post-5 has 17..20',sorted(x for x in names if x.startswith('post-5/') and x.endswith('.png'))==[f'post-5/{i}.png' for i in range(17,21)])
    pt=z.read('post-text.txt').decode(); ok('post-text headings + n/N',('--- Post 1 of 5 ---' in pt) and ('--- Post 5 of 5 ---' in pt) and '1/5' in pt and '5/5' in pt,pt[:300])
    ok('no console errors (set mode session)',not pg.errs,pg.errs); ok('no network requests',not pg.reqs,pg.reqs)
    pg.context.close()
    # ---- 3. thread with 18 (last group of 2) and 1 picture
    pg=newpg(NEW); seg(pg,'mode-seg','set'); pg.set_input_files('#set-files',pics[:6]); pg.wait_for_timeout(1200); seg(pg,'set-layout','thread-of-4s'); pg.wait_for_timeout(500)
    name,z=dl(pg,'#set-download'); ok('6 pics thread: post-1 has 4, post-2 has 2',len([x for x in z.namelist() if x.startswith('post-1/') and x.endswith('.png')])==4 and len([x for x in z.namelist() if x.startswith('post-2/') and x.endswith('.png')])==2,z.namelist())
    pg.context.close()
    pg=newpg(NEW); seg(pg,'mode-seg','set'); pg.set_input_files('#set-files',pics[:1]); pg.wait_for_timeout(800)
    name,z=dl(pg,'#set-download'); ok('1-picture set works',sorted(z.namelist())==['01.png','post-text.txt'],z.namelist()); pg.context.close()
    # ---- 4. one big picture reveal
    pg=newpg(NEW); seg(pg,'mode-seg','set'); seg(pg,'set-source','one'); 
    chk=lambda i: pg.get_attribute(f'#{i} button[aria-checked="true"]','data-value')
    ok('defaults: layout One post, curve Even, source->one, format PNG, frame As is',chk('set-layout')=='one-post' and chk('set-curve')=='even' and chk('set-format')=='png' and chk('set-frame')=='asis',(chk('set-layout'),chk('set-curve')))
    pg.set_input_files('#set-one',big); pg.wait_for_timeout(2500)
    name,z=dl(pg,'#set-download'); ws0=[dims(z,x)[0] for x in sorted(z.namelist()) if x.endswith('.png')]; ok('default curve Even gives equal widths without touching the control',max(ws0)-min(ws0)<=1,ws0[:4])
    seg(pg,'set-curve','reveal'); pg.wait_for_timeout(1500)
    pg.screenshot(path=OUT+'/screenshots/set-reveal-desktop.png',full_page=True)
    name,z=dl(pg,'#set-download'); names=sorted(x for x in z.namelist() if x.endswith('.png')); ok('reveal: 20 slices',len(names)==20,len(names))
    w=[dims(z,x) for x in names]; ws=[a for a,_ in w]; hs={h for _,h in w}; print('reveal widths',ws,hs)
    ok('reveal: same height 2048',hs=={2048},hs)
    ok('reveal: mirrored',all(abs(ws[i]-ws[19-i])<=1 for i in range(10)),ws)
    ref=[37,47,59,75,94,119,151,190,241,675]; tot=sum(ws); ratios=[ws[i]/ws[9] for i in range(10)]; rref=[r/675 for r in ref]
    ok('reveal: proportions match reference curve within 6%',all(abs(a-b)<0.06*b+0.004 for a,b in zip(ratios,rref)),[round(r,3) for r in ratios])
    ok('reveal: slice px tile source exactly (sum of widths*1440/2048 ~ 3376)',abs(tot*1440/2048-3376)<=20,tot*1440/2048)
    # even
    seg(pg,'set-curve','even'); pg.wait_for_timeout(1500); name,z=dl(pg,'#set-download'); ws=[dims(z,x)[0] for x in sorted(z.namelist()) if x.endswith('.png')]; ok('even: equal widths (+-1)',max(ws)-min(ws)<=1,ws)
    # reveal 5 strips, odd
    seg(pg,'set-curve','reveal'); pg.fill('#set-count','5'); pg.dispatch_event('#set-count','input'); pg.wait_for_timeout(1500); name,z=dl(pg,'#set-download'); ws=[dims(z,x)[0] for x in sorted(z.namelist()) if x.endswith('.png')]; ok('reveal 5 odd: centre widest, symmetric',len(ws)==5 and ws[2]==max(ws) and abs(ws[0]-ws[4])<=1 and abs(ws[1]-ws[3])<=1,ws)
    # thread preview for 5 posts exists
    ok('no console errors (big picture)',not pg.errs,pg.errs); pg.context.close()
    # ---- 5. back to chop mode keeps working after toggling
    pg=newpg(NEW); pg.set_input_files('#file-input',big); pg.wait_for_timeout(600); seg(pg,'mode-seg','set'); seg(pg,'mode-seg','chop'); pg.wait_for_timeout(300)
    ok('chop results still visible after toggling',pg.locator('#film .strip').count()==20,pg.locator('#film .strip').count())
    pg.click('h1'); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(200); ok('arrow key still moves chop swipe',pg.locator('#swipe-cap').inner_text().startswith('02'),pg.locator('#swipe-cap').inner_text())
    seg(pg,'mode-seg','set'); pg.keyboard.press('ArrowRight'); ok('no errors on arrow in set mode',not pg.errs,pg.errs); pg.context.close()
    # ---- 6. overflow + mobile screenshots
    for w_,h_,mob in((360,780,True),(390,844,True),(1280,800,False)):
        for mode in('chop','set-empty','set-loaded','set-thread','set-one'):
            pg=newpg(NEW,(w_,h_),mob)
            if mode=='chop': pg.set_input_files('#file-input',big)
            else:
                seg(pg,'mode-seg','set')
                if mode in('set-loaded','set-thread'): pg.set_input_files('#set-files',pics); 
                if mode=='set-thread': seg(pg,'set-layout','thread-of-4s')
                if mode=='set-one': seg(pg,'set-source','one'); pg.set_input_files('#set-one',big)
            pg.wait_for_timeout(1800 if mode!='set-empty' else 400)
            sw=pg.evaluate('document.documentElement.scrollWidth'); iw=pg.evaluate('innerWidth')
            ok(f'no h-overflow {w_} {mode}',sw<=iw,(sw,iw)); ok(f'no console errors {w_} {mode}',not pg.errs,pg.errs)
            if w_==390 and mode in('set-loaded','set-thread','set-one','set-empty'): pg.screenshot(path=OUT+f'/screenshots/{mode}-mobile-390.png',full_page=True)
            if w_==1280 and mode=='chop': pg.screenshot(path=OUT+'/screenshots/chop-one-desktop-unchanged.png',full_page=True)
            pg.context.close()
    b.close()
f=[r for r in res if not r[1]]
print(f'\n{len(res)-len(f)}/{len(res)} passed'); 
open(OUT+'/test-results.txt','w').write('\n'.join(('PASS ' if c else 'FAIL ')+n+('  '+d[:200] if d else '') for n,c,d in res)+f'\n\n{len(res)-len(f)}/{len(res)} passed\n')
sys.exit(1 if f else 0)
