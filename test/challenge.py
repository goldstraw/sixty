"""Ada plays, shares a link, and Bo takes it on in a separate browser, then sends one back.
python test/challenge.py URL SHOT_DIR race|gold|crumble|power"""
import sys, time, pathlib, re
from playwright.sync_api import sync_playwright
url, out, what = sys.argv[1:4]
READ = re.search(r'READ = """(.*?)"""', pathlib.Path(__file__).with_name('race.py').read_text(), re.S)[1].replace('\\\\', '\\')
WORDS = """async n=>{const w=await import(new URL('js/words.js',location.href));window.L??=new w.Lexicon(await(await fetch('data/common.txt')).text());
 const cells=[];document.querySelectorAll('#board .tile:not(.gone)').forEach(t=>{cells[+t.style.getPropertyValue('--y')*4+ +t.style.getPropertyValue('--x')]=t.textContent});
 return [...L.solve(cells.join(''))].filter(([w])=>w.length>=4).sort((a,b)=>a[0]<b[0]?-1:1).slice(0,n).map(([,p])=>p)}"""
STEP = {'gold': 0, 'crumble': 1, 'power': 2}
with sync_playwright() as pw:
    b = pw.chromium.launch(); errs = []; t0 = time.time()
    def phone(who):
        c = b.new_context(viewport={'width': 375, 'height': 664}, has_touch=True, is_mobile=True, device_scale_factor=2)
        c.add_init_script("navigator.share=async d=>{window.shared=d}")
        p = c.new_page(); p.on('pageerror', lambda e: errs.append(f'{who}: {e}')); return p
    shot = lambda p, tag: p.screenshot(path=f'{out}/ch-{what}-{tag}.png', full_page=True)
    def race(p, wait=0):
        p.wait_for_selector('#ready:visible', timeout=9000); p.wait_for_selector('#ready', state='hidden', timeout=9000)
        for k in range(5):
            p.wait_for_selector('.stage:not([hidden]):not(.won)'); p.wait_for_timeout(350); p.wait_for_timeout(wait); q = p.evaluate(READ); n = q.get('n', 1); r = p.locator('#stages').bounding_box()
            pt = lambda c: (r['x'] + (c % n + .5) * r['width'] / n, r['y'] + (c // n + .5) * r['height'] / n)
            if k == 1: shot(p, f'mid{wait}')
            if q['kind'] == 'patches':
                for y, x, h, w in q['rects']: p.mouse.move(*pt(y * n + x)); p.mouse.down(); p.mouse.move(*pt((y + h - 1) * n + x + w - 1), steps=2); p.mouse.up()
            elif q['kind'] == 'tango':
                for c in range(n * n):
                    for _ in range(q['grid'][c] + 1 if q['start'][c] < 0 else 0): p.mouse.click(*pt(c))
            elif q['kind'] == 'sumbreak':
                w, h = q['w'], q['h']; long = max(w, h); s = r['width'] / long
                pt = lambda c: (r['x'] + (long - w) / 2 * s + (c % w + .5) * s, r['y'] + (long - h) / 2 * s + (c // w + .5) * s)
                for c, d in q['steps']: p.mouse.move(*pt(c)); p.mouse.down(); p.mouse.move(*pt(d), steps=4); p.mouse.up()
            else:
                p.mouse.move(*pt(q['path'][0])); p.mouse.down(); [p.mouse.move(*pt(c)) for c in q['path'][1:]]; p.mouse.up()
        p.wait_for_selector('#podium:visible', timeout=5000); p.wait_for_timeout(300)
    def swipe(p, count):
        done = 0
        p.wait_for_selector('#play:visible', timeout=15000)  # the word list may still be on its way
        p.wait_for_selector('#intro', state='hidden', timeout=9000)
        while done < count and p.locator('#play:visible').count():
            r = p.locator('#board-wrap').bounding_box(); ws = p.evaluate(WORDS, 60)
            if len(ws) <= done: break
            w = ws[0 if what == 'crumble' else done]; pt = lambda c: (r['x'] + (c % 4 + .5) * r['width'] / 4, r['y'] + (c // 4 + .5) * r['height'] / 4)
            p.mouse.move(*pt(w[0])); p.mouse.down(); [p.mouse.move(*pt(c), steps=3) for c in w[1:]]; p.mouse.up(); done += 1; p.wait_for_timeout(420)
        p.wait_for_selector('#results:visible', timeout=30000); p.wait_for_timeout(500)
    a, bo = phone('Ada'), phone('Bo'); full = url + ('' if what == 'race' else '?secs=14')
    a.goto(full); a.fill('#name', 'Ada'); a.click('#solo')
    if what == 'race':
        a.click('#games button:text-is("Puzzle race")'); a.click('#start'); race(a); mine = a.inner_text('#race-verdict'); a.click('#podium-share')
    else:
        a.click('#start')
        for step in range(STEP[what] + 1):
            swipe(a, 6 if step == STEP[what] else 0)
            if step < STEP[what]: a.click('#again')
        mine = a.locator('.col header b').inner_text(); a.click('#results-share')
    a.wait_for_function('window.shared'); link = a.evaluate('shared.url'); print(a.evaluate('shared.text'), len(link), 'characters'); assert '#c=' in link; print(link)
    bo.goto(link); bo.wait_for_selector('#challenge:visible'); shot(bo, 'invite'); title = bo.inner_text('#challenge-title'); print(title); assert mine in title and 'Ada' in title, (mine, title)
    bo.fill('#challenge-name', 'Bo'); bo.click('#challenge-start')
    if what == 'race':
        race(bo, 1500); shot(bo, 'result'); assert bo.inner_text('#race-verdict') == 'Ada wins the race', bo.inner_text('#race-verdict'); assert bo.locator('#ranks .score').count() == 2; assert mine in bo.locator('#ranks .score').first.inner_text()
        bo.click('#podium-share')
    else:
        a_words = a.locator('.col').first.locator('.w > span').all_inner_texts()
        bo.wait_for_selector('#play:visible', timeout=15000); bo.wait_for_selector('#intro', state='hidden', timeout=9000); bo.wait_for_timeout(2500); shot(bo, 'live'); live = bo.locator('#scores .score').all_inner_texts()
        bo.wait_for_function("[...document.querySelectorAll('#scores .score')].some(n=>/Ada/.test(n.textContent)&&!/Ada0$/.test(n.textContent))", timeout=9000)  # the ghost scores when Ada did
        live = bo.locator('#scores .score').all_inner_texts(); print('live', live); assert len(live) == 2
        swipe(bo, 2); shot(bo, 'result'); assert 'Ada wins the round' == bo.inner_text('#verdict'), bo.inner_text('#verdict')
        ada = bo.locator('.col:has-text("Ada")'); assert ada.locator('header b').inner_text() == mine; assert sorted(ada.locator('.w > span').all_inner_texts()) == sorted(a_words), 'words changed on the way'
        bo.click('#results-share')
    bo.wait_for_function('window.shared'); back = bo.evaluate('shared.url')
    a.goto('about:blank'); a.goto(back); a.wait_for_selector('#challenge:visible'); assert a.locator('#challenge-ranks .score').count() == 2; assert 'before' in a.inner_text('#challenge-note'); shot(a, 'back')
    # afterwards, a normal game alone again
    if what == 'race': bo.click('#rerace'); bo.wait_for_selector('#race:visible', timeout=9000); assert bo.locator('#racers .score:visible').count() == 0
    else: bo.click('#again'); bo.wait_for_selector('#play:visible', timeout=9000); assert 'All of you' not in bo.inner_text('#scores')
    assert '#' not in bo.url
    bo.goto('about:blank'); bo.goto(link[:-9]); bo.wait_for_selector('#home:visible'); assert 'damaged' in bo.inner_text('#home-notice')
    assert not errs, errs; print(f'{what} PASS {time.time()-t0:.0f}s')
