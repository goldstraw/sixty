"""One phone uses the Tango trainer, or plays a solo race badly and reads the report.
python test/trainer.py URL SHOT_DIR drills|coach|report|sprint|countdown"""
import sys, time
from playwright.sync_api import sync_playwright
url, out, what = sys.argv[1:4]
READ = """async sel=>{const c=await import(new URL('js/coach.js',location.href));const s=document.querySelector(sel),g=[...s.querySelectorAll('.t-cell')],n=Math.sqrt(g.length);
 const has=k=>e=>e.classList.contains(k),grid=g.map(e=>has('sun')(e)?0:has('moon')(e)?1:-1);
 const signs=[...s.querySelectorAll('.t-sign')].map(m=>{const [x,y]=m.getAttribute('transform').match(/\\d+/g).map(Number),b=Math.floor(y/100)*n+Math.floor(x/100);return [x%100?b-n:b-1,b,m.querySelector('path').getAttribute('d').includes('H')]});
 const f=c.proofs(n,grid,signs),lit=g.some(has('dim'))?g.flatMap((e,i)=>has('dim')(e)?[]:[i]):null;
 const all=[...f.values()].filter(q=>!lit||lit.includes(q.c)).sort((a,b)=>c.ORDER.indexOf(a.skill)-c.ORDER.indexOf(b.skill));
 return {n,steps:all.map(q=>({c:q.c,v:q.v,skill:q.skill})),none:grid.flatMap((v,i)=>v<0&&!f.has(i)&&(!lit||lit.includes(i))?[i]:[]),blank:grid.filter(v=>v<0).length}}"""
with sync_playwright() as pw:
    b = pw.chromium.launch(); errs = []; t0 = time.time()
    p = b.new_context(viewport={'width': 375, 'height': 640}, has_touch=True, is_mobile=True, device_scale_factor=2).new_page()
    p.on('pageerror', lambda e: errs.append(str(e))); p.goto(url)
    shot = lambda tag, full=False: p.screenshot(path=f'{out}/train-{tag}.png', full_page=full)
    fits = lambda: p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    def put(sel, n, c, v):
        r = p.locator(sel).bounding_box()
        for _ in range(v + 1): p.mouse.click(r['x'] + (c % n + .5) * r['width'] / n, r['y'] + (c // n + .5) * r['height'] / n)
    BOARD = '#train-body .train-board'; big = lambda t: p.locator(f'#train-body .big:text-is("{t}")')
    if what == 'drills':
        p.click('#home-train'); shot('menu', True); assert fits(); big('Start training').click()
        lessons = wrong = 0; seen = set(); label = p.locator('#train-count')
        for _ in range(60):
            t = label.inner_text()
            if t == 'Done': break
            if t == 'New pattern': lessons += 1; shot(f'lesson{lessons}'); big('Got it').click(); continue
            r = p.locator('.train-go').bounding_box(); assert r['y'] + r['height'] <= 640, r  # buttons in reach on a small phone
            turn = int(t.split()[0]); q = p.evaluate(READ, BOARD); hunt = 'prove' in p.inner_text('#train-body h2')
            if (hunt, 'x') not in seen: seen.add((hunt, 'x')); shot('hunt' if hunt else 'line')
            if turn in (3, 8) and q['none'] and turn not in seen:  # a guess should be refused and explained
                seen.add(turn); put(BOARD, q['n'], q['none'][0], 0); big('Next').wait_for(timeout=5000); wrong += 1
                assert 'guess' in p.inner_text('.train-say'), p.inner_text('.train-say'); shot('guess'); big('Next').click(); continue
            if turn == 6 and 6 not in seen:  # the wrong symbol, even a moon where the first tap makes the right sun
                seen.add(6); s = q['steps'][0]; put(BOARD, q['n'], s['c'], 1 - s['v']); big('Next').wait_for(timeout=5000); wrong += 1; assert 'Not quite' in p.inner_text('.train-say'); big('Next').click(); continue
            if turn == 5: seen.add(turn); p.click('text=Show me'); wrong += 1; shot('shown'); big('Next').click(); continue
            s = q['steps'][0]
            if turn == 10: p.wait_for_timeout(9000 if hunt else 7000); p.wait_for_timeout(9000 if s['skill'] not in ('sign', 'pair', 'gap', 'count') else 0)  # a slow one on purpose
            put(BOARD, q['n'], s['c'], s['v'])
            if turn == 1: p.wait_for_timeout(120); shot('right')
            slow = 'document.querySelector("#train-body .train-go .big")'  # a slow answer explains itself and waits
            p.wait_for_function("t=>document.querySelector('#train-count').textContent!==t||" + slow, arg=t, timeout=4000)
            if label.inner_text() == t and big('Next').count(): print('slow answer:', p.inner_text('.train-say')); assert p.locator(BOARD + '.right').count() == 1; big('Next').click()
        shot('summary', True); assert fits(); assert p.inner_text('#train-body h2') == f'{16 - wrong} of 16 right', p.inner_text('#train-body h2')
        p.click('text=All patterns'); shot('after', True); print(p.locator('.skills span:not(.meter)').all_inner_texts())
        p.reload(); p.click('#home-train'); assert p.locator('.skills span:text-is("New")').count() < 8  # it remembers
        p.click('#train-back'); p.wait_for_selector('#home:visible')
    if what == 'coach':
        p.click('#home-train'); big('Play with a coach').click(); q = p.evaluate(READ, BOARD)
        s = q['steps'][0]; put(BOARD, 6, s['c'], 1 - s['v'])  # wrong on purpose
        p.wait_for_function("/So (this|both)|every blank/.test(document.querySelector('.train-say').textContent)", timeout=6000); shot('coach-wrong')
        assert p.evaluate(READ, BOARD)['blank'] == q['blank']
        # Tap first, look, then tap again: nothing should react in between.
        q = p.evaluate(READ.replace("g.some(has('dim'))", 'false'), BOARD); moon = next((x for x in q['steps'] if x['v'] == 1), None)
        if moon:
            was = p.inner_text('.train-say'); put(BOARD, 6, moon['c'], 0); p.wait_for_timeout(2200); assert p.inner_text('.train-say') == was; put(BOARD, 6, moon['c'], 0); p.wait_for_timeout(4400); assert 'fixed' in p.locator(BOARD + ' .t-cell').nth(moon['c']).get_attribute('class')
        p.wait_for_function("document.querySelector('.train-say').textContent.startsWith('Look for')", timeout=12000); p.wait_for_timeout(6500); shot('coach-line')
        p.wait_for_timeout(7000); assert p.locator(BOARD + ' .ask').count() == 1; shot('coach-shown')
        for _ in range(40):
            q = p.evaluate(READ.replace("g.some(has('dim'))", 'false'), BOARD)
            if not q['blank']: break
            s = q['steps'][0]; put(BOARD, 6, s['c'], s['v'])
        p.wait_for_function("document.querySelector('#train-count').textContent==='Solved'", timeout=4000); shot('coach-done')
    if what == 'report':
        p.click('#solo'); p.click('#games button:text-is("Puzzle race")'); shot('lobby', True); assert p.locator('#lobby-train').is_visible()
        for k in ('Zip', 'Patches', 'Unzip', 'Sumbreak'): p.click(f'[aria-label="Fewer {k}"]')
        p.click('#start'); p.wait_for_selector('#ready:visible'); p.wait_for_selector('#ready', state='hidden', timeout=9000); STAGE = '.stage:not([hidden])'
        for i in range(40):
            q = p.evaluate(READ, STAGE)
            if not q['blank']: break
            if i == 2: s = q['steps'][0]; put(STAGE, 6, s['c'], 1 - s['v']); p.wait_for_timeout(3000); p.click('#clear'); continue
            if i == 9: stuck = q['steps'][0]['skill']; p.wait_for_timeout(9000)
            s = q['steps'][0]; put(STAGE, 6, s['c'], s['v']); p.wait_for_timeout(250)
        p.wait_for_selector('#podium:visible', timeout=5000); p.wait_for_timeout(400); shot('report', True); assert fits()
        print(p.locator('.coach > b').all_inner_texts(), '|', p.inner_text('.coach-habit'), '|', p.locator('.coach .skills > div').all_inner_texts())
        assert 'You searched for' in p.inner_text('.coach-head') and 'a square' in p.inner_text('.coach > b >> nth=0'); assert p.locator('.coach .skills > div').count() >= 2
        if p.locator('.coach-nav').count(): p.click('.coach-nav button:text-is("Next")'); print(p.inner_text('.coach-head'), '|', p.inner_text('.coach-why')); shot('report2', True)
        p.locator('.coach .big', has_text='sprint').click(); found = 0  # a sprint on just the weak pattern
        print(p.inner_text('#train-body h2'))
        for _ in range(6):
            s = p.evaluate(READ, BOARD)['steps'][0]; put(BOARD, 6, s['c'], s['v']); p.wait_for_function("n=>[`${n} found`,`${n} squares`].includes(document.querySelector('.train-say').textContent)", arg=found + 1, timeout=3000); found += 1
        shot('one-sprint'); p.click('#train-back'); p.wait_for_selector('#podium:visible')
        p.locator('.coach .big').first.click(); p.wait_for_selector('#trainer:visible'); p.click('#train-back'); p.wait_for_selector('#podium:visible')
        p.click('#rerace'); p.wait_for_selector('#race:visible', timeout=9000)
    if what == 'sprint':
        p.click('#home-train'); p.locator('#train-body .big', has_text='sprint').click(); shot('sprint'); placed = 0; until = time.time() + 45
        s = p.evaluate(READ, BOARD)['steps'][0]; put(BOARD, 6, s['c'], 1 - s['v']); p.wait_for_function("document.querySelector('.train-say').textContent.includes('Wrong')", timeout=4000)
        while time.time() < until and p.locator('#train-count').inner_text() != 'Time!':
            q = p.evaluate(READ, BOARD)
            if not q['steps']: p.wait_for_timeout(100); continue
            for s in q['steps']: put(BOARD, 6, s['c'], s['v']); placed += 1
        p.wait_for_function("document.querySelector('#train-count').textContent==='Time!'", timeout=30000); shot('sprint-end'); got = int(p.inner_text('#train-body h2').split()[0]); print(got, 'counted of', placed, '|', p.inner_text('.train-lede')); assert placed - 3 <= got <= placed
        p.click('text=All patterns'); assert f'best {got}' in p.inner_text('#train-body')
    if what == 'countdown':  # Unzip first: its letters must stay hidden until the race starts
        p.click('#solo'); p.click('#games button:text-is("Puzzle race")')
        for k in ('Zip', 'Patches', 'Tango', 'Sumbreak'): p.click(f'[aria-label="Fewer {k}"]')
        p.click('#start'); p.wait_for_selector('#ready:visible'); p.wait_for_timeout(1500); shot('countdown')
        assert p.locator('.u-node').count() > 5 and p.locator('.u-node:visible, .z-dot:visible').count() == 0
        p.wait_for_selector('#ready', state='hidden', timeout=9000); p.wait_for_timeout(300); shot('started'); assert p.locator('.u-node:visible').count() > 5 and p.locator('.z-dot:visible').count() > 5
    assert not errs, errs; print(f'{what} PASS {time.time()-t0:.0f}s')
